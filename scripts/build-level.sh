#!/usr/bin/env bash
# Bake the chapter levels into public/3d/levels/<level>/.
#   scripts/build-level.sh building [more levels]
#   SAMPLES=192 SIZE=2048 scripts/build-level.sh building
set -euo pipefail
cd "$(dirname "$0")/.."
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
SAMPLES="${SAMPLES:-192}"
SIZE="${SIZE:-2048}"
WORK="${TMPDIR:-/tmp}/hypebreak-level"
for lv in "$@"; do
  out="$WORK/$lv"
  dst="public/3d/levels/$lv"
  rm -rf "$out"
  mkdir -p "$out" "$dst"
  "$BLENDER" -b --factory-startup --python scripts/blender/bake_level.py -- "$lv" "$out" "$SAMPLES" "$SIZE" 2>&1 | grep -E '^\[bake|Error|Traceback|line [0-9]+' || true
  [ -f "$out/level.glb" ] || { echo "bake failed for $lv" >&2; exit 1; }
  npx --yes @gltf-transform/cli@4.5.1 optimize "$out/level.glb" "$dst/level.glb" \
    --compress meshopt --simplify false --join false --join-named false --flatten false \
    --prune false --prune-attributes false --texture-compress false --instance false
  cwebp -quiet -q 84 -m 6 "$out/albedo.png" -o "$dst/albedo.webp"
  # lossy with sharp YUV: the light is smooth, and near-lossless at 2048 is 2.4 MB
  cwebp -quiet -q 92 -m 6 -sharp_yuv "$out/light.png" -o "$dst/light.webp"
  cp "$out/bake.json" "$dst/bake.json"
  du -h "$dst"/* | sed "s|^|  |"
done
