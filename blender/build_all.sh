#!/usr/bin/env bash
# Regenerate every committed art asset. The game server has no build step,
# so the GLBs and PNGs this writes are what the site actually serves.
set -euo pipefail
cd "$(dirname "$0")/.."
blender -b -P blender/build_all.py
echo "assets ready"
find assets -type f -printf '%s\t%p\n' | sort -n
