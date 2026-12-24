/**
 * Scores a home from its address: facts in, scores and reasons out.
 * Has no page code, so the home finder and the Worker share it.
 *
 * `load(path)` returns the parsed JSON at a path under public/, or null if there is none.
 */
const SCALE = 1e5;
const BUCKETS = 1024, TILES = 10; // the same numbers are in pipeline/homes/build.py
const METRES = 111_320; // in a degree of latitude

export const FACTORS = ['crime', 'growth', 'schools', 'transport', 'parks', 'stores', 'medical', 'views'];
export const DEFAULT_WEIGHTS = { crime: 5, growth: 3, schools: 3, transport: 3, parks: 2, stores: 2, medical: 2, views: 2 };
const CRIMES = ['burglary', 'car', 'from_car', 'assault'];
const GROWTH_YEARS = 10;
const NEAR_FLOOD = 30; // metres: the outlines are simplified
const ZONE_EDGE = 50; // metres: closer to a school zone's edge, the outline cannot settle it. Keep below ZONE_MARGIN in build.py

/** Full marks up to the first distance in metres, none from the second. */
const RANGES = {
  primary: [500, 3000], secondary: [1000, 6000], station: [500, 3000], stop: [200, 1000],
  park: [200, 1500], groceries: [500, 5000], bigStore: [1000, 10000],
  clinic: [500, 5000], hospital: [5000, 30000],
};
const BUS_ONLY = 0.6; // a bus stop at the door is worth this much of a train station

const TYPES = {
  st: 'street', rd: 'road', ave: 'avenue', av: 'avenue', dr: 'drive', drv: 'drive', pl: 'place', cres: 'crescent', cr: 'crescent',
  tce: 'terrace', ter: 'terrace', ln: 'lane', ct: 'court', crt: 'court', cl: 'close', gr: 'grove', gv: 'grove', pde: 'parade',
  hwy: 'highway', blvd: 'boulevard', bvd: 'boulevard', sq: 'square', esp: 'esplanade', hts: 'heights',
};
const DIRECTIONS = new Set(['north', 'south', 'east', 'west', 'upper', 'lower', 'extension']);

const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '');
const words = text => plain(text).toLowerCase().replace(/[^a-z0-9 ]/g, '').split(' ').filter(Boolean);

/** Lower case without macrons or punctuation, with a shortened street type written out. */
function streetKey(text) {
  const parts = words(text);
  let type = parts.length - 1;
  while (type > 1 && DIRECTIONS.has(parts[type])) type--;
  if (type > 0 && TYPES[parts[type]]) parts[type] = TYPES[parts[type]];
  return parts.join(' ');
}

function bucket(key) {
  let value = 0;
  for (const character of key) value = (value * 31 + character.charCodeAt(0)) % BUCKETS;
  return value;
}

function distance(a, b) {
  return Math.hypot((a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180), a.lat - b.lat) * METRES;
}

/** Whether a point is inside an outline of rings, and how many metres its edge is away. Each ring is a list of [lon, lat]. */
function placeInOutline(point, rings) {
  const squeeze = Math.cos((point.lat * Math.PI) / 180);
  let inside = false, nearest = Infinity;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x1, y1] = [(ring[i][0] - point.lon) * squeeze, ring[i][1] - point.lat];
      const [x2, y2] = [(ring[j][0] - point.lon) * squeeze, ring[j][1] - point.lat];
      if ((y1 > 0) !== (y2 > 0) && x1 + ((x2 - x1) * -y1) / (y2 - y1) > 0) inside = !inside;
      const dx = x2 - x1, dy = y2 - y1;
      const along = Math.max(0, Math.min(1, -(x1 * dx + y1 * dy) / (dx * dx + dy * dy || 1)));
      nearest = Math.min(nearest, Math.hypot(x1 + along * dx, y1 + along * dy));
    }
  }
  return { inside, edge: nearest * METRES };
}

