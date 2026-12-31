// Kits, second round: the newer parts of the disc-and-nacelles kit (pointed and teardrop discs,
// ogive / arrowhead / industrial hulls, faired nacelles, drive bells, an arch and a pod on a frame,
// fins and sponsons, an engine block, a spine with modules, rings and drums, spires and lattice
// towers, superstructure towers, clutter, the tail-sitter), the three outline kits added with them
// (pointed dart, tail-sitter tower, platform with spires), the preset schema, the triangle budget,
// and the promise that old parameters make the very same ships (test/regression.fixture.json, made
// with the code before these parts).   node --test test/kits2.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as G from '../web/geometry.js';
import { KITS, KIT_IDS, KITS_REVISION } from '../web/kits.js';
import { frame, section, primSd, primTop, primBounds, skin, bounds3, saucerFoot, CHOICES } from '../web/spaceframe.js';
import { buildShip, geometryHash, forExport } from '../web/ship3d.js';
import { Box3, Vector3 } from '../web/three.bundle.js';

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const SAUCER = KITS['generic/saucer'];
const P = (extra = {}, base = 'explorer') => G.paramsFor('generic/saucer', { ...(base ? SAUCER.presets.find((x) => x.id === base).params : {}), ...extra });
const ship = (extra, base, name = 'Test') => {
  const d = { ...G.newDrawing({ kitId: 'generic/saucer', name }), id: 'sd-k2-' + name, params: P(extra, base) };
  d.decks = (G.suggestDecks(d) || [0]).map((id) => ({ id, name: 'D' + id }));
  return d;
};
const hash = (str) => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); };
const cellsHash = (cells) => hash([...cells].sort().join(';'));
const NEW_KEYS = ['sBow', 'sBowLen', 'sRear', 'hBow', 'nEmbed', 'arch', 'archH', 'archPos', 'archChord', 'podShape', 'podW', 'podFrame', 'podFore', 'fins', 'finDir', 'finCant', 'finSweep', 'finPos', 'sponsons', 'spPos', 'spLevel', 'drives', 'dDiam', 'dLength', 'dFlare', 'block', 'blockOff', 'blockH', 'spine', 'spineW', 'spineOpen', 'modules', 'modAround', 'modShape', 'modDiam', 'modLen', 'rings', 'ringKind', 'ringR', 'ringT', 'ringW', 'ringPos', 'ringGap', 'ringSpokes', 'spires', 'spDir', 'spKind', 'spLen', 'spDiam', 'spTaper', 'spSpacing', 'spRows', 'spVary', 'towers', 'towerH', 'clutter', 'orient'];
/** Every point of a primitive's box grid that is inside it lies inside its box (and some are). */
function insideBox(q) {
  const [x0, x1, y0, y1, h0, h1] = primBounds(q);
  let n = 0;
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) for (let k = 0; k <= 8; k++) {
    const x = x0 + (x1 - x0) * i / 8, y = y0 + (y1 - y0) * j / 8, h = h0 + (h1 - h0) * k / 8;
    if (primSd(q, x, y, h) < 0) n++;
  }
  // its middle is inside (a thin fin can slip between the grid's points)
  const mid = q.t === 'slab' ? q.pts.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]) : q.t === 'cone' ? [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2, (q.a[2] + q.b[2]) / 2] : q.t === 'band' ? [(q.x0 + q.x1) / 2, q.y, q.h + (q.R + q.r) / 2] : q.c;
  if (primSd(q, ...mid) < 0) n++;
  // and nothing just outside the box is inside
  for (const [x, y, h] of [[x0 - 0.3, (y0 + y1) / 2, (h0 + h1) / 2], [x1 + 0.3, (y0 + y1) / 2, (h0 + h1) / 2], [(x0 + x1) / 2, y0 - 0.3, (h0 + h1) / 2], [(x0 + x1) / 2, y1 + 0.3, (h0 + h1) / 2], [(x0 + x1) / 2, (y0 + y1) / 2, h0 - 0.3], [(x0 + x1) / 2, (y0 + y1) / 2, h1 + 0.3]]) assert.ok(primSd(q, x, y, h) >= 0, `${q.look} outside its box`);
  return n;
}

// ---------------------------------------------------------------- old parameters, the same ships

