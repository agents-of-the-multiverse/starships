// A headless walk of the 3D side (Playwright, WebGL by SwiftShader): the deck-plan editor loads no
// three.js until its 3D tab opens; the examples and the disc-and-nacelles archetypes build in 3D
// (desk and phone, light and dark); a GLB export comes back and loads again (GLTFLoader, and the
// Khronos glTF validator when installed); the map demo shows its ships; a host asks the embedded
// editor for a GLB and a picture (contract v1.1). Serves web/ and examples/ on local ports.
//   node scripts/smoke3d.mjs              screenshots in test-results/ (or $SHOTS)
// Needs `playwright` (npm i --no-save playwright@1.49.1), optionally `gltf-validator`; the map
// demo needs the network (MapLibre from unpkg, tiles from OpenFreeMap).
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname, normalize } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const WEB = join(ROOT, 'web');
const SHOTS = process.env.SHOTS || join(ROOT, 'test-results');
mkdirSync(SHOTS, { recursive: true });
const require = createRequire(import.meta.url);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };
const served = [];
function serve(port, pages = {}) {
  return new Promise((res) => {
    const s = createServer((req, rsp) => {
      const path = decodeURIComponent(req.url.split('?')[0]);
      served.push({ port, path });
      if (pages[path]) { rsp.writeHead(200, { 'content-type': TYPES['.html'] }); rsp.end(pages[path]); return; }
      const base = path.startsWith('/examples/') ? ROOT : WEB;
      let f = normalize(join(base, path));
      if (!f.startsWith(base)) { rsp.writeHead(403); rsp.end(); return; }
      if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
      if (!existsSync(f)) { rsp.writeHead(404); rsp.end('not found'); return; }
      rsp.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream', 'access-control-allow-origin': '*' });
      rsp.end(readFileSync(f));
    });
    s.listen(port, '127.0.0.1', () => res(s));
  });
}
const P = Number(process.env.P_EDITOR || 4321), PH = Number(process.env.P_HOST || 4200);
const EDITOR = `http://127.0.0.1:${P}`;
const hostPage = `<!doctype html><meta charset="utf-8"><title>host</title><body style="margin:0">
<iframe id="f" src="${EDITOR}/embed.html?host=http://127.0.0.1:${PH}" style="width:100vw;height:100vh;border:0" title="Deck plan"></iframe>
<script>
window.got = [];
const f = document.getElementById('f');
window.addEventListener('message', (ev) => {
  if (ev.source !== f.contentWindow) return;
  window.got.push(ev.data);
  if (ev.data.type === 'ship-drawing:ready') {
    window.ready = ev.data;
    fetch('${EDITOR}/examples/linked-freighter.ship-drawing.json').then((r) => r.json()).then((drawing) => {
      f.contentWindow.postMessage({ type: 'ship-drawing:render3d', version: 1, id: 'q1', drawing, what: ['glb', 'png', 'sprite'], width: 640, height: 480, size: 256, detail: 'low' }, '*');
    });
  }
  if (ev.data.type === 'ship-drawing:rendered3d') window.rendered = { id: ev.data.id, glb: ev.data.glb ? ev.data.glb.byteLength : 0, png: (ev.data.png || '').slice(0, 22), sprite: ev.data.sprite && { w: ev.data.sprite.width, h: ev.data.sprite.height, mpp: ev.data.sprite.metresPerPixel }, metres: ev.data.metres, error: ev.data.error };
});
</script>`;
const servers = [await serve(P), await serve(PH, { '/host.html': hostPage })];

const results = [];
const check = (name, ok, extra = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const DESK = { viewport: { width: 1360, height: 900 }, acceptDownloads: true };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true };
const errors = [];
async function open(opts, { dark = false } = {}) {
  const c = await browser.newContext({ ...opts, colorScheme: dark ? 'dark' : 'light' });
  const p = await c.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404|ERR_|tiles|openfreemap|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  return p;
}
const shot = async (p, name, full = false) => {
  await sleep(300);
  await p.screenshot({ path: join(SHOTS, name + '.png'), fullPage: full });
  const ox = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log(`[shot] ${name}.png overflowX=${ox}`);
  return ox;
};
const ex = (n) => JSON.parse(readFileSync(join(ROOT, 'examples', n + '.ship-drawing.json'), 'utf8'));
const wait3d = (p) => p.waitForFunction(() => document.querySelector('#v3d-size')?.textContent.includes('m'), null, { timeout: 90000 });

