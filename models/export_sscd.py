"""One-time export of Meta's SSCD descriptor (TorchScript) to ONNX for onnxruntime-node.

Run from the repo root (pulls CPU-only torch once):
  uv run --python 3.12 --index https://download.pytorch.org/whl/cpu --index-strategy unsafe-best-match \
    --with torch --with onnx --with onnxruntime --with numpy models/export_sscd.py

Output: models/sscd_disc_mixup.onnx (gitignored). Input: float32 [N,3,320,320], ImageNet-normalised RGB
("skew_320" preprocessing from the SSCD README). Output: [N,512] descriptor (L2-normalised by the server).
"""
import pathlib, sys, urllib.request
import numpy as np
import torch, onnxruntime as ort

HERE = pathlib.Path(__file__).parent
NAME = "sscd_disc_mixup"
URL = f"https://dl.fbaipublicfiles.com/sscd-copy-detection/{NAME}.torchscript.pt"
pt, onnx_path = HERE / f"{NAME}.torchscript.pt", HERE / f"{NAME}.onnx"

if not pt.exists():
    print(f"downloading {URL}")
    urllib.request.urlretrieve(URL, pt)

model = torch.jit.load(str(pt), map_location="cpu").eval()
dummy = torch.randn(2, 3, 320, 320)
torch.onnx.export(model, dummy, str(onnx_path), input_names=["input"], output_names=["embedding"],
                  dynamic_axes={"input": {0: "n"}, "embedding": {0: "n"}}, opset_version=17, dynamo=False)

x = torch.randn(4, 3, 320, 320)
with torch.no_grad():
    ref = model(x).numpy()
out = ort.InferenceSession(str(onnx_path)).run(None, {"input": x.numpy()})[0]
diff = float(np.abs(ref - out).max())
cos = float((ref * out).sum(1).min() / (np.linalg.norm(ref, axis=1) * np.linalg.norm(out, axis=1)).max())
print(f"shape={out.shape} max_abs_diff={diff:.2e} min_cosine={cos:.6f}")
if out.shape[1] != 512 or diff > 1e-3:
    sys.exit("parity check failed")
print(f"wrote {onnx_path}")
