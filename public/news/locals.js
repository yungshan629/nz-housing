/** Links to the places where residents of a suburb talk. Nothing is collected: each link opens the site's own search or page. */
const SUBREDDITS = {
  Auckland: 'auckland', Wellington: 'Wellington', 'Lower Hutt': 'Wellington', 'Upper Hutt': 'Wellington', Porirua: 'Wellington',
  Christchurch: 'chch', Hamilton: 'thetron', Tauranga: 'Tauranga', Dunedin: 'dunedin',
};
/** Cities whose Neighbourly suburb pages are known to follow this address pattern. */
const NEIGHBOURLY = ['Auckland', 'Wellington', 'Christchurch', 'Hamilton'];

const simple = text => text.normalize('NFD').replace(/\p{M}/gu, '');
const slug = text => simple(text).toLowerCase().replace(/['’]/g, '').replace(/[^a-z\d]+/g, '-');

export function localLinks(suburb, city) {
  const place = suburb === city ? suburb : `${suburb} ${city}`;
  const subreddit = SUBREDDITS[city];
  const links = {
    facebook: `https://www.facebook.com/search/groups/?${new URLSearchParams({ q: `${simple(suburb)} community` })}`,
    reddit: `https://www.reddit.com/r/${subreddit ?? 'newzealand'}/search/?${new URLSearchParams({ q: `"${simple(suburb)}"`, restrict_sr: '1', sort: 'new' })}`,
    x: `https://x.com/search?${new URLSearchParams({ q: suburb === city ? `"${simple(suburb)}" NZ` : `"${simple(suburb)}" ${simple(city)}`, f: 'live' })}`,
  };
  if (NEIGHBOURLY.includes(city)) links.neighbourly = `https://www.neighbourly.co.nz/public/${slug(city)}/${slug(suburb)}`;
  return { place, subreddit: subreddit ?? 'newzealand', links };
}

/** Finds "Glendene, Auckland" or "glendene" in { city: [suburb] }. A name that several cities share needs its city. */
export function findSuburb(cities, text) {
  const [suburb, city] = text.split(',').map(part => simple(part).trim().toLowerCase());
  const found = Object.entries(cities).flatMap(([name, suburbs]) => (!city || simple(name).toLowerCase() === city
    ? suburbs.filter(s => simple(s).toLowerCase() === suburb).map(s => ({ suburb: s, city: name })) : []));
  return suburb && found.length === 1 ? found[0] : null;
}
