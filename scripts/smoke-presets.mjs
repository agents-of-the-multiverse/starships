// A headless walk of "Sign in with AOTM" and "My presets" on the standalone site (Playwright), with a
// fake identity provider (Zitadel's paths: discovery, device sign-in, token endpoint, JWKS; it signs
// real RS256 ID tokens) and a fake presets service (invented presets). Serves web/ on a local port with an
// account.json that points at them.
//  A. Signed out: a sign-in link in the footer, and no trace of any presets.
//  B. Device sign-in: the code, then signed in; the account's presets in a picker; a hull preset and
//     a whole plan load into the plan through ship-drawing:load; Undo takes the last one back.
//  C. An account with no presets (the service answers 404): signed in, and still no trace.
//  D. Sign out: the picker goes.
//   node scripts/smoke-presets.mjs        screenshots in test-results/ (or $SHOTS)
// PRESETS_SERVICE=<url> asks a real starships-presets instead of the fake one (it must trust this
// issuer: PRESETS_OIDC_ISSUER=http://127.0.0.1:$P_ISSUER, audience smoke-client); PRESET_HULL and
// PRESET_PLAN then name two of its preset ids, and OWNER the account that has them.
// Needs `playwright` (npm i --no-save playwright@1.49.1).
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { generateKeyPairSync, createSign, createVerify, randomUUID } from 'node:crypto';
import { join, extname, normalize } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const WEB = join(ROOT, 'web');
const SHOTS = process.env.SHOTS || join(ROOT, 'test-results');
mkdirSync(SHOTS, { recursive: true });
const P = Number(process.env.P_EDITOR || 4331), PI = Number(process.env.P_ISSUER || 4332), PS = Number(process.env.P_SERVICE || 4333);
const SITE = `http://127.0.0.1:${P}`, ISS = `http://127.0.0.1:${PI}`;
const SERVICE = process.env.PRESETS_SERVICE || `http://127.0.0.1:${PS}`;
const CLIENT = 'smoke-client';
const OWNER = process.env.OWNER || 'owner@example.org';
const HULL = process.env.PRESET_HULL || 'lantern', PLAN = process.env.PRESET_PLAN || 'mule';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const send = (rsp, status, body, headers = {}) => { rsp.writeHead(status, { 'content-type': 'application/json', ...headers }); rsp.end(typeof body === 'string' ? body : JSON.stringify(body)); };
const listen = (handler, port) => new Promise((res) => { const s = createServer(handler); s.listen(port, '127.0.0.1', () => res(s)); });
const body = (req) => new Promise((res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => res(new URLSearchParams(b))); });

// ---------------------------------------------------------------- the site, with its account.json
const seen = [];   // every request with an Authorization header: where the token went
const site = await listen((req, rsp) => {
  const path = decodeURIComponent(req.url.split('?')[0]);
  if (req.headers.authorization) seen.push(`site ${path}`);
  if (path === '/account.json') return send(rsp, 200, { issuer: ISS, clientId: CLIENT, presets: SERVICE });
  let f = normalize(join(WEB, path));
  if (!f.startsWith(WEB)) { rsp.writeHead(403); rsp.end(); return; }
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!existsSync(f)) { rsp.writeHead(404); rsp.end('not found'); return; }
  rsp.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
  rsp.end(readFileSync(f));
}, P);

