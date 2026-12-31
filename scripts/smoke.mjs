// A headless walk of the site (Playwright): the standalone page draws a part of one's own, saves
// the JSON (valid ship-drawing/1), exports SVG and PNG, keeps the draft, opens a JSON file, in
// English and Italian, light and dark, on a desk and a phone; the embed answers an allowed host
// (open, save, saved) and no other. Serves web/ itself on two local ports (two origins).
//   node scripts/smoke.mjs            screenshots in test-results/ (or $SHOTS)
// Needs `playwright` (npm i --no-save playwright@1.49.1) and the dev dependencies (npm ci).
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname, normalize } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const WEB = join(ROOT, 'web');
const SHOTS = process.env.SHOTS || join(ROOT, 'test-results');
mkdirSync(SHOTS, { recursive: true });
const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const valid = ajv.compile(JSON.parse(readFileSync(join(ROOT, 'schema/ship-drawing-1.schema.json'), 'utf8')));

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
function serve(port, pages = {}) {
  return new Promise((res) => {
    const s = createServer((req, rsp) => {
      const path = decodeURIComponent(req.url.split('?')[0]);
      if (pages[path]) { rsp.writeHead(200, { 'content-type': TYPES['.html'] }); rsp.end(pages[path]); return; }
      let f = normalize(join(WEB, path));
      if (!f.startsWith(WEB)) { rsp.writeHead(403); rsp.end(); return; }
      if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
      if (!existsSync(f)) { rsp.writeHead(404, { 'content-type': TYPES['.html'] }); rsp.end(readFileSync(join(WEB, '404.html'))); return; }
      rsp.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
      rsp.end(readFileSync(f));
    });
    s.listen(port, '127.0.0.1', () => res(s));
  });
}

const P_EDITOR = Number(process.env.P_EDITOR || 4311), P_HOST = 4200, P_STRANGER = Number(process.env.P_STRANGER || 4312);
const EDITOR = `http://127.0.0.1:${P_EDITOR}`;
const hostPage = (src) => `<!doctype html><meta charset="utf-8"><title>host</title><body style="margin:0">
<iframe id="f" src="${src}" style="width:100vw;height:100vh;border:0" title="Deck plan"></iframe>
<script>
window.got = [];
const f = document.getElementById('f');
window.addEventListener('message', (ev) => {
  if (ev.source !== f.contentWindow) return;
  window.got.push(ev.data.type);
  if (ev.data.type === 'ship-drawing:ready') f.contentWindow.postMessage({ type: 'ship-drawing:open', version: 1, lang: 'en', theme: 'dark',
    sheet: { kind: 'coriolis2e/ship', name: 'Kite', data: { name: 'Kite', system: { modules: { m1: { name: 'Cargo hold', energy: '0' } }, weapons: { w1: { name: 'Twin cannon' } } } } } }, '*');
  if (ev.data.type === 'ship-drawing:save') { window.saved = ev.data; f.contentWindow.postMessage({ type: 'ship-drawing:saved' }, '*'); }
  if (ev.data.type === 'ship-drawing:loaded') (window.loaded = window.loaded || []).push(ev.data);
  if (ev.data.type === 'ship-drawing:ready') window.ready = ev.data;
});
</script>`;
const servers = [
  await serve(P_EDITOR),
  await serve(P_HOST, { '/host.html': hostPage(`${EDITOR}/embed.html?host=http://127.0.0.1:${P_HOST}`), '/host-any.html': hostPage(`${EDITOR}/embed.html`) }),
  await serve(P_STRANGER, { '/host.html': hostPage(`${EDITOR}/embed.html`), '/host-named.html': hostPage(`${EDITOR}/embed.html?host=http://127.0.0.1:${P_STRANGER}`) }),
];

