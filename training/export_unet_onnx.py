import os
import sys
import time
import numpy as np
import torch
import onnxruntime as ort

# Allow importing LesionUNet from backend
ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT_DIR, "backend"))

from ai_engine.segmentation.unet import LesionUNet

PTH_PATH = os.path.join(ROOT_DIR, "trained_models", "unet_idrid_lesions.pth")
ONNX_PATH = os.path.join(ROOT_DIR, "trained_models", "unet_idrid_lesions.onnx")


def main():
    if not os.path.exists(PTH_PATH):
        raise FileNotFoundError(f"Weights not found: {PTH_PATH}")

    model = LesionUNet(in_channels=3, out_channels=4, base=32)
    model.load_state_dict(torch.load(PTH_PATH, map_location="cpu", weights_only=True))
    model.eval()

    dummy_input = torch.randn(1, 3, 512, 512, dtype=torch.float32)

    print(f"Exporting {PTH_PATH} -> {ONNX_PATH} ...")
    torch.onnx.export(
        model,
        dummy_input,
        ONNX_PATH,
        export_params=True,
        opset_version=17,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["logits"],
    )
    print(f"Export complete ({os.path.getsize(ONNX_PATH) / (1024 * 1024):.2f} MB).\n")

    # Verify numerical parity & benchmark CPU latency
    sess_opts = ort.SessionOptions()
    sess_opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    session = ort.InferenceSession(ONNX_PATH, sess_options=sess_opts, providers=["CPUExecutionProvider"])

    np_input = dummy_input.numpy()
    with torch.no_grad():
        pt_out = model(dummy_input).numpy()
    ort_out = session.run(["logits"], {"input": np_input})[0]

    max_diff = float(np.max(np.abs(pt_out - ort_out)))
    print(f"Max numerical diff (PyTorch vs ONNX): {max_diff:.6f}")

    # Benchmark 3 runs each
    t0 = time.perf_counter()
    with torch.no_grad():
        for _ in range(3):
            model(dummy_input)
    pt_ms = (time.perf_counter() - t0) / 3 * 1000

    t0 = time.perf_counter()
    for _ in range(3):
        session.run(["logits"], {"input": np_input})
    ort_ms = (time.perf_counter() - t0) / 3 * 1000

    print(f"PyTorch CPU avg : {pt_ms:.1f} ms")
    print(f"ONNX CPU avg    : {ort_ms:.1f} ms ({pt_ms / max(ort_ms, 1e-6):.2f}x faster)")


if __name__ == "__main__":
    main()