// ---------------------------------------------------------------- the fake identity provider
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const KID = 'smoke-' + randomUUID().slice(0, 8);   // a new key each run has a new id, as the issuer's do
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function idToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT', kid: KID });
  const claims = b64({ iss: ISS, aud: [CLIENT], sub: 'sub-' + user, preferred_username: user, name: user.split('@')[0], iat: now, exp: now + 3600 });
  const sig = createSign('RSA-SHA256').update(`${head}.${claims}`).sign(privateKey).toString('base64url');
  return `${head}.${claims}.${sig}`;
}
/** The claims of a token this issuer signed, else null (the fake service checks it so). */
function verified(tok) {
  const [h, c, sig] = String(tok).split('.');
  if (!sig) return null;
  try {
    return createVerify('RSA-SHA256').update(`${h}.${c}`).verify(publicKey, Buffer.from(sig, 'base64url')) ? JSON.parse(Buffer.from(c, 'base64url')) : null;
  } catch { return null; }
}
let nextUser = OWNER;
const devices = new Map();
const cors = { 'access-control-allow-origin': SITE };
const issuer = await listen(async (req, rsp) => {
  const path = req.url.split('?')[0];
  if (req.method === 'OPTIONS') return send(rsp, 204, '', { ...cors, 'access-control-allow-headers': 'content-type' });
  if (path === '/.well-known/openid-configuration') return send(rsp, 200, { issuer: ISS, token_endpoint: `${ISS}/oauth/v2/token`, device_authorization_endpoint: `${ISS}/oauth/v2/device_authorization`, jwks_uri: `${ISS}/oauth/v2/keys` }, cors);
  if (path === '/oauth/v2/keys') return send(rsp, 200, { keys: [{ ...publicKey.export({ format: 'jwk' }), kid: KID, use: 'sig', alg: 'RS256' }] });
  if (path === '/oauth/v2/device_authorization' && req.method === 'POST') {
    const b = await body(req);
    if (b.get('client_id') !== CLIENT) return send(rsp, 400, { error: 'invalid_client' }, cors);
    const code = randomUUID();
    devices.set(code, { user: nextUser, polls: 0 });
    return send(rsp, 200, { device_code: code, user_code: 'WXYZ-1234', verification_uri: `${ISS}/device`, verification_uri_complete: `${ISS}/device?user_code=WXYZ-1234`, expires_in: 120, interval: 1 }, cors);
  }
  if (path === '/oauth/v2/token' && req.method === 'POST') {
    const b = await body(req);
    const d = devices.get(b.get('device_code'));
    if (!d) return send(rsp, 400, { error: 'invalid_grant' }, cors);
    if (d.polls++ < 1) return send(rsp, 400, { error: 'authorization_pending' }, cors);
    devices.delete(b.get('device_code'));
    return send(rsp, 200, { id_token: idToken(d.user), refresh_token: 'r-' + randomUUID(), access_token: 'opaque', token_type: 'Bearer', expires_in: 3600 }, cors);
  }
  send(rsp, 404, { error: 'not found' });
}, PI);

// ---------------------------------------------------------------- the fake presets service (invented presets)
const FAKE = {
  list: { presets: [
    { id: 'lantern', name: 'Lantern class', franchise: 'one', franchiseName: 'First set', kind: '3D', format: 'starships-preset/1', kit: 'generic/saucer' },
    { id: 'mule', name: 'Mule', franchise: 'two', franchiseName: 'Second set', kind: '2D', format: 'ship-drawing/1', kit: 'generic/wedge' },
  ], pin: 'smoke' },
  lantern: { format: 'starships-preset/1', kit: 'generic/saucer', name: 'Lantern class', params: {}, grid: { cell: 4, unit: 'm' } },
  mule: JSON.parse(readFileSync(join(ROOT, 'examples', 'free-courier.ship-drawing.json'), 'utf8')),
};
const servers = [site, issuer];
if (!process.env.PRESETS_SERVICE) {
  servers.push(await listen((req, rsp) => {
    const path = req.url.split('?')[0];
    const h = { 'access-control-allow-origin': SITE, 'cache-control': 'private, no-store', vary: 'Origin, Authorization' };
    if (req.method === 'OPTIONS') return send(rsp, 204, '', { ...h, 'access-control-allow-methods': 'GET', 'access-control-allow-headers': 'Authorization' });
    const tok = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const owner = verified(tok)?.preferred_username === OWNER;
    const m = /^\/presets(?:\/([a-z0-9-]+))?$/.exec(path);
    if (!owner || !m) return send(rsp, 404, { error: 'not found' }, h);
    const data = m[1] ? FAKE[m[1]] : FAKE.list;
    return data ? send(rsp, 200, data, h) : send(rsp, 404, { error: 'not found' }, h);
  }, PS));
}

// ---------------------------------------------------------------- the walk
const results = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
async function open(lang = 'en') {
  const c = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: lang === 'it' ? 'it-IT' : 'en-US' });
  await c.route('**/*', (route) => {
    const u = route.request().url();
    const auth = route.request().headers().authorization;
    if (auth && !u.startsWith(SERVICE + '/')) seen.push(`elsewhere ${new URL(u).origin}`);
    // only the local servers (fonts and the rest stay out)
    return u.startsWith('http://127.0.0.1') || u.startsWith(SERVICE) ? route.continue() : route.abort();
  });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${SITE}/?lang=${lang}`);
  await p.waitForFunction(() => window.__shipyard?.st?.d, null, { timeout: 20000 });
  await sleep(800);
  return p;
}
const words = (p) => p.evaluate(() => document.body.innerText);
const shot = (p, name) => p.screenshot({ path: join(SHOTS, name + '.png') });

async function signIn(p, user) {
  nextUser = user;
  await p.locator('[data-account-in]').click();
  await p.locator('[data-account-dialog]').waitFor();
  await p.waitForFunction(() => /\w/.test(document.querySelector('[data-account-code]')?.textContent || ''), null, { timeout: 10000 });
  const code = await p.locator('[data-account-code]').textContent();
  const link = await p.locator('[data-account-link]').getAttribute('href');
  check(`${user}: the code and the issuer's link`, code === 'WXYZ-1234' && link.startsWith(ISS + '/device'), `${code} ${link}`);
  await shot(p, `presets-${user.split('@')[0]}-code`);
  await p.locator('[data-account-out]').waitFor({ timeout: 30000 });
}

