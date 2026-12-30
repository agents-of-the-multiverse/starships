# ship-drawing/1

A **ship-drawing/1** document is a deck plan of a ship (or of any vehicle, station or one-building
holding) as JSON: a hull made from a kit and its parameters, decks, parts placed on the decks in
grid squares, openings on the squares' edges, and the licences of everything it is made of. Parts
may stand for something on a character or ship sheet (a module, a weapon, a crew post) or for a
place of a holding; the linked record stays the truth.

- Schema (JSON Schema 2020-12): [`schema/ship-drawing-1.schema.json`](../schema/ship-drawing-1.schema.json),
  served at `https://starships.ofthemultiverse.org/schema/ship-drawing-1.schema.json` (its `$id`).
- Examples: [`examples/`](../examples/): a free plan of one's own and a plan linked to a sheet.
- The reference code: `web/geometry.js` (`hull`, `check`, `openingFits`, `normalize`, `relabel`),
  `web/kits.js` (the kits), `web/render.js` (the pictures).
- The format, the schema and the examples are CC0 1.0: anyone may read and write it.

A file of this format is usually named `<name>.ship-drawing.json` and served as `application/json`.

## The whole document

```json
{
  "format": "ship-drawing/1",
  "id": "sd-3k9x0a1b2c3d",
  "name": "Kite",
  "kit": { "id": "generic/wedge", "version": 1, "licence": "CC0-1.0" },
  "params": { "length": 24, "beam": 12, "nose": 0.5, "stern": 0.75 },
  "grid": { "cell": 2, "unit": "m" },
  "decks": [{ "id": 0, "name": "Main deck" }, { "id": 1, "name": "Upper deck" }],
  "parts": [
    { "id": "p1", "kind": "module", "deck": 0, "rects": [[9, 5, 4, 3]], "label": "Cargo hold",
      "link": { "sheet": "coriolis2e/ship", "field": "system.modules.m1" }, "meta": { "energy": "0" } },
    { "id": "p2", "kind": "other", "deck": 1, "rects": [[8, 5, 3, 2], [11, 5, 1, 4]], "label": "Crew quarters", "meta": {} }
  ],
  "openings": [{ "s": 0, "x": 0, "y": 6, "d": "e", "t": "airlock" }],
  "renders": [{ "view": "top", "deck": 0, "type": "image/png", "url": "https://example.org/renders/kite.png", "made": "2026-12-30T12:00:00Z" }],
  "sheet": { "kind": "coriolis2e/ship" },
  "licence": { "drawing": "CC-BY-4.0", "kit": "CC0-1.0" },
  "provenance": { "app": "starships", "version": "1", "updated": "2026-12-30T12:00:00Z" }
}
```

Required: `format`, `id`, `name`, `kit`, `params`, `grid`, `decks`, `parts`, `licence`. No other
top-level field is allowed (`additionalProperties: false`), here or in the objects below unless
said otherwise.

## Fields

### `format`
Always the string `"ship-drawing/1"`. A reader refuses anything else. A later, incompatible
version will be `ship-drawing/2`; additions that old readers can ignore stay in `/1` only if the
schema allows them (it does not today, so they would be a new version).

### `id`
The drawing's own id, a string up to 64 characters (the editor makes `sd-` and 12 random
letters and digits). It does not change when the drawing is edited; a copy may keep it or take a
new one.

### `name`
The ship's name, up to 120 characters. Inside a host with a sheet the name comes from the sheet
(`sheet.name` in the open message) and the editor shows it read-only.

### `kit`
The hull's kit: `{id, version, licence, source?}`.

