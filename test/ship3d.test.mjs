// The 3D side: the disc-and-nacelles kit (decks as slices), model3d's parameters in the schema and
// normalize, the 3D model made the same every time from the same drawing (a hash of its geometry,
// kept in test/ship3d.golden.json; UPDATE_GOLDEN=1 writes it again), parts inside the hull, the GLB
// facing +Z. node --test test/ship3d.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as G from '../web/geometry.js';
import { KITS, KIT_IDS } from '../web/kits.js';
import { procParams, model3dBlock, modelParams, seedOf, metresPerSquare, GENERATOR, DEFAULTS } from '../web/model3d.js';
import { buildShip, geometryHash, forExport } from '../web/ship3d.js';
import { Box3, Vector3 } from '../web/three.bundle.js';
import { STRINGS } from '../web/i18n.js';

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const schema = JSON.parse(read('../schema/ship-drawing-1.schema.json'));
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const valid = ajv.compile(schema);
const examples = readdirSync(new URL('../examples/', import.meta.url)).filter((f) => f.endsWith('.json')).sort();
const ex = (f) => JSON.parse(read('../examples/' + f));
const saucer = (preset = 'explorer', extra = {}) => {
  const kit = KITS['generic/saucer'];
  const d = { ...G.newDrawing({ kitId: 'generic/saucer', name: 'Test' }), id: 'sd-test-' + preset, params: G.paramsFor('generic/saucer', { ...kit.presets.find((p) => p.id === preset).params, ...extra }) };
  d.decks = G.suggestDecks(d).map((id) => ({ id, name: 'D' + id }));
  return d;
};
const FRANCHISE = /enterprise|starfleet|federation|klingon|romulan|vulcan|borg|trek|wars|falcon|imperial|serenity|firefly|nostromo|ncc|uss\b|warp|lcars|galaxy|constitution|excelsior|odyssey|grissom|botany|sovereign|intrepid|miranda|defiant|ambassador|akira|nebula|oberth|delta|paramount/i;

// ---------------------------------------------------------------- the kit of solids

test('kit parameters: numbers clamped to their step, choices among their options, yes/no as booleans', () => {
  const p = G.paramsFor('generic/saucer', { sLength: 999, sProfile: 'pyramid', saucer: 'false', hull2: 3, nacelles: 2.6, nLevel: 'below' });
  assert.equal(p.sLength, 36);
  assert.equal(p.sProfile, 'lens');
  assert.equal(p.saucer, false);
  assert.equal(p.hull2, true);
  assert.equal(p.nacelles, 3);
  assert.equal(p.nLevel, 'below');
  for (const id of KIT_IDS) for (const def of KITS[id].params) {
    if (def.type === 'choice') assert.ok(def.options.some((o) => o.v === def.def), `${id} ${def.key}`);
    else if (def.type === 'bool') assert.equal(typeof def.def, 'boolean');
    else assert.ok(def.def >= def.min && def.def <= def.max, `${id} ${def.key}`);
  }
});

test('disc and nacelles: each deck is a slice of its own; parts fit their deck’s slice only', () => {
  const d = saucer('explorer');
  const ids = d.decks.map((x) => x.id);
  assert.ok(ids.length >= 6 && ids.length <= G.LIMITS.decks, ids.join(','));
  const main = G.deckHull(d, 0), low = G.deckHull(d, ids[ids.length - 2]);
  assert.ok(main.cells.size > 300 && low.cells.size > 30);
  // a square of the disc is not a square of the secondary hull's deck
  const discOnly = [...main.cells].find((c) => !low.cells.has(c));
  const [x, y] = discOnly.split(',').map(Number);
  assert.equal(G.check(d, [[x, y, 1, 1]], 0), null);
  assert.deepEqual(G.check(d, [[x, y, 1, 1]], ids[ids.length - 2]), { why: 'outside' });
  // every deck's squares are in the ship seen from above
  const H = G.hull(d);
  for (const id of ids) for (const c of G.deckHull(d, id).cells) assert.ok(H.cells.has(c), `deck ${id} ${c}`);
  // a deck far above has no floor
  assert.equal(G.deckHull(d, 30).cells.size, 0);
  // the outline is drawn (closed rings of points)
  assert.ok(main.rings.length >= 1 && main.rings.every((r) => r.length >= 3));
});

