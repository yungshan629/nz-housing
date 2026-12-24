/** Reads files of home sales and works out figures by suburb. Has no page code, so it can be tested alone. */

/** Column names a file can use, besides the first of each list, which is the documented one. */
const COLUMNS = {
  address: ['address', '地址'],
  suburb: ['suburb', '郊區'],
  city: ['city', 'town', '城市'],
  date: ['sale_date', 'date', 'sold_date', '成交日期'],
  price: ['price', 'sale_price', 'sold_price', '成交價'],
  bedrooms: ['bedrooms', 'beds', '房數'],
  floor: ['floor_area', '室內面積'],
  land: ['land_area', '土地面積'],
  source: ['source', '來源'],
  lat: ['lat', 'latitude', '緯度'],
  lon: ['lon', 'lng', 'longitude', '經度'],
};
const REQUIRED = ['address', 'date', 'price'];
const PRICES = [10_000, 100_000_000]; // outside these it is a typing mistake or a token price within a family
const NZ = { lat: [-48, -34], lon: [166, 179] };
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const FEW = 10; // with fewer sales than this a median says little
const FEW_IN_QUARTER = 5;

const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Rows of cells. The separator is whichever of comma, semicolon and tab the first line uses most. */
export function parseCsv(text) {
  const body = text.replace(/^\uFEFF/, '');
  const firstLine = body.slice(0, body.search(/[\r\n]|$/));
  const separator = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  const endRow = () => {
    row.push(cell);
    rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (body[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === separator) { row.push(cell); cell = ''; }
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) endRow();
  return rows;
}

/** 'YYYY-MM-DD' from 2026-03-14, 14/3/2026 (day first) or 14 Mar 2026, or null. */
export function readDate(text) {
  const value = text.trim();
  let match, parts;
  if ((match = value.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ].*)?$/))) parts = [match[1], match[2], match[3]];
  else if ((match = value.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) parts = [match[3], match[2], match[1]];
  else if ((match = value.match(/^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{4})$/i))) parts = [match[3], MONTHS.indexOf(match[2].toLowerCase()) + 1, match[1]];
  else return null;
  const [year, month, day] = parts.map(Number), date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null;
}

/** The number in a cell such as "$1,050,000" or "120 m²", or null. */
function readNumber(text) {
  const match = text.replace(/[$,\s]|NZD/gi, '').match(/^(-?\d+(?:\.\d+)?)(ha|m2|m²|sqm)?$/i);
  return match ? Number(match[1]) * (match[2]?.toLowerCase() === 'ha' ? 10_000 : 1) : null;
}
const positive = text => { const value = readNumber(text); return value > 0 ? value : null; };

/**
 * The sales in a CSV file: { sales, problems, missing }.
 * `problems` lists rows left out as { row, reason: 'address' | 'date' | 'future' | 'price' }, counting the heading as row 1.
 * `missing` lists required columns the file does not have; then nothing is read.
 */
export function readSales(text, today = new Date().toISOString().slice(0, 10)) {
  const [heading = [], ...rows] = parseCsv(text);
  const names = heading.map(name => plain(name).replace(/[^\p{L}\p{N}]+/gu, '_'));
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([field, options]) => [field, names.findIndex(name => options.includes(name))]));
  const missing = REQUIRED.filter(field => at[field] < 0).map(field => COLUMNS[field][0]);
  if (missing.length) return { sales: [], problems: [], missing };

  const sales = [], problems = [];
  rows.forEach((cells, i) => {
    if (cells.every(cell => !cell.trim())) return;
    const read = field => (cells[at[field]] ?? '').trim().replace(/\s+/g, ' ');
    const date = readDate(read('date')), price = readNumber(read('price'));
    const reason = !read('address') ? 'address' : !date ? 'date' : date > today ? 'future'
      : price == null || price < PRICES[0] || price > PRICES[1] ? 'price' : null;
    if (reason) { problems.push({ row: i + 2, reason }); return; }
    const position = Object.fromEntries(['lat', 'lon'].map(field => [field, readNumber(read(field))]));
    const inside = ['lat', 'lon'].every(field => position[field] != null && position[field] > NZ[field][0] && position[field] < NZ[field][1]);
    const bedrooms = readNumber(read('bedrooms'));
    sales.push({
      address: read('address'), suburb: read('suburb'), city: read('city'), date, price,
      bedrooms: Number.isInteger(bedrooms) && bedrooms >= 0 ? bedrooms : null,
      floor: positive(read('floor')), land: positive(read('land')), source: read('source'),
      lat: inside ? position.lat : null, lon: inside ? position.lon : null,
    });
  });
  return { sales, problems, missing };
}

