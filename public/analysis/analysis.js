import { AUCKLAND, CITIES, COUNTRY, areaName, savedArea, saveArea, setUpPicker, showArea } from '/shared/areas.js';
import { drawChanges, drawLines, monthDate } from '/shared/charts.js';
import { $, el, language, loadJson, onWidthChange, run, svg } from '/shared/dom.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const FEW = 300; // sales or new bonds in a year; below this the figures jump around
const QUARTER = 3; // months between the rent figures
const YEARS = 5; // for comparing rents and prices with the past
const GUIDES = [2, 3, 4, 5, 6]; // a year's rent as a percentage of the price

const state = { area: COUNTRY, sort: 'share', direction: 1 };
let market, rents, rates, districts, boards;

const money = x => (x == null ? TEXT.noValue : `$${Math.round(x).toLocaleString('en-NZ')}`);
const percent = (x, digits = 1) => (x == null ? TEXT.noValue : `${x.toFixed(digits)}%`);
const signed = (x, digits = 1) => (x == null ? TEXT.noValue : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(digits)}%`);
const growth = (now, before) => (now == null || before == null ? null : (now / before - 1) * 100);
const monthsBetween = (from, to) => (monthDate(to).getUTCFullYear() - monthDate(from).getUTCFullYear()) * 12 + monthDate(to).getUTCMonth() - monthDate(from).getUTCMonth();
const inAuckland = () => state.area === AUCKLAND || boards.includes(state.area);

/** Yearly price change and interest rates for the same months. */
function drawRates() {
  const { first, values: ocr } = rates.ocrHistory;
  const index = market.areas[COUNTRY].index, start = monthsBetween(market.first, first);
  const changes = index.slice(start).map((now, i) => growth(now, index[start + i - 12]));
  const base = ocr.slice(0, changes.length);
  const loans = Array(monthsBetween(first, rates.first)).fill(null).concat(rates.loans.values.oneYear).slice(0, changes.length);
  const month = i => TEXT.month(monthDate(first, i));
  const tip = i => [
    el('b', {}, month(i)), el('div', {}, `${TEXT.priceChange}: ${signed(changes[i])}`),
    el('div', {}, `${TEXT.ocr}: ${percent(base[i], 2)}`),
    ...(loans[i] == null ? [] : [el('div', {}, `${TEXT.oneYear}: ${percent(loans[i], 2)}`)]),
  ];
  const at = i => ({ month: month(i), change: Math.abs(changes[i]).toFixed(1), ocr: percent(base[i], 2) });
  const top = Math.max(...base);
  $('#rates-detail').textContent = TEXT.ratesDetail(
    at(changes.indexOf(Math.max(...changes))), at(changes.indexOf(Math.min(...changes))),
    percent(top, 2), percent(Math.min(...base.slice(base.lastIndexOf(top))), 2), month(changes.length - 1), signed(changes.at(-1)),
  );
  const options = { first, right: language === 'en' ? 128 : 118, yearStep: $('#prices').clientWidth < 500 ? 2 : 1, tip };
  drawChanges($('#prices'), { ...options, axis: v => signed(v, 0), label: TEXT.pricesLabel, values: changes, end: signed(changes.at(-1)) });
  drawLines($('#rates'), {
    ...options, axis: v => percent(v, v % 1 ? 1 : 0), label: TEXT.ratesLabel,
    series: [
      { colour: 'ocr', values: base, end: `${TEXT.ocr} ${percent(base.at(-1), 2)}` },
      { colour: 'oneYear', values: loans, end: `${TEXT.oneYear} ${percent(loans.at(-1), 2)}` },
    ],
  });
}

/** Price, rent and a year's rent as a share of the price, now or some years ago. */
function compare(area, yearsAgo = 0) {
  const price = market.areas[area]?.median.at(-1 - yearsAgo * 12), rent = rents.areas[area]?.rent.at(-1 - yearsAgo * 4);
  return { area, price, rent, share: price && rent ? (rent * 52 / price) * 100 : null };
}
const few = area => market.areas[area].sales.at(-1) < FEW || rents.areas[area].bonds < FEW;
const shown = () => (inAuckland() ? [AUCKLAND, ...boards] : districts);

function drawScatter() {
  const box = $('#scatter'), width = box.clientWidth, height = 380;
  const left = 56, right = 12, top = 14, bottom = 44;
  const points = shown().map(area => compare(area)).filter(p => p.share != null);
  const chosen = points.find(p => p.area === state.area);
  const scale = (values, step, from, to) => {
    const low = Math.floor(Math.min(...values) / step) * step, high = Math.ceil(Math.max(...values) / step) * step;
    const place = v => from + ((v - low) / (high - low)) * (to - from);
    return Object.assign(place, { low, high, ticks: Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step) });
  };
  const x = scale(points.map(p => p.rent), 100, left, width - right);
  const y = scale(points.map(p => p.price), 250000, height - bottom, top);
  const chart = svg('svg', { viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': TEXT.scatterLabel });
  const text = (content, attributes) => {
    const node = svg('text', attributes);
    node.textContent = content;
    chart.append(node);
    return node;
  };
  for (const v of y.ticks) {
    chart.append(svg('line', { class: 'grid', x1: left, x2: width - right, y1: y(v), y2: y(v) }));
    text(TEXT.price(v), { x: left - 8, y: y(v) + 4, 'text-anchor': 'end' });
  }
  for (const v of x.ticks) text(`$${v}`, { x: x(v), y: height - bottom + 18, 'text-anchor': v === x.high ? 'end' : 'middle' });
  text(TEXT.rentAxis, { x: (left + width - right) / 2, y: height - 6, 'text-anchor': 'middle' });

  const taken = []; // where text already is
  // Along each guide, a year's rent is the same share of the price.
  for (const share of GUIDES) {
    const price = rent => rent * 52 * 100 / share, rent = value => value * share / 100 / 52;
    const from = Math.max(x.low, rent(y.low)), to = Math.min(x.high, rent(y.high));
    if (to - from < (x.high - x.low) / 5) continue;
    chart.append(svg('line', { class: 'guide', x1: x(from), y1: y(price(from)), x2: x(to), y2: y(price(to)) }));
    const end = to === x.high ? { x: x(to) - 4, y: y(price(to)) - 8 } : { x: x(to) - 22, y: y(price(to)) + 12 };
    text(`${share}%`, { ...end, 'text-anchor': 'end' });
    taken.push({ from: end.x - 22, to: end.x, y: end.y - 4 });
  }

  const tip = el('div', { className: 'tip', hidden: true });
  const describe = p => [
    el('b', {}, areaName(p.area)), el('div', {}, `${TEXT.medianPrice}: ${money(p.price)}`), el('div', {}, `${TEXT.weeklyRent}: ${money(p.rent)}`),
    el('div', {}, `${TEXT.share}: ${percent(p.share)}`), ...(few(p.area) ? [el('div', { className: 'muted' }, TEXT.few)] : []),
  ];
  for (const p of [...points.filter(p => p !== chosen), ...(chosen ? [chosen] : [])]) {
    const dot = svg('circle', { cx: x(p.rent), cy: y(p.price), r: p === chosen ? 8 : 6 });
    dot.classList.toggle('few', few(p.area));
    dot.classList.toggle('selected', p === chosen);
    dot.onpointerenter = dot.onpointerdown = () => {
      tip.replaceChildren(...describe(p));
      tip.hidden = false;
      tip.style.left = `${Math.max(0, x(p.rent) + 14 + tip.offsetWidth > width ? x(p.rent) - tip.offsetWidth - 14 : x(p.rent) + 14)}px`;
      tip.style.top = `${Math.min(y(p.price), height - tip.offsetHeight)}px`;
    };
    dot.onpointerleave = () => { tip.hidden = true; };
    dot.onclick = () => select(p === chosen ? (boards.includes(p.area) ? AUCKLAND : COUNTRY) : p.area);
    chart.append(dot);
  }
  box.replaceChildren(chart, tip);

  // Name the chosen area first, then any others that fit without covering a name or a dot.
  const named = inAuckland() ? points : points.filter(p => CITIES.includes(p.area));
  for (const p of [...(chosen ? [chosen] : []), ...named.filter(p => p !== chosen)]) {
    const label = text(areaName(p.area), { class: p === chosen ? 'name chosen' : 'name' });
    const length = label.getComputedTextLength(), cx = x(p.rent), cy = y(p.price);
    const spots = [[cx + 11, cy], [cx - 11 - length, cy], [cx - length / 2, cy - 16], [cx - length / 2, cy + 16]]
      .map(([from, middle]) => ({ from, to: from + length, y: middle }))
      .filter(s => s.from > left && s.to < width - right && s.y < height - bottom - 6 && s.y > top);
    const free = s => !taken.some(t => s.from < t.to && s.to > t.from && Math.abs(t.y - s.y) < 14);
    const clear = s => !points.some(q => q !== p && x(q.rent) > s.from - 6 && x(q.rent) < s.to + 6 && Math.abs(y(q.price) - s.y) < 12);
    const spot = spots.find(s => free(s) && clear(s)) ?? (p === chosen ? spots[0] : null);
    if (!spot) { label.remove(); continue; }
    label.setAttribute('x', spot.from);
    label.setAttribute('y', spot.y + 4);
    taken.push(spot);
  }
}

/** Price and rent since the first quarter that has both, with that quarter as 100. */
function drawGrowth() {
  const box = $('#growth'), name = areaName(state.area);
  const all = rents.areas[state.area]?.rent ?? [], offset = monthsBetween(market.first, rents.first);
  const price = all.map((_, i) => market.areas[state.area].median[offset + i * QUARTER] ?? null);
  const start = all.findIndex((v, i) => v != null && price[i] != null);
  $('#growth-heading').textContent = TEXT.growthHeading(name);
  if (start < 0 || all.at(-1) == null || price.at(-1) == null) {
    box.replaceChildren(el('p', { className: 'muted' }, TEXT.noData));
    return;
  }
  const first = monthDate(rents.first, start * QUARTER).toISOString().slice(0, 7);
  const index = values => values.slice(start).map(v => (v == null ? null : (v / values[start]) * 100));
  const series = [{ colour: 'main', name: TEXT.priceLine, values: index(price) }, { colour: 'floating', name: TEXT.rentLine, values: index(all) }];
  drawLines(box, {
    first, every: QUARTER, yearStep: 2, right: 92, axis: v => signed(v - 100, 0), label: TEXT.growthLabel(name),
    series: series.map(s => ({ ...s, end: `${s.name} ${signed(s.values.at(-1) - 100, 0)}` })),
    tip: i => [el('b', {}, TEXT.yearTo(TEXT.month(monthDate(first, i * QUARTER)))),
      ...[[TEXT.medianPrice, price], [TEXT.averageRent, all]].map(([label, values]) => el('div', {}, `${label}: ${money(values[start + i])}`))],
  });
}

function drawTable() {
  const rows = [COUNTRY, ...districts, ...boards].map(area => ({ ...compare(area), before: compare(area, YEARS).share })).sort((a, b) => {
    const p = a[state.sort], q = b[state.sort];
    if (p == null || q == null) return (p == null) - (q == null);
    return state.direction * (typeof p === 'string' ? p.localeCompare(q, 'en') : p - q);
  });
  $('#rows').replaceChildren(...rows.map(r => el('tr', {}, ...[
    areaName(r.area) + (r.share != null && few(r.area) ? ' *' : ''), money(r.price), money(r.rent), percent(r.share), percent(r.before),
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

function describeArea() {
  const now = compare(state.area), before = compare(state.area, YEARS);
  $('#area-detail').textContent = now.share == null ? TEXT.noArea(areaName(state.area))
    : TEXT.areaDetail(areaName(state.area), percent(now.share), before.share == null ? null
      : { rent: signed(growth(now.rent, before.rent), 0), price: signed(growth(now.price, before.price), 0) });
}

function draw() {
  showArea(state.area, boards);
  describeArea();
  drawScatter();
  drawGrowth();
}

function select(area) {
  state.area = area;
  saveArea(area);
  draw();
}

run(async () => {
  [market, rates, rents] = await Promise.all(['../market/data/market.json', '../market/data/rates.json', '../rent/data/rent.json'].map(
    path => loadJson(new URL(path, import.meta.url)),
  ));
  const known = Object.keys(market.areas).filter(area => area !== COUNTRY);
  boards = known.filter(area => market.areas[area].board);
  districts = known.filter(area => !market.areas[area].board);
  setUpPicker(districts, boards, select);
  state.area = savedArea(area => area === COUNTRY || known.includes(area));
  drawRates();
  draw();
  drawTable();
  onWidthChange($('#prices'), drawRates);
  onWidthChange($('#scatter'), drawScatter);
  onWidthChange($('#growth'), drawGrowth);
});
