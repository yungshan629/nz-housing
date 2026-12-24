/** Scores every saved run and the word-rule baseline: node evals/report/report.js [tune|test|final] [--detail] */
import { readdirSync, readFileSync } from 'node:fs';
import { assemble, parse, verify } from '../../public/report/read.js';
import { documents } from './documents.js';
import { readByRules } from './rules.js';
import { score } from './score.js';

const runs = new URL('./runs/', import.meta.url);

/** `known: false` leaves out the list of known building types, to show what the model finds alone. */
export function readings(set, answers, { known = true } = {}) {
  return documents(set).map(document => {
    const mine = answers.filter(({ name }) => name === document.name).map(({ answer }) => parse(answer));
    const read = known ? assemble(mine, document.pages) : verify(mine.flatMap(part => part?.findings ?? []), document.pages);
    return { ...document, ...read, unread: mine.filter(part => !part || part.broken).length };
  });
}

export function results(set) {
  const rules = { model: 'rules', ...score(documents(set).map(document => ({ ...document, kept: readByRules(document.pages) }))) };
  return [rules, ...readdirSync(runs).filter(name => name.startsWith(`${set}-`)).sort().map(file => {
    const { model, answers } = JSON.parse(readFileSync(new URL(file, runs), 'utf8'));
    const read = readings(set, answers), alone = score(readings(set, answers, { known: false })).rates.important, sum = key => answers.reduce((total, answer) => total + (answer[key] ?? 0), 0);
    return { model, alone, unread: read.reduce((n, { unread }) => n + unread, 0), neurons: Math.round(sum('neurons')), seconds: Math.round(sum('ms') / answers.length / 1000), ...score(read) };
  })];
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const set = ['test', 'final'].includes(process.argv[2]) ? process.argv[2] : 'tune';
  const all = results(set);
  console.table(Object.fromEntries(all.map(({ model, labels, findings, dropped, unread, neurons, seconds, alone, rates }) =>
    [model.split('/').at(-1), { ...rates, alone, labels, findings, dropped, unread, neurons, seconds }])));
  if (process.argv.includes('--detail')) {
    for (const { model, missed, alarmList } of all.slice(1)) {
      console.log(`\n${model}`);
      for (const { name, page, category, severity, start } of missed) console.log(`  missed ${severity} ${name} p${page} ${category} @${start}`);
      for (const { name, page, category, severity, quote } of alarmList) console.log(`  alarm  ${severity} ${name} p${page} ${category}: ${quote}`);
    }
  }
}
