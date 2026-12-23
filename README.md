# nz-housing

New Zealand housing research for home buyers, built on public data.

- **Market snapshot** (home page): charts of house prices, median sale price and sales for New Zealand, 66 cities and districts and Auckland's 21 local boards, with a ranking and a map of yearly changes, plus the Official Cash Rate and average home loan rates.
- **Crime by area**: reported crime across New Zealand's 66 cities and districts, Auckland's 21 local boards and 1,871 small areas.
- **Flood maps**: the flood layers of 11 councils whose licence allows it, with the share of land around homes they cover for each small area, and links to the official maps everywhere else.

The site is in English and Traditional Chinese. The pages remember the city or district a visitor chose. More pages (landslide risk, area pages) will follow.

## How it works

- `public/` is the whole website: plain HTML, CSS and JavaScript with no build step.
- Each language has its own pages (`public/en/`, `public/zh/`). Each page's code, styles and data are shared between languages (`public/market/`, `public/crime/`, `public/flood/`), and text built by scripts lives in its `strings.js`. `public/shared/` holds what every page uses.
- `pipeline/` holds the Python scripts that download the raw data and write the JSON files the pages read.
- Cloudflare Workers serves `public/` as static assets and redeploys on every push to `main` (`wrangler.jsonc`).

## Refresh the data

Needs Python 3.10 or later. Run these from the repository root. The crime download is about 450 MB.

```sh
pip install -r pipeline/requirements.txt

python -m pipeline.market.download
python -m pipeline.market.build

python -m pipeline.rates.build

python -m pipeline.crime.download
python -m pipeline.crime.extract
python -m pipeline.crime.build

python -m pipeline.flood.download
python -m pipeline.flood.build
```

The flood steps take about 10 and 6 minutes, and the build uses files from the crime steps. `pipeline/flood/sources.py` lists the layers and why others were left out. Check a layer's licence before adding it.

The Reserve Bank does not allow automated downloads. Before `pipeline.rates.build`, save its B2 monthly file and B30 file into `data/rbnz/` by hand, and add any later OCR decision to `RECENT_DECISIONS` in that script.

The outlines on the market map change only when the boundaries do. To redraw them, run `python -m pipeline.crime.download` and then `python -m pipeline.market.shapes`.

Other raw files go to `data/raw/`, which is not committed.

## Run the site locally

```sh
npx wrangler dev
```

## Method and limits

Market snapshot:

- Price changes use the three-month rolling house price index. Median prices and sales cover 12 months.
- Areas with fewer than 300 sales a year are marked, because their yearly price change often moves two or three points in a month. The Chatham Islands are left out.
- Data lags by about three months, and recent sales counts are revised up as councils report late sales.

Crime by area:

- Rates are victimisations per 1,000 residents per year: the latest 12 months for districts and local boards, the latest 24 for small areas. Areas with fewer than 1,000 residents get no rate.
- Resident counts come from the Stats NZ 250 m population grid, shared out to police areas by overlap.
- Only reported crime is counted. Police remove assaults in dwellings from this dataset, so most assaults are missing.
- Police advise against using this dataset for long-term trends. Checked against their station report in December 2026, three-year changes agreed to within 1 percentage point in the seven largest cities (3 points for vehicle theft in Dunedin), with bigger gaps in small districts.
- Figures compare areas. They do not measure the risk of a particular house.

Flood maps:

- Each council maps a different kind of flood, so shares cannot be compared between councils. `public/flood/strings.js` says what each layer means.
- The share is the part of each 250 m population block that the council maps as flooding, averaged over residents. It describes land, not houses.
- Outlines are simplified. Blank land may not have been modelled. The maps say nothing about a particular house.

## Data sources

- [Property and sales statistics](https://www.hud.govt.nz/stats-and-insights/property-and-sales-statistics), Ministry for Cities, Environment, Regions and Transport, CC BY 4.0. Percentage changes are our own calculation.
- [Reserve Bank of New Zealand](https://www.rbnz.govt.nz/statistics/series/data-file-index-page), source and copyright owner of tables B2 and B30.
- [New Zealand Police, policedata.nz](https://www.police.govt.nz/about-us/publications-and-statistics/data-and-statistics/policedatanz), Victimisations Time and Place, CC BY 4.0. Rates are our own calculation.
- Flood layers, CC BY 4.0, simplified by us: Auckland Council, the Christchurch, Tauranga, Palmerston North and Nelson city councils, and the Queenstown Lakes, New Plymouth, Gisborne, Marlborough, Taupō and Waipā district councils.
- [Stats NZ](https://www.stats.govt.nz): Area Unit 2017, Local Board 2026 and clipped Territorial Authority 2023 boundaries, 250 m population grid, employee counts 2025.

No private house records are kept in this repository.