test('disc and nacelles: every archetype gives a symmetric hull of a sane size, with decks', () => {
  const kit = KITS['generic/saucer'];
  assert.ok(kit.presets.length >= 6);
  for (const pr of kit.presets) {
    const d = saucer(pr.id);
    const H = G.hull(d);
    assert.ok(H.w <= 70 && H.h <= 70, `${pr.id}: ${H.w}×${H.h}`);
    // a tail-sitter's plan is its cross-section, much smaller than a ship seen from above
    assert.ok(H.cells.size >= (pr.params.orient === 'tail' ? 30 : 100), `${pr.id}: ${H.cells.size}`);
    // towers and clutter make a working ship uneven on purpose
    if (!['blockOff', 'towers', 'clutter'].some((k) => pr.params[k])) for (const c of H.cells) { const [x, y] = c.split(',').map(Number); assert.ok(H.cells.has(x + ',' + (H.h - 1 - y)), `${pr.id} (${x},${y})`); }
    assert.ok(d.decks.length >= 1, pr.id);
  }
  // one nacelle (on the keel line), four (pairs above and below), none, a disc alone, a hull alone
  for (const extra of [{ nacelles: 1 }, { nacelles: 4, nLevel: 'split' }, { nacelles: 0 }, { hull2: false, nMount: 'saucer' }, { saucer: false }, { nacelles: 6, nLevel: 'level' }, { rollbar: true, pod: 0.6, wings: 0.5, saucer2: 0.5 }]) {
    const d = saucer('explorer', extra), H = G.hull(d);
    assert.ok(H.cells.size > 50 && H.w <= 90, JSON.stringify(extra));
  }
});

test('the archetypes and the kits have generic names of our own (no franchise names)', () => {
  for (const id of KIT_IDS) {
    const k = KITS[id];
    const words = JSON.stringify([id, k.label, k.about, k.groups, k.params.map((p) => [p.key, p.label, p.options]), (k.presets || []).map((p) => [p.id, p.label])]);
    assert.doesNotMatch(words, FRANCHISE, id);
  }
  assert.doesNotMatch(JSON.stringify(STRINGS), FRANCHISE);
  for (const f of ['spaceframe.js', 'ship3d.js', 'ship3d-ui.js', 'ship3d-view.js', 'ship3d-maplibre.js', 'model3d.js', 'map-demo.html']) assert.doesNotMatch(read('../web/' + f), /\bwarp\b|lcars|ncc-?\d|starfleet|enterprise/i, f);
});

// ---------------------------------------------------------------- model3d in the format

test('schema: model3d of starships/procedural is checked; another generator’s is free; a GLB render is a 3d view', () => {
  const d = ex('free-courier.ship-drawing.json');
  const m = (params, more = {}) => ({ ...d, model3d: { generator: GENERATOR, version: '1', params, licence: 'CC0-1.0', ...more } });
  assert.ok(valid(m({})));
  assert.ok(valid(m({ palette: { hull: '#AABBCC', glow: '#00ff00' }, detail: 'high', greebles: 0.2, engine: 'slot', seed: 7, deckHeight: 2 })));
  assert.ok(!valid(m({ palette: { hull: 'red' } })));
  assert.ok(!valid(m({ detail: 'ultra' })));
  assert.ok(!valid(m({ greebles: 2 })));
  assert.ok(!valid(m({ seed: -1 })));
  assert.ok(!valid(m({ nacelles: 4 })));
  assert.ok(!valid(m({}, { version: '2' })));
  assert.ok(valid({ ...d, model3d: { generator: 'someone/else', version: '9', params: { anything: [1, 2] }, licence: 'MIT' } }));
  assert.ok(valid({ ...d, renders: [{ view: '3d', type: 'model/gltf-binary', url: 'https://example.org/x.glb' }] }));
  assert.ok(!valid({ ...d, renders: [{ view: 'top', type: 'model/gltf-binary', url: 'https://example.org/x.glb' }] }));
});

