import { $, el, language, run } from '/shared/dom.js';
import * as L from './leaflet/leaflet-src.esm.js';
import { REASONS } from './reasons.js';
import { DEFAULT_WEIGHTS, FACTORS, createScorer, misses, total } from './score.js';
import { isPrivate, storage } from './storage.js';
import { EXAMPLES, STRINGS } from './strings.js';

const TEXT = STRINGS[language], WHY = REASONS[language];
const MOST = 5; // the highest importance

/** `homes` is null on the public page until the visitor adds one. */
const state = { homes: null, unplaced: [], emails: [], limits: { place: 'auckland' }, weights: { ...DEFAULT_WEIGHTS }, chosen: null };
const facts = new Map(); // home id -> what the scorer found
let map, pins;
let placing = null; // the listing without a full address that the owner is completing

const scorer = createScorer(async path => {
  const response = await fetch(`/${path}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
});

const money = value => `$${value.toLocaleString('en-NZ')}`;
const shown = () => state.homes ?? EXAMPLES[language];
const optional = value => (value === '' || value == null || !Number.isFinite(Number(value)) ? null : Number(value));

/** Saves in the background; the page says so if it fails. */
function save(action, ...details) {
  storage[action](state, ...details).catch(error => {
    console.error(error);
    $('#note').textContent = TEXT.notSaved;
  });
}

const webLink = link => (/^https?:\/\//.test(link) ? link : '');
const isPlaced = home => Number.isFinite(home?.lon) && Number.isFinite(home?.lat);

/** Accepts only the fields this page uses, in the types it expects. */
function clean(saved) {
  const homes = Array.isArray(saved?.homes) ? saved.homes.filter(isPlaced).map(h => ({
    id: String(h.id ?? crypto.randomUUID()), address: String(h.address ?? ''), lon: h.lon, lat: h.lat,
    price: optional(h.price), bedrooms: optional(h.bedrooms), view: [1, 2, 3, 4, 5].includes(h.view) ? h.view : null,
    link: webLink(h.link), priceText: h.priceText ?? null, sources: h.sources ?? [], isNew: Boolean(h.isNew), priceBefore: optional(h.priceBefore),
  })) : null;
  const weights = Object.fromEntries(FACTORS.map(name => {
    const value = optional(saved?.weights?.[name]);
    return [name, value == null ? DEFAULT_WEIGHTS[name] : Math.max(0, Math.min(MOST, Math.round(value)))];
  }));
  const place = saved?.limits?.place in TEXT.places ? saved.limits.place : 'auckland';
  return { homes, weights, limits: { place, maxPrice: optional(saved?.limits?.maxPrice), minBedrooms: optional(saved?.limits?.minBedrooms) } };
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
      drawHomes();
    };
    slider.onchange = () => save('saveSettings');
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
  const details = [
    home.price && money(home.price), home.priceBefore && TEXT.before(money(home.priceBefore)), !home.price && home.priceText,
    home.bedrooms != null && TEXT.bedrooms(home.bedrooms), found && [found.area, found.board ?? found.district].filter(Boolean).join(', '),
    home.sources?.join(', '),
  ].filter(Boolean);
  const item = el('li', { className: chosen ? 'chosen' : '' }, head, el('div', { className: 'facts' }, ...(home.isNew ? [el('b', { className: 'new' }, TEXT.isNew), ' '] : []), details.join(' · '),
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
  if (!state.homes) return list; // nothing to change in the examples

  const rating = el('select', {}, new Option(TEXT.unrated, ''), ...[1, 2, 3, 4, 5].map(n => new Option(TEXT.stars(n), n)));
  rating.value = home.view ?? '';
  rating.onchange = () => { home.view = optional(rating.value); save('saveHome', home, { view: home.view }); drawHomes(); };
  const remove = el('button', { type: 'button', className: 'button' }, TEXT.remove);
  remove.onclick = () => {
    state.homes = state.homes.filter(other => other !== home);
    if (!state.homes.length && !isPrivate) state.homes = null;
    state.chosen = null;
    save('removeHome', home);
    refresh();
  };
  const actions = el('div', { className: 'row' }, remove);
  if (home.link) actions.prepend(el('a', { className: 'button', href: home.link, target: '_blank', rel: 'noopener noreferrer' }, TEXT.open));
  return el('div', {}, list, el('label', {}, TEXT.rate, rating), actions);
}

function drawHomes() {
  const rows = ranked();
  $('#examples').hidden = Boolean(state.homes);
  $('#file-tools').hidden = !state.homes?.length;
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
  const home = state.homes?.find(other => other.id === id);
  if (home?.isNew || home?.priceBefore) {
    Object.assign(home, { isNew: false, priceBefore: null });
    save('saveHome', home, { seen: true });
  }
  drawHomes();
}

/** Redraws after the list of homes changed: moves the map and scores what is new. */
async function refresh() {
  drawHomes();
  const homes = shown();
  if (homes.length) map.fitBounds(L.latLngBounds(homes.map(h => [h.lat, h.lon])), { padding: [36, 36], maxZoom: 15 });
  else map.setView([-36.87, 174.76], 10);
  await Promise.all(homes.filter(home => !facts.has(home.id)).map(async home => {
    facts.set(home.id, await scorer.assess(home));
  }));
  drawHomes();
}

async function add(match) {
  const home = {
    id: isPrivate ? match.address : crypto.randomUUID(), ...match, price: optional($('#price').value), bedrooms: optional($('#bedrooms').value),
    view: null, link: webLink($('#link').value.trim()),
  };
  state.homes = [...(state.homes ?? []).filter(other => other.id !== home.id), home];
  state.chosen = home.id;
  facts.delete(home.id);
  save('saveHome', home);
  if (placing) {
    save('removeHome', placing);
    state.unplaced = state.unplaced.filter(other => other !== placing);
    placing = null;
    drawAlerts();
  }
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

/** The private page's news from the alert emails: what arrived, and what needs the owner. */
function drawAlerts() {
  const [latest] = state.emails.filter(email => ['read', 'nothing found'].includes(email.status));
  const confirm = state.emails.find(email => email.status === 'confirm' && email.detail);
  const items = [el('p', { className: 'muted' }, latest ? TEXT.latest(new Date(latest.received).toLocaleString(TEXT.locale), latest.sender, latest.listings) : TEXT.noEmail)];
  if (confirm && !latest) {
    const { code, link } = JSON.parse(confirm.detail);
    items.push(el('p', {}, TEXT.confirm(code), ' ', ...(webLink(link) ? [el('a', { href: link, target: '_blank', rel: 'noopener noreferrer' }, TEXT.confirmLink)] : [])));
  }
  for (const { sender, subject, status } of state.emails) {
    if (TEXT.problems[status]) items.push(el('p', {}, TEXT.problems[status](sender, subject)));
  }
  if (state.unplaced.length) items.push(el('p', {}, TEXT.unplaced));
  items.push(el('ul', { className: 'unplaced' }, ...state.unplaced.map(home => {
    const complete = el('button', { type: 'button', className: 'button' }, TEXT.complete);
    complete.onclick = () => {
      placing = home;
      $('#address').value = home.address;
      $('#price').value = home.price ?? '';
      $('#bedrooms').value = home.bedrooms ?? '';
      $('#link').value = home.link;
      $('#address').focus();
    };
    const remove = el('button', { type: 'button', className: 'button' }, TEXT.remove);
    remove.onclick = () => {
      state.unplaced = state.unplaced.filter(other => other !== home);
      save('removeHome', home);
      drawAlerts();
    };
    const details = [home.address, home.priceText, home.bedrooms != null && TEXT.bedrooms(home.bedrooms)].filter(Boolean).join(' · ');
    return el('li', {}, details, el('div', { className: 'row' },
      ...(webLink(home.link) ? [el('a', { className: 'button', href: home.link, target: '_blank', rel: 'noopener noreferrer' }, TEXT.open)] : []), complete, remove));
  })));
  $('#alerts').replaceChildren(...items);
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
    save('saveSettings');
    if (isPrivate) for (const home of state.homes) save('saveHome', home);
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
  const saved = await storage.load();
  Object.assign(state, clean(saved));
  if (isPrivate) {
    state.unplaced = saved.homes.filter(home => !isPlaced(home));
    state.emails = saved.emails;
    document.querySelectorAll('.public-only').forEach(node => { node.hidden = true; });
    document.querySelectorAll('.private-only').forEach(node => { node.hidden = false; });
    $('.site-nav a[hreflang]').href = language === 'en' ? '/my/zh/' : '/my/en/';
    drawAlerts();
  }
  map = L.map('map', { scrollWheelZoom: false });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  pins = L.layerGroup().addTo(map);
  drawLimits();
  drawWeights();
  $('#limits').oninput = () => {
    state.limits = { place: $('#place').value, maxPrice: optional($('#max-price').value), minBedrooms: optional($('#min-bedrooms').value) };
    drawSearches();
    drawHomes();
  };
  $('#limits').onchange = () => save('saveSettings');
  $('#limits').onsubmit = event => event.preventDefault();
  $('#add').onsubmit = lookUp;
  $('#reset').onclick = () => { state.weights = { ...DEFAULT_WEIGHTS }; save('saveSettings'); drawWeights(); drawHomes(); };
  $('#export').onclick = exportHomes;
  $('#import').onchange = importHomes;
  await refresh();
});
