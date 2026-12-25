# nz-housing

New Zealand housing research for home buyers, built on public data.

- **Market snapshot** (home page): charts of house prices, median sale price and sales for New Zealand, 66 cities and districts and Auckland's 21 local boards, with a ranking and a map of yearly changes, plus the Official Cash Rate and average home loan rates.
- **Housing news**: releases from the housing ministry, Stats NZ and the Reserve Bank and a property podcast, each summarised by an AI in English and Chinese, plus housing headlines from the media with links.
- **Find a home**: visitors add the homes they are considering, and each gets a score out of 100 for its location, with reasons, on a map. They choose how much crime, past price growth, schools, public transport, parks, stores, medical care and views count. What they enter stays in their browser.
- **Afford and buy**: a calculator for the highest price a visitor's income and deposit support, and for how buying compares with renting over the years. It starts from the chosen area's prices and rents and the latest average loan rate. What visitors enter stays in their browser.
- **Sold prices**: visitors load a CSV file of home sales and see median prices, sales and price ranges by suburb, on a map and over time. The site collects no sales and shows made-up ones until a file is loaded; the file stays in the visitor's browser.
- **Rents**: average weekly rent for new tenancies in the same areas, and rent by number of bedrooms up to September 2024, when the bedroom records stop being reliable.
- **Crime by area**: reported crime across New Zealand's 66 cities and districts, Auckland's 21 local boards and 1,871 small areas.
- **Flood maps**: the flood layers of 11 councils whose licence allows it, with the share of land around homes they cover for each small area, and links to the official maps everywhere else.
- **Building reports**: an AI reads building reports and LIMs, lists what a buyer should notice and points to the original wording. The page shows recorded answers for fictional documents.

The site is in English and Traditional Chinese. The pages remember the city or district a visitor chose. More pages (landslide risk, area pages) will follow.

## How it works

- `public/` is the whole website: plain HTML, CSS and JavaScript with no build step.
- Each language has its own pages (`public/en/`, `public/zh/`). Each page's code, styles and data are shared between languages (`public/market/`, `public/homes/`, `public/buy/`, `public/sales/`, `public/rent/`, `public/crime/`, `public/flood/`), and text built by scripts lives in its `strings.js`. `public/shared/` holds what every page uses.
- `public/homes/score.js` does the scoring without any page code, so the browser and the Worker share it. `public/homes/leaflet/` is an unmodified copy of Leaflet 1.9.4, apart from its source map link.
- `public/buy/calc.js` holds the calculator's formulas. Its `RULES` (tax brackets, ACC levy, debt limit) and the bank test rate in `public/buy/buy.js` need checking every April and when the Reserve Bank or the banks change them.
- `pipeline/` holds the Python scripts that download the raw data and write the JSON files the pages read.
- `worker/` holds the server code: the housing news, and the private area under `/my/`, both described below. No other page runs any.
- Cloudflare Workers serves `public/` as static assets and redeploys on every push to `main` (`wrangler.jsonc`).

## Refresh the data

Needs Python 3.10 or later. Run these from the repository root. The crime download is about 450 MB.

```sh
pip install -r pipeline/requirements.txt

python -m pipeline.market.download
python -m pipeline.market.build

python -m pipeline.rates.build

python -m pipeline.rent.build

python -m pipeline.crime.download
python -m pipeline.crime.extract
python -m pipeline.crime.build

python -m pipeline.flood.download
python -m pipeline.flood.build

python -m pipeline.homes.download
python -m pipeline.homes.build
```

The flood steps take about 10 and 6 minutes, and the build uses files from the crime steps. `pipeline/flood/sources.py` lists the layers and why others were left out. Check a layer's licence before adding it.

The Reserve Bank does not allow automated downloads. Before `pipeline.rates.build`, save its B2 monthly file and B30 file into `data/rbnz/` by hand, and add any later OCR decision to `RECENT_DECISIONS` in that script.

