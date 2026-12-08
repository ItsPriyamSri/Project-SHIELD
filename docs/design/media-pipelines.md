# Media pipelines: video, image, audio, document

Status: implemented for video and images; audio and PDF are not built yet. Covers how each media kind is ingested, fingerprinted, sampled from candidates, compared and turned into an evidence level. Extends PRD §8.1, §9.3, §9.4 and §10.3.

## Objective

One scan pipeline (PRD §10.3), with media-specific work isolated in four handlers so the rest of the system (jobs, sources, matches, cases, UI lists) never branches on media kind.

| Kind | Ships | Typical owner | Typical pirate copy |
|---|---|---|---|
| Video | v1 (P0) | Film producer, OTT, course creator, YouTuber | Telegram upload, piracy site stream, YouTube re-upload, cropped/reframed clip |
| Image | v1 (P0) | Photographer, illustrator, YouTuber (thumbnails) | Repost on a site, screenshot inside a collage, crop with watermark removed |
| Audio | v1.1 (P2) | Podcaster, course creator (audio lessons), audio track of any video | Re-upload, camcorder copy of a film (audio survives better than picture) |
| Document | later (P2) | Course creator (PDF notes, ebooks) | PDF shared in a Telegram group, re-typeset copy, scanned/photographed pages |

## The one idea that makes this simple: a position axis

Every kind turns a file into **features at positions**:

| Kind | Position (`pos`) | Feature |
|---|---|---|
| Video | milliseconds | SSCD 512-d vector per sampled frame |
| Image | `0` (plus tile index for candidates) | SSCD 512-d vector |
| Audio | milliseconds | 32-bit landmark hashes |
| Document | page number | SSCD vector of the rendered page + MinHash of the page text |

Matching is then the same two steps for every kind:
1. **Nearest neighbours:** which original positions look like which candidate positions.
2. **Alignment:** do those pairs line up in order (same offset in time, or same page order)? A long consistent run is L3.

Images have one position, so they stop at step 1 and top out at L2.

## Interface

```ts
// server/src/media/types.ts
type MediaKind = 'video' | 'image' | 'audio' | 'document'

interface MediaHandler {
  kind: MediaKind
  /** Validate an upload or downloaded sample (type, size, duration/pages) with ffprobe/pdfinfo. Throws on reject. */
  probe(path: string): Promise<Probe>
  /** Split fingerprinting an original into jobs that each finish well under the function/job time limit. */
  plan(probe: Probe): FingerprintChunk[]
  /** Fingerprint one chunk of an original; writes asset features. */
  indexChunk(assetId: string, path: string, chunk: FingerprintChunk): Promise<void>
  /** Fingerprint a downloaded candidate sample; writes candidate features (cached by url_hash). */
  indexCandidate(candidateId: string, sample: LocalSample): Promise<void>
  /** Compare one candidate with one asset and return the evidence. */
  score(assetId: string, candidateId: string): Promise<Evidence>
}
```

Four implementations in `server/src/media/{video,image,audio,document}.ts`, picked by `assets.kind`. Shared helpers: `ffmpeg.ts` (spawn with argument arrays, never a shell string), `sscd.ts` (onnxruntime session, loaded once per process), `align.ts` (offset alignment over positions).

## Video

**Original**
- `probe`: ffprobe; reject if no video stream, longer than the configured cap, or over the size cap.
- `plan`: 10-minute chunks, one `fingerprint_asset` job each (a 2-hour film becomes 12 jobs, which can run in parallel).
- `indexChunk`: ffmpeg `-ss start -t 600` samples 1 frame/s plus scene-change frames (`select='gt(scene,0.3)'`), scaled to 320 px on the short side. Each frame goes through SSCD, then into `asset_frames(asset_id, pos=t_ms, embedding)`.
- Audio track: handled by the audio handler in v1.1, keyed to the same asset.

**Candidate sample** (never a full download)

| Source | Sample |
|---|---|
| YouTube | Default thumbnail + 3 auto-generated frame thumbnails. Images only, so a YouTube candidate tops out at L2 |
| Telegram public preview | Preview image; the video file if the preview exposes a direct URL, capped |
| Direct MP4/WebM | HTTP range requests for three 60 s windows (start, middle, end); if the file isn't seekable, the first N MB |
| HLS (`.m3u8`) | Playlist plus segments covering up to M minutes total, from the start and the middle |

The SSRF-safe downloader writes bytes to a temp file. **ffmpeg only ever reads local files** (`-protocol_whitelist file,pipe`), so it can't be tricked into making its own network requests.

**Score**
1. For each candidate frame, pgvector returns the top-k asset frames by cosine similarity, above a floor.
2. Each pair votes for an offset `asset_t − candidate_t`, in 1 s buckets with ±1 bucket tolerance.
3. Take the best offset and the longest run of candidate frames that support it, allowing gaps (cuts, ads, an added intro).
4. Evidence:
   - **L3** when the aligned run ≥ `ALIGN_MIN_SECONDS`.
   - **L2** when the best single-frame similarity ≥ `VISUAL_MIN`.
   - **L1** for title/tag intent only.
5. `scores = {visual, alignedSeconds, offsetMs, bestPairs[]}`. The UI shows `bestPairs` side by side and draws the alignment strip from `offsetMs`.

## Image

