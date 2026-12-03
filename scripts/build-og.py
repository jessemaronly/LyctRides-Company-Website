#!/usr/bin/env python3
"""
Generate assets/brand/og-2026.jpg (1200x630) using headless Chrome + Playwright
for crisp SVG lockup and typography rendering.
"""
import os
import base64
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SVG_PATH = os.path.join(ROOT, "brand", "2026", "logo-svg", "中英上下组合-反白.svg")
OUT_PATH = os.path.join(ROOT, "assets", "brand", "og-2026.jpg")
os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)

svg_b64 = base64.b64encode(open(SVG_PATH, "rb").read()).decode("ascii")
albert_path = os.path.join(ROOT, "assets", "fonts", "albert-sans-400-latin-2026.woff2")
font_css = ""
if os.path.exists(albert_path):
    f_b64 = base64.b64encode(open(albert_path, "rb").read()).decode("ascii")
    font_css = f"""
    @font-face {{
      font-family: "Albert Sans";
      src: url("data:font/woff2;base64,{f_b64}") format("woff2");
      font-weight: 400;
      font-style: normal;
    }}
    """

html = f"""<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  {font_css}
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 1200px;
    height: 630px;
    background: radial-gradient(ellipse 65% 60% at 50% 48%, #071630 0%, #000A1E 75%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }}
  .lockup {{
    height: 230px;
    width: auto;
    display: block;
    margin-bottom: 44px;
  }}
  .tagline {{
    color: #AEB6C4;
    font-family: "Albert Sans", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", sans-serif;
    font-size: 26px;
    font-weight: 400;
    letter-spacing: 0.14em;
    line-height: 1.4;
    display: flex;
    align-items: center;
    gap: 28px;
  }}
  .tagline .cn {{
    letter-spacing: 0.30em;
    padding-left: 0.30em;
  }}
  .tagline .en {{
    letter-spacing: 0.06em;
  }}
</style>
</head>
<body>
  <img class="lockup" src="data:image/svg+xml;base64,{svg_b64}" alt="" />
  <div class="tagline">
    <span class="cn">始终如约</span>
    <span class="en">Always as Promised</span>
  </div>
</body>
</html>
"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", headless=True, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
    page.set_content(html, wait_until="load")
    page.wait_for_timeout(200)
    page.screenshot(path=OUT_PATH, type="jpeg", quality=90)
    browser.close()

print(f"Generated {OUT_PATH} ({os.path.getsize(OUT_PATH)} bytes)")
