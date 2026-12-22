"""Turn the property and sales workbook into the JSON the market page reads.

House price index: three-month rolling series, because monthly values are noisy
in small areas. Median prices and sales: 3 months for Auckland, 12 months for
local boards.
"""
import json

import pandas as pd

from pipeline.config import PUBLIC, RAW

OUT = PUBLIC / "market" / "data"
CITY = "Auckland"
YEARS = 11  # ten on the charts, plus one to compare the first of them with
INDEX = "house_price_index_all_quartiles"


def load(sheet, columns):
    d = pd.read_excel(RAW / "property_sales.xlsx", sheet_name=sheet, engine="calamine")
    city = (d.area_type == "Region") & (d.area == CITY)
    board = (d.area_type == "Auckland Local Board") & (d.area != "Area Outside LB")
    d = d[city | board]
    d = d.assign(month=pd.PeriodIndex(pd.to_datetime(d.period), freq="M"))
    return d[["stat_type", "area", "month", *columns]]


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
    count, median = (
        series(sales, "12-Month rolling", column).assign(**{CITY: series(sales, "3-Month rolling", column)[CITY]})
        for column in ["residential_sales", "median_sale_price"]
    )

    latest = count.index[-1]
    if latest != index.index[-1]:
        raise RuntimeError("the sheets do not end in the same month")
    first = latest - YEARS * 12

    index = index.reindex(columns=count.columns)  # Great Barrier has no index
    areas = {
        area: {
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
