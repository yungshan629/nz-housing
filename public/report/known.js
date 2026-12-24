/**
 * Building types with a known history of expensive problems in New Zealand. Reports often name them as a plain
 * description, without calling them a problem, and models then pass over them. The list and its dates follow
 * Consumer Protection's page on red flags in building reports.
 */
export const SOURCE = 'https://www.consumerprotection.govt.nz/help-product-service/buying-or-renting-a-house/building-reports-red-flags';

export const KNOWN = [
  {
    name: 'plaster', category: 'weathertight', severity: 'high',
    words: /\b(?:stucco|monolithic|EIFS)\b|\bplaster\b[^.]*\b(?:cladding|exterior|polystyrene|fibre.cement)|\b(?:cladding|exterior)\b[^.]*\bplaster\b/i,
    en: 'Plaster-style walls without joints were common from the 1980s to the mid-2000s, and many of these homes leak. Have a weathertightness specialist check it before you commit.',
    zh: '沒有接縫的灰泥外牆在 1980 年代到 2000 年代中期很常見，其中不少是漏水屋。決定買之前，先請防水專家檢查。',
  },
  {
    name: 'weatherside', category: 'weathertight', severity: 'high', words: /\bweatherside\b/i,
    en: 'Weatherside is a board from the early 1980s that is known to leak. Ask what replacing it would cost.',
    zh: 'Weatherside 是 1980 年代初的外牆板，已知容易漏水。請詢問更換的費用。',
  },
  {
    name: 'pipes', category: 'plumbing', severity: 'high', words: /\b(?:dux ?quest|polybutylene)\b|\bblack plastic (?:water )?pip(?:es?|ing)\b/i,
    en: 'Black plastic water pipes from the late 1970s and early 1980s are known to leak, and insurers may not cover the damage.',
    zh: '1970 年代末到 1980 年代初的黑色塑膠水管已知容易漏水，保險可能不賠。',
  },
];

const sentences = text => text.matchAll(/[^.\n]+(?:\.(?=\d)[^.\n]*)*\.?/g);
const DENIED = /\b(?:no|not|without|none|replaced)\b[^.]{0,40}$/i;
const GONE = /^[^.]{0,40}\b(?:was|were|(?<!not )been) (?:all )?(?:replaced|removed)\b/i;

/** The first mention of each known type, unless a finding already covers it. */
export function knownRisks(pages, findings = []) {
  return KNOWN.flatMap(({ name, words, category, severity, en, zh }) => {
    if (findings.some(finding => finding.category === category && words.test(finding.quote))) return [];
    for (const [i, text] of pages.entries()) {
      for (const { 0: sentence, index } of sentences(text)) {
        const mention = sentence.match(words);
        if (!mention || DENIED.test(sentence.slice(0, mention.index)) || GONE.test(sentence.slice(mention.index))) continue;
        const start = index + sentence.length - sentence.trimStart().length, end = index + sentence.trimEnd().length;
        return [{ page: i + 1, start, end, quote: text.slice(start, end), category, severity, en, zh, known: name }];
      }
    }
    return [];
  });
}
