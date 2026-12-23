/**
 * Reads listings out of an alert email by rule: a line with a street address, and the price,
 * bedrooms and link nearest to it. It knows no site's layout, so another sender only needs a line in SENDERS.
 */
export const SENDERS = [
  { name: 'Trade Me', domain: 'trademe.co.nz' },
  { name: 'realestate.co.nz', domain: 'realestate.co.nz' },
];
/** Gmail writes from here to confirm a forwarding address. */
const GMAIL_FORWARDING = 'forwarding-noreply@google.com';

export function senderOf(address) {
  const [, domain = ''] = address.toLowerCase().split('@');
  return SENDERS.find(sender => domain === sender.domain || domain.endsWith(`.${sender.domain}`))?.name ?? null;
}

/** The code and link in Gmail's request to confirm forwarding, or null for any other email. */
export function forwardingRequest({ from, subject = '', text = '' }) {
  if (from.toLowerCase() !== GMAIL_FORWARDING) return null;
  const [link = ''] = text.match(/https:\/\/mail(?:-settings)?\.google\.com\/mail\/\S+/) ?? [];
  const [code = ''] = subject.match(/\d{6,}/) ?? text.match(/\b\d{9}\b/) ?? [];
  return { code, link };
}

const TYPES = 'road|rd|street|st|avenue|ave|av|drive|dr|place|pl|crescent|cres|cr|terrace|tce|lane|ln|court|ct|close|cl|grove|gr|parade|pde|'
  + 'highway|hwy|boulevard|blvd|way|rise|view|views|heights|hts|esplanade|square|sq|quay|mews|glade|ridge|loop|track|circle|circuit|point|'
  + 'strand|broadway|mall|hill|green|gardens|vale|valley|bay|beach|key|row|walk|wharf|park|common|dell|downs|edge|end|gate|hollow|landing|octagon|oval|promenade';
const ADDRESS = new RegExp(
  String.raw`(?:\b(?:unit|flat|apartment|apt)\s*\w+\s*[,/]?\s*)?\b\d+[a-z]?(?:\s*/\s*\d+[a-z]?)?(?:-\d+[a-z]?)?\s+(?:[\p{L}'’.-]+\s+){0,4}?(?:${TYPES})\b\.?`
  + String.raw`(?:\s+(?:north|south|east|west|extension)\b)?(?:\s*,\s*[\p{L}'’ -]+)*`, 'iu',
);
const PRICE = /(?:(?:asking price|enquiries over|offers over|buyers? (?:enquiry )?over|from|price)\s*:?\s*)?\$\s?\d[\d,.]*\s*(?:million|mil|m|k)?\b|\b(?:auction|deadline sale|tender|(?:price )?by negotiation|negotiable|price on application|poa|set date of sale)\b/i;
const BEDROOMS = /(\d+)\s*(?:x\s*)?(?:bed(?:room)?s?|bdrms?|brm?)\b|\bbed(?:room)?s?\s*:?\s*(\d+)/i;
/** The buyer's own limits, repeated at the top of an alert: "under $900,000", "$600,000 to $900,000". */
const LIMITS = /(?:\b(?:under|below|between|up to|maximum|max)\b|[-–]|\bto\b)\s*\$|\$[\d,.]+\s*[mk]?\s*(?:[-–]|to\b)|\d\s*\+\s*bed/i;
const PLACE = /^[\p{L}'’ ,-]{3,60}$/u;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ndash: '-', mdash: '-', middot: '·', bull: '·', dollar: '$' };
const decode = text => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (whole, decimal, hex, name) => {
  const code = decimal ? Number(decimal) : hex ? parseInt(hex, 16) : null;
  return code == null ? ENTITIES[name.toLowerCase()] ?? whole : code <= 0x10ffff ? String.fromCodePoint(code) : '';
});

