/** The site's scorer with files read from disk, and its results in words. */
import { readFile } from 'node:fs/promises';
import { DEFAULT_WEIGHTS, FACTORS, createScorer, misses, total } from '../public/homes/score.js';
import { REASONS } from '../public/homes/reasons.js';

/** The JSON in a file, or `missing` if there is no such file. */
export async function readJson(path, missing) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' && missing !== undefined) return missing;
    throw error;
  }
}

/** The arguments after the script's name: `--lang zh`, then names and flags such as `--told`. */
export function readArguments() {
  const words = process.argv.slice(2), at = words.indexOf('--lang');
  const [, language = 'en'] = at < 0 ? [] : words.splice(at, 2);
  if (!REASONS[language]) throw new Error(`--lang must be one of: ${Object.keys(REASONS).join(', ')}`);
  return { language, names: words.filter(w => !w.startsWith('--')), flags: words.filter(w => w.startsWith('--')) };
}

export const scorer = createScorer(path => readJson(new URL(`../public/${path}`, import.meta.url), null));

/** The score of a home with a position, with reasons, or null outside the area the site covers. */
export async function score(home, { limits = {}, weights = {} }, language) {
  const facts = await scorer.assess(home);
  if (!facts) return null;
  const text = REASONS[language], { factors, flood } = facts;
  return {
    score: Math.round(total(factors, { ...DEFAULT_WEIGHTS, ...weights }) ?? 0), misses: misses(home, limits),
    area: [facts.area, facts.board, facts.district].filter(Boolean).join(', '),
    flood: text.flood[flood ?? 'none'], floodMapped: flood === 'mapped',
    reasons: Object.fromEntries(FACTORS.map(name => [text.names[name], factors[name]
      ? { score: Math.round(factors[name].score), why: text[name](factors[name]) } : { score: null, why: text.missing[name] }])),
  };
}
