#!/usr/bin/env bash
# Model the C3 vehicles in Blender and write public/3d/vehicles/vehicles.glb.
#   scripts/build-vehicles.sh
#   PREVIEW=.playwright-mcp/vehicles scripts/build-vehicles.sh   # also render Eevee previews there
set -euo pipefail
cd "$(dirname "$0")/.."
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
WORK="${TMPDIR:-/tmp}/hypebreak-vehicles"
dst="public/3d/vehicles"
rm -rf "$WORK"
mkdir -p "$WORK" "$dst"
"$BLENDER" -b --factory-startup --python scripts/blender/vehicles.py -- "$WORK" ${PREVIEW:+"$PREVIEW"} 2>&1 | grep -E '^\[vehicles|Error|Traceback|line [0-9]+' || true
[ -f "$WORK/vehicles.glb" ] || { echo "vehicle build failed" >&2; exit 1; }
npx --yes @gltf-transform/cli@4.5.1 optimize "$WORK/vehicles.glb" "$dst/vehicles.glb" \
  --compress meshopt --simplify false --join false --join-named false --flatten false \
  --prune false --palette false --texture-compress false --instance false
du -h "$dst/vehicles.glb" | sed "s|^|  |"
