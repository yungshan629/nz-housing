import { areaName, savedArea, saveArea, setUpPicker, showArea } from '/shared/areas.js';
import { drawLines, monthDate } from '/shared/charts.js';
import { $, el, language, loadJson, onWidthChange, run } from '/shared/dom.js';
import { affordable, compare, evenGrowth, repayment } from './calc.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const STORE = 'buy';
const HORIZON = 30, PAST = 10; // years
const TEST_RATE = 7.1; // what the four largest banks used in December 2026
const INFLATION = 2; // the middle of the Reserve Bank's target, for rates, insurance and upkeep

/** Fields the visitor can change, with example numbers. `price`, `rent` and `rate` start from the data. */
const START = {
  income1: 90_000, income2: 70_000, deposit: 180_000, minDeposit: 20, living: 3_500, debt: 0, debtPayment: 0,
  owning: 7_000, testRate: TEST_RATE, loanYears: 30, stay: 10, growth: 2, rentGrowth: 2, savings: 3, upkeep: 1, buying: 3_000, selling: 3,
};
const LOWEST = { loanYears: 1, stay: 1, minDeposit: 5 };
const HIGHEST = { loanYears: 30, stay: HORIZON, minDeposit: 100, rate: 25, testRate: 25, growth: 20, rentGrowth: 20, savings: 20, upkeep: 20, selling: 50 };
const NEGATIVE = ['growth', 'rentGrowth'];

let market, rents, area, values, defaults;

const rounded = value => { // to about three figures, so that an estimate does not look exact
  const step = Math.abs(value) >= 100_000 ? 1_000 : Math.abs(value) >= 1_000 ? 100 : 10;
  return Math.round(value / step) * step;
};
const money = value => `${rounded(value) < 0 ? '−' : ''}$${Math.abs(rounded(value)).toLocaleString('en-NZ')}`;
const axis = value => (Math.abs(value) >= 1e6 ? `${value < 0 ? '−' : ''}$${+(Math.abs(value) / 1e6).toFixed(2)}M` : `${value < 0 ? '−' : ''}$${Math.round(Math.abs(value) / 1e3)}k`);
const percent = value => `${value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}%`;

/** Average growth a year over the past ten, or null without data at both ends. */
function pastGrowth(list, pointsPerYear) {
  const now = list?.at(-1), before = list?.at(-1 - PAST * pointsPerYear);
  return now && before ? ((now / before) ** (1 / PAST) - 1) * 100 : null;
}

function save() {
  const changed = Object.fromEntries(Object.entries(values).filter(([name, value]) => value !== defaults[name]));
  try { localStorage.setItem(STORE, JSON.stringify(changed)); } catch { /* storage is blocked */ }
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE)) ?? {};
    for (const name of Object.keys(defaults)) if (Number.isFinite(saved[name])) values[name] = limited(name, saved[name]);
  } catch { /* nothing usable is stored */ }
}

const limited = (name, value) => Math.min(HIGHEST[name] ?? 1e9, Math.max(LOWEST[name] ?? (NEGATIVE.includes(name) ? -10 : 0), value));
const fields = () => document.querySelectorAll('input[name], select[name]');

/** An area's prices and rents, used until the visitor types their own. */
function areaDefaults() {
  const median = market.areas[area]?.median.at(-1), rent = rents.areas[area]?.rent.at(-1);
  return { price: median ?? market.areas['New Zealand'].median.at(-1), rent: rent ?? rents.areas['New Zealand'].rent.at(-1) };
}

const tile = (label, value, note = '') => el('div', {}, el('span', {}, label), el('b', {}, value), el('span', { className: 'muted' }, note));

function drawAffordable() {
  const { income1, income2, testRate, rate, loanYears } = values;
  const { price, limit, limits, loan, net } = affordable({ ...values, incomes: [income1, income2], years: loanYears });
  const pay = at => repayment(loan, at, loanYears);
  const share = part => TEXT.ofPay(net ? Math.round((part / net) * 100) : 0);
  $('#afford').replaceChildren(
    tile(TEXT.price, money(price), TEXT.takeHome(money(net))),
    tile(TEXT.loan, money(loan), TEXT.ofPrice(price ? Math.round((loan / price) * 100) : 0)),
    tile(TEXT.now(rate), money(pay(rate)), share(pay(rate))),
    tile(TEXT.test(testRate), money(pay(testRate)), share(pay(testRate))),
  );
  $('#limit').textContent = loan > 0 ? TEXT.limit[limit] : limits.income <= values.deposit ? TEXT.nothing : TEXT.limit[limit];
  $('#limits').textContent = TEXT.limits(Object.fromEntries(Object.entries(limits).map(([name, value]) => [name, money(value)])));
  const median = market.areas[area]?.median.at(-1);
  $('#median').textContent = median
    ? TEXT.median(areaName(area), money(median), TEXT.month(monthDate(market.latest)), median <= price ? TEXT.within : TEXT.above(money(median - price))) : '';
}

