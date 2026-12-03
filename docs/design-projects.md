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

`order` sets the sequence, lowest first. When the first project is a `walk`, its main picture opens the page across the full width. The picture on the Design half of Home is set by hand in `portal.html`. When the page grows long, set older projects to `card`.

For a `walk`, `x` and `y` are the share of the plan picture from the left and the top (0 to 1) on `<plan>-wide.webp`, and `facing` is the direction of view in degrees clockwise from the right. `<plan>-tall.webp` is the same picture turned 90° to the left. `ratio` is width divided by height of the wide one.

## The opening picture of a project page

`hero` is the main picture. To open the page with three views, for example the building in its city, outside and inside, give `hero` a `label` and add `views` with exactly two more pictures, each with `image`, `alt` and `label`. `to` is optional: the heading of a section on the page, which the picture then links to.

```json
"hero": {
  "image": "south-west", "alt": "…", "label": "Exterior",
  "views": [
    { "image": "island", "alt": "…", "label": "Urban context", "to": "The place" },
    { "image": "nave", "alt": "…", "label": "Interior", "to": "Interior" }
  ]
}
```

The main picture stays large on the left; the two others stand on the right, or below on phones. The main picture alone is still used on the Design page, the next-project link and the share image.

Every section with a heading gets an id from it, so `/design/notre-dame/#interior` opens at "Interior".

## What a project page can contain

`page.blocks`, in any order and number:

| Block | Content |
|---|---|
| `pictures` | Large pictures with title and text. `"half": true` puts two side by side |
| `grid` | Three in a row, for close-ups |
| `steps` | Numbered stages, such as drawing, model, finished image |
| `compare` | `before` and `after` with a slider, each with a `label`. Same camera |
| `walk` | The plan walk, inside the page |
| `text` | `paragraphs` |

`theme` gives the page its own colours: `{"background": "#1d2422", "text": "#eef0ea", "accent": "#c9a36a"}`. Check that the text is easy to read.

## A fully hand-made page

Put an `index.html` in the project folder and it is used as it is, like the Vasant Kunj residence with its 3D model. It must load `/next-project.css` and contain the line `{{nextProject}}` where the link to the next project belongs. `project.json` then needs no `page`.
