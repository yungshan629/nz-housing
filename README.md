# nz-housing

Auckland housing research for home buyers, built on public data.

The first page compares reported crime across Auckland's 21 local boards and 407 small areas. The site is in English and Traditional Chinese. More pages (market snapshot, flood and landslide risk, area pages) will follow.

## How it works

- `public/` is the whole website: plain HTML, CSS and JavaScript with no build step.
- Each language has its own pages (`public/en/`, `public/zh/`). Code, styles and data are shared (`public/crime/`), and text built by scripts lives in `strings.js`.
- `pipeline/` holds the Python scripts that download the raw data and write the JSON files the pages read.
- Cloudflare Workers serves `public/` as static assets and redeploys on every push to `main` (`wrangler.jsonc`).

## Refresh the crime data

Needs Python 3.10 or later. The download is about 350 MB.

```sh
pip install -r pipeline/requirements.txt
python pipeline/crime/download.py
python pipeline/crime/extract.py
python pipeline/crime/build.py
```

Raw files go to `data/raw/`, which is not committed.

## Run the site locally

```sh
npx wrangler dev
```

## Method and limits

- Rates are victimisations per 1,000 residents per year: the latest 12 months for local boards, the latest 24 for small areas. Areas with fewer than 1,000 residents get no rate.
- Resident counts come from the Stats NZ 250 m population grid, shared out to police areas by overlap.
- Only reported crime is counted. Police remove assaults in dwellings from this dataset, so most assaults are missing.
- Police advise against using this dataset for long-term trends.
- Figures compare areas. They do not measure the risk of a particular house.

## Data sources

- [New Zealand Police, policedata.nz](https://www.police.govt.nz/about-us/publications-and-statistics/data-and-statistics/policedatanz), Victimisations Time and Place, CC BY 4.0. Rates are our own calculation.
- [Stats NZ](https://www.stats.govt.nz): Area Unit 2017 and Local Board 2026 boundaries, 250 m population grid, employee counts 2025.

No private house records are kept in this repository.
