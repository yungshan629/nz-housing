import { AUCKLAND, CITIES, COUNTRY, areaName, savedArea, saveArea, setUpPicker, showArea } from '/shared/areas.js';
import { $, el, language, loadJson, onWidthChange, run, svg } from '/shared/dom.js';
import { drawLabels, fitMap, placeTip } from '/shared/map.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const KINDS = TEXT.kinds;
const REMOTE = ['Great Barrier', 'Rodney', 'Franklin']; // left out when framing the map of Auckland
const MIN_RESIDENTS = 1000;
const FEW_CASES = 50; // below this, a rate can move a lot from one year to the next
const RANKED = 20;
const MAX_ROWS = 500;

const state = { kind: 'burglary', area: COUNTRY, ranking: 'most', search: '', sort: 'burglary', direction: 1 };
let places, areas, districts, boards, districtShapes;
const smallShapes = new Map(); // district -> outlines of its small areas, loaded when first needed

const rate = x => (x == null ? TEXT.noValue : x.toFixed(1));
const percent = x => (x == null ? TEXT.noValue : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x)}%`);
const isBoard = () => boards.includes(state.area);
const district = () => (isBoard() ? AUCKLAND : state.area);
const inAuckland = () => district() === AUCKLAND;
const inside = a => (isBoard() ? a.board === state.area : a.district === state.area);

function changeText(change) {
  return el('span', { className: change < 0 ? 'down' : change > 0 ? 'up' : '' }, percent(change));
}

/** Quintile limits of some places' rates, rounded to the nearest half. */
function limits(rows) {
  const rates = rows.map(a => a[state.kind].rate).filter(r => r != null).sort((a, b) => a - b);
  return [0.2, 0.4, 0.6, 0.8].map(p => Math.round(rates[Math.floor(p * rates.length)] * 2) / 2);
}

function period(latest, yearsAgo) {
  const [year, month] = latest.split('-').map(Number);
  const monthsBack = offset => new Date(Date.UTC(year - yearsAgo, month - 1 - offset));
  return TEXT.period(monthsBack(11), monthsBack(0));
}

function drawKinds() {
  const place = places.get(state.area);
  for (const button of document.querySelectorAll('#kinds button')) {
    const { kind } = button.dataset;
    const { rate: r, change } = place[kind];
    button.replaceChildren(el('span', {}, KINDS[kind]), el('b', {}, rate(r)),
      el('span', { className: 'muted' }, ...(change == null ? [TEXT.perThousandOnly] : [TEXT.perThousand, changeText(change), TEXT.sinceThreeYears])));
    button.setAttribute('aria-pressed', kind === state.kind);
  }
}

function drawLegend(cuts, hasUnknown) {
  const labels = [TEXT.below(cuts[0]), ...[0, 1, 2].map(i => TEXT.between(cuts[i], cuts[i + 1])), TEXT.above(cuts[3])];
  const entry = (color, label) => {
    const swatch = el('i');
    swatch.style.background = color;
    return el('span', {}, swatch, label);
  };
  $('#legend').replaceChildren(...labels.map((l, i) => entry(`var(--bin-${i})`, l)), ...(hasUnknown ? [entry('transparent', TEXT.tooFew)] : []));
}

function smallAreaTip(area) {
  const { n, rate: r } = area[state.kind];
  const residents = area.pop.toLocaleString();
  let detail = TEXT.tipNoRate(residents, n);
  if (r != null) {
    // Approximate 95% range for a count, widened when there are very few cases.
    const spread = 1.96 * Math.sqrt(n);
    const perYear = count => ((Math.max(0, count) / 2 / area.pop) * 1000).toFixed(1);
    detail = TEXT.tip(KINDS[state.kind], rate(r), perYear(n - spread), perYear(n + spread + (n < 5 ? 3 : 0)), n, residents);
  }
  return [el('b', {}, area.area + (area.commercial ? TEXT.commercial : '')), el('div', {}, area.board ?? areaName(area.district)), el('div', {}, detail)];
}

function districtTip(name) {
  const place = places.get(name), { n, rate: r } = place[state.kind];
  return [el('b', {}, areaName(name)), el('div', {}, TEXT.districtTip(KINDS[state.kind], rate(r), n, place.pop.toLocaleString()))];
}

/** What the map shows: districts for the whole country, otherwise the small areas of one district. */
function mapContent() {
  if (state.area === COUNTRY) {
    const rows = districts.map(name => places.get(name));
    return {
      cuts: limits(rows), framed: Object.values(districtShapes),
      labels: CITIES.map(name => ({ name, outline: districtShapes[name] })),
      items: rows.map(row => ({
        rate: row[state.kind].rate, outline: districtShapes[row.area], tip: () => districtTip(row.area), pick: () => select(row.area),
      })),
    };
  }
  const shapes = smallShapes.get(district());
  const local = areas.filter(a => a.district === district());
  const lived = local.filter(a => a.pop >= MIN_RESIDENTS && (isBoard() ? inside(a) : !REMOTE.includes(a.board)));
  const framed = lived.length > 2 ? lived : local.filter(inside);
  return {
    cuts: limits(areas), framed: framed.map(a => shapes[a.code]),
    labels: state.area === AUCKLAND ? [] : framed.toSorted((a, b) => b.pop - a.pop).map(a => ({ name: a.area, outline: shapes[a.code] })),
    items: local.map(a => ({ rate: a[state.kind].rate, outline: shapes[a.code], tip: () => smallAreaTip(a), faded: !inside(a) })),
  };
}

function drawMap() {
  const box = $('#map');
  const { cuts, framed, labels, items } = mapContent();
  const width = box.clientWidth;
  const fit = fitMap(framed, width, natural => Math.min(620, Math.max(320, Math.min(width * 1.15, natural))));
  const { height, path: outline } = fit;
  const map = svg('svg', {
    viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': TEXT.mapLabel(areaName(state.area), KINDS[state.kind]),
  });
  const tip = el('div', { className: 'tip', hidden: true });
  for (const item of items) {
    const path = svg('path', { d: outline(item.outline) });
    path.classList.toggle('unknown', item.rate == null);
    path.style.fill = item.rate == null ? 'transparent' : `var(--bin-${cuts.filter(c => item.rate >= c).length})`;
    path.style.opacity = item.faded ? 0.25 : 1;
    path.onpointermove = path.onpointerdown = event => {
      tip.replaceChildren(...item.tip());
      tip.hidden = false;
      placeTip(tip, event, box);
    };
    path.onpointerleave = () => { tip.hidden = true; };
    if (item.pick) {
      path.classList.add('pick');
      path.onclick = item.pick;
    }
    map.append(path);
  }
  drawLabels(map, labels, fit);
  box.replaceChildren(map, tip);
  drawLegend(cuts, items.some(item => item.rate == null));
}

/** The places to list: every local board in Auckland, otherwise the districts the visitor asked for. */
function ranked() {
  const value = place => place[state.kind].rate;
  let rows = (inAuckland() ? [AUCKLAND, ...boards] : districts).map(name => places.get(name));
  if (!inAuckland()) {
    if (state.ranking === 'most') rows.sort((a, b) => b.pop - a.pop);
    if (state.ranking === 'low') rows.sort((a, b) => value(a) - value(b));
    if (state.ranking === 'high') rows.sort((a, b) => value(b) - value(a));
    if (state.ranking !== 'all') rows = rows.slice(0, RANKED);
    if (state.area !== COUNTRY && !rows.some(r => r.area === state.area)) rows.push(places.get(state.area));
    rows.push(places.get(COUNTRY));
  }
  return rows.sort((a, b) => value(a) - value(b));
}

function drawRanks() {
  const rows = ranked(), whole = inAuckland() ? AUCKLAND : COUNTRY;
  // Great Barrier has about 1,200 residents, so its rate must not set the scale.
  const longest = Math.max(...rows.filter(r => r.area !== 'Great Barrier').map(r => r[state.kind].rate));
  const focused = document.activeElement?.closest('#ranks button')?.dataset.area;
  $('#ranking').hidden = inAuckland();
  $('#ranks').replaceChildren(...rows.map(row => {
    const { n, rate: r, change } = row[state.kind];
    const bar = el('i');
    bar.style.width = `${Math.min(100, (r / longest) * 100)}%`;
    const button = el('button', { type: 'button', className: row.area === whole ? 'all' : '' },
      el('span', {}, areaName(row.area) + (n < FEW_CASES ? ' *' : '')), bar, el('span', {}, rate(r)), changeText(change));
    button.dataset.area = row.area;
    button.setAttribute('aria-pressed', row.area === state.area);
    button.onclick = () => select(row.area === state.area ? (isBoard() ? AUCKLAND : COUNTRY) : row.area);
    return button;
  }));
  if (focused) document.querySelector(`#ranks [data-area="${CSS.escape(focused)}"]`)?.focus({ preventScroll: true });
}

