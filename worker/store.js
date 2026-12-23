/** The private records in D1: homes, settings, and a log of the emails received. */
import { amount } from './alerts.js';

const TABLES = [
  `CREATE TABLE IF NOT EXISTS homes (
    id TEXT PRIMARY KEY, address TEXT NOT NULL, lon REAL, lat REAL,
    price INTEGER, price_text TEXT, bedrooms INTEGER, view INTEGER, link TEXT NOT NULL DEFAULT '',
    prices TEXT NOT NULL DEFAULT '{}', found TEXT NOT NULL,
    seen INTEGER NOT NULL DEFAULT 0, seen_price INTEGER, removed INTEGER NOT NULL DEFAULT 0)`,
  'CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL)',
  `CREATE TABLE IF NOT EXISTS emails (
    id TEXT PRIMARY KEY, received TEXT NOT NULL, sender TEXT NOT NULL, subject TEXT NOT NULL,
    status TEXT NOT NULL, listings INTEGER NOT NULL DEFAULT 0, detail TEXT)`,
];
const KEEP_EMAIL_TEXT = 14; // days
let ready;

export async function open({ DB }) {
  ready ??= DB.batch(TABLES.map(table => DB.prepare(table)));
  try {
    await ready;
  } catch (error) {
    ready = null; // so that the next request tries again
    throw error;
  }
  return DB;
}

const COLUMNS = ['id', 'address', 'lon', 'lat', 'price', 'price_text', 'bedrooms', 'view', 'link', 'prices', 'found', 'seen', 'seen_price', 'removed'];

async function write(db, home) {
  await db.prepare(`INSERT OR REPLACE INTO homes (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`)
    .bind(...COLUMNS.map(name => (name === 'prices' ? JSON.stringify(home.prices) : home[name] ?? null))).run();
}

async function read(db, id) {
  const row = await db.prepare('SELECT * FROM homes WHERE id = ?').bind(id).first();
  return row && { ...row, prices: JSON.parse(row.prices) };
}

const blank = () => ({ link: '', prices: {}, found: new Date().toISOString(), seen: 0, removed: 0 });

/** Sites can ask different prices for one home: the lowest counts. */
function setPrice(home, source, price) {
  if (price == null) delete home.prices[source];
  else home.prices[source] = price;
  const prices = Object.values(home.prices).map(text => ({ text: String(text), amount: amount(text) }));
  const lowest = prices.filter(p => p.amount != null).sort((a, b) => a.amount - b.amount)[0];
  home.price = lowest?.amount ?? null;
  home.price_text = (lowest ?? prices[0])?.text ?? null;
}

/** Adds a listing from an alert, or updates the home it belongs to. `place` has a position when the address was found. */
export async function addListing(db, source, listing, place) {
  const id = place?.address ?? `?${listing.address.toLowerCase()}`;
  const home = await read(db, id) ?? { id, address: place?.address ?? listing.address, lon: place?.lon, lat: place?.lat, ...blank() };
  if (listing.price != null) setPrice(home, source, listing.price);
  home.bedrooms ??= listing.bedrooms;
  home.link ||= listing.link;
  await write(db, home);
}

/** Saves what the owner entered or changed on the page. */
export async function saveHome(db, id, changes) {
  const home = await read(db, id) ?? { id, ...blank(), seen: 1 };
  if (home.removed) Object.assign(home, { removed: 0 }); // added again by hand
  for (const name of ['address', 'lon', 'lat', 'bedrooms', 'view', 'link']) if (name in changes) home[name] = changes[name];
  if ('price' in changes && changes.price !== home.price) {
    home.prices = {};
    setPrice(home, 'me', changes.price);
    home.seen_price = home.price;
  }
  if (changes.seen) Object.assign(home, { seen: 1, seen_price: home.price });
  await write(db, home);
}

/** Hides a home but remembers it, so that the next alert does not bring it back. */
export async function removeHome(db, id) {
  await db.prepare('UPDATE homes SET removed = 1 WHERE id = ?').bind(id).run();
}

export async function saveSettings(db, settings) {
  await db.prepare('INSERT OR REPLACE INTO settings (id, data) VALUES (1, ?)').bind(JSON.stringify(settings)).run();
}

export async function logEmail(db, { id, sender, subject, status, listings = 0, detail = null }) {
  const now = new Date();
  await db.batch([
    db.prepare('INSERT OR REPLACE INTO emails (id, received, sender, subject, status, listings, detail) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, now.toISOString(), sender, subject, status, listings, detail),
    db.prepare('UPDATE emails SET detail = NULL WHERE received < ?').bind(new Date(now - KEEP_EMAIL_TEXT * 864e5).toISOString()),
  ]);
}

/** Everything the private page shows. */
export async function readAll(db) {
  const [homes, settings, emails] = await db.batch([
    db.prepare('SELECT * FROM homes WHERE removed = 0'),
    db.prepare('SELECT data FROM settings WHERE id = 1'),
    db.prepare('SELECT received, sender, subject, status, listings, detail FROM emails ORDER BY received DESC LIMIT 10'),
  ]);
  return {
    homes: homes.results.map(({ prices, price_text: priceText, seen_price: seenPrice, removed, seen, ...home }) => ({
      ...home, priceText, sources: Object.keys(JSON.parse(prices)).filter(name => name !== 'me'), isNew: !seen,
      priceBefore: seen && seenPrice && seenPrice !== home.price ? seenPrice : null,
    })),
    settings: settings.results[0] ? JSON.parse(settings.results[0].data) : {},
    emails: emails.results,
  };
}
