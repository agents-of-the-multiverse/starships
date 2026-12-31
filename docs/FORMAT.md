# ship-drawing/1

A **ship-drawing/1** document is a deck plan of a ship (or of any vehicle, station or one-building
holding) as JSON: a hull made from a kit and its parameters, decks, parts placed on the decks in
grid squares, openings on the squares' edges, and the licences of everything it is made of. Parts
may stand for something on a character or ship sheet (a module, a weapon, a crew post) or for a
place of a holding; the linked record stays the truth.

- Schema (JSON Schema 2020-12): [`schema/ship-drawing-1.schema.json`](../schema/ship-drawing-1.schema.json),
  served at `https://starships.ofthemultiverse.org/schema/ship-drawing-1.schema.json` (its `$id`).
- Examples: [`examples/`](../examples/): a free plan of one's own, a plan linked to a sheet, and a
  disc-and-nacelles ship with its 3D parameters (`model3d`) and a GLB render.
- The reference code: `web/geometry.js` (`hull`, `deckHull`, `check`, `openingFits`, `normalize`,
  `relabel`), `web/kits.js` and `web/spaceframe.js` (the kits), `web/render.js` (the pictures),
  `web/model3d.js` and `web/ship3d.js` (the 3D model).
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
  has ten original kits, all CC0: `generic/wedge`, `generic/needle`, `generic/cruiser`,
  `generic/hauler`, `generic/lifting-body`, `generic/ring`, `generic/dart` (pointed dart),
  `generic/tower` (tail-sitter tower), `generic/platform` (platform with spires) and
  `generic/saucer` (disc and nacelles, a kit of solids). A reader that does not know a kit
  falls back to `generic/wedge` (the editor's `normalize` does).
- `version`: an integer from 1. A kit whose outline changes for the same parameters takes a new
  version.
- `licence`: the SPDX id of the kit's outline (`CC0-1.0` for the ten).
- `source`: optional, an `http(s)` URL where the kit is published.

### `params`
The kit's parameters, an object of numbers, booleans or short strings (the hull card's sliders,
choices and yes/no boxes). Each kit says which keys it reads, their range, step and default
(`web/kits.js`):

| kit | parameters (min–max, default) |
| --- | --- |
| `generic/wedge` | `length` 16–48 (24), `beam` 8–24 (12), `nose` 0–1 (0.5), `stern` 0.4–1 (0.75) |
| `generic/needle` | `length` 20–60 (30), `beam` 4–12 (6), `fins` 0–1 (0.5), `nose` 0–1 (0.5) |
| `generic/cruiser` | `length` 24–60 (34), `beam` 10–28 (14), `prow` 0.3–1 (0.75), `waist` 0.3–0.85 (0.5) |
| `generic/hauler` | `length` 18–56 (28), `beam` 8–24 (12), `pods` 1–4 (2), `cab` 0.1–0.3 (0.18) |
| `generic/lifting-body` | `length` 16–44 (24), `beam` 8–24 (14), `blunt` 0–1 (0.5) |
| `generic/ring` | `diameter` 20–60 (30), `ring` 3–10 (5), `hub` 3–12 (6), `spokes` 2–6 (4) |
| `generic/dart` | `length` 12–60 (28), `beam` 4–30 (12), `bow` 0.15–0.85 (0.45): the bow's share of the length, `point` 0–1 (0.7): 0 a round nose, 1 straight sides, `stern` 0.3–1 (0.85): the stern's width, `notch` 0–0.4 (0): a V notch between the stern's corners |
| `generic/tower` | `diameter` 10–40 (12), `aspect` 0.6–1 (1): the width (1 round, less oval), `sides` 0–12 (0): 0 round, 3 to 12 a polygon, `core` 0–8 (0): a central shaft (a hole in every deck), `nose` 0–1 (0.6), `drive` 0–1 (0.6), `fins` 0–1 (0): the nose cone, the drive bell and landing fins of the 3D model |
| `generic/platform` | `length` 16–60 (36), `beam` 10–60 (28), `chamfer` 0–0.45 (0.2): the corners cut, `spires` 0–24 (9), `spireLen` 2–60 (18), `spireKind` `spire` / `lattice` (`spire`), `towers` 0–6 (2): spires hanging beneath and towers on top in the 3D model |
| `generic/saucer` | the table below |
| every kit | `deckHeight` 0.75–3 (1.5): a deck's height in squares |

Every kit also has `deckHeight`, a deck's height in squares: how tall each deck stands in the 3D
model, and for a kit of solids where each deck is sliced. (Drawings made before it was a kit
parameter kept it as `model3d.params.deckHeight`; `normalize` moves it into `params`.)

