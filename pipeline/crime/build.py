"""Turn the raw files into the JSON the crime page reads (public/crime/data/).

Rates are victimisations per 1,000 residents per year. Local boards use the
latest 12 months; small areas use the latest 24 because single-year counts are
too noisy. Areas under MIN_RESIDENTS get no rate.
"""
import json
import unicodedata

import numpy as np
import pandas as pd
from shapely import STRtree, coverage_simplify, make_valid
from shapely.geometry import shape

from pipeline.config import PUBLIC, RAW

OUT = PUBLIC / "crime" / "data"

KINDS = ["burglary", "car", "from_car", "assault"]
MIN_RESIDENTS = 1000
MIN_BASE_COUNT = 50  # below this, a three-year change is mostly noise
SHOP_THEFT_RATE = 50  # per 1,000 residents: marks an area as commercial
SIMPLIFY_DEGREES = 0.0009


def load_features(name):
    return json.load(open(RAW / name))["features"]


def board_name(name):
    """'Waitākere Ranges Local Board Area' -> 'Waitakere Ranges' (police drop macrons)."""
    text = unicodedata.normalize("NFD", str(name))
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return text.replace(" Local Board Area", "").replace("Aotea/", "")


def load_police():
    d = pd.read_csv(RAW / "police.csv", dtype={"AU2014": str})
    kind = pd.Series("", index=d.index)
    kind[(d.ANZSOC_DIVISION == "Burglary") & (d.LOCN_TYPE_DIVISION == "Residential Location")] = "burglary"
    kind[d.ANZSOC_GROUP.isin(["Illegal use of a motor vehicle", "Theft of a motor vehicle"])] = "car"
    kind[d.ANZSOC_GROUP == "Theft of motor vehicle parts or contents"] = "from_car"
    kind[(d.ANZSOC_DIVISION == "Assault") & (d.ANZSOC_SUBDIVISION != "Assault of a prescribed officer")] = "assault"
    kind[d.ANZSOC_SUBDIVISION == "Theft from retail premises"] = "shop"
    month = pd.PeriodIndex(pd.to_datetime(d.YEAR_MONTH), freq="M")
    latest = month.max()
    d["kind"] = kind
    d["board"] = d.CB2014_NAM.map(board_name)
    d["years_ago"] = (latest.ordinal - month.map(lambda p: p.ordinal)) // 12
    d["n"] = d.VICTIMISATIONS
    return d[(d.kind != "") & d.CB2014_NAM.notna()], latest


class Overlay:
    """Shares values from small source polygons out to larger ones by area."""

    def __init__(self, features, fields):
        pairs = [(make_valid(shape(f["geometry"])), f["properties"]) for f in features if f["geometry"]]
        self.shapes = [s for s, _ in pairs]
        self.values = np.array([[p[f] or 0 for f in fields] for _, p in pairs])
        self.areas = np.array([s.area for s in self.shapes])
        self.tree = STRtree(self.shapes)

    def total(self, target):
        hits = self.tree.query(target)
        share = np.array([self.shapes[i].intersection(target).area for i in hits]) / self.areas[hits]
        return share @ self.values[hits]


def per_thousand(count, residents, years=1):
    return round(count / years / residents * 1000, 1)


def build_boards(police, population):
    counts = police.pivot_table(index="board", columns=["kind", "years_ago"], values="n", aggfunc="sum", fill_value=0)
    rows, residents = [], {}
    for f in load_features("local_boards.json"):
        name = f["properties"]["TALB2026_V1_00_NAME"]
        if "Local Board" in name:
            residents[board_name(name)] = population.total(make_valid(shape(f["geometry"])))
    residents["Auckland"] = sum(residents.values())
    counts.loc["Auckland"] = counts.sum()
    for board, (before, now) in residents.items():
        row = {"board": board, "pop": round(now)}
        for k in KINDS:
            n_now, n_before = int(counts.loc[board, (k, 0)]), int(counts.loc[board, (k, 3)])
            change = None
            if n_before >= MIN_BASE_COUNT:
                change = round((per_thousand(n_now, now) / per_thousand(n_before, before) - 1) * 100)
            row[k] = {"n": n_now, "rate": per_thousand(n_now, now), "change": change}
        rows.append(row)
    return rows


def build_areas(police, population, jobs):
    recent = police[police.years_ago < 2]
    counts = recent.pivot_table(index="AU2014", columns="kind", values="n", aggfunc="sum", fill_value=0)
    boards = police.groupby("AU2014").board.agg(lambda s: s.mode()[0])
    rows, shapes = [], []
    for f in load_features("area_units.json"):
        code = f["properties"]["AU2017_V1_00"]
        if code not in boards.index:
            continue
        outline = make_valid(shape(f["geometry"]))
        residents = population.total(outline)[1]
        workers = jobs.total(outline)[0]
        n = counts.loc[code] if code in counts.index else dict.fromkeys([*KINDS, "shop"], 0)
        busy_shops = residents > 0 and n["shop"] / 2 / residents * 1000 >= SHOP_THEFT_RATE
        row = {
            "code": code, "area": f["properties"]["AU2017_V1_00_NAME"], "board": boards[code],
            "pop": round(residents), "commercial": bool(workers > residents or busy_shops),
        }
        for k in KINDS:
            enough = residents >= MIN_RESIDENTS
            row[k] = {"n": int(n[k]), "rate": per_thousand(n[k], residents, years=2) if enough else None}
        rows.append(row)
        shapes.append(outline)
    outlines = {r["code"]: rings(s) for r, s in zip(rows, coverage_simplify(shapes, SIMPLIFY_DEGREES))}
    return rows, outlines


def rings(geometry):
    """Outer rings only, without slivers, rounded to about 10 m."""
    parts = getattr(geometry, "geoms", [geometry])
    return [
        [[round(x, 4), round(y, 4)] for x, y in p.exterior.coords]
        for p in parts if p.geom_type == "Polygon" and p.area > 2e-6
    ]


def write(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / name, "w") as out:
        json.dump(data, out, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    police, latest = load_police()
    population = Overlay(load_features("population_grid.json"), ["PopEst2023", "PopEst2025"])
    jobs = Overlay(load_features("employees.json"), ["ec2025"])
    areas, outlines = build_areas(police, population, jobs)
    write("boards.json", {"latest": str(latest), "rows": build_boards(police, population)})
    write("areas.json", {"latest": str(latest), "rows": areas})
    write("shapes.json", outlines)
    print(f"built to {latest}: {len(areas)} areas")
