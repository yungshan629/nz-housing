"""Turn addresses, schools, stores, stations, parks and bus stops into files the home finder reads.

- addresses/<n>.json: every address, split by street name so that a visitor's
  browser finds an address without sending it to anyone.
- places.json: schools, large stores and train stations for the whole country.
- near/<tile>.json: parks and bus stops in one tenth of a degree.
Coordinates are whole numbers: degrees times 100,000, about a metre.
"""
import json
import re
import shutil
from collections import defaultdict

import numpy as np
import pyarrow.parquet as pq
import shapely

from pipeline.config import PUBLIC, RAW
from pipeline.homes.download import RELEASE
from pipeline.names import plain

SOURCE = RAW / "homes"
OUT = PUBLIC / "homes" / "data"
SCALE = 100_000
BUCKETS = 1024  # address files; the same number is in public/homes/score.js
TILES = 10  # per degree; the same number is in public/homes/score.js

PRIMARY = {"Full Primary", "Contributing", "Composite", "Composite (Year 1-10)"}
SECONDARY = {"Secondary (Year 7-15)", "Secondary (Year 9-15)", "Secondary (Year 7-10)", "Secondary (Year 11-15)", "Composite"}

# Name patterns for each chain, and whether it is mainly a supermarket.
CHAINS = {
    "Woolworths": (r"(woolworths|countdown)\b", True),
    "New World": (r"new world\b", True),
    "PAK'nSAVE": (r"pak.?n ?.?save\b", True),
    "FreshChoice": (r"fresh ?choice\b", True),
    "Costco": (r"costco\b", True),
    "The Warehouse": (r"the warehouse\b(?! stationery)", False),
    "Kmart": (r"kmart\b", False),
    "Bunnings": (r"bunnings\b", False),
    "Mitre 10": (r"mitre ?10\b", False),
}
STORE_KINDS = {"food_and_beverage_store", "department_store", "hardware_home_and_garden_store", "warehouse_club_store", "shopping"}
SAME_STORE = 0.004  # degrees, about 400 m: one shop is often listed more than once

# Stations with regular commuter or regional trains. The source also lists
# heritage, miniature and cable car stops, which the names below leave out.
RAIL = [(174.55, -37.22, 174.97, -36.84), (174.76, -41.29, 175.67, -40.87), (175.15, -37.80, 175.28, -37.55)]
NOT_COMMUTER = {
    "Sir Keith Park", "Waitītiko", "Glenbrook", "Morley Road", "Victoria Avenue", "The Strand",
    "Clifton", "Talavera", "Salamanca", "Kelburn", "Lambton", "Hulls Creek", "McKirdy", "Aotea Lagoon Miniature Railway",
}
MIN_PARK = 3000  # square metres


def read(name):
    table = pq.read_table(SOURCE / f"{name}.parquet").to_pandas()
    table["shape"] = shapely.from_wkb(table.geometry)
    if "names" in table:
        table["name"] = [n["primary"] if n else "" for n in table.names]
    return table.drop(columns=["geometry", "names"], errors="ignore")


def whole(values):
    return np.round(np.asarray(values) * SCALE).astype(int).tolist()


def street_key(street):
    """Lower case without macrons or punctuation. score.js does the same."""
    return " ".join(re.sub(r"[^a-z0-9 ]", "", plain(street).lower()).split())


def bucket(key):
    value = 0
    for character in key:
        value = (value * 31 + ord(character)) % BUCKETS
    return value


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False))


def build_addresses():
    d = read("addresses")
    d = d[d.country == "NZ"]
    d["city"] = [levels[0]["value"] for levels in d.address_levels]
    d["suburb"] = [levels[-1]["value"] or levels[0]["value"] for levels in d.address_levels]
    # Units in one building share a number and nearly a position.
    d = d.drop_duplicates(["street", "number", "suburb", "city"])
    d["x"], d["y"] = whole(shapely.get_x(d["shape"])), whole(shapely.get_y(d["shape"]))
    files = defaultdict(list)
    for (street, suburb, city), rows in d.groupby(["street", "suburb", "city"], sort=True):
        x, y = int(rows.x.iloc[0]), int(rows.y.iloc[0])
        offsets = np.column_stack([rows.x - x, rows.y - y]).ravel().tolist()
        files[bucket(street_key(street))].append([street, suburb, city, x, y, ",".join(rows.number), offsets])
    shutil.rmtree(OUT / "addresses", ignore_errors=True)
    for number, streets in files.items():
        write(OUT / "addresses" / f"{number}.json", streets)
    print(f"addresses: {len(d)} in {len(files)} files")