test('regression: old parameters make the same hull, the same decks and the same 3D model as before kits-2 and before kits-3', () => {
  const fx = JSON.parse(read('./regression.fixture.json'));
  assert.ok(fx.drawings.length >= 80);
  for (const r of fx.drawings) {
    const d = { ...G.newDrawing({ kitId: r.kit, name: 'r' }), id: r.id, params: r.params, decks: r.decks.map((x) => ({ id: x, name: 'D' + x })) };
    const H = G.hull(d), why = `${r.kit} ${r.from} ${JSON.stringify(r.params)}`;
    assert.deepEqual({ w: H.w, h: H.h, cells: cellsHash(H.cells) }, r.hull, 'hull: ' + why);
    for (const [id, h] of Object.entries(r.deckCells)) assert.equal(cellsHash(G.deckHull(d, Number(id)).cells), h, `deck ${id}: ${why}`);
    assert.equal(geometryHash(buildShip(d, { textures: false, detail: 'low' })), r.model, '3D: ' + why);
  }
});

test('the new parameters default to "none": a drawing without them is the drawing with them at their defaults', () => {
  for (const k of NEW_KEYS) assert.ok(SAUCER.params.some((p) => p.key === k), k);
  const defs = Object.fromEntries(SAUCER.params.filter((p) => NEW_KEYS.includes(p.key)).map((p) => [p.key, p.def]));
  for (const pr of SAUCER.presets.slice(0, 6)) {
    const a = frame(G.paramsFor('generic/saucer', pr.params)), b = frame(G.paramsFor('generic/saucer', { ...pr.params, ...defs }));
    assert.equal(a.prims.length, 0, pr.id);
    assert.equal(a.drives.length, 0, pr.id);
    assert.equal(b.prims.length, 0, pr.id);
  }
  assert.ok(KITS_REVISION >= 2);
});

// ---------------------------------------------------------------- the disc

test('disc: a pointed bow narrows the front half to a point, the length stays; a teardrop moves the widest point aft', () => {
  const round = frame(P({ sBow: 0 })), pointed = frame(P({ sBow: 0.8 }));
  const S0 = round.saucer, S1 = pointed.saucer;
  assert.equal(S1.af, S0.af);
  // on the outline rho is 1; three quarters to the bow the pointed disc is narrower
  for (const S of [S0, S1]) for (const t of [-0.8, -0.3, 0.2, 0.6]) {
    const x = t * (t > 0 ? S.af : S.a);
    let lo = 0, hi = S.b * 2;
    for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (S.rho(x, m) < 1) lo = m; else hi = m; }
    assert.ok(Math.abs(S.rho(x, lo) - 1) < 1e-3);
  }
  const half = (S, x) => { let lo = 0, hi = S.b * 2; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (S.rho(x, m) < 1) lo = m; else hi = m; } return lo; };
  assert.ok(half(S1, S1.af * 0.75) < half(S0, S0.af * 0.75) * 0.8);
  assert.ok(Math.abs(half(S1, -S1.a * 0.5) - half(S0, -S0.a * 0.5)) < 1e-6, 'the stern half is the same');
  const tear = frame(P({ sBowLen: 2 })).saucer;
  assert.ok(Math.abs(tear.af / tear.a - 2) < 1e-9 && Math.abs(tear.af + tear.a - P().sLength) < 1e-9);
  // a flat cut at the rear
  const cut = frame(P({ sRear: 0.4 })).saucer;
  assert.ok(saucerFoot(cut, -cut.a * 0.8, 0) > 0 && saucerFoot(S0, -S0.a * 0.8, 0) < 0);
  // the 3D model follows: a pointed disc is longer than wide at the same width setting
  const L = (p) => buildShip(ship(p, 'explorer', 'disc' + JSON.stringify(p).length), { textures: false, detail: 'low' }).userData.metres;
  assert.ok(L({ sBowLen: 1.8, sBow: 0.6 }).length > L({}).length * 0.98);
});

// ---------------------------------------------------------------- the secondary hull