Lengths are in grid squares. A reader clamps each number into its range and rounds it to its
step, keeps a choice only if it is one of the kit's words, takes `true`/`false` (or the strings
`"true"`/`"false"`) for a yes/no, and takes the default for a missing or broken one.

The three newer outline kits: **`generic/dart`**, a pointed hull (an ogive bow, or straight
sides; a stern notch between two tails); **`generic/tower`**, a tail-sitter: a ship standing on
its drive, every deck the same round, oval or many-sided floor across the thrust, stacked from the
drive up to the nose (the 3D model adds the nose cone over the top deck, the drive bell under the
lowest and landing fins); **`generic/platform`**, a broad platform with its corners cut, the 3D
model hanging spires or lattice towers beneath it and setting towers on top (a refinery, a dock).

**`generic/saucer`, disc and nacelles.** A ship of solids: a disc (the primary hull), a neck, a
secondary hull, 0 to 6 drive nacelles on pylons, extra modules, and (since the kits' revision 2)
an arch, a pod on a frame, fins, sponsons, drive bells, an engine block, a spine with modules,
rings and drums, spires, towers and clutter; it may stand as a tail-sitter; and (since the kits'
revision 3) a wide arch, a pod of its own size, pylons that meet the nacelles and the hull where
they are asked to, and angular nacelles. Every newer parameter defaults to "none" (or to what the
kit did before), so a drawing made before them makes the very same ship. Its parameters, by
section of the hull card (min–max or the words, default; lengths in squares, angles in degrees,
shares 0–1):

| section | parameters |
| --- | --- |
| Disc (primary hull) | `saucer` yes/no (yes): disc; `sLength` 10–36 (24): diameter; `sWidth` 0.5–2 (1): width (100% = round); `sBow` 0–1 (0): pointed bow (0 round: the front half narrows to a point); `sBowLen` 0.5–2.5 (1): the bow half against the stern half (more than 1: a teardrop, the widest point aft; the length stays `sLength`); `sThick` 1–10 (4): thickness at the centre; `sRim` 0.1–1 (0.35): thickness at the rim; `sProfile` `lens` / `dome` / `bowl` / `slab` (`lens`): profile; `sNotch` 0–0.8 (0): notch at the rear; `sNotchW` 0.1–0.9 (0.4): notch width; `sFront` 0–0.4 (0): flat cut at the front; `sRear` 0–0.6 (0): flat cut at the rear; `sBridge` 0–1 (0.5): bridge dome on top; `sEngines` 0–1 (0.5): engine deck at the rear edge |
| Neck | `neck` 0–12 (5): length (0 = no neck); `neckAngle` -30–75 (35): lean back; `neckChord` 1–10 (4): depth, bow to stern; `neckWidth` 0.5–8 (2): thickness; `neckPos` 0–0.9 (0.35): under the disc: centre to rear |
| Secondary hull | `hull2` yes/no (yes): secondary hull; `hLength` 8–40 (24): length; `hWidth` 2–14 (5): beam; `hHeight` 2–12 (5): height; `hProfile` `cigar` / `teardrop` / `box` / `wedge` / `ogive` / `arrow` / `block` (`cigar`): profile; `hBow` 0–1 (0): pointed bow (0 the profile's own nose; more: longer and an ogive); `hTaper` 0–1 (0.4): taper to the rear; `hJoin` 0–1 (0.3): the neck joins it: front to rear; `dish` 0–1 (0.6): deflector dish at the bow; `dishPos` -1–1 (0): dish height (−1 low, 1 high); `bay` 0–1 (0.5): shuttle bay at the stern |
| Nacelles | `nacelles` 0–6 (2): number; `nLength` 4–40 (20): length; `nDiam` 0.6–8 (2.4): diameter; `nShape` `cylinder` / `flattened` / `tapered` / `segmented` / `blade` (`cylinder`): shape; `nCap` yes/no (yes): glowing front caps; `nGrille` yes/no (yes): rear grilles; `nStrip` yes/no (yes): glowing strip on the inner side; `nEmbed` 0–1 (0): faired into the hull (0 on pylons; towards 1 the nacelles move to the hull's side at its height, a fairing joining them); `nSection` `round` / `slab` / `trapezoid` (`round`): the cross-section, round or angular (a rectangular slab, or a trapezoid); `nBevel` 0–0.5 (0.15): an angular section's corners cut (a share of its half-size); `nTop` 0.3–1.7 (0.6): a trapezoid's top width against its bottom's (under 1 narrower on top, over 1 wider) |
| Pylons and placement | `nMount` `hull2` / `saucer` (`hull2`): pylons start from; `nLevel` `above` / `level` / `below` / `split` (`above`): nacelles sit; `pLen` 0–14 (6): pylon length; `pAngle` 0–90 (30): pylon angle (0 flat, 90 upright); `pSweep` -45–60 (20): pylon sweep back; `pShape` `blade` / `strut` / `twin` / `wing` (`blade`): pylon shape; `pChord` 0.05–0.8 (0.35): pylon depth (share of the nacelle); `pTaper` 0.2–1.5 (1): the pylon's depth where it meets the nacelle against its depth at the root (a blade or a wing); `pAt` 0–1 (0.4): where the pylons meet the nacelles, rear to front (0.4 the old place); `pRoot` 0–1 (0): where they meet the hull, along the part they start from, rear to front (0 = from the sweep: the root follows `pSweep`; above 0 the root is placed and the sweep follows from the two ends); `nFore` -16–16 (0): nacelles forward or aft; `nSpread` 1–8 (3): spacing, two on a side |
| Extra modules | `rollbar` yes/no (no): bar between the nacelles; `pod` 0–1 (0): pod on top (size); `wings` 0–1 (0): wings (span); `wSweep` -10–60 (30): wing sweep; `saucer2` 0–1 (0): second disc (size); `s2Pos` 0–1 (0.5): second disc: rear to front |
| Arch and pod frame | `arch` 0–1 (0): an arch over the top, two legs and a bar (its span, a share of the disc's or the hull's width; 0 none; a pod rides it); `archH` 0.5–10 (2): its height over the hull; `archPos` -2–2 (-0.5): where, rear to front (−1 and 1 near the disc's or the hull's ends; beyond them, past its edge: for a wide arch, since the kits' revision 3); `archChord` 0.5–8 (1.5): its depth; `archSpan` 0–1.2 (0): a wide arch, its half-span a share of the ship's half-beam, nacelles included (0 = the arch spans the disc or the hull only, as `arch` says; above 0 it can reach past the disc, to the nacelles); `archSweep` -45–60 (0): the arch's two halves swept back (a chevron from above; negative forward); `archFoot` `surface` / `hull2` / `pylons` (`surface`): where its legs stand: on the surface under the bar's ends, on the secondary hull's flanks, or on the outer nacelle pylons near the nacelles; `podShape` `ellipsoid` / `box` / `wedge` / `disc` (`ellipsoid`): the pod's shape; `podW` 0.5–4 (1): its width (×); `podLength` 0–40 (0), `podWidth` 0–60 (0), `podHeight` 0–16 (0): the pod's own length, width and height in squares (0 = from the nacelles' size, as before; `podWidth` above 0 replaces `podW`); `podFrame` 0–8 (0): the pod raised on a frame of four struts (its height; 0 on the hull); `podFore` -16–16 (0): the pod forward or aft |
| Fins and sponsons | `fins` 0–1 (0): fins, thin plates (their size; 0 none); `finDir` `down` / `up` / `side` / `cross` / `keel` (`down`): a pair below, above, at the sides, four in a cross, one above and one below; `finCant` 0–80 (30): their cant from upright (at the sides: their tilt up); `finSweep` 0–70 (40): their sweep; `finPos` 0–1 (0.15): where, rear to front; `sponsons` 0–1 (0): blisters on the flanks (their size); `spPos` 0–1 (0.5): where; `spLevel` -1–1 (0): their height |
| Drive bells and engine block | `drives` 0–7 (0): drive bells at the stern (one on the axis, two to six in a ring, seven: six round one); `dDiam` 0.5–16 (3): a bell's diameter; `dLength` 0.5–16 (3): its length; `dFlare` 0–1 (0.5): its flare (0 a straight tube); `block` 0–1 (0): an engine block at the stern, wider than the hull (its size; the bells sit on it); `blockOff` -1–1 (0): off the keel line (an uneven, working ship); `blockH` -1–1 (0): its height |
| Spine and modules | `spine` 0–60 (0): a spine behind the hull (its length; the bells move to its end); `spineW` 0.4–6 (1.2): its thickness; `spineOpen` yes/no (yes): an open lattice (else a closed beam, which decks can stand in); `modules` 0–16 (0): modules along the spine (with no spine, along the hull); `modAround` 1–6 (1): modules round each station; `modShape` `tank` / `box` / `drum` (`tank`); `modDiam` 0.5–14 (3); `modLen` 0.5–20 (4) |
| Rings and drums | `rings` 0–3 (0): rings round the thrust axis; `ringKind` `ring` / `drum` (`ring`): a ring on spokes (a rotating habitat) or a solid drum; `ringR` 1–30 (8): outer radius; `ringT` 0.5–10 (2): the ring's thickness inward; `ringW` 0.5–30 (3): its width along the axis; `ringPos` 0–1 (0.5): where along the whole ship, rear to front; `ringGap` 0.5–20 (3): the gap between rings; `ringSpokes` 0–8 (4) |
| Spires and lattice towers | `spires` 0–32 (0): spires in a grid under (or over) the body; `spDir` `down` / `up` / `both` (`down`); `spKind` `spire` / `lattice` (`spire`): solid spires (decks can stand in the wide ones) or lattice towers; `spLen` 1–60 (8); `spDiam` 0.3–8 (1.2): the base's diameter; `spTaper` 0–1 (0.7); `spSpacing` 1–12 (3); `spRows` 1–6 (2): rows across the beam; `spVary` 0–1 (0.3): the lengths' variety (the same on both sides) |
| Towers and clutter | `towers` 0–4 (0): superstructure towers on top, set unevenly (decks can stand in them); `towerH` 0.5–12 (3); `clutter` 0–1 (0): industrial clutter, boxes, pipes and tanks on the top, the flanks and the bottom (its density; the same parameters always give the same clutter) |
| Decks and orientation | `deckHeight` 0.75–3 (1.5): deck height (every kit has it); `orient` `level` / `tail` (`level`): level (decks along the thrust, the bow ahead) or a tail-sitter (decks across the thrust, the bow up: below) |
| (not a control) | `kitsRevision` 1–3 (2): the kits' revision the drawing was made with (below) |

**`kitsRevision`** is not on the hull card: the editor writes it into a new drawing's
parameters (the kits' revision it has, `KITS_REVISION` in `web/kits.js`; also when another kit or
one of its archetypes is picked). A drawing without it reads as revision 2 and keeps the shapes it
had. What revision 3 changes for the same parameters: wings (`wings`) and wing-shaped pylons
(`pShape: wing`) count in the top view, so the hull's squares include them (before, a sign error
left them out of the plan though the 3D model drew them), and a wide pod sets the hull's box. A
preset file without `kitsRevision` in its parameters takes the one its `requires.kitsRevision`
names.

The disc's profile: `lens` both faces curved, `dome` a dome on top and a flat-ish bottom, `bowl`
the other way round, `slab` flat with a rounded rim. The secondary hull's: `cigar`, `teardrop`,
`box`, `wedge` (low at the stern). With no disc (`saucer: false`) the secondary hull is the whole
ship; with no secondary hull (`hull2: false`) the pylons start from the disc. Nacelles come in
pairs (one each side) and an odd one sits on the keel line; `nLevel: split` puts the second pair
below the first. The newer profiles: `ogive` a pointed bow tangent to the body, `arrow` an arrowhead from above
(straight sides from a point at the bow to a broad stern, flat), `block` an industrial block (boxy,
its nose's top sloping down to a flat bottom). The editor offers generic archetypes to start from,
with names of our own: `explorer` (Explorer), `heavy-cruiser` (Heavy cruiser), `frigate`
(Frigate), `escort` (Escort), `science-vessel` (Science vessel), `sleeper` (Sleeper ship),
`arrowhead` (Arrowhead escort), `torch-ship` (Torch ship, a tail-sitter), `long-hauler` (Long
hauler), `ring-ship` (Ring ship), `ore-tug` (Ore tug), `refinery` (Refinery platform).

A user's presets are their own files, never part of the format: **`starships-preset/1`**
(`{format, kit, name, params}`, and optionally `id`, `grid` and `model3d` as in a drawing,
`requires` and `licence`), its schema in
[`schema/starships-preset-1.schema.json`](../schema/starships-preset-1.schema.json). Any kit's
preset opens (Open a preset file, or a host's `ship-drawing:load`). A preset made with the newer
parts says so with `requires: {kitsRevision: 2}` (the kits' revision, `KITS_REVISION` in
`web/kits.js`; 3 for the wide arch, the pod's own size, the pylons' attach points and angular
nacelles; `starships` may name a version or commit for people): an older editor drops the
parameters it does not know and makes a plainer ship.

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
- `params`: its own parameters object;
- `licence`: the SPDX id of what it makes;
- `glb`: optional, an `http(s)` URL of a model it made.

**`starships/procedural`** is the editor's own generator (version `"1"`). Its `params` are all
optional, and the schema checks them (`$defs/procedural`):

| key | value | default |
| --- | --- | --- |
| `palette` | `{hull, accent, glow, window}`, each `#rrggbb` | `#a9b0b8`, `#b4553c`, `#6fd6ff`, `#ffd48a` |
| `detail` | `low`, `medium`, `high` (segments, texture size, small details) | `medium` |
| `greebles` | 0–1, how many small surface details | 0.5 |
| `weathering` | 0–1, wear and grime on the textures | 0.35 |
| `windows` | 0–1, the share of lit windows | 0.7 |
| `engine` | `bell`, `ring`, `slot`: the nozzles' style | `bell` |
| `deckHeight` | **old drawings only**: now `params.deckHeight`; `normalize` moves it there (when `params` has none) and drops it here | — |
| `seed` | an integer 0–4294967295: the small details | from the drawing's `id` |

The editor writes only what differs from the defaults, and `normalize` drops what is not in the
table, clamps the numbers and drops a colour that is not `#rrggbb`. Another generator's
`model3d` is kept as it is.

### `renders`
Optional: pictures made from the drawing, **by URL only, never inline**:
`[{view, type, url, deck?, made?}]`, at most 8 in the editor.

- `view`: `top` (a deck plan), `side` or `3d`.
- `type`: `image/svg+xml`, `image/png` or `image/webp`; for a `3d` view also `model/gltf-binary`
  (a GLB made from the drawing).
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

**A kit of solids** (`generic/saucer`, `web/spaceframe.js`) works the same way for the box, with
two differences:

- the hull's squares (and the box) are those whose centre is **under or over a solid** seen from
  above (the solids' footprint, `kit.footprintField`);
- **each deck has its own squares**: the slice of the solids at the deck's height, `id ×
  deckHeight` squares above the disc's rim plane (deck 0 slices the disc through its rim; `1` is
  one deck height higher, `-1` one lower; with no disc, deck 0 slices the secondary hull's axis).
  A square belongs to deck `d` when its centre is inside a solid at that height
  (`kit.sectionField`, `deckHull(d, deck)` in `web/geometry.js`). Parts and openings fit their
  own deck's squares; a deck above or below the ship has none. The solids decks can stand in: the
  disc, the secondary hull, the neck, the second disc, the nacelles, the pod, the bridge dome, and
  of the newer parts the fairings, sponsons, modules, a closed spine, the engine block, rings and
  drums, towers and the wide solid spires (not fins, arches, struts, bells, lattices or clutter).

**A tail-sitter** (`generic/saucer` with `orient: tail`) is the same solids stood on their stern:
the thrust axis is up. A deck is the slice **across** the thrust axis, `id × deckHeight` squares
along it from the middle of the secondary hull (or the disc's centre), so the decks are round or
oval floors stacked from the drive up to the nose, deck 0 in the middle, higher ids towards the
bow. The plan seen from above is the ship seen from its bow: the plan's `x` is the ship's
up (dorsal side to the plan's right), its `y` the ship's beam (the other way round, so the turn
is not a mirror). `suggestDecks` looks along the whole length for them.

## The 3D model

The 3D model is never stored: it is made again from the drawing (`web/ship3d.js`). Its units
are metres: a square is `grid.cell` metres (`unit: "m"`), `grid.cell × 0.3048` (`"ft"`), or
1.5 m (`"square"`). For a kit of outlines each deck is a slab of `params.deckHeight` squares,
stacked in the order of their ids (deck 0 on top of -1…); for a kit of solids the decks are the
slices above. A GLB from the editor faces glTF's front (the bow towards +Z, up +Y) and stands on
its **keel**: its lowest point at y = 0, centred in plan (x = z = 0), so a map or a tabletop puts
it on the ground at its position (`buildShip` makes it so with `origin: 'keel'`; its default,
`'centre'`, centres the box). The rule holds for a tail-sitter too, which stands on its stern: its
lowest point is the rim of its drive bells (or its stern), at y = 0; up (+Y) is its bow, and glTF's
front (+Z) is the plan's right, the ship's dorsal side. The model of a tail-sitter is made as a
level ship and turned by a half turn (kit `(x, y, h)` to model `(h, x, -y)`: a rotation, no
mirror), so the same parameters make the same solids either way.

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
- The ten hull kits and their outlines: CC0 1.0 (KITS-LICENSE).
- The editor's code: MIT (LICENSE).
- A drawing: its author's, under `licence.drawing` (CC BY 4.0 unless they say otherwise).
