import { $, el, extent, language, loadJson, onWidthChange, run, svg } from '/shared/dom.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const CITY = 'Auckland';
const MARGIN = { top: 12, right: 12, bottom: 24, left: 48 };
const HEIGHT = 280;

const state = { area: CITY, sort: 'median', direction: -1 };
let data, rates;

const number = x => (x == null ? TEXT.noValue : x.toLocaleString('en-NZ'));
const money = x => (x == null ? TEXT.noValue : `$${number(x)}`);
const percent = x => (x == null ? TEXT.noValue : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(1)}%`);
const interest = x => (x == null ? TEXT.noValue : `${x.toFixed(2)}%`);
const areaName = area => (area === CITY ? TEXT.city : area);

/** The date `offset` months after a 'YYYY-MM' month. */
function monthDate(month, offset = 0) {
  const [year, m] = month.split('-').map(Number);
  return new Date(Date.UTC(year, m - 1 + offset));
}

function tiles(list, items) {
  list.replaceChildren(...items.map(([name, value, note]) =>
    el('div', {}, el('dt', {}, name), el('dd', {}, value), el('dd', { className: 'muted' }, note))));
}

function drawTiles() {
  const { city } = data, { tiles: names, tileNotes: notes } = TEXT;
  const peakMonth = TEXT.month(monthDate(city.peakMonth));
  $('#lead').textContent = TEXT.lead(city, peakMonth);
  tiles($('#tiles'), [
    [names.median, money(city.median), notes.median(percent(city.medianYear))],
    [names.year, percent(city.year), notes.year],
    [names.peak, percent(city.peak), notes.peak(peakMonth)],
    [names.sales, number(city.sales), notes.sales(percent(city.salesYear))],
  ]);
}

function drawRateTiles() {
  const { ocr, loans } = rates, { tiles: names, tileNotes: notes } = TEXT;
  const changed = ocr.changed && { ...ocr.changed, from: interest(ocr.changed.from), up: ocr.changed.to > ocr.changed.from };
  const loan = key => {
    const values = loans.values[key].filter(v => v != null);
    return [names[key], interest(values.at(-1)), notes.loan(interest(values.at(-13)))];
  };
  $('#loan-month').textContent = TEXT.month(monthDate(loans.latest));
  tiles($('#rate-tiles'), [
    [names.ocr, interest(ocr.values.findLast(v => v != null)),
      changed ? notes.ocrChanged(changed, new Date(changed.date)) : notes.ocr(TEXT.month(monthDate(ocr.latest)))],
    loan('oneYear'), loan('twoYear'), loan('floating'),
  ]);
}

/** Round steps that split the range into about five parts. */
function ticks(low, high) {
  const rough = (high - low) / 5, power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map(m => m * power).find(s => s >= rough);
  const values = [];
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) values.push(v);
  return values;
}

/** Axes shared by every chart. Returns the empty chart and its scales. */
function frame(box, label, { low, high, first, months, yearStep = 5, unit = '' }) {
  const width = box.clientWidth;
  const x = i => MARGIN.left + (i / (months - 1)) * (width - MARGIN.left - MARGIN.right);
  const y = v => HEIGHT - MARGIN.bottom - ((v - low) / (high - low)) * (HEIGHT - MARGIN.top - MARGIN.bottom);
  const chart = svg('svg', { viewBox: `0 0 ${width} ${HEIGHT}`, height: HEIGHT, role: 'img', 'aria-label': label });
  const text = (content, attributes) => {
    const node = svg('text', attributes);
    node.textContent = content;
    chart.append(node);
  };
  for (const v of ticks(low, high)) {
    chart.append(svg('line', { class: 'grid', x1: MARGIN.left, x2: width - MARGIN.right, y1: y(v), y2: y(v) }));
    text(number(v) + unit, { x: MARGIN.left - 8, y: y(v) + 4, 'text-anchor': 'end' });
  }
  for (let i = 0; i < months; i++) {
    const date = monthDate(first, i);
    if (date.getUTCMonth() === 0 && date.getUTCFullYear() % yearStep === 0) {
      text(date.getUTCFullYear(), { x: x(i), y: HEIGHT - 6, 'text-anchor': 'middle' });
    }
  }
  return { chart, x, y, width, months };
}

/** Shows a tooltip for the month nearest the pointer. */
function track(box, { chart, width, months }, content, mark) {
  const tip = el('div', { className: 'tip', hidden: true });
  const move = event => {
    const left = event.clientX - box.getBoundingClientRect().left;
    const position = (left - MARGIN.left) / (width - MARGIN.left - MARGIN.right);
    const i = Math.max(0, Math.min(months - 1, Math.round(position * (months - 1))));
    tip.replaceChildren(...content(i));
    tip.hidden = false;
    mark(i);
    tip.style.left = `${left + 14 + tip.offsetWidth > width ? Math.max(0, left - tip.offsetWidth - 14) : left + 14}px`;
    tip.style.top = `${MARGIN.top}px`;
  };
  chart.onpointermove = chart.onpointerdown = move;
  chart.onpointerleave = () => { tip.hidden = true; mark(null); };
  box.replaceChildren(chart, tip);
}

/** A line chart with a cursor. Each series has a name, a colour class and one value per month. */
function drawLines(box, label, series, range, format) {
  const chartFrame = frame(box, label, range);
  const { chart, x, y } = chartFrame;
  for (const { colour, values } of series) {
    let path = '', pen = 'M';
    values.forEach((v, i) => {
      if (v == null) { pen = 'M'; return; }
      path += `${pen}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = 'L';
    });
    chart.append(svg('path', { class: `line ${colour}`, d: path }));
  }
  const cursor = svg('line', { class: 'cursor', y1: MARGIN.top, y2: HEIGHT - MARGIN.bottom, visibility: 'hidden' });
  const dots = series.map(({ colour }) => svg('circle', { class: `dot ${colour}`, r: 5, visibility: 'hidden' }));
  chart.append(cursor, ...dots);

  track(box, chartFrame,
    i => [el('b', {}, TEXT.month(monthDate(range.first, i))),
      ...series.map(({ name, values }) => el('div', {}, `${name}: ${format(values[i])}`))],
    i => {
      cursor.setAttribute('visibility', i == null ? 'hidden' : 'visible');
      if (i != null) { cursor.setAttribute('x1', x(i)); cursor.setAttribute('x2', x(i)); }
      dots.forEach((dot, k) => {
        const v = i == null ? null : series[k].values[i];
        dot.setAttribute('visibility', v == null ? 'hidden' : 'visible');
        if (v != null) { dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(v)); }
      });
    });
}