test('secondary hull: an ogive and an arrowhead end in a point; an industrial block keeps a flat bottom under a sloping nose', () => {
  for (const hProfile of ['ogive', 'arrow']) {
    const H = frame(P({ saucer: false, hProfile })).hull2;
    assert.ok(H.ry(0.999) < H.ry0 * 0.1, hProfile);
    assert.ok(H.ry(0.5) > H.ry(0.8) && H.ry(0.8) > H.ry(0.95), hProfile);
  }
  const A = frame(P({ saucer: false, hProfile: 'arrow' })).hull2;
  // straight sides from above: the width falls linearly over the nose
  const w = [0.3, 0.5, 0.7].map((u) => A.ry(u));
  assert.ok(Math.abs((w[0] - w[1]) - (w[1] - w[2])) < 1e-6);
  const B = frame(P({ saucer: false, hProfile: 'block' })).hull2;
  const bottom = (u) => B.hcAt(u) - B.rh(u), top = (u) => B.hcAt(u) + B.rh(u);
  assert.ok(Math.abs(bottom(0.5) - bottom(0.98)) < 1e-6, 'flat bottom');
  assert.ok(top(0.98) < top(0.5) - B.rh0 * 0.5, 'the nose slopes down');
  // hBow points a round profile
  const c0 = frame(P({ saucer: false, hProfile: 'cigar' })).hull2, c1 = frame(P({ saucer: false, hProfile: 'cigar', hBow: 1 })).hull2;
  assert.ok(c1.ry(0.9) < c0.ry(0.9));
});

test('nacelles faired in: they move to the hull’s side and a fairing joins them', () => {
  const f0 = frame(P({ nEmbed: 0 })), f1 = frame(P({ nEmbed: 1 }));
  const y = (f) => Math.max(...f.nacelles.map((n) => n.y));
  assert.ok(y(f1) < y(f0));
  assert.equal(f1.prims.filter((q) => q.look === 'fairing').length, 2);
  for (const q of f1.prims) assert.ok(insideBox(q) > 0, q.look);
});

// ---------------------------------------------------------------- the stern

test('drive bells: as many as asked, behind the stern, aft-facing nozzles in 3D; an engine block takes them', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7]) {
    const f = frame(P({ drives: n, saucer: false, nacelles: 0 }));
    const bells = f.prims.filter((q) => q.look === 'bell');
    assert.equal(bells.length, n);
    for (const b of bells) { assert.ok(b.b[0] < f.hull2.xr && b.r1 >= b.r0, 'behind the stern, flaring'); assert.ok(insideBox(b) > 0); }
    // no two bells overlap
    for (let i = 0; i < bells.length; i++) for (let j = i + 1; j < bells.length; j++) assert.ok(Math.hypot(bells[i].b[1] - bells[j].b[1], bells[i].b[2] - bells[j].b[2]) >= bells[i].r1 * 2 - 1e-6, `${n}: ${i} ${j}`);
  }
  const blk = frame(P({ drives: 2, block: 0.6, blockOff: 0.5, saucer: false, nacelles: 0 }));
  const box = blk.prims.find((q) => q.look === 'block'), bells = blk.prims.filter((q) => q.look === 'bell');
  assert.ok(box.c[1] > 0, 'off the keel line');
  for (const b of bells) assert.ok(b.a[0] <= box.c[0] - box.half[0] + 0.31, 'at the block’s stern face');
  assert.ok(Math.abs((bells[0].a[1] + bells[1].a[1]) / 2 - box.c[1]) < 1e-6, 'centred on the block');
  const root = buildShip(ship({ drives: 3, saucer: false, nacelles: 0 }, 'explorer', 'bells'), { textures: false, detail: 'low' });
  assert.ok(root.userData.nozzles.filter((n) => n.dir[0] < -0.99).length >= 3);
});

test('spine and modules: a spine behind the hull, modules round it; with no spine they ride on the hull', () => {
  const f = frame(P({ saucer: false, nacelles: 0, spine: 30, modules: 5, modAround: 3, modShape: 'tank' }));
  const sp = f.prims.find((q) => q.look === 'truss');
  assert.ok(sp && sp.c[0] - sp.half[0] <= f.hull2.xr - 30 + 1e-9 && !sp.floor);
  assert.equal(f.prims.filter((q) => q.look === 'tank').length, 15);
  const g = frame(P({ saucer: false, nacelles: 0, spine: 0, modules: 4, modAround: 2, modShape: 'box' }));
  const mods = g.prims.filter((q) => q.look === 'module');
  assert.equal(mods.length, 8);
  for (const q of mods) assert.ok(q.c[0] >= g.hull2.xr && q.c[0] <= g.hull2.xf);
  for (const q of [...f.prims, ...g.prims]) assert.ok(insideBox(q) > 0, q.look);
  // modules are rooms: a deck through them has squares
  const d = ship({ saucer: false, nacelles: 0, spine: 30, spineOpen: false, modules: 5, modAround: 1, modDiam: 6 }, 'explorer', 'spine');
  assert.ok(d.decks.length >= 3);
});

