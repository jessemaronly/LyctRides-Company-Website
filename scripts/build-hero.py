#!/usr/bin/env python3
"""Build responsive homepage photographs from the approved sRGB master (Pillow with AVIF)."""
import argparse
import hashlib
import io
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
MASTER = ROOT / "brand/2026/photos/hero-guest-752c80b9.png"
OPTIONS = {
    "avif": {"quality": 53, "speed": 5, "subsampling": "4:2:0"},
    "webp": {"quality": 80, "method": 6},
    "jpg": {"quality": 84, "optimize": True, "progressive": True, "subsampling": "4:2:0"},
}
BASE_BUDGET_KIB = {"avif": 300, "webp": 300, "jpg": 450}


def widths(native_width, targets):
    return sorted({min(native_width, target) for target in targets})


def encode(image, extension, profile):
    # Scale the byte budget with the number of source pixels. No blur or enlargement.
    pixels = image.width * image.height
    budget = round(1024 * BASE_BUDGET_KIB[extension] * (pixels / (1966 * 1311)) ** 0.72)
    options = OPTIONS[extension].copy()
    highest = options.pop("quality")
    fmt = "JPEG" if extension == "jpg" else extension.upper()

    def at_quality(q):
        output = io.BytesIO()
        image.save(output, fmt, quality=q, icc_profile=profile, **options)
        return output.getvalue()

    best = at_quality(highest)
    if len(best) <= budget:
        return best
    low, high = 20, highest - 1
    while low <= high:
        q = (low + high) // 2
        candidate = at_quality(q)
        if len(candidate) <= budget:
            best, low = candidate, q + 1
        else:
            high = q - 1
    if len(best) > budget:
        raise ValueError(f"{image.size} {fmt} could not meet its {budget}-byte budget")
    return best


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=MASTER)
    parser.add_argument("--output", type=Path, default=ROOT / "assets/img")
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    revision = hashlib.sha256(args.source.read_bytes()).hexdigest()[:8]
    prefix = f"hero-guest-{revision}"
    with Image.open(args.source) as master:
        profile = master.info.get("icc_profile")
        image = master.convert("RGB")
    portrait_width = min(image.width, round(image.height * 896 / 1311))
    left = (image.width - portrait_width) // 2
    portrait = image.crop((left, 0, left + portrait_width, image.height))
    for suffix, art, targets in [
        ("", image, (1280, 1920, 2880, 3840)),
        ("-portrait", portrait, (560, 896, 1600)),
    ]:
        for width in widths(art.width, targets):
            height = round(art.height * width / art.width)
            variant = art if width == art.width else art.resize((width, height), Image.Resampling.LANCZOS)
            for ext in OPTIONS:
                filename = f"{prefix}{suffix}-{width}.{ext}"
                data = encode(variant, ext, profile)
                (args.output / filename).write_bytes(data)
                print(f"{filename}  {width}×{height}  {len(data):,} bytes", flush=True)


if __name__ == "__main__":
    main()
