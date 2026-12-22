"""Download the raw inputs for the crime page into data/raw/ (not committed).

Police: "Victimisations Time and Place", the workbook behind policedata.nz.
Stats NZ: area boundaries, the 250 m population grid and employee counts.
"""
import json
import shutil
import urllib.parse
import urllib.request
import zipfile

from pipeline.config import RAW

POLICE_URL = "https://public.tableau.com/workbooks/VictimisationsTimeandPlace.twb"
STATS_URL = "https://services2.arcgis.com/vKb0s8tBIA3bdocZ/arcgis/rest/services/"
AUCKLAND_BBOX = "174.1,-37.35,175.6,-35.9"
PAGE_SIZE = 500

LAYERS = {
    "area_units.json": "Area_Unit_2017/FeatureServer/0",
    "local_boards.json": "Territorial_Authority_Local_Board_2026/FeatureServer/0",
    "population_grid.json": "NZGrid_250m_ERP/FeatureServer/1",
    "employees.json": "2025_employees_by_statistical_area_2_2/FeatureServer/0",
}


def download_police():
    """The workbook is a zip; the rows are in a Tableau .hyper file inside it."""
    archive = RAW / "police.zip"
    with urllib.request.urlopen(POLICE_URL) as response, open(archive, "wb") as out:
        shutil.copyfileobj(response, out)
    with zipfile.ZipFile(archive) as z:
        extracts = [n for n in z.namelist() if n.startswith("Data/Tableau Data/") and n.endswith(".hyper")]
        if len(extracts) != 1:
            raise RuntimeError(f"expected one Tableau extract, found {extracts}")
        with z.open(extracts[0]) as src, open(RAW / "police.hyper", "wb") as out:
            shutil.copyfileobj(src, out)
    archive.unlink()


def download_layer(path, filename):
    features = []
    while True:
        query = urllib.parse.urlencode({
            "where": "1=1", "outFields": "*", "f": "geojson", "outSR": 4326,
            "resultOffset": len(features), "resultRecordCount": PAGE_SIZE,
            "geometry": AUCKLAND_BBOX, "geometryType": "esriGeometryEnvelope", "inSR": 4326,
            "spatialRel": "esriSpatialRelIntersects", "geometryPrecision": 5,
            "maxAllowableOffset": 0.0003,
        })
        with urllib.request.urlopen(f"{STATS_URL}{path}/query?{query}") as response:
            page = json.load(response)
        if "error" in page:
            raise RuntimeError(f"{path}: {page['error']}")
        features += page["features"]
        if len(page["features"]) < PAGE_SIZE:
            break
    with open(RAW / filename, "w") as out:
        json.dump({"type": "FeatureCollection", "features": features}, out)
    print(f"{filename}: {len(features)} features")


if __name__ == "__main__":
    RAW.mkdir(parents=True, exist_ok=True)
    for filename, path in LAYERS.items():
        download_layer(path, filename)
    download_police()
    print("police.hyper: done")
