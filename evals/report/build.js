/** Writes the demo page's data from the saved runs: node evals/report/build.js */
import { readFileSync, writeFileSync } from 'node:fs';
import { matches } from './score.js';
import { readings, results } from './report.js';

const CHOSEN = 'gpt-oss-120b-low';
const SAMPLES = [['test', 'plaster-1995'], ['final', 'split-level-1983'], ['final', 'lim-coastal']];

const read = set => readings(set, JSON.parse(readFileSync(new URL(`./runs/${set}-${CHOSEN}.json`, import.meta.url), 'utf8')).answers);
const samples = SAMPLES.map(([set, name]) => {
  const { pages, kept, labels } = read(set).find(document => document.name === name);
  return {
    name, pages, findings: kept.map(({ quote, ...finding }) => finding),
    missed: labels.filter(label => !kept.some(finding => matches(finding, label))),
  };
});
const accuracy = results('final').map(({ model, high, highFound, important, importantFound, findings, alarms, neurons }) =>
  ({ model, high, highFound, important, importantFound, findings, alarms, neurons: neurons ?? 0 }));
writeFileSync(new URL('../../public/report/data.json', import.meta.url), `${JSON.stringify({ chosen: CHOSEN, documents: 3, accuracy, samples })}\n`);