const results = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch();
const DESK = { viewport: { width: 1360, height: 900 }, acceptDownloads: true };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true };
const errors = [];
async function open(opts, { locale = 'en-US', dark = false } = {}) {
  const c = await browser.newContext({ ...opts, locale, colorScheme: dark ? 'dark' : 'light' });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|ERR_NETWORK_CHANGED|ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(m.text()); });
  return p;
}
const shot = async (p, name, full = false) => {
  await sleep(400);
  await p.screenshot({ path: join(SHOTS, name + '.png'), fullPage: full });
  const ox = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(`[shot] ${name}.png overflowX=${ox}`);
  if (ox > 0) check(`${name}: no horizontal scroll`, false, ox + 'px');
};
const noAds = async (p, name) => {
  const bad = await p.evaluate(() => { const b = new Set(); for (const e of document.querySelectorAll('*')) for (const n of [...e.classList, e.id]) if (n && /(^|[^a-z])ad-|-ad($|[^a-z])|(^|[^a-z])ads($|[^a-z])|banner|sponsor/i.test(n)) b.add(n); return [...b]; });
  check(`${name}: no ad-like class or id`, !bad.length, bad.join(','));
};
/** Drags across the plan from square a to square b (in squares of the hull's box). */
async function dragSquares(p, a, b, touch = false) {
  const box = await p.locator('#plan').boundingBox();
  const { w, h } = await p.evaluate(() => { const H = window.__starships.G.hull(window.__starships.st.d); return { w: H.w, h: H.h }; });
  const at = ([x, y]) => [box.x + (x + 0.5) * box.width / w, box.y + (y + 0.5) * box.height / h];
  const [x0, y0] = at(a), [x1, y1] = at(b);
  if (touch) { await p.locator('#plan').scrollIntoViewIfNeeded(); const bb = await p.locator('#plan').boundingBox(); const [tx, ty] = [bb.x + (a[0] + 0.5) * bb.width / w, bb.y + (a[1] + 0.5) * bb.height / h]; await p.touchscreen.tap(tx, ty); return; }
  await p.mouse.move(x0, y0);
  await p.mouse.down();
  await p.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 });
  await p.mouse.move(x1, y1, { steps: 4 });
  await p.mouse.up();
}
/** The middle square of the hull, and one a few squares towards the bow that is hull too. */
const middle = (p) => p.evaluate(() => {
  const H = window.__starships.G.hull(window.__starships.st.d);
  const y = Math.floor(H.h / 2) - 1;
  const xs = [...H.cells].map((c) => c.split(',').map(Number)).filter(([, cy]) => cy === y).map(([x]) => x).sort((a, b) => a - b);
  const x = xs[Math.floor(xs.length / 2) - 2];
  return [[x, y], [x + 2, y + 1]];
});
const download = async (p, click) => {
  const [dl] = await Promise.all([p.waitForEvent('download'), click()]);
  const path = await dl.path();
  return { name: dl.suggestedFilename(), body: readFileSync(path) };
};