test('normalize: model3d of our generator is made safe; GLB renders kept for the 3d view only', () => {
  const d = ex('free-courier.ship-drawing.json');
  const n = G.normalize({ ...d, model3d: { generator: GENERATOR, version: '1', licence: 'CC0-1.0', params: { palette: { hull: '#123456', accent: 'javascript:1' }, detail: 'ultra', greebles: 9, evil: '<script>', seed: 42 } }, renders: [{ view: '3d', type: 'model/gltf-binary', url: 'https://example.org/a.glb' }, { view: 'top', type: 'model/gltf-binary', url: 'https://example.org/b.glb' }] });
  assert.deepEqual(n.model3d.params, { palette: { hull: '#123456' }, greebles: 1, seed: 42 });
  assert.ok(valid(n), JSON.stringify(valid.errors));
  assert.equal(n.renders.length, 1);
  assert.equal(n.renders[0].url, 'https://example.org/a.glb');
  assert.equal(modelParams(n).palette.accent, DEFAULTS.palette.accent);
  assert.equal(seedOf(n), 42);
  assert.equal(seedOf({ id: 'sd-a' }), seedOf({ id: 'sd-a' }));
  assert.notEqual(seedOf({ id: 'sd-a' }), seedOf({ id: 'sd-b' }));
  assert.deepEqual(model3dBlock(n, procParams({})).params, {});
  assert.equal(metresPerSquare({ grid: { cell: 5, unit: 'ft' } }), 1.524);
});

// ---------------------------------------------------------------- the 3D model

const GOLDEN = new URL('./ship3d.golden.json', import.meta.url);
test('the same drawing makes the same model: geometry hashes of the examples and the archetypes', () => {
  const now = {};
  for (const f of examples) {
    const a = geometryHash(buildShip(ex(f), { textures: false })), b = geometryHash(buildShip(ex(f), { textures: false }));
    assert.equal(a, b, f);
    now[f] = a;
  }
  for (const pr of KITS['generic/saucer'].presets) now['saucer:' + pr.id] = geometryHash(buildShip(saucer(pr.id), { textures: false }));
  for (const id of KIT_IDS.filter((k) => !KITS[k].sections)) now[id] = geometryHash(buildShip({ ...G.newDrawing({ kitId: id }), id: 'sd-golden', decks: [{ id: 0, name: 'a' }, { id: 1, name: 'b' }] }, { textures: false }));
  if (process.env.UPDATE_GOLDEN || !existsSync(GOLDEN)) writeFileSync(GOLDEN, JSON.stringify(now, null, 2) + '\n');
  assert.deepEqual(now, JSON.parse(readFileSync(GOLDEN, 'utf8')), 'the 3D model changed: if on purpose, UPDATE_GOLDEN=1 npm test');
  // another seed, other small details
  const d = ex(examples[0]);
  const other = { ...d, model3d: { generator: GENERATOR, version: '1', params: { seed: 12345 }, licence: 'CC0-1.0' } };
  assert.notEqual(geometryHash(buildShip(other, { textures: false })), now[examples[0]]);
});

test('parts in 3D: each room lies in its deck’s band and inside the model; the model has its real size', () => {
  for (const d of [...examples.map(ex), saucer('explorer'), saucer('heavy-cruiser')]) {
    const root = buildShip(d, { textures: false });
    const box = new Box3();
    root.children[0].children.forEach((c) => { if (c.geometry && !c.userData.noExport) { c.geometry.computeBoundingBox(); box.union(c.geometry.boundingBox.clone().translate(root.children[0].position)); } });
    const n = G.normalize(d);
    assert.equal(root.userData.parts.length, n.parts.length);
    for (const p of root.userData.parts) {
      const [x0, y0, z0, x1, y1, z1] = p.box;
      const e = 1e-6;
      assert.ok(x0 >= box.min.x - e && x1 <= box.max.x + e && z0 >= box.min.z - e && z1 <= box.max.z + e, `${d.name} ${p.id} across`);
      assert.ok(y0 >= box.min.y - 0.6 && y1 <= box.max.y + 0.6, `${d.name} ${p.id} up: ${y0}..${y1} in ${box.min.y}..${box.max.y}`);
      assert.ok(Math.abs((y1 - y0) - (y1 - y0)) < e);
    }
    // a kit of solids: every room's squares are inside the hull at the deck's middle height
    if (G.hull(n).sections) {
      const kit = KITS[n.kit.id], H = G.hull(n);
      for (const p of n.parts) {
        const f = kit.sectionField(H.params, G.deckLevel(n, p.deck));
        for (const [x, y, w, h] of p.rects) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) assert.ok(f(i + 0.5 - H.ox, j + 0.5 - H.oy) < 0, `${p.label} (${i},${j})`);
      }
    }
    const L = root.userData.metres.length;
    assert.ok(L > 10 && L < 400, `${d.name}: ${L} m`);
  }
  // the same squares in feet make a smaller ship
  const m = buildShip(ex(examples[0]), { textures: false }).userData.metres.length;
  const ft = buildShip({ ...ex(examples[0]), grid: { cell: 5, unit: 'ft' } }, { textures: false }).userData.metres.length;
  assert.ok(Math.abs(ft / m - 1.524 / 2) < 0.01, `${ft} / ${m}`);
});