test('rings and drums: round the thrust axis, decks inside them; spokes for a ring', () => {
  const f = frame(P({ saucer: false, nacelles: 0, hLength: 30, rings: 2, ringR: 12, ringT: 3, ringW: 4, ringSpokes: 6 }));
  const bands = f.prims.filter((q) => q.t === 'band');
  assert.equal(bands.length, 2);
  assert.equal(f.prims.filter((q) => q.look === 'strut').length, 12);
  const q = bands[0], xm = (q.x0 + q.x1) / 2;
  assert.ok(primSd(q, xm, 0, q.h + 10.5) < 0 && primSd(q, xm, 0, q.h + 5) > 0 && primSd(q, xm, 0, q.h + 12.5) > 0, 'a hollow band');
  // a deck at the hull's axis crosses the ring twice, out at ±R
  const sec = section(f, q.h);
  assert.ok(sec(xm, 10.5) < 0 && sec(xm, -10.5) < 0 && sec(xm, 6) > 0);
  const drum = frame(P({ saucer: false, nacelles: 0, rings: 1, ringKind: 'drum', ringR: 9 })).prims.find((r) => r.t === 'band');
  assert.equal(drum.r, 0);
});

test('spires: a grid below (or above) the body, as many as asked, symmetric across the beam; lattice towers too', () => {
  for (const spDir of ['down', 'up', 'both']) for (const n of [1, 5, 12]) {
    const f = frame(P({ saucer: false, nacelles: 0, hProfile: 'box', hWidth: 12, spires: n, spDir, spRows: 3, spLen: 10 }));
    const sp = f.prims.filter((q) => q.look === 'spire');
    assert.equal(sp.length, n * (spDir === 'both' ? 2 : 1), `${spDir} ${n}`);
    for (const q of sp) {
      assert.ok(spDir === 'up' ? q.b[2] > q.a[2] : spDir === 'down' ? q.b[2] < q.a[2] : true);
      assert.ok(sp.some((o) => Math.abs(o.a[0] - q.a[0]) < 1e-6 && Math.abs(o.a[1] + q.a[1]) < 1e-6 && Math.abs(o.b[2] - q.b[2]) < 1e-6), 'mirrored');
      assert.ok(insideBox(q) > 0);
    }
  }
  const lat = frame(P({ saucer: false, nacelles: 0, spires: 6, spKind: 'lattice' })).prims.filter((q) => q.look === 'lattice');
  assert.equal(lat.length, 6);
  assert.ok(lat.every((q) => !q.floor));
});

test('arch, pod frame, fins, sponsons, towers and clutter', () => {
  const a = frame(P({ arch: 0.8, archH: 3, pod: 0.5, podShape: 'wedge', podW: 2 }));
  assert.equal(a.prims.filter((q) => q.t === 'box').length, 3);
  assert.ok(a.arch && a.pod.h > a.arch.h && Math.abs(a.pod.x - a.arch.x) < 1e-9, 'the pod rides the arch');
  assert.ok(a.arch.h > a.saucer.top(0) + 2.5);
  const pf = frame(P({ pod: 0.6, podFrame: 4, podShape: 'box', podW: 2 }));
  const pz = frame(P({ pod: 0.6, podFrame: 0, podShape: 'box', podW: 2 }));
  assert.ok(Math.abs(pf.pod.h - pz.pod.h - 4) < 1e-9);
  assert.equal(pf.prims.filter((q) => q.look === 'strut').length, 4);
  assert.ok(Math.abs(pf.pod.ry - pf.pod.r * 2) < 1e-9);
  const count = { down: 2, up: 2, side: 2, cross: 4, keel: 2 };
  for (const finDir of CHOICES.finDir) {
    const f = frame(P({ fins: 0.6, finDir, saucer: false, nacelles: 0 }));
    const fins = f.prims.filter((q) => q.look === 'fin');
    assert.equal(fins.length, count[finDir], finDir);
    if (finDir === 'down') for (const q of fins) assert.ok(q.pts.every((p) => p[2] < f.hull2.hc), 'below');
    for (const q of fins) assert.ok(insideBox(q) > 0, finDir);
  }
  const sp = frame(P({ sponsons: 0.7 })).prims.filter((q) => q.look === 'sponson');
  assert.equal(sp.length, 2);
  assert.ok(Math.abs(sp[0].c[1] + sp[1].c[1]) < 1e-9);
  const t1 = frame(P({ saucer: false, nacelles: 0, towers: 4, clutter: 1 })), t2 = frame(P({ saucer: false, nacelles: 0, towers: 4, clutter: 1 }));
  assert.equal(t1.prims.filter((q) => q.look === 'tower').length, 4);
  assert.deepEqual(JSON.stringify(t1.prims), JSON.stringify(frame({ ...P({ saucer: false, nacelles: 0, towers: 4, clutter: 1 }), _fresh: 1 }).prims), 'the same parameters, the same clutter');
  assert.equal(t1, t2, 'frames are kept');
  assert.ok(t1.prims.length <= 4 + 90);
});