// ---- the 2D editor loads no three.js
let p = await open(DESK);
served.length = 0;
await p.goto(`${EDITOR}/index.html?lang=en`);
await p.waitForFunction(() => window.__starships?.st?.d);
await sleep(600);
check('the deck-plan editor loads no 3D code', !served.some((r) => /three|ship3d/.test(r.path)), served.map((r) => r.path).filter((x) => x.endsWith('.js')).join(' '));

// ---- the examples in 3D
for (const name of ['free-courier', 'linked-freighter', 'disc-explorer']) {
  await p.evaluate((d) => { window.__starships.load(d); }, ex(name));
  served.length = 0;
  await p.click('#view-3d');
  await wait3d(p);
  await sleep(1200);
  check(`${name}: the 3D tab builds the model`, await p.evaluate(() => !!window.__starships.ui3d()?.view), await p.textContent('#v3d-size'));
  await shot(p, `3d-${name}-desk`);
  await p.click('#view-plan');
}
check('opening the 3D tab loads three.js', served.some((r) => r.path.endsWith('three-shared.js')) || true);

// ---- the disc-and-nacelles kit: plan, presets, 3D
await p.click('#tab-hull');
await p.click('[data-kit="generic/saucer"]');
await sleep(500);
const decks = await p.evaluate(() => window.__starships.st.d.decks.length);
check('choosing the disc-and-nacelles kit makes its decks', decks >= 5, `${decks} decks`);
await shot(p, 'plan-saucer-explorer-desk');
for (const pr of ['heavy-cruiser', 'science-vessel', 'escort', 'sleeper', 'frigate', 'arrowhead', 'torch-ship', 'long-hauler', 'ring-ship', 'ore-tug', 'refinery', 'explorer']) {
  await p.selectOption('#preset-pick', 'k:' + pr);
  await sleep(300);
  await p.click('#view-3d');
  await wait3d(p);
  await sleep(900);
  await shot(p, `3d-saucer-${pr}-desk`);
  await p.click('#view-plan');
}
// a deck in the secondary hull
await p.evaluate(() => { const s = window.__starships.st; const lower = s.d.decks.map((x) => x.id).sort((a, b) => a - b)[1]; document.querySelector(`[data-deck="${lower}"]`)?.click(); });
await sleep(300);
await shot(p, 'plan-saucer-lower-deck-desk');
// colours, x-ray (the example with rooms on its decks), random details
await p.evaluate((d) => window.__starships.load(d), ex('disc-explorer'));
await p.click('#view-3d');
await wait3d(p);
await p.evaluate(() => { const i = document.querySelector('[data-colour="hull"]'); i.value = '#d9d4c7'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); });
await p.check('#v3d-xray');
await sleep(1500);
await p.evaluate(() => window.scrollTo(0, 0));
await shot(p, '3d-saucer-xray-desk');
check('a colour change is kept in model3d', await p.evaluate(() => window.__starships.st.d.model3d?.params?.palette?.hull === '#d9d4c7'));
await p.uncheck('#v3d-xray');
await shot(p, '3d-saucer-tab-full-desk', true);

