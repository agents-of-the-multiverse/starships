// Writes test/regression.fixture.json: drawings with random parameters for every kit of a Starships
// checkout, and what that checkout makes of them (the hull's squares, each deck's squares, a hash of
// the 3D model). Made once with the code before a change (here: main before kits-2), it lets
// test/kits2.test.mjs check that the old parameters still make the same ships, square for square.
//   node scripts/regression-fixture.mjs <web dir of the old checkout> > test/regression.fixture.json
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';

const WEB = resolve(process.argv[2] || 'web');
const G = await import(pathToFileURL(join(WEB, 'geometry.js')).href);
const { KITS, KIT_IDS } = await import(pathToFileURL(join(WEB, 'kits.js')).href);
const { buildShip, geometryHash } = await import(pathToFileURL(join(WEB, 'ship3d.js')).href);

let s = 20261231;
const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const hash = (str) => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); };
const cellsHash = (cells) => hash([...cells].sort().join(';'));

const out = { $comment: 'Made by scripts/regression-fixture.mjs from the code before kits-2 (main df8be1b). Do not edit by hand.', drawings: [] };
for (const id of KIT_IDS) {
  const kit = KITS[id];
  const sets = [{ from: 'defaults', params: {} }, ...(kit.presets || []).map((p) => ({ from: 'preset ' + p.id, params: p.params }))];
  for (let k = 0; k < 10; k++) {
    const params = {};
    for (const p of kit.params) {
      if (p.type === 'choice') params[p.key] = p.options[Math.floor(rand() * p.options.length)].v;
      else if (p.type === 'bool') params[p.key] = rand() < 0.5;
      else params[p.key] = Number((p.min + rand() * (p.max - p.min)).toFixed(3));
    }
    sets.push({ from: 'random', params });
  }
  for (const [i, set] of sets.entries()) {
    const params = G.paramsFor(id, set.params);
    const d = { ...G.newDrawing({ kitId: id, name: 'r' }), id: `sd-reg-${id.split('/')[1]}-${i}`, params };
    d.decks = kit.sections ? (G.suggestDecks(d) || [0]).map((x) => ({ id: x, name: 'D' + x })) : [{ id: -1, name: 'a' }, { id: 0, name: 'b' }, { id: 1, name: 'c' }];
    const H = G.hull(d);
    out.drawings.push({
      kit: id, from: set.from, params, decks: d.decks.map((x) => x.id), id: d.id,
      hull: { w: H.w, h: H.h, cells: cellsHash(H.cells) },
      deckCells: Object.fromEntries(d.decks.map((x) => [x.id, cellsHash(G.deckHull(d, x.id).cells)])),
      model: geometryHash(buildShip(d, { textures: false, detail: 'low' })),
    });
  }
}
process.stdout.write(JSON.stringify(out, null, 1) + '\n');