function drawTable() {
  const value = area => (KINDS[state.sort] ? area[state.sort].rate : state.sort === 'place' ? area.board ?? area.district : area[state.sort]);
  const search = state.search.trim().toLowerCase();
  const rows = areas
    .filter(a => (search ? a.area.toLowerCase().includes(search) : inside(a)))
    .sort((a, b) => {
      const p = value(a), q = value(b);
      if (p == null || q == null) return (p == null) - (q == null);
      return state.direction * (typeof p === 'string' ? p.localeCompare(q) : p - q);
    });
  $('#rows').replaceChildren(...rows.slice(0, MAX_ROWS).map(a => el('tr', {}, ...[
    a.area + (a.commercial ? TEXT.commercialMark : ''), a.board ?? areaName(a.district),
    ...Object.keys(KINDS).map(k => rate(a[k].rate)), a.pop.toLocaleString(),
  ].map(text => el('td', {}, text)))));
  $('#table-note').textContent = rows.length > MAX_ROWS ? TEXT.tooMany(MAX_ROWS, rows.length)
    : rows.length ? '' : search ? TEXT.notFound : TEXT.chooseFirst;
  $('#table').hidden = !rows.length;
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
  const name = areaName(state.area);
  showArea(state.area, boards);
  $('#lead').textContent = TEXT.lead(name, rate(places.get(state.area).burglary.rate), state.area === COUNTRY ? null : rate(places.get(COUNTRY).burglary.rate));
  $('#map-heading').textContent = TEXT.mapHeading(name, KINDS[state.kind]);
  $('#map-note').textContent = state.area === COUNTRY ? TEXT.countryMap : TEXT.smallAreaMap;
  $('#ranks-heading').textContent = TEXT.ranksHeading(KINDS[state.kind], inAuckland());
  drawKinds();
  drawMap();
  drawRanks();
  drawTable();
}

