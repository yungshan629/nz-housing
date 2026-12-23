/** Choosing an area: the picker, the names in each language and the last choice. */
import { $, el, language } from './dom.js';

export const COUNTRY = 'New Zealand';
export const AUCKLAND = 'Auckland';
export const CITIES = [AUCKLAND, 'Hamilton', 'Tauranga', 'Wellington', 'Christchurch', 'Dunedin', 'Queenstown-Lakes'];
export const REMOTE = ['Great Barrier', 'Rodney', 'Franklin']; // boards left out when framing the map of Auckland

const TEXT = {
  en: {
    names: { [COUNTRY]: 'New Zealand' },
    cities: 'Main cities', districts: 'Other cities and districts', boards: 'Auckland local boards',
  },
  zh: {
    names: {
      [COUNTRY]: '全紐西蘭', [AUCKLAND]: '奧克蘭 Auckland', Hamilton: '漢密爾頓 Hamilton', Tauranga: '陶朗加 Tauranga',
      Wellington: '威靈頓 Wellington', Christchurch: '基督城 Christchurch', Dunedin: '但尼丁 Dunedin',
      'Queenstown-Lakes': '皇后鎮 Queenstown-Lakes',
    },
    cities: '主要城市', districts: '其他城市和地區', boards: '奧克蘭的小區',
  },
}[language];

const STORE = 'area';

export const areaName = area => TEXT.names[area] ?? area;
export const byName = (a, b) => a.localeCompare(b, 'en');

/** The area in the address, or the one chosen on an earlier visit, or the whole country. */
export function savedArea(isKnown) {
  const candidates = [new URLSearchParams(location.search).get(STORE)];
  try { candidates.push(localStorage.getItem(STORE)); } catch { /* storage is blocked */ }
  return candidates.find(area => area && isKnown(area)) ?? COUNTRY;
}

export function saveArea(area) {
  const url = new URL(location);
  if (area === COUNTRY) url.searchParams.delete(STORE);
  else url.searchParams.set(STORE, area);
  history.replaceState(null, '', url);
  try { localStorage.setItem(STORE, area); } catch { /* storage is blocked */ }
}

/** Fills #area with every area and #up with a button to the wider one. */
export function setUpPicker(districts, boards, select) {
  const group = (label, areas) => {
    const node = el('optgroup', { label });
    node.append(...areas.map(area => new Option(areaName(area), area)));
    return node;
  };
  $('#area').replaceChildren(
    new Option(areaName(COUNTRY), COUNTRY), group(TEXT.cities, CITIES),
    group(TEXT.districts, districts.filter(area => !CITIES.includes(area)).sort(byName)),
    group(TEXT.boards, boards.toSorted(byName)),
  );
  $('#area').onchange = event => select(event.target.value);
  $('#up').onclick = () => select(wider($('#area').value, boards));
}

export function showArea(area, boards) {
  $('#area').value = area;
  $('#up').hidden = area === COUNTRY;
  $('#up').textContent = `← ${areaName(wider(area, boards))}`;
}

const wider = (area, boards) => (boards.includes(area) ? AUCKLAND : COUNTRY);