Tenancy Services blocks automated downloads too. Before `pipeline.rent.build`, save its three rental bond files into `data/raw/rent/` by hand as `monthly-by-district.csv`, `quarterly-1993-2019.csv` and `quarterly-from-2020.csv`. `data/rent/sa2-areas.csv` says which district and local board each small area (SA2 2018) belongs to: the one holding most of its meshblocks.

The outlines on the market and rent maps change only when the boundaries do. To redraw them, run `python -m pipeline.crime.download` and then `python -m pipeline.market.shapes`.

Other raw files go to `data/raw/`, which is not committed.

The Ministry of Education's site blocks automated downloads as well. Before `pipeline.homes.build`, save the [school enrolment zones](https://www.educationcounts.govt.nz/data-services/school-enrolment-zones) into `data/raw/homes/` by hand as `Enrolmentschememaster.zip`, and update their date in the notes of both home finder pages.

The home finder's places come from one Overture Maps release, named in `pipeline/homes/download.py`. Its scores also use the market, crime and flood files.

## Run the site locally

```sh
npm install
npx wrangler dev
npm test
```

## The housing news

A scheduled run every five minutes checks the source that is due, each about every six hours (`worker/news.js`). One source a run stays within the free plan's processor time. Everything is kept in one KV entry, which `/news/items.json` serves.

- Official releases and podcast notes go to gpt-oss-120b on Workers AI. A summary is used only if every figure in it is in the original, no forecast figure is presented as fact, and the Chinese has no wording foreign to Taiwan. The model then reads the summary against the text once more. Problems go back to the model for one rewrite, and after two failed runs the page shows the title and link alone.
- The forecast rule exists because the first version turned "lifting its terminal OCR track to 3.5%" into a rise in the rate to 3.5%. In a small trial in December 2026 (3 wrong summaries, 2 right ones) the second reading caught a reversed direction but missed that error and a forecast credited to the wrong bank, so it is a weak check.
- When the free daily AI allowance is used up, a release is listed with its title and link, and its summary follows later.
- Raise `VERSION` in `worker/news.js` to have every summary written again.
- Media headlines are stored unchanged for 14 days, with the outlet's name and a link. Media text is never fetched, and nothing from the media goes to the model.

Neighbourhood posts share the board with the news (`worker/posts.js`). A job on the owner's computer collects them and runs `pipeline/local/send.mjs`, which signs the list and posts it to `/news/posts`; the site holds only the public key (`POSTS_KEY`). Each item has:

- `kind`: `community` for a resident's post, `news` for a media story (headline and link only; stories of one event are grouped).
- `source` (such as Reddit, or the outlet), `city`, `suburb` if the item names one, `published_at` (ISO), `url` and `title`.
- `excerpt`: for a post, its text and a few useful comments without usernames, up to 1,200 characters. It goes to the model and is never published.

The model drops posts that say nothing about living in the area or that are about one person or household, and summarises the rest in both languages: at most 30 a day, so that the free allowance also covers the news. Posts older than 60 days disappear.

The suburb list comes from the home finder's address files: `python -m pipeline.suburbs`.

Terms, checked in December 2026. Check them again before adding a source:

| Source | Use here | Why |
| --- | --- | --- |
| Ministry for Cities, Environment, Regions and Transport (hud.govt.nz) | Summary | CC BY 4.0. It has no feed, so its site map says what is new |
| Stats NZ | Summary | CC BY 4.0 |
| Reserve Bank | Summary | Reuse with acknowledgement; automated access allowed with its User-Agent format |
| The NZ Property Market Podcast | Summary of its published notes | Public podcast feed; own words, with a link |
| BNZ Property Pulse | Short summary in our own words, updated by hand in both `news/index.html` files | Copyright BNZ. Its site refuses programs (403), so nothing collects it automatically |
| NZ Herald | Headline and link | Its RSS licence allows unchanged headlines with links; no AI use |
| RNZ | Not collected | Its feeds are for personal use and may not be used on other sites |
| beehive.govt.nz | Not collected | Free to reuse, but its bot check refuses the Worker, and nothing tries to get around that |
| GDELT news index | Not collected | Free to reuse, but it refused nearly every request |
| interest.co.nz, OneRoof, The Spinoff | Not collected | Their terms forbid it |
| Facebook, Reddit, Neighbourly, X | Links by suburb (`public/news/locals.js`); posts arrive only through the owner's own collection | Facebook has no API for groups, Reddit is closing its public API (no new requests since 31 October 2026), and X charges for each post read |

