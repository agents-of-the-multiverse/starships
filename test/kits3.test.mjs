// Kits, third round (the kits' revision 3) of the disc-and-nacelles kit: a wide arch (past the
// disc, swept, its legs on the secondary hull or the nacelle pylons), a pod of its own size, where
// the pylons meet the nacelles and the hull (and their taper), angular nacelles (slabs,
// trapezoids, bevelled), and a drawing's `kitsRevision`, which gates the one fix that changes old
// shapes (wings counted in the top view). Every new parameter's default is the old behaviour:
// test/regression.fixture.json (drawings made on main before kits-2 and before kits-3) shows the
// old parameters still make the very same ships.   node --test test/kits3.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as G from '../web/geometry.js';
import { KITS, KITS_REVISION } from '../web/kits.js';
import { frame, footprint, section, surfaces, saucerFoot, nacellePoly, nacSec, CHOICES } from '../web/spaceframe.js';
import { buildShip, geometryHash, forExport } from '../web/ship3d.js';

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const SAUCER = KITS['generic/saucer'];
const preset = (id) => SAUCER.presets.find((x) => x.id === id).params;
const P = (extra = {}, base = 'explorer') => G.paramsFor('generic/saucer', { ...(base ? preset(base) : {}), kitsRevision: 3, ...extra });
const ship = (extra, base = 'explorer', name = 'k3') => {
  const d = { ...G.newDrawing({ kitId: 'generic/saucer', name }), id: 'sd-k3-' + name, params: P(extra, base) };
  d.decks = (G.suggestDecks(d) || [0]).map((id) => ({ id, name: 'D' + id }));
  return d;
};
const hash = (str) => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); };
const cellsHash = (cells) => hash([...cells].sort().join(';'));
const NEW3 = ['nSection', 'nBevel', 'nTop', 'pTaper', 'pAt', 'pRoot', 'archSpan', 'archSweep', 'archFoot', 'podLength', 'podWidth', 'podHeight', 'kitsRevision'];

// ---------------------------------------------------------------- the revision, old drawings

test('the kits’ revision 3: a hidden kitsRevision parameter, 2 when missing, 3 in a new drawing', () => {
  assert.equal(KITS_REVISION, 3);
  const def = SAUCER.params.find((p) => p.key === 'kitsRevision');
  assert.ok(def && def.hidden && !def.group, 'hidden, on no section of the hull card');
  assert.equal(def.def, 2);
  assert.equal(def.max, KITS_REVISION);
  assert.equal(G.paramsFor('generic/saucer', {}).kitsRevision, 2, 'an old drawing reads as revision 2');
  assert.equal(G.newDrawing({ kitId: 'generic/saucer' }).params.kitsRevision, KITS_REVISION);
  assert.equal(G.freshParams('generic/saucer', preset('escort')).kitsRevision, KITS_REVISION);
  assert.equal(G.freshParams('generic/saucer', { kitsRevision: 2 }).kitsRevision, 2, 'given, kept');
  assert.ok(!('kitsRevision' in G.newDrawing({ kitId: 'generic/wedge' }).params), 'only a kit that has it');
  // a preset file: its own kitsRevision, else its requires, else the old shapes
  assert.equal(G.presetParams({ kit: 'generic/saucer', params: {} }).kitsRevision, 2);
  assert.equal(G.presetParams({ kit: 'generic/saucer', params: {}, requires: { kitsRevision: 3 } }).kitsRevision, 3);
  assert.equal(G.presetParams({ kit: 'generic/saucer', params: { kitsRevision: 2 }, requires: { kitsRevision: 3 } }).kitsRevision, 2);
  assert.equal(G.presetParams({ kit: 'generic/saucer', params: {}, requires: { kitsRevision: 9 } }).kitsRevision, KITS_REVISION);
  // normalize keeps a drawing's own (or none: 2)
  const old = { ...G.newDrawing({ kitId: 'generic/saucer' }), params: { ...preset('escort') } };
  assert.equal(G.normalize(old).params.kitsRevision, 2);
  assert.equal(G.normalize({ ...old, params: { ...old.params, kitsRevision: 3 } }).params.kitsRevision, 3);
});