// A. signed out
{
  const p = await open();
  const text = await words(p);
  check('A: a sign-in link in the footer', await p.locator('#foot [data-account-in]').isVisible());
  check('A: no picker, no word of presets of an account', (await p.locator('[data-my-presets]').count()) === 0 && !/my presets/i.test(text));
  await shot(p, 'presets-signed-out');
  // B. the owner
  await signIn(p, OWNER);
  await p.locator('[data-my-presets]').waitFor({ timeout: 15000 });
  const groups = await p.locator('[data-my-presets] optgroup').evaluateAll((gs) => gs.map((g) => [g.label, g.children.length]));
  check('B: the account\'s presets, grouped', groups.length >= 1 && groups.every(([, n]) => n > 0), JSON.stringify(groups.map(([, n]) => n)));
  await shot(p, 'presets-signed-in-picker');
  // the list opened, for the picture (a native select does not open in a headless screenshot)
  await p.evaluate(() => { const s = document.querySelector('[data-my-presets]'); s.size = Math.min(16, s.options.length + s.querySelectorAll('optgroup').length); s.style.cssText = 'position:absolute;z-index:9;height:auto;max-width:280px;top:64px'; });
  await shot(p, 'presets-signed-in-list');
  await p.evaluate(() => { const s = document.querySelector('[data-my-presets]'); s.size = 0; s.style.cssText = ''; });
  const before = await p.evaluate(() => window.__shipyard.st.d.kit.id);
  await p.locator('[data-my-presets]').selectOption(HULL);
  await p.waitForFunction((k) => window.__shipyard.st.d.kit.id !== k || /loaded|caricat/i.test(document.body.innerText), before, { timeout: 15000 }).catch(() => {});
  await sleep(800);
  const d1 = await p.evaluate(() => ({ kit: window.__shipyard.st.d.kit.id, decks: window.__shipyard.st.d.decks.length }));
  check('B: a hull preset loads into the plan', !!d1.kit, JSON.stringify(d1));
  await shot(p, 'presets-signed-in-hull');
  await p.locator('[data-my-presets]').selectOption(PLAN);
  await sleep(1500);
  const d2 = await p.evaluate(() => ({ kit: window.__shipyard.st.d.kit.id, parts: window.__shipyard.st.d.parts.length }));
  check('B: a whole plan loads (its parts)', d2.parts > 0, JSON.stringify(d2));
  await shot(p, 'presets-signed-in-plan');
  await p.locator('#undo').click();
  await sleep(500);
  const d3 = await p.evaluate(() => window.__shipyard.st.d.kit.id);
  check('B: Undo takes the last one back', d3 === d1.kit, d3);
  // D. sign out
  await p.locator('[data-account-out]').click();
  await sleep(300);
  check('D: signed out, the picker goes', (await p.locator('[data-my-presets]').count()) === 0 && (await p.locator('[data-account-in]').count()) === 1);
  await p.context().close();
}
// C. an account with none
{
  const p = await open('it');
  await signIn(p, 'eve@example.org');
  await sleep(1500);
  const text = await words(p);
  check('C: another account: signed in, no picker', (await p.locator('[data-my-presets]').count()) === 0 && /Accesso come/.test(text));
  check('C: no word of presets of an account', !/i miei preset/i.test(text));
  await shot(p, 'presets-other-account-it');
  await p.context().close();
}
check('the token went only to the presets service', !seen.some((s) => s.startsWith('elsewhere') || s.startsWith('site')), seen.join(', '));
check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300));

await browser.close();
for (const s of servers) s.close();
const ok = results.filter(Boolean).length;
console.log(`${ok}/${results.length} passed`);
process.exit(ok === results.length ? 0 : 1);
