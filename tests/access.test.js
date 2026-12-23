import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signedIn } from '../worker/access.js';

const ACCESS_ISSUER = 'https://team.example', ACCESS_AUD = 'this-app', env = { ACCESS_ISSUER, ACCESS_AUD };
const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
const ours = await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify']);
const theirs = await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', ours.publicKey);
globalThis.fetch = async () => Response.json({ keys: [{ ...jwk, kid: 'k' }] });

const encode = value => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');
async function request(claims = {}, { key = ours, header = {} } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${encode({ alg: 'RS256', kid: 'k', ...header })}.${encode({ iss: ACCESS_ISSUER, aud: [ACCESS_AUD], iat: now, nbf: now, exp: now + 60, ...claims })}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, new TextEncoder().encode(body));
  return new Request('https://site.example/my/', { headers: { 'Cf-Access-Jwt-Assertion': `${body}.${Buffer.from(signature).toString('base64url')}` } });
}

test('a valid token is let in', async () => assert.equal(await signedIn(await request(), env), true));

test('everything else is refused', async () => {
  const refused = {
    'no token': new Request('https://site.example/my/'),
    'not a token': new Request('https://site.example/my/', { headers: { 'Cf-Access-Jwt-Assertion': 'a.b.c' } }),
    expired: await request({ exp: 1 }), 'no expiry': await request({ exp: undefined }), 'not yet valid': await request({ nbf: 9e9 }),
    'another application': await request({ aud: ['other'] }), 'another team': await request({ iss: 'https://other.example' }),
    'another key': await request({}, { key: theirs }), 'unknown key': await request({}, { header: { kid: 'x' } }), 'no algorithm': await request({}, { header: { alg: 'none' } }),
  };
  for (const [name, req] of Object.entries(refused)) assert.equal(await signedIn(req, env), false, name);
  assert.equal(await signedIn(await request({ aud: [''] }), { ACCESS_ISSUER, ACCESS_AUD: '' }), false, 'not set up');
});
