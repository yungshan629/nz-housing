import { AUCKLAND, CITIES, COUNTRY, REMOTE, areaName, savedArea, saveArea, setUpPicker, showArea } from '/shared/areas.js';
import { $, el, fileName, language, loadJson, onWidthChange, run, svg } from '/shared/dom.js';
import { drawLabels, fitMap, placeTip } from '/shared/map.js';
import { NATIONAL, councilLink } from './links.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const RANKED = 20;
const FEW_RESIDENTS = 500; // left out of the ranking: a handful of homes decides the share

const state = { area: COUNTRY, small: null, ranking: 'high', sort: 'share', direction: -1 };
let shares, districts, boards, districtShapes;
const files = new Map(); // address -> promise of its contents

const isBoard = () => boards.includes(state.area);
const district = () => (isBoard() ? AUCKLAND : state.area);
const isMapped = () => district() in TEXT.layers;
const inside = a => !isBoard() || a.board === state.area;
const percent = share => (share == null ? TEXT.noValue : share === 0 ? TEXT.none : `${share.toFixed(1)}%`);

function load(path) {
  if (!files.has(path)) {
    const file = loadJson(new URL(path, import.meta.url));
    file.catch(() => files.delete(path)); // so that another try can work
    files.set(path, file);
  }
  return files.get(path);
}

// What the page shows now: the district's small areas and their outlines, the place's flood map, one small area's detail.
let shown = {};

async function loadShown(area, small) {
  const whole = boards.includes(area) ? AUCKLAND : area;
  if (!(whole in TEXT.layers)) return {};
  const [{ areas, unmodelled }, { flood }, outlines, detail] = await Promise.all([
    load(`data/places/${fileName(whole)}.json`), load(`data/places/${fileName(area)}.json`),
    load(`../crime/data/shapes/${fileName(whole)}.json`), small && load(`data/detail/${fileName(whole)}/${small}.json`),
  ]);
  return { areas: areas.filter(a => outlines[a.code]?.length), unmodelled, flood, outlines, detail };
}

function smallTip(a) {
  const share = a.share == null ? TEXT.notModelled : a.share === 0 ? TEXT.tipNone : TEXT.tip(percent(a.share));
  return [el('b', {}, a.area), el('div', {}, a.board ?? areaName(district())), el('div', {}, share)];
}

function districtTip(name) {
  return [el('b', {}, areaName(name)), el('div', {}, TEXT.layers[name]?.short ?? TEXT.notHere)];
}

/** Outlines that can be pointed at and chosen, and the shapes drawn over them. */
function mapContent() {
  if (!isMapped()) {
    return {
      framed: Object.values(districtShapes),
      labels: CITIES.map(name => ({ name, outline: districtShapes[name] })),
      items: districts.map(name => ({
        outline: districtShapes[name], className: `${name in TEXT.layers ? 'mapped' : ''} ${name === state.area ? 'chosen' : ''}`,
        tip: () => districtTip(name), pick: () => select(name),
      })),
      layers: [],
    };
  }
  const { areas, outlines, flood, unmodelled, detail } = shown;
  const local = areas.filter(inside);
  const near = isBoard() ? local : local.filter(a => !REMOTE.includes(a.board) && a.pop >= 1000);
  const framed = near.length > 2 ? near : local;
  const items = areas.map(a => ({
    outline: outlines[a.code], className: a.code === state.small ? 'chosen' : '', tip: () => smallTip(a), pick: () => zoom(a.code),
  }));
  const layers = [[unmodelled ?? [], 'unmodelled'], [flood, detail ? 'flood faint' : 'flood']];
  if (detail) layers.push([detail.outline, 'ground'], [detail.flood, 'flood']);
  return {
    framed: detail ? [detail.outline] : framed.map(a => outlines[a.code]), items, layers,
    labels: (detail ? areas.filter(a => a.code !== state.small) : framed.toSorted((a, b) => b.pop - a.pop))
      .map(a => ({ name: a.area, outline: outlines[a.code] })),
  };
}

function drawMap() {
  const box = $('#map');
  const { framed, items, layers, labels } = mapContent();
  const width = box.clientWidth;
  const fit = fitMap(framed, width, natural => Math.min(620, Math.max(320, Math.min(width * 1.15, natural))), state.small ? 36 : 10);
  const name = areas => areas?.find(a => a.code === state.small)?.area;
  const map = svg('svg', {
    viewBox: `0 0 ${width} ${fit.height}`, height: fit.height, role: 'img',
    'aria-label': isMapped() ? TEXT.mapLabel(name(shown.areas) ?? areaName(state.area)) : TEXT.countryMapLabel,
  });
  const tip = el('div', { className: 'tip', hidden: true });
  for (const item of items) {
    const path = svg('path', { d: fit.path(item.outline), class: `place ${item.className}` });
    path.onpointermove = path.onpointerdown = event => {
      tip.replaceChildren(...item.tip());
      tip.hidden = false;
      placeTip(tip, event, box);
    };
    path.onpointerleave = () => { tip.hidden = true; };
    path.onclick = item.pick;
    map.append(path);
  }
  for (const [outline, className] of layers) map.append(svg('path', { d: fit.path(outline), class: className, 'pointer-events': 'none' }));
  if (state.small) map.append(svg('path', { d: fit.path(shown.detail.outline), class: 'chosen', 'pointer-events': 'none' }));
  drawLabels(map, labels, fit);
  box.replaceChildren(map, tip);
}

