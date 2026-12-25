/** The releases here are made up, in the layouts the sources use. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHECK, forecastsAsFact, newsResponse, plain, readAnswer, readCheck, readFeed, readStats, readStatsArticle, SOURCES, strayFigures, update } from '../worker/news.js';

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

test('a forecast figure must not become a fact', () => {
  const source = 'The OCR rose to 3.00%. Banks held rates steady despite the RBNZ lifting its terminal OCR track to 3.5%. Prices are up 10%.';
  assert.deepEqual(forecastsAsFact('Prices rose 10%. Banks held rates despite the RBNZ raising the OCR to 3.5%.', source), [3.5]);
  assert.deepEqual(forecastsAsFact('儘管央行將 OCR 提升至 3.5%，銀行仍維持利率。', source), [3.5]);
  assert.deepEqual(forecastsAsFact('The OCR is 3.00% and is expected to peak at 3.5%.\n央行預測 OCR 會升到 3.5%。', source), []);
});

test('answers that cannot be used', () => {
  const read = (changes, source = '104 homes') => readAnswer(JSON.stringify({ ...good, ...changes }), source);
  assert.equal(read({}).found.titleZh, '新房');
  assert.match(read({ zh: '共有 105 戶。' }).problems[0], /105/);
  assert.match(read({ zh: '同意書有 104 戶。' }).problems[0], /同意書/);
  assert.equal(read({ zh: '新西蘭通脹，RBNZ 加息，官方現金利率（OCR）104。' }).found.zh, '紐西蘭通膨，央行 升息，OCR104。');
  assert.equal(read({ topic: 'other' }).problems.length, 1);
  assert.equal(read({ en: '' }).problems.length, 1);
  assert.deepEqual(read({ relevant: false }), { found: { relevant: false } });
  assert.equal(readAnswer('no answer', '').problems.length, 1);
  assert.deepEqual(readCheck('{"errors":[]}'), []);
  assert.equal(readCheck('fine').length, 1);
});

/** `errors` is what the second reading answers, one entry for each time it is asked; after that it finds nothing. */
function setUp(pages, answer, errors = []) {
  const store = new Map();
  const env = {
    NEWS: { get: async key => JSON.parse(store.get(key) ?? 'null'), put: async (key, value) => { store.set(key, value); } },
    AI: {
      calls: 0,
      async run(model, { messages }) {
        const content = messages[0].content === CHECK ? { errors: errors.shift() ?? [] } : (this.calls++, answer);
        return { choices: [{ message: { content: JSON.stringify(content) } }] };
      },
    },
  };
  globalThis.fetch = async url => (url in pages ? new Response(pages[url]) : new Response('', { status: 403 }));
  return env;
}
const RELEASES = SOURCES.rbnz.url;
const show = async env => (await newsResponse(env)).json();

test('a run stores new releases once, and leaves out old and unrelated ones', async () => {
  const env = setUp({
    [RELEASES]: feed(['Housing', 'https://example.com/release/new', 'Tue, 01 Dec 2026 08:00:00 +1300'], ['Talk', 'https://example.com/release/talk', 'Tue, 01 Dec 2026 08:00:00 +1300'],
      ['Old housing', 'https://example.com/release/old', 'Tue, 02 Dec 2025 08:00:00 +1300']),
    'https://example.com/release/new': '<main>There are 104 homes.</main>',
  }, good);
  for (let i = 0; i < 4; i++) await update(env, NOW + i);
  const { items, checked, failing } = await show(env);
  assert.deepEqual(items.map(item => [item.title, item.topic, item.zh]), [['Housing', 'supply', '共有 104 戶。']]);
  assert.equal(checked, new Date(NOW + 2).toISOString());
  assert.equal(failing.includes('rbnz'), false);
  for (let i = 1; i < 20; i++) await update(env, NOW + i * 36e5);
  assert.equal(env.AI.calls, 1);
});