## The private area

`/my/en/` and `/my/zh/` are the home finder for the site's owner. New listings arrive by themselves from alert emails, already on the map with a score.

1. The owner forwards listing alerts from their mailbox to an address of this site. The site never sees the rest of the mailbox.
2. Cloudflare Email Routing hands each email to `worker/index.js`. `worker/alerts.js` reads the addresses, prices, bedrooms and links by rule. It knows no site's layout, and it never opens a listing.
3. The Worker finds each address in the site's own files, merges the same home from several senders, and saves it in a D1 database. Only the address, price, bedrooms and link are kept. The text of an email that could not be read is kept for 14 days, so that the rules can be fixed.
4. The page scores the homes, marks new ones and price changes, and lists those without a full address for the owner to complete.

Cloudflare Access guards `/my`, and the Worker checks its token on every request. Until `ACCESS_ISSUER`, `ACCESS_AUD` and the `DB` binding are set in `wrangler.jsonc`, the area stays closed.

To read another sender's alerts, check that its terms allow it, then add a line to `SENDERS` in `worker/alerts.js`.

## Method and limits

Market snapshot:

- Price changes use the three-month rolling house price index. Median prices and sales cover 12 months.
- Areas with fewer than 300 sales a year are marked, because their yearly price change often moves two or three points in a month. The Chatham Islands are left out.
- Data lags by about three months, and recent sales counts are revised up as councils report late sales.

Rents:

- Figures are geometric mean rents on bonds lodged for new tenancies, averaged over four quarters and weighted by bonds. They are not adjusted for the mix of homes. Areas with fewer than 100 bonds in the period get no figure, and those under 300 are marked.
- Bedroom rents stop at the September 2024 quarter. After it, bonds with no bedroom count rise from about 7% to 27%; from late 2025 they nearly vanish while one-bedroom houses jump. Tenancy Services warns about wrong one-bedroom counts.
- Bedroom and local board figures add up small areas, and the source withholds selections with fewer than five bonds. One-bedroom figures leave out rooms and boarding houses.
- The housing ministry says these bond outputs are being rebuilt and that it does not yet have full confidence in them.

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

Find a home:

- The score covers location only, not the house, its title or its price. Factors without data are left out of the average and shown as missing.
- Crime is the average rank of four reported crime rates among small areas. Price growth is the rank of the past ten years' index change, which is not a forecast.
- Clinics are picked by name from Overture's places, which miss some practices. Whether a practice takes new patients is not known. Emergency departments are a hand-checked list in `pipeline/homes/build.py`.
- Schools, transport, parks, stores and medical care use straight-line distance. How often buses and trains run is not included.
- Schools count only if the home is in their zone or they have none. Zone outlines are approximate, and the school's written description decides; homes within 50 m of an edge are told so. The list does not tell private, religious or single-sex schools apart, and eight schools with a zone are too new for it, so they are named without a distance.
- Mapped flooding within 30 m is a warning, not part of the score, and exists for 11 councils only.
- The site never reads listing sites. It only links to their searches.

Sold prices:

- The file needs `address`, `sale_date` and `price`; the page lists the other columns, and `public/sales/template.csv` is an example. Never commit real sales files; `private/` is ignored by git.
- Positions, and a missing suburb or city, come from the home finder's address files, looked up in the browser.
- Suburbs with fewer than 10 sales are marked and come last when sorting by price. Quarters with fewer than 5 have no median. Medians are not adjusted for the mix of homes.

