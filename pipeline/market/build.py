"""Turn the property and sales workbook into the JSON the market page reads.

House price index: three-month rolling series, because monthly values are noisy
in small areas. Median prices and sales: 12 months, so that every area is
counted the same way and seasons cancel out.
"""
import json

import pandas as pd

from pipeline.config import PUBLIC, RAW
from pipeline.market.names import board_name, district_name

OUT = PUBLIC / "market" / "data"
YEARS = 11  # ten on the charts, plus one to compare the first of them with
INDEX = "house_price_index_all_quartiles"


def load(sheet, columns):
    """New Zealand, its districts and Auckland's local boards, one row per area and month."""
    d = pd.read_excel(RAW / "property_sales.xlsx", sheet_name=sheet, engine="calamine")
    kinds = {
        "National": lambda name: name,
        "Territorial Authority": district_name,
        "Auckland Local Board": board_name,
    }
    d = d[d.area_type.isin(kinds) & ~d.area.str.startswith("Area Outside", na=False) & (d.area != "Chatham Islands")]
    d = d.assign(
        area=[kinds[kind](name) for kind, name in zip(d.area_type, d.area)],
        board=d.area_type == "Auckland Local Board",
        month=pd.PeriodIndex(pd.to_datetime(d.period), freq="M"),
    )
    return d[["stat_type", "area", "board", "month", *columns]]


def series(d, stat_type, column):
    """One row per month without gaps, one column per area."""
    wide = d[d.stat_type == stat_type].pivot(index="month", columns="area", values=column)
    return wide.reindex(pd.period_range(wide.index.min(), wide.index.max(), freq="M"))


def whole(values):
    return [None if pd.isna(v) else int(v) for v in values]


if __name__ == "__main__":
    prices = load("House Price Index", [INDEX])
    sales = load("Sales", ["residential_sales", "median_sale_price"])
    index = series(prices, "3-Month rolling", INDEX)
    count = series(sales, "12-Month rolling", "residential_sales")
    median = series(sales, "12-Month rolling", "median_sale_price")

    latest = count.index[-1]
    if latest != index.index[-1]:
        raise RuntimeError("the sheets do not end in the same month")
    first = latest - YEARS * 12

    index = index.reindex(columns=count.columns)  # a few areas never had an index
    boards = set(sales.area[sales.board])
    areas = {
        area: {
            "board": area in boards,
            "indexPeak": None if index[area].isna().all() else int(index[area].max()),
            "index": whole(index[area][first:]),
            "median": whole(median[area][first:]),
            "sales": whole(count[area][first:]),
        }
        for area in count.columns
    }
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / "market.json", "w") as out:
        json.dump({"first": str(first), "latest": str(latest), "areas": areas}, out, ensure_ascii=False, separators=(",", ":"))
    print(f"built to {latest}: {len(areas)} areas")