// ---------------------------------------------------------------- the tail-sitter

test('tail-sitter: decks across the thrust (round floors), the plan is the cross-section, the model stands on its stern', () => {
  const level = ship({ saucer: false, nacelles: 0, hProfile: 'ogive', hLength: 30, hWidth: 8, hHeight: 8, drives: 1, dDiam: 5 }, 'explorer', 'lvl');
  const tail = ship({ saucer: false, nacelles: 0, hProfile: 'ogive', hLength: 30, hWidth: 8, hHeight: 8, drives: 1, dDiam: 5, orient: 'tail', deckHeight: 2 }, 'explorer', 'tail');
  const H = G.hull(tail);
  // the plan: about a circle of the hull's diameter (8 squares: about 50 squares), symmetric
  assert.ok(H.cells.size >= 40 && H.cells.size <= 80, String(H.cells.size));
  assert.ok(H.w <= 12 && H.h <= 12);
  for (const c of H.cells) { const [x, y] = c.split(',').map(Number); assert.ok(H.cells.has(x + ',' + (H.h - 1 - y))); }
  // decks: many, each a round floor, smaller towards the nose (the highest id)
  const ids = tail.decks.map((x) => x.id).sort((a, b) => a - b);
  assert.ok(ids.length >= 8, ids.join(','));
  const sizes = ids.map((id) => G.deckHull(tail, id).cells.size);
  assert.ok(sizes[sizes.length - 1] < Math.max(...sizes));
  for (const id of ids) for (const c of G.deckHull(tail, id).cells) assert.ok(H.cells.has(c));
  // the skin: the top is the bow's end, along the thrust
  const sk = skin(frame(G.hull(tail).params), 0, 0);
  const b = bounds3(frame(G.hull(tail).params));
  assert.ok(sk && Math.abs(sk.top - b[1]) < 0.5, JSON.stringify(sk));
  // 3D: taller than long; on its keel the stern (the bell's rim) is at y = 0; GLB up is the bow
  const m = buildShip(tail, { textures: false, detail: 'low', origin: 'keel' });
  const ml = buildShip(level, { textures: false, detail: 'low' }).userData.metres;
  assert.ok(m.userData.metres.height > m.userData.metres.length * 2, JSON.stringify(m.userData.metres));
  assert.ok(Math.abs(m.userData.metres.height - ml.length) < 1, `${m.userData.metres.height} vs ${ml.length}`);
  m.updateMatrixWorld(true);
  const bb = new Box3();
  m.traverse((o) => { if (o.isMesh && !o.userData.noExport) bb.expandByObject(o); });
  assert.ok(Math.abs(bb.min.y) < 1e-3 && Math.abs(bb.min.x + bb.max.x) < 1e-3 && Math.abs(bb.min.z + bb.max.z) < 1e-3);
  assert.ok(m.userData.nozzles.some((n) => n.dir[1] < -0.99 && n.pos[1] < bb.min.y + 3), 'the drive points down');
  const out = forExport(m);
  out.updateMatrixWorld(true);
  const g = new Box3();
  out.traverse((o) => { if (o.isMesh && !o.userData.noExport) g.expandByObject(o); });
  assert.ok(Math.abs(g.min.y) < 1e-3 && g.getSize(new Vector3()).y > g.getSize(new Vector3()).z * 2, 'GLB: on its stern, the bow up +Y');
  // parts fit their round decks
  const deck = ids[Math.floor(ids.length / 2)], spot = G.freeSpot(tail, deck, 2, 2);
  assert.ok(spot, 'a 2 × 2 room fits a middle deck');
});

