# ADR-0003: SSCD frame descriptors instead of PDQ hashes

- Status: accepted (pending licence + ONNX parity check)
- Date: 2026-12-01

## Context
v1 used PDQ (Meta's 256-bit perceptual hash). Its own notes recorded that caption bars defeat PDQ. Pirated copies routinely add captions, logos, letterboxing and 9:16 crops.

## Decision
Use SSCD (Self-Supervised Copy Detection, Meta, CVPR 2022), a ResNet-50 descriptor trained for image copy detection on DISC21, exported once to ONNX and run on CPU with `onnxruntime-node` in a worker thread. Frames sampled at 1 fps plus scene changes; vectors stored in pgvector; video matches decided by temporal alignment over nearest-neighbour hits.

## Why
- Built and trained for exactly this task; it is the frame-level baseline of Meta's 2023 Video Similarity Challenge (also sampling at 1 fps).
- More robust to the edits pirates make than a perceptual hash.
- One descriptor instead of two signals keeps matching code small. PDQ can be added later as a cheap exact-duplicate pre-filter if profiling shows a need.

## Consequences
- Requires ONNX export + a parity test (PyTorch vs ONNX outputs on fixed images) before relying on it.
- CPU cost per frame is higher than PDQ; measure throughput on the Railway worker in M1 and cap frames per asset if needed.
- Verify the SSCD repository/model licence before shipping.
