// Signing in with an AOTM account on the standalone site, and the account's own presets.
//
// Sign-in: the OAuth 2.0 device authorization grant (RFC 8628) against AOTM's identity provider
// (Zitadel), with AOTM's own application: the page shows a short code and a link, the user signs in
// there (any tab, any device) and confirms the code, the page polls the token endpoint. Nothing comes
// back to this site's address, so the application needs no redirect URI for it. The ID token (its
// audience is the application's client id) and the refresh token are kept in this site's storage
// and refreshed shortly before the token ends.
//
// Presets: some accounts have hulls and plans of their own kept by a presets service
// (`GET <presets>/presets`, `GET <presets>/presets/<id>`, the bearer token in the header). For
// everybody else it answers 404 and nothing of it shows. Every name comes from the service's answer:
// this file has none. A chosen preset goes into the plan through the editor's own
// `ship-drawing:load` path (app.js loadFromHost): one change, Undo takes it back.
//
// Where they live is read from `account.json` next to the page ({issuer, clientId, presets}); without
// it (or with a broken one) nothing here shows. The token goes only to the issuer and to `presets`.
// Standalone only: an embedding host has its own sign-in.

export const SCOPE = 'openid profile email offline_access';
export const STORE = 'starships:account';
export const EARLY_MS = 120_000;
const ID_RE = /^[a-z0-9-]{2,48}$/;

const WORDS = {
  en: {
    signIn: 'Sign in with AOTM', signedAs: 'Signed in as {name}', signOut: 'Sign out',
    codeTitle: 'Sign in with your AOTM account', codeLede: 'Open the sign-in page on any device, sign in and confirm this code:',
    openLink: 'Open the sign-in page', waiting: 'Waiting for the confirmation…', cancel: 'Cancel',
    failed: 'Sign-in failed: {why}', mine: 'My presets', pick: 'My presets…', loadFailed: 'Could not load {name} ({why})',
  },
  it: {
    signIn: 'Accedi con AOTM', signedAs: 'Accesso come {name}', signOut: 'Esci',
    codeTitle: 'Accedi con il tuo account AOTM', codeLede: 'Apri la pagina di accesso su qualsiasi dispositivo, accedi e conferma questo codice:',
    openLink: 'Apri la pagina di accesso', waiting: 'In attesa della conferma…', cancel: 'Annulla',
    failed: 'Accesso non riuscito: {why}', mine: 'I miei preset', pick: 'I miei preset…', loadFailed: 'Impossibile caricare {name} ({why})',
  },
};

export function words(lang, key, vars = {}) {
  const w = (WORDS[lang] || WORDS.en)[key] ?? WORDS.en[key] ?? key;
  return w.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

// ---------------------------------------------------------------- config

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;

/** An address the token may go to: https, or plain http on this machine when the page is too. */
function safeBase(u, pageOrigin) {
  let url;
  try { url = new URL(String(u || '')); } catch { return ''; }
  if (url.username || url.password || url.search || url.hash) return '';
  const pageLocal = (() => { try { return LOCAL.test(new URL(pageOrigin).hostname); } catch { return false; } })();
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && pageLocal && LOCAL.test(url.hostname))) return '';
  return url.origin + url.pathname.replace(/\/+$/, '');
}

/** `account.json` checked: {issuer, clientId, presets?}, or null (nothing shows). */
export function readConfig(json, pageOrigin) {
  if (!json || typeof json !== 'object') return null;
  const issuer = safeBase(json.issuer, pageOrigin);
  const clientId = typeof json.clientId === 'string' && /^[A-Za-z0-9_.@-]{1,80}$/.test(json.clientId) ? json.clientId : '';
  if (!issuer || !clientId) return null;
  return { issuer, clientId, presets: json.presets ? safeBase(json.presets, pageOrigin) : '' };
}

// ---------------------------------------------------------------- tokens

