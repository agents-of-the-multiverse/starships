# Starships

**A deck-plan editor for ships**, by Agents of the Multiverse: pick a hull, size it with its
sliders, add decks, place rooms, modules, weapons and crew posts, put doors, hatches, airlocks,
windows and cargo gates on the edges, and save the plan as **ship-drawing/1** JSON, or export it
as SVG or PNG. It runs in the browser, needs no account and no server, and can be embedded in
another page (a character sheet, a holding manager) that opens it with a sheet and gets the plan
back.

Live at **https://starships.ofthemultiverse.org/**.

- Six original hull kits (wedge freighter, needle courier, long cruiser, brick hauler, lifting
  body, station ring), CC0.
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
> CC0; le piante sono di chi le disegna (CC BY 4.0 se non dice altro).

## Layout

```
web/                  the site, plain ES modules, no build step
  index.html          the editor (standalone; with ?embed=1 for an iframe)
  embed.html          the editor for an iframe (redirects to index.html?embed=1, keeping the query)
  404.html            the not-found page (inline styles, works at any depth)
  hosts.json          the origins allowed to embed the editor
  app.js              the page: state, drawing, pointer and keys, files, the host
  geometry.js         the hull, what fits where, openings, normalize, relabel (pure)
  kits.js             the six hull kits (CC0)
  adapters.js         sheet adapters: which fields become parts
  render.js           SVG: the deck plan, the whole sheet (every deck, legend), the 4:3 portrait
  plan.js             for hosts: a stored drawing as a picture (planPicture)
  hosts.js            who may embed the editor (pure)
  i18n.js             English and Italian words
  shipyard.css        the styles, light and dark
schema/               ship-drawing-1.schema.json (JSON Schema 2020-12)
docs/FORMAT.md        the ship-drawing/1 format: every field, links, renders, licences
examples/             example drawings (free, linked to a sheet)
test/                 node --test: geometry, adapters, schema, hosts
scripts/build.sh      copies the site into _site/ (what GitHub Pages publishes)
scripts/smoke.mjs     a headless walk of the standalone page (Playwright)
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

## Using it standalone

The bar has **New**, **Open JSON**, **Save JSON**, **Export SVG**, **Export PNG**, the
language and the light/dark toggle; the ship's name is yours to type. "Parts from a sheet" picks
free mode (none: parts of your own) or a sample sheet for each adapter, to try sheet mode. The
plan in progress is kept in this browser's local storage (`starships:draft`); a private window
may not keep it.

Save JSON writes `<name>.ship-drawing.json` (ship-drawing/1); Export SVG the whole plan (every
deck, the legend, the scale); Export PNG the same picture, 1600 px wide.

## Embedding: the postMessage contract, version 1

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
again there.

## Licences and credits

- Code: **MIT** ([LICENSE](LICENSE)), © Agents of the Multiverse.
- Hull kits and their outlines, the format, the schema and the examples: **CC0 1.0**
  ([KITS-LICENSE](KITS-LICENSE)). The kits are original shapes, drawn for this project.
- Drawings are their authors'; the editor stamps them CC BY 4.0 unless the author says otherwise.
- The adapters read the fields of sheets for some tabletop games by their sheet kinds; this
  project is not affiliated with those games' publishers and uses none of their text or art.

Credits: **Agents of the Multiverse**. The editor began as AOTM's shipyard
(openfantasymap/charsheet `2f2ae80`).
