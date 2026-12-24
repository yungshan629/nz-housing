import { drawLines, monthDate } from '/shared/charts.js';
import { $, el, extent, language, onWidthChange, run } from '/shared/dom.js';
import * as L from '/homes/leaflet/leaflet-src.esm.js';
import { createScorer } from '/homes/score.js';
import { FEW, byQuarter, bySuburb, mergeSales, monthsBefore, quantile, readSales, summarise, toCsv } from './data.js';
import { exampleSales } from './example.js';
import { clearSales, loadSales, saveSales } from './store.js';
import { STRINGS } from './strings.js';

const TEXT = STRINGS[language];
const RECENT = 100; // sales listed
const MOST_BEDROOMS = 5; // the last choice means this many or more
const AT_ONCE = 8; // addresses looked up side by side
const COLOURS = ['#cce3fd', '#9dc8f7', '#519ced', '#2370cd', '#0e3d7e']; // the same in dark mode, because the map tiles are light

/** `sales` is null until the visitor loads a file. A sale is { address, suburb, city, date, price, … }; `looked` marks one whose address was looked up. */
const state = { sales: null, city: '', suburb: '', months: 12, bedrooms: '', sort: 'count', ascending: false };
let map, dots;

const examples = exampleSales(TEXT.exampleCity);
const shown = () => state.sales ?? examples;
const money = value => `$${Math.round(value).toLocaleString('en-NZ')}`;
const short = value => (value >= 1e6 ? `$${+(value / 1e6).toFixed(2)}M` : `$${Math.round(value / 1e3)}k`);
const area = value => (value ? `${Math.round(value).toLocaleString('en-NZ')} m²` : '–');

