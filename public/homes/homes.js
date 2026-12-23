import { $, el, language, run } from '/shared/dom.js';
import * as L from './leaflet/leaflet-src.esm.js';
import { REASONS } from './reasons.js';
import { DEFAULT_WEIGHTS, FACTORS, createScorer, misses, total } from './score.js';
import { EXAMPLES, STRINGS } from './strings.js';

const TEXT = STRINGS[language], WHY = REASONS[language];
const STORE = 'homes';
const MOST = 5; // the highest importance

/** Everything the visitor enters stays in this browser. `homes` is null until they add one. */
const state = { homes: null, limits: { place: 'auckland' }, weights: { ...DEFAULT_WEIGHTS }, chosen: null };
const facts = new Map(); // home id -> what the scorer found
let map, pins;

const scorer = createScorer(async path => {
  const response = await fetch(`/${path}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
});

const money = value => `$${value.toLocaleString('en-NZ')}`;
const shown = () => state.homes ?? EXAMPLES[language];
const optional = value => (value === '' || value == null || !Number.isFinite(Number(value)) ? null : Number(value));

function save() {
  const { homes, limits, weights } = state;
  try { localStorage.setItem(STORE, JSON.stringify({ homes, limits, weights })); } catch { /* storage is blocked */ }
}

/** Accepts only the fields this page uses, in the types it expects. */
function clean(saved) {
  const homes = Array.isArray(saved?.homes) ? saved.homes.filter(h => h && Number.isFinite(h.lon) && Number.isFinite(h.lat)).map(h => ({
    id: String(h.id ?? crypto.randomUUID()), address: String(h.address ?? ''), lon: h.lon, lat: h.lat,
    price: optional(h.price), bedrooms: optional(h.bedrooms), view: [1, 2, 3, 4, 5].includes(h.view) ? h.view : null,
    link: /^https?:\/\//.test(h.link) ? h.link : '',
  })) : null;
  const weights = Object.fromEntries(FACTORS.map(name => {
    const value = optional(saved?.weights?.[name]);
    return [name, value == null ? DEFAULT_WEIGHTS[name] : Math.max(0, Math.min(MOST, Math.round(value)))];
  }));
  const place = saved?.limits?.place in TEXT.places ? saved.limits.place : 'auckland';
  return { homes, weights, limits: { place, maxPrice: optional(saved?.limits?.maxPrice), minBedrooms: optional(saved?.limits?.minBedrooms) } };
}

function restore() {
  try { Object.assign(state, clean(JSON.parse(localStorage.getItem(STORE)))); } catch { /* nothing usable is stored */ }
}

/** Searches on the listing sites. Each opens in the visitor's own browser; this site reads nothing from them. */
function drawSearches() {
  const { place, maxPrice, minBedrooms } = state.limits;
  const everywhere = place === 'all';
  const query = names => {
    const values = { price: maxPrice, bedrooms: minBedrooms };
    const text = new URLSearchParams(Object.entries(names).filter(([key]) => values[key]).map(([key, name]) => [name, values[key]])).toString();
    return text && `?${text}`;
  };
  const oneRoof = [
    place === 'auckland' ? 'region_auckland-35' : 'region_all-new-zealand-1',
    maxPrice && `price-to_${maxPrice}`, minBedrooms && `bedroom_${minBedrooms}`, 'page_1',
  ].filter(Boolean).join('_');
  const sites = {
    'Trade Me': `https://www.trademe.co.nz/a/property/residential/sale${everywhere ? '' : `/${place}`}/search${query({ price: 'price_max', bedrooms: 'bedrooms_min' })}`,
    'realestate.co.nz': `https://www.realestate.co.nz/residential/sale${everywhere ? '' : `/${place}`}`,
    OneRoof: `https://www.oneroof.co.nz/search/houses-for-sale/${oneRoof}`,
    'Facebook Marketplace': `https://www.facebook.com/marketplace/category/propertyforsale${query({ price: 'maxPrice', bedrooms: 'minBedrooms' })}`,
  };
  $('#searches').replaceChildren(...Object.entries(sites).map(([name, href]) => el('a', { className: 'button', href, target: '_blank', rel: 'noopener noreferrer' }, `${name} ↗`)));
}

function drawWeights() {
  $('#weights').replaceChildren(...FACTORS.map(name => {
    const value = el('span', { className: 'muted' }, TEXT.importance[state.weights[name]]);
    const slider = el('input', { type: 'range', min: 0, max: MOST, step: 1, value: state.weights[name] });
    slider.setAttribute('aria-valuetext', TEXT.importance[state.weights[name]]);
    slider.oninput = () => {
      state.weights[name] = Number(slider.value);
      value.textContent = TEXT.importance[slider.value];
      slider.setAttribute('aria-valuetext', value.textContent);
      save();
      drawHomes();
    };
    return el('label', {}, WHY.names[name], value, slider);
  }));
}

/** Homes inside the limits first, then by score. */
function ranked() {
  return shown().map(home => {
    const found = facts.get(home.id);
    const factors = found && { ...found.factors, views: home.view ? { score: (home.view - 1) * 25, view: home.view } : null };
    return { home, found, factors, misses: misses(home, state.limits), score: factors ? total(factors, state.weights) : null };
  }).sort((a, b) => a.misses.length - b.misses.length || (b.score ?? -1) - (a.score ?? -1));
}

function drawHome({ home, found, factors, misses: missed, score }, place) {
  const chosen = home.id === state.chosen;
  const head = el('button', { type: 'button', className: 'head' }, el('span', {}, `${place}.`), el('b', {}, home.address), el('b', {}, score == null ? '–' : Math.round(score)));
  head.setAttribute('aria-expanded', chosen);
  head.onclick = () => choose(chosen ? null : home.id);
  const details = [home.price && money(home.price), home.bedrooms != null && TEXT.bedrooms(home.bedrooms), found && [found.area, found.board ?? found.district].filter(Boolean).join(', ')].filter(Boolean);
  const item = el('li', { className: chosen ? 'chosen' : '' }, head, el('div', { className: 'facts' }, details.join(' · '),
    ...missed.map(name => el('span', { className: 'miss' }, ` · ${TEXT.misses[name]}`)),
    ...(found?.flood === 'mapped' ? [el('span', { className: 'miss' }, ` · ${TEXT.flooded}`)] : [])));
  if (!found) {
    item.append(el('p', { className: 'muted' }, facts.has(home.id) ? TEXT.outside : TEXT.scoring));
    return item;
  }
  item.append(el('div', { className: 'bars' }, ...FACTORS.map(name => {
    const factor = factors[name], fill = el('i');
    fill.style.width = `${factor?.score ?? 0}%`;
    return el('div', { className: `bar${factor && state.weights[name] ? '' : ' off'}` },
      el('span', {}, WHY.names[name]), el('span', { className: 'track' }, fill), el('span', {}, factor ? Math.round(factor.score) : '–'));
  })));
  if (chosen) item.append(drawReasons(home, found, factors));
  return item;
}

function drawReasons(home, found, factors) {
  const list = el('dl', { className: 'why' }, ...FACTORS.flatMap(name => [
    el('dt', {}, WHY.names[name]), el('dd', {}, factors[name] ? WHY[name](factors[name]) : WHY.missing[name]),
  ]), el('dt', {}, TEXT.flood), el('dd', {}, WHY.flood[found.flood ?? 'none']));
  if (!state.homes) return list;

  const rating = el('select', {}, new Option(TEXT.unrated, ''), ...[1, 2, 3, 4, 5].map(n => new Option(TEXT.stars(n), n)));
  rating.value = home.view ?? '';
  rating.onchange = () => { home.view = optional(rating.value); save(); drawHomes(); };
  const remove = el('button', { type: 'button', className: 'button' }, TEXT.remove);
  remove.onclick = () => {
    state.homes = state.homes.filter(other => other !== home);
    if (!state.homes.length) state.homes = null;
    state.chosen = null;
    save();
    refresh();
  };
  const actions = el('div', { className: 'row' }, remove);
  if (home.link) actions.prepend(el('a', { className: 'button', href: home.link, target: '_blank', rel: 'noopener noreferrer' }, TEXT.open));
  return el('div', {}, list, el('label', {}, TEXT.rate, rating), actions);
}

function drawHomes() {
  const rows = ranked();
  $('#examples').hidden = Boolean(state.homes);
  $('#file-tools').hidden = !state.homes;
  const focused = [...$('#list').children].findIndex(item => item.contains(document.activeElement) && document.activeElement.className === 'head');
  const focusedId = focused >= 0 ? $('#list').children[focused].dataset.id : null;
  $('#list').replaceChildren(...rows.map((row, i) => {
    const item = drawHome(row, i + 1);
    item.dataset.id = row.home.id;
    return item;
  }));
  if (focusedId) $(`#list [data-id="${CSS.escape(focusedId)}"] .head`)?.focus({ preventScroll: true });

  pins.clearLayers();
  rows.forEach(({ home, misses: missed }, i) => {
    const chosen = home.id === state.chosen;
    const icon = L.divIcon({ className: `pin${missed.length ? ' out' : ''}${chosen ? ' chosen' : ''}`, html: String(i + 1), iconSize: [28, 28] });
    L.marker([home.lat, home.lon], { icon, title: home.address, alt: `${i + 1}. ${home.address}`, zIndexOffset: chosen ? 1000 : 0 })
      .on('click', () => {
        choose(home.id);
        $(`#list [data-id="${CSS.escape(home.id)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }).addTo(pins);
  });
}

function choose(id) {
  state.chosen = id;
  drawHomes();
}

/** Redraws after the list of homes changed: moves the map and scores what is new. */
async function refresh() {
  drawHomes();
  const homes = shown();
  map.fitBounds(L.latLngBounds(homes.map(h => [h.lat, h.lon])), { padding: [36, 36], maxZoom: 15 });
  await Promise.all(homes.filter(home => !facts.has(home.id)).map(async home => {
    facts.set(home.id, await scorer.assess(home));
  }));
  drawHomes();
}

async function add(match) {
  const link = $('#link').value.trim();
  const home = {
    id: crypto.randomUUID(), ...match, price: optional($('#price').value), bedrooms: optional($('#bedrooms').value),
    view: null, link: /^https?:\/\//.test(link) ? link : '',
  };
  state.homes = [...(state.homes ?? []), home];
  state.chosen = home.id;
  save();
  $('#add').reset();
  $('#choices').replaceChildren();
  $('#note').textContent = TEXT.added(home.address);
  await refresh();
}

async function lookUp(event) {
  event.preventDefault();
  $('#choices').replaceChildren();
  $('#note').textContent = TEXT.looking;
  try {
    const { matches, sure } = await scorer.findAddress($('#address').value);
    if (sure) {
      await add(matches[0]);
      return;
    }
    $('#note').textContent = matches.length ? TEXT.choose : TEXT.notFound;
    $('#choices').replaceChildren(...matches.slice(0, 12).map(match => {
      const button = el('button', { type: 'button', className: 'button' }, match.address);
      button.onclick = () => add(match);
      return button;
    }));
  } catch (error) {
    console.error(error);
    $('#note').textContent = TEXT.failed;
  }
}

function exportHomes() {
  const { homes, limits, weights } = state;
  const url = URL.createObjectURL(new Blob([JSON.stringify({ homes, limits, weights }, null, 2)], { type: 'application/json' }));
  el('a', { href: url, download: 'homes.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importHomes(event) {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    const loaded = clean(JSON.parse(await file.text()));
    if (!loaded.homes?.length) throw new Error('no homes in the file');
    Object.assign(state, loaded, { chosen: null });
    facts.clear();
    save();
    drawLimits();
    drawWeights();
    $('#note').textContent = TEXT.imported(state.homes.length);
    await refresh();
  } catch (error) {
    console.error(error);
    $('#note').textContent = TEXT.badFile;
  }
}

function drawLimits() {
  $('#place').replaceChildren(...Object.entries(TEXT.places).map(([key, name]) => new Option(name, key)));
  $('#place').value = state.limits.place;
  $('#max-price').value = state.limits.maxPrice ?? '';
  $('#min-bedrooms').value = state.limits.minBedrooms ?? '';
  drawSearches();
}

run(async () => {
  restore();
  map = L.map('map', { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  pins = L.layerGroup().addTo(map);
  drawLimits();
  drawWeights();
  $('#limits').oninput = () => {
    state.limits = { place: $('#place').value, maxPrice: optional($('#max-price').value), minBedrooms: optional($('#min-bedrooms').value) };
    save();
    drawSearches();
    drawHomes();
  };
  $('#limits').onsubmit = event => event.preventDefault();
  $('#add').onsubmit = lookUp;
  $('#reset').onclick = () => { state.weights = { ...DEFAULT_WEIGHTS }; save(); drawWeights(); drawHomes(); };
  $('#export').onclick = exportHomes;
  $('#import').onchange = importHomes;
  await refresh();
});