function b64urlDecode(p) {
  const s = p.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** The claims of a JWT, unverified: who is signed in and until when (the service verifies it). */
export function claimsOf(token) {
  try {
    const parts = String(token || '').split('.');
    if (parts.length < 2) return null;
    const c = JSON.parse(b64urlDecode(parts[1]));
    return c && typeof c === 'object' ? c : null;
  } catch {
    return null;
  }
}

/** The account: preferred_username, else email, else sub (as AOTM names it). */
export const userOf = (c) => String(c?.preferred_username || c?.email || c?.sub || '');

export function fresh(token, now, marginMs = EARLY_MS) {
  const c = claimsOf(token);
  if (!c) return false;
  return typeof c.exp !== 'number' || c.exp * 1000 > now + marginMs;
}

export class AccountError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const fail = (code, message) => new AccountError(code, message);

function storage() {
  return {
    load() { try { return JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { return null; } },
    save(s) { try { if (s) localStorage.setItem(STORE, JSON.stringify(s)); else localStorage.removeItem(STORE); } catch { /* private window */ } },
  };
}

export class Account {
  constructor(cfg, deps = {}) {
    this.cfg = cfg;
    this.f = deps.fetch || ((...a) => globalThis.fetch(...a));
    this.now = deps.now || (() => Date.now());
    const st = deps.store || storage();
    this.load = () => st.load();
    this.save = (s) => st.save(s);
    this.sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.exclusive = deps.exclusive || ((fn) => (globalThis.navigator?.locks?.request ? navigator.locks.request('starships-account', fn) : fn()));
    this.discovered = null;
  }

  who() {
    const s = this.load();
    const c = claimsOf(s?.token);
    if (!c || !(fresh(s.token, this.now(), 0) || s.refresh)) return null;
    const user = userOf(c);
    return { user, name: String(c.name || c.given_name || user) };
  }

  signOut() { this.save(null); }

  discover() {
    if (!this.discovered) {
      const p = (async () => {
        const r = await this.f(`${this.cfg.issuer}/.well-known/openid-configuration`, { credentials: 'omit' });
        if (!r.ok) throw fail('net', `the sign-in service did not answer (${r.status})`);
        return r.json();
      })();
      this.discovered = p;
      p.catch(() => { if (this.discovered === p) this.discovered = null; });
    }
    return this.discovered;
  }

  async tokenCall(params) {
    const cfg = await this.discover();
    let r;
    try {
      r = await this.f(cfg.token_endpoint, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString() });
    } catch (e) {
      throw fail('net', `the sign-in service cannot be reached`);
    }
    let body = {};
    try { body = await r.json(); } catch { /* not JSON */ }
    return { ok: r.ok, status: r.status, body };
  }

  keep(body, old) {
    const token = body?.id_token;
    if (typeof token !== 'string' || !claimsOf(token)) throw fail('token', 'no ID token');
    const refresh = typeof body.refresh_token === 'string' ? body.refresh_token : old?.refresh;
    this.save({ token, ...(refresh ? { refresh } : {}) });
    return token;
  }

  /** The bearer token, refreshed first when it is about to end; null when signed out or ended. */
  async token() {
    const s = this.load();
    if (s?.token && fresh(s.token, this.now())) return s.token;
    if (!s?.refresh) return s?.token && fresh(s.token, this.now(), 0) ? s.token : null;
    return this.exclusive(async () => {
      const again = this.load();
      if (again?.token && fresh(again.token, this.now())) return again.token;
      if (!again?.refresh) return null;
      const still = () => (again.token && fresh(again.token, this.now(), 0) ? again.token : null);
      let r;
      try {
        r = await this.tokenCall({ grant_type: 'refresh_token', refresh_token: again.refresh, client_id: this.cfg.clientId, scope: SCOPE });
      } catch {
        return still();
      }
      if (r.ok) {
        try { return this.keep(r.body, again); } catch { /* as if refused */ }
      }
      if (r.status === 400 || r.status === 401) this.save(still() ? { token: again.token } : null);
      return still();
    });
  }

  /** Device sign-in: `onCode` shows the code and the link; `signal` stops waiting. */
  async deviceSignIn(onCode, signal) {
    const cfg = await this.discover();
    if (!cfg.device_authorization_endpoint) throw fail('setup', 'no device sign-in');
    let r;
    try {
      r = await this.f(cfg.device_authorization_endpoint, { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: this.cfg.clientId, scope: SCOPE }).toString() });
    } catch {
      throw fail('net', 'the sign-in service cannot be reached');
    }
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.device_code || !d.user_code) throw fail('device', String(d.error_description || d.error || r.status));
    // the link only when it is the issuer's own page
    const same = (u) => { try { return new URL(u).origin === new URL(this.cfg.issuer).origin; } catch { return false; } };
    const url = same(d.verification_uri_complete) ? d.verification_uri_complete : same(d.verification_uri) ? d.verification_uri : this.cfg.issuer;
    onCode({ code: String(d.user_code).slice(0, 32), url });
    let wait = Math.max(5, Number(d.interval) || 5) * 1000;
    const end = this.now() + (Number(d.expires_in) || 300) * 1000;
    while (this.now() < end) {
      await this.sleep(wait);
      if (signal?.aborted) throw fail('cancelled', 'cancelled');
      const t = await this.tokenCall({ grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: d.device_code, client_id: this.cfg.clientId });
      if (t.ok) { this.keep(t.body); return this.who(); }
      const e = t.body?.error;
      if (e === 'authorization_pending') continue;
      if (e === 'slow_down') { wait += 5000; continue; }
      if (e === 'expired_token') break;
      throw fail(e === 'access_denied' ? 'denied' : 'device', String(t.body?.error_description || e || t.status));
    }
    throw fail('expired', 'the code expired');
  }
}

