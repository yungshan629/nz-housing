/**
 * Merges listings found in alert emails into a record, and prints what the buyer has not been told yet.
 *
 *   node tools/new-listings.mjs <folder> [--lang zh]    merge found.json and print the report, as JSON
 *   node tools/new-listings.mjs <folder> --told         mark that report as passed on to the buyer
 *
 * The folder holds:
 *   settings.json  see tools/example/settings.json
 *   found.json     [{ "source", "address", "price", "bedrooms", "link" }], as read from the emails.
 *                  `price` is the wording in the email, such as "Enquiries over $850,000".
 *   homes.json     the record, written here. The site's home finder can load it.
 *
 * Running it again with the same listings changes nothing. Keep the folder outside this public repository.
 */
import { rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readArguments, readJson, score, scorer } from './scoring.mjs';

const { language, names: [folder], flags } = readArguments();
if (!folder) {
  console.error('Usage: node tools/new-listings.mjs <folder> [--lang zh] [--told]');
  process.exit(1);
}
const recordFile = join(folder, 'homes.json');
const settings = await readJson(join(folder, 'settings.json'));
const { limits, weights } = settings;
const record = await readJson(recordFile, { homes: [], unplaced: [] });

async function save() {
  // Written beside the record first, so that a crash cannot leave half a file.
  await writeFile(`${recordFile}.new`, `${JSON.stringify({ ...record, limits, weights }, null, 2)}\n`);
  await rename(`${recordFile}.new`, recordFile);
}

/** The first amount in a price: "Offers over $1.2M" is 1200000, "Auction" is null. */
function amount(price) {
  if (typeof price === 'number') return price;
  const found = /\$\s*([\d,]+(?:\.\d+)?)\s*(m(?:il(?:lion)?)?\b|k\b)?/i.exec(price ?? '');
  if (!found) return null;
  const unit = { m: 1e6, k: 1e3 }[found[2]?.[0].toLowerCase()] ?? 1;
  return Math.round(Number(found[1].replaceAll(',', '')) * unit);
}

const page = link => (/^https?:\/\//.test(link ?? '') ? link : '');
const same = text => (text ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Adds what a listing says to the entry it belongs to. Sites can ask different prices for one home: the lowest counts. */
function merge(entry, { source, price, bedrooms, link }) {
  if (price != null) entry.prices[source] = { amount: amount(price), text: String(price) };
  const prices = Object.values(entry.prices);
  const lowest = prices.filter(p => p.amount != null).sort((a, b) => a.amount - b.amount)[0];
  entry.price = lowest?.amount ?? null;
  entry.priceText = (lowest ?? prices[0])?.text ?? null;
  entry.bedrooms ??= bedrooms ?? null;
  if (!entry.sources.includes(source)) entry.sources.push(source);
  entry.link ||= page(link);
}

/** Whether the buyer has yet to hear of an entry, or of its price now. */
const isNews = entry => !entry.told || entry.told.price !== entry.price;

async function add(listing) {
  const { matches, sure } = await scorer.findAddress(listing.address ?? '');
  const blank = { bedrooms: null, link: '', sources: [], prices: {}, told: null, found: new Date().toISOString().slice(0, 10) };
  let entry;
  if (sure) {
    entry = record.homes.find(home => home.address === matches[0].address);
    if (!entry) record.homes.push(entry = { id: matches[0].address, ...matches[0], view: null, ...blank });
  } else {
    // Without a full address, only the same wording or the same link shows that it is the same home.
    const link = page(listing.link).split(/[?#]/)[0];
    entry = record.unplaced.find(other => (link && other.link.split(/[?#]/)[0] === link)
      || ((!link || matches.length) && same(other.address) === same(listing.address)));
    if (!entry) record.unplaced.push(entry = { address: listing.address ?? '', matches: matches.slice(0, 5).map(m => m.address), ...blank });
  }
  merge(entry, listing);
}

if (flags.includes('--told')) {
  for (const entry of [...record.homes, ...record.unplaced]) entry.told = { price: entry.price };
  record.checked = new Date().toISOString();
  await save();
} else {
  for (const listing of await readJson(join(folder, 'found.json'))) await add(listing);
  await save();

  const worthViewing = [], passedOver = [];
  for (const { id, lon, lat, told, prices, ...home } of record.homes.filter(isNews)) {
    const result = await score({ ...home, lon, lat }, settings, language);
    const why = !result ? ['outside the area covered'] : [
      ...result.misses,
      ...(limits.areas?.length && !limits.areas.some(area => same(`${home.address}, ${result.area}`).includes(same(area))) ? ['area'] : []),
      ...(result.score < (limits.minScore ?? 0) ? ['score'] : []),
    ];
    if (why.length) passedOver.push({ address: home.address, price: home.priceText, score: result?.score, why });
    else worthViewing.push({ ...home, ...(told?.price && { priceBefore: told.price }), ...result, unknown: ['price', 'bedrooms'].filter(fact => home[fact] == null) });
  }
  worthViewing.sort((a, b) => b.score - a.score);
  const needsAddress = record.unplaced.filter(isNews).map(({ told, prices, ...entry }) => entry);
  console.log(JSON.stringify({ worthViewing, needsAddress, passedOver }, null, 2));
}
