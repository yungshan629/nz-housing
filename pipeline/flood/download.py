"""Download the council flood layers into data/raw/flood/ (not committed).

Needs no other files, but the build also uses the crime page's Stats NZ files.
"""
import json
import urllib.parse
import urllib.request

from pipeline.config import RAW
from pipeline.flood.sources import SOURCES, UNMODELLED
from pipeline.names import plain

PAGE_SIZE = 500
TOLERANCE = 0.00003  # degrees, about 3 m


def fetch(url, **query):
    request = urllib.request.Request(f"{url}/query?{urllib.parse.urlencode(query)}", headers={"User-Agent": "flood-layer-download"})
    with urllib.request.urlopen(request, timeout=300) as response:
        data = json.load(response)
    if "error" in data:
        raise RuntimeError(f"{url}: {data['error']}")
    return data


def download(url, where):
    """Pages through object ids, because offsets are slow or missing on some servers."""
    found = fetch(url, where=where, returnIdsOnly="true", f="json")
    key, ids = found["objectIdFieldName"], sorted(found["objectIds"])
    geometries = []
    for start in range(0, len(ids), PAGE_SIZE):
        page = ids[start:start + PAGE_SIZE]
        data = fetch(url, where=f"({where}) AND {key} >= {page[0]} AND {key} <= {page[-1]}", outFields=key, f="geojson",
                     outSR=4326, geometryPrecision=6, maxAllowableOffset=TOLERANCE, resultRecordCount=PAGE_SIZE)
        if len(data["features"]) != len(page):
            raise RuntimeError(f"{url}: got {len(data['features'])} of {len(page)} polygons")
        geometries += [f["geometry"] for f in data["features"] if f["geometry"]]
    return geometries


if __name__ == "__main__":
    folder = RAW / "flood"
    folder.mkdir(parents=True, exist_ok=True)
    for prefix, layers in (("", SOURCES), ("unmodelled ", UNMODELLED)):
        for district, parts in layers.items():
            geometries = [g for url, where in parts for g in download(url, where)]
            with open(folder / f"{prefix}{plain(district)}.json", "w") as out:
                json.dump(geometries, out)
            print(f"{prefix}{district}: {len(geometries)} polygons", flush=True)
