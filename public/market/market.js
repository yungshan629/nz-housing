import { $, el, language, loadJson, onWidthChange, run, svg } from '/shared/dom.js';
import { AUCKLAND, CITIES, COUNTRY, areaName, savedArea, saveArea, setUpPicker, showArea } from '/shared/areas.js';
import { drawLabels, fitMap, placeTip, surroundings } from '/shared/map.js';
import { drawChanges, drawLines, monthDate } from '/shared/charts.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const YEAR = 12;
const MIN_SALES = 50; // below this, a change in sales is mostly noise
const FEW_SALES = 300; // below this, a yearly price change jumps by two or three points from month to month
const RANKED = 20;
const REMOTE = ['Great Barrier', 'Waiheke', 'Rodney', 'Franklin']; // left out when framing the Auckland map

const number = x => (x == null ? TEXT.noValue : x.toLocaleString('en-NZ'));
const money = x => (x == null ? TEXT.noValue : `$${number(x)}`);
const signed = (x, digits = 1) => (x == null ? TEXT.noValue : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(digits)}%`);
const interest = x => (x == null ? TEXT.noValue : `${x.toFixed(2)}%`);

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

const state = { area: COUNTRY, metric: 'index', ranking: 'most', sort: 'index', direction: 1 };
let data, rates, districts, boards, districtShapes, boardShapes;

const valuesOf = (area, metric) => METRICS[metric].values(data.areas[area]);
const inAuckland = () => state.area === AUCKLAND || boards.includes(state.area);
const fewSales = area => (data.areas[area].sales.at(-1) ?? 0) < FEW_SALES;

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
  $('#lead').textContent = TEXT.lead(areaName(state.area), change(state.area, 'index'), oneYear.at(-1), oneYear.at(-1 - YEAR));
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
      el('span', {}, TEXT.metrics[metric].name + (metric === 'index' ? '' : TEXT.twelveMonths)), el('b', {}, content[0]),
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
  if (values.at(-1) != null) {
    drawLines($('#level'), {
      ...options, right: 84, axis, label: TEXT.levelLabel(name, text.name),
      series: [{ colour: 'main', values, end: format(values.at(-1)) }],
      tip: i => [months(i), el('div', {}, format(values[i]))],
    });
  } else $('#level').replaceChildren(el('p', { className: 'muted' }, TEXT.noData));
  if (yearly.at(-1) != null) {
    drawChanges($('#change'), {
      ...options, right: 60, axis: v => signed(v, 0), label: TEXT.changeLabel(name, text.name),
      values: yearly, end: signed(yearly.at(-1)),
      tip: i => [months(i), el('div', {}, TEXT.yearly(signed(yearly[i])))],
    });
  } else $('#change').replaceChildren(el('p', { className: 'muted' }, TEXT.noData));
}

const changeOf = area => ({ area, value: change(area, state.metric), few: fewSales(area) });

/** The areas to rank: every local board in Auckland, otherwise the districts the visitor asked for. */
function ranked() {
  let rows = (inAuckland() ? boards : districts).map(changeOf);
  if (!inAuckland() && state.ranking !== 'all') {
    if (state.ranking === 'most') rows.sort((a, b) => data.areas[b.area].sales.at(-1) - data.areas[a.area].sales.at(-1));
    else rows = rows.filter(r => !r.few && r.value != null).sort((a, b) => (state.ranking === 'rise' ? b.value - a.value : a.value - b.value));
    rows = rows.slice(0, RANKED);
    if (state.area !== COUNTRY && !rows.some(r => r.area === state.area)) rows.push(changeOf(state.area));
  }
  return rows.sort((a, b) => (a.value == null) - (b.value == null) || b.value - a.value);
}

/** Choosing the selected area again goes back to the wider one. */
const pick = area => select(area !== state.area ? area : inAuckland() ? AUCKLAND : COUNTRY);

function drawRanks() {
  const rows = ranked();
  const known = rows.map(r => r.value).filter(v => v != null);
  const low = Math.min(0, ...known), high = Math.max(0, ...known), span = high - low || 1;
  const focused = document.activeElement?.closest('#ranks button')?.dataset.area;
  $('#ranking').hidden = inAuckland();
  $('#ranks').replaceChildren(...rows.map(({ area, value, few }) => {
    const track = el('span', { className: 'track' });
    if (value != null) {
      const bar = el('i', { className: value < 0 ? 'fall' : 'rise' });
      bar.style.left = `${((Math.min(0, value) - low) / span) * 100}%`;
      bar.style.width = `${(Math.abs(value) / span) * 100}%`;
      track.append(bar);
    }
    const button = el('button', { type: 'button', className: few ? 'few' : '' },
      el('span', {}, areaName(area) + (few ? ' *' : '')), track, el('span', {}, signed(value)));
    button.dataset.area = area;
    button.setAttribute('aria-pressed', area === state.area);
    button.onclick = () => pick(area);
    return button;
  }));
  if (focused) document.querySelector(`#ranks [data-area="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

