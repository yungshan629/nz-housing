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
import { readFile } from 'node:fs/promises';
import { DEFAULT_WEIGHTS, FACTORS, createScorer, misses, total } from '../public/homes/score.js';
import { REASONS } from '../public/homes/reasons.js';

const [file, ...options] = process.argv.slice(2);
if (!file) {
  console.error('Usage: node tools/score-homes.mjs homes.json [--lang zh]');
  process.exit(1);
}
const text = REASONS[options[options.indexOf('--lang') + 1]] ?? REASONS.en;

const scorer = createScorer(async path => {
  try {
    return JSON.parse(await readFile(new URL(`../public/${path}`, import.meta.url), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
});

const { homes, limits = {}, weights: chosen = {} } = JSON.parse(await readFile(file, 'utf8'));
const weights = { ...DEFAULT_WEIGHTS, ...chosen };
const scored = [], unplaced = [];
for (const home of homes) {
  const { matches, sure } = await scorer.findAddress(home.address);
  const facts = sure ? await scorer.assess({ ...home, ...matches[0] }) : null;
  if (!facts) {
    unplaced.push({ ...home, matches: matches.map(match => match.address) });
    continue;
  }
  const { factors } = facts;
  scored.push({
    ...home, address: matches[0].address, score: Math.round(total(factors, weights)), misses: misses(home, limits),
    area: [facts.area, facts.board, facts.district].filter(Boolean).join(', '),
    flood: text.flood[facts.flood ?? 'none'],
    reasons: Object.fromEntries(FACTORS.map(name => [text.names[name], factors[name]
      ? { score: Math.round(factors[name].score), why: text[name](factors[name]) } : { score: null, why: text.missing[name] }])),
  });
}
scored.sort((a, b) => a.misses.length - b.misses.length || b.score - a.score);
console.log(JSON.stringify({ homes: scored, unplaced }, null, 2));
