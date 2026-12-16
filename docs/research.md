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

## Genre shifts and set pieces

Survey date: 2026-12-16. The design that uses this is in [campaign.md](campaign.md).

- Frog Fractions 1 and 2: escalate the surprise in steps; don't make the player solve a puzzle just to protect a secret. Its courtroom, where every answer leads to the same verdict, is the model for the interview room.
- Inscryption: three acts, three looks, one rule set. Took: every new mode carries the typed command, the TRACE meter or the phone.
- MGS3 The End: a sniper fight built from systems the player already knows. Took: C1 is read from the laser dot, not watched.
- MGS1 Psycho Mantis and Spec Ops: The Line: change the voice of UI the player already trusts. Took: the WARZONE HUD takes over the existing UI instead of replacing it.
- DDLC: commit to the first genre before turning it over. Took: the terminal act stays a full game.
- Half-Life's tram: criticised for being long with nothing to do. Took: the drive alternates short looks with control.
- CoD4 All Ghillied Up and Firewatch: a voice on the radio sets the pace without feeling like a guide. Took: Haruki on the phone in C1 to C3.
- NieR:Automata and Superhot: a genre mash-up as identity, and the game as the thing that has been taken over. Took: "HYPEBREAK: WARZONE, Season 1".
- Mullet MadJack: satire turned into a mechanic. Took: TRACE becomes HYPE.
- Hotline Miami: instant restart. Took: `R` at every checkpoint.
- Buckshot Roulette: minimal HUD, information only on the table. Took: the interview room has one lamp, one gauge and the evidence on the table.
- L.A. Noire: its Truth/Doubt/Lie buttons were renamed Good Cop/Bad Cop/Accuse because the names didn't match what happened. Took: commands are named after what the player does.
- Interrogation: You Will Be Deceived: criticised for unexplained failures. Took: every miss says why.
- Her Story: search one word, read five results. Took: `grep` over the player's own history.
- Papers, Please: pressure from speed against care. MGS1 Ocelot: the surrender option that is always there. Took: `confess` is always available and changes the ending. Button mashing is not used.
- MGS3's cell, The Escapists, A Way Out, Escape from Butcher Bay: several ways out using what was learned earlier, a 20-second search alarm, a partner who distracts on a timer, weapons locked to force sneaking. Took: all four in C7.
- The Magic Circle and Jazzpunk: satire of the industry that doesn't despise players; too many jokes smother the story. Took: the laid-off engineer is the emotional core through the shooter.
- Game Accessibility Guidelines, Celeste's Assist Mode, Split Fiction's skip: autosave, aim and steering assist, skippable non-core parts, no precise timing required, the word "Assist" instead of "Cheat".

## Art and UI for many genres

- Mouthwashing, Buckshot Roulette, Signalis: low-poly limits chosen on purpose and fitted to the team; muddy palette, harsh top light, small LEDs; detail only at hero moments.
- Imphenzia PixPal: one palette texture for every model. Kenney (Car Kit, City Kits, Animated Characters) and Quaternius packs are CC0; Synty is paid and now owned by Unity; Mixamo is royalty-free but its raw files may not be redistributed, which a web build would do. Took: everything is modelled by the Blender scripts in this repo, people are faceless mannequins animated in code.
- Blender 4.1 removed auto smooth; use Smooth by Angle, then Bevel, then Weighted Normal. Lightmaps go on a second UV and ship as a separate WebP, since glTF has no lightmap slot.
- Lighting: bake the static world, give moving actors a light probe, fake volumetric beams with open additive cones (artefacts when the camera is inside), fog in the sky colour to hide distance.
- UI: diegetic in the apartment and the car, dialogue boxes in the interrogation, a spatial marker in the escape, a full HUD only in the shooter, where its arrival is the joke (Fagerholt and Lorentzon's diegetic / non-diegetic / spatial / meta split). Teach by doing (Celia Hodent, GDC 2016). Subtitles with the speaker's name, scalable to 200 %, with an adjustable backing (Xbox XAG 104).

## Web FPS and driving tech

- Physics: Rapier (`@dimforge/rapier3d-compat` 0.21.0) for everything: `KinematicCharacterController` for walking (it applies no gravity, the caller adds it), `DynamicRayCastVehicleController` for the car, `castRayAndGetNormal` for hitscan. The compat build embeds the WASM as base64 (about 1.2 MB brotli), so it is imported only when the first 3D chapter starts. three-mesh-bvh has no vehicle and cannon-es has not been released since 2022.
- Car feel from Bruno Simon's folio-2025 source: a low centre of mass, front-wheel steering of about 0.5 rad, engine force that tapers past the top speed, an idle brake when the throttle is released, flip-recovery impulse and a stuck timer. Camera follows with damping, zooms out with speed and rolls on impact.
- Enemy AI for a small level: hand-placed waypoints and cover points exported from Blender, a state machine (patrol, alert with a 0.3 to 0.6 s reaction delay, attack, flinch, search the last seen position). DOOM 2016's three hit reactions (twitch, falter, stagger) for readable hits. Recast navmesh is not needed at this size.
- Shooter feel in the order of Jan Willem Nijman's "Art of Screenshake": bigger and faster bullets, muzzle flash, impact effects, knockback, permanence, camera kick, screen shake (trauma squared), hitstop on kills, shells, more bass. One pooled muzzle-flash light, because adding lights recompiles shaders.
- Pointer Lock: retry without `unadjustedMovement` when it throws, and expect a short cool-down after Esc, so pausing needs a click-to-resume screen. Touch: left half moves, right half looks, buttons on the right, `touch-action: none`. Gamepad: standard mapping, deadzone 0.15.
- Mobile budget: under about 100 draw calls and 100k vertices on screen, device pixel ratio capped, and every geometry, material, texture and render target disposed when a chapter ends.
