# ADR-0008: The hosted site is a static demo; Shield runs self-hosted

- Status: accepted
- Date: 2026-12-08
- Supersedes: ADR-0007 (Vercel web + Railway backend)

## Context
ADR-0007 put the API, worker, Postgres and a bucket on Railway behind a Vercel front end. It worked, but it costs money every hour it runs: Railway's free plan covers $1 of usage a month, far below an always-on database, API and ffmpeg worker. Shield is a personal open-source project with no budget and no users to bill.

A hosted service also cuts against the privacy story. Every user of a shared instance hands their original media and its fingerprints to whoever runs it. Self-hosting (ADR-0004) already avoids that.

## Decision
- **Vercel serves a static demo build** of `web/` (`VITE_DEMO=1`). It has no backend. The API layer answers from a snapshot captured from one real local run, and frame images are static files. Changes a visitor makes (confirm, dismiss, settings) live in the tab's memory and vanish on reload. Upload, scan and anything that would need the server explain that it only works self-hosted.
- **Real use is self-hosted** with docker compose. Keys are the user's own, set in `.env` (TinyFish, YouTube Data API, optional SerpApi and LLM). Each source is skipped when its key is empty.
- **Sign-in for one person without Google.** A self-hoster sets `OWNER_PASSWORD` and signs in with it. Google OAuth stays available for anyone who prefers it. Production requires one of the two.

## Consequences
- Running cost is $0. Nothing about a visitor is stored anywhere.
- The demo can go stale when the UI changes; `pnpm demo:capture` re-records it from a local run.
- No hosted multi-user Shield. If one is ever wanted, ADR-0007 describes how it was done.
- The password login is a single shared secret. It is fine for one person on their own machine or behind their own TLS; it is not a multi-user account system.
