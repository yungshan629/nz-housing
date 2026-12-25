/** The posts here are made up. */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { group, localItems, receive, summarisePosts } from '../worker/posts.js';

const NOW = Date.now(), day = n => new Date(NOW - n * 864e5).toISOString();
const post = (n, changes = {}) => ({ kind: 'community', source: 'Reddit', city: 'Auckland', suburb: 'Glen Eden', published_at: day(n), url: `https://example.com/${n}`, title: `Trains ${n}`, excerpt: 'SECRET 3 trains were late.', ...changes });
const good = { relevant: true, en: 'A resident says 3 trains were late.', title_zh: '火車', zh: '有居民說 3 班火車誤點。' };

function setUp(answer) {
  const store = new Map();
  return {
    NEWS: { get: async key => JSON.parse(store.get(key) ?? 'null'), put: async (key, value) => { store.set(key, value); } },
    AI: { calls: 0, async run() { this.calls++; if (!answer) throw new Error('quota'); return { choices: [{ message: { content: JSON.stringify(answer) } }] }; } },
  };
}
const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
const base64 = buffer => Buffer.from(buffer).toString('base64');
const KEY = base64(await crypto.subtle.exportKey('raw', pair.publicKey));
async function send(env, items, { sent = new Date(NOW).toISOString(), change = '' } = {}) {
  const body = JSON.stringify({ schema: 1, collected_at: sent, items });
  const signature = base64(await crypto.subtle.sign('Ed25519', pair.privateKey, Buffer.from(body)));
  return receive(new Request('https://example.com/news/posts', { method: 'POST', body: body + change, headers: { 'X-Signature': signature } }), env, NOW);
}

test('only signed and recent lists are taken', async () => {
  const env = setUp(good);
  assert.equal((await send(env, [post(1)])).status, 403); // no key set
  env.POSTS_KEY = KEY;
  assert.equal((await send(env, [post(1)], { change: ' ' })).status, 403);
  assert.equal((await send(env, [post(1)], { sent: day(1) })).status, 403);
  assert.deepEqual(await (await send(env, [post(1), post(2, { url: 'javascript:alert(1)' }), post(90)])).json(), { received: 1, refused: 2 });
});

test('posts are summarised once, and their text stays private', async () => {
  const env = { ...setUp(good), POSTS_KEY: KEY };
  const story = post(0, { kind: 'news', source: 'RNZ', title: 'Bus stop moves | RNZ' });
  await send(env, [post(1), post(2), story]);
  assert.deepEqual((await localItems(env)).map(item => item.title), ['Bus stop moves']);
  await send(env, [post(1), post(3)]);
  for (let i = 0; i < 5; i++) await summarisePosts(env, NOW);
  const items = await localItems(env);
  assert.deepEqual(items.map(item => [item.title, item.zh]), [['Bus stop moves', undefined], ...[1, 2, 3].map(n => [`Trains ${n}`, good.zh])]);
  assert.doesNotMatch(JSON.stringify(items), /SECRET/);
  assert.equal(env.AI.calls, 3);
});

test('unrelated posts are dropped, and the day has a limit', async () => {
  const env = { ...setUp({ relevant: false }), POSTS_KEY: KEY };
  await send(env, Array.from({ length: 40 }, (_, n) => post(n)));
  for (let i = 0; i < 20; i++) await summarisePosts(env, NOW);
  assert.equal(env.AI.calls, 30);
  assert.deepEqual(await localItems(env), []);
});

test('a used-up quota waits an hour and loses nothing', async () => {
  const env = { ...setUp(null), POSTS_KEY: KEY };
  await send(env, [post(1)]);
  await summarisePosts(env, NOW);
  await summarisePosts(env, NOW + 6e5);
  assert.equal(env.AI.calls, 1);
  env.AI = setUp(good).AI;
  await summarisePosts(env, NOW + 37e5);
  assert.equal((await localItems(env)).length, 1);
});

test('stories of one event are grouped', () => {
  const story = (title, changes) => ({ title, site: 'x', link: title, city: 'Auckland', suburb: 'Glen Eden', date: day(1), ...changes });
  const events = group([story('Bus crashes into Auckland house'), story('Bus crash: Glen Eden home damaged', { site: 'y', date: day(2) }), story('Live: bus crashes into house'), story('Woman arrested at Glen Eden station'),
    story('Bus crashes into house', { city: 'Wellington', suburb: '' }), story('Bus crashes into house again', { date: day(9) })]);
  assert.deepEqual(events.map(event => event.also.length), [1, 0, 0, 0]);
});

test('the sending script and the site agree on the signature', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'news-')), script = new URL('../pipeline/local/send.mjs', import.meta.url).pathname;
  const run = (args, more) => promisify(execFile)(process.execPath, [script, ...args], { env: { ...process.env, NEWS_KEY_FOLDER: folder, NO_PROXY: '127.0.0.1', ...more } });
  const env = { ...setUp(good), POSTS_KEY: (await run(['key'])).stdout.trim() };
  assert.equal((await run(['key'])).stdout.trim(), env.POSTS_KEY);
  const server = createServer(async (request, response) => {
    const body = Buffer.concat(await request.toArray());
    const answer = await receive(new Request('https://example.com/news/posts', { method: 'POST', body, headers: { 'X-Signature': request.headers['x-signature'] } }), env);
    response.writeHead(answer.status).end(await answer.text());
  }).listen(0, '127.0.0.1');
  await new Promise(done => server.once('listening', done));
  writeFileSync(join(folder, 'items.json'), JSON.stringify({ schema: 1, collected_at: new Date().toISOString(), items: [post(1)] }));
  const { stdout } = await run(['send', join(folder, 'items.json')], { NEWS_SITE: `http://127.0.0.1:${server.address().port}` });
  server.close();
  assert.match(stdout, /^200 {"received":1,"refused":0}/);
});
