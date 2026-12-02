# Exporting a cathedral model for the website

These steps turn a finished Blender model into the files the showcase viewer on architechdesign.in loads. They are written so they can be pasted into the Blender sessions that built the models. Nothing here changes the model itself: work on a copy of the .blend saved as `<name>-web.blend`.

If a model was built in software other than Blender, say which and these steps will be adapted.

The .blend file never goes online. Only the exported .glb files are used, and they are optimised again before publishing.

## What to send back

Save these to one Google Drive folder per building and share the folder:

| File | What it holds |
|---|---|
| `building.glb` | The whole building outside and in, except the furnished interior zone |
| `zone-interior.glb` | The interior furnishings and fine interior detail (loaded only when a visitor walks in) |
| `assets/<name>.glb` | One file per element in the asset library (8 to 12 per building) |
| A short list | Each asset's name, one line about it, and whether you modelled it or it came from somewhere else (with the licence) |

## 1. Set up the copy

1. Blender 4.2 or later (needed for step 6).
2. Scene units: Metric, Unit Scale 1.0, so 1 Blender unit = 1 metre.
3. Select everything, then Object > Apply > All Transforms. Repeat after any later scaling.
4. Names may use only letters, digits and underscores: no spaces, dots or hyphens. Do not end a name with a number (`Pinnacle_2` would be read as a copy of `Pinnacle`).

## 2. Group the building into parts

The exploded view and the Parts list work on parts.

1. For each major part, add an Empty (Add > Empty > Plain Axes) at the part's centre and name it `part_<Name>`, for example `part_West_Front`, `part_Nave_Walls`, `part_Vaults`, `part_Roof_And_Spire`, `part_Flying_Buttresses`.
2. Parent every object of that part to its Empty (select the objects, then the Empty last, Ctrl+P > Object).
3. Aim for 6 to 10 parts. Everything visible should sit under some part.
4. Optional element notes: on any object or Empty, Object Properties > Custom Properties, add text properties `category`, `material` and `note`. They appear on the card a visitor sees when they tap that element.

## 3. Make each library asset once and place it as instances

1. Put each asset in its own collection named `asset_<Name>`, for example `asset_Rose_Window`, `asset_Gargoyle`, `asset_Pinnacle`.
2. Inside it, set the origin at the asset's base (or centre for a window), apply transforms, keep real-world scale.
3. Exclude these source collections from the view layer (untick the checkbox in the Outliner) so they do not export twice.
4. In the building, place the asset with Add > Collection Instance > `asset_<Name>`. Blender names the instance `asset_<Name>`, then `asset_<Name>.001` and so on: keep those names. Parent each instance to its part Empty.
5. Repeated elements (pinnacles, statues, piers, pews) should all be instances like this. The website draws them as GPU instances, which is what keeps a cathedral light enough for a phone.

## 4. Hotspots, views and the walkthrough

1. Hotspots: an Empty named `hs_<id>` where the numbered dot should sit, for example `hs_rose_window`. Use lower case and underscores.
2. Preset views: a camera named `view_<id>` for each view, for example `view_west`, `view_aerial`, `view_nave`. Render each final shot from one of these cameras, so the viewer can fly to the same spot and compare model and render.
3. Walkthrough stations: Empties at floor level named `walk_01_<Name>`, `walk_02_<Name>` and so on, in the order of the guided walk. Place them so a straight line from one to the next passes through doorways, not walls: start outside, then the square, the main door, the nave, the crossing, the choir or apse.
4. Collision: two simple meshes in their own collection.
   - `walk_floor`: the walkable ground, outside and inside, as a few large flat faces (steps can be ramps).
   - `walk_walls`: low boxes (about 3 m tall) around the outer walls, each pier or column, and the tower bases, with gaps at the doors.
   They are hidden on the website; keep them simple (a few hundred faces).

## 5. Split off the interior zone

1. Move furnishings and fine interior detail (pews, chairs, screens, altar, interior-only ornament) into a collection named `ZONE_Interior`, under its own Empty named `part_Furnishings`.
2. Keep the interior architecture (piers, vaults, inner wall faces) in `building.glb`, so the section cut always shows it.

## 6. Export

File > Export > glTF 2.0 (.glb), with these settings:

- Format: glTF Binary (.glb)
- Include: Cameras on, Custom Properties on, Punctual Lights off. Limit to: leave Selected Objects off.
- Transform: +Y Up on
- Data > Mesh: Apply Modifiers on, UVs on, Normals on, Vertex Colors off unless used
- Data > Material: Export; Images: Automatic
- Compression: off (the website's own script compresses)
- Animation: off, unless you made a camera path for the walk

Then:

1. `building.glb`: untick `ZONE_Interior` and the `asset_` source collections in the Outliner, export.
2. `zone-interior.glb`: with only `ZONE_Interior` ticked, export with Limit to > Visible Objects on.
3. Assets: for each `asset_<Name>` collection, Collection Properties > Exporters > Add > glTF 2.0, file `assets/<name>.glb` (lower case with hyphens, for example `assets/rose-window.glb`), same settings as above. Then File > Export All Collections writes them all at once.

Check: open a new empty Blender file and import each .glb (File > Import > glTF 2.0). Every part, asset instance, hotspot, camera and walk station should be there with its name. If any asset instance is missing, tick its source collection back on, export again, and say so when you send the files.

Textures: 2K is enough for the website (the phone version drops to 1K automatically). Bigger textures only make the download slower.

## 7. What happens next (on the website side)

The website's `scripts/showcase/optimise.mjs` takes each file, merges identical meshes, draws repeats as GPU instances inside their parts, compresses geometry and textures, and writes a desktop file and a lighter phone file. Its output gives the triangle counts and sizes shown on the page. Nothing goes live until you say yes.

## Checklist

- [ ] Copy saved as `<name>-web.blend`; units in metres; transforms applied
- [ ] Every visible object under a `part_` Empty
- [ ] Library assets as `asset_` collections, placed as collection instances
- [ ] `hs_` Empties, `view_` cameras, `walk_NN_` Empties
- [ ] `walk_floor` and `walk_walls` meshes
- [ ] Interior furnishings in `ZONE_Interior`
- [ ] `building.glb`, `zone-interior.glb` and `assets/*.glb` exported and in Drive
- [ ] Asset list with source and licence for anything not modelled by you
