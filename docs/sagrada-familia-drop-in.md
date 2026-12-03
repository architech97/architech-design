# Sagrada Família: putting the renders on the site

The page is ready to be made the moment the renders are in a folder. Nothing for Sagrada Família is published yet.

## What the Sagrada Família session has said (3 December 2026)

- 17 finished renders of the weathered model: 12 interior, 5 exterior, including aerial views over Barcelona.
- They are in `renders/aged_2026-12-03/final/` on the PC that runs that session.
- Label them as AI-finished renders of a 3D model, not photographs.
- Any view that shows the city carries "© OpenStreetMap contributors".
- Leave out the glass wall view (`d_glass`) for now.

## Steps

1. Copy the final renders, without `d_glass`, into one folder. Name the best exterior first (`01 …`), so it becomes the main picture.
2. `python scripts/add-project.py sagrada-familia "Sagrada Família" "<that folder>"`
3. In `projects/sagrada-familia/project.json`, give `hero` three views, as on Notre-Dame:

```json
"hero": {
  "image": "<best exterior>", "alt": "…", "label": "Exterior",
  "views": [
    { "image": "<best Barcelona aerial>", "alt": "…", "label": "Urban context", "to": "The city" },
    { "image": "<best nave view>", "alt": "…", "label": "Interior", "to": "Interior" }
  ]
}
```

4. Group the pictures into blocks headed "The city", "Exterior" and "Interior" (the `to` names above must match), and close-ups in a `grid`.
5. In `facts`, set "Status" to say every image is an AI-finished render of a 3D model, not a photograph. Add a `note` with "Map data © OpenStreetMap contributors" if any city view is shown.
6. Choose a `display.type` that differs from Notre-Dame's `walk`, such as `trio` or `wide`, and set `order` to place it among the other projects.
7. Preview with `--drafts`, then set `"draft": false`.
