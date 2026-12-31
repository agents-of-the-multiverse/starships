# Starships

**A deck-plan editor for ships**, by Agents of the Multiverse: pick a hull, size it with its
sliders, add decks, place rooms, modules, weapons and crew posts, put doors, hatches, airlocks,
windows and cargo gates on the edges, and save the plan as **ship-drawing/1** JSON, or export it
as SVG or PNG. It runs in the browser, needs no account and no server, and can be embedded in
another page (a character sheet, a holding manager) that opens it with a sheet and gets the plan
back.

Live at **https://starships.ofthemultiverse.org/**.

- Ten original hull kits (wedge freighter, needle courier, long cruiser, brick hauler, lifting
  body, station ring, pointed dart, tail-sitter tower, platform with spires, and **disc and
  nacelles**: a parametric family of solids with a disc (round, oval, pointed or a teardrop), a
  neck, a secondary hull (cigar, teardrop, box, wedge, ogive, arrowhead, industrial block), 0 to 6
  nacelles (round or angular slabs) on pylons that meet them where you say, or faired into the
  hull, and parts to add: an arch (over the disc, or wide and swept down to the pylons), a pod of
  any size on a frame, fins,
  sponsons, drive bells, an engine block, a spine with modules, rings and drums, spires and
  lattice towers, superstructure towers and clutter; level, or standing on its tail with its
  decks across the thrust. Each deck is a slice of the ship, with generic archetypes and presets
  of your own), CC0.
- **A 3D model of every plan** (the 3D tab): made from the drawing itself (the hull, the decks,
  the parts, the doors) with procedural textures drawn in code, a palette and details of your
  own; export it as **GLB**, as a picture, or as a top-view **map marker**. Loaded only when the
  tab opens.
- **Ships on maps**: a MapLibre GL layer puts the 3D ships at a place, heading and altitude at
  their real size (`web/ship3d-maplibre.js`, demo at `/map-demo.html`).
- Parts never leave the hull nor cover each other; a smaller hull takes off what no longer fits
  (Undo brings it back). L-shaped rooms, up to 12 decks, undo and redo, touch, arrow keys.
