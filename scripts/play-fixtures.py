"""Reference outputs from the backend's own Python code, for the playground's TypeScript ports (vitest compares them).

  <backend venv>/python scripts/play-fixtures.py [path/to/cardiosense-backend/ml]

Writes src/lib/play/fixtures/python-reference.json:
  resample:  scipy.signal.resample_poly (the call io.ecg.resample makes) on fixed signals at several rates
  window:    io.ecg.model_window on a 12-lead 500 Hz ECG longer than 10 s (resampled, cut to 10 s, float32)
  conformal: cardiosense_ml.conformal.predict, then .spoken, with the light bundle's default fit, on probabilities that hit every
             branch (present, absent, can't tell, empty sets filled each way, ties, rare statements with q = inf)
  model:     the light ONNX member (onnxruntime, graph optimisations off as served) on one fixed input: logits and
             calibrated probabilities sigmoid(logit / T)
"""
from __future__ import annotations

import json
import math
import sys
from fractions import Fraction
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
ML = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "cardiosense-backend" / "ml"
sys.path.insert(0, str(ML))

from scipy.signal import resample_poly  # noqa: E402

from cardiosense_ml import conformal  # noqa: E402
from cardiosense_ml.io.ecg import ECG, model_window  # noqa: E402
from cardiosense_ml.ort_session import ort_session  # noqa: E402

BUNDLE = ML / "registry" / "ptbxl71-light-v1"


def signal(n: int, fs: float, k: int = 0) -> np.ndarray:
    """A deterministic test signal the TypeScript test can rebuild exactly: sums of sines plus a sharp spike."""
    t = np.arange(n) / fs
    x = 0.8 * np.sin(2 * np.pi * 1.3 * t + k) + 0.3 * np.sin(2 * np.pi * 17.0 * t) + 0.05 * np.sin(2 * np.pi * 45.0 * t + 0.5 * k)
    x[n // 3] += 1.5
    return x


def main() -> None:
    out: dict = {"made_by": "scripts/play-fixtures.py", "backend_ml": str(ML.name)}

    cases = []
    for fs_in, n in [(500, 600), (500, 597), (250, 300), (360, 500), (1000, 900), (200, 333)]:
        frac = Fraction(100 / fs_in).limit_denominator(1000)
        x = signal(n, fs_in)
        y = resample_poly(x.astype(np.float64), frac.numerator, frac.denominator)
        cases.append({"fs": fs_in, "n": n, "up": frac.numerator, "down": frac.denominator, "y": y.tolist()})
    out["resample"] = cases

    n = 5600  # 11.2 s at 500 Hz: model_window must resample and keep the first 10 s
    sig = np.stack([signal(n, 500.0, k) for k in range(12)], 1).astype(np.float32)
    ecg = ECG(signal=sig, fs=500.0, source="csv")
    w, notes = model_window(ecg, fs=100.0, max_seconds=10.0)
    out["window"] = {"fs": 500, "n": n, "shape": list(w.shape), "dtype": str(w.dtype),
                     "rows": {str(i): w[i].tolist() for i in (0, 1, 2, 499, 500, 998, 999)}, "notes": notes,
                     "sum": float(w.astype(np.float64).sum())}

    b = json.loads((BUNDLE / "bundle.json").read_text())
    fit = b["conformal"]["fits"][b["conformal"]["default_alpha"]]
    qp = [math.inf if v is None else v for v in fit["q_pos"]]
    qn = [math.inf if v is None else v for v in fit["q_neg"]]
    rng = np.random.default_rng(7)
    rows = [rng.uniform(0, 1, 71), rng.beta(0.3, 3, 71), rng.beta(3, 0.4, 71), np.zeros(71), np.ones(71)]
    edge = []
    for j in range(71):  # exactly at each boundary, and on both sides of it
        for q, side in ((qp[j], "pos"), (qn[j], "neg")):
            if math.isfinite(q):
                p0 = 1 - q if side == "pos" else q
                edge += [p0, min(1, p0 + 1e-9), max(0, p0 - 1e-9)]
    edge = np.array(edge)
    for k in range(0, len(edge), 71):
        chunk = edge[k:k + 71]
        rows.append(np.concatenate([chunk, rng.uniform(0, 1, 71 - len(chunk))]))
    # empty sets: both labels excluded needs 1 - p > q_pos and p > q_neg, i.e. q_neg < p < 1 - q_pos
    mid = np.array([(qn[j] + 1 - qp[j]) / 2 if math.isfinite(qp[j]) and math.isfinite(qn[j]) and qn[j] < 1 - qp[j] else 0.5
                    for j in range(71)])
    rows += [mid, np.clip(mid + 0.01, 0, 1), np.clip(mid - 0.01, 0, 1)]
    p = np.stack(rows)
    calls = conformal.spoken(p, conformal.predict(p, fit))
    keep_pos, keep_neg = conformal.sets(p, fit)
    out["conformal"] = {"p": p.tolist(), "calls": calls.astype(int).tolist(),
                        "empty_sets": int((~keep_pos & ~keep_neg).sum())}
    # the light fit has no statement whose classes separate (1 - q_pos > q_neg), so empty sets and ties never occur
    # with it; a made-up fit exercises those branches (and q = inf as None, as JSON stores it)
    syn = {"q_pos": [0.3, 0.3, 0.3, 0.3, None, 0.2, 0.25], "q_neg": [0.2, 0.2, 0.2, 0.2, 0.2, None, 0.25]}
    sp = np.array([[0.5, 0.6, 0.45, 0.75, 0.5, 0.9, 0.5], [0.7, 0.8, 0.1, 0.25, 0.1, 0.1, 0.6], [0.2, 0.71, 0.19, 0.2, 0.99, 0.0, 0.75]])
    sk_pos, sk_neg = conformal.sets(sp, syn)
    out["conformal_synthetic"] = {"fit": syn, "p": sp.tolist(), "calls": conformal.spoken(sp, conformal.predict(sp, syn)).astype(int).tolist(),
                                  "empty_sets": int((~sk_pos & ~sk_neg).sum())}

    m = b["models"][0]
    s = ort_session(BUNDLE / m["file"])
    x = np.stack([signal(1000, 100.0, k) for k in range(12)], 1).astype(np.float32) * 0.7
    logits = s.run(None, {s.get_inputs()[0].name: x.T[None].astype(np.float32)})[0][0]
    probs = 1 / (1 + np.exp(-(logits / np.asarray(m["temperatures"], float))))
    out["model"] = {"input": "signal(1000, 100, k) * 0.7 per lead k, float32", "logits": logits.astype(float).tolist(),
                    "probabilities": probs.tolist(), "calls": conformal.spoken(probs, conformal.predict(probs[None], fit)[0]).astype(int).tolist()}

    dst = ROOT / "src" / "lib" / "play" / "fixtures" / "python-reference.json"
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(json.dumps(out))
    print(f"wrote {dst} ({dst.stat().st_size // 1024} KB); empty sets: light {out['conformal']['empty_sets']}, synthetic {out['conformal_synthetic']['empty_sets']}")


if __name__ == "__main__":
    main()
