import { AUCKLAND, CITIES, COUNTRY, REMOTE, areaName, savedArea, saveArea, setUpPicker, showArea } from '/shared/areas.js';
import { drawChanges, drawLines, monthDate } from '/shared/charts.js';
import { $, el, language, loadJson, onWidthChange, run, svg } from '/shared/dom.js';
import { drawLabels, fitMap, placeTip, surroundings } from '/shared/map.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const QUARTER = 3; // months between points
const YEAR = 4; // points in a year
const FEW_BONDS = 300; // in a year; below this, the average can move several percent by chance
const RANKED = 20;
const SIZES = { 1: 'main', 2: 'ocr', 3: 'oneYear', 4: 'floating' }; // number of bedrooms -> line colour

const state = { area: COUNTRY, ranking: 'most', sort: 'rent', direction: -1 };
let data, districts, boards, districtShapes, boardShapes;

const money = x => (x == null ? TEXT.noValue : `$${x.toLocaleString('en-NZ')}`);
const signed = (x, digits = 1) => (x == null ? TEXT.noValue : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(digits)}%`);
const growth = (now, before) => (now == null || before == null ? null : (now / before - 1) * 100);
const inAuckland = () => state.area === AUCKLAND || boards.includes(state.area);
const place = area => data.areas[area] ?? { rent: [], bonds: 0 };
const latest = area => place(area).rent.at(-1);
const yearly = area => growth(latest(area), place(area).rent.at(-1 - YEAR));
const few = area => place(area).bonds < FEW_BONDS;
const month = i => TEXT.month(monthDate(data.first, i * QUARTER));
const noData = () => el('p', { className: 'muted' }, TEXT.noData);

function drawRent() {
  const name = areaName(state.area), { rent } = place(state.area);
  const levels = rent.slice(YEAR), changes = levels.map((now, i) => growth(now, rent[i]));
  const options = { first: monthDate(data.first, YEAR * QUARTER).toISOString().slice(0, 7), every: QUARTER, yearStep: 2 };
  const heading = i => el('b', {}, TEXT.yearTo(month(i + YEAR)));
  $('#rent-heading').textContent = TEXT.rentHeading(name);
  if (levels.at(-1) == null) {
    $('#level').replaceChildren(noData());
    $('#change').replaceChildren(noData());
    return;
  }
  drawLines($('#level'), {
    ...options, right: 60, axis: money, label: TEXT.levelLabel(name),
    series: [{ colour: 'main', values: levels, end: money(levels.at(-1)) }],
    tip: i => [heading(i), el('div', {}, TEXT.aWeek(money(levels[i])))],
  });
  drawChanges($('#change'), {
    ...options, right: 60, axis: v => signed(v, v % 1 ? 1 : 0), label: TEXT.changeLabel(name), values: changes, end: signed(changes.at(-1)),
    tip: i => [heading(i), el('div', {}, TEXT.inOneYear(signed(changes[i])))],
  });
}

/** Rent by number of bedrooms. The chart ends where the bedroom records stop being reliable. */
function drawBedrooms() {
  const name = areaName(state.area), { rent, bedrooms = {} } = place(state.area);
  const sizes = Object.keys(SIZES);
  const now = size => bedrooms[size]?.at(-1);
  $('#bedrooms-heading').textContent = TEXT.bedroomsHeading(name, TEXT.month(monthDate(data.bedroomsLatest)));
  $('#sizes').replaceChildren(...sizes.map(size => {
    const change = growth(now(size), bedrooms[size]?.at(-1 - YEAR));
    return el('div', {}, el('span', {}, TEXT.size(size)), el('b', {}, money(now(size))),
      el('span', { className: 'muted' }, now(size) == null ? TEXT.fewSize : change == null ? '' : TEXT.beforeCut(signed(change))));
  }));
  const cut = (monthDate(data.bedroomsLatest) - monthDate(data.first)) / (365.25 / 12 * 864e5) / QUARTER;
  const since = growth(rent.at(-1), rent[Math.round(cut)]);
  $('#since').textContent = since == null ? '' : TEXT.since(name, signed(since), TEXT.month(monthDate(data.latest)));

  const known = sizes.filter(size => bedrooms[size]);
  if (!known.length) {
    $('#bedrooms').replaceChildren(noData());
    return;
  }
  const series = known.map(size => ({ colour: SIZES[size], values: bedrooms[size], size }));
  drawLines($('#bedrooms'), {
    first: data.first, every: QUARTER, yearStep: $('#bedrooms').clientWidth < 500 ? 2 : 1, right: 128, axis: money, label: TEXT.bedroomsLabel(name),
    series: series.map(s => ({ ...s, end: `${TEXT.size(s.size)} ${money(s.values.findLast(v => v != null))}` })),
    tip: i => [el('b', {}, TEXT.yearTo(month(i))), ...series.toReversed().map(s => el('div', {}, `${TEXT.size(s.size)}: ${money(s.values[i])}`))],
  });
}

/** The places to rank: every local board in Auckland, otherwise the districts the visitor asked for. */
function ranked() {
  let rows = inAuckland() ? [AUCKLAND, ...boards] : [...districts];
  rows = rows.filter(area => latest(area) != null);
  if (!inAuckland() && state.ranking !== 'all') {
    if (state.ranking === 'most') rows.sort((a, b) => place(b).bonds - place(a).bonds);
    else rows = rows.filter(area => !few(area)).sort((a, b) => (state.ranking === 'high' ? latest(b) - latest(a) : latest(a) - latest(b)));
    rows = rows.slice(0, RANKED);
    if (state.area !== COUNTRY && latest(state.area) != null && !rows.includes(state.area)) rows.push(state.area);
  }
  return rows.sort((a, b) => latest(b) - latest(a));
}

/** Choosing the selected area again goes back to the wider one. */
const pick = area => select(area !== state.area ? area : inAuckland() ? AUCKLAND : COUNTRY);

function drawRanks() {
  const rows = ranked(), highest = Math.max(...rows.map(latest));
  const focused = document.activeElement?.closest('#ranks button')?.dataset.area;
  $('#ranking').hidden = inAuckland();
  $('#ranks').replaceChildren(...rows.map(area => {
    const bar = el('i');
    bar.style.width = `${(latest(area) / highest) * 100}%`;
    const button = el('button', { type: 'button', className: few(area) ? 'few' : '' },
      el('span', {}, areaName(area) + (few(area) ? ' *' : '')), bar, el('span', {}, money(latest(area))), el('span', {}, signed(yearly(area))));
    button.dataset.area = area;
    button.setAttribute('aria-pressed', area === state.area);
    button.onclick = () => pick(area);
    return button;
  }));
  if (focused) document.querySelector(`#ranks [data-area="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