/** Metres from a point to an outline, 0 inside it. */
export function distanceToOutline(point, rings) {
  const { inside, edge } = placeInOutline(point, rings);
  return inside ? 0 : edge;
}

const pairs = flat => Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i] / SCALE, flat[2 * i + 1] / SCALE]);
const closeness = (metres, [best, worst]) => Math.max(0, Math.min(1, (worst - metres) / (worst - best))) * 100;
const mean = values => values.reduce((a, b) => a + b, 0) / values.length;
/** How many in a hundred of `values` are below this one. */
const percentile = (value, values) => (values.filter(v => v < value).length / Math.max(1, values.length - 1)) * 100;
const fileName = area => encodeURIComponent(plain(area));

export function createScorer(load) {
  const cache = new Map();
  const get = path => {
    if (!cache.has(path)) {
      const loading = load(path);
      cache.set(path, loading);
      loading.catch(() => cache.delete(path)); // so that a later try can succeed
    }
    return cache.get(path);
  };

  /**
   * The addresses that best match what was typed: { matches: [{ address, lon, lat }], sure }.
   * `sure` means there is one, and it is in the suburb or city that was named, if any was.
   */
  async function findAddress(text) {
    const parts = text.split(',').map(part => part.trim()).filter(Boolean);
    // Skips a unit such as "3/12" or "Flat 3, 12", and reads "16-18" as one number.
    const read = part => part.match(/^(.*?[/\s])?(\d+[a-z]?(?:-\d+[a-z]?)?)\s+(\D.*)$/i);
    const at = parts.findIndex(read);
    const found = at < 0 ? null : read(parts[at]);
    if (!found) return { matches: [], sure: false };
    const [, before, number, rest] = found;
    // The address files have no units, so the unit is only kept for display and to tell flats apart.
    const [, unit] = (before ?? parts[at - 1] ?? '').trim().match(/^(?:unit|flat|apartment|apt)?\s*(\d+[a-z]?|[a-z])\s*\/?$/i) ?? [];
    const place = parts.slice(at + 1).flatMap(words).filter(word => !/^\d{4}$/.test(word) && word !== 'new' && word !== 'zealand');

    // Without a comma the suburb follows the street, so try ever shorter street names.
    const typed = rest.split(/\s+/);
    for (let length = typed.length; length > 0; length--) {
      const key = streetKey(typed.slice(0, length).join(' '));
      const wanted = [...place, ...words(typed.slice(length).join(' '))];
      const streets = ((await get(`homes/data/addresses/${bucket(key)}.json`)) ?? []).filter(s => streetKey(s[0]) === key);
      const homes = streets.flatMap(([street, suburb, city, x, y, numbers, offsets]) => {
        const list = numbers.split(',');
        const same = n => list.findIndex(v => v.toLowerCase() === n.toLowerCase());
        const i = same(number) >= 0 ? same(number) : same(String(parseInt(number, 10)));
        if (i < 0) return [];
        const area = new Set(words(`${suburb} ${city}`));
        return [{
          address: `${unit ? `${unit.toUpperCase()}/` : ''}${number.toUpperCase()} ${street}, ${suburb}${city === suburb ? '' : `, ${city}`}`,
          lon: (x + offsets[2 * i]) / SCALE, lat: (y + offsets[2 * i + 1]) / SCALE,
          fit: wanted.filter(word => area.has(word)).length,
        }];
      });
      if (homes.length) {
        const best = Math.max(...homes.map(home => home.fit));
        const matches = homes.filter(home => home.fit === best).map(({ fit, ...home }) => home);
        return { matches, sure: matches.length === 1 && (best > 0 || !wanted.length) };
      }
    }
    return { matches: [], sure: false };
  }

  /** The district, Auckland board and police area around a point. */
  async function locate(point) {
    const [districts, boards, areas] = await Promise.all(
      ['market/data/districts.json', 'market/data/boards.json', 'crime/data/areas.json'].map(get),
    );
    const nearest = (outlines, limit) => {
      let best = null, metres = limit;
      for (const [name, rings] of Object.entries(outlines)) {
        const d = distanceToOutline(point, rings);
        if (d < metres) { best = name; metres = d; }
        if (d === 0) break;
      }
      return best;
    };
    const district = nearest(districts, 3000);
    if (!district) return null;
    // Outlines are simplified, so a home near a border can belong to the next police area.
    const code = nearest((await get(`crime/data/shapes/${fileName(district)}.json`)) ?? {}, 1000);
    return {
      district, board: district === 'Auckland' ? nearest(boards, 3000) : null,
      area: areas.find(area => area.code === code) ?? null,
    };
  }

  async function scoreCrime({ area }) {
    if (!area || CRIMES.some(crime => area[crime].rate == null)) return null;
    const [{ country }, areas] = await Promise.all([get('crime/data/places.json'), get('crime/data/areas.json')]);
    const ranks = CRIMES.map(crime => percentile(area[crime].rate, areas.map(a => a[crime].rate).filter(rate => rate != null)));
    return {
      score: 100 - mean(ranks), area: area.area, commercial: area.commercial,
      rates: Object.fromEntries(CRIMES.map(crime => [crime, { here: area[crime].rate, country: country[crime].rate }])),
    };
  }

  async function scoreGrowth({ district, board }) {
    const { areas } = await get('market/data/market.json');
    const change = area => {
      const now = area?.index.at(-1), before = area?.index.at(-1 - GROWTH_YEARS * 12);
      return now && before ? (now / before - 1) * 100 : null;
    };
    const name = change(areas[board]) == null ? district : board;
    const here = change(areas[name]);
    if (here == null) return null;
    const others = Object.entries(areas).filter(([area]) => area !== 'New Zealand' && area !== 'Auckland').map(([, a]) => change(a)).filter(c => c != null);
    return { score: percentile(here, others), area: name, change: here, country: change(areas['New Zealand']), years: GROWTH_YEARS };
  }

  function nearestOf(point, list, describe) {
    let best = null;
    for (const item of list) {
      const place = describe(item), metres = distance(point, place);
      if (!best || metres < best.metres) best = { name: place.name, metres: Math.round(metres) };
    }
    return best;
  }
  const at = (name, x, y) => ({ name, lon: x / SCALE, lat: y / SCALE });

  /** Parks and bus stops in the tiles around a point, out to at least about 7 km. */
  async function nearby(point) {
    const { tiles } = await get('homes/data/places.json');
    const column = Math.floor(point.lon * TILES), row = Math.floor(point.lat * TILES);
    const keys = [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dy => `${column + dx}_${row + dy}`)).filter(key => tiles.includes(key));
    const found = await Promise.all(keys.map(key => get(`homes/data/near/${key}.json`)));
    return { parks: found.flatMap(tile => tile.parks), stops: found.flatMap(tile => pairs(tile.stops)) };
  }

  /**
   * The nearest primary and secondary school a home can go to: one whose zone it is in, or one without a zone.
   * `inZone` lists every zone the home is in, `edge` those whose edge is too close to call.
   */
  async function findSchools(point) {
    const { schools, zoneTiles } = await get('homes/data/places.json');
    const tile = `${Math.floor(point.lon * TILES)}_${Math.floor(point.lat * TILES)}`;
    const zones = zoneTiles.includes(tile) ? await get(`homes/data/zones/${tile}.json`) : [];
    const inZone = [], edge = new Set();
    for (const [name, levels, x, y, rings] of zones) {
      const { inside, edge: metres } = placeInOutline(point, rings.map(pairs));
      if (inside) inZone.push([name, levels, x, y]);
      if (metres < ZONE_EDGE) edge.add(name);
    }
    const nearest = level => {
      const find = list => nearestOf(point, list.filter(s => s[1].includes(level)), ([name, , x, y]) => at(name, x, y));
      const zoned = find(inZone), open = find(schools.filter(s => !s[4])), any = find(schools);
      const best = zoned && !(open.metres < zoned.metres) ? { ...zoned, zoned: true } : { ...open, zoned: false };
      return { ...best, closer: any.metres < best.metres ? any : null }; // a closer school whose zone leaves this home out
    };
    return { primary: nearest('p'), secondary: nearest('s'), inZone: [...new Set(inZone.map(([name]) => name))], edge: [...edge] };
  }

  /** Everything known about a home. A factor is null when there is nothing to go on. */
  async function assess(home) {
    const [places, near, location, schools] = await Promise.all([get('homes/data/places.json'), nearby(home), locate(home), findSchools(home)]);
    if (!location) return null;
    const store = groceries => nearestOf(home, places.stores.filter(s => s[1] === groceries), ([name, , x, y]) => at(name, x, y));
    const groceries = store(1), bigStore = store(0);
    const [station, clinic, hospital] = [places.stations, places.clinics, places.hospitals].map(list => nearestOf(home, list, place => at(...place)));
    const stop = nearestOf(home, near.stops, ([lon, lat]) => ({ lon, lat }));
    let park = null;
    for (const [name, hectares, rings] of near.parks) {
      const metres = distanceToOutline(home, rings.map(pairs));
      if (!park || metres < park.metres) park = { name, hectares, metres: Math.round(metres) };
    }
    const byTrain = closeness(station.metres, RANGES.station), byBus = stop ? closeness(stop.metres, RANGES.stop) * BUS_ONLY : 0;
    return {
      ...location, area: location.area?.area ?? null,
      flood: await checkFlood(home, location),
      factors: {
        crime: await scoreCrime(location),
        growth: await scoreGrowth(location),
        schools: { score: mean(['primary', 'secondary'].map(level => closeness(schools[level].metres, RANGES[level]))), ...schools },
        transport: { score: Math.max(byTrain, byBus), station: station.metres < 10_000 ? station : null, stop },
        parks: { score: park ? closeness(park.metres, RANGES.park) : 0, park },
        stores: { score: mean([closeness(groceries.metres, RANGES.groceries), closeness(bigStore.metres, RANGES.bigStore)]), groceries, bigStore },
        medical: { score: mean([closeness(clinic.metres, RANGES.clinic), closeness(hospital.metres, RANGES.hospital)]), clinic, hospital },
        views: home.view ? { score: (home.view - 1) * 25, view: home.view } : null,
      },
    };
  }

  /** 'mapped' on or beside flooding on the council's map, 'clear' off it, null where this site has no map. */
  async function checkFlood(point, { district, area }) {
    if (!area || !((await get('flood/data/shares.json'))[district])) return null;
    const map = await get(`flood/data/detail/${fileName(district)}/${area.code}.json`);
    if (!map) return null;
    return distanceToOutline(point, map.flood) <= NEAR_FLOOD ? 'mapped' : 'clear';
  }

  return { findAddress, assess };
}

/** The weighted average of the factors that have a score, or null if none counts. */
export function total(factors, weights = DEFAULT_WEIGHTS) {
  const counted = FACTORS.filter(name => factors[name] && weights[name] > 0);
  const sum = counted.reduce((all, name) => all + weights[name], 0);
  return sum ? counted.reduce((all, name) => all + factors[name].score * weights[name], 0) / sum : null;
}

/** What a home misses of the buyer's limits: 'price', 'bedrooms'. An unknown price or size is not held against it. */
export function misses(home, limits) {
  return [
    ...(limits.maxPrice && home.price > limits.maxPrice ? ['price'] : []),
    ...(limits.minBedrooms && home.bedrooms != null && home.bedrooms < limits.minBedrooms ? ['bedrooms'] : []),
  ];
}
