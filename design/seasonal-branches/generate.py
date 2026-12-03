"""Extract the five canonical branches without drawing vegetation or changing its scale."""

import hashlib
import json
from pathlib import Path
import platform
import re
import subprocess

from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageOps, __version__, features


HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
SOURCE = ROOT / "src/assets/watercolor"
OUTPUT = HERE / "candidates"
CANVAS = (1536, 1024)
TREE = "tree-base.webp"
FOLIAGE = {
    "spring": ("springFoliage", "spring-foliage-v2.webp"),
    "summer": ("summerFoliage", "summer-foliage.webp"),
    "autumn": ("autumnFoliage", "autumn-foliage-v2.webp"),
    "winter": ("winterFoliage", "winter-foliage-snapped-12-crown-v2.webp"),
}
FEATHER = {"wood": 1.5, "foliage": 16}
DEBRIS_FEATHER = 6


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def validate_registration(extractions):
    """Stop if the approved sources, the identity transforms or the anchors change."""
    config = (ROOT / "src/data/watercolor.ts").read_text(encoding="utf-8")
    imports = {"tree": TREE}
    imports.update(
        (("winterCrownV2" if season == "winter" else symbol), name)
        for season, (symbol, name) in FOLIAGE.items()
    )
    for symbol, name in imports.items():
        assert f"import {symbol} from '../assets/watercolor/{name}?url'" in config, name
    assert "const winterFoliageVariant = 'snapped12-crown-v2'" in config
    assert re.search(
        r"winterFoliageVariant === 'snapped12-crown-v2'\s*\? winterCrownV2", config
    )
    assert "function layer(id: LayerId, src: string, x = 0, y = 0, scale = 1)" in config
    for symbol, _ in FOLIAGE.values():
        assert f"layer('foliage', {symbol})" in config, symbol
    for section, geometry in extractions.items():
        x, y = geometry["anchor"]
        assert re.search(rf"id: '{section}', .*x: {x}, y: {y} \}}", config), section


def read_source(name):
    with Image.open(SOURCE / name) as image:
        assert image.size == CANVAS and image.mode == "RGBA", name
        return image.copy()


def polygon_mask(vertices, feather):
    mask = Image.new("L", CANVAS)
    ImageDraw.Draw(mask).polygon([tuple(vertex) for vertex in vertices], fill=255)
    return mask.filter(ImageFilter.GaussianBlur(feather))


def isolate(image, mask, crop):
    layer = image.crop(crop)
    layer.putalpha(ImageChops.multiply(layer.getchannel("A"), mask.crop(crop)))
    return Image.alpha_composite(Image.new("RGBA", layer.size), layer)


def clear_debris(mask, boxes):
    if not boxes:
        return mask
    debris = Image.new("L", CANVAS)
    draw = ImageDraw.Draw(debris)
    for box in boxes:
        draw.ellipse(tuple(box), fill=255)
    softened = debris.filter(ImageFilter.GaussianBlur(DEBRIS_FEATHER))
    return ImageChops.multiply(mask, ImageOps.invert(softened))


def file_record(path):
    data = path.read_bytes()
    return {"bytes": len(data), "sha256": sha256(data)}


def generate():
    extractions = json.loads((HERE / "extractions.json").read_text(encoding="utf-8"))
    validate_registration(extractions)
    sources = {name: read_source(name) for name in [TREE, *(name for _, name in FOLIAGE.values())]}
    prettier = ["bun", str(ROOT / "node_modules/prettier/bin/prettier.cjs")]
    OUTPUT.mkdir(exist_ok=True)
    totals = dict.fromkeys(FOLIAGE, 0)
    branches = {}

    for section, geometry in extractions.items():
        crop = tuple(geometry["crop"])
        masks = {layer: polygon_mask(geometry[layer], radius) for layer, radius in FEATHER.items()}
        wood = isolate(sources[TREE], masks["wood"], crop)
        base = ImageOps.mirror(wood)
        edge_x = 0 if geometry["side"] == "left" else base.width - 1
        alpha = base.getchannel("A")
        entry = [y for y in range(base.height) if alpha.getpixel((edge_x, y)) >= 128]
        assert entry, f"{section}: wood must reach the margin"
        records = {}
        for season, (_, name) in FOLIAGE.items():
            foliage_mask = clear_debris(masks["foliage"], geometry.get("debris", {}).get(season, []))
            foliage = isolate(sources[name], foliage_mask, crop)
            branch = ImageOps.mirror(Image.alpha_composite(wood, foliage))
            path = OUTPUT / f"{section}-{season}.webp"
            branch.save(path, lossless=True, method=6)
            with Image.open(path) as encoded:
                assert encoded.mode == "RGBA" and encoded.size == base.size
                # WebP may discard invisible RGB. Compare the visible image and alpha.
                decoded = Image.alpha_composite(Image.new("RGBA", base.size), encoded)
                assert decoded.tobytes() == branch.tobytes(), path
            records[season] = {
                "file": path.name,
                **file_record(path),
                "foliageMaskSha256": sha256(foliage_mask.crop(crop).tobytes()),
            }
            totals[season] += records[season]["bytes"]
        branches[section] = {
            "geometry": geometry,
            "dimensions": list(base.size),
            "horizontalMirror": True,
            "woodEntryPixel": [edge_x, (entry[0] + entry[-1]) // 2],
            "woodEntryAlpha128Span": [entry[0], entry[-1]],
            "woodRgbaSha256": sha256(base.tobytes()),
            "maskSha256": {layer: sha256(mask.crop(crop).tobytes()) for layer, mask in masks.items()},
            "variants": records,
        }

    manifest = {
        "tools": {
            "python": platform.python_version(),
            "pillow": __version__,
            "libwebp": features.version("webp"),
            "bun": subprocess.check_output(["bun", "--version"], text=True).strip(),
            "prettier": subprocess.check_output([*prettier, "--version"], text=True).strip(),
        },
        "canonicalCanvas": list(CANVAS),
        "sources": {
            name: {
                "file": (SOURCE / name).relative_to(ROOT).as_posix(),
                "transform": {"x": 0, "y": 0, "scale": 1},
                **file_record(SOURCE / name),
            }
            for name in sources
        },
        "maskFeatherRadiusPx": {**FEATHER, "debris": DEBRIS_FEATHER},
        "webp": {"lossless": True, "method": 6},
        "branches": branches,
        "bytesBySeason": totals,
        "totalBytes": sum(totals.values()),
    }
    # Emit the same canonical JSON that the repository's format check expects.
    formatted = subprocess.run(
        [
            *prettier,
            "--no-config",
            "--print-width", "100",
            "--stdin-filepath", str(HERE / "manifest.json"),
        ],
        cwd=ROOT,
        input=json.dumps(manifest).encode(),
        stdout=subprocess.PIPE,
        check=True,
    )
    (HERE / "manifest.json").write_bytes(formatted.stdout)
    print(f"{len(branches) * len(FOLIAGE)} WebP | {sum(totals.values()):,} bytes | {totals}")


if __name__ == "__main__":
    generate()