/** Limits that put about a fifth of the areas in each colour, rounded to $10. */
function limits(areas) {
  const rents = areas.map(latest).filter(v => v != null).sort((a, b) => a - b);
  return [0.2, 0.4, 0.6, 0.8].map(p => Math.round(rents[Math.floor(p * rents.length)] / 10) * 10);
}

function drawLegend(cuts, hasUnknown) {
  const entry = (colour, label) => {
    const swatch = el('i');
    swatch.style.background = colour;
    return el('span', {}, swatch, label);
  };
  const labels = [TEXT.below(money(cuts[0])), ...[0, 1, 2].map(i => TEXT.between(money(cuts[i]), money(cuts[i + 1] - 1))), TEXT.above(money(cuts[3]))];
  $('#legend').replaceChildren(...labels.map((label, i) => entry(`var(--bin-${i})`, label)), ...(hasUnknown ? [entry('transparent', TEXT.tooFew)] : []));
}

function drawMap() {
  const box = $('#map'), auckland = inAuckland();
  const areas = auckland ? boards : districts, shapes = auckland ? boardShapes : districtShapes;
  const cuts = limits(areas);
  const framed = auckland ? boards.filter(b => b !== 'Waiheke' && !REMOTE.includes(b)).map(b => shapes[b])
    : state.area === COUNTRY ? Object.values(shapes) : [surroundings(shapes[state.area])];
  const fit = fitMap(framed, box.clientWidth, natural => Math.min(620, natural));
  const { width, height, path: outline } = fit;
  const map = svg('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': TEXT.mapLabel });
  const tip = el('div', { className: 'tip', hidden: true });
  for (const area of areas) {
    const rent = latest(area);
    const path = svg('path', { d: outline(shapes[area]) });
    path.classList.toggle('unknown', rent == null);
    path.classList.toggle('selected', area === state.area);
    path.style.fill = rent == null ? 'transparent' : `var(--bin-${cuts.filter(c => rent >= c).length})`;
    path.onpointermove = path.onpointerdown = event => {
      tip.replaceChildren(el('b', {}, areaName(area)), ...(rent == null ? [el('div', {}, TEXT.tooFew)]
        : [el('div', {}, TEXT.aWeek(money(rent))), el('div', {}, TEXT.inOneYear(signed(yearly(area))))]),
      ...(few(area) && rent != null ? [el('div', { className: 'muted' }, TEXT.fewBonds)] : []));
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
  drawLegend(cuts, areas.some(area => latest(area) == null));
}

function drawTable() {
  const rows = (inAuckland() ? [AUCKLAND, ...boards] : [COUNTRY, ...districts]).map(area => ({
    area, rent: latest(area), year: yearly(area),
    ...Object.fromEntries(Object.keys(SIZES).map(size => [`size${size}`, place(area).bedrooms?.[size]?.at(-1)])),
  })).sort((a, b) => {
    const p = a[state.sort], q = b[state.sort];
    if (p == null || q == null) return (p == null) - (q == null);
    return state.direction * (typeof p === 'string' ? p.localeCompare(q, 'en') : p - q);
  });
  $('#rows').replaceChildren(...rows.map(r => el('tr', {}, ...[
    areaName(r.area), money(r.rent), signed(r.year), ...Object.keys(SIZES).map(size => money(r[`size${size}`])),
  ].map(text => el('td', {}, text)))));
  $('#columns').replaceChildren(...Object.entries(TEXT.columns).map(([key, name]) => {
    const active = state.sort === key;
    const button = el('button', { type: 'button' }, name + (active ? (state.direction > 0 ? ' ▲' : ' ▼') : ''));
    button.onclick = () => {
      state.direction = active ? -state.direction : key === 'area' ? 1 : -1;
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
  const name = areaName(state.area);
  showArea(state.area, boards);
  $('#lead').textContent = latest(state.area) == null ? TEXT.noLead(name) : TEXT.lead(name, money(latest(state.area)), yearly(state.area));
  $('#ranks-heading').textContent = TEXT.ranksHeading(inAuckland());
  drawRent();
  drawBedrooms();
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
  [data, districtShapes, boardShapes] = await Promise.all(['data/rent.json', '../market/data/districts.json', '../market/data/boards.json'].map(
    path => loadJson(new URL(path, import.meta.url)),
  ));
  districts = Object.keys(districtShapes);
  boards = Object.keys(boardShapes);
  $('#latest').textContent = TEXT.month(monthDate(data.latest));
  setUpPicker(districts, boards, select);
  $('#ranking').replaceChildren(...Object.entries(TEXT.rankings).map(([key, name]) => new Option(name, key)));
  $('#ranking').onchange = event => { state.ranking = event.target.value; drawRanks(); };
  state.area = savedArea(area => area === COUNTRY || districts.includes(area) || boards.includes(area));
  draw();
  onWidthChange($('#level'), drawRent);
  onWidthChange($('#bedrooms'), drawBedrooms);
  onWidthChange($('#map'), drawMap);
});
