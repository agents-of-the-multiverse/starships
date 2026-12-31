// Writes test/regression.fixture.json: drawings with random parameters for every kit of a Starships
// checkout, and what that checkout makes of them (the hull's squares, each deck's squares, a hash of
// the 3D model). Made with the code before a change, it lets the tests check that the old parameters
// still make the same ships, square for square. Two rounds so far: the code before kits-2 (main
// df8be1b: its parameters only), then the code before kits-3 (main eff9f0e: every kits-2 parameter
// random too), appended with --append.
//   node scripts/regression-fixture.mjs <web dir of the old checkout> > test/regression.fixture.json
//   node scripts/regression-fixture.mjs <web dir> --append test/regression.fixture.json --since kits-2 --seed 20270101 --commit eff9f0e --solids 24 > out.json
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; };
const WEB = resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) || 'web');
const G = await import(pathToFileURL(join(WEB, 'geometry.js')).href);
const { KITS, KIT_IDS } = await import(pathToFileURL(join(WEB, 'kits.js')).href);
const { buildShip, geometryHash } = await import(pathToFileURL(join(WEB, 'ship3d.js')).href);

const since = opt('since', null), append = opt('append', null);
let s = Number(opt('seed', 20261231));
const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
const hash = (str) => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0; return h.toString(16).padStart(8, '0'); };
const cellsHash = (cells) => hash([...cells].sort().join(';'));

const out = append ? JSON.parse(readFileSync(append, 'utf8')) : { $comment: 'Made by scripts/regression-fixture.mjs from the code before kits-2 (main df8be1b). Do not edit by hand.', drawings: [] };
if (append) out.$comment = `${out.$comment.replace(/ Do not edit by hand\.$/, '')} Then the drawings marked "since": "${since}", from the code before the next round (main ${opt('commit', '?')}), every parameter of that code random. Do not edit by hand.`;
const tag = since ? since.replace(/[^a-z0-9]/g, '') : '';
for (const id of KIT_IDS) {
  const kit = KITS[id];
  const sets = [{ from: 'defaults', params: {} }, ...(kit.presets || []).map((p) => ({ from: 'preset ' + p.id, params: p.params }))];
  for (let k = 0; k < (kit.sections ? Number(opt('solids', 10)) : 10); k++) {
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
    const d = { ...G.newDrawing({ kitId: id, name: 'r' }), id: `sd-reg${tag}-${id.split('/')[1]}-${i}`, params };
    d.decks = kit.sections ? (G.suggestDecks(d) || [0]).map((x) => ({ id: x, name: 'D' + x })) : [{ id: -1, name: 'a' }, { id: 0, name: 'b' }, { id: 1, name: 'c' }];
    const H = G.hull(d);
    out.drawings.push({
      kit: id, from: set.from, ...(since ? { since } : {}), params, decks: d.decks.map((x) => x.id), id: d.id,
      hull: { w: H.w, h: H.h, cells: cellsHash(H.cells) },
      deckCells: Object.fromEntries(d.decks.map((x) => [x.id, cellsHash(G.deckHull(d, x.id).cells)])),
      model: geometryHash(buildShip(d, { textures: false, detail: 'low' })),
    });
  }
}
process.stdout.write(JSON.stringify(out, null, 1) + '\n');
