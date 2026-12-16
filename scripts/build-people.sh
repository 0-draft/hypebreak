#!/usr/bin/env bash
# Build the rigged people into public/3d/people/people.glb.
#   scripts/build-people.sh                       # CC0 Quaternius bodies re-skinned onto our rig (default)
#   PEOPLE_SRC= scripts/build-people.sh           # the code-built metaball bodies instead (no download)
#   PREVIEW=dir scripts/build-people.sh           # also render preview PNGs into dir
# Sources and licence: public/3d/people/LICENSE.md. The packs are downloaded to $TMPDIR, never committed.
set -euo pipefail
cd "$(dirname "$0")/.."
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
WORK="${TMPDIR:-/tmp}/hypebreak-people"
dst="public/3d/people"
mkdir -p "$WORK" "$dst"
if [ -z "${PEOPLE_SRC+x}" ]; then
  PEOPLE_SRC="$WORK/cc0"
  mkdir -p "$PEOPLE_SRC"
  # Quaternius, Ultimate Animated Character Pack (CC0), via poly.pizza
  while read -r name url; do
    [ -s "$PEOPLE_SRC/$name.glb" ] || curl -fsSL -o "$PEOPLE_SRC/$name.glb" "$url"
  done <<'URLS'
worker https://static.poly.pizza/3a5f3056-ffe6-42eb-bd52-122afcbd22b2.glb
suit https://static.poly.pizza/e599abbe-7d73-488c-9d7e-3ead281e705c.glb
casual https://static.poly.pizza/90a9e2d4-053f-42f1-99a2-8f5e1180ea7f.glb
URLS
fi
export PEOPLE_SRC
rm -f "$WORK/people.glb"
"$BLENDER" -b --factory-startup --python scripts/blender/people.py -- "$WORK" ${PREVIEW:+"$PREVIEW"} 2>&1 | grep -E '^\[people|Error|Traceback|line [0-9]+|not valid' || true
[ -f "$WORK/people.glb" ] || { echo "people build failed" >&2; exit 1; }
# no simplify / join / flatten / prune: the skins, the shared armature and every clip must survive as authored
npx --yes @gltf-transform/cli@4.5.1 optimize "$WORK/people.glb" "$dst/people.glb" \
  --compress meshopt --simplify false --join false --join-named false --flatten false \
  --prune false --texture-compress false --instance false
du -h "$dst/people.glb" | sed "s|^|  |"
