# Models

`sscd_disc_mixup.onnx` (not committed). Create it once with the command at the top of `export_sscd.py`.
The server reads it from `MODEL_PATH` (default `./models/sscd_disc_mixup.onnx`).

Without the file, non-production runs fall back to a tiny colour-grid descriptor so the app and e2e test still work;
it only matches near-identical copies. Production refuses to start the worker without the model.

Licence: the SSCD code is MIT. Confirm the licence of the released weights before any public deployment (PRD §17).
