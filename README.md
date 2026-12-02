# ArchiTECH website

[architechdesign.in](https://architechdesign.in/) is the shared entry to [ArchiTECH Design](https://architechdesign.in/design/) and [ArchiTECH Automation](https://architechdesign.in/automation/).

- `portal.html` and `portal.css` make up the homepage. Legacy Design section links open the corresponding section under `/design/`.
- `index.html` is the Design division's residence presentation. It is based on the selected `hesa-residence` site at commit `a60f9f3ec8c14638a2de2cce24642770db7e129d` of `architech97/architech-portfolio`. It uses Three.js, GSAP and Lenis from jsDelivr.
- `automation.ref` pins the public [Automation repository](https://github.com/architech97/architech-plugins). To publish a newer revision, update the pin to its full commit SHA.

GitHub Actions builds Automation with `BASE=/automation/` and assembles both divisions for GitHub Pages. For a local preview, build Automation with the same base, then run:

```sh
node scripts/assemble-site.mjs ../architech-plugins/dist _site
```

Serve `_site` at the root of a static HTTP server. Use a fresh output directory for each assembly.

Home's product counts are filled at assembly from the Automation build's `stats.json` (`products`, `revitTools`, `suiteHomes`, `utilities`, `desktopApps`, `connectors`), which is published at `/automation/stats.json`. `portal.html` keeps `{{tokens}}` for those counts. The homepage labels the catalogue total and the Revit add-in count separately. When `stats.json` is missing or the group sum does not equal `products`, the assembler writes the hard-coded fallback (58 Revit add-ins, 3 suite homes, 1 utility, 2 desktop apps, 5 AI connectors, 69 products) and logs a warning. The published homepage is static HTML either way.

## Adding a Design project

`index.html` is the featured case study (the Vasant Kunj residence) and the project grid. It is published at `/design/`.

1. Create `projects/<slug>/index.html`. It is published at `/design/<slug>/`.
2. Copy the case-study block from `index.html` and fill in project, location, status, role, software, scope (modelling, BIM, renders), process images and outcome. State only what is true for that project, and say when images are visualisations.
3. Add a card to the project grid in `index.html` linking to `/design/<slug>/`.

`projects/slot-02/` and `projects/slot-03/` are empty placeholders kept in the repo and in the `/design/` project list, but hidden until Navneet supplies renders. They are not published, not added to the sitemap, and they stay `noindex`. The cards use `data-slot-href` so the unpublished HTML has no crawlable link. To show a slot: remove `hidden` from its card in `index.html` and set `publishEmptySlots` to `true` in `scripts/assemble-site.mjs` (that turns `data-slot-href` into `href` and publishes the page). Replace a slot only when he supplies a hero render, a brief, the scope, the software, process or before/after images, and an outcome. Do not invent a client name.

## Cathedral showcase (not published yet)

`projects/notre-dame/` and `projects/sagrada-familia/` are the modelling-study pages for slots 02 and 03, and `projects/showcase/` is the shared viewer they load (orbit, preset views, tour, section cut, exploded view, hotspots, parts list, clay and wireframe, a walk mode outside and inside, and an asset library where each element opens in its own viewer). Each page reads `model/model.json` for its words and `model/stats.json` for its numbers; everything else comes from the names in the GLB files (see `docs/blender-export.md`).

The models in the repo are generated stand-ins (`scripts/showcase/make-standin.mjs`), so the assembler keeps all three folders out of the site while `publishShowcase` is `false` in `scripts/assemble-site.mjs`. To publish, once the real models and renders are in and Navneet has said yes: replace the stand-in files, remove the stand-in notice and the `noindex` meta from both pages, set `publishShowcase` to `true` (which also adds both pages to the sitemap), and link the slot 02 and 03 cards in `index.html` to `/design/notre-dame/` and `/design/sagrada-familia/`.

To rebuild the stand-ins or optimise a real export (Node 22, from `scripts/showcase/` after `npm install`):

```sh
node build-standins.mjs
node optimise.mjs path/to/building.glb ../../projects/notre-dame/model --name building --lite
```

`optimise.mjs` keeps each `part_` and `asset_` node intact, draws repeated meshes as GPU instances inside their own part, compresses with meshopt (the decoder the site already loads) and writes a lighter `-lite` file for phones.

`privacy/index.html` is a draft notice for Navneet to review. It is published at `/privacy/`.