**Original**
- `probe`: ffprobe (ffmpeg decodes JPEG/PNG/WebP/AVIF, so no new image library); reject over 50 MP or the size cap.
- `indexChunk` (always one chunk): one SSCD vector of the full image, plus one of its horizontal mirror.

**Candidate sample:** page images, `og:image`, Lens result images; each capped in size.
- The candidate is indexed as the full image **plus a 2×2 grid of tiles** (5 vectors, `pos = tile index`). This catches the original sitting inside a screenshot, collage or meme, where a full-image vector would be diluted.

**Score:** best cosine over (original vectors × candidate vectors).
- **L2** when ≥ `VISUAL_MIN`; `scores.tile` records where in the candidate it matched, so the compare view can draw a box.
- No L3 for images: one picture has nothing to align.

**Discovery note:** words find films, but rarely photos, because pirates don't title a reposted photo with the photographer's name. For image-heavy owners, **Lens is the main source**. Creator mode onboarding asks for Lens opt-in, with its disclosure (PRD §6).

## Audio (v1.1)

**Original:** ffmpeg decodes to mono 8 kHz PCM. Then, in TypeScript with no native dependency:
1. STFT with a 1024-sample window.
2. Pick spectral peaks.
3. Pair each peak with a few later peaks; `hash = (f1, f2, Δt)` packed into 32 bits.
4. Store in `audio_hashes(asset_id, hash int4, t_ms)` with a btree index on `hash`. pgvector isn't used: exact hash lookup is the right tool here.

**Candidate:** the audio track of the video sample already downloaded (no extra fetch); for audio-only pages, the first N MB of the file.

**Score:** look up the candidate's hashes, then build a histogram of `asset_t − candidate_t`. The count in the best bucket, divided by the number of candidate hashes, gives `scores.audio`.
- Audio alone can reach L3 when the aligned audio seconds ≥ `ALIGN_MIN_SECONDS`.
- When video and audio agree on the same offset, that is the strongest evidence Shield produces.

## Document (later, P2)

**Original:** PDF only.
- `pdfinfo` probes it.
- `pdftotext -layout` extracts text per page.
- `pdftoppm -r 72` renders each page.

These are poppler system binaries, like ffmpeg (needs approval: new system dependency).

Per page:
- **Text:** normalise (lowercase, strip punctuation and whitespace), split into 5-word shingles, compute a MinHash of 128 values, store in `asset_pages(asset_id, pos=page, minhash int4[], embedding vector(512))`.
- **Picture:** SSCD vector of the rendered page. This catches scanned or photographed copies that have no text layer.

**Candidate:** PDFs linked from the page or the Telegram preview, first N pages only.

**Score:**
- A page matches if MinHash Jaccard ≥ `TEXT_MIN` or SSCD similarity ≥ `VISUAL_MIN`.
- Alignment runs over page numbers instead of seconds.
- **L3** when ≥ `PAGES_MIN` consecutive pages match in order; **L2** for any single matched page.

## Data model changes (to PRD §10.4)

```
assets           kind(video|image|audio|document)        -- was (image|video)
asset_frames     asset_id, pos, embedding vector(512)     -- rename t_ms → pos (ms for video, 0 for image)
candidate_frames candidate_id, pos, tile smallint, embedding vector(512)
audio_hashes     asset_id, hash int4, t_ms                -- v1.1
candidate_audio  candidate_id, hash int4, t_ms            -- v1.1
asset_pages      asset_id, pos, minhash int4[], embedding vector(512)   -- P2
candidate_pages  candidate_id, pos, minhash int4[], embedding vector(512) -- P2
```

The v1 migration covers video and image only. Audio and document tables arrive with their milestones (schema change after M0, so ask first).

## Limits (config, per instance)

| Kind | Original cap | Candidate cap |
|---|---|---|
| Video | 4 h, 20 GB (self-host), 2 GB (hosted) | 3 × 60 s windows or 50 MB, 60 s download timeout |
| Image | 50 MP, 50 MB | 15 MB each, 20 images per page |
| Audio | 4 h | Reuses the video sample, or 20 MB |
| Document | 2,000 pages, 200 MB | First 30 pages, 30 MB |

## Threat model

- **Malformed media** (decoder exploits, zip/pixel bombs):
  - probe before decode; size, pixel and duration caps
  - ffmpeg/poppler run only in the worker as a non-root user with a timeout and memory limit
  - temp files are deleted after each job
- **SSRF through media URLs:** only the downloader touches the network; ffmpeg and poppler get local paths only.
- **Untrusted text in PDFs or pages:** never rendered as HTML; extracted text is used only for shingles and LLM-2 (as data).

## Tests

- **Robustness suite** (PRD §12) per kind, with precision/recall reported per edit:
  - video edits: crop, 9:16 reframe, letterbox, caption bar, logo, colour shift, low-bitrate re-encode, trim, added intro, mirror
  - image edits: crop, screenshot-in-collage, watermark, mirror, colour filter
  - audio (v1.1): pitch ±5%, noise, low bitrate
  - document (P2): re-typeset text, scanned page
- **Alignment unit tests:** synthetic pair lists with a known offset, gaps and decoys.
- **Negatives:** different films of the same genre, trailer vs. the full film (must reach at most L2), and two different photos of the same landmark.
- **Security tests:** ffmpeg is never invoked with a URL; oversized and malformed files are rejected before decode.
