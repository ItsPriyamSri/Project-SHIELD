# ADR-0004: Self-host mode replaces in-browser Zero-share

- Status: accepted
- Date: 2026-12-01

## Context
v1's "Zero-share" mode fingerprinted the catalog inside the browser (File System Access API, OPFS, Web Workers, WASM) so neither files nor fingerprints left the device, and matched server-found candidates client-side. That required one fingerprint implementation producing identical results in browser and server, resumable in-browser indexing, and a split matching pipeline.

## Decision
Shield is open source and ships as docker compose. A catalog owner who can't share content runs Shield on their own machine or server. Hosted Shield is the convenient option for creators. Same codebase, one matching pipeline (server-side).

## Why
- Same guarantee for the persona that needs it (catalog never leaves their infrastructure), with a fraction of the code.
- Removes browser/server parity, OPFS checkpointing and client-side matching entirely.
- Self-hosting is a normal, easily explained deployment model.

## Consequences
- Self-host users need a machine that can run docker and ffmpeg.
- Hosted users with private catalogs have no zero-share option in v1; a fingerprint-only CLI (index locally, upload vectors only) is on the roadmap (FR-24).
