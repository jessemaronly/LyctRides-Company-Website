#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

./node_modules/.bin/tailwindcss \
  -c "$ROOT_DIR/tailwind.config.js" \
  -i "$ROOT_DIR/assets/tailwind.input.css" \
  -o "$ROOT_DIR/assets/tw.css" \
  --minify

echo "Built assets/tw.css ($(wc -c < "$ROOT_DIR/assets/tw.css") bytes)"