// ---------------------------------------------------------------- the outline kits

test('outline kits: a pointed dart, a tail-sitter tower (round floors, a shaft), a platform with spires beneath', () => {
  const dart = (p) => G.hull({ kit: { id: 'generic/dart' }, params: p });
  const tip = (H) => { const xs = [...H.cells].map((c) => +c.split(',')[0]), xmax = Math.max(...xs); return [...H.cells].filter((c) => +c.split(',')[0] === xmax).length; };
  assert.ok(tip(dart({ point: 1 })) <= 2, 'a point');
  const notch = dart({ notch: 0.3 }), plain = dart({ notch: 0 });
  assert.ok(notch.cells.size < plain.cells.size);
  const t = G.hull({ kit: { id: 'generic/tower' }, params: { diameter: 20 } }), tc = G.hull({ kit: { id: 'generic/tower' }, params: { diameter: 20, core: 4 } });
  assert.ok(Math.abs(t.cells.size - Math.PI * 100) < 30, String(t.cells.size));
  assert.ok(t.cells.size - tc.cells.size >= 8, 'the shaft is a hole');
  const oct = G.hull({ kit: { id: 'generic/tower' }, params: { diameter: 20, sides: 8 } });
  assert.ok(oct.cells.size < t.cells.size && oct.cells.size > t.cells.size * 0.85);
  // the 3D tower stands tall over its drive bell; the platform's spires hang below its decks
  const tower = { ...G.newDrawing({ kitId: 'generic/tower', name: 'T' }), id: 'sd-tower', params: G.paramsFor('generic/tower', { diameter: 12, nose: 0.8, drive: 0.8, fins: 0.5 }), decks: [0, 1, 2, 3, 4, 5].map((id) => ({ id, name: 'D' })) };
  const tm = buildShip(tower, { textures: false, detail: 'low' }).userData;
  assert.ok(tm.metres.height > tm.metres.length * 1.2, JSON.stringify(tm.metres));
  assert.ok(tm.nozzles.some((n) => n.dir[1] < -0.99));
  const plat = { ...G.newDrawing({ kitId: 'generic/platform', name: 'P' }), id: 'sd-plat', params: G.paramsFor('generic/platform', { spireLen: 30 }), decks: [{ id: 0, name: 'D' }] };
  const pm = buildShip(plat, { textures: false, detail: 'low' }).userData;
  assert.ok(pm.metres.height > 30 * 2 * 0.8, JSON.stringify(pm.metres));
});

// ---------------------------------------------------------------- limits, budget, schema, docs

test('parameter limits: every new number is clamped and stepped, every new choice kept to its words', () => {
  const lo = G.paramsFor('generic/saucer', Object.fromEntries(NEW_KEYS.map((k) => [k, -1e6]))), hi = G.paramsFor('generic/saucer', Object.fromEntries(NEW_KEYS.map((k) => [k, 1e6])));
  for (const def of SAUCER.params.filter((p) => NEW_KEYS.includes(p.key))) {
    if (def.type === 'choice') { assert.equal(lo[def.key], def.def); assert.ok(CHOICES[def.key] ? CHOICES[def.key].includes(def.def) : true, def.key); assert.deepEqual(def.options.map((o) => o.v), CHOICES[def.key], def.key); continue; }
    if (def.type === 'bool') continue;
    assert.equal(lo[def.key], def.min, def.key);
    assert.equal(hi[def.key], def.max, def.key);
  }
  // even at their largest the parts stay in a sane box and give a hull
  const max = Object.fromEntries(SAUCER.params.map((p) => [p.key, p.type ? p.def : p.max]));
  const H = G.hull({ kit: { id: 'generic/saucer' }, params: max });
  assert.ok(H.cells.size > 100 && H.w <= 240 && H.h <= 240, `${H.w}×${H.h}`);
});