/** The visible lines of an email with the link each one sits in. Image descriptions count as text. */
export function linesOf({ html, text = '' }) {
  if (!html) {
    return text.split('\n').map(line => ({ text: line.replace(/https?:\/\/\S+/g, '').trim(), link: line.match(/https?:\/\/[^\s>)\]]+/)?.[0] ?? '' }));
  }
  const lines = [];
  let link = '', line = { text: '', link: '' };
  const end = () => {
    const tidy = line.text.replace(/[\s\u200b-\u200f\u034f\u00ad\ufeff]+/g, ' ').trim();
    if (tidy) lines.push({ text: tidy, link: line.link });
    line = { text: '', link };
  };
  const body = html.replace(/<!--[\s\S]*?-->|<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, '');
  for (const [, tag, attributes, words] of body.matchAll(/<(\/?[a-z][a-z\d]*)([^>]*)>|([^<]+)/gi)) {
    if (words) {
      line.text += decode(words);
      continue;
    }
    const name = tag.toLowerCase();
    if (name === 'a') {
      const href = decode(attributes.match(/\bhref\s*=\s*["']?([^"'\s>]+)/i)?.[1] ?? '');
      link = /^https?:\/\//.test(href) ? href : '';
      line.link ||= link;
    } else if (name === '/a') {
      link = '';
    } else if (name === 'img') {
      line.text += ` ${decode(attributes.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i)?.slice(1).find(Boolean) ?? '')} `;
    } else if (/^\/?(?:p|div|tr|table|li|ul|h\d|section)$|^br$/.test(name)) {
      end();
    } else {
      line.text += ' '; // cells and spans stay on one line, apart from each other
    }
  }
  end();
  return lines;
}

/** Every listing with a street address: [{ address, place, price, bedrooms, link }]. `place` is the line below the address. */
export function readListings(email) {
  const lines = linesOf(email);
  let homes = [];
  lines.forEach(({ text, link }, i) => {
    const address = text.match(ADDRESS)?.[0].trim();
    if (!address) return;
    const last = homes.at(-1);
    // A photo's description often repeats the address in the text under it.
    if (last && last.address.toLowerCase().split(',')[0] === address.toLowerCase().split(',')[0]) {
      last.last = i;
      last.linked ||= Boolean(link);
      if (address.length > last.address.length) last.address = address;
    } else homes.push({ address, first: i, last: i, linked: Boolean(link) });
  });
  // Where addresses are links, one that is not is the sender's own, in the footer.
  if (homes.some(home => home.linked)) homes = homes.filter(home => home.linked);

  /** What `read` finds nearest to each home. The details may come above or below the address, but alike for the whole email. */
  const around = read => {
    const find = (from, to) => lines.slice(from, to).map(read).find(value => value != null) ?? null;
    const own = homes.map(home => find(home.first, home.last + 1));
    const below = homes.map((home, i) => own[i] ?? find(home.last + 1, homes[i + 1]?.first));
    const above = homes.map((home, i) => own[i] ?? find(i ? homes[i - 1].last + 1 : 0, home.first));
    const count = list => list.filter(value => value != null).length;
    return count(above) > count(below) ? above : below;
  };
  const prices = around(({ text }) => (LIMITS.test(text) ? null : text.replace(ADDRESS, '').match(PRICE)?.[0].trim() ?? null));
  const bedrooms = around(({ text }) => {
    const found = LIMITS.test(text) ? null : text.replace(ADDRESS, '').match(BEDROOMS);
    return found ? Number(found[1] ?? found[2]) : null;
  });
  const links = around(({ link }) => link || null);

  return homes.map((home, i) => {
    const under = lines[home.last + 1]?.text ?? '';
    return {
      address: home.address, place: PLACE.test(under) && !PRICE.test(under) ? under : '',
      price: prices[i], bedrooms: bedrooms[i], link: links[i] ?? '',
    };
  }).filter(home => home.price != null || home.bedrooms != null); // a sender's own address in the footer has neither
}

/** The first amount in a price: "Offers over $1.2M" is 1200000, "Auction" is null. */
export function amount(price) {
  if (typeof price === 'number') return price;
  const found = /\$\s*(\d[\d,]*(?:\.\d+)?)\s*(m(?:il(?:lion)?)?\b|k\b)?/i.exec(price ?? '');
  if (!found) return null;
  const unit = { m: 1e6, k: 1e3 }[found[2]?.[0].toLowerCase()] ?? 1;
  return Math.round(Number(found[1].replaceAll(',', '')) * unit);
}
