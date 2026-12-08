# ADR-0001: TypeScript end to end (Node + Express 5 + React)

- Status: accepted
- Date: 2026-12-01

## Context
v1 was a Firebase SPA chosen by hackathon rules. v2 is a personal project that must actually work and that the author must be able to explain in an interview. Python was considered for the backend because of its media/ML ecosystem.

## Decision
TypeScript for everything: React + Vite SPA, Node 22 + Express 5 API and worker, zod schemas shared in `packages/shared`. pnpm workspace.

## Why
- The heavy media work is language-independent: ffmpeg is a binary (called the same way from any language) and the SSCD model runs through ONNX Runtime, which has a Node binding.
- No model training happens in this project, so Python's main advantage doesn't apply. The one Python step (exporting SSCD to ONNX) is a one-off script, not part of the app.
- One language and shared types between API and UI remove a whole class of contract bugs and are easier to defend than two stacks.
- Express is the most widely known Node server; Express 5 handles async errors natively.

## Consequences
- Inference must run in a worker thread so it never blocks the event loop.
- DSP for the v1.1 audio fingerprint is written in TypeScript (FFT + peak picking), not borrowed from numpy.
