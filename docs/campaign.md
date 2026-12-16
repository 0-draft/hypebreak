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

A white kei car parked at the apartment lot. The verb is driving: accelerate, brake, steer, handbrake. The route to Deadline Tower is about 1.4 km of city at 4 a.m.: wet asphalt, sodium lamps, offices with a few floors still lit, and the tower's LED wall at the end of the last avenue. A GPS marker floats over the road ahead with the distance left.

The city is built at runtime around the route instead of baked: road ribbons whose shader draws the lane lines, puddles and the pool under every lamp (lamps stand at a fixed spacing, so the shader knows where they are), pavements and kerbs, blocks of buildings with the skyline's window shader, and Rapier colliders for all of it. The car is Rapier's ray-cast vehicle with arcade tuning: speed-sensitive steering, a handbrake that frees the rear, and an assist that damps the yaw the driver didn't ask for. C swaps the chase cam for a hood cam.

Two black sedans with no plates join after the second junction. They drive the same physics with a simple driver: catch up on the route, then pull alongside and lean in. Both beside you while you crawl for 2.5 s is a box-in and a restart at that junction. A fake police roadblock near the tower is gone through, not around (Driver): two patrol cars at the kerbs, barriers between them that are real bodies and fly. Stopping at it restarts at the last gate. A car on its roof is put back on the road where it was, not failed.

### C4. Deadline Tower

05:02. The lobby: the night guard asleep at the reception desk, three badge gates that scream at anyone without a badge (the one by the wall has been broken since launch), and ceiling cameras on a slow sweep. Each camera paints its red footprint on the floor, so the player reads what sees them (Mark of the Ninja). Noise is graded by distance: running carries across the lobby, walking only close to the guard, crouching not at all. Enough of it and he wakes, turns his torch on the room for a few seconds, and goes back to sleep. The staff door at the back cuts to the 41st floor, where one guard walks a loop with a torch past glazed meeting rooms. Haruki's badge still opens the server room: the "AI" is a call centre, rows of contract workers in headsets typing what the product says. One of them looks up as the player passes, then back at the screen. Haruki's terminal is still logged in at the back. Sitting down hands the night back to the terminal: M5 (the broadcast) is played there, typed exactly as before, and its ending offers to carry on.

### C5. All-hands

06:00, in the control booth at the back of the auditorium. The CEO gives the keynote on a twelve-metre LED wall, which is also the room's main light: what it shows is how the hall is lit. The console puts the broadcast on the wall. The CEO calls it a deepfake, then glitches: he is an avatar too, driven by an operator on 41, and the wall cuts to her camera feed. The audience claps anyway, because the slide is back on "record quarter". Security comes through the booth door. Holding it only buys a few seconds, and the screen cuts to black on the line "please stay seated for the next session".

The joke the whole game builds to: there was never anyone at the top to hack.

### C6. Interview room

A table, a lamp, a two-way mirror, a clock that runs at the wrong speed. The detective asks five questions; the player answers in a shell, with commands named after what they do (L.A. Noire's later rename of Truth/Doubt/Lie):

- `deny`, `explain <thing>` and `show <evidence>`. The evidence is the round from the window, the kei car's dashcam card and the 41st floor's shift roster.
- `grep <word>` searches the player's own shell history. One question can only be answered after grepping the word the detective used (Her Story, the other way round).
- `confess` is always there and asks once to be sure (Ocelot's button in MGS1). Using it changes the ending card.

A stress gauge rises with each miss, and every miss says why it missed. The "torture" is the building's: the lamp turns up, the coffee is taken, a mandatory "AI literacy" video starts on the TV, the AC beeps to 16 °C, and the camera leans in. A full gauge is a confession you didn't type. Whatever the answers, the last page is the player's own commit history, and its back has the prison's service password on it. Arrest, booking flash.

### C7. Unit 7

A private prison run by the same vendor as the AI. The day is compressed into beats: count at the cell door, breakfast (keep the spoon), the yard. Tanaka-san, the senior engineer from the layoff email, gives the player a phone battery and lays out three ways out (MGS3's cell, A Way Out):

- He starts a fight in the yard on cue, which pulls every guard, and the yard gate leads to the dock.
- Lights out: the library kiosk runs the vendor's shell. The service login is the one from the detective's printout (Tanaka says it if C6 was skipped), and `doors open laundry` releases the route.
- Lights out: the laundry trolley leaves at 22:00.

If the player waits, a cell search is announced with 20 seconds to hide what they carry under the bunk (The Escapists). Caught with the spoon is a restart. Hidden, the spoon jams the lock and the door doesn't catch at night. At night one guard walks the block with a torch, using the same detection as C2.

### C8. Breakout

The moment the player leaves the cell block the game changes its name. A live-service HUD slides in from the edges: "HYPEBREAK: WARZONE · Season 1", a battle pass bar, a kill feed ("middle manager has been offboarded"), a daily challenge "eliminate 3 middle managers", health bottom left, weapon and ammo bottom right. The TRACE meter becomes a HYPE meter that charges `sudo`: six seconds of overdrive with double damage, infinite ammo and slowed enemies.

The verbs are a proper shooter: sprint, crouch, aim down sights, reload, and two weapons named after commands, `kill -9` (automatic) and `rm -rf` (pump). Hitscan with tracers, a hit marker that turns red on a kill, recoil that kicks and settles, a crosshair that opens with spread, damage arcs pointing at the shooter, and regenerating health so cover matters more than pickups. Vendor troopers pick cover points a fair distance away, prefer the sides of the player's view (flanking), fire in bursts and need a beat to acquire. The last fight in the loading dock is the prison's security drone, voiced by the keynote. It telegraphs each burst with a red line that tracks, then locks, and the answer is to step out of it. It calls reinforcements at two thirds and one third. The roller door opens on its fall. The ending card counts eliminations, the battle pass level, whether the player confessed and which way they got out; then the credits.

## What is not built

- No multiplayer, no open world, no character creator.
- The car is driven only in C3.
- No blood or gore. Hits are shown by flashes, knock-backs and sound.
