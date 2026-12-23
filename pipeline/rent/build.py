"""Turn the rental bond files into the JSON the rent page reads (public/rent/data/).

Tenancy Services blocks automated downloads, so save its files by hand first (see
the README). Rents are the geometric mean weekly rent of new bonds: unlike
medians, these can be combined across places and quarters. Every point covers
four quarters, because rents follow the seasons.
"""
import json

import numpy as np
import pandas as pd

from pipeline.config import PUBLIC, RAW, ROOT
from pipeline.names import board_name, district_name

SOURCE = RAW / "rent"
AREAS = ROOT / "data" / "rent" / "sa2-areas.csv"  # each 2018 SA2 and the 2026 area holding most of its meshblocks
COUNTRY, AUCKLAND = "New Zealand", "Auckland"

FIRST = "2015Q3"  # eleven years, so that ten years of yearly changes can be drawn
# From the last quarter of 2024 the number of bedrooms is missing for far more
# bonds (7% before, up to 27% in 2025), nearly all of them houses. From the last
# quarter of 2025 those bonds seem to be entered as one bedroom instead: that
# group jumps from 14% of bonds to over 50%, and its average rent by a quarter.
LAST_BEDROOMS = "2024Q3"
BEDROOMS = ["1", "2", "3", "4"]
HOMES = ["House", "Flat", "Apartment"]  # leaves single rooms and boarding houses out of the one-bedroom group
MIN_BONDS = 100  # in four quarters


def read(name):
    d = pd.read_csv(SOURCE / name, encoding="utf-8-sig", dtype=str, keep_default_na=False)
    return d.rename(columns={"Time Frame": "TimeFrame", "Lodged Bonds": "Total Bonds"})


def add_numbers(d):
    """Adds the quarter, the bonds, and the bonds times the log of the mean rent."""
    number = lambda column: pd.to_numeric(d[column].str.replace(",", ""), errors="coerce")
    bonds, rent = number("Total Bonds"), number("Geometric Mean Rent")
    d = d.assign(bonds=bonds, logs=bonds * np.log(rent.where(rent > 0)))
    return d.dropna(subset=["bonds", "logs"])


def load_monthly():
    d = add_numbers(read("monthly-by-district.csv"))
    d["quarter"] = pd.PeriodIndex(pd.to_datetime(d["TimeFrame"]), freq="Q")
    complete = d.groupby("quarter").TimeFrame.nunique() == 3
    d = d[d.quarter.map(complete)]
    d["area"] = d.Location.map(district_name).where(d.Location != "ALL", COUNTRY)
    return d[~d.Location.isin(["NA"])]


def load_quarterly():
    d = add_numbers(pd.concat([read("quarterly-1993-2019.csv"), read("quarterly-from-2020.csv")]))
    d["quarter"] = pd.PeriodIndex(pd.to_datetime(d.TimeFrame, dayfirst=True), freq="Q")
    places = pd.read_csv(AREAS, dtype=str)
    d = d.assign(code=d["Location Id"].str.strip()).merge(places, left_on="code", right_on="sa2", how="left")
    d["district"] = d.ta.map(district_name, na_action="ignore").where(d.code != "-99", COUNTRY)
    d["board"] = d.lb.map(board_name, na_action="ignore")
    return d


def yearly_means(d, column, quarters, minimum=MIN_BONDS):
    """{area: the mean rent over the four quarters to each quarter}, None where there are too few bonds."""
    sums = {k: d.pivot_table(index="quarter", columns=column, values=k, aggfunc="sum").reindex(quarters).fillna(0) for k in ("bonds", "logs")}
    bonds, logs = (sums[k].rolling(4).sum() for k in ("bonds", "logs"))
    means = np.exp(logs / bonds.where(bonds >= minimum)).round().iloc[3:]
    return {area: [None if pd.isna(v) else int(v) for v in means[area]] for area in means if means[area].notna().any()}


if __name__ == "__main__":
    monthly, quarterly = load_monthly(), load_quarterly()
    latest = min(monthly.quarter.max(), quarterly.quarter.max())
    quarters = pd.period_range(pd.Period(FIRST) - 3, latest, freq="Q")
    known = quarters[quarters <= LAST_BEDROOMS]
    every_type, every_size = quarterly["Dwelling Type"] == "ALL", quarterly["Number Of Beds"] == "ALL"

    totals = quarterly[every_type & every_size]
    rents = yearly_means(monthly, "area", quarters) | yearly_means(totals, "board", quarters)
    counts = pd.concat([d[d.quarter > latest - 4].groupby(column).bonds.sum() for d, column in ((monthly, "area"), (totals, "board"))])
    areas = {area: {"rent": rent} for area, rent in rents.items() if not area.startswith("Chatham Islands")}
    for size in BEDROOMS:
        kind = quarterly["Dwelling Type"].isin(HOMES) if size == "1" else every_type
        chosen = quarterly[kind & (quarterly["Number Of Beds"] == size)]
        for area, rent in (yearly_means(chosen, "district", known) | yearly_means(chosen, "board", known)).items():
            areas[area].setdefault("bedrooms", {})[size] = rent
    for area, n in counts.items():
        if area in areas:
            areas[area]["bonds"] = int(n)

    month = lambda quarter: str(quarter.asfreq("M", "end"))
    out = PUBLIC / "rent" / "data"
    out.mkdir(parents=True, exist_ok=True)
    with open(out / "rent.json", "w") as f:
        json.dump({"first": month(quarters[3]), "latest": month(latest), "bedroomsLatest": month(known[-1]), "areas": areas},
                  f, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    print(f"built to {latest}: {len(areas)} areas")