- **Free mode**: no sheet, the parts are rooms and modules you type yourself. **Sheet mode**:
  the parts come from a sheet through an adapter (or the host's own list) and stay linked to it.
- English and Italian; light and dark (it follows the system, or the toggle).
- Standalone, your plan is kept in this browser (local storage, when the browser allows it).

> **In italiano.** Starships è un editor di piante dei ponti per astronavi, di Agents of the
> Multiverse: scegli uno scafo e ne regoli le misure, aggiungi ponti, piazzi locali, moduli, armi e
> postazioni, metti porte, botole, camere stagne, oblò e portelloni, poi salvi la pianta in JSON
> (formato ship-drawing/1) o la esporti in SVG o PNG. Funziona nel browser, senza account né
> server, in inglese e in italiano, chiaro o scuro. Si può usare da solo
> (https://starships.ofthemultiverse.org/, con parti scritte da te o prese da una scheda di prova)
> o dentro un'altra pagina, che lo apre con una scheda e riceve la pianta (il contratto
> postMessage qui sotto; le origini ammesse sono in `web/hosts.json`). Codice MIT; scafi e formato
> CC0; le piante sono di chi le disegna (CC BY 4.0 se non dice altro). Ogni pianta ha anche il suo
> **modello 3D** (scheda "Modello 3D", esportabile in GLB, PNG o come segnaposto per mappe), e le
> navi si possono mettere su una mappa MapLibre a grandezza reale.

## Layout

```
web/                  the site, plain ES modules, no build step
  index.html          the editor (standalone; with ?embed=1 for an iframe)
  embed.html          the editor for an iframe (redirects to index.html?embed=1, keeping the query)
  404.html            the not-found page (inline styles, works at any depth)
  hosts.json          the origins allowed to embed the editor
  account.js          signing in with an AOTM account, an account's own presets (standalone)
  account.json        where the identity provider and the presets service are
  app.js              the page: state, drawing, pointer and keys, files, the host
  geometry.js         the hull, what fits where, openings, normalize, relabel (pure)
  kits.js             the ten hull kits (CC0)
  spaceframe.js       the disc-and-nacelles kit's solids and parts: slices, the view from above, the tail-sitter (pure)
  model3d.js          the 3D model's own parameters (palette, detail…), safe and complete (pure)
  ship3d.js           the 3D model of a drawing (three.js), GLB export and import
  ship3d-view.js      the orbit view, a picture, the top view for map markers
  ship3d-ui.js        the editor's 3D tab (loaded when it opens)
  ship3d-maplibre.js  ships on a MapLibre GL map: a custom layer, flat markers
  map-demo.html       a map with a few ships (open basemap, no key)
  three.bundle.js     three.js 0.187.0 (MIT), tree-shaken: the core and OrbitControls
  three-gltf.bundle.js  GLTFExporter and GLTFLoader (loaded on export / import only)
  three-shared.js     the code both share (scripts/vendor-three.sh makes the three files)
  adapters.js         sheet adapters: which fields become parts
  render.js           SVG: the deck plan, the whole sheet (every deck, legend), the 4:3 portrait
  plan.js             for hosts: a stored drawing as a picture (planPicture)
  hosts.js            who may embed the editor (pure)
  i18n.js             English and Italian words
  shipyard.css        the styles, light and dark
schema/               ship-drawing-1.schema.json, starships-preset-1.schema.json (JSON Schema 2020-12)
docs/FORMAT.md        the ship-drawing/1 format: every field, links, renders, licences
examples/             example drawings (free, linked to a sheet, a disc-and-nacelles ship with model3d)
test/                 node --test: geometry, adapters, schema, hosts, the 3D model (ship3d.golden.json),
                      the newer kit parts and the triangle budget (kits2.test.mjs), old parameters
                      against the code before them (regression.fixture.json)
scripts/build.sh      copies the site into _site/ (what GitHub Pages publishes)
scripts/smoke.mjs     a headless walk of the standalone page (Playwright)
scripts/smoke3d.mjs   a headless walk of the 3D tab, the GLB, render3d and the map demo (WebGL by SwiftShader)
scripts/vendor-three.sh  rebuilds the three.js files from npm (pinned)
scripts/regression-fixture.mjs  records what a checkout makes of random parameters (test/regression.fixture.json)
```

## Run it

Any static file server, from `web/`:

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory web
# http://127.0.0.1:8000/  (standalone)   http://127.0.0.1:8000/embed.html (for an iframe)
```

Every address in the pages is relative: the site works at a domain's root
(`https://starships.ofthemultiverse.org/`), at `/` on any host, and in a folder (a host that
vendors it at `/shipyard/`).

Tests (Node 22; `ajv` and `ajv-formats` are the only dev dependencies):

```sh
docker run --rm -v "$PWD":/w -w /w node:22 sh -c 'npm ci && npm test'
```

The headless smoke (draws a part, saves the JSON, exports SVG and PNG, opens the embed with a
host, in both languages and themes) needs Playwright:

```sh
docker run --rm --network host -v "$PWD":/w -w /w mcr.microsoft.com/playwright:v1.49.1-noble \
  sh -c 'npm i --no-save playwright@1.49.1 && node scripts/smoke.mjs'
```

The 3D smoke (builds the examples and the archetypes in 3D, exports a GLB and validates it, asks
the embedded editor for a GLB, screenshots the map demo; the map needs the network):

```sh
docker run --rm --network host -v "$PWD":/w -w /w mcr.microsoft.com/playwright:v1.49.1-noble \
  sh -c 'npm i --no-save playwright@1.49.1 gltf-validator@2.0.0-dev.3.10 && node scripts/smoke3d.mjs'
```

## Using it standalone

The bar has **New**, **Open JSON**, **Save JSON**, **Export SVG**, **Export PNG**, the
language and the light/dark toggle; the ship's name is yours to type. "Parts from a sheet" picks
free mode (none: parts of your own) or a sample sheet for each adapter, to try sheet mode. The
plan in progress is kept in this browser's local storage (`starships:draft`); a private window
may not keep it.

Save JSON writes `<name>.ship-drawing.json` (ship-drawing/1); Export SVG the whole plan (every
deck, the legend, the scale); Export PNG the same picture, 1600 px wide.

