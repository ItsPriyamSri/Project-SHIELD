# Shield

**Find the copies. Prove they're yours. Send the notice.**

Shield looks for pirated copies of your videos and photos across the web,
Telegram and YouTube. It checks each copy frame by frame against your
original, writes the takedown notice for you, and keeps checking until the
copy comes down. You send the notice yourself. Shield never sends anything on
your behalf.

Shield runs on your own machine, with your own API keys, so your catalog never
leaves the building. To see it first, open the
[demo](https://shield-piracy.vercel.app): a real scan of *Big Buck Bunny*
you can click through, with nothing saved and no sign-up.

<p align="center">
  <img src="docs/screenshots/04-home.png" width="49%" alt="Work queue: a pirated copy of Night Orbit next to the original, with 40 seconds of footage matched in order">
  <img src="docs/screenshots/06-take-action.png" width="49%" alt="Take action: the drafted takedown notice, filled in with the owner's details from the browser">
</p>

---

## The problem

When a film or a course leaks, the owner usually has to do all of this by
hand, for every single link:

1. Search piracy sites, Telegram channels and YouTube for the title.
2. Work out whether each hit is really their video. Pirates crop, mirror,
   re-encode, add a logo or a new intro, and rename the file.
3. Find out who to send the notice to: a platform form, the site's DMCA
   agent, or the host's abuse contact.
4. Write a notice that holds up legally.
5. Come back a week later to see whether the copy is still up.

Big studios pay enforcement vendors thousands of dollars a month to do this.
Independent producers, small OTT platforms and course creators can't, so most
leaks just stay up.

## What Shield does

| | |
| --- | --- |
| **Searches by title** | Pirates have to advertise a title to get viewers. Shield searches for your titles, aliases and the release tags pirates use ("HDRip", "full course", "free download"). |
| **Proves the match** | A search hit is only a suspect. Shield downloads a small piece of the suspect video, fingerprints it, and lines it up against your original second by second. |
| **Shows its working** | Every match says how sure it is and why: side-by-side frames, a slider, onion skin, a difference view, and a strip showing which moments line up. |
| **Drafts the notice** | One notice per site or channel, addressed to the right place (Google Search removal, YouTube, Telegram, or the host's abuse contact). Copy it, open the form, send it yourself. |
| **Tracks removal** | Once you mark a notice as sent, it becomes a case. Shield checks every day and tells you when the copy is gone, or when it comes back. |

<p align="center">
  <img src="docs/screenshots/05-matches.png" width="49%" alt="Matches: the review queue with the slider comparison open">
  <img src="docs/screenshots/07-case.png" width="49%" alt="A case: timeline of the notice and the daily re-check">
</p>

## How a match is proven

Words find suspects. Fingerprints decide.

Each original is sampled at one frame per second, plus extra frames at scene
changes. Every frame goes through [SSCD](https://github.com/facebookresearch/sscd-copy-detection),
a copy-detection model from Meta that still recognises a frame after cropping,
colour changes, overlays and re-encoding. Each frame becomes a 512-number
vector stored in Postgres with pgvector.

When a suspect page turns up, Shield samples the video it links to and
fingerprints those frames the same way. Then:

1. For each frame of the copy, pgvector finds the closest frames of your
   original.
2. Each pair votes for a time offset ("the copy's 0:12 is your 1:47").
3. Shield takes the offset with the most votes and the longest run of frames
   that agree with it, allowing for cuts and an added intro.

The result is one of three evidence levels:

| Level | Meaning | What you can do |
| --- | --- | --- |
| **L1 · Intent** | The title or tags point at your work, but there is no picture proof yet. | Review it yourself before acting. |
| **L2 · Visual** | Individual frames or a thumbnail look like yours. | Send a notice. |
| **L3 · Aligned** | At least 15 seconds of your footage appears in the same order. | Send a notice with the strongest evidence. |

A trailer reaction video that only mentions the title stays at L1. A cropped,
mirrored, re-encoded rip of the whole film reaches L3. That difference is the
point: you shouldn't send a notice, under penalty of perjury, on a keyword
match.

The thresholds come from a robustness suite in
[server/test/robustness.test.ts](server/test/robustness.test.ts). It generates
edited copies of a clip (crop, 9:16 reframe, letterbox, caption bar, logo,
colour shift, low bitrate, trim, added intro, mirror) and measures precision
and recall on each edit.

## Built for how you work

<p align="center">
  <img src="docs/screenshots/02-onboarding.png" width="49%" alt="Onboarding: choose between videos and photos, online courses, or films and series">
  <img src="docs/screenshots/03-upload.png" width="49%" alt="Uploading two originals, with the ownership confirmation">
</p>

The data underneath is the same for everyone. The home screen and the
wording change with what you're protecting:

- **Videos and photos.** For YouTubers and photographers: a plain feed of where
  your work showed up, with a verdict in everyday words.
- **Online courses.** Lessons live inside a course, search terms sit on the
  course, and you get one notice per leaking Telegram channel instead of one
  per lesson.
- **Films or series.** A dense work queue with bulk actions and keyboard review
  (J and K to move, C to confirm, D to dismiss, A to take action).

You can switch between Guided (plain words, one step at a time) and Pro
(evidence levels, scores and shortcuts) whenever you like.

## Private by design

- **Your legal identity stays in your browser.** A notice must carry your name,
  address and signature. Shield keeps them in the browser's own storage and
  fills them in on your screen. The server stores the notice with placeholders
  and never sees the real values.
- **Your originals stay where you put them.** The videos, the fingerprints
  and the matches never leave the machine Shield runs on. Shield doesn't send
  original media or its fingerprints to any third party, and the search
  sources only ever see your search terms.
- **Suspect pages are treated as hostile.** Shield never renders the HTML it
  fetches; it only reads media links and the title out of it. Every download
  goes through one guarded downloader that blocks private and internal
  addresses, re-checks every redirect, and caps size and time. ffmpeg only
  ever reads local files.
- **A person always sends.** Nothing is sent automatically, and the notice
  can't be marked as sent until you tick both legal statements yourself.
- **Everything is scoped to you.** Every query is filtered by the signed-in
  user. Deleting your account deletes your originals, fingerprints, matches
  and cases.

<p align="center">
  <img src="docs/screenshots/08-cases.png" width="49%" alt="Cases: each sent notice, its status and when it was last checked">
  <img src="docs/screenshots/01-sign-in.png" width="49%" alt="Sign in with the owner password">
</p>

## What Shield is not

It isn't a law firm and it doesn't give legal advice. It doesn't send notices
for you, download whole videos from YouTube, or touch torrents beyond reading
their titles. It doesn't watermark your content or watch live streams. If you
need any of those, you need a different tool, or a lawyer.

---

## Run it yourself

You need Docker (or Podman) and Git. Everything runs on your computer: the
database, the fingerprinting and the searches. There is no Shield server to
send anything to.

```bash
git clone https://github.com/ItsPriyamSri/Project-SHIELD.git shield && cd shield
cp .env.example .env
```

Open `.env` and set four things:

- `OWNER_PASSWORD`: the password you'll sign in with, 12 characters or more.
- `SIGNING_SECRET`: any long random string (`openssl rand -hex 32` makes one).
- `PUBLIC_URL=http://localhost:8080`
- Your search keys. Each one is optional, and a source without a key is
  simply skipped:
  - `TINYFISH_API_KEY` searches the web and Telegram. Free at
    [tinyfish.ai](https://tinyfish.ai).
  - `YOUTUBE_API_KEY` searches YouTube. Free in Google Cloud: enable
    *YouTube Data API v3*, then create an API key. The daily quota is
    about 100 searches.
  - `SERPAPI_API_KEY` adds Google Lens image search. Paid; leave it empty
    if you don't need it.

Then start it:

```bash
docker compose --profile app up -d --build
```

Open http://localhost:8080 and sign in with your password. The first build
takes a few minutes: it downloads the fingerprint model and checks its
SHA-256.

To reach it from other devices, run it on a server and add
`--profile tls` with `SHIELD_DOMAIN=your.domain` and `TRUST_PROXY=1` for
automatic HTTPS. Google
sign-in is there too if you'd rather use it: set `GOOGLE_CLIENT_ID` and
`GOOGLE_CLIENT_SECRET`, with the redirect URI
`$PUBLIC_URL/api/auth/google/callback`, and set `OWNER_EMAIL` to your Google
address. Only that account can sign in.

## For developers

**Built with:** TypeScript end to end in a pnpm workspace. React 19, Vite,
TanStack Query and Tailwind v4 on the front end. Node 22 and Express 5 on the
back end, run as two processes from one codebase: an API, and a worker that
does all the ffmpeg and model work. PostgreSQL with pgvector holds the app
data, the frame vectors and the job queue (`FOR UPDATE SKIP LOCKED`, so there
is no Redis). SSCD runs on `onnxruntime-node`.

Search sources sit behind one adapter interface: TinyFish for the web and
Telegram, the YouTube Data API, and SerpApi Google Lens (off unless you turn
it on). Any source without a key is skipped. An LLM is optional and has
exactly two jobs: suggesting extra search terms for you to approve, and
reading a suspect page's context, for example whether it looks like a review.
See [ADR-0006](docs/adr/0006-llm-optional-two-uses.md).

### Run it on your computer

You need Node 22.18 or newer, pnpm, ffmpeg, and Docker or Podman.

```bash
pnpm install
docker compose up -d db
cp .env.example .env        # AUTH_DEV_LOGIN=1 gives you a local email sign-in
pnpm dev                    # migrates, then starts the API and worker on :8080 and the web app on :5173
```

Open http://localhost:5173 and sign in with any email under **Local
development sign-in**.

The fingerprint model is a one-time export, described in
[models/README.md](models/README.md). Without it, development runs fall back
to a tiny descriptor that only matches near-identical copies.

**No API keys?** Run Shield against a fake internet: a local server with a few
pirate pages serving edited copies of a test clip.

```bash
node e2e/fixture-server.ts
FIXTURE_SOURCES=1 FIXTURE_BASE_URL=http://127.0.0.1:4599 pnpm dev
```

Upload `e2e/.fixtures/original.mp4`, press **Scan now**, and you'll get the
matches shown in the screenshots above.

### Test it

```bash
pnpm typecheck && pnpm lint && pnpm test
```

```bash
pnpm e2e
```

`pnpm test` runs the unit tests (frame alignment, the SSRF guard, the job queue) and
API integration tests against a real Postgres. The integration tests sign in as
two users and check that neither can read or change the other's data. `pnpm e2e`
is one Playwright run through the whole loop: sign in, upload, scan, L3 match,
notice, case.

### Where things are

| Folder | What is in it |
| --- | --- |
| `web/` | The React app |
| `server/src/http/` | The API: routes, sessions, sign-in (owner password or Google), CSRF checks |
| `server/src/jobs/` | The worker's jobs: fingerprint, scan, check a candidate, re-check a case |
| `server/src/media/` | ffmpeg wrappers, the SSCD model, frame alignment |
| `server/src/sources/` | One adapter per search source |
| `server/src/net/download.ts` | The only code allowed to fetch a suspect URL |
| `packages/shared/` | zod schemas shared by the web app and the server |
| `db/migrations/` | Plain SQL migrations |
| `e2e/` | The fixture internet, the Playwright test and the demo recorder |
| `web/src/demo/` | The static demo's recorded data and in-memory API |

### Deploy

**Self-host** is described in [Run it yourself](#run-it-yourself): one
origin, where the API also serves the web app. Compose always runs it with
`NODE_ENV=production`, which refuses to start with dev sign-in or the fixture
sources turned on, or with no sign-in method configured. The image uses
`models/sscd_disc_mixup.onnx` if you exported one; otherwise it downloads the
copy published on this repo's v2.0.0 release and checks its SHA-256.

**The demo** on Vercel is a static build of `web/` with no backend
([ADR-0008](docs/adr/0008-hosted-demo-self-host-product.md)). The API layer
answers from a snapshot recorded from a real local run, and changes stay in
the visitor's tab. To re-record it after changing the UI:

```bash
pnpm demo:capture      # with a local instance running; needs OWNER_PASSWORD or DEV_EMAIL
pnpm build:demo        # what Vercel runs (web/vercel.json)
```

The demo's sample film is *Big Buck Bunny* (© Blender Foundation,
[CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)), standing in for
your own work. Its "pirate copies" were made locally with ffmpeg and served
by the fixture internet.

Before any public deployment, check the licence of the SSCD model weights
(see the PRD, section 17).

### Known limits

- Search results are only as good as the source keys you give it. Without
  keys, Shield only knows about the fixture internet.
- A suspect video is sampled from its first 50 MB. A file whose index sits at
  the end can't be read that way and is skipped. YouTube candidates are
  thumbnails only, so they top out at L2.
- The matching thresholds are tuned on synthetic edits. Real pirated samples
  will tell you more.

### More

[Product requirements](docs/PRD.md) · [Design](docs/DESIGN.md) ·
[Decisions](docs/adr/) · [Feature designs](docs/design/)

## Licence

Apache-2.0.