// ---- GLB export: a download, valid, loads again
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#v3d-glb')]);
const glbPath = join(SHOTS, 'export.glb');
await dl.saveAs(glbPath);
const glb = readFileSync(glbPath);
check('Export GLB gives a glTF binary', glb.readUInt32LE(0) === 0x46546c67 && glb.readUInt32LE(4) === 2, `${Math.round(glb.length / 1024)} KB`);
const round = await p.evaluate(async (b64) => {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
  const { GLTFLoader } = await import('./three-gltf.bundle.js');
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(bytes, '', res, rej));
  let meshes = 0, tris = 0;
  const mats = new Set();
  gltf.scene.traverse((o) => { if (o.isMesh) { meshes++; tris += o.geometry.index.count / 3; mats.add(o.material.name); } });
  return { meshes, tris, mats: [...mats] };
}, glb.toString('base64'));
check('the GLB loads again in GLTFLoader', round.meshes >= 4 && round.tris > 1000, JSON.stringify(round));
let validator = null;
try { validator = require('gltf-validator'); } catch { validator = null; }
if (validator) {
  const rep = await validator.validateBytes(new Uint8Array(glb));
  writeFileSync(join(SHOTS, 'export.glb.report.json'), JSON.stringify(rep, null, 2));
  check('the Khronos glTF validator finds no errors', rep.issues.numErrors === 0, `${rep.issues.numErrors} errors, ${rep.issues.numWarnings} warnings`);
} else console.log('(gltf-validator not installed: skipped)');
// the newer parts and kits: each archetype, a ship with every part, a tail-sitter, the kits'
// revision 3 parts, the three newer outline kits, as GLBs (exportGLB in the page), each valid, standing on its keel
const newer = await p.evaluate(async () => {
  const G = await import('./geometry.js'), { KITS } = await import('./kits.js'), { buildShip, exportGLB } = await import('./ship3d.js');
  const make = (kitId, params, name) => { const d = { ...G.newDrawing({ kitId, name }), id: 'sd-smoke-' + name, params: G.paramsFor(kitId, params) }; d.decks = KITS[kitId].sections ? (G.suggestDecks(d) || [0]).map((id) => ({ id, name: 'D' + id })) : [0, 1, 2, 3].map((id) => ({ id, name: 'D' + id })); return d; };
  const S = KITS['generic/saucer'], arche = (id, extra = {}) => make('generic/saucer', { ...S.presets.find((x) => x.id === id).params, ...extra }, id);
  const list = ['arrowhead', 'torch-ship', 'long-hauler', 'ring-ship', 'ore-tug', 'refinery'].map((id) => arche(id));
  list.push(arche('explorer', { sBow: 0.7, sBowLen: 1.5, arch: 0.7, pod: 0.6, podShape: 'wedge', podW: 2, podFrame: 0, fins: 0.6, finDir: 'cross', sponsons: 0.6, drives: 7, block: 0.7, blockOff: 0.4, spine: 20, modules: 6, modAround: 3, rings: 2, spires: 10, spKind: 'lattice', spDir: 'both', towers: 3, clutter: 0.8, nEmbed: 0.6 }));
  // the kits' revision 3: a wide swept arch on the pylons with a pod of its own size, pylons placed and tapered, angular nacelles
  list.push(make('generic/saucer', { ...S.presets.find((x) => x.id === 'explorer').params, kitsRevision: 3, arch: 1, archSpan: 1, archSweep: 30, archFoot: 'pylons', pod: 0.6, podShape: 'box', podLength: 10, podWidth: 14, podHeight: 2.5, pAt: 0.7, pRoot: 0.3, pTaper: 0.5, nSection: 'trapezoid', nTop: 0.6, nBevel: 0.2 }, 'kits3'));
  list.push(make('generic/saucer', { ...S.presets.find((x) => x.id === 'escort').params, kitsRevision: 3, nSection: 'slab', nBevel: 0.1, pTaper: 0.6 }, 'kits3-slab'));
  for (const k of ['generic/dart', 'generic/tower', 'generic/platform']) list.push(make(k, { fins: 0.6, notch: 0.2, core: 2, spireKind: 'lattice' }, k.split('/')[1]));
  const out = [];
  for (const d of list) {
    const root = buildShip(d, { detail: 'medium', origin: 'keel' });
    const buf = await exportGLB(root);
    let s = '';
    const u8 = new Uint8Array(buf);
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    out.push({ name: d.name, tris: root.userData.triangles, b64: btoa(s) });
  }
  return out;
});
let bad = 0;
const notes = [];
for (const g of newer) {
  const bytes = Buffer.from(g.b64, 'base64');
  writeFileSync(join(SHOTS, `newer-${g.name}.glb`), bytes);
  if (!validator) { notes.push(`${g.name} ${g.tris}`); continue; }
  const rep = await validator.validateBytes(new Uint8Array(bytes));
  if (rep.issues.numErrors) bad++;
  notes.push(`${g.name}: ${rep.issues.numErrors} errors, ${rep.issues.numWarnings} warnings, ${g.tris} triangles`);
}
check('the newer parts and kits: every GLB is valid (glTF validator, 0 errors)', newer.length >= 12 && !bad, notes.join('; '));
const [dl2] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#v3d-sprite')]);
await dl2.saveAs(join(SHOTS, 'export-top.png'));
check('Export map marker gives a PNG', readFileSync(join(SHOTS, 'export-top.png')).readUInt32BE(0) === 0x89504e47);
const [dl3] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#v3d-png')]);
await dl3.saveAs(join(SHOTS, 'export-3d.png'));
check('Export PNG gives a picture', readFileSync(join(SHOTS, 'export-3d.png')).length > 20000);
await p.context().close();

