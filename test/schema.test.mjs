// The format (schema/ship-drawing-1.schema.json, docs/FORMAT.md) and its examples: node --test test/schema.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as G from '../web/geometry.js';
import { KIT_IDS } from '../web/kits.js';

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const addFormats = require('ajv-formats');
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const schema = JSON.parse(read('../schema/ship-drawing-1.schema.json'));

test('the schema is a JSON Schema 2020-12 document with its address on the site', () => {
  assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
  assert.equal(schema.$id, 'https://starships.ofthemultiverse.org/schema/ship-drawing-1.schema.json');
  const ajv = new Ajv2020({ allErrors: true, strict: true, strictTuples: false, allowUnionTypes: true });
  addFormats(ajv);
  assert.ok(ajv.validateSchema(schema), JSON.stringify(ajv.errors));
  ajv.compile(schema);
});

const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const valid = ajv.compile(schema);
const ok = (d, name) => assert.ok(valid(d), `${name}: ${JSON.stringify(valid.errors, null, 1)}`);

test('every example validates, and comes out of normalize unchanged in substance', () => {
  const files = readdirSync(new URL('../examples/', import.meta.url)).filter((f) => f.endsWith('.json'));
  assert.ok(files.length >= 2);
  for (const f of files) {
    const d = JSON.parse(read('../examples/' + f));
    ok(d, f);
    const n = G.normalize(d);
    ok(n, f + ' normalized');
    assert.deepEqual(n.parts, d.parts, f);
    assert.deepEqual(n.openings, d.openings, f);
    assert.deepEqual(n.decks, d.decks, f);
    assert.ok(KIT_IDS.includes(d.kit.id), f);
  }
});

test('what the schema refuses: another format, a part without rects, a link to a field with odd characters, a render inline', () => {
  const d = JSON.parse(read('../examples/free-courier.ship-drawing.json'));
  assert.ok(!valid({ ...d, format: 'ship-drawing/2' }));
  assert.ok(!valid({ ...d, parts: [{ ...d.parts[0], rects: [] }] }));
  assert.ok(!valid({ ...d, parts: [{ ...d.parts[0], link: { sheet: 'x/y', field: 'system.a; drop' } }] }));
  assert.ok(!valid({ ...d, parts: [{ ...d.parts[0], kind: 'bomb' }] }));
  assert.ok(!valid({ ...d, openings: [{ s: 0, x: 1, y: 1, d: 'n', t: 'door' }] }));
  assert.ok(!valid({ ...d, extra: 1 }));
  assert.ok(!valid({ ...d, renders: [{ view: 'top', type: 'image/gif', url: 'x' }] }));
});

test('docs/FORMAT.md names every field of the schema', () => {
  const doc = read('../docs/FORMAT.md');
  const fields = new Set();
  const walk = (s, path) => {
    for (const [k, v] of Object.entries(s.properties || {})) { fields.add(path ? `${path}.${k}` : k); walk(v, path ? `${path}.${k}` : k); }
    if (s.items) walk(s.items, path + '[]');
    for (const alt of s.oneOf || []) walk(alt, path);
  };
  walk(schema, '');
  for (const f of fields) {
    const last = f.split(/[.[\]]+/).filter(Boolean).pop();
    assert.match(doc, new RegExp('`' + last.replace(/[$]/g, '\\$') + '`'), `FORMAT.md does not name ${f}`);
  }
});
