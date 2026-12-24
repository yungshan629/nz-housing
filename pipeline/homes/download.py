"""Download the New Zealand part of four Overture Maps layers and LINZ's list of schools.

Overture publishes a new release each month and keeps only the last few, so set
RELEASE to a current one from https://docs.overturemaps.org/release/latest/.
"""
import json
from urllib.parse import urlencode
from urllib.request import urlopen

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
import pyarrow.parquet as pq

from pipeline.config import RAW

RELEASE = "2026-12-16.0"
OUT = RAW / "homes"
WEST, EAST, SOUTH, NORTH = 166, 179, -48, -34
LAYERS = {
    "addresses": ("addresses", "address", ["street", "number", "address_levels", "country", "geometry"]),
    "places": ("places", "place", ["names", "basic_category", "confidence", "geometry"]),
    "land": ("base", "land_use", ["class", "names", "geometry"]),
    "transit": ("base", "infrastructure", ["class", "names", "geometry"]),
}
WANTED = {
    "land": ["park", "recreation_ground", "nature_reserve"],
    "transit": ["bus_stop", "railway_station"],
}
SCHOOLS = "https://services.arcgis.com/xdsHIIxuCWByZiCB/ArcGIS/rest/services/LINZ_NZ_Facilities/FeatureServer/0/query"


def download_layer(name):
    theme, kind, columns = LAYERS[name]
    source = fs.S3FileSystem(anonymous=True, region="us-west-2")
    data = ds.dataset(f"overturemaps-us-west-2/release/{RELEASE}/theme={theme}/type={kind}/", filesystem=source, format="parquet")
    box = lambda side: pc.field("bbox", side)
    wanted = (box("xmin") > WEST) & (box("xmax") < EAST) & (box("ymin") > SOUTH) & (box("ymax") < NORTH)
    if name in WANTED:
        wanted &= pc.field("class").isin(WANTED[name])
    table = data.to_table(columns=columns, filter=wanted)
    pq.write_table(table, OUT / f"{name}.parquet")
    print(f"{name}: {table.num_rows}")


def download_schools():
    rows, page = [], 1000
    while True:
        query = urlencode({
            "where": "1=1", "outFields": "name,use_,use_type,source_facility_id", "returnGeometry": "false", "returnCentroid": "true",
            "outSR": 4326, "orderByFields": "OBJECTID", "resultOffset": len(rows), "resultRecordCount": page, "f": "json",
        })
        with urlopen(f"{SCHOOLS}?{query}") as response:
            found = json.load(response)["features"]
        rows += found
        if len(found) < page:
            break
    (OUT / "facilities.json").write_text(json.dumps(rows, ensure_ascii=False))
    print(f"facilities: {len(rows)}")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for layer in LAYERS:
        download_layer(layer)
    download_schools()