**Sign in with AOTM** (the footer; `web/account.js`, standalone only): an AOTM account signs in with
a short code confirmed on any device (OAuth 2.0 device authorization grant against AOTM's
identity provider, with AOTM's own application: no redirect URI). Some accounts have presets of
their own on a presets service: they then get a **My presets** picker in the bar, and a chosen one
loads into the plan the way a host's `ship-drawing:load` does (one change, Undo takes it back).
For every other account, and signed out, nothing of it shows. Where the identity provider and the
service are is `web/account.json` (`{issuer, clientId, presets}`; without it, no sign-in); the ID
token goes only to those two, and is kept in this browser's storage (`starships:account`).
Smoke with a fake identity provider and a fake service:
`node scripts/smoke-presets.mjs` (in the Playwright image, as below).

## The 3D model

The **3D model** tab shows the drawing as a ship: the hull (each deck's outline stacked, with
bevelled edges, or the disc-and-nacelles kit's solids), engines with their glow at the stern of
each engine part's rows, turrets or launch boxes for weapons, dishes for sensors, emitters for
shields, radiators for reactors, a bridge over the frontmost post (a "Bridge"/"Cockpit" label
wins), cargo hatches, airlock collars and cargo doors from the openings, rows of windows along
each deck, small surface details, navigation lights, and the kit's own features (the needle's
spine, the cruiser's tower, the hauler's containers, the lifting body's wings, the station's spire).
The same drawing always gives the same model: the small details are seeded by the drawing's id
(or `model3d.params.seed`, which "New random details" changes).

A **tail-sitter** (the disc-and-nacelles kit with Orientation: tail-sitter, or the tail-sitter
tower kit) stands on its drive: its decks are round floors across the thrust, and its model, its
GLB and its map marker stand on the stern (the lowest point, the drive bells' rim, at y = 0; the bow
up).

The phone's low detail keeps every archetype, and a ship with every part at its largest, under
60 000 triangles (the desk's medium under 150 000; `test/kits2.test.mjs` checks it).

The colours (hull, trim, engine glow, windows), the detail level, the small details, the wear,
the lit windows and the nozzles' style are kept in the drawing as `model3d`
(generator `starships/procedural`, docs/FORMAT.md): only what differs from the defaults. The
textures (panels, panel lines, grime, the windows, the glow) are drawn on a canvas at load: no
picture files. A phone starts at low detail.

Exports: **GLB** (glTF binary, metres, the bow towards +Z as glTF faces, standing on its keel
at y = 0 and centred in plan, the textures inside: for
map tools, Foundry VTT, Owlbear Rodeo, Blender), **PNG** (a picture, 1600×1200) and a **map
marker** (the ship from above, bow up, transparent, with its metres per pixel in the message).

In code (`await import('<editor>/ship3d.js')`):

```js
const { buildShip, exportGLB } = await import('https://starships.ofthemultiverse.org/ship3d.js');
const ship = buildShip(drawing, { detail: 'low', origin: 'keel' });   // a THREE.Group in metres, bow +x, keel at y = 0
const glb = await exportGLB(ship);                       // an ArrayBuffer
```

## Ships on a map (MapLibre GL)

`web/ship3d-maplibre.js` is a MapLibre GL custom layer (v4 and v5) with no other dependency:

```js
import { shipLayer, shipSprite, spriteCorners } from 'https://starships.ofthemultiverse.org/ship3d-maplibre.js';
const ships = shipLayer({ id: 'ships' });
map.addLayer(ships);
ships.addShip({ id: 'kite', drawing, lngLat: [8.93, 44.41], heading: 45, altitude: 120 });
ships.addShip({ id: 'tug', glb: 'https://example.org/tug.glb', lngLat: [8.92, 44.40], heading: 200 });
ships.setExaggeration(10);                                // ten times the real size

// a flat marker at true size: an image source turned by the heading
const s = shipSprite(drawing, { size: 512 });
map.addSource('kite-flat', { type: 'image', url: s.png, coordinates: spriteCorners([8.93, 44.41], 45, s.lengthM, s.beamM) });
map.addLayer({ id: 'kite-flat', type: 'raster', source: 'kite-flat' });
```

`heading` is in degrees clockwise from north (where the bow points), `altitude` in metres above
the ground of the ship's keel, its lowest point (by default 0: it rests on the ground or the sea;
a model from a drawing or from any GLB stands on its keel, centred in plan),
and the size comes from the drawing's grid (a square of 2 m, 5 ft…; a plain square counts as
1.5 m). `/map-demo.html` shows a few ships over a harbour on OpenFreeMap's open tiles (no key),
one of them loaded from a GLB, and a flat marker.