const key = series => series.map(({ name, colour }) => el('span', { className: colour }, el('i'), name));

function drawPrices() {
  const series = (state.area === CITY ? [CITY] : [CITY, state.area]).filter(a => data.index[a]).map(area => (
    { name: areaName(area), colour: area === CITY ? 'city' : 'board', values: data.index[area] }));
  const [low, high] = extent(series.flatMap(s => s.values).filter(v => v != null));
  const range = {
    low: Math.floor(low / 100) * 100, high: Math.ceil(high / 100) * 100, first: data.first, months: series[0].values.length,
  };
  drawLines($('#prices'), TEXT.priceLabel(areaName(state.area)), series, range, v => `${TEXT.index} ${number(v)}`);
  const current = data.index[state.area]?.at(-1) != null;
  $('#price-key').replaceChildren(...(series.length > 1 ? key(series) : []), ...(current ? [] : [TEXT.noIndex(state.area)]));
}

function drawRates() {
  const { oneYear, floating } = rates.loans.values;
  const series = [
    { name: TEXT.tiles.floating, colour: 'floating', values: floating },
    { name: TEXT.tiles.oneYear, colour: 'board', values: oneYear },
    { name: TEXT.tiles.ocr, colour: 'city', values: rates.ocr.values },
  ];
  const high = Math.ceil(Math.max(...series.flatMap(s => s.values)));
  drawLines($('#rates'), TEXT.ratesLabel, series, { low: 0, high, first: rates.first, months: oneYear.length, yearStep: 1, unit: '%' }, interest);
  $('#rate-key').replaceChildren(...key(series));
}