Afford and buy:

- The highest price is the lowest of three limits: the deposit, the payments that fit at the banks' test rate (about 7.1% in December 2026), and total debt of six times income before tax. Banks add checks of their own.
- Buying and renting are compared at equal monthly spending: whoever pays less saves the difference. The loan rate stays the same for the whole term.
- Price and rent growth start at 2% a year, an assumption that visitors can change, not a forecast.
- Low-deposit fees, break fees, body corporate fees and tax on gains are left out.
- General information, not financial advice.

Building reports:

- `public/report/read.js` holds the instructions for the model and the checks on its answer: a finding stays only if its quote is in the document word for word. `public/report/known.js` adds building types with a known history of problems, which models pass over when a report only describes them.
- `evals/report/` measures it on 11 fictional documents with labelled problems: `tune/` was used while writing the instructions, `test/` for a first measurement that led to `known.js` and to reading damaged answers, and `final/` once, after everything was fixed. An AI assistant wrote the documents and labels; no building inspector has checked them.
- `node evals/report/report.js final --detail` scores the saved answers and lists every miss and false alarm. `node evals/report/run.js final gpt-oss-120b-low` asks a model again (needs a Cloudflare Workers AI token), and `node evals/report/build.js` rebuilds the page's data.
- On `final/`, gpt-oss-120b with the list found 13 of 13 serious problems and 26 of 28 serious or medium ones, with 2 false alarms in 30 findings. A word search found 4 and 7, with 13 false alarms in 21. Without the list the model found 24 of the 28. Real reports are longer and messier, and have not been tested.
- Never add a real report to this repository.

## Data sources

- [Property and sales statistics](https://www.hud.govt.nz/stats-and-insights/property-and-sales-statistics), Ministry for Cities, Environment, Regions and Transport, CC BY 4.0. Percentage changes are our own calculation.
- [Reserve Bank of New Zealand](https://www.rbnz.govt.nz/statistics/series/data-file-index-page), source and copyright owner of tables B2 and B30.
- [Rental bond data](https://www.tenancy.govt.nz/about-tenancy-services/data-and-statistics/rental-bond-data/), The Ministry of Business, Innovation and Employment, CC BY 3.0 NZ. Twelve-month averages, area totals and changes are our own calculation.
- [New Zealand Police, policedata.nz](https://www.police.govt.nz/about-us/publications-and-statistics/data-and-statistics/policedatanz), Victimisations Time and Place, CC BY 4.0. Rates are our own calculation.
- Flood layers, CC BY 4.0, simplified by us: Auckland Council, the Christchurch, Tauranga, Palmerston North and Nelson city councils, and the Queenstown Lakes, New Plymouth, Gisborne, Marlborough, Taupō and Waipā district councils.
- [Stats NZ](https://www.stats.govt.nz): Area Unit 2017, Local Board 2026 and clipped Territorial Authority 2023 boundaries, 250 m population grid, employee counts 2025.
- [LINZ](https://www.linz.govt.nz): NZ Facilities (schools and hospitals) and, through [Overture Maps](https://docs.overturemaps.org/attribution/) and OpenAddresses, NZ Addresses, CC BY 4.0.
- [School enrolment zones](https://www.educationcounts.govt.nz/data-services/school-enrolment-zones), Ministry of Education, Education Counts, CC BY 4.0, version of 26 November 2026, simplified by us.
- Parks, bus stops and stations: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, Overture Maps Foundation, ODbL. The files in `public/homes/data/near/` and the stations in `places.json` are under the same licence.
- Stores and clinics: Overture Maps Foundation places, CDLA Permissive 2.0, CC0 and Apache 2.0.
- Housing news: see the table under "The housing news".

No private house records are kept in this repository.