function drawCompare() {
  const { stay } = values;
  const options = { ...values, inflation: INFLATION };
  const { years, first } = compare(options, HORIZON), { owner, renter } = years[stay];
  $('#answer').textContent = (owner >= renter ? TEXT.ahead : TEXT.behind)(stay, money(Math.abs(owner - renter)));
  const even = evenGrowth(options, stay);
  $('#needs').textContent = even === -Infinity ? TEXT.always : even === Infinity ? TEXT.never : even < 0 ? TEXT.unlessFall(percent(-even)) : TEXT.needs(percent(even));
  const known = value => (value == null ? TEXT.unknown : percent(value));
  $('#past').textContent = TEXT.past(areaName(area), known(pastGrowth(market.areas[area]?.index, 12)), known(pastGrowth(rents.areas[area]?.rent, 4)));
  $('#first').textContent = TEXT.first(money(first.owner), money(first.renter));
  const from = years.findIndex((end, i) => i > 0 && end.owner >= end.renter);
  $('#even').textContent = TEXT.even(from < 0 ? null : from);
  $('#short').textContent = values.deposit < values.price * 0.2 ? TEXT.short : '';

  const start = `${new Date().getFullYear()}-01`;
  drawLines($('#chart'), {
    first: start, every: 12, yearStep: 5, right: 60, axis, label: TEXT.chart,
    series: [
      { colour: 'ocr', values: years.map(end => end.owner), end: axis(years.at(-1).owner) },
      { colour: 'oneYear', values: years.map(end => end.renter), end: axis(years.at(-1).renter) },
    ],
    tip: i => [el('b', {}, TEXT.year(i)), el('div', {}, `${TEXT.owner} ${money(years[i].owner)}`), el('div', {}, `${TEXT.renter} ${money(years[i].renter)}`)],
  });
}

function draw() {
  drawAffordable();
  drawCompare();
}

function fill() {
  for (const field of fields()) field.value = values[field.name];
}

function select(name) {
  const before = areaDefaults();
  area = name;
  saveArea(area);
  showArea(area, Object.keys(market.areas).filter(a => market.areas[a].board));
  Object.assign(defaults, areaDefaults());
  for (const key of ['price', 'rent']) if (values[key] === before[key]) values[key] = defaults[key];
  fill();
  save();
  draw();
}

run(async () => {
  let rates;
  [market, rents, rates] = await Promise.all(['/market/data/market.json', '/rent/data/rent.json', '/market/data/rates.json'].map(loadJson));
  const names = Object.keys(market.areas).filter(name => name !== 'New Zealand'), boards = names.filter(name => market.areas[name].board);
  area = savedArea(name => name in market.areas);
  const oneYear = rates.loans.values.oneYear, latest = oneYear.findLastIndex(rate => rate != null);
  defaults = { ...START, rate: oneYear[latest], ...areaDefaults() };
  values = { ...defaults };
  restore();
  $('#rate-note').textContent = `${oneYear[latest]}% · ${TEXT.month(monthDate(rates.first, latest))}`;
  setUpPicker(names.filter(name => !market.areas[name].board), boards, select);
  showArea(area, boards);
  fill();
  for (const field of fields()) {
    field.oninput = () => {
      if (field.value === '' || !Number.isFinite(Number(field.value))) return;
      values[field.name] = limited(field.name, Number(field.value));
      if (field.name === 'stay' || field.name === 'loanYears') values[field.name] = Math.round(values[field.name]);
      save();
      draw();
    };
    field.onchange = () => { field.value = values[field.name]; }; // shows the limit that was applied
  }
  $('#reset').onclick = () => { values = { ...defaults }; fill(); save(); draw(); };
  draw();
  onWidthChange($('#chart'), drawCompare);
});
