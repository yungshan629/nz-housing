/** The baseline a model has to beat: every sentence with a warning word, unless it also has a word such as "no". */
const WORDS = {
  weathertight: /cladding|plaster|flashing|parapet|sealant|leaking/i,
  moisture: /moisture|damp|mould|musty|stain/i,
  roof: /\broof|ridge|gutter/i,
  timber: /\brot|decay|borer/i,
  structure: /foundation|\bpiles?\b|retaining|crack|chimney|slop/i,
  asbestos: /asbestos|\blead\b/i,
  plumbing: /pipe|drain|stormwater|wastewater|hot water|leak/i,
  electrical: /wiring|electric|switchboard|power/i,
  consent: /consent|certificate|notice|body corporate/i,
  hazard: /flood|landslide|slip\b|liquefaction|contamina|overland/i,
  insulation: /insulation/i,
  safety: /balustrade|barrier|smoke alarm|gas\b|glass/i,
  not_checked: /not inspected|not entered|not opened|could not be|not checked/i,
};
const FINE = /\b(no|not|without|normal|good|sound|satisfactory|clear|intact|working|worked|issued)\b/i;
const BAD = /\b(high|urgent|unsafe|dangerous|replac\w*|rust\w*|active|loose|crack\w*|fail\w*)\b/i;

export function readByRules(pages) {
  return pages.flatMap((text, i) => [...text.matchAll(/[^.\n]+(?:\.\d[^.\n]*)*\.?/g)].flatMap(({ 0: sentence, index }) => {
    const [category] = Object.entries(WORDS).find(([, words]) => words.test(sentence)) ?? [];
    if (!category || (category !== 'not_checked' && FINE.test(sentence))) return [];
    return { page: i + 1, start: index, end: index + sentence.length, category, severity: BAD.test(sentence) ? 'high' : 'medium' };
  }));
}
