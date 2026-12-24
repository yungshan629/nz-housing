import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSuburb, localLinks } from '../public/news/locals.js';

const CITIES = { Auckland: ['Glendene', 'Ōtāhuhu', 'Avondale'], Christchurch: ['Avondale'], Gore: ['Gore'] };

test('suburbs are found without macrons, and shared names need a city', () => {
  assert.deepEqual(findSuburb(CITIES, 'otahuhu'), { suburb: 'Ōtāhuhu', city: 'Auckland' });
  assert.equal(findSuburb(CITIES, 'Avondale'), null);
  assert.deepEqual(findSuburb(CITIES, 'avondale, christchurch'), { suburb: 'Avondale', city: 'Christchurch' });
  assert.equal(findSuburb(CITIES, ''), null);
});

test('links of a suburb', () => {
  const { links, subreddit } = localLinks('Ōtāhuhu', 'Auckland');
  assert.equal(subreddit, 'auckland');
  assert.equal(links.neighbourly, 'https://www.neighbourly.co.nz/public/auckland/otahuhu');
  assert.equal(links.facebook, 'https://www.facebook.com/search/groups/?q=Otahuhu+community');
  assert.equal(new URL(links.reddit).searchParams.get('q'), '"Otahuhu"');
  const gore = localLinks('Gore', 'Gore');
  assert.equal(gore.subreddit, 'newzealand');
  assert.equal(gore.links.neighbourly, undefined);
});