def find_schools():
    schools = []
    for row in json.loads((SOURCE / "facilities.json").read_text()):
        a, centre = row["attributes"], row["centroid"]
        levels = ("p" if a["use_type"] in PRIMARY else "") + ("s" if a["use_type"] in SECONDARY else "")
        if levels:
            schools.append([a["name"], levels, *whole([centre["x"], centre["y"]])])
    return sorted(schools)


def find_stores():
    d = read("places")
    d = d[d.basic_category.isin(STORE_KINDS) & (d.confidence > 0.6)]
    stores = []
    for chain, (pattern, groceries) in CHAINS.items():
        found = d[d.name.str.match(pattern, case=False) & ~d.name.str.contains("fuel|distribution|support office", case=False)]
        kept = []
        for shape in found.sort_values("confidence", ascending=False)["shape"]:
            if all(shape.distance(other) > SAME_STORE for other in kept):
                kept.append(shape)
        stores += [[chain, int(groceries), *whole([s.x, s.y])] for s in kept]
        print(f"  {chain}: {len(kept)}")
    return stores


def find_stations(transit):
    d = transit[(transit["class"] == "railway_station") & (transit.name != "") & ~transit.name.isin(NOT_COMMUTER)]
    stations = {}
    for name, shape in zip(d.name, shapely.centroid(d["shape"].to_numpy())):
        if any(w < shape.x < e and s < shape.y < n for w, s, e, n in RAIL):
            stations[name] = [name, *whole([shape.x, shape.y])]
    return sorted(stations.values())


def tile(value):
    return int(np.floor(value * TILES))


def build_tiles(transit):
    tiles = defaultdict(lambda: {"parks": [], "stops": []})
    stops = shapely.centroid(transit[transit["class"] == "bus_stop"]["shape"].to_numpy())
    for stop in stops:
        tiles[tile(stop.x), tile(stop.y)]["stops"] += whole([stop.x, stop.y])

    land = read("land")
    land = land[shapely.get_type_id(land["shape"]) >= 3]
    parks = 0
    for name, shape in zip(land.name, land["shape"]):
        shape = shapely.make_valid(shape)
        squeeze = np.cos(np.radians(shape.centroid.y))
        area = shape.area * squeeze * 111_320**2
        if area < MIN_PARK:
            continue
        parks += 1
        shape = shapely.simplify(shape, 0.00005)
        west, south, east, north = shape.bounds
        for column in range(tile(west), tile(east) + 1):
            for row in range(tile(south), tile(north) + 1):
                part = shape.intersection(shapely.box(column / TILES, row / TILES, (column + 1) / TILES, (row + 1) / TILES))
                rings = [
                    whole(shapely.get_coordinates(ring)[:-1].ravel())
                    for polygon in shapely.get_parts(part) if polygon.geom_type == "Polygon"
                    for ring in shapely.get_rings(polygon)
                ]
                if rings:
                    tiles[column, row]["parks"].append([name, round(area / 10_000, 1), rings])
    shutil.rmtree(OUT / "near", ignore_errors=True)
    for (column, row), content in tiles.items():
        write(OUT / "near" / f"{column}_{row}.json", content)
    print(f"tiles: {len(tiles)}, parks: {parks}, bus stops: {len(stops)}")
    return sorted(f"{column}_{row}" for column, row in tiles)


if __name__ == "__main__":
    build_addresses()
    transit = read("transit")
    tiles = build_tiles(transit)
    places = {"release": RELEASE[:10], "tiles": tiles, "schools": find_schools(), "stores": find_stores(), "stations": find_stations(transit)}
    write(OUT / "places.json", places)
    print({name: len(places[name]) for name in ("schools", "stores", "stations")})