/** Adds new sales to the list. The same address, date and price is the same sale. */
export function mergeSales(old, added) {
  const key = sale => `${plain(sale.address)}|${plain(sale.suburb)}|${sale.date}|${sale.price}`;
  const known = new Map(old.map(sale => [key(sale), sale]));
  for (const sale of added) if (!known.has(key(sale))) known.set(key(sale), sale);
  return [...known.values()];
}

/** The same file format, for keeping a copy. */
export function toCsv(sales) {
  const cell = value => (/[",\r\n]/.test(String(value ?? '')) ? `"${String(value).replaceAll('"', '""')}"` : String(value ?? ''));
  const fields = Object.keys(COLUMNS);
  return `\uFEFF${[fields.map(field => COLUMNS[field][0]), ...sales.map(sale => fields.map(field => sale[field]))].map(row => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

export function quantile(sorted, share) {
  const at = (sorted.length - 1) * share, low = Math.floor(at), high = Math.ceil(at);
  return sorted[low] + (sorted[high] - sorted[low]) * (at - low);
}

/** Count, median, middle half, price per square metre of floor and newest date of some sales, or null for none. */
export function summarise(sales) {
  if (!sales.length) return null;
  const sorted = list => list.sort((a, b) => a - b);
  const prices = sorted(sales.map(sale => sale.price));
  const perMetre = sorted(sales.filter(sale => sale.floor).map(sale => sale.price / sale.floor));
  return {
    count: sales.length, median: quantile(prices, 0.5), low: quantile(prices, 0.25), high: quantile(prices, 0.75),
    perMetre: perMetre.length ? quantile(perMetre, 0.5) : null, perMetreCount: perMetre.length,
    latest: sales.reduce((latest, sale) => (sale.date > latest ? sale.date : latest), ''),
  };
}

/**
 * Sales grouped by suburb: [{ key, suburb, city, sales }]. Spelling differences in capitals and macrons are ignored.
 * Sales without a city join the city that most sales in a suburb of that name have.
 */
export function bySuburb(sales) {
  const cities = new Map();
  for (const sale of sales) {
    if (!sale.city) continue;
    const counts = cities.get(plain(sale.suburb)) ?? new Map();
    counts.set(sale.city, (counts.get(sale.city) ?? 0) + 1);
    cities.set(plain(sale.suburb), counts);
  }
  const groups = new Map();
  for (const sale of sales) {
    const common = [...cities.get(plain(sale.suburb)) ?? []].sort((a, b) => b[1] - a[1])[0]?.[0];
    const city = sale.city || (sale.suburb && common) || '';
    const key = `${plain(sale.suburb)}|${plain(city)}`;
    if (!groups.has(key)) groups.set(key, { key, suburb: sale.suburb, city, sales: [] });
    groups.get(key).sales.push(sale);
  }
  return [...groups.values()];
}

/** The day `months` before a date. */
export function monthsBefore(date, months) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCMonth(day.getUTCMonth() - months);
  return day.toISOString().slice(0, 10);
}

/** Median price each quarter from the first to the last sale: { first: 'YYYY-MM', quarters: [{ count, median }] }. */
export function byQuarter(sales) {
  const index = date => Number(date.slice(0, 4)) * 4 + Math.floor((Number(date.slice(5, 7)) - 1) / 3);
  const groups = new Map();
  for (const sale of sales) groups.set(index(sale.date), [...groups.get(index(sale.date)) ?? [], sale.price]);
  const from = Math.min(...groups.keys()), to = Math.max(...groups.keys());
  if (!groups.size) return { first: null, quarters: [] };
  return {
    first: `${Math.floor(from / 4)}-${String((from % 4) * 3 + 1).padStart(2, '0')}`,
    quarters: Array.from({ length: to - from + 1 }, (_, i) => {
      const prices = (groups.get(from + i) ?? []).sort((a, b) => a - b);
      return { count: prices.length, median: prices.length >= FEW_IN_QUARTER ? quantile(prices, 0.5) : null };
    }),
  };
}
