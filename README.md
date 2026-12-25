<!-- architech-readme-brand -->
<p align="center"><a href="https://architechdesign.in/"><img src=".github/architech-brand/architech-brass.png" alt="ArchiTECH Design" width="146"></a><br><a href="https://architechdesign.in/">architechdesign.in</a></p>
<!-- /architech-readme-brand -->

# ArchiTECH website

[architechdesign.in](https://architechdesign.in/) is the shared entry to [ArchiTECH Design](https://architechdesign.in/design/) and [ArchiTECH Automation](https://architechdesign.in/automation/).

<!-- architech-docs-motion:v1 -->
<p align="center"><img src=".github/architech-brand/readme-motion.svg" width="840" alt="Design in context. Start with the work, then explore the individual design projects. Browse, Explore, Review."></p>

Start with the work, then explore the individual design projects.

<details>
<summary><b>Explore this project</b></summary>

**Browse → Explore → Review**

- [Design projects](#design-projects)

</details>
<!-- /architech-docs-motion:v1 -->

- `portal.html` and `portal.css` make up the homepage. Legacy Design section links open the corresponding section under `/design/`.
- `projects/vasant-kunj/index.html` is the residence presentation. It is based on the selected `hesa-residence` site at commit `a60f9f3ec8c14638a2de2cce24642770db7e129d` of `architech97/architech-portfolio`. It uses Three.js, GSAP and Lenis from jsDelivr.
- `automation.ref` pins the public [Automation repository](https://github.com/architech97/architech-plugins). To publish a newer revision, update the pin to its full commit SHA.

GitHub Actions builds Automation with `BASE=/automation/` and assembles both divisions for GitHub Pages. For a local preview, build Automation with the same base, then run:

```sh
node scripts/assemble-site.mjs ../architech-plugins/dist _site
```

Serve `_site` at the root of a static HTTP server. Use a fresh output directory for each assembly.

Home's product counts are filled at assembly from the Automation build's `stats.json` (`products`, `revitTools`, `suiteHomes`, `utilities`, `desktopApps`, `connectors`), which is published at `/automation/stats.json`. `portal.html` keeps `{{tokens}}` for those counts. The homepage labels the catalogue total and the Revit add-in count separately. When `stats.json` is missing or the group sum does not equal `products`, the assembler writes the hard-coded fallback (58 Revit add-ins, 3 suite homes, 1 utility, 2 desktop apps, 5 AI connectors, 69 products) and logs a warning. The published homepage is static HTML either way.

## Design projects

`/design/` and every project page are built from the folders in `projects/`. [docs/design-projects.md](docs/design-projects.md) explains how to add a project and choose how it is shown. `projects/vasant-kunj/` has a hand-made page; links to its sections from when it lived at `/design/` are redirected.

`privacy/index.html` is a draft notice for Navneet to review. It is published at `/privacy/`.

`vasant-kunj-3d/` is a dedicated interactive 3D showcase of the Vasant Kunj Residence. It is published at `/vasant-kunj-3d/` and does not replace the project page at `/design/vasant-kunj/`.
