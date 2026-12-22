import { $, el, language, loadJson, onWidthChange, run, svg } from '/shared/dom.js';
import { fitMap, placeTip } from '/shared/map.js';
import { drawChanges, drawLines, monthDate } from './charts.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const CITY = 'Auckland';
const YEAR = 12;
const MIN_SALES = 50; // below this, a change in sales is mostly noise
const REMOTE = ['Great Barrier', 'Waiheke', 'Rodney', 'Franklin']; // left out when framing the map

const number = x => (x == null ? TEXT.noValue : x.toLocaleString('en-NZ'));
const money = x => (x == null ? TEXT.noValue : `$${number(x)}`);
const signed = (x, digits = 1) => (x == null ? TEXT.noValue : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(digits)}%`);
const interest = x => (x == null ? TEXT.noValue : `${x.toFixed(2)}%`);
const areaName = area => (area === CITY ? TEXT.city : area);

/** Each measure's values for an area, and how to write one of them on the chart and on its axis. */
const METRICS = {
  index: {
    values: ({ index, indexPeak }) => index.map(v => (v == null ? null : (v / indexPeak) * 100)),
    format: v => (v == null ? TEXT.noValue : v.toFixed(1)),
    axis: number,
  },
  median: { values: area => area.median, format: money, axis: v => TEXT.shortMoney(v) },
  sales: { values: area => area.sales, format: number, axis: number },
};

const state = { area: CITY, metric: 'index', sort: 'index', direction: 1 };
let data, rates, shapes;

const valuesOf = (area, metric) => METRICS[metric].values(data.areas[area]);
const boards = () => Object.keys(data.areas).filter(area => area !== CITY);

/** Percentage change over the year to each month, from the second year of the data on. */
function changes(area, metric) {
  const values = valuesOf(area, metric);
  return values.slice(YEAR).map((now, i) => {
    const before = values[i];
    if (now == null || before == null || (metric === 'sales' && before < MIN_SALES)) return null;
    return (now / before - 1) * 100;
  });
}

const change = (area, metric) => changes(area, metric).at(-1);

function drawLead() {
  const oneYear = rates.loans.values.oneYear.filter(v => v != null);
  $('#lead').textContent = TEXT.lead(change(CITY, 'index'), oneYear.at(-1), oneYear.at(-1 - YEAR));
}

function drawTiles() {
  for (const button of document.querySelectorAll('#metrics button')) {
    const { metric } = button.dataset;
    const now = valuesOf(state.area, metric).at(-1), yearly = change(state.area, metric);
    const arrow = el('i', { className: yearly < 0 ? 'fall' : 'rise' }, yearly < 0 ? '▼' : '▲');
    const content = metric === 'index'
      ? [signed(yearly), TEXT.indexNote(now == null ? null : (100 - now).toFixed(1))]
      : [METRICS[metric].format(now), yearly == null ? TEXT.noChange : TEXT.yearly(signed(yearly))];
    button.replaceChildren(
      el('span', {}, TEXT.metrics[metric].name + (metric === 'index' ? '' : TEXT.period(state.area === CITY ? 3 : 12))), el('b', {}, content[0]),
      el('span', { className: 'muted' }, ...(yearly == null || metric === 'index' ? [] : [arrow, ' ']), content[1]),
    );
    button.setAttribute('aria-pressed', metric === state.metric);
  }
}

function drawCharts() {
  const { format, axis } = METRICS[state.metric], text = TEXT.metrics[state.metric];
  const name = areaName(state.area);
  const values = valuesOf(state.area, state.metric).slice(YEAR), yearly = changes(state.area, state.metric);
  $('#chart-heading').textContent = TEXT.heading(name, text.name);
  $('#metric-note').textContent = text.note;
  $('#level-heading').textContent = text.level;

  const months = i => el('b', {}, TEXT.month(monthDate(data.first, i + YEAR)));
  const options = { first: monthDate(data.first, YEAR).toISOString().slice(0, 7), yearStep: 2 };
  if (values.some(v => v != null)) {
    drawLines($('#level'), {
      ...options, right: 84, axis, label: TEXT.levelLabel(name, text.name),
      series: [{ colour: 'main', values, end: values.at(-1) == null ? '' : format(values.at(-1)) }],
      tip: i => [months(i), el('div', {}, format(values[i]))],
    });
  } else $('#level').replaceChildren(el('p', { className: 'muted' }, TEXT.noData));
  if (yearly.some(v => v != null)) {
    drawChanges($('#change'), {
      ...options, right: 60, axis: v => signed(v, 0), label: TEXT.changeLabel(name, text.name),
      values: yearly, end: yearly.at(-1) == null ? '' : signed(yearly.at(-1)),
      tip: i => [months(i), el('div', {}, TEXT.yearly(signed(yearly[i])))],
    });
  } else $('#change').replaceChildren(el('p', { className: 'muted' }, TEXT.noData));
}

/** The latest yearly change of every board, largest rise first, boards without one last. */
function ranking() {
  return boards().map(board => ({ board, value: change(board, state.metric) }))
    .sort((a, b) => (a.value == null) - (b.value == null) || b.value - a.value);
}

function drawRanks(rows) {
  const known = rows.map(r => r.value).filter(v => v != null);
  const low = Math.min(0, ...known), high = Math.max(0, ...known), span = high - low;
  const focused = document.activeElement?.closest('#ranks button')?.dataset.board;
  $('#ranks').replaceChildren(...rows.map(({ board, value }) => {
    const track = el('span', { className: 'track' });
    if (value != null) {
      const bar = el('i', { className: value < 0 ? 'fall' : 'rise' });
      bar.style.left = `${((Math.min(0, value) - low) / span) * 100}%`;
      bar.style.width = `${(Math.abs(value) / span) * 100}%`;
      track.append(bar);
    }
    const button = el('button', { type: 'button' }, el('span', {}, board), track, el('span', {}, signed(value)));
    button.dataset.board = board;
    button.setAttribute('aria-pressed', board === state.area);
    button.onclick = () => select(board === state.area ? CITY : board);
    return button;
  }));
  if (focused) $(`#ranks [data-board="${focused}"]`).focus({ preventScroll: true });
}

