"""List the suburbs of each city or town for the news page, from the home finder's address files.

    python -m pipeline.suburbs
"""

import json
from collections import defaultdict
from pathlib import Path

PUBLIC = Path(__file__).parent.parent / "public"


def main():
    suburbs = defaultdict(set)
    for path in (PUBLIC / "homes" / "data" / "addresses").glob("*.json"):
        for _, suburb, city, *_ in json.loads(path.read_text(encoding="utf-8")):
            if suburb and city:
                suburbs[city].add(suburb)
    listed = {city: sorted(names) for city, names in sorted(suburbs.items())}
    out = PUBLIC / "news" / "suburbs.json"
    out.write_text(json.dumps(listed, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{sum(map(len, listed.values()))} suburbs in {len(listed)} cities and towns")


if __name__ == "__main__":
    main()
