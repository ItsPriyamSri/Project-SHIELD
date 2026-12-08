# Static demo build and owner password sign-in: design

Status: implemented. Decision: ADR-0008.

## Objective
1. A public demo on Vercel that shows the real product on real data, with no server and no data kept.
2. Self-hosters can sign in without creating a Google OAuth client.

## Demo build
- `VITE_DEMO=1 pnpm --filter @shield/web build` produces the demo. Normal builds are unchanged and contain no demo data (the snapshot is imported only behind `import.meta.env.VITE_DEMO`, so Vite drops it).
- `web/src/demo/snapshot.json`: recorded responses keyed by method and path, e.g. `GET /matches?status=new`.
- `web/public/demo/frames/…jpg`: the frame stills those responses point at. In demo builds, `frameSrc()` maps `/api/frames/x` to `/demo/frames/x.jpg`.
- `api()` in demo mode:
  - GET: the recorded response for the exact path; else for the path without its query; else 404.
  - `PATCH /me` merges into the recorded `/me`. `PATCH /matches` sets `status` on every recorded object with a matching id. All in memory.
  - Anything else (upload, scan, delete, mark as sent): a 409 with "This is a demo. Run Shield yourself to do this." The pages already show API errors as toasts.
- Recording: `pnpm demo:capture` (`e2e/capture-demo.ts`) signs in to a local instance, walks every GET the UI makes, records the responses and downloads the frames. Signed URLs and the session never enter the snapshot.
- Vercel: `web/vercel.json` drops the `/api` rewrite; the build command sets `VITE_DEMO=1`.

## Owner password sign-in
- Env: `OWNER_PASSWORD` (12+ chars, trimmed), `OWNER_EMAIL` (default `owner@localhost`).
- Client IP comes from the socket unless `TRUST_PROXY=1` (set only behind Caddy); otherwise a client could pick its own IP with `X-Forwarded-For` and dodge the per-IP limit.
- Failed attempts are counted per client IP (10 per 15 min), with a global ceiling of 100 per 15 min. A stranger can only lock out their own IP; spreading guesses over many IPs hits the global ceiling, which can lock the owner out for 15 minutes (accepted: loud `warn` logs show it).
- Google sign-in, when configured, only admits a verified Google account whose email equals `OWNER_EMAIL`; production refuses to start with Google enabled and the default `OWNER_EMAIL`. The Google upsert is keyed on email, so it links to the row password sign-in created.
- Known limit: changing `OWNER_PASSWORD` does not end existing 30-day sessions. After a leak, also clear them: `docker compose exec db psql -U shield -c 'DELETE FROM sessions'`.
- `POST /api/auth/password {password}`. 404 when `OWNER_PASSWORD` is unset. Compares SHA-256 digests with `timingSafeEqual`. On success, upserts the owner user and creates a normal session.
- Brute force: 10 failed attempts per 15 minutes per process, then 429. Fine for one instance; a shared limiter would be needed only for a multi-replica deploy, which ADR-0008 rules out.
- `GET /api/auth/methods` → `{ google, password, dev }` so the sign-in page shows only what is configured.
- Production startup requires Google OAuth or `OWNER_PASSWORD`.

## Threat model
- Password guessing: rate limit above, plus the 12-character minimum enforced at startup.
- Timing: constant-time compare over fixed-length digests.
- CSRF: the existing Origin check covers the new POST.
- The demo holds no secrets: the snapshot is reviewed before commit and contains only the sample film's data.
