"""Draw the local board outlines for the market map.

Uses the Stats NZ boundaries that pipeline.crime.download saves. Run it again
only when the boundaries change.
"""
import json

from shapely import coverage_simplify, make_valid, union_all
from shapely.geometry import shape

from pipeline.config import PUBLIC, RAW
from pipeline.shapes import rings

SIMPLIFY_DEGREES = 0.0012


def load(name):
    """(properties, geometry) of each area in a downloaded layer."""
    features = json.load(open(RAW / name))["features"]
    return [(f["properties"], make_valid(shape(f["geometry"]))) for f in features if f["geometry"]]


if __name__ == "__main__":
    # Board boundaries run out to sea, so cut away the area units that have no land.
    water = union_all([g for p, g in load("area_units.json") if p["LAND_AREA_SQ_KM"] == 0])
    boards = {}
    for properties, geometry in load("local_boards.json"):
        name = properties["TALB2026_V1_00_NAME"]
        if name.endswith(" Local Board Area"):
            # The sales data calls Aotea/Great Barrier "Great Barrier".
            boards[name.removesuffix(" Local Board Area").removeprefix("Aotea/")] = geometry - water
    simple = coverage_simplify(list(boards.values()), SIMPLIFY_DEGREES)
    with open(PUBLIC / "market" / "data" / "shapes.json", "w") as out:
        json.dump({b: rings(s) for b, s in zip(boards, simple)}, out, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(boards)} boards")
