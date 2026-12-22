"""Pull the columns we need out of the police .hyper file into data/raw/police.csv."""
import csv

from tableauhyperapi import Connection, HyperProcess, Telemetry

from pipeline.config import RAW

COLUMNS = [
    "YEAR_MONTH", "ANZSOC_DIVISION", "ANZSOC_SUBDIVISION", "ANZSOC_GROUP",
    "LOCN_TYPE_DIVISION", "VICTIMISATIONS", "AU2014", "CB2014_NAM", "TERRITORIAL_AUTHORITY",
]

if __name__ == "__main__":
    columns = ",".join(f'"{c}"' for c in COLUMNS)
    query = f'select {columns} from "Extract"."Extract"'
    with (
        HyperProcess(Telemetry.DO_NOT_SEND_USAGE_DATA_TO_TABLEAU, parameters={"log_config": ""}) as hyper,
        Connection(hyper.endpoint, RAW / "police.hyper") as connection,
    ):
        rows = connection.execute_list_query(query)
    with open(RAW / "police.csv", "w", newline="") as out:
        csv.writer(out).writerows([COLUMNS, *rows])
    print(f"police.csv: {len(rows)} rows")