// ---------------------------------------------------------------- presets

/** The service's list as groups, in the order they come; anything that is not a preset row is dropped. */
export function presetGroups(body) {
  const list = body?.presets;
  if (!Array.isArray(list)) return [];
  const groups = [];
  for (const p of list) {
    if (!p || typeof p !== 'object' || !ID_RE.test(String(p.id || '')) || typeof p.name !== 'string' || !p.name.trim()) continue;
    const key = String(p.franchise || '');
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, label: String(p.franchiseName || p.franchise || '').slice(0, 80), presets: [] }));
    g.presets.push({ id: p.id, name: p.name.slice(0, 120) });
  }
  return groups;
}

/** What `ship-drawing:load` takes for a preset file (a hull or a whole plan), or null. */
export function loadMessage(file, name) {
  if (!file || typeof file !== 'object') return null;
  const n = String(name || file.name || '').slice(0, 80);
  if (file.format === 'starships-preset/1' && typeof file.kit === 'string' && file.params && typeof file.params === 'object') {
    return { type: 'ship-drawing:load', version: 1, preset: file, name: n };
  }
  if (file.format === 'ship-drawing/1' && Array.isArray(file.decks) && Array.isArray(file.parts)) {
    return { type: 'ship-drawing:load', version: 1, drawing: file, name: n };
  }
  return null;
}

export class Presets {
  constructor(base, account, f) {
    this.base = base;
    this.account = account;
    this.f = f || ((...a) => globalThis.fetch(...a));
  }

  async get(path) {
    const token = await this.account.token();
    if (!this.base || !token) return { status: 0, body: null };
    let r;
    try {
      r = await this.f(this.base + path, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
    } catch {
      return { status: 0, body: null };
    }
    if (!r.ok) return { status: r.status, body: null };
    try { return { status: r.status, body: await r.json() }; } catch { return { status: r.status, body: null }; }
  }

  /** The account's presets as groups; none (most accounts: a 404) is []. */
  async groups() { return presetGroups((await this.get('/presets')).body); }

  /** One preset as a `ship-drawing:load` message, or {error}. */
  async message(row) {
    if (!ID_RE.test(String(row?.id || ''))) return { error: 'bad id' };
    const r = await this.get('/presets/' + encodeURIComponent(row.id));
    const m = loadMessage(r.body, row.name);
    return m || { error: String(r.status || 'offline') };
  }
}

// ---------------------------------------------------------------- the page

const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k) e.append(k);
  return e;
};

