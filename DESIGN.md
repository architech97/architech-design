# DESIGN.md: architechdesign.in

How this site should look, read and behave. Read it before changing any page, style or wording.
Every session that edits the site follows it: the main site, the project pages and the Automation pages.
The values below come from `chrome.css`, `portal.css` and `projects.css`. When they change, update this file in the same commit.

## 1. Visual theme and atmosphere

- **The portfolio of one architect, Navneet Singh, in New Delhi.** The site is not a company and not a shop.
- **Brand:** the ArchiTECH Design logo and name stay in the header, the footer and the walk titles. Page titles name the person: `<Project>, <kind> · Navneet Singh`.
- **Mood:** a quiet architectural monograph. Warm paper, dark ink, one brass accent, big serif headings and calm sans text. The renders and drawings carry the page. The interface steps back.
- **Rhythm:** light paper sections alternate with dark "night" sections, such as the hero, the About band and the tool showcases. A section is either light or dark, never a muddy mix.
- **The work comes first, the tools second.** The home page opens on design work and shows the tools after the projects and About.

## 2. Colour palette and roles

| Token | Value | Role |
|---|---|---|
| `--paper` | `#f3eee6` | Page background, text on dark |
| `--paper-2` | `#ebe4d8` | Quiet panels and alternate light sections |
| `--stone` | `#d9cdbd` | Rules and borders on light |
| `--ink` | `#2a2420` | Main text, solid buttons |
| `--ink-2` | `#5b514a` | Secondary text and lead paragraphs |
| `--taupe` / `--taupe-d` | `#6f5f57` / `#3b322d` | Muted UI on light / dark |
| `--night` | `#171311` | Dark section background |
| `--umber` | `#241e1a` | Cards on dark |
| `--on-dark` / `--on-dark-2` | `#f3eee6` / `#cfc5b8` | Text on dark / secondary text on dark |
| `--brass` | `#b98d5c` | The single accent: current-page underline, small marks |
| `--brass-ink` | `#795333` | Accent for text and hovers on light (passes contrast) |
| `--blue-ink` | `#315694` | Focus rings on light (`--focus`) |
| `--focus-dark` | `#c3d2f7` | Focus rings on dark |
| `--card` / `--card-edge` | `#f8f4ec` / `#e2d8ca` | Cotton card for drawings and small prints, with `--fibre` grain (home) |
| `--umber-2` / `--umber-3` / `--umber-rule` | `#2b241f` / `#4d4138` / `#5b4f46` | Tones of the night stages and their rules (home) |

Logo accent: gold `#A88752` on the main site and the design pages. Blue `#7B9BE6` on the Automation pages only. **The Automation logo stays blue. That is the user's decision.**

**Automation keeps its own cool-grey paper, and blue is its one accent.** Don't "fix" it to the warm palette or to brass. Its tokens live in `src/styles/blueprint.css` in the Automation repo:

| Token | Value | Role |
|---|---|---|
| paper | `#f5f5f1` | Page background |
| panel-2 | `#e9e9e3` | Panels |
| ink | `#151515` | Main text |
| text-2 | `#4a4a46` | Secondary text |
| muted | `#696963` | Muted text (AA on both papers) |
| `--redline` | `#7b9be6` | The single accent: current choice, ticks, highlights |
| focus | `#3f5fb8` / `#a9c1f5` | Focus rings on light / dark |

Rules:
- Use one accent only: brass on the main site and design pages, blue on Automation. The accent is never used for large fills. No new hues, gradients or bright colours.
- Text never sits under 4.5:1 contrast. On light, use `--brass-ink`, not `--brass`, for text. Text on a brass dot is `--night`.
- No pure white. Drawings and small prints sit on `--card`, the cotton card; marks over images use `--paper`.
- Colours live in tokens. A new colour gets a token in the stylesheet's `:root` first.

## 3. Typography rules