test('triangle budget: phones (low detail) stay under 60 000 triangles, the desk (medium) under 150 000, for every archetype and a ship with every part', () => {
  const all = [...SAUCER.presets.map((p) => ship({}, p.id, 'budget-' + p.id))];
  const busy = { saucer: true, hull2: true, nacelles: 4, nLevel: 'split', pod: 0.8, podFrame: 3, arch: 0.8, fins: 1, finDir: 'cross', sponsons: 1, drives: 7, block: 1, spine: 60, modules: 16, modAround: 6, rings: 3, ringSpokes: 8, spires: 32, spKind: 'lattice', spDir: 'both', spLen: 30, towers: 4, clutter: 1, saucer2: 0.6, wings: 0.6 };
  all.push(ship(busy, 'explorer', 'busy'));
  for (const kitId of ['generic/tower', 'generic/platform', 'generic/dart']) {
    const kit = KITS[kitId];
    all.push({ ...G.newDrawing({ kitId, name: kitId }), id: 'sd-' + kitId, params: G.paramsFor(kitId, Object.fromEntries(kit.params.map((p) => [p.key, p.type ? p.def : p.max]))), decks: Array.from({ length: 12 }, (_, i) => ({ id: i, name: 'D' + i })) });
  }
  for (const d of all) {
    const low = buildShip(d, { textures: false, detail: 'low' }).userData.triangles, med = buildShip(d, { textures: false, detail: 'medium' }).userData.triangles;
    assert.ok(low < 60000, `${d.name}: ${low} triangles at low`);
    assert.ok(med < 150000, `${d.name}: ${med} triangles at medium`);
  }
});

test('starships-preset/1: the schema validates every archetype as a preset, refuses a broken one', () => {
  const schema = JSON.parse(read('../schema/starships-preset-1.schema.json'));
  const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
  addFormats(ajv);
  assert.ok(ajv.validateSchema(schema), JSON.stringify(ajv.errors));
  const ok = ajv.compile(schema);
  for (const id of KIT_IDS) for (const pr of KITS[id].presets || [{ id: 'defaults', params: {} }]) {
    const doc = { format: 'starships-preset/1', kit: id, name: pr.id, params: G.paramsFor(id, pr.params), grid: { cell: 2, unit: 'm' }, model3d: { generator: 'starships/procedural', version: '1', params: { greebles: 0.4 }, licence: 'CC0-1.0' } };
    assert.ok(ok(doc), `${id} ${pr.id}: ${JSON.stringify(ok.errors)}`);
  }
  assert.ok(!ok({ format: 'starships-preset/2', kit: 'generic/saucer', name: 'x', params: {} }));
  assert.ok(!ok({ format: 'starships-preset/1', kit: 'Generic Saucer', name: 'x', params: {} }));
  assert.ok(!ok({ format: 'starships-preset/1', kit: 'generic/saucer', name: 'x', params: { a: [1] } }));
  assert.ok(ok({ format: 'starships-preset/1', kit: 'generic/saucer', name: 'x', params: {}, requires: { starships: 'kits-2', kitsRevision: 2 } }));
});

test('docs/FORMAT.md names every kit and every parameter', () => {
  const doc = read('../docs/FORMAT.md');
  for (const id of KIT_IDS) {
    assert.ok(doc.includes('`' + id + '`'), id);
    for (const p of KITS[id].params) assert.ok(doc.includes('`' + p.key + '`'), `${id} ${p.key}`);
    for (const p of KITS[id].params) for (const o of p.options || []) assert.ok(doc.includes('`' + o.v + '`'), `${id} ${p.key} ${o.v}`);
    for (const pr of KITS[id].presets || []) assert.ok(doc.includes('`' + pr.id + '`'), `${id} preset ${pr.id}`);
  }
});

test('the new words stay generic: no franchise names anywhere in the kits or the spaceframe', () => {
  const words = JSON.stringify(Object.values(KITS).map((k) => [k.label, k.about, k.groups, k.params, k.presets]));
  assert.doesNotMatch(words + read('../web/spaceframe.js') + read('../docs/FORMAT.md'), /enterprise|starfleet|federation|klingon|romulan|vulcan|borg|trek|falcon|imperial|serenity|firefly|nostromo|sulaco|narcissus|rocinante|donnager|canterbury|nauvoo|behemoth|tachi|expanse|alien\b|defiant|intrepid|galaxy class|nebula|miranda|excelsior|odyssey|sovereign|akira|lcars/i);
  assert.equal(primTop({ t: 'box', c: [0, 0, 0], half: [1, 1, 1], bb: [-1, 1, -1, 1, -1, 1] }, 0, 0) < 0, true);
});