## Embedding: the postMessage contract, version 1 (1.2)

Put the editor in an iframe and talk to it with `postMessage`. Messages are plain objects with a
`type`. The contract is the same one AOTM uses (it was AOTM's shipyard).

```
editor → host  {type: 'ship-drawing:ready', version: 1}            on load (no data in it)
host → editor  {type: 'ship-drawing:open', version: 1,
                drawing?,                 a ship-drawing/1 document to edit (else a new one)
                sheet: {kind, name?, data?, items?},
                lang?: 'en'|'it', theme?: 'light'|'dark', readOnly?: boolean}
editor → host  {type: 'ship-drawing:dirty', dirty}                 unsaved changes start or end
editor → host  {type: 'ship-drawing:save', version: 1, drawing, svg, png}
host → editor  {type: 'ship-drawing:saved'} | {type: 'ship-drawing:error', message}
editor → host  {type: 'ship-drawing:cancel'}                       closed without saving
```

Version **1.1** adds one optional request, backward compatible (`version` stays `1`; `ready` says
`minor: 1, features: ['render3d']`, which a v1 host ignores):

```
host → editor  {type: 'ship-drawing:render3d', version: 1, id?, drawing?, model3d?,
                what?: ['glb', 'png', 'sprite'], detail?: 'low'|'medium'|'high',
                width?, height?, transparent?, size?}
editor → host  {type: 'ship-drawing:rendered3d', version: 1, minor: 1, id, metres: {length, beam, height},
                glb?: ArrayBuffer, png?: 'data:image/png…', sprite?: {png, width, height, metresPerPixel}}
             | {type: 'ship-drawing:rendered3d', version: 1, minor: 1, id, error}
```

- `drawing` is the ship-drawing/1 to make (else the one open in the editor); `model3d` its 3D
  parameters for this once. `what` defaults to `['glb']`; the GLB comes as a transferred
  `ArrayBuffer`. It works before or after `open`, from an allowed origin only, and needs WebGL in
  the editor's frame (a hidden iframe is fine).

- `sheet.kind` picks the parts: an adapter's kind (below); `free`, an unknown kind or none
  gives free mode (parts of the user's own). `sheet.name` becomes the ship's name (read-only in
  the editor; with no name the user types one). `sheet.data` is the sheet's fields snapshot for
  the adapter (`{name, system, items}`, read only). `sheet.items`, instead of an adapter, is the
  host's own list of placeable things: `[{field | place, holding?, kind, label, group?}]`.
- `drawing` in `save` is ship-drawing/1, `provenance` stamped; `svg` is the whole plan (every
  deck, legend), `png` the 4:3 portrait as a `data:image/png` URL (at most about 1 MB). The host
  stores the pictures where it likes and records their addresses in `drawing.renders` (never
  the pictures themselves).
- After `save`, the editor waits for `saved` (it says so, and the plan is no longer dirty) or
  `error` (it shows the message).
- `readOnly: true` shows the plan to look at: no Save, nothing to change.

Version **1.2** adds one more optional request, backward compatible (`ready` says `minor: 2,
features: ['render3d', 'load']`): the host loads a hull or a whole plan into the open plan.

```
host → editor  {type: 'ship-drawing:load', version: 1, preset?, drawing?, name?}
editor → host  {type: 'ship-drawing:loaded', version: 1, minor: 2, ok: true}
             | {type: 'ship-drawing:loaded', version: 1, minor: 2, error}
```

- `preset`, a `starships-preset/1` (`{format, kit, name, params, grid?, model3d?}`, the files
  "Save as my preset" writes): its kit and parameters become the open plan's hull, as
  **Open a preset file** does, and its `grid` (the ship's real size) and `model3d` (its colours)
  when it has them. Parts that no longer fit are taken off.
- `drawing`, a ship-drawing/1: its hull, grid, decks, parts, openings and `model3d` replace the
  open plan's; the plan keeps its own name, id and sheet (linked parts are relabelled from it).
- Either is **one change**: Undo takes it back, and the plan is unsaved (dirty) until the host
  saves it. `name` is what the status line says was loaded. Refused (`error`) before `open`, in a
  read-only plan, or when `preset` is not a preset (`'not a preset'`).

The editor sends **Save** and **Close** only in an iframe; standalone, those buttons are hidden.

### Who may embed it: `web/hosts.json`

The editor answers only its parent window, and only messages from an allowed origin: **its own
origin**, and the origins in `hosts.json` next to the page:

```json
{
  "hosts": [
    "https://agents.ofthemultiverse.org",
    "https://charsheet-demo.netlify.app",
    "https://*--charsheet-demo.netlify.app",
    "https://aotm.justplaybo.it",
    "http://localhost:4200",
    "http://127.0.0.1:4200"
  ],
  "examples": ["https://www.fantasymaps.org"]
}
```

An entry is a bare origin (scheme, host, port, no path). One `*` may stand for one part of a host
name (letters, digits, hyphens, no dots), for preview deploys. `examples` is not read: it holds
OpenBastion's origin, to move into `hosts` when OpenBastion embeds the editor. With no
`hosts.json` (or a broken one) only the page's own origin may talk to it. A host vendoring the
editor writes its own `hosts.json`.

A host may name itself in the address, `embed.html?host=https://agents.ofthemultiverse.org`:
the origin must be allowed by `hosts.json`, and then the editor answers only it and sends `ready`
only to it. A `?host=` that is not allowed leaves the editor talking to no one (it says so).
Without `?host=`, `ready` goes to any parent (`'*'`): it carries no data, and nothing is answered
until an allowed origin sends `open`.

The address may also carry `lang=en|it` and `theme=light|dark` (the `open` message's win).

### Example: a host page

```html
<iframe id="yard" src="https://starships.ofthemultiverse.org/embed.html?host=https://example.org&lang=en"
        title="Deck plan" style="width:100%;height:90vh;border:0"></iframe>
<script type="module">
const EDITOR = 'https://starships.ofthemultiverse.org';
const frame = document.getElementById('yard');
let drawing = JSON.parse(localStorage.getItem('my-ship') || 'null');   // your own storage

window.addEventListener('message', (ev) => {
  if (ev.origin !== EDITOR || ev.source !== frame.contentWindow) return;
  const m = ev.data;
  if (m.type === 'ship-drawing:ready') {
    frame.contentWindow.postMessage({
      type: 'ship-drawing:open', version: 1, drawing,
      sheet: { kind: 'free', name: 'Swift Errand' },          // or an adapter's kind with data
      lang: 'en', theme: 'dark',
    }, EDITOR);
  } else if (m.type === 'ship-drawing:save') {
    drawing = m.drawing;                                      // keep m.svg / m.png where you like
    localStorage.setItem('my-ship', JSON.stringify(drawing));
    frame.contentWindow.postMessage({ type: 'ship-drawing:saved' }, EDITOR);
  } else if (m.type === 'ship-drawing:cancel') {
    frame.remove();
  }
});
</script>
```

The host's origin (`https://example.org` here) must be in the editor's `hosts.json`, so a new
host either asks for its line there or vendors the editor and serves it from its own origin (as
AOTM does: then the host's origin is the editor's own).

### Example: a sheet through an adapter, or the host's own items

```js
// an adapter reads the fields itself
frame.contentWindow.postMessage({ type: 'ship-drawing:open', version: 1,
  sheet: { kind: 'coriolis2e/ship', name: 'Kite',
           data: { name: 'Kite', system: { modules: { m1: { name: 'Cargo hold', energy: '0' } },
                                           weapons: { w1: { name: 'Twin cannon' } } } } } }, EDITOR);

// or the host lists what may be placed (OpenBastion: the places of a holding)
frame.contentWindow.postMessage({ type: 'ship-drawing:open', version: 1,
  sheet: { kind: 'free', name: 'The Old Mill',
           items: [{ holding: 'h1', place: 'r:3', kind: 'cargo', label: 'Granary', group: 'Rooms' },
                   { field: 'system.forge', kind: 'system', label: 'Forge' }] } }, EDITOR);
```

### Showing a stored plan: `plan.js`

A host can draw a stored drawing without the editor's page, with the labels its sheet has now:

```js
const { planPicture } = await import('https://starships.ofthemultiverse.org/plan.js');
const { svg, alt, decks, deck } = planPicture(drawing, 'coriolis2e/ship', sheetData, { lang: 'en', theme: 'light', deck: 'all' });
```

(A cross-origin `import()` needs the host's Content-Security-Policy to allow it; AOTM serves its
vendored copy from its own origin.)

## Adapters

An adapter turns a sheet's fields into parts one may place; each part links to its field
(`link.field`) and takes its label from the sheet each time the plan opens.

| `sheet.kind` | parts |
| --- | --- |
| `coriolis2e/ship` | `system.modules.m1…m8` (modules; unnamed slots placeable), `system.weapons.w1…w4`, `system.positions.<post>` (5 crew posts) |
| `snv/ship` | `system.systems.<engines, hull, comms, weapons>`, the named `system.upgrades.u1…u12` |
| `sta1e/starship`, `sta2e/starship` | `system.systems.<6 systems>`, `system.departments.<6>` (a station each), `system.shipweapons.w1…w6`, imported weapon items, each name in `system.smallcraft` |
| `free` (or none) | none: parts of the user's own (name and kind typed in "Parts of your own") |
| any, with `sheet.items` | the host's list |

Adding an adapter: an entry in `ADAPTERS` (`web/adapters.js`) with its `label`, `groups` and
`items(data, lang)`, a sample in `SAMPLES` (`web/app.js`) for the standalone page, and a test.

## The format

ship-drawing/1 is described field by field in [docs/FORMAT.md](docs/FORMAT.md), with its schema
in [schema/ship-drawing-1.schema.json](schema/ship-drawing-1.schema.json) (served at
`https://starships.ofthemultiverse.org/schema/ship-drawing-1.schema.json`). The tests validate the
editor's output and the examples against it with ajv (draft 2020-12).

## Deploy

GitHub Pages, from `.github/workflows/pages.yml`: on a push to `main` it runs the tests, copies
the site (`sh scripts/build.sh`: `web/`, `schema/`, `examples/`, `CNAME`, `.nojekyll`, the
licences) into `_site/` and publishes it. The custom domain is `starships.ofthemultiverse.org`
(`CNAME`; DNS: a `CNAME` record `starships` → `agents-of-the-multiverse.github.io`).

## Vendoring (AOTM)

AOTM serves a copy at `/shipyard/` from its own origin (its `scripts/vendor-starships.sh <commit>`
copies `web/` at a commit, with AOTM's own `hosts.json`). Change the editor here, then vendor it
again there. The three.js files are flat in `web/` (no folder), so that copy takes them along;
`three-shared.js`, `three.bundle.js` and `three-gltf.bundle.js` are about 690 KB (176 KB
gzipped) and are fetched only when the 3D tab opens or a GLB is exported.

## Licences and credits

- Code: **MIT** ([LICENSE](LICENSE)), © Agents of the Multiverse.
- Hull kits and their outlines, the format, the schemas and the examples: **CC0 1.0**
  ([KITS-LICENSE](KITS-LICENSE)). The kits are original shapes, drawn for this project.
- The 3D generator, its parameters, its shapes and its textures are original work of this project
  (MIT code; the textures are drawn by the code, no picture files). The disc-and-nacelles kit is
  a generic family with archetypes of our own names and proportions: no franchise designs, names,
  registries or insignia ship with it. Presets you make are your own files.
- three.js 0.187.0 (MIT, © three.js authors), tree-shaken into `web/three*.js`, its licence
  header kept. MapLibre GL (BSD-3) and OpenFreeMap / OpenMapTiles / OpenStreetMap data are loaded
  by the map demo only, from their own servers.
- Drawings are their authors'; the editor stamps them CC BY 4.0 unless the author says otherwise.
- The adapters read the fields of sheets for some tabletop games by their sheet kinds; this
  project is not affiliated with those games' publishers and uses none of their text or art.

Credits: **Agents of the Multiverse**. The editor began as AOTM's shipyard
(openfantasymap/charsheet `2f2ae80`).