function drawSales() {
  const box = $('#sales');
  const values = data.sales[state.area];
  const chartFrame = frame(box, TEXT.salesLabel(areaName(state.area)), {
    low: 0, high: Math.max(...values) * 1.05, first: data.first, months: values.length,
  });
  const { chart, x, y, months } = chartFrame;
  // Each value covers three months, so one bar per quarter avoids counting a sale twice.
  const barWidth = Math.max(1, x(3) - x(0) - 2);
  const bars = new Map();
  for (let i = months - 1; i >= 0; i -= 3) {
    const left = Math.max(MARGIN.left, x(i) - barWidth);
    const bar = svg('rect', {
      class: state.area === CITY ? 'city' : 'board', x: left, width: x(i) - left, y: y(values[i]), height: y(0) - y(values[i]), rx: 1,
    });
    bars.set(i, bar);
    chart.append(bar);
  }
  const quarter = i => Math.min(months - 1, i + ((months - 1 - i) % 3));
  track(box, chartFrame,
    i => [el('div', {}, TEXT.sold(number(values[quarter(i)]), TEXT.month(monthDate(data.first, quarter(i)))))],
    i => bars.forEach((bar, k) => bar.classList.toggle('active', i != null && k === quarter(i))));
}

function drawTable() {
  const rows = data.boards.toSorted((a, b) => {
    const p = a[state.sort], q = b[state.sort];
    if (p == null || q == null) return (p == null) - (q == null);
    return state.direction * (typeof p === 'string' ? p.localeCompare(q, 'en') : p - q);
  });
  $('#rows').replaceChildren(...rows.map(r => {
    const pick = el('button', { type: 'button' }, r.board);
    pick.onclick = () => select(r.board);
    const row = el('tr', {}, el('td', {}, pick),
      ...[money(r.median), percent(r.year), percent(r.decade), percent(r.peak), number(r.sales)].map(t => el('td', {}, t)));
    if (r.board === state.area) row.setAttribute('aria-current', 'true');
    return row;
  }));
  $('#columns').replaceChildren(...Object.entries(TEXT.columns).map(([key, name]) => {
    const active = state.sort === key;
    const button = el('button', { type: 'button' }, name + (active ? (state.direction > 0 ? ' ▲' : ' ▼') : ''));
    button.onclick = () => {
      state.direction = active ? -state.direction : key === 'board' ? 1 : -1;
      state.sort = key;
      drawTable();
    };
    const header = el('th', {}, button);
    if (active) header.setAttribute('aria-sort', state.direction > 0 ? 'ascending' : 'descending');
    return header;
  }));
}

function drawCharts() {
  drawPrices();
  drawSales();
}

function select(area) {
  state.area = area;
  $('#area').value = area;
  drawCharts();
  drawTable();
}

run(async () => {
  [data, rates] = await Promise.all(['market', 'rates'].map(
    name => loadJson(new URL(`data/${name}.json`, import.meta.url)),
  ));
  for (const node of document.querySelectorAll('[data-latest]')) node.textContent = TEXT.month(monthDate(data.latest));
  const names = data.boards.map(b => b.board).toSorted((a, b) => a.localeCompare(b, 'en'));
  $('#area').replaceChildren(new Option(TEXT.city, CITY), ...names.map(n => new Option(n, n)));
  $('#area').onchange = event => select(event.target.value);
  drawTiles();
  drawRateTiles();
  drawRates();
  select(CITY);
  onWidthChange($('#prices'), drawCharts);
  onWidthChange($('#rates'), drawRates);
});
