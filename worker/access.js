/** Checks that Cloudflare Access let a request through. Without a valid token there is no private area. */
const KEYS_FOR = 60 * 60 * 1000;
let cached = { issuer: null, until: 0, keys: [] };

const bytes = text => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const json = text => JSON.parse(new TextDecoder().decode(bytes(text)));

async function signingKey(issuer, kid) {
  const known = () => cached.issuer === issuer && cached.keys.find(key => key.kid === kid);
  if (!known() || Date.now() > cached.until) {
    const response = await fetch(`${issuer}/cdn-cgi/access/certs`);
    if (!response.ok) throw new Error(`Access keys: ${response.status}`);
    cached = { issuer, until: Date.now() + KEYS_FOR, keys: (await response.json()).keys };
  }
  return known();
}

/** Whether the request carries a token that Access signed for this application. */
export async function signedIn(request, { ACCESS_ISSUER, ACCESS_AUD }) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!ACCESS_ISSUER || !ACCESS_AUD || !token) return false;
  try {
    const [header, payload, signature] = token.split('.');
    const { alg, kid } = json(header), claims = json(payload), now = Date.now() / 1000;
    if (alg !== 'RS256' || claims.iss !== ACCESS_ISSUER || ![claims.aud].flat().includes(ACCESS_AUD)) return false;
    if (!(claims.exp > now) || claims.nbf > now + 60) return false;
    const jwk = await signingKey(ACCESS_ISSUER, kid);
    if (!jwk) return false;
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, algorithm, false, ['verify']);
    return await crypto.subtle.verify(algorithm, key, bytes(signature), new TextEncoder().encode(`${header}.${payload}`));
  } catch (error) {
    console.error('Access token refused:', error.message);
    return false;
  }
}