test('the new parameters at their defaults make the very same ships, at either revision unless wings are drawn', () => {
  for (const k of NEW3) assert.ok(SAUCER.params.some((p) => p.key === k), k);
  const defs = Object.fromEntries(SAUCER.params.filter((p) => NEW3.includes(p.key) && p.key !== 'kitsRevision').map((p) => [p.key, p.def]));
  for (const pr of SAUCER.presets) {
    const a = { ...G.newDrawing({ kitId: 'generic/saucer' }), id: 'sd-a', params: G.paramsFor('generic/saucer', pr.params), decks: [{ id: 0, name: 'a' }, { id: 1, name: 'b' }] };
    const b = { ...a, params: G.paramsFor('generic/saucer', { ...pr.params, ...defs }) };
    assert.equal(cellsHash(G.hull(a).cells), cellsHash(G.hull(b).cells), pr.id);
    assert.equal(geometryHash(buildShip(a, { textures: false, detail: 'low' })), geometryHash(buildShip(b, { textures: false, detail: 'low' })), pr.id);
    // revision 3 changes only the ships with wings (or wing-shaped pylons) in their top view
    const c = { ...a, params: G.paramsFor('generic/saucer', { ...pr.params, kitsRevision: 3 }) };
    const winged = a.params.wings > 0 || (a.params.pShape === 'wing' && a.params.nacelles > 0);
    if (!winged) assert.equal(cellsHash(G.hull(c).cells), cellsHash(G.hull(a).cells), pr.id);
  }
});

test('the sdConvex fix, by revision: wings and wing pylons count in the top view from revision 3 only', () => {
  const p2 = G.paramsFor('generic/saucer', { ...preset('frigate'), wings: 0.6, kitsRevision: 2 });
  const p3 = { ...p2, kitsRevision: 3 };
  const W = frame(p3).wings, mid = [W.tipX1 - W.tipC / 2, W.y1 - 0.4];
  assert.ok(footprint(frame(p2))(...mid) > 0, 'revision 2: the wing is not in the top view (the old shapes)');
  assert.ok(footprint(frame(p3))(...mid) < 0, 'revision 3: it is');
  const h2 = G.hull({ kit: { id: 'generic/saucer' }, params: p2 }), h3 = G.hull({ kit: { id: 'generic/saucer' }, params: p3 });
  assert.ok(h3.cells.size > h2.cells.size + 20 && h3.h > h2.h, `${h2.cells.size} → ${h3.cells.size}, ${h2.h} → ${h3.h}`);
  // a wing pylon: its plate between the hull and the nacelle
  const q = frame(P({ pShape: 'wing', pLen: 8, pAngle: 0, nLevel: 'level' }, 'frigate')).pylons.find((y) => y.to.y > 0);
  const m = [(q.from.x + q.to.x) / 2, (q.from.y + q.to.y) / 2 + 1.2];
  assert.ok(footprint(frame(P({ pShape: 'wing', pLen: 8, pAngle: 0, nLevel: 'level' }, 'frigate')))(...m) < 0);
  assert.ok(footprint(frame(P({ pShape: 'wing', pLen: 8, pAngle: 0, nLevel: 'level', kitsRevision: 2 }, 'frigate')))(...m) > 0);
});

// ---------------------------------------------------------------- the wide arch

test('wide arch: its half-span a share of the beam, past the disc, swept, its legs on the pylons or the hull', () => {
  const base = { arch: 1, archPos: -0.9, archH: 1, archChord: 1.5 };
  const narrow = frame(P(base)), wide = frame(P({ ...base, archSpan: 1, archFoot: 'pylons' }));
  const N = wide.nacelles.find((q) => q.y > 0), half = Math.max(wide.saucer.b, N.y + N.R * N.sw);
  assert.ok(Math.abs(wide.arch.y - half) < 1e-9, 'archSpan 1: the whole half-beam');
  assert.ok(wide.arch.y > narrow.arch.y * 1.3 && saucerFoot(wide.saucer, wide.arch.x, wide.arch.y) > 1, `${narrow.arch.y} → ${wide.arch.y}: past the disc`);
  // the legs end on the outer pylon, near the nacelle
  const Y = wide.pylons.find((q) => q.to.y > 0), at = [0, 1, 2].map((k) => { const a = [Y.from.x, Y.from.y, Y.from.h][k], b = [Y.to.x, Y.to.y, Y.to.h][k]; return a + (b - a) * 0.85; });
  assert.deepEqual(wide.arch.foot, at);
  const legs = wide.prims.filter((q) => q.look === 'arch');
  assert.equal(legs.length, 4, 'two halves of the bar, two legs');
  // the bar's end over the leg; seen from above, the arch is in the hull's squares
  const foot = footprint(wide);
  assert.ok(foot(wide.arch.x, wide.arch.y * 0.95) < 0 && foot(wide.arch.x, -wide.arch.y * 0.95) < 0);
  // swept back: its ends behind its middle by span × tan(sweep)
  const sw = frame(P({ ...base, archSpan: 0.8, archSweep: 30 }));
  assert.ok(Math.abs(sw.arch.x - sw.arch.xe - sw.arch.y * Math.tan(Math.PI / 6)) < 1e-9);
  // on the secondary hull's flanks
  const hl = frame(P({ ...base, archSpan: 0.5, archFoot: 'hull2', archPos: -0.6 }));
  const H = hl.hull2, u = (hl.arch.foot[0] - H.xr) / H.L;
  assert.ok(Math.abs(hl.arch.foot[1] - H.ry(u) * 0.85) < 1e-9);
  // the pod rides it
  const pod = frame(P({ ...base, archSpan: 1, archFoot: 'pylons', pod: 0.6 }));
  assert.ok(Math.abs(pod.pod.x - pod.arch.x) < 1e-9 && pod.pod.h > pod.arch.h);
  // no pylons (no nacelles): the legs stand on the surface
  const bare = frame(P({ ...base, archSpan: 0.6, archFoot: 'pylons', nacelles: 0 }));
  assert.ok(bare.arch.foot[2] <= surfaces(bare, bare.arch.xe, bare.arch.y)?.top ?? Infinity);
  // 3D: the arch's plates are drawn
  assert.notEqual(geometryHash(buildShip(ship({ ...base, archSpan: 1, archFoot: 'pylons' }, 'explorer', 'wa'), { textures: false, detail: 'low' })), geometryHash(buildShip(ship(base, 'explorer', 'na'), { textures: false, detail: 'low' })));
});

