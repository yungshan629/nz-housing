/**
 * Scores a list of homes and prints them best first, as JSON.
 *
 *   node tools/score-homes.mjs homes.json [--lang zh]
 *
 * homes.json: { "limits": { "maxPrice", "minBedrooms" }, "weights": { "crime": 5, ... },
 *               "homes": [{ "address", "price", "bedrooms", "link", "view" }] }
 * Everything except the addresses is optional. Keep real homes in private/ or outside
 * this repository: it is public.
 */
import { readArguments, readJson, score, scorer } from './scoring.mjs';

const { language, names: [file] } = readArguments();
if (!file) {
  console.error('Usage: node tools/score-homes.mjs homes.json [--lang zh]');
  process.exit(1);
}

const { homes, ...settings } = await readJson(file);
const scored = [], unplaced = [];
for (const home of homes) {
  const { matches, sure } = await scorer.findAddress(home.address);
  const result = sure ? await score({ ...home, ...matches[0] }, settings, language) : null;
  if (result) scored.push({ ...home, address: matches[0].address, ...result });
  else unplaced.push({ ...home, matches: matches.map(match => match.address) });
}
scored.sort((a, b) => a.misses.length - b.misses.length || b.score - a.score);
console.log(JSON.stringify({ homes: scored, unplaced }, null, 2));