function drawLegend() {
  const entry = (color, opacity, label) => {
    const swatch = el('i');
    swatch.style.background = `color-mix(in srgb, ${color} ${opacity}%, transparent)`;
    return el('span', {}, swatch, label);
  };
  const entries = isMapped() ? [entry('var(--bar)', 65, TEXT.floodLegend)] : [entry('var(--bar)', 55, TEXT.mappedLegend), entry('transparent', 0, TEXT.linkLegend)];
  if (shown.unmodelled) entries.push(entry('var(--bar-all)', 40, TEXT.unmodelledLegend));
  $('#legend').replaceChildren(...entries);
}

function link(url, text) {
  return el('a', { href: url }, text);
}

/** What the layer means, and where to look up an address. */
function drawAbout() {
  const council = councilLink(district());
  const national = link(NATIONAL, TEXT.nationalMap);
  const rows = [];
  if (isMapped()) {
    const layer = TEXT.layers[district()];
    rows.push(el('p', {}, el('b', {}, TEXT.whatItShows), layer.detail));
  } else if (state.area !== COUNTRY) {
    rows.push(el('p', {}, TEXT.notHereLong(areaName(state.area))));
  }
  rows.push(el('p', {}, ...(council ? [TEXT.checkAddress, link(council.url, council.name), TEXT.or, national, TEXT.stop] : [TEXT.checkNational, national, TEXT.stop])));
  $('#about').replaceChildren(...rows);
}

function rankButton(name, className, pressed, pick, ...cells) {
  const button = el('button', { type: 'button', className }, el('span', {}, name), ...cells);
  button.setAttribute('aria-pressed', pressed);
  button.onclick = pick;
  return button;
}

function drawRanks() {
  $('#ranking').hidden = !isMapped();
  $('#ranks-note').textContent = isMapped() ? TEXT.ranksNote : TEXT.layersNote;
  if (!isMapped()) {
    $('#ranks').replaceChildren(...Object.entries(TEXT.layers).map(([name, layer]) => (
      rankButton(areaName(name), 'layer', false, () => select(name), el('span', {}, layer.short)))));
    return;
  }
  let rows = shown.areas.filter(a => inside(a) && a.share != null && a.pop >= FEW_RESIDENTS).sort((a, b) => b.share - a.share);
  const longest = Math.max(rows[0]?.share ?? 0, 1);
  if (state.ranking === 'low') rows.reverse();
  if (state.ranking !== 'all') rows = rows.slice(0, RANKED);
  $('#ranks').replaceChildren(...rows.map(a => {
    const bar = el('i');
    bar.style.width = `${(a.share / longest) * 100}%`;
    return rankButton(a.area, '', a.code === state.small, () => zoom(a.code === state.small ? null : a.code), bar, el('span', {}, percent(a.share)));
  }));
}

function drawTable() {
  $('#table-section').hidden = !isMapped();
  if (!isMapped()) return;
  const value = a => (state.sort === 'place' ? a.board ?? areaName(district()) : a[state.sort]);
  const rows = shown.areas.filter(inside).sort((a, b) => {
    const p = value(a), q = value(b);
    if (p == null || q == null) return (p == null) - (q == null);
    return state.direction * (typeof p === 'string' ? p.localeCompare(q) : p - q);
  });
  $('#rows').replaceChildren(...rows.map(a => el('tr', {}, ...[
    a.area, a.board ?? areaName(district()), percent(a.share), a.pop.toLocaleString(),
  ].map(text => el('td', {}, text)))));
  $('#columns').replaceChildren(...Object.entries(TEXT.columns).map(([key, name]) => {
    const active = state.sort === key;
    const button = el('button', { type: 'button' }, name + (active ? (state.direction > 0 ? ' ▲' : ' ▼') : ''));
    button.onclick = () => {
      state.direction = active ? -state.direction : key === 'share' || key === 'pop' ? -1 : 1;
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
  const small = shown.areas?.find(a => a.code === state.small);
  showArea(state.area, boards);
  $('#lead').textContent = isMapped() ? TEXT.lead(name, percent(shares[state.area])) : TEXT.countryLead(Object.keys(TEXT.layers).length);
  $('#map-heading').textContent = isMapped() ? TEXT.mapHeading(small?.area ?? name) : TEXT.countryMapHeading;
  $('#map-note').textContent = small ? smallTip(small).at(-1).textContent : isMapped() ? TEXT.mapNote : TEXT.countryMapNote;
  $('#zoom-out').hidden = !small;
  $('#zoom-out').textContent = TEXT.zoomOut(name);
  $('#ranks-heading').textContent = isMapped() ? TEXT.ranksHeading(name) : TEXT.layersHeading;
  drawMap();
  drawLegend();
  drawAbout();
  drawRanks();
  drawTable();
}

let latestChoice;

/** Waits for the files, unless the visitor has chosen something else by then. */
async function show(area, small = null) {
  const choice = latestChoice = {};
  $('#area').value = area;
  const loaded = await loadShown(area, small);
  if (choice !== latestChoice) return;
  shown = loaded;
  Object.assign(state, { area, small });
  saveArea(area);
  draw();
}

const select = area => run(() => show(area));
const zoom = small => run(() => show(state.area, small));

run(async () => {
  let placeData;
  [shares, placeData, districtShapes] = await Promise.all(
    ['data/shares.json', '../crime/data/places.json', '../market/data/districts.json'].map(load),
  );
  districts = placeData.districts.map(place => place.area);
  boards = placeData.boards.map(place => place.area);
  setUpPicker(districts, boards, select);
  $('#zoom-out').onclick = () => zoom(null);
  $('#ranking').replaceChildren(...Object.entries(TEXT.rankings).map(([key, name]) => new Option(name, key)));
  $('#ranking').onchange = event => { state.ranking = event.target.value; drawRanks(); };
  await show(savedArea(area => area === COUNTRY || districts.includes(area) || boards.includes(area)));
  onWidthChange($('#map'), drawMap);
});