const { findAddress } = createScorer(async path => {
  const response = await fetch(`/${path}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
});

/** The groups in the chosen city, period and size. `everyPeriod` ignores the period. */
function chosenGroups(everyPeriod = false) {
  const { city, months, bedrooms } = state;
  const newest = extentOfDates(shown()).at(1);
  const from = months && !everyPeriod && newest ? monthsBefore(newest, months) : '';
  const fits = sale => sale.date > from
    && (bedrooms === '' || (Number(bedrooms) === MOST_BEDROOMS ? sale.bedrooms >= MOST_BEDROOMS : sale.bedrooms === Number(bedrooms)));
  return bySuburb(shown()).filter(group => !city || group.city === city)
    .map(group => ({ ...group, sales: group.sales.filter(fits) })).filter(group => group.sales.length);
}

function extentOfDates(sales) {
  return sales.reduce(([first, last], { date }) => [date < first ? date : first, date > last ? date : last], ['9999', '']);
}

const salesOf = groups => groups.filter(group => !state.suburb || group.key === state.suburb).flatMap(group => group.sales);

function drawChoices() {
  const groups = bySuburb(shown());
  const cities = [...new Set(groups.map(group => group.city).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (!cities.includes(state.city)) state.city = '';
  const suburbs = groups.filter(group => !state.city || group.city === state.city).sort((a, b) => a.suburb.localeCompare(b.suburb));
  if (!suburbs.some(group => group.key === state.suburb)) state.suburb = '';
  $('#city').replaceChildren(new Option(TEXT.allCities, ''), ...cities.map(city => new Option(city, city)));
  $('#suburb').replaceChildren(new Option(TEXT.allSuburbs, ''), ...suburbs.map(({ key, suburb, city }) => (
    new Option([suburb || TEXT.unknown, !state.city && city].filter(Boolean).join(', '), key))));
  $('#city').value = state.city;
  $('#suburb').value = state.suburb;
}

function drawTiles(sales) {
  const tile = (label, value, note = '') => el('div', {}, el('span', {}, label), el('b', {}, value), el('span', { className: 'muted' }, note));
  const all = summarise(sales);
  $('#none').hidden = Boolean(all);
  if (!all) { $('#tiles').replaceChildren(); return; }
  const [first, last] = extentOfDates(sales);
  $('#tiles').replaceChildren(
    tile(TEXT.median, money(all.median), all.count < FEW ? TEXT.few : ''),
    tile(TEXT.sales, all.count.toLocaleString('en-NZ'), TEXT.span(TEXT.day(first), TEXT.day(last))),
    tile(TEXT.middle, `${short(all.low)} – ${short(all.high)}`),
    ...(all.perMetre ? [tile(TEXT.perMetre, money(all.perMetre), TEXT.withFloor(all.perMetreCount))] : []),
  );
}

function drawChart() {
  const { first, quarters } = byQuarter(salesOf(chosenGroups(true)));
  const medians = quarters.map(quarter => quarter.median), known = medians.filter(value => value != null);
  const [low, high] = extent(known);
  if (known.length < 2 || low === high) {
    $('#chart').replaceChildren(el('p', { className: 'muted' }, TEXT.noChart));
    return;
  }
  drawLines($('#chart'), {
    first, every: 3, yearStep: quarters.length > 40 ? 5 : 1, right: 64, axis: short, label: TEXT.chart,
    series: [{ colour: 'ocr', values: medians, end: short(known.at(-1)) }],
    tip: i => [el('b', {}, TEXT.quarter(monthDate(first, i * 3))), el('div', {}, medians[i] == null ? TEXT.tooFew : money(medians[i])), el('div', {}, TEXT.inQuarter(quarters[i].count))],
  });
}

function drawSuburbs(groups) {
  const rows = groups.map(group => ({ ...group, ...summarise(group.sales) }));
  const value = row => ({ middle: row.high - row.low, perMetre: row.perMetre ?? -1 }[state.sort] ?? row[state.sort]);
  const direction = state.ascending ? 1 : -1;
  // A price from a few sales says little, so those suburbs come last when sorting by price.
  const unsure = row => (['median', 'middle', 'perMetre'].includes(state.sort) && row.count < FEW ? 1 : 0);
  rows.sort((a, b) => unsure(a) - unsure(b)
    || direction * (typeof value(a) === 'string' ? value(a).localeCompare(value(b)) : value(a) - value(b)));
  const highest = Math.max(...rows.map(row => row.high));

  const heading = el('tr', {}, ...Object.entries(TEXT.columns).map(([name, label]) => {
    const button = el('button', { type: 'button' }, `${label}${state.sort === name ? (state.ascending ? ' ▲' : ' ▼') : ''}`);
    button.onclick = () => {
      state.ascending = state.sort === name ? !state.ascending : ['suburb', 'city'].includes(name);
      state.sort = name;
      drawSuburbs(chosenGroups());
      $(`#suburbs th[data-name="${name}"] button`).focus();
    };
    const cell = el('th', { scope: 'col' }, button);
    cell.dataset.name = name;
    if (state.sort === name) cell.setAttribute('aria-sort', state.ascending ? 'ascending' : 'descending');
    return cell;
  }));
  $('#suburbs').replaceChildren(el('thead', {}, heading), el('tbody', {}, ...rows.map(row => {
    const bar = el('i'), middle = el('b');
    bar.style.left = `${(row.low / highest) * 100}%`;
    bar.style.width = `${((row.high - row.low) / highest) * 100}%`;
    middle.style.left = `${(row.median / highest) * 100}%`;
    const name = el('button', { type: 'button' }, row.suburb || TEXT.unknown);
    name.setAttribute('aria-pressed', row.key === state.suburb);
    const line = el('tr', { className: row.key === state.suburb ? 'chosen' : '' },
      el('td', {}, name), el('td', {}, row.city || '–'),
      el('td', {}, ...(row.count < FEW ? [el('span', { className: 'few', title: TEXT.few }, TEXT.fewTag), ' '] : []), row.count.toLocaleString('en-NZ')),
      el('td', {}, money(row.median)), el('td', {}, `${short(row.low)} – ${short(row.high)}`, el('span', { className: 'range' }, bar, middle)),
      el('td', {}, row.perMetre ? money(row.perMetre) : '–'), el('td', {}, TEXT.day(row.latest)));
    line.onclick = () => {
      state.suburb = state.suburb === row.key ? '' : row.key;
      draw({ move: true });
    };
    return line;
  })));
}