// ---------------------------------------------------------------- the pod

test('free-size pod: length, width and height of its own; 0 keeps the size from the nacelles', () => {
  const coupled = frame(P({ pod: 0.6, podShape: 'box' })).pod;
  const free = frame(P({ pod: 0.6, podShape: 'box', podLength: 14, podWidth: 18, podHeight: 3 })).pod;
  assert.equal(free.len, 14);
  assert.equal(free.ry, 9);
  assert.equal(free.hr, 1.5);
  const p0 = P({ pod: 0.6, podShape: 'box' });
  assert.equal(coupled.len, Math.max(1.5, 0.6 * p0.nLength * 0.45));
  // the plan holds it: a point near its wide edge is on deck when sliced at its height
  const f = frame(P({ pod: 0.6, podShape: 'box', podLength: 14, podWidth: 18, podHeight: 3 }));
  assert.ok(section(f, f.pod.h)(f.pod.x, 8.5) < 0);
  assert.ok(footprint(f)(f.pod.x, 8.7) < 0);
  // a wide pod sets the hull's box
  const H = G.hull({ kit: { id: 'generic/saucer' }, params: P({ saucer: false, hWidth: 4, nacelles: 0, pod: 0.6, podShape: 'disc', podWidth: 40 }) });
  assert.ok(H.h >= 40, `${H.h}`);
  for (const shape of CHOICES.podShape) {
    const q = frame(P({ pod: 0.5, podShape: shape, podHeight: 4 })).pod;
    assert.equal(q.hr, 2, shape);
  }
});

// ---------------------------------------------------------------- the pylons

test('pylon attach points: where they meet the nacelles (pAt) and the hull (pRoot), and their taper', () => {
  const p0 = P({}, 'explorer'), f0 = frame(p0), N = f0.nacelles[0];
  const tip = (f) => f.pylons[0].to.x;
  assert.equal(tip(frame(P({ pAt: 0.4 }))), N.x - N.L * 0.1, '0.4: the old place');
  for (const at of [0, 0.25, 0.75, 1]) assert.ok(Math.abs(tip(frame(P({ pAt: at }))) - (N.x - N.L / 2 + at * N.L)) < 1e-9, String(at));
  const M = f0.mount;
  for (const r of [0.1, 0.5, 0.9]) {
    const root = frame(P({ pRoot: r })).pylons[0].from.x;
    assert.ok(Math.abs(root - Math.min(Math.max(M.xr + r * (M.xf - M.xr), M.xr + 0.5), M.xf - 0.5)) < 1e-9, String(r));
  }
  // with the root placed, the sweep does not move it
  assert.equal(frame(P({ pRoot: 0.3, pSweep: -30 })).pylons[0].from.x, frame(P({ pRoot: 0.3, pSweep: 50 })).pylons[0].from.x);
  // taper: a blade becomes a tapered plate in 3D, the same at 1
  const h = (x) => geometryHash(buildShip(ship(x, 'explorer', 'py' + JSON.stringify(x).length), { textures: false, detail: 'low' }));
  assert.notEqual(h({ pTaper: 0.5 }), h({}));
  assert.equal(frame(P({ pTaper: 0.5 })).pylons[0].taper, 0.5);
  // on the disc mount too
  const disc = frame(P({ pRoot: 0.8, pAt: 0.9 }, 'escort'));
  assert.ok(disc.pylons.length && disc.pylons.every((y) => Number.isFinite(y.from.x + y.to.x)));
});

// ---------------------------------------------------------------- angular nacelles