function drawMap(rows) {
  const box = $('#map');
  const most = Math.max(...rows.map(r => Math.abs(r.value ?? 0)));
  const framed = boards().filter(b => !REMOTE.includes(b)).map(b => shapes[b]);
  const width = box.clientWidth;
  const { height, path: outline } = fitMap(framed, width, natural => Math.min(560, natural));
  const map = svg('svg', {
    viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': TEXT.mapLabel(TEXT.metrics[state.metric].name),
  });
  const tip = el('div', { className: 'tip', hidden: true });
  for (const { board, value } of rows) {
    const path = svg('path', { d: outline(shapes[board]), class: `${value == null ? 'unknown' : ''} ${board === state.area ? 'selected' : ''}` });
    path.style.fill = value == null ? 'transparent'
      : `color-mix(in oklab, var(--${value < 0 ? 'fall' : 'rise'}) ${(Math.abs(value) / most) * 100}%, var(--same))`;
    path.onpointermove = path.onpointerdown = event => {
      tip.replaceChildren(el('b', {}, board), el('div', {}, value == null ? TEXT.noChange : TEXT.yearly(signed(value))));
      tip.hidden = false;
      placeTip(tip, event, box);
    };
    path.onpointerleave = () => { tip.hidden = true; };
    path.onclick = () => select(board === state.area ? CITY : board);
    map.append(path);
  }
  map.append(...map.querySelectorAll('.selected')); // drawn last so its outline is not covered
  box.replaceChildren(map, tip);
  $('#scale').replaceChildren(el('span', {}, signed(-most)), el('i'), el('span', {}, signed(most)));
}

