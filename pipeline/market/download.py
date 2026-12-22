"""Download the ministry's property and sales workbook into data/raw/ (not committed).

The file name changes every month, so the link is read from the page that offers it.
"""
import re
import shutil
import urllib.parse
import urllib.request

from pipeline.config import RAW

PAGE = "https://www.hud.govt.nz/stats-and-insights/property-and-sales-statistics/about-the-dashboard"
LINK = r'href="([^"]*Property-and-Sales-data-download[^"]*\.xlsx[^"]*)"'

if __name__ == "__main__":
    with urllib.request.urlopen(PAGE) as response:
        links = set(re.findall(LINK, response.read().decode()))
    if len(links) != 1:
        raise RuntimeError(f"expected one workbook link on {PAGE}, found {sorted(links)}")
    url = urllib.parse.urljoin(PAGE, links.pop())
    RAW.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(url) as response, open(RAW / "property_sales.xlsx", "wb") as out:
        shutil.copyfileobj(response, out)
    print(f"property_sales.xlsx: {url}")