- `id`: `namespace/name`, lower case letters, digits and hyphens (`generic/wedge`). The editor
  has six original kits, all CC0: `generic/wedge`, `generic/needle`, `generic/cruiser`,
  `generic/hauler`, `generic/lifting-body`, `generic/ring`. A reader that does not know a kit
  falls back to `generic/wedge` (the editor's `normalize` does).
- `version`: an integer from 1. A kit whose outline changes for the same parameters takes a new
  version.
- `licence`: the SPDX id of the kit's outline (`CC0-1.0` for the six).
- `source`: optional, an `http(s)` URL where the kit is published.

### `params`
The kit's parameters, an object of numbers, booleans or short strings (the sliders). Each kit says
which keys it reads, their range, step and default (`web/kits.js`):

| kit | parameters (min–max, default) |
| --- | --- |
| `generic/wedge` | `length` 16–48 (24), `beam` 8–24 (12), `nose` 0–1 (0.5), `stern` 0.4–1 (0.75) |
| `generic/needle` | `length` 20–60 (30), `beam` 4–12 (6), `fins` 0–1 (0.5), `nose` 0–1 (0.5) |
| `generic/cruiser` | `length` 24–60 (34), `beam` 10–28 (14), `prow` 0.3–1 (0.75), `waist` 0.3–0.85 (0.5) |
| `generic/hauler` | `length` 18–56 (28), `beam` 8–24 (12), `pods` 1–4 (2), `cab` 0.1–0.3 (0.18) |
| `generic/lifting-body` | `length` 16–44 (24), `beam` 8–24 (14), `blunt` 0–1 (0.5) |
| `generic/ring` | `diameter` 20–60 (30), `ring` 3–10 (5), `hub` 3–12 (6), `spokes` 2–6 (4) |

Lengths are in grid squares. A reader clamps each value into its range, rounds it to its step and
takes the default for a missing or broken one.

### `grid`
What a square is: `{cell, unit}`. `cell` is a number above 0 (at most 1000 in the editor), `unit`
one of `"m"`, `"ft"` or `"square"` (no real size: a square is a square). The editor starts at
`{cell: 2, unit: "m"}`. It changes only the words (areas, the scale bar), never the plan.

### `decks`
At least one deck, at most 12 in the editor: `[{id, name}]`.

- `id`: an integer, unique in the drawing, like OpenBastion's storeys: `0` the main deck, `1` and
  up above it, `-1` and down below it. The plan shows the main deck first (`0`, else the one
  nearest it); a cross-section reads from the highest id down.
- `name`: up to 60 characters ("Main deck", "Hangar deck").

### `parts`
What is on the decks, at most 400: `[{id, kind, deck, rects, label, link?, meta?}]`.

- `id`: up to 32 characters, unique in the drawing (the editor uses `p1`, `p2`…).
- `kind`: one of `module`, `weapon`, `station` (a crew post), `system`, `engine`, `cargo` (cargo,
  hangars, small craft), `other` (any other room). It picks the colour and the legend.
- `deck`: the `id` of one of the `decks`.
- `rects`: the part's floor, 1 to 16 rectangles `[x, y, w, h]` in squares (integers, `w` and `h`
  at least 1); an L-shaped room is two. See **The grid and the hull** below.
- `label`: the words on the plan, up to 80 characters. For a linked part it is a snapshot of the
  sheet's words (see **Links**).
- `link`: optional, what the part stands for. One of:
  - `{sheet, field}`: a field of a sheet. `sheet` is the sheet kind, `<game>/<type>`
    (`coriolis2e/ship`); `field` a Foundry-style dotted path on the sheet, letters, digits,
    `_` and `.` only (`system.modules.m3`).
  - `{holding, place}`: a place of a holding (OpenBastion): `holding` its id, `place` the
    GlassBox place (`r:3`).
- `meta`: optional, a flat object of numbers, booleans or short strings: a snapshot of the linked
  record (`energy`, `damage`, `rating`, `value`) and the editor's own marks: `missing: true` (the
  sheet no longer has the field), `craft: <n>` (the n-th name in a field that lists several, such
  as small craft), `imported: true` (a weapon from an imported item).

Parts on one deck never cover each other, and every square of a part is inside the hull. The
editor refuses such a move; a reader that finds one may still draw it.

