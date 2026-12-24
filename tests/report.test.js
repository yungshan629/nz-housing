import assert from 'node:assert/strict';
import { test } from 'node:test';
import { knownRisks } from '../public/report/known.js';
import { CATEGORIES, SEVERITIES, locate, parse, parts, readReport, verify } from '../public/report/read.js';
import { documents, parseDocument } from '../evals/report/documents.js';
import { score } from '../evals/report/score.js';

const finding = changes => ({ page: 1, quote: 'the lining is soft near the tap', category: 'moisture', severity: 'medium', en: 'Wet wall.', zh: '牆是濕的。', ...changes });
const pages = ['The kitchen is tidy.', 'Laundry: the lining is\nsoft near the tap. The floor is dry.'];

test('a quote is found despite line breaks, case and punctuation, and returns the document’s own words', () => {
  const { start, end } = locate('“The lining is soft, near the tap”', pages[1]);
  assert.equal(pages[1].slice(start, end), 'the lining is\nsoft near the tap');
  assert.equal(locate('the lining is wet near the tap', pages[1]), null);
  assert.equal(locate('floor is', pages[1]), null, 'too short to prove anything');
  assert.equal(locate('ining is soft near', pages[1]), null, 'whole words only');
});

test('invented quotes and unknown categories are dropped, and a wrong page is corrected', () => {
  const { kept, dropped } = verify([finding(), finding({ quote: 'the roof will fall down soon' }), finding({ category: 'ghosts' }), finding({ category: 'constructor' }), null], pages);
  assert.deepEqual(kept.map(({ page, category }) => [page, category]), [[2, 'moisture']]);
  assert.equal(dropped.length, 4);
});

test('one broken entry does not lose the others', () => {
  const good = JSON.stringify(finding());
  assert.deepEqual(parse(`\`\`\`json\n{"findings":[${good}]}\n\`\`\``), { findings: [finding()], broken: false });
  assert.deepEqual(parse(`{"findings":[${good}, {"page":1," "quote":"x"}, ${good}]}`), { findings: [finding(), finding()], broken: true });
  assert.equal(parse('Sorry, I cannot help.'), null);
});

test('long documents are split between pages and keep their page numbers', () => {
  const long = 'word '.repeat(1_000);
  assert.deepEqual(parts([long, '', long, 'end']).map(part => part.map(({ page }) => page)), [[1], [3, 4]]);
});

test('a bad answer is asked for once more, and pages that stay unread are named', async () => {
  let asked = 0;
  const second = await readReport(pages, async () => (++asked === 1 ? 'no' : JSON.stringify({ findings: [finding()] })));
  assert.equal(second.kept.length, 1);
  assert.deepEqual(second.unread, []);
  assert.deepEqual((await readReport(pages, async () => 'no')).unread, [1, 2]);
});

test('known building types are added once, and not when the report says they are absent', () => {
  const plaster = 'Built in 1995. Walls are a solid plaster finish over polystyrene. Linings are plasterboard.';
  const [risk] = knownRisks([plaster]);
  assert.equal(risk.quote, 'Walls are a solid plaster finish over polystyrene.');
  assert.deepEqual(knownRisks([plaster], [{ category: 'weathertight', quote: risk.quote }]), []);
  assert.deepEqual(knownRisks(['There is no black plastic pipe in the house. The Dux Quest pipes were replaced in 2010 with copper.', 'Plaster repairs to the hall ceiling.']), []);
  assert.equal(knownRisks(['The Dux Quest pipes have not been replaced.']).length, 1);
});

test('labels are read out of the text, and scoring counts finds, misses and false alarms', () => {
  const { pages: [text], labels } = parseDocument('Title\n=== 1\nFine. [[roof:high|The roof leaks badly.]] [[timber:low|Some old borer holes.]] The path is flat.');
  assert.equal(text, 'Fine. The roof leaks badly. Some old borer holes. The path is flat.');
  const at = quote => ({ page: 1, start: text.indexOf(quote), end: text.indexOf(quote) + quote.length });
  const { rates, alarms } = score([{ labels, kept: [{ ...at('roof leaks badly'), category: 'roof', severity: 'high' }, { ...at('The path is flat.'), category: 'safety', severity: 'low' }] }]);
  assert.deepEqual([rates.high, rates.all, rates.correct, alarms], [100, 50, 50, 1]);
});

test('every test document has labels in known categories and says that it is fictional', () => {
  for (const { name, pages: [first], labels } of ['tune', 'test', 'final'].flatMap(documents)) {
    assert.match(first, /^FICTIONAL/, name);
    assert.ok(labels.length, name);
    for (const { category, severity, start, end } of labels) assert.ok(category in CATEGORIES && severity in SEVERITIES && end > start, name);
  }
});
