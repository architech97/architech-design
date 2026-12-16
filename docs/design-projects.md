# Design projects

`/design/` lists every project. Each one opens on its own page, `/design/<slug>/`. Both are built from `projects/<slug>/project.json` and the pictures in `img/<slug>/`. Nothing else needs editing: the list, the next-project links and the sitemap follow.

## Add a project

1. Put the finished pictures in one folder, the main one first by name (`01 front.jpg`, `02 garden.jpg`).
2. Run `python scripts/add-project.py lake-house "Lake house" "D:/Renders/Lake house"`. It makes the web sizes and a draft.
3. Open `projects/lake-house/project.json` and replace every `Fill in:` line. State only what is true for the project.
4. Choose how it is shown (below).
5. Preview with drafts: `node scripts/assemble-site.mjs ../architech-plugins/dist _site --drafts`, then serve `_site`.
6. Set `"draft": false`. The project goes live with the next push to `main`.

A draft is never published. The build stops, and names the file, if a picture is missing, has no description (`alt`), or a `Fill in:` line is left.

## How a project is shown on the Design page

`display.type` decides. Give neighbouring projects different types.

| Type | What visitors see | Needs | Good for |
|---|---|---|---|
| `dusk` | Full-width picture; evening falls while scrolling | `day` and `night`: two pictures from exactly the same camera | Houses, façades |
| `walk` | Large view beside the plan; visitors choose where to stand | `plan` and `stops` (see Notre-Dame) | Large interiors, campuses |
| `wide` | One large picture, words below | Only `hero` | Landscape, one strong image |
| `trio` | One upright picture and two smaller ones | `pictures`: exactly three | Interiors, details |
| `card` | Small card under "More projects" | Only `hero` | Older or smaller projects |

If a project contains real photographs, add `"photographs": true`, so the line at the foot of the Design page stays true, and say on its page which pictures are visualisations.

`order` sets the sequence, lowest first. When the first project is a `walk`, its main picture opens the page across the full width. Home shows the first six projects; `"home"` in `project.json` names another picture than the main one for it. When the page grows long, set older projects to `card`.

For a `walk`, `x` and `y` are the share of the plan picture from the left and the top (0 to 1) on `<plan>-wide.webp`, and `facing` is the direction of view in degrees clockwise from the right. `<plan>-tall.webp` is the same picture turned 90° to the left. `ratio` is width divided by height of the wide one.

## The opening picture of a project page

To open the page with the title in the sky, behind the building, give `hero` a `front`: `image` (the building without its sky, cut from the same picture), `x` and `width` (where it was cut, as shares of the width, from the top edge) and `lines` (the title in its lines). `views` are then two small links to chapters. The sky must be dark enough for white letters. Notre-Dame uses this; its pictures come from `opening()` in `scripts/web_page.py` of that project.

`hero` is the main picture. To open the page with three views, for example the building in its city, outside and inside, give `hero` a `label` and add `views` with exactly two more pictures, each with `image`, `alt` and `label`. `to` is optional: the chapter name (`nav`) or heading of a section on the page, which the picture then links to.

```json
"hero": {
  "image": "south-west", "alt": "…", "label": "Exterior",
  "views": [
    { "image": "island", "alt": "…", "label": "Urban context", "to": "City" },
    { "image": "nave", "alt": "…", "label": "Interior", "to": "Interior" }
  ]
}
```

The main picture stays large on the left; the two others stand on the right, or below on phones. The main picture alone is still used on the Design page, the next-project link and the share image.

Every chapter gets an id from its `nav` name, and every other section from its heading, so `/design/notre-dame/#interior` opens at the chapter "Interior".

## What a project page can contain

`page.blocks`, in any order and number:

| Block | Content |
|---|---|
| `pictures` | Large pictures with title and text. `"half": true` puts two side by side |
| `grid` | Three in a row, for close-ups. `"mosaic": true` sets them close together with the names on the pictures; items with `"big": true` are twice as large |
| `steps` | Numbered stages, such as drawing, model, finished image |
| `compare` | `before` and `after` with a slider, each with a `label`. Same camera. Or `pairs`: a list of `{ before, after, title, text }`, shown two side by side |
| `spots` | A picture with numbered points that open a card. `views`: a list of `{ label, image, alt, ratio: [w, h], dots, points }`; each point is `{ x, y, title, text }` with `x` and `y` as the share of the picture from the left and the top, and may add `link: { url, label }` and a small `image` with `alt`. `"drawing": true` for a drawing on white, `"dots": true` shows plain dots instead of numbers. Several views get name buttons |
| `walk` | The plan walk, inside the page. `"upright": true` for 4:5 views beside a larger plan, `"frame": [3, 2]` for another picture format |
| `switch` | One picture at a time, chosen by name: drawings, or the stages of one view. `sets`, each with `ratio`, `items` (`image`, `label`, `alt`) and, if wanted, `title`, `text`, `"half": true`, `"drawing": true` (drawings on white paper take the page colour) |
| `rise` | A building that grows while the visitor scrolls: `image` and `frames`, pictures `<image>-00-<width>.webp` and on in the two `widths`, drawn on `#14110f`. `stages` are the dates (`from` is the share of the scroll), `tops` gives the highest point of each frame as metres, x and y (0 to 1). Full width, dark |
| `apart` | A building whose parts lift off one another, by themselves once and then with a slider: `image`, `frames` and two `widths` (`<image>-<nn>-<width>.webp`, from whole to apart), `title`, `text`, `alt`, `parts` (`label`, `text`, `x` and `y` in per cent on the last picture, `"lost": true` for those that stay clear when the button is pressed) and `lost`, the last picture with only those parts in colour |
| `turn` | A model to turn by dragging: `image` and `frames`, pictures `<image>-00.webp` and on, one full turn. `beside` puts a picture next to it |
| `layers` | One view built up step by step beside a list: `items` with `image`, `label`, `text`, `alt`, all from one camera. It builds up by itself once, when it comes into view |
| `cut` | A long section over its plan with a line to pull and a list of places to jump to, and the cross-section at the line. `section`, `plan` (both as wide as each other, same scale), `across` and `frames` (pictures `<across>-00.webp` and on), `from` and `to` (where the first and last cut lie, as shares of the section's width), `start`, `acrossAlt`, and `places` with `frame`, `label`, `text` |
| `marks` | Drawings with marked places; each mark shows its picture. `ratio` of the frame, and `sheets` with `label`, `image`, `alt`, `ratio` and `spots` (`x`, `y` from 0 to 1 on the drawing, `image`, `title`, `text`, `alt`, and if wanted `label` and `facing` in degrees). `"wide": true` puts the picture under the drawing |
| `text` | `paragraphs`; optional `links` (a short reading sequence of `{ label, url, text }`) and `link: { label, url }` for an optional final action. Destinations stay on the current project |
| `enter` | One picture and `text` that lead to the project's 3D page (below) |
| | `"film": "walk"` on an `enter` block plays `/img/<slug>/walk.mp4` (silent, short) over its picture while it is on screen |

On a long page, `"nav": "Architecture"` makes a block a chapter: its name appears in a row of links under the facts. `"sub": true` gives a block a smaller heading, for parts of a chapter. `intro` is a short paragraph under the heading.

`theme` gives the page its own colours: `{"background": "#1d2422", "text": "#eef0ea", "accent": "#c9a36a"}`. Check that the text is easy to read.

## A 3D page inside a project

Put the page in its own folder, such as `projects/notre-dame/walk/`, and add `"enter": {"path": "walk/", "label": "Walk through it in 3D"}`. The link then appears on Home, on the Design page and at the top of the project page, and the page joins the sitemap. The links show on every screen, so the page must work with a mouse and with fingers. The Notre-Dame walk turns on its side on a phone and has a stick and buttons there. The Notre-Dame walk is built from the model outside this repository; its files here are the finished result.

## A fully hand-made page

Put an `index.html` in the project folder and it is used as it is, like the Vasant Kunj residence with its 3D model. It must load `/next-project.css` and contain the line `{{nextProject}}` where the link to the next project belongs. `project.json` then needs no `page`.

### Reading guides and precise destinations

A `text` block can introduce a long case study with `links` to its existing drawing, model and comparison chapters. Use one concise guide per case study; keep the images and disclosures in their original chapters. A `grid` item or a `compare.pairs` entry may supply `anchor`, a unique lowercase hyphenated id, so a guide can reach a particular detail or comparison. Anchors must be unique across the page. Use `#anchor` locally, and only the project's own path for a walk link. Preserve same-camera comparisons: a plan or section is a locator, not an interchangeable perspective frame. Check the actual source images before describing a pair as matched.
