# Shield — Product Requirements Document

| | |
|---|---|
| **Product** | Shield (formerly "CopyMatch", the hackathon name) |
| **Status** | v2.0, built. Personal project; the scope below is what shipped, except where marked P2 |
| **Date** | 2026-12-01 |
| **Platform** | Web app (desktop Chrome first), self-hostable |
| **Licence** | Open source (Apache-2.0) |

> **Update 2026-12-08 ([ADR-0008](adr/0008-hosted-demo-self-host-product.md)):** there is no hosted instance. The public site is a static demo; Shield runs self-hosted with the user's own keys, and self-hosters can sign in with an owner password. "Hosted Creator mode" below is kept for history.

> **One-liner:** Shield finds pirated copies of your videos and images across the web, proves the match with visual fingerprints, and drafts the takedown notice for you to send. Use it hosted, or run it on your own server so your catalog never leaves the building.

> **Why v2:** v1 was scoped for a Firebase hackathon (Firebase AI Logic, Gemini Nano, App Check). That event is dropped. v2 keeps the product idea and picks the stack on merit: one language end to end, few moving parts, every component explainable. Decisions are recorded in [`docs/adr/`](adr/).

---

## 1. Background

### 1.1 Problem

When content is pirated, the owner today must:

1. Manually search the web, Telegram channels and video platforms for each copy.
2. Manually confirm each copy is really theirs (pirates crop, re-encode, overlay text, rename titles).
3. Manually find who to send a notice to (platform form, DMCA agent, host abuse contact).
4. Manually write a legally valid takedown notice, for every URL.
5. Manually re-check whether the content was removed.

Large studios pay enterprise vendors (often $10,000+/month) to do this. Independent and regional film producers, small OTT platforms and course creators cannot. The problem is acute in India: in 2026 the Ministry of Information & Broadcasting directed Telegram to remove 3,142 piracy channels (March), demanded platform-level action (July), and ordered 7,393 URLs blocked, including 4,996 Telegram channels (August). Industry estimates put Indian film-industry piracy losses at ~₹22,000 crore/year. Researchers report 5,000+ course-piracy groups on Telegram alone.

### 1.2 Approach

**Find candidates with words; prove the match with fingerprints; a human sends the notice.**

- Pirates must advertise a title to get viewers, and titles are public. So Shield searches with public metadata (titles, aliases, release tags).
- Search hits are only suspects. Shield downloads small public samples of each suspect, fingerprints them, and compares them with the owner's originals. A match is proven by visual similarity over time, not by a keyword.
- Every notice carries a statement under penalty of perjury, so Shield drafts and a human sends. Nothing is sent automatically.

---

## 2. Audience

### 2.1 Primary personas

**P1 — Regional / indie film producer or small OTT platform ("catalog owner")**
- Owns a catalog of films/episodes; titles are public, content is premium or pre-release.
- Main leak channels: Telegram public channels, piracy websites, YouTube re-uploads.
- Will not upload the catalog to a third party → uses **Self-host mode**.
- Needs: continuous discovery by title, reliable proof, bulk takedowns, removal tracking.

**P2 — Course creator / edtech educator**
- Sells paid video courses; courses leak to Telegram groups and file-sharing sites within days.
- Small team, no legal department, price-sensitive → uses **hosted Creator mode**.
- Needs: "tell me where my course leaked and help me take it down" with minimal effort.

### 2.2 Secondary persona

**P3 — YouTuber / photographer:** content already public, reposted without credit. Comfortable with reverse image search on their content.

### 2.3 Workspace modes

Each persona gets a home screen built for how they work. The app, data and routes are the same; the mode is a user preference set at onboarding and switchable in Settings (layout in [DESIGN.md §6.2](DESIGN.md)).

| Mode | Persona | Grouping | Experience |
|---|---|---|---|
| **Creator** | P3 YouTuber / photographer | Flat library | Guided: plain-language verdicts, card feed, proof one click away |
| **Course** | P2 course creator | Course → lessons; search terms on the course | Guided: per-course leak status, one case per leaking channel |
| **Catalog** | P1 producer / OTT | Series → episodes, or standalone titles | Pro: dense queue, title board, bulk actions, Focus Review |