const sourceNode = source => (/^https?:\/\//.test(source) ? el('a', { href: source, target: '_blank', rel: 'noopener noreferrer' }, new URL(source).hostname) : source || '–');

function drawRecent(sales) {
  const newest = [...sales].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, RECENT);
  $('#recent').replaceChildren(
    el('thead', {}, el('tr', {}, ...Object.values(TEXT.recent).map(label => el('th', { scope: 'col' }, label)))),
    el('tbody', {}, ...newest.map(sale => el('tr', {},
      el('td', {}, TEXT.day(sale.date)), el('td', {}, [sale.address, sale.suburb].filter(Boolean).join(', ')), el('td', {}, money(sale.price)),
      el('td', {}, sale.bedrooms ?? '–'), el('td', {}, area(sale.floor)), el('td', {}, area(sale.land)), el('td', {}, sourceNode(sale.source))))),
  );
  $('#recent-note').textContent = TEXT.shown(newest.length, sales.length);
}

function drawMap(sales, move) {
  const placed = sales.filter(sale => sale.lat != null);
  const prices = placed.map(sale => sale.price).sort((a, b) => a - b);
  const limits = prices.length ? [...new Set([0.2, 0.4, 0.6, 0.8].map(share => quantile(prices, share)))] : [];
  const colour = price => COLOURS[limits.filter(limit => price > limit).length];
  dots.clearLayers();
  for (const sale of placed) {
    L.circleMarker([sale.lat, sale.lon], { radius: 6, weight: 1, color: '#0e3d7e', fillColor: colour(sale.price), fillOpacity: 0.9 })
      .bindPopup(() => el('div', {}, el('b', {}, money(sale.price)), [sale.address, sale.suburb].filter(Boolean).join(', '), el('br'),
        [TEXT.day(sale.date), sale.bedrooms != null && TEXT.bedrooms(sale.bedrooms), sale.floor && area(sale.floor)].filter(Boolean).join(' · ')))
      .addTo(dots);
  }
  const labels = limits.map((limit, i) => (i ? TEXT.span(short(limits[i - 1]), short(limit)) : TEXT.upTo(short(limit))));
  if (limits.length) labels.push(TEXT.over(short(limits.at(-1))));
  $('#legend').replaceChildren(...labels.map((label, i) => {
    const mark = el('i');
    mark.style.background = COLOURS[i];
    return el('span', {}, mark, label);
  }));
  $('#unplaced').textContent = TEXT.unplaced(sales.filter(sale => sale.lat == null && sale.looked).length);
  if (move && placed.length) map.fitBounds(L.latLngBounds(placed.map(sale => [sale.lat, sale.lon])), { padding: [24, 24], maxZoom: 15 });
}

function draw({ move = false } = {}) {
  drawChoices();
  const groups = chosenGroups(), sales = salesOf(groups);
  $('#examples').hidden = Boolean(state.sales);
  $('#file-tools').hidden = !state.sales;
  drawTiles(sales);
  drawChart();
  drawSuburbs(groups);
  drawRecent(sales);
  drawMap(sales, move);
}

async function keep() {
  try {
    await saveSales(state.sales);
  } catch (error) {
    console.error(error);
    $('#problems').append(el('p', {}, TEXT.notSaved));
  }
}