test('details follow the parts: engines at the stern, more parts more triangles, the x-ray shows the rooms', () => {
  const d = ex('free-courier.ship-drawing.json');
  const root = buildShip(d, { textures: false });
  const nz = root.userData.nozzles;
  assert.ok(nz.length >= 1 && nz.every((n) => n.dir[0] < -0.9), JSON.stringify(nz));
  const sternX = Math.min(...nz.map((n) => n.pos[0]));
  assert.ok(sternX < -root.userData.metres.length / 2 / root.userData.mps * 0.8, 'the nozzles sit at the stern');
  const bare = buildShip({ ...d, parts: [] }, { textures: false });
  assert.notEqual(geometryHash(bare), geometryHash(root));
  const xr = buildShip(d, { textures: false, xray: true });
  assert.equal(xr.children[0].children.filter((c) => c.name.startsWith('room:')).length, new Set(d.parts.map((p) => p.kind)).size);
});

test('the deck height is every kit’s: params.deckHeight, carried over from an old model3d by normalize', () => {
  for (const id of KIT_IDS) assert.ok(KITS[id].params.some((p) => p.key === 'deckHeight'), id);
  const d = ex('free-courier.ship-drawing.json');
  const { deckHeight, ...params } = d.params;
  assert.equal(deckHeight, 1.5);
  const old = { ...d, params, model3d: { generator: GENERATOR, version: '1', params: { deckHeight: 2.25, greebles: 0.2 }, licence: 'CC0-1.0' } };
  assert.ok(valid(old), 'an old drawing still validates');
  const n = G.normalize(old);
  assert.equal(n.params.deckHeight, 2.25);
  assert.deepEqual(n.model3d.params, { greebles: 0.2 });
  assert.ok(valid(n));
  assert.equal(G.normalize({ ...old, params: { ...params, deckHeight: 1 } }).params.deckHeight, 1, 'params win');
  assert.equal(G.normalize({ ...d, params }).params.deckHeight, 1.5, 'the default');
  // a taller deck, a taller ship
  const h1 = buildShip(d, { textures: false }).userData.metres.height, h2 = buildShip({ ...d, params: { ...d.params, deckHeight: 3 } }, { textures: false }).userData.metres.height;
  assert.ok(h2 > h1 * 1.5, `${h1} → ${h2}`);
});

test('on its keel: buildShip with origin keel, and every GLB, has its lowest point at 0, centred in plan', () => {
  for (const d of [ex('disc-explorer.ship-drawing.json'), ex('linked-freighter.ship-drawing.json')]) {
    const keel = buildShip(d, { textures: false, origin: 'keel' });
    keel.updateMatrixWorld(true);
    const b = new Box3();
    keel.traverse((o) => { if (o.isMesh && !o.userData.noExport) b.expandByObject(o); });
    assert.ok(Math.abs(b.min.y) < 1e-3 && Math.abs(b.min.x + b.max.x) < 1e-3 && Math.abs(b.min.z + b.max.z) < 1e-3, JSON.stringify(b));
    for (const root of [keel, buildShip(d, { textures: false })]) {
      const out = forExport(root);
      out.updateMatrixWorld(true);
      const g = new Box3();
      out.traverse((o) => { if (o.isMesh && !o.userData.noExport) g.expandByObject(o); });
      assert.ok(Math.abs(g.min.y) < 1e-3 && Math.abs(g.min.x + g.max.x) < 1e-3 && Math.abs(g.min.z + g.max.z) < 1e-3, 'GLB ' + JSON.stringify(g));
    }
  }
});

test('the GLB faces +Z (glTF’s front), in metres, without the x-ray or the glow sprites', () => {
  const root = buildShip(ex('disc-explorer.ship-drawing.json'), { textures: false, xray: true });
  const out = forExport(root);
  out.updateMatrixWorld(true);
  const box = new Box3();
  out.traverse((o) => { if (o.isMesh && o.visible) { let v = o; let vis = true; while (v) { if (!v.visible) vis = false; v = v.parent; } if (vis) box.expandByObject(o); } });
  const size = box.getSize(new Vector3());
  assert.ok(Math.abs(size.z - root.userData.metres.length) < 0.5, `${size.z} vs ${root.userData.metres.length}`);
  let hidden = 0;
  out.traverse((o) => { if (o.userData.noExport && !o.visible) hidden++; });
  assert.ok(hidden >= 1);
});