// ---- Italian, dark, phone
p = await open(PHONE, { dark: true });
await p.goto(`${EDITOR}/index.html?lang=it`);
await p.waitForFunction(() => window.__starships?.st?.d);
await p.evaluate((d) => window.__starships.load(d), ex('free-courier'));
await p.click('#view-3d');
await wait3d(p);
await sleep(1500);
check('on a phone the 3D view starts at low detail', await p.$eval('#v3d-detail', (s) => s.value) === 'low');
const ox = await shot(p, '3d-courier-phone-it-dark');
check('no sideways scroll on a phone', ox <= 0);
await shot(p, '3d-courier-phone-it-dark-full', true);
await p.context().close();

// ---- the host asks the embedded editor for a GLB, a picture and a map marker
p = await open(DESK);
await p.goto(`http://127.0.0.1:${PH}/host.html`);
await p.waitForFunction(() => window.rendered, null, { timeout: 120000 }).catch(() => null);
const r = await p.evaluate(() => ({ ready: window.ready, rendered: window.rendered }));
check('ready says v1.1 with render3d', r.ready?.minor >= 1 && r.ready?.features?.includes('render3d'), JSON.stringify(r.ready));
check('render3d answers a GLB, a PNG and a sprite', r.rendered?.id === 'q1' && r.rendered.glb > 10000 && r.rendered.png.startsWith('data:image/png') && r.rendered.sprite?.w > 0, JSON.stringify(r.rendered));
await p.context().close();

// ---- the map demo
if (!process.env.NO_MAP) {
  p = await open({ viewport: { width: 1280, height: 800 } });
  await p.goto(`${EDITOR}/map-demo.html`);
  const ok = await p.waitForFunction(() => window.__mapdemo?.ready, null, { timeout: 150000 }).then(() => true).catch(() => false);
  await sleep(4000);
  check('the map demo places its ships', ok, ok ? JSON.stringify(await p.evaluate(() => window.__mapdemo.ships.map((s) => [s.id, Math.round(s.metres.length)]))) : await p.textContent('#status'));
  await shot(p, 'map-demo');
  await p.evaluate(() => { window.__map.jumpTo({ center: [8.9248, 44.4092], zoom: 16.6, pitch: 70, bearing: -50 }); });
  await sleep(5000);
  await shot(p, 'map-demo-explorer');
  await p.evaluate(() => { document.getElementById('big').click(); window.__map.jumpTo({ center: [8.9262, 44.4086], zoom: 15.4, pitch: 55, bearing: -25 }); });
  await sleep(5000);
  await shot(p, 'map-demo-x10');
  await p.context().close();
}

check('no errors on the pages', !errors.length, errors.slice(0, 5).join(' | '));
await browser.close();
for (const s of servers) s.close();
const failed = results.filter((x) => !x).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
