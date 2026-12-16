#!/usr/bin/env bash
# Rebuild the 3D room assets under public/3d/<era>/ from the Blender scripts.
#   scripts/build-3d.sh [era ...]          (default: all four eras)
#   SAMPLES=256 SIZE=1024 scripts/build-3d.sh 2026
# Needs Blender 5.x (BLENDER=/path/to/blender), cwebp, and npx for @gltf-transform/cli.
set -euo pipefail
cd "$(dirname "$0")/.."

BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
SAMPLES="${SAMPLES:-256}"
SIZE="${SIZE:-1024}"
ERAS=("$@")
[ ${#ERAS[@]} -eq 0 ] && ERAS=(2026 2016 2008 1999)
WORK="${TMPDIR:-/tmp}/hypebreak-bake"

for era in "${ERAS[@]}"; do
  out="$WORK/$era"
  dst="public/3d/$era"
  rm -rf "$out"
  mkdir -p "$out" "$dst"
  "$BLENDER" -b --factory-startup --python scripts/blender/bake.py -- "$era" "$out" "$SAMPLES" "$SIZE" 2>&1 | grep -E '^\[bake|Error|Traceback' || true
  [ -f "$out/room.glb" ] || { echo "bake failed for $era" >&2; exit 1; }
  # meshopt geometry; keep named nodes apart (the runtime finds screens and props by name) and keep every UV set
  npx --yes @gltf-transform/cli@4.5.1 optimize "$out/room.glb" "$dst/room.glb" \
    --compress meshopt --simplify false --join false --join-named false --flatten false \
    --prune-attributes false --texture-compress false --instance false
  cwebp -quiet -q 86 -m 6 "$out/albedo.png" -o "$dst/albedo.webp"
  # the lightmap is smooth; near-lossless keeps the dark end from banding
  cwebp -quiet -near_lossless 60 -m 6 "$out/light.png" -o "$dst/light.webp"
  cp "$out/bake.json" "$dst/bake.json"
  du -h "$dst"/* | sed "s|^|  |"
done