/** Finds the position, and a suburb or city the file left out, of each new sale. The addresses never leave the browser. */
async function place() {
  const sales = state.sales, waiting = sales.filter(sale => !sale.looked && (sale.lat == null || !sale.suburb || !sale.city));
  if (!waiting.length) return;
  let done = 0, next = 0, failed = false;
  const work = async () => {
    while (next < waiting.length && state.sales === sales) {
      const sale = waiting[next++];
      try {
        const { matches: [match], sure } = await findAddress([sale.address, sale.suburb, sale.city].filter(Boolean).join(', '));
        if (sure) {
          const [, suburb, city = suburb] = match.address.split(', ');
          Object.assign(sale, { lat: sale.lat ?? match.lat, lon: sale.lon ?? match.lon, suburb: sale.suburb || suburb, city: sale.city || city });
        }
        sale.looked = true;
      } catch (error) {
        console.error(error);
        failed = true;
      }
      done++;
      if (done % 50 === 0) $('#progress').textContent = TEXT.placing(done, waiting.length);
    }
  };
  $('#progress').textContent = TEXT.placing(0, waiting.length);
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  if (state.sales !== sales) return; // another file was loaded, or all were removed, meanwhile
  $('#progress').textContent = '';
  if (failed) $('#problems').append(el('p', {}, TEXT.placeFailed));
  await keep();
  draw({ move: true });
}

async function importFile(event) {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  $('#problems').replaceChildren();
  $('#note').textContent = TEXT.reading;
  const text = await file.text();
  if (text.includes('\0')) { // a spreadsheet or another binary file
    $('#note').textContent = TEXT.wrongFile;
    return;
  }
  const { sales, problems, missing } = readSales(text);
  if (missing.length || !sales.length) $('#note').textContent = missing.length ? TEXT.missing(missing) : TEXT.noSales;
  if (problems.length) {
    $('#problems').append(el('p', {}, TEXT.left(problems.length)), ...Object.entries(TEXT.skipped).flatMap(([reason, describe]) => {
      const rows = problems.filter(problem => problem.reason === reason).map(problem => problem.row);
      return rows.length ? [el('p', {}, describe(rows))] : [];
    }));
  }
  if (!sales.length) return;
  const before = state.sales?.length ?? 0;
  state.sales = mergeSales(state.sales ?? [], sales);
  const added = state.sales.length - before;
  $('#note').textContent = TEXT.imported(added, sales.length - added);
  await keep();
  draw({ move: true });
  await place();
}

function exportFile() {
  const url = URL.createObjectURL(new Blob([toCsv(state.sales)], { type: 'text/csv' }));
  el('a', { href: url, download: 'sales.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Asks for a second press, because the sales cannot be brought back. */
async function removeAll() {
  const button = $('#clear');
  if (!button.dataset.asked) {
    button.dataset.asked = 'yes';
    button.textContent = TEXT.confirm;
    setTimeout(() => { delete button.dataset.asked; button.textContent = TEXT.clear; }, 5000);
    return;
  }
  await clearSales();
  state.sales = null;
  $('#problems').replaceChildren();
  $('#progress').textContent = '';
  $('#note').textContent = TEXT.removed;
  draw({ move: true });
}

run(async () => {
  try { state.sales = (await loadSales()) ?? null; } catch (error) { console.error(error); }
  map = L.map('map', { scrollWheelZoom: false, preferCanvas: true }).setView([-36.87, 174.76], 10);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  dots = L.layerGroup().addTo(map);
  $('#bedrooms').replaceChildren(new Option(TEXT.anySize, ''), ...[1, 2, 3, 4].map(n => new Option(TEXT.bedrooms(n), n)), new Option(TEXT.most(MOST_BEDROOMS), MOST_BEDROOMS));
  $('#city').onchange = () => { state.city = $('#city').value; state.suburb = ''; draw({ move: true }); };
  $('#suburb').onchange = () => { state.suburb = $('#suburb').value; draw({ move: true }); };
  $('#months').onchange = () => { state.months = Number($('#months').value); draw(); };
  $('#bedrooms').onchange = () => { state.bedrooms = $('#bedrooms').value; draw(); };
  $('#import').onchange = event => run(() => importFile(event));
  $('#export').onclick = exportFile;
  $('#clear').onclick = () => run(removeAll);
  draw({ move: true });
  onWidthChange($('#chart'), drawChart);
  if (state.sales) await place();
});