test('angular nacelles: a slab or a trapezoid section, its corners cut, in the decks, the top view and the 3D model', () => {
  const rect = nacellePoly('slab', 0), trap = nacellePoly('trapezoid', 0, 0.5), bev = nacellePoly('slab', 0.3);
  assert.deepEqual(rect, [[1, -1], [1, 1], [-1, 1], [-1, -1]]);
  assert.deepEqual(trap.map(([y]) => Math.abs(y)), [1, 0.5, 0.5, 1]);
  assert.equal(bev.length, 8);
  assert.deepEqual(nacellePoly('trapezoid', 0, 1.6).map(([y]) => +Math.abs(y).toFixed(4)), [0.625, 1, 1, 0.625], 'the wider side is 1');
  const fr = frame(P({ nSection: 'slab', nBevel: 0 })), fe = frame(P({}));
  const N = fr.nacelles[0], E = fe.nacelles[0];
  // a slab's corner region is solid, an ellipse's is not
  const ry = N.R * N.sw, rh = N.R * N.sh, x = N.x;
  assert.ok(nacSec(N, x, N.y + ry * 0.9, N.h + rh * 0.9) < 0);
  assert.ok(nacSec(E, x, E.y + ry * 0.9, E.h + rh * 0.9) > 0);
  // a flat top: the same height across most of the width
  const s1 = surfaces(fr, x, N.y), s2 = surfaces(fr, x, N.y + ry * 0.8);
  assert.ok(Math.abs(s1.top - s2.top) < 1e-9 && Math.abs(s1.top - (N.h + rh)) < 1e-9);
  // a trapezoid narrower on top: near the top edge, outside; near the bottom edge, inside
  const T = frame(P({ nSection: 'trapezoid', nTop: 0.5, nBevel: 0 })).nacelles[0];
  assert.ok(nacSec(T, x, T.y + ry * 0.8, T.h + rh * 0.9) > 0 && nacSec(T, x, T.y + ry * 0.8, T.h - rh * 0.9) < 0);
  // the nacelles' cut corners: the bevelled corner is outside
  const B = frame(P({ nSection: 'slab', nBevel: 0.4 })).nacelles[0];
  assert.ok(nacSec(B, x, B.y + ry * 0.97, B.h + rh * 0.97) > 0);
  // the 3D model: flat faces, fewer triangles than the round loft at medium detail; a valid model
  const round = buildShip(ship({}, 'explorer', 'nr'), { textures: false, detail: 'medium' }), slab = buildShip(ship({ nSection: 'slab' }, 'explorer', 'ns'), { textures: false, detail: 'medium' });
  assert.notEqual(geometryHash(slab), geometryHash(round));
  assert.ok(slab.userData.triangles < round.userData.triangles);
  // the deck through the nacelles has their squares
  const d = ship({ nSection: 'slab', nDiam: 5 }, 'explorer', 'nd');
  assert.ok(d.decks.length >= 3);
});

// ---------------------------------------------------------------- budget, schema, export

test('kits-3 parts stay within the triangle budget and export as GLB', async () => {
  const busy = { nacelles: 4, nLevel: 'split', nSection: 'trapezoid', nBevel: 0.3, pTaper: 0.4, pAt: 0.8, pRoot: 0.2, arch: 1, archSpan: 1.2, archSweep: 40, archFoot: 'pylons', pod: 1, podLength: 30, podWidth: 50, podHeight: 10, podShape: 'wedge', wings: 0.6, fins: 1, finDir: 'cross', drives: 7, spires: 32, spKind: 'lattice', clutter: 1 };
  for (const d of [ship(busy, 'explorer', 'busy3'), ship({ ...busy, orient: 'tail' }, 'explorer', 'busy3t')]) {
    const low = buildShip(d, { textures: false, detail: 'low' }).userData.triangles, med = buildShip(d, { textures: false, detail: 'medium' }).userData.triangles;
    assert.ok(low < 60000, `${d.name}: ${low} at low`);
    assert.ok(med < 150000, `${d.name}: ${med} at medium`);
  }
  const root = buildShip(ship(busy, 'explorer', 'glb3'), { textures: false, detail: 'low' });
  assert.ok(forExport(root));
});

test('starships-preset/1 with requires.kitsRevision 3 validates; the docs explain kitsRevision', () => {
  const schema = JSON.parse(read('../schema/starships-preset-1.schema.json'));
  const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
  addFormats(ajv);
  const ok = ajv.compile(schema);
  assert.ok(ok({ format: 'starships-preset/1', kit: 'generic/saucer', name: 'x', params: P({ archSpan: 1, nSection: 'slab' }), requires: { kitsRevision: 3 } }));
  const doc = read('../docs/FORMAT.md');
  assert.match(doc, /`kitsRevision`/);
  assert.match(doc, /revision 3/);
});