function drawMap() {
  const box = $('#map');
  const auckland = inAuckland();
  const shapes = auckland ? boardShapes : districtShapes;
  const rows = (auckland ? boards : districts).map(changeOf);
  const most = Math.max(...rows.filter(r => !r.few && r.value != null).map(r => Math.abs(r.value)));
  const framed = auckland ? boards.filter(b => !REMOTE.includes(b)).map(b => shapes[b])
    : state.area === COUNTRY ? Object.values(shapes) : [surroundings(shapes[state.area])];
  const fit = fitMap(framed, box.clientWidth, natural => Math.min(620, natural));
  const { width, height, path: outline } = fit;
  const map = svg('svg', {
    viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': TEXT.mapLabel(TEXT.metrics[state.metric].name),
  });
  const tip = el('div', { className: 'tip', hidden: true });
  for (const { area, value, few } of rows) {
    const path = svg('path', { d: outline(shapes[area]) });
    path.classList.toggle('unknown', value == null);
    path.classList.toggle('selected', area === state.area);
    path.style.fill = value == null ? 'transparent'
      : `color-mix(in oklab, var(--${value < 0 ? 'fall' : 'rise'}) ${Math.min(1, Math.abs(value) / most) * 100}%, var(--same))`;
    path.onpointermove = path.onpointerdown = event => {
      tip.replaceChildren(el('b', {}, areaName(area)), el('div', {}, value == null ? TEXT.noChange : TEXT.yearly(signed(value))),
        ...(few && value != null ? [el('div', { className: 'muted' }, TEXT.fewSales)] : []));
      tip.hidden = false;
      placeTip(tip, event, box);
    };
    path.onpointerleave = () => { tip.hidden = true; };
    path.onclick = () => pick(area);
    map.append(path);
  }
  map.append(...map.querySelectorAll('.selected')); // drawn last so its outline is not covered
  const labelled = auckland ? [] : state.area === COUNTRY ? CITIES : [state.area, ...districts];
  drawLabels(map, labelled.map(area => ({ name: area, outline: shapes[area] })), fit);
  box.replaceChildren(map, tip);
  $('#map-note').textContent = auckland ? TEXT.aucklandMap : '';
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
  const rows = (inAuckland() ? [AUCKLAND, ...boards] : [COUNTRY, ...districts]).map(area => {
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
  showArea(state.area, boards);
  $('#ranks-heading').textContent = TEXT.ranksHeading(TEXT.metrics[state.metric].name, inAuckland());
  drawLead();
  drawTiles();
  drawCharts();
  drawRanks();
  drawMap();
  drawTable();
}

function select(area) {
  state.area = area;
  saveArea(area);
  draw();
}

run(async () => {
  [data, rates, districtShapes, boardShapes] = await Promise.all(['market', 'rates', 'districts', 'boards'].map(
    name => loadJson(new URL(`data/${name}.json`, import.meta.url)),
  ));
  districts = Object.keys(districtShapes);
  boards = Object.keys(boardShapes);
  $('#latest').textContent = TEXT.month(monthDate(data.latest));
  setUpPicker(districts, boards, select);
  $('#ranking').replaceChildren(...Object.entries(TEXT.rankings).map(([key, name]) => new Option(name, key)));
  $('#ranking').onchange = event => { state.ranking = event.target.value; drawRanks(); };
  $('#metrics').replaceChildren(...Object.keys(METRICS).map(metric => {
    const button = el('button', { type: 'button' });
    button.dataset.metric = metric;
    button.onclick = () => { state.metric = metric; draw(); };
    return button;
  }));
  state.area = savedArea(area => area in data.areas);
  draw();
  drawRates();
  onWidthChange($('#level'), drawCharts);
  onWidthChange($('#map'), drawMap);
  onWidthChange($('#rates'), drawRates);
});