async function loadShapes(name) {
  if (name === COUNTRY || smallShapes.has(name)) return;
  const file = name.normalize('NFD').replace(/\p{M}/gu, ''); // file names have no macrons
  smallShapes.set(name, await loadJson(new URL(`data/shapes/${encodeURIComponent(file)}.json`, import.meta.url)));
}

let latestChoice;

/** Waits for the area's outlines, unless the visitor has chosen another area by then. */
async function show(area) {
  latestChoice = area;
  $('#area').value = area;
  await loadShapes(boards.includes(area) ? AUCKLAND : area);
  if (area !== latestChoice) return;
  Object.assign(state, { area, search: '' });
  $('#search').value = '';
  saveArea(area);
  draw();
}

const select = area => run(() => show(area));

run(async () => {
  let placeData;
  [placeData, areas, districtShapes] = await Promise.all(
    ['data/places.json', 'data/areas.json', '../market/data/districts.json'].map(path => loadJson(new URL(path, import.meta.url))),
  );
  places = new Map([placeData.country, ...placeData.districts, ...placeData.boards].map(place => [place.area, place]));
  districts = placeData.districts.map(place => place.area);
  boards = placeData.boards.map(place => place.area);
  $('[data-period=now]').textContent = period(placeData.latest, 0);
  $('[data-period=before]').textContent = period(placeData.latest, 3);

  setUpPicker(districts, boards, select);
  $('#ranking').replaceChildren(...Object.entries(TEXT.rankings).map(([key, name]) => new Option(name, key)));
  $('#ranking').onchange = event => { state.ranking = event.target.value; drawRanks(); };
  $('#search').oninput = event => { state.search = event.target.value; drawTable(); };
  $('#kinds').replaceChildren(...Object.keys(KINDS).map(kind => {
    const button = el('button', { type: 'button' });
    button.dataset.kind = kind;
    button.onclick = () => { Object.assign(state, { kind, sort: kind, direction: 1 }); draw(); };
    return button;
  }));
  await show(savedArea(area => places.has(area)));
  onWidthChange($('#map'), drawMap);
});