### 2.4 Jobs to be done

1. *When my content leaks, I want to find every copy without manually searching, so I can act before it spreads.*
2. *When I find a suspected copy, I want proof it's mine, so I don't send a wrong (and legally risky) notice.*
3. *When I've confirmed a copy, I want the right notice for the right destination, ready to send.*
4. *After sending, I want to know whether it was removed, and see it if it reappears.*
5. *(P1)* *I want all of this without my catalog leaving my infrastructure.*

---

## 3. Market and competitors

| Segment | Examples | Offer | Price (public data, verify before citing externally) |
|---|---|---|---|
| Enterprise anti-piracy | Irdeto, Vobile, MarkMonitor, Friend MTS, PallyCon/DoveRunner, Red Points; India: Aiplex, Bytescare | Crawling, fingerprinting, takedowns, live piracy | Irdeto from **$10,000/mo** + usage; PallyCon/DoveRunner **$499/mo + $199/title** detection; others quote-only |
| Forensic watermarking | NAGRA NexGuard | Trace *who* leaked (pre-release), not discovery | Quote-only |
| Creator takedown services | DMCA.com, BranditScan, Rulta, Ceartas, remove.tech, Priveguard | Keyword/username scanning, human-reviewed notices | DMCA.com DIY **$10/mo**; BranditScan **$69–149/mo**; Rulta **$109–324/mo**; Ceartas ~**$39–69/mo**; remove.tech from **$99/mo** |
| Image theft | Pixsy, Copytrack, ImageRights | Reverse image monitoring + legal recovery | Pixsy free / ~$19+/mo + ~50% of recoveries |
| Platform built-ins | YouTube Content ID / Copyright Match, Meta Rights Manager | Platform-internal matching | Free but gated, siloed to one platform |
| Prevention (complement) | VdoCipher, Inkrypt, Gumlet | DRM/watermarking for course video | Quote-only; cannot stop screen recording |

### 3.1 Gaps Shield fills

