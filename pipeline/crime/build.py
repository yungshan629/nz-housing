"""Turn the raw files into the JSON the crime page reads (public/crime/data/).

Rates are victimisations per 1,000 residents per year. Districts and local
boards use the latest 12 months; small areas use the latest 24 because single-year counts are
too noisy. Areas under MIN_RESIDENTS get no rate.
"""
import json
from collections import defaultdict

import numpy as np
import pandas as pd
from shapely import STRtree, area, coverage_simplify, intersection, make_valid
from shapely.geometry import shape

from pipeline.config import PUBLIC, RAW
from pipeline.names import board_name, district_name, plain
from pipeline.shapes import rings

OUT = PUBLIC / "crime" / "data"
COUNTRY = "New Zealand"
AUCKLAND = "Auckland"

KINDS = ["burglary", "car", "from_car", "assault"]
MIN_RESIDENTS = 1000
MIN_BASE_COUNT = 50  # below this, a three-year change is mostly noise
SHOP_THEFT_RATE = 50  # per 1,000 residents: marks an area as commercial
SIMPLIFY_DEGREES = 0.0009


def load_features(name):
    return json.load(open(RAW / name))["features"]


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
    d["district"] = d.TERRITORIAL_AUTHORITY.map(lambda name: district_name(name.strip(".")))
    d["board"] = d.CB2014_NAM.where(d.district == AUCKLAND).map(board_name, na_action="ignore")
    d["years_ago"] = (latest.ordinal - month.map(lambda p: p.ordinal)) // 12
    d["n"] = d.VICTIMISATIONS
    return d[(d.kind != "") & ~d.district.str.startswith("Chatham Islands")], latest


class Overlay:
    """Shares values from small source polygons out to larger ones by area."""

    def __init__(self, features, fields):
        pairs = [(make_valid(shape(f["geometry"])), f["properties"]) for f in features if f["geometry"]]
        self.shapes = np.array([s for s, _ in pairs])
        self.values = np.array([[p[f] or 0 for f in fields] for _, p in pairs])
        self.areas = area(self.shapes)
        self.tree = STRtree(self.shapes)

    def total(self, target):
        inside = self.tree.query(target, predicate="contains")
        edge = np.setdiff1d(self.tree.query(target, predicate="intersects"), inside)
        share = area(intersection(self.shapes[edge], target)) / self.areas[edge]
        return self.values[inside].sum(axis=0) + share @ self.values[edge]


def per_thousand(count, residents, years=1):
    return round(count / years / residents * 1000, 1)


def load_residents(population):
    """{name: residents in 2023 and 2025} for the districts and for the local boards."""
    districts, boards = {}, {}
    for f in load_features("local_boards.json"):
        name = f["properties"]["TALB2026_V1_00_NAME"]
        if name.startswith(("Chatham Islands", "Area Outside")):
            continue
        total = population.total(make_valid(shape(f["geometry"])))
        if name.endswith(" Local Board Area"):
            boards[board_name(name)] = total
        else:
            districts[district_name(name)] = total
    districts[AUCKLAND] = sum(boards.values())
    return districts, boards


def spell(names, known):
    """Police names have no macrons, so swap in the known spelling."""
    spelling = {plain(k): k for k in known}
    if unknown := set(names.dropna().map(plain)) - set(spelling):
        raise RuntimeError(f"unknown areas: {unknown}")
    return names.map(lambda n: spelling[plain(n)], na_action="ignore")


def summarise(police, column, residents):
    """One row per area: its rate for each kind and the change over three years."""
    counts = police.pivot_table(index=column, columns=["kind", "years_ago"], values="n", aggfunc="sum", fill_value=0)
    rows = []
    for name, (before, now) in residents.items():
        row = {"area": name, "pop": round(now)}
        for k in KINDS:
            n_now, n_before = (int(counts.get((k, years), {}).get(name, 0)) for years in (0, 3))
            change = None
            if n_before >= MIN_BASE_COUNT:
                change = round((per_thousand(n_now, now) / per_thousand(n_before, before) - 1) * 100)
            row[k] = {"n": n_now, "rate": per_thousand(n_now, now), "change": change}
        rows.append(row)
    return rows


def build_areas(police, population, jobs):
    recent = police[police.years_ago < 2]
    counts = recent.pivot_table(index="AU2014", columns="kind", values="n", aggfunc="sum", fill_value=0)
    known = police.dropna(subset=["AU2014"]).groupby("AU2014")
    districts = known.district.agg(lambda s: s.mode()[0])
    boards = known.board.agg(lambda s: next(iter(s.mode()), None))
    rows, shapes = [], []
    for f in load_features("area_units.json"):
        code = f["properties"]["AU2017_V1_00"]
        if code not in districts.index or not f["geometry"]:
            continue
        outline = make_valid(shape(f["geometry"]), method="structure", keep_collapsed=False)
        residents = population.total(outline)[1]
        workers = jobs.total(outline)[0]
        n = counts.loc[code] if code in counts.index else dict.fromkeys([*KINDS, "shop"], 0)
        busy_shops = residents > 0 and n["shop"] / 2 / residents * 1000 >= SHOP_THEFT_RATE
        row = {"code": code, "area": f["properties"]["AU2017_V1_00_NAME"], "district": districts[code]}
        if pd.notna(boards[code]):
            row["board"] = boards[code]
        row |= {"pop": round(residents), "commercial": bool(workers > residents or busy_shops)}
        for k in KINDS:
            enough = residents >= MIN_RESIDENTS
            row[k] = {"n": int(n[k]), "rate": per_thousand(n[k], residents, years=2) if enough else None}
        rows.append(row)
        shapes.append(outline)
    outlines = defaultdict(dict)
    for row, simple in zip(rows, coverage_simplify(shapes, SIMPLIFY_DEGREES)):
        outlines[row["district"]][row["code"]] = rings(simple)
    return rows, outlines


def write(name, data):
    (OUT / name).parent.mkdir(parents=True, exist_ok=True)
    with open(OUT / name, "w") as out:
        json.dump(data, out, allow_nan=False, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    police, latest = load_police()
    population = Overlay(load_features("population_grid.json"), ["PopEst2023", "PopEst2025"])
    jobs = Overlay(load_features("employees.json"), ["ec2025"])
    districts, boards = load_residents(population)
    police = police.assign(district=spell(police.district, districts), board=spell(police.board, boards))
    areas, outlines = build_areas(police, population, jobs)

    country = summarise(police.assign(country=COUNTRY), "country", {COUNTRY: sum(districts.values())})
    write("places.json", {
        "latest": str(latest),
        "country": country[0],
        "districts": summarise(police, "district", districts),
        "boards": summarise(police, "board", boards),
    })
    write("areas.json", areas)
    for district, shapes in outlines.items():
        write(f"shapes/{plain(district)}.json", shapes)
    print(f"built to {latest}: {len(districts)} districts, {len(areas)} small areas")
