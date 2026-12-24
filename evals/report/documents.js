/** The labelled documents. Labels are written into the text as [[category:severity|the passage]]. */
import { readdirSync, readFileSync } from 'node:fs';

const folder = new URL('./', import.meta.url);

export function parseDocument(text) {
  const [title, ...rest] = text.split(/^=== \d+\n/m);
  const labels = [];
  const pages = rest.map((source, i) => {
    let page = '', from = 0;
    for (const match of source.trimEnd().matchAll(/\[\[(\w+):(\w+)\|(.*?)\]\]/gs)) {
      page += source.slice(from, match.index);
      labels.push({ page: i + 1, start: page.length, end: page.length + match[3].length, category: match[1], severity: match[2] });
      page += match[3];
      from = match.index + match[0].length;
    }
    return page + source.trimEnd().slice(from);
  });
  return { title: title.trim(), pages, labels };
}

/**
 * `set` is "tune" (used while writing the instructions), "test" (the first measurement, which led to known.js and to
 * reading broken answers) or "final" (written after the first measurement and used only once everything was fixed).
 */
export const documents = set => readdirSync(new URL(`${set}/`, folder)).filter(name => name.endsWith('.txt')).sort()
  .map(name => ({ name: name.replace('.txt', ''), set, ...parseDocument(readFileSync(new URL(`${set}/${name}`, folder), 'utf8')) }));