1. **Price gap** between $10 DIY keyword tools and $10k+/month vendors.
2. **Self-hostable and open source:** a catalog owner can run the whole system on their own server. None of the vendors reviewed offer this.
3. **Telegram as a first-class source** (a paid add-on elsewhere; India's main piracy channel).
4. **Real visual fingerprint matching at creator price**, not only keyword matching.
5. **Cross-platform**, unlike siloed platform tools.
6. **Shows its work:** evidence level, similarity scores, side-by-side comparison, aligned timeline.

### 3.2 Positioning

> **Shield: open-source anti-piracy — fingerprints, evidence, takedown notices — for producers and educators priced out of $10k-a-month vendors. Run it yourself when your catalog can't leave the building.**

---

## 4. Goals and non-goals

### 4.1 Goals (v1)

- G1. The full loop works for real: **register → discover → verify → act → track removal.**
- G2. Two deployment modes from one codebase: **hosted Creator mode** and **Self-host mode** (§6).
- G3. Image and video support (audio fingerprint in v1.1, PDF documents later), each kind behind one media handler interface ([media pipelines](design/media-pipelines.md)).
- G3a. Three workspace modes (Creator, Course, Catalog) so each persona gets a home screen fit for its volume and vocabulary.
- G4. Every match explains itself: evidence level, scores, aligned frames.
- G5. Legally careful by design: human approval before every send, ownership attestation, fair-use/credit flags.
- G6. Production-quality engineering: typed end to end, tests (including a fingerprint robustness suite), ownership checks on every query, SSRF-safe fetching, budgets on paid APIs, no secrets in the repo.
- G7. The author can explain every component in an interview: no component whose behaviour is a black box to them.

### 4.2 Non-goals (v1)

- Mobile apps, browser extension, desktop app.
- Instagram / TikTok as discovery sources.
- Forensic watermarking; live-stream piracy.
- Auto-sending notices.
- Downloading full videos from platforms whose terms forbid it (e.g. YouTube); downloading torrents (listing metadata only).
- Legal representation, litigation, monetary recovery or licensing.
- Teams/organizations UI (data model allows it later).
- Training ML models. Shield uses a pre-trained descriptor (SSCD).

---

## 5. Product principles

1. **Words find, fingerprints prove.** No notice is suggested on keyword evidence alone without explicit human review.
2. **Privacy is a deployment choice, enforced by architecture.** Hosted mode states what leaves the browser; Self-host mode keeps everything on the owner's server.
3. **Show the work.** Every match shows its evidence level, scores and aligned frames.
4. **A human always sends.** Shield drafts, the owner decides.
5. **AI is optional and narrow.** The LLM helps with two text tasks (§8). Matching never depends on it, and the app works with no LLM key.
6. **Claim only what's demonstrated.** Roadmap items are labelled as roadmap.

---

## 6. Modes and data residency

Both modes run the same code. Self-host is a deployment (`docker compose up` on the owner's machine or server), not a separate product.

| Data | Hosted Creator mode | Self-host mode |
|---|---|---|
| Original image/video | Uploaded to Shield's server, owner-only storage | Stays on the owner's server |
| Frame embeddings of originals | Shield's Postgres | Owner's Postgres |
| Search terms (titles, aliases, keywords) | Sent to search providers (TinyFish, YouTube) | Same — public metadata only, reviewed by the user |
| Keyframes for reverse image search | Sent to Google Lens via SerpApi, **only if the user enables it** (disclosed in UI) | Off by default |
| Candidate (suspect) media | Public content, downloaded and fingerprinted by the server | Same, by the owner's server |
| LLM input | Public metadata and public candidate page text only — never original media | Same, or no LLM at all |
| Owner legal identity (name, address, signature) | Stays in the browser (IndexedDB); inserted into the notice client-side | Same |

What leaves a Self-host install: search queries made of public titles, and requests to public candidate URLs. Nothing derived from the originals.

---

## 7. User experience

### 7.1 Core flow

```
Sign in → Library → Scan → Matches → Review (side-by-side) → Take action → Track removal
```

### 7.2 Screens

1. **Onboarding:** "What are you protecting?" (sets the workspace mode, §2.3) → upload images/videos (or, Self-host, point at a server folder) → review search profile → optional legal identity → first scan starts.
2. **Home:** a work queue whose layout depends on the mode: Creator card feed, Course per-course leak status, Catalog dense queue + title board.
3. **Library:** assets with fingerprint status, last scan, match counts.
4. **Asset detail:** metadata, search profile (titles, aliases, keywords — editable), match history.
5. **Scans:** "Scan now" (per asset or all); live progress per source; run history.
6. **Matches:** list/filter by evidence level, platform, status, asset.
7. **Match review:** side-by-side compare, aligned frame strip, similarity scores, page context (uploader, credit, licence hints). Actions: Confirm · Dismiss · Dismiss & allowlist · Take action.
8. **Take action:** route chosen from the route table (§9.5), notice drafted from template, owner edits, confirms both legal statements, then **Open email** (mailto), **Copy notice**, or **Open platform form** with the notice copied.
9. **Cases:** notices with status Sent → Removed ✓ / Still live / Reappeared.
10. **Settings:** workspace mode and Guided/Pro, legal identity (stored in this browser), scan frequency (off/daily/weekly), sources (Lens on/off), allowlist, connected accounts.

### 7.3 UX requirements

- Empty, loading, error and partial states on every screen; long jobs show progress and can be cancelled.
- Accessible: keyboard navigable, sufficient contrast, labelled controls.
- English UI. Visual design in [DESIGN.md](DESIGN.md).

---

## 8. Intelligence

### 8.1 Matching (no LLM)

| Step | How | Why |
|---|---|---|
| Frame sampling | ffmpeg: 1 frame/second plus scene-change frames, scaled down | One fps is the sampling rate used by the SSCD video baselines; scene changes catch short shots |
| Frame descriptor | **SSCD** (Meta, CVPR 2022) ResNet-50 descriptor, 512-d, run on CPU with `onnxruntime-node` in a worker thread | Built and trained for copy detection; robust to crops, overlays, re-encodes where PDQ fails (v1 found caption bars defeat PDQ). See ADR-0003 |
| Nearest neighbours | pgvector cosine search over candidate frames vs asset frames | Same database as everything else |
| Temporal alignment | For a candidate video, find the longest run of frames whose best matches move forward in time on the original (allowing gaps for trims/intros) | Distinguishes "same film" from "one similar shot"; handles trims, compilations, added intros |
| Audio (v1.1) | Landmark (spectral peak pair) fingerprint written in TypeScript, matched by offset histogram | Audio survives camcorder recordings and crops better than video |
| Image | SSCD on the full original (+ mirror); candidates indexed as full image + 2×2 tiles to catch screenshots and collages. Tops out at L2 | One picture has nothing to align |
| Document (P2) | Per page: MinHash of text shingles + SSCD of the rendered page; alignment over page order | Catches re-typeset and scanned copies |

Per-kind details, limits and tests: [design/media-pipelines.md](design/media-pipelines.md).

### 8.2 LLM features (optional)

One cheap model behind one module (`server/src/llm.ts`), structured output validated with zod, one retry. If no key is configured, these features are skipped and the UI says so.

| # | Feature | Input | Output | Without LLM |
|---|---|---|---|---|
| LLM-1 | **Query expansion** — transliterations, dubbed versions, misspellings, release tags (HDRip, WEB-DL, CAMRip), aliases | Public title, language, year | Extra search terms for user review | User enters aliases manually; built-in release-tag list still applied |
| LLM-2 | **Page context** — uploader, credit given, licensing language, commentary/review (fair-use signal) | Candidate page text (untrusted) | `{credited, licenseHint, fairUseHint, reasons[]}` | Context panel shows raw page title/description only |

Rules: candidate page text is untrusted data, wrapped as data in the prompt; output is schema-validated and never executed or rendered as HTML. Original media is never sent to an LLM.

### 8.3 Not AI on purpose

- **Takedown route:** a maintained lookup table (platform → route) plus the US Copyright Office DMCA agent directory and host abuse contacts from RDAP/WHOIS. Deterministic and auditable.
- **Notice text:** a template with fixed legal fields (§9.6). An LLM adds risk, not value, to a legal document.

---

## 9. Discovery, matching, takedown

### 9.1 Discovery principle

**Find candidates with words; prove the match with fingerprints.**

### 9.2 Sources (one adapter interface)

| Source | Use | Default |
|---|---|---|
| **TinyFish Search** | Web search with expanded queries, including `site:t.me "<title>"` and known-piracy-site queries | On |
| **TinyFish Fetch** | Fetch candidate pages (JS-rendered), extract media links; Telegram public channel previews (`t.me/s/<channel>`) | On |
| **YouTube Data API** | Re-uploads by title/keyword; thumbnails for fingerprinting | On |
| **SerpApi Google Lens** (`exact_matches`) | Reverse image search with asset keyframes | Off; user opts in (sends keyframes to a third party) |
| **Known-piracy-site list** | Configurable domains queried directly via TinyFish | On |

Rules: torrents and indexes → listing metadata only, never download. No full-video download from YouTube (thumbnails only). Respect provider rate limits; per-user daily budgets. Provider limits change (TinyFish's free limits changed several times in 2026), so every adapter records its own errors and quota state.

### 9.3 Candidate media

| Candidate | What Shield fingerprints |
|---|---|
| YouTube video | Thumbnails (default + auto-generated frame thumbnails) |
| Telegram post | Preview image / video thumbnail; direct video sample if the preview exposes one |
| Web page | Page images, `og:image`, direct video files or HLS streams: first N MB / M minutes only |

All downloads go through Shield's own downloader with SSRF protection (§10.5), size and time caps. Candidate fingerprints are cached by normalized-URL hash and shared across users (public content).

### 9.4 Evidence ladder

| Level | Signals | Allowed action |
|---|---|---|
| **L1 — Intent** | Title/alias match + piracy release tags in title/snippet | Watchlist; notice only after explicit human review |
| **L2 — Visual** | SSCD similarity ≥ threshold on thumbnails / preview images / single frames | Notice (prefilled) |
| **L3 — Aligned** | Aligned run of ≥ N seconds of frames (+ audio in v1.1) | High-confidence notice + evidence pack |

Thresholds are config values tuned on the robustness test set (§12), not guesses.

### 9.5 Takedown routing

| Target | Route |
|---|---|
| Google Search result | Google DMCA delisting webform (notice copied, form opened) |
| Telegram channel/post | Telegram copyright email (verify current address) + in-app report guidance |
| YouTube | YouTube copyright webform (notice copied, form opened) |
| Website | Site's designated DMCA agent (US Copyright Office directory) and host/registrar abuse contact (RDAP) |
| Indian intermediaries | India notice template (Copyright Act s.52(1)(c) / Copyright Rules 2013 r.75; IT Rules grievance officer) — **requires legal review before shipping** |

v1 sends nothing itself: the owner sends from their own mail client (mailto with the notice prefilled) or the platform form. This keeps the owner as the sender of record and avoids running mail infrastructure.

### 9.6 Notice content (US DMCA §512(c)(3))

Signature; identification of the copyrighted work; identification and URL of the infringing material; owner contact information; good-faith belief statement; accuracy statement and authorization **under penalty of perjury**. The UI requires explicit confirmation of the last two. UI states that notices are templates, not legal advice.

### 9.7 Removal tracking

After a notice is marked sent, the re-check job fetches the URL on a schedule: **Removed ✓** (404/410, or the media no longer matches), **Still live** (offer follow-up), or **Reappeared** (new match linked to the old case).

---

## 10. Architecture

### 10.1 Stack

| Layer | Choice |
|---|---|
| Language | TypeScript everywhere (ADR-0001) |
| Frontend | React + Vite SPA, React Router, TanStack Query, Tailwind v4 + shadcn/ui (DESIGN.md §13) |
| Backend | Node 22 LTS + Express 5 |
| Validation / shared types | zod schemas in `packages/shared`, used by API and web |
| Database | PostgreSQL + pgvector — app data, frame vectors, job queue (ADR-0002) |
| DB access | Plain SQL with a typed query helper (e.g. `postgres` / Kysely — pick in plan P1); SQL migration files |
| Media | ffmpeg / ffprobe (system binary, called via child process) |
| Descriptor | SSCD exported once to ONNX; `onnxruntime-node` in a worker thread (ADR-0003) |
| Jobs | `jobs` table, workers claim with `SELECT … FOR UPDATE SKIP LOCKED`; scheduler sets `run_at` |
| Auth | Google OAuth (authorization code flow), server sessions in Postgres, httpOnly cookies |
| Storage | Railway Bucket, S3-compatible, browser uploads via presigned `PUT` (hosted) / local disk volume (Self-host), behind one small interface |
| Deploy | Self-host: docker compose (`api` + `worker` from one Dockerfile, `pgvector/pgvector` Postgres), the API serves the SPA, optional Caddy. Public demo: static SPA build on **Vercel** with recorded data, no backend (ADR-0008, superseding ADR-0007) |
| Tests | Vitest (unit + fingerprint robustness suite), Supertest for API, one Playwright happy path |

### 10.2 Repo layout (pnpm workspace)

```
web/              React SPA
server/           Express API + worker entry point (same codebase, two processes)
  src/sources/    TinyFish, YouTube, SerpApi adapters (one interface)
  src/media/      ffmpeg sampling, SSCD inference, alignment
  src/jobs/       queue, scan job, recheck job, scheduler
packages/shared/  zod schemas and types
db/migrations/    SQL migrations
models/           SSCD ONNX file (downloaded by script, not committed) + export script
docker-compose.yml   self-host (and local dev db)
Dockerfile           one image, two start commands (api, worker)
web/vercel.json      static demo build (VITE_DEMO=1) + SPA fallback
```

### 10.3 Scan pipeline (worker)

```
Trigger (Scan now | schedule) → insert scan + per-asset jobs
  → expand queries (saved terms + LLM-1 if enabled + release tags)
  → query sources via adapters
  → normalize + dedupe URLs (skip allowlisted, skip already-seen within window)
  → fetch pages (TinyFish Fetch), extract media links
  → download samples (SSRF-safe, capped) → ffmpeg frames → SSCD vectors (cached by url_hash)
  → pgvector nearest neighbours vs the asset's frames → alignment → evidence level
  → write matches (status: new) → LLM-2 page context if enabled
```

The API process never runs ffmpeg or inference; only the worker does. The web app polls scan progress (SSE later if needed).

### 10.4 Data model (Postgres, initial)

```
users            id, email, name, google_sub, workspace_mode(creator|course|catalog),
                 experience(guided|pro), created_at
collections      id, owner_id, kind(course|series), title, aliases[], year, language
sessions         id, user_id, expires_at
assets           id, owner_id, collection_id NULL, position, kind(video|image|audio|document), title, aliases[], year, language,
                 storage_key, duration_s, fp_status(pending|ready|failed), created_at
asset_frames     asset_id, pos, embedding vector(512)              -- HNSW (cosine); pos = ms (video) or 0 (image)
search_terms     id, asset_id NULL, collection_id NULL, term, source(user|llm|tag), approved
scans            id, owner_id, trigger(manual|schedule), status, counts jsonb, errors jsonb,
                 started_at, finished_at
candidates       id, url, url_hash UNIQUE, platform, page_title, fetched_at, media jsonb
candidate_frames candidate_id, pos, tile, embedding vector(512)    -- HNSW (cosine)
matches          id, asset_id, candidate_id, scan_id, evidence(L1|L2|L3),
                 scores jsonb {visual, alignedSeconds, audio}, context jsonb,
                 status(new|confirmed|dismissed|actioned|removed), created_at
cases            id, owner_id, match_ids[], route jsonb, notice_text, sent_at,
                 status(draft|sent|removed|still_live|reappeared), checked_at
allowlist        id, owner_id, kind(domain|channel|url), value, reason
jobs             id, kind, payload jsonb, run_at, attempts, locked_by, locked_at,
                 status(queued|running|done|failed), last_error
```

Audio (`audio_hashes`) and document (`asset_pages`) tables arrive with their milestones; see [media pipelines](design/media-pipelines.md). A search term belongs to exactly one of asset or collection (CHECK constraint).

`owner_id` on every user-owned row; single-user ownership in v1, a `workspace_id` can replace it later.

### 10.5 Security

- **Ownership on every query:** every read/write filters by the session user's id; tested per endpoint (a second user cannot read or mutate the first user's rows).
- **Input validation:** zod at every trust boundary — API bodies, query params, source adapter responses, fetched page data, LLM output.
- **SSRF:** Shield's downloader allows http(s) only, resolves DNS once and connects to the resolved IP, blocks private/loopback/link-local/metadata ranges, re-validates every redirect, caps size and time.
- **Untrusted content:** fetched HTML is never rendered; only extracted fields are shown, escaped. Page text reaching the LLM is treated as data.
- **Sessions:** httpOnly, Secure, SameSite=Lax cookies; CSRF protection on state-changing routes; OAuth `state` + PKCE.
- **Secrets:** env vars on the server (`.env` never committed; `.env.example` lists names only).
- **Abuse and cost:** per-user daily budgets on paid/limited APIs; rate limits on scans and notice drafting; audit log of notices marked sent.
- **Uploads:** presigned `PUT` URLs are issued only after an ownership check, for one random key, with a short expiry and the declared size/content-type signed in; size/type limits, files probed with ffprobe before processing, stored under random keys, served only to the owner.

---

## 11. Functional requirements

**P0** = MVP loop, **P1** = should ship in v1, **P2** = later.

| ID | Requirement | Pri |
|---|---|---|
| FR-1 | Google sign-in, sessions, sign-out | P0 |
| FR-2 | Upload images/videos to owner-only storage; Self-host: import from a server folder | P0 |
| FR-3 | Fingerprint job: ffmpeg sampling + SSCD vectors stored in pgvector, with progress | P0 |
| FR-4 | Search profile: titles, aliases, keywords, release tags; user review/edit | P0 |
| FR-4a | Workspace mode (Creator / Course / Catalog) set at onboarding, switchable; mode-specific home, vocabulary and defaults | P0 |
| FR-4b | Collections: course → lessons, series → episodes; search terms on the collection; one case can cover several matched lessons | P0 |
| FR-5 | "Scan now": TinyFish Search/Fetch, YouTube, Telegram previews | P0 |
| FR-6 | Candidate download (SSRF-safe), fingerprint, cache by URL hash | P0 |
| FR-7 | Matching: nearest neighbours + temporal alignment + evidence level | P0 |
| FR-8 | Matches list with filters and statuses | P0 |
| FR-9 | Side-by-side review with aligned frame strip and scores | P0 |
| FR-10 | Dismiss and allowlist | P0 |
| FR-11 | Route table + notice template, legal identity filled in the browser, both legal confirmations | P0 |
| FR-12 | Send via mailto / copy / open platform form; mark sent; case created | P0 |
| FR-13 | Cases list | P0 |
| FR-14 | Robustness test suite for matching (§12) | P0 |
| FR-15 | LLM-1 query expansion (optional key) | P1 |
| FR-16 | LLM-2 page context (optional key) | P1 |
| FR-17 | Scheduled scans (off/daily/weekly) and removal re-checks | P1 |
| FR-18 | SerpApi Lens reverse image search (opt-in) | P1 |
| FR-19 | Docker compose self-host install with docs | P1 |
| FR-20 | YouTube channel import + ownership verification (`youtube.readonly`) | P1 |
| FR-21 | Audio landmark fingerprint | P2 (v1.1) |
| FR-22 | Email digest of new matches / removals | P2 |
| FR-23 | India notice template (after legal review) | P2 |
| FR-24 | Fingerprint-only CLI: index a local catalog and upload only vectors to a hosted instance | P2 |
| FR-25 | PDF document fingerprinting (text MinHash + rendered-page SSCD) | P2 |

---

## 12. Non-functional requirements

| Area | Requirement |
|---|---|
| Accuracy | Robustness suite of edited variants (crop, 9:16 reframe, letterbox, caption bar, logo overlay, colour shift, re-encode at low bitrate, trim, intro insert, mirror). Track precision/recall per edit; target ≥ 95% precision at L2/L3 |
| Performance | Fingerprinting runs in the worker, never in the API process; a 2-hour film fingerprints in minutes on the Railway worker CPU (measure in M1 and record the number) |
| Cost | Free tiers first (TinyFish free Search/Fetch, YouTube quota, SerpApi free 250/mo); per-user budgets; candidate fingerprints cached globally |
| Reliability | Jobs are idempotent and retried with backoff; one failing source doesn't fail the scan, it's recorded per source |
| Observability | Structured JSON logs (no secrets, no notice PII); per-scan metrics (queries, candidates, matches, errors, API spend); `/healthz` |
| Privacy | Hosted: disclosures before upload and before enabling Lens. Self-host: no outbound request carries original media or its vectors (checked by a test that inspects adapter calls) |
| Accessibility | WCAG 2.1 AA basics |
| Quality gates | `pnpm typecheck`, `pnpm lint`, `pnpm test` (unit, robustness, API ownership tests), one Playwright happy path — run in CI |

---

## 13. Legal, ethics, abuse prevention

- **Ownership:** uploaded assets require an explicit ownership attestation before any notice. YouTube-linked assets (FR-20) are marked verified.
- **Fair use / credit:** LLM-2 flags commentary, review and credited reposts → shown low priority with a warning.
- **Human in the loop:** no automatic sending, ever. Perjury statement requires explicit confirmation.
- **Platform terms:** no full-video downloads from YouTube; torrents metadata only; respect rate limits.
- **Disclosure:** hosted mode states what goes to which provider (search terms to TinyFish/YouTube; keyframes to SerpApi only when Lens is enabled; page text to the LLM provider when enabled).
- **Not legal advice:** notices are templates; UI says so.
- **Abuse:** rate limits on notices; audit log of sent notices.

---

## 14. Milestones (order, not dates)

| # | Milestone | Exit criteria |
|---|---|---|
| M0 | Foundation | pnpm workspace, docker compose (Postgres + pgvector), migrations, Express + React skeleton, Google sign-in, sessions, ownership-tested `/me`, CI green |
| M1 | Fingerprint engine | ffmpeg sampling, SSCD ONNX in worker thread, alignment; robustness suite passing targets; timing recorded |
| M2 | Assets | Upload / folder import, fingerprint job with progress, Library + asset detail, search profile |
| M3 | Scan pipeline | Jobs table + worker, source adapters, SSRF-safe downloader, candidate cache, matching, evidence levels, Scans view |
| M4 | Review | Matches list, filters, compare view with aligned strip, confirm/dismiss/allowlist, Focus Review |
| M5 | Action + cases | Route table, notice template, browser-side identity fill, send paths, cases |
| M6 | Automate | Scheduled scans, removal re-check, LLM-1/LLM-2, Lens opt-in |
| M7 | Harden + deploy | All states from DESIGN.md §10, a11y pass, review agents (security, architect, prod-readiness), Vercel + Railway deploy (ADR-0007), self-host README |

---

## 15. Success metrics

- **Match precision:** confirmed / (confirmed + dismissed) at L2/L3.
- **Time to first match** after registering an asset.
- **Takedown effectiveness:** % of sent notices with Removed ✓ within 7 days.
- **Cost per scan** (paid API spend / scans).

---

## 16. Limitations and roadmap

**Known limitations:**
1. *Closed platforms limit automated search* (Instagram, private Telegram groups) → multiple public sources plus reverse image search; extension and partnerships on roadmap.
2. *Candidate media is sampled, not full* → L3 needs a candidate that exposes enough video; thumbnail-only candidates top out at L2.
3. *Heavily re-edited content* (mirrored + cropped + re-coloured) → SSCD handles common edits; audio in v1.1 adds an independent signal.

**Roadmap:** audio fingerprint (v1.1); fingerprint-only CLI for hosted users with private catalogs; team workspaces; Google TCRP bulk delisting; counter-notice assistant; license-instead-of-takedown; browser extension.

---

## 17. Open items to verify during build

- SSCD licence and the ONNX export: which checkpoint (`sscd_disc_mixup` vs `sscd_disc_large`), output parity between PyTorch and ONNX on test images (ADR-0003).
- SSCD CPU throughput on the Railway worker and its monthly cost under load; whether to cap frames per film.
- Vercel external rewrite limits (body size, timeout) for proxied API calls (ADR-0007).
- TinyFish Search/Fetch current limits and terms; whether Fetch exposes media URLs on `t.me/s` pages reliably.
- SerpApi: whether Lens `exact_matches` counts as one search per call on the free plan.
- YouTube Data API quota: `search.list` costs 100 units; ~100 searches/day on the default quota — enough for a personal instance, budget accordingly.
- Current Telegram copyright contact and process.
- pgvector HNSW index size/recall at expected frame counts.

---

## 18. References

- SSCD paper: https://arxiv.org/abs/2202.10261 · code: https://github.com/facebookresearch/sscd-copy-detection
- 2023 Video Similarity Challenge (SSCD frame baseline): https://arxiv.org/abs/2306.09489
- pgvector: https://github.com/pgvector/pgvector
- onnxruntime-node: https://onnxruntime.ai/docs/get-started/with-javascript/node.html
- TinyFish (Search and Fetch free): https://tinyfish.ai/blog/search-and-fetch-are-now-free-for-every-agent-everywhere · docs: https://docs.tinyfish.ai/
- YouTube Data API quota costs: https://developers.google.com/youtube/v3/determine_quota_cost
- SerpApi Google Lens: https://serpapi.com/google-lens-api · pricing: https://serpapi.com/pricing
- Telegram piracy enforcement (India): https://www.exchange4media.com/media-others-news/govt-directs-takedown-of-7393-piracy-urls-including-4996-telegram-channels-157011.html · https://www.theweek.in/news/sci-tech/2026/07/04/telegram-piracy-crackdown-ott-content-protection.html
- Telegram piracy research (Anti-RIP): https://arxiv.org/html/2605.08418
- US Copyright Office DMCA agent directory: https://dmca.copyright.gov/osp/
- Google TCRP FAQ: https://services.google.com/fh/files/misc/tcrp-faq.pdf
- Competitor pricing sources: Irdeto https://aws.amazon.com/marketplace/pp/prodview-3qbbmjsilzuvi · PallyCon https://pallycon.com/pricing · DMCA.com https://intercom.help/dmca/en/articles/2042976 · BranditScan review https://owlwebmasters.com/en/services/branditscan/ · DMCA services compared https://ipzest.app/blog/dmca-takedown-services-compared
