/**
 * The parts of the site that need a server. Other pages are static and never reach this code.
 *
 *   /my/en/, /my/zh/  the home finder, with the owner's homes from D1 instead of the browser's
 *   /my/api/          reads and saves them
 *   /news/items.json  the summarised housing news and neighbourhood posts
 *   /news/posts       receives neighbourhood posts from the owner's computer
 *   email             listing alerts forwarded to the site's own address
 */
import PostalMime from 'postal-mime';
import { createScorer } from '../public/homes/score.js';
import { signedIn } from './access.js';
import { forwardingRequest, linesOf, readListings, senderOf } from './alerts.js';
import { newsResponse, update } from './news.js';
import { localItems, receive, summarisePosts } from './posts.js';
import { addListing, logEmail, open, readAll, removeHome, saveHome, saveSettings } from './store.js';

const PRIVATE = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };
const reply = (body, status = 200) => Response.json(body, { status, headers: PRIVATE });

async function api(request, path, env) {
  const db = await open(env);
  const route = `${request.method} ${path.split('/')[0]}`;
  if (route === 'GET homes') return reply(await readAll(db));

  // A form on another site cannot send this type, so it cannot change anything in the owner's name.
  if (request.headers.get('Content-Type') !== 'application/json') return reply({ error: 'JSON only' }, 415);
  const id = decodeURIComponent(path.split('/')[1] ?? '');
  if (route === 'PUT settings') await saveSettings(db, await request.json());
  else if (route === 'PUT homes' && id) await saveHome(db, id, await request.json());
  else if (route === 'DELETE homes' && id) await removeHome(db, id);
  else return reply({ error: 'Not found' }, 404);
  return reply({ ok: true });
}

/** Finds a listing's address in the site's own address files. */
async function locate(scorer, { address, place }) {
  for (const text of [address, place && `${address}, ${place}`]) {
    const { matches, sure } = text ? await scorer.findAddress(text) : {};
    if (sure) return matches[0];
  }
  return null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/news/items.json' && env.NEWS) return newsResponse(env, await localItems(env));
    if (url.pathname === '/news/posts' && request.method === 'POST' && env.NEWS) return receive(request, env);
    if (!/^\/my(\/|$)/.test(url.pathname)) return env.ASSETS.fetch(request); // an address with no page: 404
    if (!await signedIn(request, env)) return new Response('Sign-in required', { status: 403, headers: PRIVATE });
    if (!env.DB) return new Response('The database is not set up', { status: 503, headers: PRIVATE });

    if (url.pathname.startsWith('/my/api/')) return api(request, url.pathname.slice('/my/api/'.length), env);
    const [, language] = url.pathname.match(/^\/my\/(en|zh)\/$/) ?? [];
    if (!language) return Response.redirect(new URL('/my/en/', url), 302);
    const page = await env.ASSETS.fetch(new URL(`/${language}/homes/`, url));
    return new Response(page.body, { status: page.status, headers: { ...PRIVATE, 'Content-Type': 'text/html; charset=utf-8' } });
  },

  async scheduled(event, env) {
    await update(env);
    await summarisePosts(env);
  },

  async email(message, env) {
    const db = await open(env);
    const email = await PostalMime.parse(message.raw);
    const from = email.from?.address ?? '', subject = email.subject ?? '';
    const log = { id: email.messageId ?? crypto.randomUUID(), subject, sender: senderOf(from) ?? from };

    const request = forwardingRequest({ from, subject, text: email.text });
    if (request) return logEmail(db, { ...log, status: 'confirm', detail: JSON.stringify(request) });
    if (!senderOf(from)) return logEmail(db, { ...log, status: 'unknown sender' });

    const listings = readListings(email);
    const scorer = createScorer(async path => {
      const response = await env.ASSETS.fetch(`https://assets/${path}`);
      return response.ok ? response.json() : null;
    });
    for (const listing of listings) await addListing(db, log.sender, listing, await locate(scorer, listing));
    // Kept for a while so that the rules can be fixed when an email cannot be read.
    const unread = linesOf(email).map(line => line.text).join('\n').slice(0, 20_000);
    return logEmail(db, { ...log, listings: listings.length, ...(listings.length ? { status: 'read' } : { status: 'nothing found', detail: unread }) });
  },
};
