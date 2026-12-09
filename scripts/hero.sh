#!/usr/bin/env bash
# Record the README hero GIF: Playwright video → trimmed, palette-optimised GIF in docs/hero.gif
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf test-results/hero
npx playwright test --config scripts/hero.config.ts
src=$(find test-results/hero -name '*.webm' | head -1)
# skip the blank first second, 720px wide, 10 fps, small palette, only changed pixels per frame
ffmpeg -y -loglevel error -ss 1.2 -i "$src" -vf "fps=8,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=48:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" docs/hero.gif
ls -lh docs/hero.gif