function drawRates() {
  const { oneYear, floating } = rates.loans.values;
  const latest = values => values.findLast(v => v != null);
  const series = [['floating', floating], ['oneYear', oneYear], ['ocr', rates.ocr.values]].map(([key, values]) => (
    { name: TEXT.rates[key], colour: key, values, end: `${TEXT.rates[key]} ${interest(latest(values))}` }));
  drawLines($('#rates'), {
    first: rates.first, yearStep: $('#rates').clientWidth < 500 ? 2 : 1, right: 140, axis: v => `${v}%`, label: TEXT.ratesLabel, series,
    tip: i => [el('b', {}, TEXT.month(monthDate(rates.first, i))),
      ...series.map(({ name, values }) => el('div', {}, `${name}: ${interest(values[i])}`))],
  });
  const { changed } = rates.ocr;
  $('#rates-note').textContent = TEXT.ratesNote(
    TEXT.month(monthDate(rates.loans.latest)),
    changed && { from: interest(changed.from), to: interest(changed.to), up: changed.to > changed.from, date: new Date(changed.date) },
  );
}

function drawTable() {
  const rows = Object.keys(data.areas).map(area => {
    const peak = valuesOf(area, 'index').at(-1);
    return {
      area, index: change(area, 'index'), peak: peak == null ? null : peak - 100,
      median: valuesOf(area, 'median').at(-1), medianYear: change(area, 'median'),
      sales: valuesOf(area, 'sales').at(-1), salesYear: change(area, 'sales'),
    };
  }).sort((a, b) => {
    const p = a[state.sort], q = b[state.sort];
    if (p == null || q == null) return (p == null) - (q == null);
    return state.direction * (typeof p === 'string' ? p.localeCompare(q, 'en') : p - q);
  });
  $('#rows').replaceChildren(...rows.map(r => el('tr', {}, ...[
    areaName(r.area), signed(r.index), signed(r.peak), money(r.median), signed(r.medianYear), number(r.sales), signed(r.salesYear),
  ].map(text => el('td', {}, text)))));
  $('#columns').replaceChildren(...Object.entries(TEXT.columns).map(([key, name]) => {
    const active = state.sort === key;
    const button = el('button', { type: 'button' }, name + (active ? (state.direction > 0 ? ' ▲' : ' ▼') : ''));
    button.onclick = () => {
      state.direction = active ? -state.direction : 1;
      state.sort = key;
      drawTable();
      $('#columns [aria-sort] button').focus();
    };
    const header = el('th', {}, button);
    if (active) header.setAttribute('aria-sort', state.direction > 0 ? 'ascending' : 'descending');
    return header;
  }));
}

function draw() {
  const rows = ranking();
  $('#area').value = state.area;
  $('#ranks-heading').textContent = TEXT.ranksHeading(TEXT.metrics[state.metric].name);
  drawTiles();
  drawCharts();
  drawRanks(rows);
  drawMap(rows);
}

function select(area) {
  state.area = area;
  draw();
}

run(async () => {
  [data, rates, shapes] = await Promise.all(['market', 'rates', 'shapes'].map(
    name => loadJson(new URL(`data/${name}.json`, import.meta.url)),
  ));
  $('#latest').textContent = TEXT.month(monthDate(data.latest));
  const names = boards().sort((a, b) => a.localeCompare(b, 'en'));
  $('#area').replaceChildren(new Option(TEXT.city, CITY), ...names.map(n => new Option(n, n)));
  $('#area').onchange = event => select(event.target.value);
  $('#metrics').replaceChildren(...Object.keys(METRICS).map(metric => {
    const button = el('button', { type: 'button' });
    button.dataset.metric = metric;
    button.onclick = () => { state.metric = metric; draw(); };
    return button;
  }));
  drawLead();
  draw();
  drawRates();
  drawTable();
  onWidthChange($('#level'), drawCharts);
  onWidthChange($('#map'), () => drawMap(ranking()));
  onWidthChange($('#rates'), drawRates);
});
