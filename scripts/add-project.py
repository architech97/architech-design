"""Start a new Design project from a folder of pictures.

  python scripts/add-project.py <slug> "<Title>" <folder with pictures>

Example:  python scripts/add-project.py lake-house "Lake house" "D:/Renders/Lake house"

Writes web-size copies to img/<slug>/ and a draft to projects/<slug>/project.json. The first picture by name is the main one.
The originals are not touched, and camera data is left out of the copies. Needs Pillow (pip install pillow).
Then fill in every "Fill in:" line and set "draft" to false. docs/design-projects.md describes the fields.
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

if len(sys.argv) != 4:
    sys.exit(__doc__)
slug, title, source = sys.argv[1], sys.argv[2], Path(sys.argv[3])
site = Path(__file__).resolve().parent.parent
if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug):
    sys.exit("The slug becomes the web address: use small letters, numbers and hyphens, such as lake-house.")
img, page = site / "img" / slug, site / "projects" / slug
if img.exists() or page.exists():
    sys.exit(f"{slug} already exists. Nothing was changed.")
files = sorted(f for f in source.iterdir() if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff")) if source.is_dir() else []
if not files:
    sys.exit(f"No pictures found in {source}")

names = {}
for f in files:
    name = re.sub(r"[^a-z0-9]+", "-", f.stem.lower()).strip("-") or "picture"
    while name in names:
        name += "-b"
    names[name] = f

img.mkdir(parents=True)
page.mkdir(parents=True)
for i, (name, f) in enumerate(names.items()):
    im = ImageOps.exif_transpose(Image.open(f)).convert("RGB")
    widths = [w for w in (800, 1600, 2400) if w < im.width] or [im.width]
    if widths[-1] < min(im.width, 2400):
        widths.append(im.width)
    for w in widths:
        im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(img / f"{name}-{w}.webp", quality=80, method=6)
    if i == 0:
        ImageOps.fit(im, (1200, 630), Image.LANCZOS).save(img / "share-1200x630.jpg", quality=86)
    print(f"{f.name}: {name}, {', '.join(map(str, widths))} px wide")

alt = "Fill in: one sentence that says what this picture shows"
first, *rest = names
(page / "project.json").write_text(json.dumps({
    "draft": True,
    "order": 1 + sum(1 for p in (site / "projects").iterdir() if p != page and p.is_dir()),
    "title": title,
    "place": "Fill in: city",
    "kind": "Fill in: for example Interior design, Built house, Competition entry",
    "summary": "Fill in: one or two sentences for the Design page",
    "hero": {"image": first, "alt": alt},
    "display": {"type": "wide"},
    "page": {
        "lead": "Fill in: one sentence under the title",
        "facts": [["Project", "Fill in: what it is"], ["Location", "Fill in: where"], ["Status", "Fill in: proposal, built or study"], ["My role", "Fill in: what you did"]],
        "blocks": [{"type": "pictures", "heading": "Fill in: heading", "items": [{"image": n, "alt": alt, "title": "Fill in: short title", "text": "Fill in: one sentence"} for n in rest]}] if rest else [],
    },
}, ensure_ascii=False, indent=2) + "\n", encoding="utf8", newline="\n")
print(f"\nDraft written: projects/{slug}/project.json")