- **Headings:** Cormorant Garamond, weight 500, with negative tracking. Italic is used for the emphasised second phrase, as in "Thank you for looking. *Say hello.*"
  - Hero h1: `clamp(2.9rem, 5.9vw, 6.6rem) / .93`, `letter-spacing: -.035em`
  - Section h2: `clamp(2.5rem, 5.4vw, 5.2rem) / .98`, `letter-spacing: -.03em`
  - Use `text-wrap: balance` on headings.
- **Body:** Jost 300, `1.0625rem / 1.6` (Automation: Jost 400, with headings in Cormorant Garamond 500 as here). Lead paragraphs are `clamp(1.05rem, 1.3vw, 1.25rem)` in `--ink-2`, with a 34–52ch measure.
- **UI and labels:** Jost 500.
  - Navigation is 12px with light tracking (`.035em`), in sentence case.
  - Kickers and small labels are sentence case and untracked, set a step smaller in `--ink-2` (a wall label, from the Hallmark Atelier theme). No uppercase tracked labels. The header nav still carries `.035em` because `chrome.css` must match the Automation repo byte for byte; change both together.
- **Mono:** IBM Plex Mono, only for codes and figures inside drawings.
- Fonts are self-hosted (`/fonts/*.woff2`). Metric-matched fallbacks keep the layout still while they load. Don't add web-font services.

## 4. Component stylings

- **Header:** a floating rounded bar (radius 30px, or 26px on phones). It uses translucent paper with a backdrop blur.
  - Links: Home · Design · Automation | About · Contact.
  - A thin divider separates the site sections from the personal links.
  - The current page gets a 2px brass underline.
  - **No pill "Get in touch" button.** Contact is a plain link.
- **Buttons (`.cta`):**
  - Rectangular, square corners, at least 48px tall, `0 24px` padding, a 1px ink border and Jost 500 at 1rem.
  - Solid: ink fill and paper text; the hover turns it brass-ink.
  - Line: transparent; the hover fills it with ink.
  - Use one solid button per view at most.
- **Project cards:** a large image, then a serif title, then a small "kind, place" line. The whole card is the link, and secondary links like "Walk through it in 3D" sit under it.
- **Fact sheets** (`dl`): an ink rule opens the sheet, then a sentence-case `dt` in `--ink-2` (not brass), a serif `dd`, and stone hairlines between rows. Every list of rows (How I work, the About facts) opens on an ink rule the same way. Every project states its Status, including "Independent study, not a commission" where true. It also states "Every image is a visualisation, not a photograph."
- **Footer:**
  - A quiet contact block, `.ax-foot-lead.is-quiet`: a small "Contact" label, the email, then the phones.
  - Then columns for Pages, Tools I built and Follow.
  - Automation's footer is a big night bar with the same quiet wording ("Thank you for looking." / "Write to me any time."). It moves to `.is-quiet` once the shared `chrome.css` with that class is live.
  - The fine print names Navneet and labels AI finishing.
- **Back-to-top:** a square button, fixed bottom-right.
- **Drawings and prints:** a plan or drawing shown as a sheet sits on `--card` with the `--fibre` grain and a hairline frame inset 14px; a small source picture sits on a cotton mat (8px, 24px at the foot). From the Hallmark Atelier theme.
- **Line figures:** Hairline figures (`hairline-massing.js`, MIT) take the site's paper, ink, taupe and stone through `--hairline-*`. One per page at most, only where a drawing explains the page (the 404 massing model). Never beside a render.
- **Pressed state:** buttons move down 1px on press; links and chips dim to 80%.

## 5. Layout principles