test('headlines are kept as published, without the model, and for two weeks', async () => {
  const env = setUp({
    [SOURCES.herald.url]: feed(['House &amp; land', 'https://www.nzherald.co.nz/a', 'Fri, 18 Dec 2026 08:00:00 +0000'], ['Older', 'https://www.nzherald.co.nz/b', 'Tue, 01 Dec 2026 08:00:00 +0000']),
  }, good);
  for (let i = 0; i < 20; i++) await update(env, NOW + i * 9e5);
  const { items } = await show(env);
  assert.deepEqual(items.map(item => [item.title, item.outlet]).sort(), [['House & land', 'NZ Herald']]);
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
  for (let i = 0; i < 5; i++) await update(env, NOW + i * 9e5);
  assert.ok(sent < 20, `${sent} parts read`);
  const { items } = await show(env);
  assert.equal(items.length, 3);
  assert.equal(items.find(item => item.title === 'Episode 0').link, 'https://www.buzzsprout.com/839155/episodes/0');
});

test('the ministry is read from its site map, with titles from the pages', async () => {
  const env = setUp({
    [SOURCES.hud.url]: '<urlset><url><loc>https://www.hud.govt.nz/news/a</loc><lastmod>2026-12-10T10:00:00+13:00</lastmod></url><url><loc>https://www.hud.govt.nz/news/edited</loc><lastmod>2026-12-11T10:00:00+13:00</lastmod></url><url><loc>https://www.hud.govt.nz/news/gone</loc><lastmod>2026-12-11T10:00:00+13:00</lastmod></url><url><loc>https://www.hud.govt.nz/about</loc><lastmod>2026-12-10T10:00:00+13:00</lastmod></url></urlset>',
    'https://www.hud.govt.nz/news/a': '<main><h1>Plan released</h1><p>Published 02 Dec 26</p><p>There are 104 homes.</p></main>',
    'https://www.hud.govt.nz/news/edited': '<main><h1>Old plan</h1><p>Published 02 Dec 24</p><p>There are 104 homes.</p></main>',
  }, good);
  for (let i = 0; i < 6; i++) await update(env, NOW + i * 9e5);
  assert.deepEqual((await show(env)).items.map(item => [item.title, item.source, item.date.slice(0, 10)]), [['Plan released', 'hud', '2026-12-02']]);
});

test('a source that refuses is reported, and the others go on', async () => {
  const env = setUp({}, good);
  for (let i = 0; i < 7; i++) await update(env, NOW + i * 9e5);
  assert.deepEqual((await show(env)).failing.sort(), ['NZ Herald', 'cotality', 'hud', 'rbnz', 'stats']);
});

test('a summary that the second reading rejects is written again', async () => {
  const env = setUp({ [RELEASES]: feed(['Housing', 'https://example.com/release/new', 'Tue, 01 Dec 2026 08:00:00 +1300']), 'https://example.com/release/new': '<main>There are 104 homes.</main>' }, good, [['Wrong place.']]);
  for (let i = 0; i < 4; i++) await update(env, NOW + i);
  assert.equal((await show(env)).items[0].zh, '共有 104 戶。');
  assert.equal(env.AI.calls, 2);
});

test('after repeated failures only the title and link are kept', async () => {
  const env = setUp({ [RELEASES]: feed(['Housing', 'https://example.com/release/new', 'Tue, 01 Dec 2026 08:00:00 +1300']) }, { ...good, zh: '共有 999 戶。' });
  for (let i = 0; i < 40; i++) await update(env, NOW + i * 36e5);
  const { items } = await show(env);
  assert.deepEqual(items.map(item => [item.title, item.zh]), [['Housing', undefined]]);
  assert.equal(env.AI.calls, 4);
});

test('a used-up quota costs no try, and what was done is kept', async () => {
  const release = n => [`Housing ${n}`, `https://example.com/release/${n}`, 'Tue, 01 Dec 2026 08:00:00 +1300'];
  const env = setUp({ [RELEASES]: feed(release(1), release(2)), 'https://example.com/release/1': '104 homes', 'https://example.com/release/2': '104 homes' }, good);
  const run = env.AI.run;
  env.AI.run = function limited(...args) { if (this.calls >= 1 && args[1].messages[0].content !== CHECK) throw new Error('quota'); return run.apply(this, args); };
  for (let i = 0; i < 30; i++) await update(env, NOW + i * 36e5);
  assert.deepEqual((await show(env)).items.map(item => [item.title, item.pending]), [['Housing 1', undefined], ['Housing 2', true]]);
  assert.deepEqual((await show(env)).failing.includes('rbnz'), false);
  env.AI.run = run;
  for (let i = 30; i < 45; i++) await update(env, NOW + i * 36e5);
  assert.deepEqual((await show(env)).items.map(item => item.zh), ['共有 104 戶。', '共有 104 戶。']);
});
