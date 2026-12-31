// account.js: device sign-in with an AOTM account, the token kept and refreshed, and an account's own
// presets from the presets service (a fake issuer and a fake service: every name here is invented).
//   node --test test/account.test.mjs
// With PRESETS_PRIVATE_DIR set to a checkout of the private presets, it also checks that no name of
// theirs is in what the site publishes (web/, schema/, examples/, docs/, README.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Account, Presets, readConfig, claimsOf, userOf, fresh, presetGroups, loadMessage, words } from '../web/account.js';

const ISS = 'https://idp.test';
const CFG = { issuer: ISS, clientId: 'client-1', presets: 'https://presets.test' };
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (claims) => `${enc({ alg: 'RS256', kid: 'k' })}.${enc(claims)}.sig`;
const NOW = 1_800_000_000_000;
const idToken = (user, expIn = 3600) => jwt({ iss: ISS, aud: 'client-1', sub: 's-' + user, preferred_username: user, name: 'Ada', exp: Math.floor(NOW / 1000) + expIn });

function memory(initial = null) {
  let v = initial;
  return { load: () => v, save: (s) => { v = s; }, get value() { return v; } };
}

/** A fake fetch: routes by URL; records the calls. */
function fakeFetch(routes) {
  const calls = [];
  const f = async (url, init = {}) => {
    const body = init.body ? new URLSearchParams(init.body) : null;
    calls.push({ url: String(url), init, body });
    const h = routes[String(url)];
    if (!h) return new Response('{"error": "not found"}', { status: 404 });
    const out = await h(body, init);
    return new Response(typeof out.body === 'string' ? out.body : JSON.stringify(out.body ?? {}), { status: out.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  f.calls = calls;
  return f;
}

const DISCOVERY = { [`${ISS}/.well-known/openid-configuration`]: () => ({ body: { token_endpoint: `${ISS}/token`, device_authorization_endpoint: `${ISS}/device` } }) };

function rig(routes, store = memory(), now = NOW) {
  const f = fakeFetch({ ...DISCOVERY, ...routes });
  let t = now;
  const account = new Account(CFG, { fetch: f, store, now: () => t, sleep: async (ms) => { t += ms; }, exclusive: (fn) => fn() });
  return { f, account, store, presets: new Presets(CFG.presets, account, f) };
}

test('config: https only (or this machine for a local page), no credentials in it', () => {
  assert.deepEqual(readConfig({ issuer: 'https://auth.example/', clientId: '123', presets: 'https://p.example/' }, 'https://site.example'),
    { issuer: 'https://auth.example', clientId: '123', presets: 'https://p.example' });
  assert.equal(readConfig({ issuer: 'http://auth.example', clientId: '123' }, 'https://site.example'), null);
  assert.equal(readConfig({ issuer: 'https://a:b@auth.example', clientId: '123' }, 'https://site.example'), null);
  assert.equal(readConfig({ issuer: 'https://auth.example', clientId: 'x y' }, 'https://site.example'), null);
  assert.equal(readConfig({ issuer: 'javascript:alert(1)', clientId: '1' }, 'https://site.example'), null);
  assert.equal(readConfig(null, 'https://site.example'), null);
  assert.equal(readConfig({ issuer: 'https://auth.example', clientId: '1', presets: 'http://p.example' }, 'https://site.example').presets, '');
  assert.equal(readConfig({ issuer: 'http://127.0.0.1:9000', clientId: '1', presets: 'http://localhost:9001' }, 'http://127.0.0.1:8000').presets, 'http://localhost:9001');
  assert.equal(readConfig({ issuer: 'http://127.0.0.1:9000', clientId: '1' }, 'https://site.example'), null);
  // the site's own file
  const own = readConfig(JSON.parse(readFileSync(new URL('../web/account.json', import.meta.url))), 'https://starships.ofthemultiverse.org');
  assert.equal(own.issuer, 'https://auth.fantasymaps.org');
  assert.equal(own.clientId, '336784454796257311');
  assert.match(own.presets, /^https:\/\//);
});

test('tokens: claims, the account, freshness', () => {
  const t = idToken('ada@example.org');
  assert.equal(claimsOf(t).aud, 'client-1');
  assert.equal(claimsOf('nope'), null);
  assert.equal(userOf({ email: 'e@x', sub: 's' }), 'e@x');
  assert.equal(userOf({ sub: 's' }), 's');
  assert.equal(fresh(t, NOW), true);
  assert.equal(fresh(idToken('a', 60), NOW), false);
  assert.equal(fresh(idToken('a', 60), NOW, 0), true);
});

test('device sign-in: a code, a link on the issuer, then the ID token kept', async () => {
  let polls = 0;
  const r = rig({
    [`${ISS}/device`]: (b) => {
      assert.equal(b.get('client_id'), 'client-1');
      assert.match(b.get('scope'), /openid/);
      assert.match(b.get('scope'), /offline_access/);
      return { body: { device_code: 'D', user_code: 'ABCD-EFGH', verification_uri: `${ISS}/device`, verification_uri_complete: `${ISS}/device?user_code=ABCD-EFGH`, expires_in: 300, interval: 5 } };
    },
    [`${ISS}/token`]: (b) => {
      assert.equal(b.get('grant_type'), 'urn:ietf:params:oauth:grant-type:device_code');
      assert.equal(b.get('device_code'), 'D');
      return ++polls < 2 ? { status: 400, body: { error: 'authorization_pending' } } : { body: { id_token: idToken('ada@example.org'), refresh_token: 'R1', access_token: 'opaque' } };
    },
  });
  let shown;
  const who = await r.account.deviceSignIn((c) => { shown = c; });
  assert.deepEqual(shown, { code: 'ABCD-EFGH', url: `${ISS}/device?user_code=ABCD-EFGH` });
  assert.deepEqual(who, { user: 'ada@example.org', name: 'Ada' });
  assert.equal(r.store.value.refresh, 'R1');
  assert.equal(claimsOf(await r.account.token()).preferred_username, 'ada@example.org');
  for (const c of r.f.calls) assert.equal(c.init.credentials, 'omit');
});

test('device sign-in: a link that is not the issuer\'s is not shown; refusals and cancel', async () => {
  const dev = () => ({ body: { device_code: 'D', user_code: 'X', verification_uri: 'https://evil.test/device', expires_in: 300, interval: 5 } });
  let shown;
  const r = rig({ [`${ISS}/device`]: dev, [`${ISS}/token`]: () => ({ status: 400, body: { error: 'access_denied' } }) });
  await assert.rejects(r.account.deviceSignIn((c) => { shown = c; }), { code: 'denied' });
  assert.equal(shown.url, ISS);
  const c = new AbortController();
  c.abort();
  await assert.rejects(rig({ [`${ISS}/device`]: dev }).account.deviceSignIn(() => {}, c.signal), { code: 'cancelled' });
  await assert.rejects(rig({ [`${ISS}/device`]: () => ({ status: 400, body: { error: 'unauthorized_client' } }) }).account.deviceSignIn(() => {}), { code: 'device' });
  const slow = rig({ [`${ISS}/device`]: dev, [`${ISS}/token`]: () => ({ status: 400, body: { error: 'expired_token' } }) });
  await assert.rejects(slow.account.deviceSignIn(() => {}), { code: 'expired' });
});

test('refresh: shortly before the end; a spent refresh token signs out', async () => {
  const store = memory({ token: idToken('ada@example.org', 60), refresh: 'R1' });
  const r = rig({ [`${ISS}/token`]: (b) => { assert.equal(b.get('grant_type'), 'refresh_token'); assert.equal(b.get('refresh_token'), 'R1'); return { body: { id_token: idToken('ada@example.org'), refresh_token: 'R2' } }; } }, store);
  assert.ok(fresh(await r.account.token(), NOW));
  assert.equal(store.value.refresh, 'R2');
  const gone = memory({ token: idToken('ada@example.org', -10), refresh: 'R1' });
  const r2 = rig({ [`${ISS}/token`]: () => ({ status: 400, body: { error: 'invalid_grant' } }) }, gone);
  assert.equal(await r2.account.token(), null);
  assert.equal(gone.value, null);
  assert.equal(r2.account.who(), null);
  r.account.signOut();
  assert.equal(store.value, null);
});

const LIST = {
  presets: [
    { id: 'lantern', name: 'Lantern class', franchise: 'one', franchiseName: 'First set', kind: '3D' },
    { id: 'mule', name: 'Mule', franchise: 'two', franchiseName: 'Second set', kind: '2D' },
    { id: 'Bad Id', name: 'x', franchise: 'one' },
    { id: 'noname', name: ' ', franchise: 'one' },
    null,
  ],
  pin: 'abc',
};
const HULL = { format: 'starships-preset/1', kit: 'generic/saucer', name: 'Lantern class', params: { sLength: 20 } };
const PLAN = { format: 'ship-drawing/1', name: 'Mule', decks: [{ id: 0, name: 'Main deck' }], parts: [], openings: [] };

test('presets: nothing is asked while signed out; a 404 is none', async () => {
  const r = rig({ 'https://presets.test/presets': () => ({ body: LIST }) });
  assert.deepEqual(await r.presets.groups(), []);
  assert.equal(r.f.calls.length, 0);
  const r2 = rig({}, memory({ token: idToken('eve@example.org') }));
  assert.deepEqual(await r2.presets.groups(), []);
  assert.equal(r2.f.calls[0].url, 'https://presets.test/presets');
});

test('presets: the list grouped, the token only to the service, each file as a load message', async () => {
  const r = rig({
    'https://presets.test/presets': (_, init) => { assert.equal(init.headers.authorization, 'Bearer ' + idToken('ada@example.org')); return { body: LIST }; },
    'https://presets.test/presets/lantern': () => ({ body: HULL }),
    'https://presets.test/presets/mule': () => ({ body: PLAN }),
  }, memory({ token: idToken('ada@example.org') }));
  const g = await r.presets.groups();
  assert.deepEqual(g.map((x) => [x.label, x.presets.map((p) => p.id)]), [['First set', ['lantern']], ['Second set', ['mule']]]);
  assert.deepEqual(await r.presets.message({ id: 'lantern', name: 'Lantern class' }), { type: 'ship-drawing:load', version: 1, preset: HULL, name: 'Lantern class' });
  assert.deepEqual((await r.presets.message({ id: 'mule', name: 'Mule' })).drawing, PLAN);
  assert.deepEqual(await r.presets.message({ id: 'gone', name: 'x' }), { error: '404' });
  assert.deepEqual(await r.presets.message({ id: '../x', name: 'x' }), { error: 'bad id' });
  for (const c of r.f.calls) {
    assert.ok(c.url.startsWith('https://presets.test/'), c.url);
    assert.equal(c.init.credentials, 'omit');
  }
});

test('presets: rows and files that are not presets are dropped', () => {
  assert.deepEqual(presetGroups('<!doctype html>'), []);
  assert.deepEqual(presetGroups({ presets: 'no' }), []);
  assert.equal(loadMessage({ format: 'starships-preset/1', kit: 'generic/saucer' }, 'x'), null);
  assert.equal(loadMessage({ format: 'other' }, 'x'), null);
  assert.equal(loadMessage(null, 'x'), null);
});

test('words in both languages', () => {
  for (const k of ['signIn', 'signOut', 'signedAs', 'codeTitle', 'codeLede', 'openLink', 'waiting', 'cancel', 'failed', 'mine', 'pick', 'loadFailed']) {
    assert.notEqual(words('en', k), k);
    assert.notEqual(words('it', k), words('en', k), k);
  }
  assert.equal(words('it', 'signedAs', { name: 'Ada' }), 'Accesso come Ada');
});

test('no name of the private presets in what the site publishes', { skip: !process.env.PRESETS_PRIVATE_DIR && 'PRESETS_PRIVATE_DIR not set' }, () => {
  const m = JSON.parse(readFileSync(join(process.env.PRESETS_PRIVATE_DIR, 'manifest.json'), 'utf8'));
  const names = new Set();
  for (const p of m.presets) {
    for (const v of [p.franchiseName, p.franchise, p.name, p.id]) if (typeof v === 'string' && v.length >= 4) names.add(v);
  }
  const root = new URL('..', import.meta.url).pathname;
  const files = [];
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { if (['node_modules', '.git', 'test-results', '_site'].includes(e.name)) continue; const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|mjs|html|json|md|css)$/.test(e.name)) files.push(p); } };
  for (const d of ['web', 'schema', 'examples', 'docs']) walk(join(root, d));
  files.push(join(root, 'README.md'));
  const found = [];
  for (const f of files) {
    const text = readFileSync(f, 'utf8');
    for (const n of names) if (new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text)) found.push(`${f.slice(root.length)}: ${n.length}-letter name`);
  }
  assert.deepEqual(found, []);
});