try {
  // ------------------------------------------------ A. standalone, English, light, desk
  const p = await open(DESK);
  await p.goto(`${EDITOR}/`);
  await p.evaluate(() => { try { localStorage.clear(); } catch {} });
  await p.goto(`${EDITOR}/?lang=en&theme=light`);
  await p.waitForFunction(() => window.__starships?.st?.d);
  check('A: standalone shows the file buttons and the name field, no Save to the sheet', await p.evaluate(() => !document.getElementById('file-actions').hidden && !document.getElementById('ship-name').readOnly && document.getElementById('save').hidden));
  check('A: free mode by default (no sheet), parts of one’s own first', await p.evaluate(() => window.__starships.st.kind === '' && !!document.getElementById('free-form') && !/From the sheet/.test(document.getElementById('palette').textContent)));
  await shot(p, 'A0-standalone-new-en');
  await noAds(p, 'A0');
  await p.fill('#ship-name', 'Swift Errand');
  await p.locator('#ship-name').press('Tab');
  await p.click('#tab-parts');
  await p.fill('#free-label', 'Observation lounge');
  await p.selectOption('#free-kind', 'station');
  await p.click('#free-place');
  const [a, b] = await middle(p);
  await dragSquares(p, a, b);
  const parts = await p.evaluate(() => window.__starships.st.d.parts.map((x) => [x.label, x.kind, x.rects, !!x.link]));
  check('A: a part of one’s own is drawn by dragging across the hull', parts.length === 1 && parts[0][0] === 'Observation lounge' && parts[0][1] === 'station' && !parts[0][3], JSON.stringify(parts));
  // a room from the list, placed for me; an airlock on the stern's skin
  await p.locator('[data-key="r:1"]').click();
  await p.click('#tool-auto');
  await p.locator('[data-key="op:airlock"]').click();
  const ok = await p.evaluate(() => {
    const S = window.__starships, H = S.G.hull(S.st.d), y = Math.floor(H.h / 2);
    for (let x = 0; x < H.w; x++) { const o = { s: 0, x, y, d: 'e', t: 'airlock' }; if (S.G.openingFits(S.st.d, o)) return o; }
    return null;
  });
  {
    const box = await p.locator('#plan').boundingBox();
    const { w, h } = await p.evaluate(() => { const H = window.__starships.G.hull(window.__starships.st.d); return { w: H.w, h: H.h }; });
    await p.mouse.click(box.x + (ok.x + 0.97) * box.width / w, box.y + (ok.y + 0.5) * box.height / h);
  }
  await p.keyboard.press('Escape');
  const d1 = await p.evaluate(() => window.__starships.st.d);
  check('A: a room placed for me and an airlock on the skin', d1.parts.length === 2 && d1.openings.some((o) => o.t === 'airlock'), `${d1.parts.length} parts, ${d1.openings.length} openings`);
  await shot(p, 'A1-standalone-drawn-en');
  const j = await download(p, () => p.click('#fa-save'));
  const doc = JSON.parse(j.body.toString('utf8'));
  check('A: Save JSON gives a valid ship-drawing/1', valid(doc) && doc.name === 'Swift Errand' && doc.parts.length === 2 && doc.provenance.app === 'starships', `${j.name} ${valid.errors ? JSON.stringify(valid.errors).slice(0, 200) : ''}`);
  const s = await download(p, () => p.click('#fa-svg'));
  const svg = s.body.toString('utf8');
  check('A: Export SVG: the whole plan with the part’s words', /^<svg/.test(svg) && /Observation lounge/.test(svg) && /CC0-1\.0/.test(svg), `${s.name} ${svg.length} B`);
  const g = await download(p, () => p.click('#fa-png'));
  check('A: Export PNG: a PNG picture', g.body.slice(1, 4).toString() === 'PNG' && g.body.length > 5000, `${g.name} ${g.body.length} B`);
  // the draft is kept
  await sleep(600);
  await p.reload();
  await p.waitForFunction(() => window.__starships?.st?.d);
  check('A: the draft is kept in this browser', await p.evaluate(() => window.__starships.st.d.parts.length === 2 && window.__starships.st.d.name === 'Swift Errand'));
  // open a JSON file
  await p.locator('#file').setInputFiles(join(ROOT, 'examples/linked-freighter.ship-drawing.json'));
  await p.waitForFunction(() => window.__starships.st.d.name === 'Kite');
  check('A: Open JSON opens a drawing', await p.evaluate(() => window.__starships.st.d.parts.length === 5));
  // New
  await p.click('#fa-new');
  await p.click('#ask-yes');
  check('A: New starts an empty plan', await p.waitForFunction(() => window.__starships.st.d.parts.length === 0, null, { timeout: 5000 }).then(() => true, () => false));
  await p.click('#undo');
  check('A: …and Undo brings the last one back', await p.evaluate(() => window.__starships.st.d.parts.length === 5));

  // ------------------------------------------------ B. Italian, dark (the toggles), a sample sheet
  await p.selectOption('#lang-pick', 'it');
  await p.click('#theme-pick');
  check('B: Italian and dark from the toggles', await p.evaluate(() => document.documentElement.lang === 'it' && document.documentElement.dataset.theme === 'dark' && document.getElementById('fa-save').textContent === 'Salva JSON'));
  await p.click('#tab-parts');
  await p.selectOption('#sample', 'sta2e/starship');
  await p.locator('#palette [data-key^="s:"]').first().click();
  await p.click('#tool-auto');
  check('B: a sample sheet’s part, linked to its field', await p.evaluate(() => { const x = window.__starships.st.d.parts[0]; return x && x.link && /^system\./.test(x.link.field); }));
  await shot(p, 'B0-standalone-sheet-it-dark');
  await p.reload();
  await p.waitForFunction(() => window.__starships?.st?.d);
  check('B: the language and theme are remembered', await p.evaluate(() => document.documentElement.lang === 'it' && document.documentElement.dataset.theme === 'dark'));
  await p.context().close();

  // ------------------------------------------------ C. a phone, English: tap to place
  const ph = await open(PHONE, { dark: false });
  await ph.goto(`${EDITOR}/?lang=en`);
  await ph.waitForFunction(() => window.__starships?.st?.d);
  await shot(ph, 'C0-phone-new-en');
  await ph.click('#tab-parts');
  await ph.fill('#free-label', 'Bunks');
  await ph.click('#free-place');
  const [pa] = await middle(ph);
  await dragSquares(ph, pa, pa, true);
  check('C: a tap places the part on a phone', await ph.evaluate(() => window.__starships.st.d.parts.length === 1 && window.__starships.st.d.parts[0].label === 'Bunks'));
  await ph.evaluate(() => window.scrollTo(0, 0));
  await shot(ph, 'C1-phone-placed-en');
  await ph.context().close();

  // ------------------------------------------------ D. embedded by an allowed host (?host=)
  const h = await open(DESK, { dark: true });
  await h.goto(`http://127.0.0.1:${P_HOST}/host.html`);
  const frame = () => h.frames().find((f) => f.url().startsWith(EDITOR));
  await h.waitForFunction(() => window.got.includes('ship-drawing:ready'));
  await sleep(500);
  const f = frame();
  await f.waitForFunction(() => window.__starships?.st?.opened && window.__starships.st.d?.name === 'Kite');
  check('D: the allowed host opens the editor with its sheet', await f.evaluate(() => window.__starships.st.kind === 'coriolis2e/ship' && document.getElementById('ship-name').readOnly && !document.getElementById('save').hidden && document.getElementById('file-actions').hidden));
  check('D: ?host= narrows the hosts to that one', JSON.stringify(await f.evaluate(() => window.__starships.hosts())) === JSON.stringify([`http://127.0.0.1:${P_HOST}`]));
  await f.click('#tab-parts');
  await f.locator('#palette [data-key^="s:"]').first().click();
  await f.click('#tool-auto');
  await h.waitForFunction(() => window.got.includes('ship-drawing:dirty'));
  await shot(h, 'D0-embed-host-dark');
  await f.click('#save');
  await h.waitForFunction(() => window.saved);
  const saved = await h.evaluate(() => ({ ok: !!window.saved.drawing, png: String(window.saved.png).slice(0, 22), svg: /^<svg/.test(window.saved.svg), drawing: window.saved.drawing }));
  check('D: Save sends a valid drawing, the SVG and the PNG', saved.ok && valid(saved.drawing) && saved.svg && saved.png === 'data:image/png;base64,' && saved.drawing.parts[0].link.field === 'system.modules.m1', JSON.stringify(saved.drawing.parts.map((x) => x.label)));
  await f.waitForFunction(() => document.getElementById('status').textContent.includes('Saved'));
  check('D: …and says Saved when the host answers', true);
  // v1.2: the host loads a preset (a hull of its own) and then a whole drawing into the open plan
  check('D: ready says v1.2 with load', await h.evaluate(() => window.ready?.minor === 2 && window.ready.features.includes('load')));
  const preset = { format: 'starships-preset/1', kit: 'generic/saucer', name: 'Test hull', params: { sLength: 18, nacelles: 3, nShape: 'blade' }, grid: { cell: 5, unit: 'm' }, model3d: { generator: 'starships/procedural', version: '1', params: { palette: { hull: '#335577' } }, licence: 'CC0-1.0' } };
  await h.evaluate((pr) => document.getElementById('f').contentWindow.postMessage({ type: 'ship-drawing:load', version: 1, preset: pr }, '*'), preset);
  await h.waitForFunction(() => (window.loaded || []).length === 1);
  const afterPreset = await f.evaluate(() => { const d = window.__starships.st.d; return { kit: d.kit.id, n: d.params.nacelles, s: d.params.sLength, cell: d.grid.cell, hull: d.model3d?.params?.palette?.hull, name: d.name, status: document.getElementById('status').textContent }; });
  check('D: load with a preset changes the hull, the grid and the colours, keeps the name', (await h.evaluate(() => window.loaded[0].ok)) && afterPreset.kit === 'generic/saucer' && afterPreset.n === 3 && afterPreset.s === 18 && afterPreset.cell === 5 && afterPreset.hull === '#335577' && afterPreset.name === 'Kite' && afterPreset.status.includes('Test hull'), JSON.stringify(afterPreset));
  await f.click('#undo');
  check('D: Undo takes the preset back', await f.evaluate(() => window.__starships.st.d.kit.id !== 'generic/saucer'));
  const drawing = { format: 'ship-drawing/1', id: 'sd-load-test', name: 'Loaded', kit: { id: 'generic/needle', version: 1, licence: 'CC0-1.0' }, params: { length: 30, beam: 6 }, grid: { cell: 3, unit: 'm' }, decks: [{ id: 1, name: 'Upper' }, { id: 0, name: 'Lower' }], parts: [{ id: 'p1', kind: 'engine', deck: 0, rects: [[1, 2, 2, 3]], label: 'Drive' }], openings: [], licence: { drawing: 'CC-BY-4.0', kit: 'CC0-1.0' } };
  await h.evaluate((dr) => document.getElementById('f').contentWindow.postMessage({ type: 'ship-drawing:load', version: 1, drawing: dr, name: 'Needle test' }, '*'), drawing);
  await h.waitForFunction(() => (window.loaded || []).length === 2);
  const afterDrawing = await f.evaluate(() => { const d = window.__starships.st.d; return { kit: d.kit.id, decks: d.decks.length, parts: d.parts.map((x) => x.label), name: d.name, id: d.id, cell: d.grid.cell }; });
  check('D: load with a drawing replaces hull, decks and parts, keeps the name and id', (await h.evaluate(() => window.loaded[1].ok)) && afterDrawing.kit === 'generic/needle' && afterDrawing.decks === 2 && afterDrawing.parts.join() === 'Drive' && afterDrawing.name === 'Kite' && afterDrawing.id !== 'sd-load-test' && afterDrawing.cell === 3, JSON.stringify(afterDrawing));
  await h.evaluate(() => document.getElementById('f').contentWindow.postMessage({ type: 'ship-drawing:load', version: 1, preset: { format: 'nope' } }, '*'));
  await h.waitForFunction(() => (window.loaded || []).length === 3);
  check('D: a load that is not a preset is refused, the plan unchanged', (await h.evaluate(() => window.loaded[2].error === 'not a preset')) && await f.evaluate(() => window.__starships.st.d.kit.id === 'generic/needle'));
  await h.context().close();

  // ------------------------------------------------ E. hosts that are not allowed
  const x = await open(DESK);
  await x.goto(`http://127.0.0.1:${P_STRANGER}/host.html`);
  await x.waitForFunction(() => window.got.includes('ship-drawing:ready'));
  await sleep(1200);
  const xf = x.frames().find((fr) => fr.url().startsWith(EDITOR));
  check('E: a host not in hosts.json gets ready (no data) but its open is ignored', await xf.evaluate(() => !window.__starships.st.opened && document.getElementById('status').textContent.length > 0));
  await x.goto(`http://127.0.0.1:${P_STRANGER}/host-named.html`);
  await sleep(1500);
  const xf2 = x.frames().find((fr) => fr.url().startsWith(EDITOR));
  check('E: a ?host= not in hosts.json: no ready, and the editor says why', !(await x.evaluate(() => window.got.length)) && await xf2.evaluate(() => !document.getElementById('ro-note').hidden && /hosts\.json/.test(document.getElementById('ro-note').textContent)));
  await shot(x, 'E0-embed-refused');
  await x.context().close();

  // ------------------------------------------------ F. the 404 page and embed.html standalone
  const n = await open(DESK, { dark: true });
  const r = await n.goto(`${EDITOR}/no/such/deck`);
  check('F: a missing page is the 404 page, its link to the root', r.status() === 404 && (await n.locator('a').first().getAttribute('href')) === '/');
  await shot(n, 'F0-404-dark');
  await n.goto(`${EDITOR}/embed.html?lang=it`);
  await n.waitForFunction(() => window.__starships?.st?.d);
  check('F: embed.html opened on its own is the standalone editor', await n.evaluate(() => /embed=1/.test(location.search) && !document.getElementById('file-actions').hidden && document.documentElement.lang === 'it'));
  await n.context().close();
} catch (e) {
  check('the walk ran to its end', false, String(e?.stack || e).slice(0, 800));
} finally {
  await browser.close();
  for (const s of servers) s.close();
}
check('no page errors', !errors.length, errors.slice(0, 5).join(' | '));
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} passed`);
process.exit(passed === results.length ? 0 : 1);
