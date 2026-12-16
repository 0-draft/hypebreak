# Campaign: from the terminal to the warzone

HYPEBREAK starts as a seated terminal game and stops being one. After the gateway mission the player is shot at, runs, drives, walks into a lie, gets caught, breaks out of prison and ends in a shooter that has nothing to do with hacking. This file is the design that the 3D chapters are built from. Research behind it is in [research.md](research.md#genre-shifts-and-set-pieces).

## Rules every chapter follows

- Each new mode is good on its own terms (Frog Fractions, NieR). The shooter at the end is the punchline, so it has to feel good to play.
- Each new mode carries one thing over from the terminal: a typed command, the TRACE meter, or the phone (Inscryption keeps its card rules across all three acts).
- Each mode teaches one verb in its first 30 seconds, with no threat, at the moment it is needed (Hodent, Gone Home). The `[E]` prompt text shows the first three times, then only the glyph.
- A voice leads the pace: Haruki on the phone while you run and drive, the detective in the interrogation, Tanaka-san in prison (CoD4's Price, Firewatch).
- Checkpoints every one to two minutes. `R` restarts the checkpoint at once (Hotline Miami). After three failures at the same checkpoint the game offers a skip (Split Fiction).
- Assist options, not cheats (Celeste): game speed 60/80/100 %, aim assist, steering assist, invulnerable, skip chapter. All persist.
- One art language across all chapters: the baked low-poly look, one fog colour per scene, faceless mannequins for every person, volumetric cones for strong lights, and a colour grade per chapter (Mouthwashing, Buckshot Roulette, Signalis).
- Subtitles always on by default, with the speaker's name, size 100/150/200 % and an adjustable backing (Xbox XAG 104). Nothing is told by colour alone. Reduced motion turns off bob, shake, flicker and grain.
- Violence stays off screen in the interrogation. The pressure comes from the room: the lamp, the clock, the coffee taken away, the keynote on loop.

## Chapters

| # | Chapter | Time | Verb | Carried over | Grade |
| --- | --- | --- | --- | --- | --- |
| I | The terminal (M0 to M4) | 20 min | type | everything | sodium amber |
| C1 | 03:47 | 2 min | duck, crawl | phone, TRACE | red laser on amber |
| C2 | Stairwell | 5 min | walk, hide | phone (Haruki) | green exit signs |
| C3 | Kei car | 6 min | drive | phone GPS | teal and sodium |
| C4 | Deadline Tower | 6 min | sneak, type | a server-room terminal (M5) | cold white |
| C5 | All-hands | 2 min | watch, run | the broadcast | stage light |
| C6 | Interview room | 6 min | answer | typed commands | sick fluorescent |
| C7 | Unit 7 | 8 min | sneak, collect, type | a kiosk terminal | blue grey |
| C8 | Breakout | 8 min | shoot | TRACE becomes HYPE | saturated red |

### I. The terminal

The existing six missions, played on the monitors of the 3D room. After M4 (the CEO typer) the chain is cut: M5 moves into the tower.

### C1. 03:47

The clock on the wall reads 03:47. A red dot crawls across the poster, then the desk, then the monitor. The phone buzzes: Haruki, the coworker who still answers at night: "don't stand up. the window." One prompt: `[C] get down`. If the player stands, the second shot hits the monitor and the screen dies with a crack (no death: the chapter restarts at the dot). Down on the floor, the player crawls past the bed while shots break the window, the lamp and the cat's water bowl (the cat runs under the bed and is fine). The door is the exit.

This is The End from MGS3 in miniature: the threat is read from the dot, not from a cutscene.

### C2. Stairwell

The apartment building at 4 a.m.: the open-air corridor on 5F, the elevator with an OUT OF ORDER sheet, the switchback stairwell, the lobby, the bicycle parking, the car. Haruki talks the player down on the phone. Two men in cleaning-company jackets climb the stairs with flashlights; their cones are what the player avoids. The stair core is closed on 2F and 4F, so the one way past is to step off at 3F and hide behind the vending machine in the elevator hall. On the landing the two stop and sweep the hall with their lights.

Detection is a meter, not a switch: it fills inside a cone with a clear line (rays through the level's own collision), faster up close and slower crouched, and drains outside it. The person holding the light stops and turns toward what he thinks he saw before the meter is full, so a mistake is readable and can be recovered. A full meter restarts at the checkpoint (the start, the 3F hall, the lobby).

Outside the entrance a lookout paces with a phone. The auto doors chime: while he is on the phone the chime only makes him glance, when he is watching it turns him round. The rule the player learns is "move while he's on the phone". The car is at the end of the lot.

### C3. Kei car

A white kei car in the bicycle parking. The verb is driving: accelerate, brake, steer, handbrake. The phone in the holder shows a GPS line to Deadline Tower. The road runs through the city of the window view: wet asphalt, sodium lamps, the tower's LED wall growing on the horizon. Two black sedans follow after the second junction. Steering assist and a ghost line are on by default. A roadblock near the tower is broken through, not avoided (Driver). Crashing is not death: the car is put back on the road at the last gate with the sedans pushed back.

The drive alternates looking and doing in short pieces, unlike the long Black Mesa tram.

### C4. Deadline Tower

The lobby at 05:00, the night guard asleep at the desk, badge gates, the service stairs, the 41st floor. The player sneaks past the patrol to the server room, where the "AI Engineer" racks turn out to be a remote call centre: rows of contract workers on headsets typing what the product says. One of the desks is Haruki's. M5 (the broadcast) is played on a terminal in that room, typed exactly as before.

### C5. All-hands

The broadcast goes out on the LED wall and into the 06:00 all-hands, which the player watches from the control booth. The CEO on stage glitches mid-keynote: he is the product too, an AI avatar fed from the same call centre. The audience applauds anyway, because the slide says "record quarter". Security finds the booth. The screen cuts to black on the line "please stay seated for the next session".

The joke the whole game builds to: there was never anyone at the top to hack.

### C6. Interview room

A table, a lamp, a two-way mirror, a clock that runs at the wrong speed. The detective asks questions; the player answers with typed commands, named after what they do (L.A. Noire's rename):

- `deny`, `explain <thing>`, `show <evidence>` with the evidence gathered in the earlier chapters
- `grep <word>` searches the player's own shell history for a word the detective used (Her Story in reverse)
- `confess`, always available, always tempting (MGS1's Ocelot); using it changes the ending

A stress gauge, styled like the TRACE meter, rises with each bad answer. Every miss explains why it missed. The "torture" is the building's: the lamp brightens, the coffee is taken, a mandatory "AI Literacy" training video plays on loop, the room's AC is set to 16 °C. Whatever the answers, the player is identified: the detective slides over a printout of the player's own commit history. Police arrest; booking photo.

### C7. Unit 7

A private prison run by the same vendor as the AI Engineer. The day is compressed: count, meal, yard, count, lights out. Tanaka-san, the senior engineer from the layoff email, is in the next cell. Escape items: a spoon, the cleaning trolley's key card, a smuggled phone battery. When the cell search is announced the player has 20 seconds to hide what they carry (The Escapists). There is more than one way out, and each uses something learned earlier (MGS3's cell):

- the kiosk terminal in the library runs the vendor's shell; the service password was on the detective's printout
- Tanaka-san starts a fight in the yard on a timer, which pulls the guards (A Way Out)
- the laundry trolley goes out through the loading dock at 22:00

### C8. Breakout

The moment the player leaves the cell block the game changes its name. The HUD slides in from the edges: "HYPEBREAK: WARZONE, Season 1", a battle pass bar, a kill feed, a daily challenge "eliminate 3 middle managers". The TRACE meter becomes a HYPE meter that charges a special. The verbs are a proper shooter: sprint, crouch, aim down sights, reload, a weapon named after commands (`kill -9`, `rm -rf`, `sudo`). Guards in vendor armour take cover and flank. The last fight is in the loading dock against the prison's security drone, voiced by the same keynote. The ending card counts kills, the battle pass level reached, and whether the player confessed.

## What is not built

- No multiplayer, no open world, no character creator.
- The car is driven only in C3.
- No blood or gore. Hits are shown by flashes, knock-backs and sound.