/**
 * Puts the sign-in in the footer and, for an account with presets, a "My presets" picker among the
 * file buttons. `load(msg)` is the editor's loadFromHost (null when done, else why not); `status`
 * its status line; `lang()` the page's language.
 */
export async function mount({ load, status, lang = () => document.documentElement.lang || 'en', configUrl = 'account.json' }) {
  let cfg = null;
  try {
    const r = await fetch(new URL(configUrl, location.href), { cache: 'no-cache', credentials: 'omit' });
    if (r.ok) cfg = readConfig(await r.json(), location.origin);
  } catch { cfg = null; }
  if (!cfg) return null;
  const account = new Account(cfg);
  const presets = new Presets(cfg.presets, account);
  const w = (k, v) => words(lang(), k, v);

  const foot = document.getElementById('foot');
  const bar = document.getElementById('file-actions');
  const who = el('span', { class: 'account', 'data-account': '' });
  foot?.append(who);
  let groups = [];
  let pick = null;
  let dialog = null;
  let aborter = null;

  const drawPicker = () => {
    pick?.remove();
    pick = null;
    if (!groups.length || !bar) return;
    pick = el('select', { class: 'btn small my-presets', 'aria-label': w('mine'), 'data-my-presets': '', onchange: choose });
    pick.append(el('option', { value: '', text: w('pick') }));
    for (const g of groups) {
      const og = el('optgroup', { label: g.label || w('mine') });
      for (const p of g.presets) og.append(el('option', { value: p.id, text: p.name }));
      pick.append(og);
    }
    bar.append(pick);
  };

  async function choose() {
    const id = pick.value;
    const row = groups.flatMap((g) => g.presets).find((p) => p.id === id);
    pick.value = '';
    if (!row) return;
    pick.disabled = true;
    const m = await presets.message(row);
    pick.disabled = false;
    const why = m.error || load(m);
    if (why) status(w('loadFailed', { name: row.name, why }), { bad: true });
  }

  const refresh = async () => {
    groups = account.who() ? await presets.groups() : [];
    drawPicker();
  };

  const drawWho = () => {
    who.textContent = '';
    const me = account.who();
    if (me) {
      who.append(el('span', { text: w('signedAs', { name: me.name }) }), ' ',
        el('button', { type: 'button', class: 'linkish', 'data-account-out': '', text: w('signOut'), onclick: () => { account.signOut(); groups = []; drawPicker(); drawWho(); } }));
    } else {
      who.append(el('button', { type: 'button', class: 'linkish', 'data-account-in': '', text: w('signIn'), onclick: signIn }));
    }
  };

  async function signIn() {
    dialog?.remove();
    aborter = new AbortController();
    const code = el('p', { class: 'account-code', 'data-account-code': '' });
    const link = el('a', { target: '_blank', rel: 'noopener noreferrer', 'data-account-link': '', text: w('openLink') });
    const said = el('p', { class: 'hint', role: 'status', 'aria-live': 'polite', text: w('waiting') });
    dialog = el('dialog', { 'aria-labelledby': 'account-h', 'data-account-dialog': '' },
      el('h2', { id: 'account-h', text: w('codeTitle') }),
      el('p', { text: w('codeLede') }), code, el('p', {}, link), said,
      el('div', { class: 'row end' }, el('button', { type: 'button', class: 'btn', text: w('cancel'), onclick: () => { aborter.abort(); dialog.close(); } })));
    document.body.append(dialog);
    dialog.addEventListener('close', () => aborter?.abort());
    dialog.showModal();
    try {
      await account.deviceSignIn(({ code: c, url }) => { code.textContent = c; link.href = url; }, aborter.signal);
      dialog.close();
      drawWho();
      await refresh();
    } catch (e) {
      if (e?.code === 'cancelled' || aborter.signal.aborted) return;
      said.textContent = w('failed', { why: e?.message || '?' });
    }
  }

  // the page's language changes: say it again
  new MutationObserver(() => { drawWho(); drawPicker(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  drawWho();
  await refresh();
  return { account, presets, refresh };
}
