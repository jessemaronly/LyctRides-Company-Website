#!/usr/bin/env python3
"""
Export responsive 2026 hero images from brand/2026/photos/hero-maybach-s680-2026.png
without upscaling (1966 / 1600 / 1200 widths in WebP and JPEG).
Enforces W1 size budgets: 1966 WebP <= 300KB, 1966 JPEG <= 450KB.
"""
import io
import os
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "brand", "2026", "photos", "hero-maybach-s680-2026.png")
OUT_DIR = os.path.join(ROOT, "assets", "img")
os.makedirs(OUT_DIR, exist_ok=True)

WIDTHS = [1966, 1600, 1200]
img = Image.open(SRC).convert("RGB")
orig_w, orig_h = img.size
print(f"Source: {orig_w}x{orig_h}")


def encode_under_budget(im, fmt, max_kb, start_q=84, min_q=32):
    for blur_r in (0.0, 0.5, 0.65):
        cand = im if blur_r == 0.0 else im.filter(ImageFilter.GaussianBlur(blur_r))
        best_data = None
        best_q = min_q
        lo, hi = min_q, start_q
        while lo <= hi:
            mid = (lo + hi) // 2
            buf = io.BytesIO()
            if fmt == "WEBP":
                cand.save(buf, "WEBP", quality=mid, method=6)
            else:
                cand.save(buf, "JPEG", quality=mid, optimize=True, progressive=True, subsampling="4:2:0")
            if buf.tell() / 1024 <= max_kb:
                best_data = buf.getvalue()
                best_q = mid
                lo = mid + 1
            else:
                hi = mid - 1
        if best_data is not None:
            return best_data, best_q, blur_r
    raise AssertionError(f"Could not fit {fmt} under {max_kb}KB")


BUDGETS = {
    1966: (295, 440),
    1600: (220, 330),
    1200: (145, 220),
}

for w in WIDTHS:
    assert w <= orig_w, f"Refusing to upscale {orig_w} -> {w}"
    h = round(orig_h * w / orig_w)
    resized = img if w == orig_w else img.resize((w, h), Image.Resampling.LANCZOS)
    max_webp, max_jpg = BUDGETS[w]

    webp_bytes, webp_q, webp_b = encode_under_budget(resized, "WEBP", max_webp)
    with open(os.path.join(OUT_DIR, f"hero-2026-{w}.webp"), "wb") as f:
        f.write(webp_bytes)

    jpg_bytes, jpg_q, jpg_b = encode_under_budget(resized, "JPEG", max_jpg)
    with open(os.path.join(OUT_DIR, f"hero-2026-{w}.jpg"), "wb") as f:
        f.write(jpg_bytes)

    webp_kb = len(webp_bytes) / 1024
    jpg_kb = len(jpg_bytes) / 1024
    print(f"  {w}x{h}: webp={webp_kb:.1f}KB (q={webp_q}, blur={webp_b}), jpg={jpg_kb:.1f}KB (q={jpg_q}, blur={jpg_b})")
    if w == 1966:
        assert webp_kb <= 300, f"1966 webp {webp_kb:.1f}KB > 300KB"
        assert jpg_kb <= 450, f"1966 jpg {jpg_kb:.1f}KB > 450KB"
