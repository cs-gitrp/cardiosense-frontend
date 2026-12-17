"""The ranges real ECGs cover, for the playground's familiarity rule.

  <python with pandas> scripts/play-ranges.py [path/to/ptbxlplus/12sl_features.csv]

Reads the GE 12SL global measurements that PTB-XL+ (v1.0.1, Strodthoff et al. 2023) publishes for all 21,799 PTB-XL
records and writes the 0.5th and 99.5th percentile of each quantity the playground's sliders set to
src/lib/play/ptbxl-ranges.json. A setting outside [p0.5, p99.5] is rarer than 1 in 200 real recordings on that one
number, which is the playground's line for "this no longer looks like a real ECG".
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("E:/chandan/.tools/data-ext/ptbxlplus/12sl_features.csv")
LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]
LO, HI = 0.5, 99.5


def main() -> None:
    d = pd.read_csv(SRC)
    st = d[[f"ST_Amp_{lead}" for lead in LEADS]]
    cols = {
        "hr_bpm": d["HR_Ventr_Global"],
        "pr_ms": d.loc[d["P_Found_Global"] == 1, "PR_Int_Global"],
        "qrs_ms": d["QRS_Dur_Global"],
        "qt_ms": d["QT_Int_Global"],
        "qtc_ms": d["QT_IntBazett_Global"],
        "axis_deg": d["R_AxisFrontal_Global"],
        "st_max_elevation_mv": st.max(axis=1),
        "st_max_depression_mv": st.min(axis=1),
    }
    out = {
        "source": "PTB-XL+ 1.0.1, GE 12SL global measurements (12sl_features.csv), all PTB-XL records",
        "made_by": "scripts/play-ranges.py",
        "percentiles": [LO, HI],
        "ranges": {},
    }
    for k, s in cols.items():
        s = s.dropna()
        out["ranges"][k] = {"lo": round(float(s.quantile(LO / 100)), 3), "hi": round(float(s.quantile(HI / 100)), 3),
                            "median": round(float(s.median()), 3), "n": int(len(s))}
    dst = ROOT / "src" / "lib" / "play" / "ptbxl-ranges.json"
    dst.write_text(json.dumps(out, indent=1) + "\n")
    print(json.dumps(out["ranges"], indent=1))


if __name__ == "__main__":
    main()
