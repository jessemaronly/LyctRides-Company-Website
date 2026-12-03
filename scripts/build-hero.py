#!/usr/bin/env python3
"""Build responsive homepage photographs from the approved sRGB master (Pillow with AVIF)."""
import argparse
import hashlib
import io
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MASTER = ROOT / "brand/2026/photos/hero-guest-53ce19a5.png"
# Bump when encoder settings or crops change; the CDN caches these filenames.
EXPORT_VERSION = "sr1"
OPTIONS = {
    "avif": {"quality": 66, "speed": 5, "subsampling": "4:4:4"},
    "webp": {"quality": 85, "method": 6},
    "jpg": {"quality": 88, "optimize": True, "progressive": True, "subsampling": "4:4:4"},
}


def widths(native_width, targets):
    return sorted({min(native_width, target) for target in targets})


def encode(image, extension, profile, portrait):
    options = OPTIONS[extension].copy()
    fmt = "JPEG" if extension == "jpg" else extension.upper()
    if extension == "avif" and portrait:
        # Higher-density phones display more encoded pixels in the same space.
        options.update(quality=45 if image.width >= 1170 else 55, speed=1, subsampling="4:2:0")
    output = io.BytesIO()
    image.save(output, fmt, icc_profile=profile, **options)
    return output.getvalue()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=MASTER)
    parser.add_argument("--output", type=Path, default=ROOT / "assets/img")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    revision = hashlib.sha256(args.source.read_bytes()).hexdigest()[:8]
    prefix = f"hero-guest-{revision}-{EXPORT_VERSION}"
    with Image.open(args.source) as master:
        profile = master.info.get("icc_profile")
        image = master.convert("RGB")
    portrait_width = min(image.width, round(image.height * 896 / 1311))
    left = (image.width - portrait_width) // 2
    portrait = image.crop((left, 0, left + portrait_width, image.height))
    for suffix, art, targets in [
        ("", image, (1280, 1920, 2880, 3840)),
        ("-portrait", portrait, (560, 896, 1170, 1440)),
    ]:
        for width in widths(art.width, targets):
            height = round(art.height * width / art.width)
            variant = art if width == art.width else art.resize((width, height), Image.Resampling.LANCZOS)
            for ext in OPTIONS:
                filename = f"{prefix}{suffix}-{width}.{ext}"
                data = encode(variant, ext, profile, portrait=bool(suffix))
                (args.output / filename).write_bytes(data)
                print(f"{filename}  {width}×{height}  {len(data):,} bytes", flush=True)


if __name__ == "__main__":
    main()
