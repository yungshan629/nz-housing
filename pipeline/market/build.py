"""Turn the property and sales workbook into the JSON the market page reads.

House price index: three-month rolling series, because monthly values are noisy
in small areas. Median prices: 3 months for Auckland, 12 months for local boards.
"""
import json

import pandas as pd

from pipeline.config import PUBLIC, RAW

OUT = PUBLIC / "market" / "data"
CITY = "Auckland"
YEARS = 20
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


def change(now, before):
    return None if pd.isna(now) or pd.isna(before) else round((now / before - 1) * 100, 1)


def whole(value):
    return None if pd.isna(value) else int(value)


if __name__ == "__main__":
    prices = load("House Price Index", [INDEX])
    sales = load("Sales", ["residential_sales", "median_sale_price"])
    index = series(prices, "3-Month rolling", INDEX)
    sales_3m = series(sales, "3-Month rolling", "residential_sales")
    sales_12m = series(sales, "12-Month rolling", "residential_sales")
    median_3m = series(sales, "3-Month rolling", "median_sale_price")[CITY]
    median_12m = series(sales, "12-Month rolling", "median_sale_price")

    latest = sales_3m.index[-1]
    if not latest == index.index[-1] == sales_12m.index[-1]:
        raise RuntimeError("the sheets do not end in the same month")
    first = latest - YEARS * 12

    boards = []
    for board in sales_12m.columns.drop(CITY):
        i = index[board] if board in index else pd.Series(index=index.index, dtype=float)
        boards.append({
            "board": board,
            "median": whole(median_12m[board][latest]),
            "sales": whole(sales_12m[board][latest]),
            "year": change(i[latest], i[latest - 12]),
            "decade": change(i[latest], i[latest - 120]),
            "peak": change(i[latest], i.max()),
        })

    city = index[CITY]
    data = {
        "first": str(first),
        "latest": str(latest),
        "city": {
            "median": whole(median_3m[latest]),
            "medianYear": change(median_3m[latest], median_3m[latest - 12]),
            "year": change(city[latest], city[latest - 12]),
            "peak": change(city[latest], city.max()),
            "peakMonth": str(city.idxmax()),
            "sales": whole(sales_3m[CITY][latest]),
            "salesYear": change(sales_3m[CITY][latest], sales_3m[CITY][latest - 12]),
        },
        "boards": boards,
        "index": {area: [whole(v) for v in index[area][first:]] for area in index.columns},
        "sales": {area: [whole(v) or 0 for v in sales_3m[area][first:]] for area in sales_3m.columns},
    }
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / "market.json", "w") as out:
        json.dump(data, out, ensure_ascii=False, separators=(",", ":"))
    print(f"built to {latest}: {data['city']}")