- **Spacing:** every margin, padding and gap is a multiple of 4px (Unslop's spacing pass). **Scale:** `--s-1` 8 · `--s-2` 16 · `--s-3` 24 · `--s-4` 40 · `--s-5` 64 · `--s-6` 104 (64 on phones) · `--s-7` 168 px.
- **Gutter:** `--gut: clamp(16px, 3.6vw, 64px)`.
- **Content width:**
  - The home page uses up to 1520px (`--edge`).
  - Project pages use up to 1400px.
  - The header uses up to 1280px.
- **Home order:** hero (drawing/render slider) → Projects → About → the gargoyle story → Tools I've built → Revit add-ins → How I work → footer.
- **Project page order:** title and fact sheet → sections such as city, walk, architecture, façades, interior, details, model and model-to-image → "What is exact, and what is not" → next project.
- One scroll-linked motion per page at most (Home: the wall of add-ins). Project pictures do not drift on scroll.
- Use generous white space. Images go full-bleed or align to the grid, never floating at odd sizes.

## 6. Depth and elevation

- The design is flat. Depth comes from light and dark sections and from the renders, not from shadows.
- Shadows appear only on the floating header, the mobile menu and the turntable plinth, and are soft.
- Translucent surfaces use blur and saturation, and only in the chrome.
- Corners:
  - Content images and cards use square or 3px corners.
  - Only the chrome (header, menu, nav hovers) is rounded.

## 7. Do's and don'ts

**Do**
- Write in the first person, plainly and calmly: "I modelled…", "Thank you for looking. Write to me any time."
- Keep every section, tool, count and contact detail. **Change pages by rewording, reordering or restyling, never by removing**, unless the user asks for a cut.
- Label AI-enhanced images ("finished with AI") and keep "visualisation, not a photograph".
- Keep the OpenStreetMap (ODbL) credit wherever map data shows.
- Say each count once per page and keep counts consistent. Home counts come from the Automation build's `stats.json`.
- Give every image width, height, alt text and AVIF/WebP sources. Lazy-load images below the fold.

**Don't**
- Sales language: "Get in touch", "Let's talk", "I reply within one working day", "Ask for early access", "If your team needs someone…", "products".
- Name the AI or rendering tools behind an image in public text. Software lists in a project's "Software" or "Works in" field are fine.
- Show copyrighted reference material, such as the Sagrada Família foundation booklets.
- Publish the Vasant Kunj Interiors section without the user's clear yes.
- Add analytics or form services. The HOOK comments in `portal.html` say why.
- Use a second accent colour, rounded content cards, drop shadows on cards, or emoji.

## 8. Responsive behaviour

- Breakpoints in use:
  - Main site and project pages: 860px (grids collapse to one column) and the chrome's phone layout (header 64px tall, menu as a full dialog).
  - Automation: 900px (home grids and the closing drawing), 1000px (Revit add-in table to two columns) and 560px (table rows stack).
- Touch targets are at least 44px. Buttons in the home hero shrink type before they overflow.
- Walks need a phone held sideways. On a short landscape screen (`max-height: 560px`), the walk start screen fits above the fold.
- `prefers-reduced-motion` sets `--t-reveal`, `--t-scene` and `--t-ui` to 0, and every animation must use those tokens.
- Safari: lazy images inside `[hidden]` panels are woken by the IntersectionObserver in `projects.js`. Keep that pattern for new tabs.
- Check every change at about 390×844 (phone) and 1440×900 (desktop) before committing.

## 9. Agent prompt guide

- Design tools used on this site: the Hallmark Atelier theme lends material (cotton card, wall labels, ink rules) inside the brand above; Unslop's nine passes (by Damir Sokolovsky, CC BY 4.0, github.com/heydamir/unslop) are the polish check; Hairline draws line figures. Astryx and 21st.dev components are React and are not used here, because the site is plain HTML, CSS and JavaScript.

- "Build this section in the architechdesign.in style: paper background, Cormorant Garamond 500 heading with -.03em tracking, Jost 300 body in `--ink-2`, one square `.cta`, brass only for the active marker, generous `--s-5`/`--s-6` spacing."
- "Write the copy as Navneet in the first person: calm, specific and modest, with no sales lines. Name what was made and how, and label AI finishing."
- Before publishing:
  - Every push to `main` publishes the site and needs the user's go-ahead each time.
  - The Automation pages come from the separate repo `architech97/architech-plugins` (React/Vite). This repo pins it through `automation.ref`; `_automation` is only the CI checkout folder. Edit Automation there, then update `automation.ref` to the new full commit SHA.
  - Two sessions edit the site. Coordinate before editing the shared files (`chrome.css`, `portal.*`, `privacy/`, `404.html`).
