/** The releases here are made up, in the layouts the sources use. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newsResponse, plain, readAnswer, readFeed, readStats, readStatsArticle, SOURCES, strayFigures, update } from '../worker/news.js';

const NOW = Date.parse('2026-12-20T00:00:00Z');
const feed = (...items) => `<rss><channel><title>x</title>${items.map(([title, link, date]) => `<item><title>${title}</title><link>${link}</link>
  <description>&lt;p&gt;About &amp;amp; more&lt;/p&gt;</description><pubDate>${date}</pubDate><guid>Buzzsprout-${link.split('/').at(-1)}</guid></item>`).join('')}</channel></rss>`;
const good = { relevant: true, topic: 'supply', en: 'There are 104 homes.', title_zh: '新房', zh: '共有 104 戶。' };

test('feeds, with escaped and CDATA text', () => {
  const [item] = readFeed(feed(['Homes &amp; land', 'https://example.com/a', 'Tue, 20 Oct 2026 08:15:00 +1300']));
  assert.deepEqual(item, { title: 'Homes & land', link: 'https://example.com/a', date: new Date('2026-10-19T19:15:00Z'), id: 'Buzzsprout-a', about: 'About & more' });
  assert.equal(readFeed('<item><title><![CDATA[A & B]]></title><link>x</link></item>')[0].title, 'A & B');
});

test('Stats NZ pages', () => {
  const page = data => `<div id="pageViewData" data-value="${JSON.stringify(data).replaceAll('&', '&amp;').replaceAll('"', '&quot;')}"></div>`;
  const [item] = readStats(page({ PaginatedBlockPages: [{ Title: 'Homes ', PageLink: '/news/homes/', PageDate: '2026-12-02 10:45:00', MetaDescription: '"Up"' }] }));
  assert.deepEqual([item.title, item.link, item.about, item.date.toISOString()], ['Homes', 'https://www.stats.govt.nz/news/homes/', '"Up"', '2026-12-02T00:00:00.000Z']);
  assert.equal(readStatsArticle(page({ PageBlocks: [{ ClassName: 'TextBlock', Content: '<p>1 &amp; 2</p>' }, { ClassName: 'GraphTableBlock' }] })), '1 & 2');
});

test('the text of a page without its menus', () => {
  assert.equal(plain('<nav>Menu</nav><main><h1>Title</h1><script>x()</script><p>One  two&nbsp;three</p></main><footer>Foot</footer>'), 'Title\nOne two three');
});

test('figures must be in the release', () => {
  const source = 'In October, 40,730 homes were consented, up 15 percent. Three towns share $4.5 billion and $580,000.';
  assert.deepEqual(strayFigures('10 月有 40,730 戶，增加 15%，3 個城鎮共得 45 億紐幣和 58 萬紐幣', source), []);
  assert.deepEqual(strayFigures('40,731 homes, up 16%, for $4.5 million', source), [40731, 16, 4.5e6]);
});

test('answers that cannot be used', () => {
  const read = (changes, source = '104 homes') => readAnswer(JSON.stringify({ ...good, ...changes }), source);
  assert.equal(read({}).titleZh, '新房');
  assert.equal(read({ zh: '共有 105 戶。' }), null);
  assert.equal(read({ topic: 'other' }), null);
  assert.equal(read({ en: '' }), null);
  assert.deepEqual(read({ relevant: false }), { relevant: false });
  assert.equal(readAnswer('no answer', ''), null);
});

function setUp(pages, answer) {
  const store = new Map();
  const env = {
    NEWS: { get: async key => JSON.parse(store.get(key) ?? 'null'), put: async (key, value) => { store.set(key, value); } },
    AI: { calls: 0, async run() { this.calls++; return { choices: [{ message: { content: JSON.stringify(answer) } }] }; } },
  };
  globalThis.fetch = async url => (url in pages ? new Response(pages[url]) : new Response('', { status: 403 }));
  return env;
}
const HOUSING = SOURCES['beehive-housing'].url;
const show = async env => (await newsResponse(env)).json();

test('a run stores new releases once, and leaves out speeches and old ones', async () => {
  const env = setUp({
    [HOUSING]: feed(['New', 'https://example.com/release/new', 'Tue, 01 Dec 2026 08:00:00 +1300'], ['Talk', 'https://example.com/speech/talk', 'Tue, 01 Dec 2026 08:00:00 +1300'],
      ['Old', 'https://example.com/release/old', 'Tue, 02 Dec 2025 08:00:00 +1300']),
    'https://example.com/release/new': '<main>There are 104 homes.</main>',
  }, good);
  await update(env, NOW);
  const { items, checked, failing } = await show(env);
  assert.deepEqual(items.map(item => [item.title, item.topic, item.zh]), [['New', 'supply', '共有 104 戶。']]);
  assert.equal(checked, new Date(NOW).toISOString());
  assert.deepEqual(failing, []);
  for (let i = 1; i < 20; i++) await update(env, NOW + i * 36e5);
  assert.equal(env.AI.calls, 1);
});

test('headlines are kept as published, without the model, and only from chosen outlets', async () => {
  const story = (title, domain) => ({ title, domain, url: `https://${domain}/${title.length}`, seendate: '20261218T010000Z' });
  const env = setUp({
    [SOURCES.herald.url]: feed(['House &amp; land', 'https://www.nzherald.co.nz/a', 'Fri, 18 Dec 2026 08:00:00 +0000'], ['Older', 'https://www.nzherald.co.nz/b', 'Tue, 01 Dec 2026 08:00:00 +0000']),
    [SOURCES.gdelt.url]: JSON.stringify({ articles: [story('Rents fall', 'www.rnz.co.nz'), story('Rents rise', 'thespinoff.co.nz'), story('Rugby', 'www.rnz.co.nz'), story('House & land', 'www.stuff.co.nz')] }),
  }, good);
  for (let i = 0; i < 20; i++) await update(env, NOW + i * 9e5);
  const { items } = await show(env);
  assert.deepEqual(items.map(item => [item.title, item.outlet]).sort(), [['House & land', 'NZ Herald'], ['Rents fall', 'RNZ']]);
  assert.equal(env.AI.calls, 0);
  for (let i = 0; i < 20; i++) await update(env, NOW + 15 * 864e5 + i * 9e5);
  assert.deepEqual((await show(env)).items, []);
});

test('only the start of a long podcast feed is read', async () => {
  const episodes = Array.from({ length: 50 }, (_, i) => [`Episode ${i}`, `https://example.com/${i}`, 'Fri, 18 Dec 2026 08:00:00 +0000']);
  const env = setUp({}, { ...good, en: 'Notes.', zh: '說明。' });
  const chunks = feed(...episodes).split(/(?<=<\/item>)/);
  let sent = 0;
  const refuse = globalThis.fetch;
  globalThis.fetch = async url => (url === SOURCES.cotality.url
    ? new Response(new ReadableStream({ pull(c) { if (sent < chunks.length) c.enqueue(new TextEncoder().encode(chunks[sent++])); else c.close(); } })) : refuse(url));
  for (let i = 0; i < 7; i++) await update(env, NOW + i * 9e5);
  assert.ok(sent < 20, `${sent} parts read`);
  const { items } = await show(env);
  assert.equal(items.length, 4);
  assert.equal(items.find(item => item.title === 'Episode 0').link, 'https://www.buzzsprout.com/839155/episodes/0');
});

test('a source that refuses is reported, and the others go on', async () => {
  const env = setUp({}, good);
  for (let i = 0; i < 7; i++) await update(env, NOW + i * 9e5);
  assert.deepEqual((await show(env)).failing.sort(), ['GDELT', 'NZ Herald', 'beehive', 'cotality', 'rbnz', 'stats']);
});

test('after three failed summaries only the title and link are kept', async () => {
  const env = setUp({ [HOUSING]: feed(['New', 'https://example.com/release/new', 'Tue, 01 Dec 2026 08:00:00 +1300']) }, { ...good, zh: '共有 999 戶。' });
  for (let i = 0; i < 40; i++) await update(env, NOW + i * 36e5);
  const { items } = await show(env);
  assert.deepEqual(items.map(item => [item.title, item.zh]), [['New', undefined]]);
  assert.equal(env.AI.calls, 3);
});
