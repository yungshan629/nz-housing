"""Turn the council flood layers into the JSON the flood page reads (public/flood/data/).

Uses the Stats NZ files downloaded for the crime page, and the crime page's list
of small areas. The share for an area is the part of each 250 m block that the
council maps as flooding, averaged over the blocks' residents, so farmland and
parks count little. It describes land, not houses.
"""
import json
import math
import shutil
from collections import defaultdict
from multiprocessing import Pool

import numpy as np
from shapely import STRtree, area, intersection, intersects, make_valid, unary_union
from shapely.geometry import Polygon, shape

from pipeline.config import PUBLIC, RAW
from pipeline.flood.sources import SOURCES, UNMODELLED
from pipeline.names import plain

OUT = PUBLIC / "flood" / "data"
STEPS = 1000  # outlines keep detail down to about this fraction of the area's width
FINEST = 0.00004  # degrees, about 4 m
UNMODELLED_LIMIT = 0.5
CRIME_AREAS = json.load(open(PUBLIC / "crime" / "data" / "areas.json"))


def valid(geometry):
    return make_valid(shape(geometry), method="structure", keep_collapsed=False)


def load_polygons(path):
    """The servers send holes as separate overlapping polygons, so overlaps within one shape are cut out."""
    pieces = (make_valid(shape(g)) for g in json.load(open(path)))
    return np.array([p for piece in pieces for p in getattr(piece, "geoms", [piece]) if p.geom_type in ("Polygon", "MultiPolygon")])


def outline(geometry, extent):
    """Rings with their holes, to be filled with the even-odd rule, as detailed as a map of `extent` can show."""
    tolerance = max(FINEST, math.sqrt(extent.area) / STEPS)
    digits = 5 if tolerance < 0.0001 else 4
    simple = geometry.simplify(tolerance)
    return [
        [[round(x, digits), round(y, digits)] for x, y in ring.coords]
        for polygon in getattr(simple, "geoms", [simple]) if polygon.geom_type == "Polygon"
        for ring in [polygon.exterior, *polygon.interiors] if Polygon(ring).area > (2 * tolerance) ** 2
    ]


class Layer:
    """Many polygons that can be cut to an area."""

    def __init__(self, polygons):
        self.polygons = polygons
        self.tree = STRtree(polygons)

    def within(self, target):
        near = self.polygons[self.tree.query(target, predicate="intersects")]
        return make_valid(unary_union(intersection(near, target)), method="structure", keep_collapsed=False)


class Population:
    def __init__(self):
        features = [f for f in json.load(open(RAW / "population_grid.json"))["features"] if f["geometry"] and f["properties"]["PopEst2025"]]
        self.blocks = np.array([valid(f["geometry"]) for f in features])
        self.residents = np.array([f["properties"]["PopEst2025"] for f in features])
        self.tree = STRtree(self.blocks)

    def flooded(self, target, flood):
        """(residents, residents weighted by the flooded part of their block) inside an area."""
        near = self.tree.query(target, predicate="intersects")
        parts = intersection(self.blocks[near], target)
        size = area(parts)
        near, parts, size = near[size > 0], parts[size > 0], size[size > 0]
        residents = self.residents[near] * size / area(self.blocks[near])
        share = np.zeros(len(parts))
        touched = intersects(parts, flood)
        share[touched] = area(intersection(parts[touched], flood)) / size[touched]
        return residents.sum(), residents @ share


def write(name, data):
    (OUT / name).parent.mkdir(parents=True, exist_ok=True)
    with open(OUT / name, "w") as out:
        json.dump(data, out, allow_nan=False, ensure_ascii=False, separators=(",", ":"))


def percent(flooded, residents):
    return round(100 * flooded / residents, 1) if residents else None


def build_district(district, rows, shapes, population):
    """Writes the district's files and returns the share for it and for each of its boards."""
    flood = Layer(load_polygons(RAW / "flood" / f"{plain(district)}.json"))
    gaps = Layer(load_polygons(RAW / "flood" / f"unmodelled {plain(district)}.json")) if district in UNMODELLED else None
    small, unmodelled = [], []
    pieces = defaultdict(list)  # place -> (outline, flooded part) of its small areas
    totals = defaultdict(lambda: np.zeros(2))
    for row in rows:
        target = shapes[row["code"]]
        flooded = flood.within(target)
        gap = gaps.within(target) if gaps else None
        missing = gap is not None and gap.area / target.area > UNMODELLED_LIMIT
        residents, weighted = population.flooded(target, flooded)
        entry = {"code": row["code"], "area": row["area"], "pop": round(residents)}
        if "board" in row:
            entry["board"] = row["board"]
        entry["share"] = None if missing or residents < 1 else percent(weighted, residents)
        small.append(entry)
        for place in {district, row.get("board", district)}:
            pieces[place].append((target, flooded))
            if not missing:
                totals[place] += residents, weighted
        if gap is not None:
            unmodelled.append(gap)
        write(f"detail/{plain(district)}/{row['code']}.json", {"outline": outline(target, target), "flood": outline(flooded, target)})
    for place, parts in pieces.items():
        extent = unary_union([target for target, _ in parts])
        data = {"flood": outline(unary_union([flooded for _, flooded in parts]), extent)}
        if place == district:
            data["areas"] = small
            if unmodelled:
                data["unmodelled"] = outline(unary_union(unmodelled), extent)
        write(f"places/{plain(place)}.json", data)
    return {place: percent(weighted, residents) for place, (residents, weighted) in totals.items()}


def build(district):
    rows = [row for row in CRIME_AREAS if row["district"] == district]
    codes = {row["code"] for row in rows}
    shapes = {
        f["properties"]["AU2017_V1_00"]: valid(f["geometry"])
        for f in json.load(open(RAW / "area_units.json"))["features"] if f["properties"]["AU2017_V1_00"] in codes
    }
    shares = build_district(district, rows, shapes, Population())
    print(f"{district}: {len(rows)} small areas, {shares[district]}%", flush=True)
    return shares


if __name__ == "__main__":
    shutil.rmtree(OUT, ignore_errors=True)
    with Pool() as pool:
        shares = {place: share for part in pool.imap(build, SOURCES) for place, share in part.items()}
    write("shares.json", shares)
