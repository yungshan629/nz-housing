"""Draw the district and local board outlines for the market maps.

Uses the Stats NZ boundaries that pipeline.crime.download saves, plus one layer
downloaded here. Run it again only when the boundaries change.
"""
import json
import shutil
import urllib.parse
import urllib.request

from shapely import coverage_simplify, make_valid, union_all
from shapely.geometry import MultiPolygon, shape

from pipeline.config import PUBLIC, RAW
from pipeline.market.names import board_name, district_name
from pipeline.shapes import rings

# Territorial authorities and local boards (2023), already cut at the coastline.
CLIPPED = (
    "https://services2.arcgis.com/vKb0s8tBIA3bdocZ/arcgis/rest/services/"
    "TALB_2023Census_DwellingDensity_FINAL_Clipped/FeatureServer/0/query?"
)
CLIPPED_NAME = "TALB2023_V1_00_NAME"
BOARD_DEGREES = 0.0012
DISTRICT_DEGREES = 0.005
MIN_ISLAND = 5e-5  # square degrees, about 0.5 km2: too small to see on the national map


def download_districts():
    query = urllib.parse.urlencode({
        "where": "1=1", "outFields": CLIPPED_NAME, "f": "geojson", "outSR": 4326, "geometryPrecision": 6,
    })
    with urllib.request.urlopen(CLIPPED + query) as response, open(RAW / "districts_clipped.json", "wb") as out:
        shutil.copyfileobj(response, out)


def load(name):
    """(properties, geometry) of each area in a downloaded layer."""
    features = json.load(open(RAW / name))["features"]
    return [(f["properties"], shape(f["geometry"])) for f in features if f["geometry"]]


def local_boards():
    # These boundaries run out to sea, so cut away the area units that have no land.
    water = union_all([make_valid(g) for p, g in load("area_units.json") if p["LAND_AREA_SQ_KM"] == 0])
    return {
        board_name(p["TALB2026_V1_00_NAME"]): make_valid(g) - water
        for p, g in load("local_boards.json") if p["TALB2026_V1_00_NAME"].endswith(" Local Board Area")
    }


def without_specks(geometry):
    return MultiPolygon([p for p in getattr(geometry, "geoms", [geometry]) if p.area >= MIN_ISLAND])


def districts():
    """Every district but the Chatham Islands, with Auckland as one piece."""
    shapes, auckland = {}, []
    for p, g in load("districts_clipped.json"):
        name = p[CLIPPED_NAME]
        clean = make_valid(g, method="structure", keep_collapsed=False)
        if name.endswith(" Local Board Area"):
            auckland.append(clean)
        elif not name.startswith(("Chatham Islands", "Area Outside")):
            shapes[district_name(name)] = without_specks(clean)
    return {**shapes, "Auckland": without_specks(union_all(auckland))}


def write(name, shapes, tolerance, digits):
    simple = coverage_simplify(list(shapes.values()), tolerance)
    outlines = {n: rings(s, digits) for n, s in zip(shapes, simple)}
    with open(PUBLIC / "market" / "data" / name, "w") as out:
        json.dump(outlines, out, ensure_ascii=False, separators=(",", ":"))
    print(f"{name}: {len(outlines)} areas")


if __name__ == "__main__":
    download_districts()
    write("boards.json", local_boards(), BOARD_DEGREES, digits=4)
    write("districts.json", districts(), DISTRICT_DEGREES, digits=3)
