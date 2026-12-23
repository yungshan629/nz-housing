"""Turn two Reserve Bank files into the interest rate JSON the market and analysis pages read.

The Reserve Bank does not allow automated downloads, so a person saves these
files into data/rbnz/ by hand:
- hb2-monthly-close.xlsx (B2, wholesale rates): the OCR at the end of each month
- hb30.xlsx (B30): average interest rates on new home loans
"""
import json

import pandas as pd

from pipeline.config import PUBLIC, ROOT

SOURCE = ROOT / "data" / "rbnz"
OUT = PUBLIC / "market" / "data"

# OCR decisions made after the B2 file was published, as (date, new rate).
# Ignored once the file covers that month. Source: RBNZ Monetary Policy Statement.
RECENT_DECISIONS = [("2026-12-09", 3.0)]

OCR = "INM.MP1.N.nae"
LOANS = {
    "floating": "NCFA.MAM1PR.A",
    "oneYear": "NCFA.MAM1PR.D1",
    "twoYear": "NCFA.MAM1PR.D2",
}


def load(name):
    """The header row with series ids is the fifth; data starts below it."""
    d = pd.read_excel(SOURCE / name, sheet_name="Data", header=4, index_col=0, engine="calamine")
    d.index = pd.PeriodIndex(pd.to_datetime(d.index), freq="M")
    return d


def rows(series):
    return [None if pd.isna(v) else float(v) for v in series]


if __name__ == "__main__":
    ocr = load("hb2-monthly-close.xlsx")[OCR]
    loans = load("hb30.xlsx")[list(LOANS.values())]
    changed = None
    for date, rate in RECENT_DECISIONS:
        month = pd.Period(date, freq="M")
        if month > ocr.index[-1]:
            changed = {"date": date, "from": float(ocr.iloc[-1]), "to": rate}
            ocr[month] = rate

    first, last = loans.index[0], max(ocr.index[-1], loans.index[-1])
    months = pd.period_range(first, last, freq="M")
    data = {
        "first": str(first),
        "ocr": {"latest": str(ocr.index[-1]), "changed": changed, "values": rows(ocr.reindex(months))},
        # Every month in the B2 file: the OCR goes back further than the loan rates.
        "ocrHistory": {"first": str(ocr.index[0]), "values": rows(ocr)},
        "loans": {
            "latest": str(loans.index[-1]),
            "values": {name: rows(loans[code].reindex(months)) for name, code in LOANS.items()},
        },
    }
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / "rates.json", "w") as out:
        json.dump(data, out, separators=(",", ":"))
    print(f"built: OCR to {ocr.index[-1]}, loans to {loans.index[-1]}")
