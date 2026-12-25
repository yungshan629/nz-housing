/**
 * Sends neighbourhood posts and local stories to the news page. Needs Node 20 or later and no packages.
 *
 *   node send.mjs key               makes the key pair once and prints the public half, for POSTS_KEY in wrangler.jsonc
 *   node send.mjs send items.json   signs the list and sends it
 *
 * items.json is { schema: 1, collected_at, items: [{ kind, city, suburb, source, title, url, published_at, excerpt }] };
 * the README explains the fields. A list collected more than an hour ago is refused.
 * NEWS_SITE is the site's address. The private key stays in ~/.config/nz-housing/ on this computer.
 */
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const FOLDER = process.env.NEWS_KEY_FOLDER ?? join(homedir(), '.config', 'nz-housing'), KEY = join(FOLDER, 'news-key.pem');
const [command, file] = process.argv.slice(2);

if (command === 'key') {
  if (!existsSync(KEY)) {
    mkdirSync(FOLDER, { recursive: true, mode: 0o700 });
    writeFileSync(KEY, generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  }
  const { x } = createPublicKey(readFileSync(KEY)).export({ format: 'jwk' });
  console.log(Buffer.from(x, 'base64url').toString('base64'));
} else if (command === 'send' && file && process.env.NEWS_SITE) {
  const body = readFileSync(file);
  const signature = sign(null, body, createPrivateKey(readFileSync(KEY))).toString('base64');
  const response = await fetch(new URL('/news/posts', process.env.NEWS_SITE), { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Signature': signature } });
  console.log(response.status, await response.text());
  process.exitCode = response.ok ? 0 : 1;
} else {
  console.error('Usage: node send.mjs key | NEWS_SITE=https://… node send.mjs send items.json');
  process.exitCode = 2;
}
