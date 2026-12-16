[English](README.md) | [日本語](README.ja.md)

# HYPEBREAK

Your company replaced you with this year's hype. Break back in and show everyone what it really is.

![HYPEBREAK: scanning the network and breaching the gateway signature](docs/hero.gif)

**[▶ Play now](https://0-draft.github.io/hypebreak/)** — runs in the browser, desktop or phone. English by default, Japanese on the title screen.

## What is this?

A satirical hacker game in a fake terminal. You were an engineer at Deadline Industries until the CEO replaced the whole team with a product nobody has looked inside. Tonight, from your home rig `ghost`, you hop through your relay, crack your way past the gateway, find out what the product actually is, and put the truth on every screen before the morning all-hands.

Pick an era and the hype changes with it:

| Era | The product that replaced you |
| --- | --- |
| 1999 | Y2K Total Compliance Suite |
| 2008 | Web 2.0 Synergy Platform |
| 2016 | Blockchain IoT Big Data Platform |
| 2026 | AI Engineer |

Every company, host, tool and person in the game is fictional. The "hacking" is puzzle solving with clues planted in the world, not real technique.

## How to play

- Type commands. `help` lists them; the chips under the terminal are shortcuts.
- Read everything. Handover notes, chat logs and a cat's birthday are your passwords.
- Watch TRACE. It climbs while you're inside someone else's box. At 100% they have you, and you retry the mission.
- `bounce` lowers TRACE, `jam` blocks intercepted messages for a while.
- Six missions, about 20 minutes. Four endings.
- Not everything is in `help`. Type what your fingers already know; the ending screen counts the secrets you found.
- The terminal sits on a desk in a baked 3D room. After mission 4 the night goes wrong and the game leaves the desk: chapters you walk, crawl and hide through in first person (see [docs/campaign.md](docs/campaign.md)).

## Controls

| Key | Action |
| --- | --- |
| `Enter` | run the command / start / next |
| `Tab` | complete commands, files and hosts |
| `→` | accept the dim suggestion after the cursor |
| `↑` `↓` | command history |
| drag / double-click / triple-click | select output text (range / word / line) |
| `⌘C` / `Ctrl+C` | copy the selected text |
| `Ctrl+C` / `Ctrl+L` | with nothing selected: cancel the line / clear the screen |
| `1` – `4` | pick the era (title screen) |
| `L` | switch English / Japanese (title screen) |
| any key / tap | skip a briefing, generate traffic in mission 3 |

In the 3D chapters:

| Key | Action |
| --- | --- |
| click | capture the mouse to look around |
| `W` `A` `S` `D` | move |
| `←` `→` | turn without the mouse |
| `C` | crouch / get down |
| `Shift` | run |
| `E` | use (doors, the car) |
| `R` | restart from the last checkpoint |
| `Esc` | pause: resume, restart, skip this part, speed, subtitles and other assists |

On a phone, tap the screen to open the keyboard. While you type, the row of buttons under the terminal turns into suggestions; tap one to fill it in.

## Run locally

Needs Node.js 22 or later.

```sh
npm ci
npm run dev
```

`?m=N` in the URL jumps to mission N (0–5), `?ch=c1` (or `c2`, with `&cp=N` for a checkpoint) jumps into a 3D chapter, and `?classic` turns the 3D room off.

| Command | What it does |
| --- | --- |
| `npm run build` | type-check and build to `dist/` |
| `npm run preview` | serve the build |
| `npm test` | engine tests (Vitest) |
| `npm run e2e` | full playthroughs with real keyboard input, desktop and phone (Playwright) |
| `E2E_BASE_URL=https://0-draft.github.io/hypebreak/ npm run e2e` | the same playthroughs against the live site |
| `npm run lint` | oxlint |
| `npm run hero` | re-record `docs/hero.gif` (needs ffmpeg) |
| `scripts/build-3d.sh` | model and bake the room for each era in Blender, write `public/3d/<era>/` |
| `scripts/build-level.sh building` | model and bake a chapter level, write `public/3d/levels/<level>/` |

The two Blender scripts need Blender 5 with a GPU for Cycles; the baked output is committed, so the game itself only needs Node.

## Deploy

`.github/workflows/pages.yml` lints, tests, builds and deploys `dist/` to GitHub Pages on every push to `main`. Set Settings → Pages → Source to "GitHub Actions" once. Asset paths are relative (`base: "./"`), so the build works under any sub-path.

## Tech stack

- [Vite](https://vite.dev/) 8 and TypeScript 7
- [PixiJS](https://pixijs.com/) 8 with [pixi-filters](https://github.com/pixijs/filters) for the CRT, bloom, RGB split and glitch passes
- [GSAP](https://gsap.com/) for tweens
- [three.js](https://threejs.org/) with [postprocessing](https://github.com/pmndrs/postprocessing) for the 3D room and chapters, [Rapier](https://rapier.rs/) for collision and the character controller
- [Blender](https://www.blender.org/) 5, scripted in Python: every model is built by code and baked with Cycles into an albedo atlas and a three-group lightmap, then packed with [glTF Transform](https://gltf-transform.dev/) (meshopt) and WebP
- Web Audio for the synthesized sound effects (no audio files)
- [Vitest](https://vitest.dev/) and [Playwright](https://playwright.dev/)

## Project structure

```text
src/
  game/     engine (no rendering): commands, phases, timers, missions, era packs, hidden commands
  render/   PixiJS views: terminal, HUD, network map, overlays, title, post-processing
  i18n/     UI and command strings, en.ts is the source, ja.ts mirrors it
  audio/    synthesized sound effects
  view3d/   the 3D room: baked materials, city, colour grade, diegetic screens
  engine/   3D chapter engine: input, physics, first-person walker, HUD, synth audio, level loader, mannequins
  campaign/ the chapters, their director (checkpoints, retry, skip, assists) and their text
  main.ts   wires engine events to views and handles input
scripts/blender/  the Blender models and bakers
tests/      engine tests
e2e/        browser playthroughs
```

The engine takes commands and emits typed events; the renderer only listens. Mission structure is in `src/game/missions.ts`, and each era's text (products, intercepted messages, endings) is in `src/game/era.ts`.

## Translations

English is the source. `src/i18n/ja.ts` must have the same shape as `src/i18n/en.ts`, and each era pack in `src/game/era.ts` has an `en` and a `ja` entry; a test fails if the keys drift. Jokes are rewritten for each language rather than translated line by line.

## Credits

- Fonts: [DotGothic16](https://fonts.google.com/specimen/DotGothic16) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/), both under the SIL Open Font License, loaded from Google Fonts.
- Optional character art goes in `src/assets/`; prompts are in [assets/PROMPTS.md](assets/PROMPTS.md). Without it the game uses ASCII art.
- People: bodies from Quaternius' [Ultimate Animated Character Pack](https://quaternius.com/packs/ultimatedanimatedcharacter.html) (CC0 1.0), re-rigged and recoloured; sources in [public/3d/people/LICENSE.md](public/3d/people/LICENSE.md). Vehicles, levels and the room are modelled from code in `scripts/blender/`.
- Design notes and the games and repos that informed it: [docs/research.md](docs/research.md).

## License

[MIT](LICENSE). GSAP is distributed under its own [license](https://gsap.com/standard-license/).