### `openings`
Doors and other openings on the edges between squares, at most 600:
`[{s, x, y, d, t}]` (OpenBastion's `plan.open` shape).

- `s`: the deck's `id`.
- `x`, `y`: a square (integers).
- `d`: which edge of that square: `"e"` its east edge (between `(x, y)` and `(x+1, y)`) or `"s"`
  its south edge (between `(x, y)` and `(x, y+1)`).
- `t`: `door` and `hatch` go between two squares of the hull; `airlock` and `window` on the
  hull's skin (one square in, one out); `gate` (a cargo gate) on any edge that touches the hull.

One opening per edge. A change of hull takes away the openings that no longer fit.

### `model3d`
Optional: the parameters of a 3D generator that makes the same ship,
`{generator, version, params, licence, glb?}`:

- `generator`: the generator's name; `version`: its version (a string);
- `params`: its own parameters object (any JSON);
- `licence`: the SPDX id of what it makes;
- `glb`: optional, an `http(s)` URL of a model it made.

The editor keeps it as it is and does not use it.

### `renders`
Optional: pictures made from the drawing, **by URL only, never inline**:
`[{view, type, url, deck?, made?}]`, at most 8 in the editor.

- `view`: `top` (a deck plan), `side` or `3d`.
- `type`: `image/svg+xml`, `image/png` or `image/webp`.
- `url`: an `http(s)` URL, or a path from the host's root (`/api/renders/…`). `data:` and
  `javascript:` addresses are dropped by `normalize`.
- `deck`: for a top view of one deck, its `id`.
- `made`: when it was made (date-time).

The newest `top` render is the picture a host shows for the ship (AOTM makes it the sheet's
portrait). The pictures are made by the host from what the editor sends on save (the SVG of the
whole plan and a 4:3 PNG); a document carries only their addresses, so it stays small.

### `sheet`
Optional, a small object about the sheet the drawing belongs to: `kind`, the sheet kind
(`coriolis2e/ship`), and other short keys a host may add (strings, numbers, booleans; AOTM keeps
`portrait` there). A free plan has none.

### `licence`
The licences of what the drawing is made of: `{drawing, kit, model3d?, attribution?}`.

- `drawing`: the SPDX id the author gives the drawing; the editor stamps `CC-BY-4.0`.
- `kit`: the kit's licence, copied from `kit.licence`.
- `model3d`: the licence of the 3D model, when there is one.
- `attribution`: up to 400 characters of credit to show with the drawing.

### `provenance`
Optional, who made it and when: `{app, version, updated, by?}`: `app` the editor (`starships`;
drawings made inside AOTM before the split say `aotm-shipyard`), `version` its contract version
(`"1"`), `updated` the date-time of the last save, `by` a free name.

## The grid and the hull

The plan is a grid of squares seen from above, the **bow to the right**: `x` grows towards the
bow, `y` across the beam (towards starboard). `(0, 0)` is the top-left square of the hull's box.

The hull is not stored: a reader draws it from `kit.id` and `params`, as `web/geometry.js`
`hull(d)` does:

1. the kit's `shape(params)` gives closed rings of points, in squares;
2. the box: `w = ceil(maxX - minX) + 2`, `h = ceil(maxY - minY) + 2` (a margin of one square);
3. the rings move by `x + 1 - minX`, `y + (h - (maxY - minY)) / 2 - minY` (centred across the beam);
4. a square `(x, y)` is hull when its centre is inside the rings by the even-odd rule (a ring
   inside another is a hole: the station ring's courtyards). A centre right on the keel line
   counts as inside on both sides, so a symmetric hull stays symmetric.

So the same `kit` and `params` always give the same squares, and a part's `rects` mean the same
thing everywhere. A reader without the kit can still draw the parts on a plain grid of `w × h`.

## Links: the sheet is the truth

A linked part (`link`) stands for a field of a sheet or a place of a holding. Its `label` and
`meta` are a **snapshot** for showing the plan without the sheet; they are not the data.

- Each time a host opens the plan (and each time it draws the plan inline) it sends the sheet's
  fields as they are now, and the editor relabels the linked parts from them (`relabel`): a
  module renamed on the sheet is renamed on the plan, its `meta` refreshed.
- A field the sheet no longer has (an emptied module slot) leaves its part on the plan with
  `meta.missing: true`, for the player to take off or to keep as a room of its own (which drops
  the link).
- Small craft are one field listing several names; the n-th name is `meta.craft: n`, and the key
  of the link is `field#n`.
- A free part (no `link`) is the drawing's own: its `label` and `kind` are what the user typed.
- One sheet field is placed once: the editor picks the part already on the plan instead of
  placing a second one.

## Reading a document safely

A drawing may come from someone else's sheet. `normalize` in `web/geometry.js` is the reference:
it keeps the right types, clamps numbers, drops parts on unknown decks or outside the hull's box,
drops links whose `field` has other characters, drops renders that are not `http(s)` or a root
path, drops unknown keys, cuts every string to its length, and refuses only a document whose
`format` is not `ship-drawing/1`. Every word is escaped when it is drawn (`web/render.js`).

## Licences

- The format, the schema and the examples: CC0 1.0.
- The six hull kits and their outlines: CC0 1.0 (KITS-LICENSE).
- The editor's code: MIT (LICENSE).
- A drawing: its author's, under `licence.drawing` (CC BY 4.0 unless they say otherwise).
