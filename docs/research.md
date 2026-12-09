# Research notes

What was surveyed before the redesign, and what was taken from it. Survey date: 2026-12-09.

## Hacker and terminal games

- Bitburner: pseudo-terminal with `scan` / `connect`, plus Infiltration (a chain of short reflex minigames where failure costs HP). Took: `scan` reveals hosts on the map, and the final mission is a chain of timed prompts.
- Fallout-style terminal hacking (bombcheck/Fallout.Terminal-Hacking): guess the word from a junk dump, feedback is likeness only. Took: the gateway signature puzzle in M1.
- Hacker Typer: one keystroke prints several characters. Took: the cover-traffic mission (M3).
- SIC-1: story mail doubles as the spec and the tutorial. Took: the layoff email and in-world files carry every hint.
- Untrusted, Cube Composer, Elevator Saga, WarriorJS: noted for later (editable-region puzzles, function cards, reset undo).
- Avoided: projects built on real attack tooling and steps. Everything here stays fictional.

## Web game architecture and feel

- pixijs/open-games (puzzling-potions, bubbo-bubbo, kuzushi): headless sim emitting typed events, views subscribing; `window.__game` debug hook; URL params to jump to a screen; shake and flash scaled by settings and `prefers-reduced-motion`. This project already followed the same split.
- shapez.io: per-language catalogs merged over English, native language names in the picker. Took: English source catalog, Japanese with the same shape checked by a test.
- Pixi docs: use `Text` (not BitmapText) for CJK.

## Satire and workplace games

- Universal Paperclips, A Dark Room: start with one action, escalate by replacing the layer below.
- Reign of CISO: every meter extreme is its own punchline ending.
- It is as if you were doing work (Pippin Barr): don't punish mistakes; failure is content with an instant retry.
- FT Uber Game: short, grounded, ends on a shareable summary.
- Took: retry in one key, four endings with a seen-counter, jokes in UI text (boot log, process names, tool output) rather than long prose.

## Era trends

- 1999: Y2K, dot-com renames, Bit Valley, i-mode, pagers and fax.
- 2008: Web 2.0, Flash intros, iPhone 3G launch in Japan (keitai vs iPhone), Skype, post-crisis hiring freezes.
- 2016: IoT, big data, FinTech, blockchain, chatbots, microservices. Japan: "4th industrial revolution" and work-style reform. "DX" is 2018 and later, so it is not used for 2016.
- 2026: AI-first layoffs followed by quiet rehiring as contract "AI supervisors", tokenmaxxing leaderboards, agents deleting production databases, MCP everywhere, five-day return-to-office mandates, "AX" overtaking "DX" in Japanese press releases.
