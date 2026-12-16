"""
C2 level: the player's apartment block at 4 a.m. A five-storey Japanese "mansion" with open-air corridors,
a switchback stair core, an out-of-order elevator, the ground-floor lobby with mailboxes and auto doors,
and the bicycle parking where the kei car waits. Blender coordinates (z up); the runtime converts.

Light groups: a = fluorescent fixtures (cold white), b = green exit signs, c = street lamps + night sky.
"""

import math

import bpy
from lib import box, coll, cyl, mat, plane
from mathutils import Vector

FH = 2.8  # floor to floor
FLOORS = 5
SLAB = 0.2
# stair core
SX0, SX1, SXM = -5.6, -2.6, -4.1
SY0, SY1, SYL, SYH = 0.0, 5.2, 1.3, 3.9
# elevator hall and corridor
HX0, HX1 = -2.6, 0.0
HY1 = 2.6
CX1 = 13.0
CY1 = 1.5
STEPS = 8
RISE = FH / 2 / STEPS
RUN = (SYH - SYL) / STEPS

LIGHTS = {"a": [], "b": [], "c": []}


def M():
    return dict(
        concrete=mat("concrete", (0.42, 0.41, 0.39), 0.95, noise=0.55, noise_scale=5),
        wall=mat("wall_paint", (0.66, 0.64, 0.58), 0.9, noise=0.3, noise_scale=7),
        floor=mat("vinyl", (0.24, 0.3, 0.27), 0.7, noise=0.35, noise_scale=25),
        stair=mat("stair_vinyl", (0.36, 0.34, 0.31), 0.75, noise=0.25, noise_scale=40),
        nosing=mat("nosing", (0.75, 0.6, 0.2), 0.6),
        steel=mat("steel_door", (0.52, 0.5, 0.45), 0.5, metal=0.2, noise=0.08, noise_scale=20),
        rail=mat("rail", (0.18, 0.14, 0.11), 0.5, metal=0.5),
        asphalt=mat("asphalt", (0.09, 0.09, 0.1), 0.95, noise=0.4, noise_scale=60),
        line=mat("paint_line", (0.85, 0.85, 0.8), 0.8),
        tile=mat("lobby_tile", (0.55, 0.52, 0.48), 0.6, noise=0.15, noise_scale=8),
        mailbox=mat("mailbox", (0.62, 0.63, 0.62), 0.4, metal=0.6),
        glass=mat("glass_frame", (0.12, 0.12, 0.13), 0.4, metal=0.6),
        vend=mat("vending", (0.15, 0.3, 0.6), 0.5),
        bike=mat("bike", (0.2, 0.2, 0.22), 0.5, metal=0.6),
        car=mat("kei_white", (0.82, 0.83, 0.85), 0.35),
        tyre=mat("tyre", (0.03, 0.03, 0.03), 0.9),
        paper=mat("paper", (0.92, 0.9, 0.85), 0.9),
        plant=mat("plant", (0.12, 0.25, 0.1), 0.9, noise=0.4, noise_scale=20),
        cone=mat("cone", (0.85, 0.3, 0.05), 0.6),
        led_white=mat("led_white", (1, 1, 1), 0.5, emit=(1.0, 0.98, 0.95), emit_strength=6.0),
        led_green=mat("led_green", (0.1, 1, 0.3), 0.5, emit=(0.1, 1.0, 0.3), emit_strength=5.0),
        led_amber=mat("led_amber", (1, 0.6, 0.2), 0.5, emit=(1.0, 0.55, 0.18), emit_strength=8.0),
        led_vend=mat("led_vend", (0.8, 0.9, 1), 0.5, emit=(0.8, 0.9, 1.0), emit_strength=4.0),
        led_red=mat("led_red", (1, 0.1, 0.1), 0.5, emit=(1, 0.08, 0.05), emit_strength=6.0),
    )


def area(group, name, size, loc, look, energy, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, "AREA")
    d.shape = "RECTANGLE"
    d.size, d.size_y = size
    d.energy = energy
    d.color = color
    o = bpy.data.objects.new(name, d)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y")
    LIGHTS[group].append(o)
    return o


def point(group, name, loc, energy, radius=0.05, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, "POINT")
    d.energy = energy
    d.shadow_soft_size = radius
    d.color = color
    o = bpy.data.objects.new(name, d)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    LIGHTS[group].append(o)
    return o


def marker(name, loc, yaw=0.0):
    o = bpy.data.objects.new(name, None)
    o.empty_display_type = "ARROWS"
    o.location = loc
    o.rotation_euler = (0, 0, math.radians(yaw))
    coll("markers").objects.link(o)
    return o


def fixture(name, loc, length=1.2, along="x"):
    """A ceiling fluorescent: steel body, glowing tube (led_), and its bake light (group a)."""
    x, y, z = loc
    sx, sy = (length, 0.12) if along == "x" else (0.12, length)
    box(f"{name}_body", (sx, sy, 0.05), (x, y, z - 0.025), MATS["steel"])
    box(f"led_{name}", (sx * 0.92, sy * 0.5, 0.02), (x, y, z - 0.06), MATS["led_white"], collection="leds")
    area("a", f"L_{name}", (sx, sy), (x, y, z - 0.08), (x, y, z - 2), 55, (0.92, 0.97, 1.0))


def exit_sign(name, loc, facing):
    x, y, z = loc
    w, d = (0.36, 0.04) if facing in ("y", "-y") else (0.04, 0.36)
    box(f"{name}_case", (w, d, 0.14), loc, MATS["steel"])
    off = {"y": (0, 0.025, 0), "-y": (0, -0.025, 0), "x": (0.025, 0, 0), "-x": (-0.025, 0, 0)}[facing]
    box(f"led_{name}", (w * 0.9, d * 0.5, 0.12), (x + off[0], y + off[1], z), MATS["led_green"], collection="leds")
    look = (x + off[0] * 40, y + off[1] * 40, z - 0.4)
    area("b", f"L_{name}", (w, 0.12), (x + off[0] * 2, y + off[1] * 2, z), look, 4, (0.2, 1, 0.4))


MATS = {}


def slab(name, x0, x1, y0, y1, z, material, ceiling=None):
    box(name, (x1 - x0, y1 - y0, SLAB), ((x0 + x1) / 2, (y0 + y1) / 2, z - SLAB / 2), material)
    if ceiling:
        # paint the underside separately so the ceiling isn't floor-coloured
        plane(f"{name}_ceil", x1 - x0, y1 - y0, ((x0 + x1) / 2, (y0 + y1) / 2, z - SLAB - 0.002), (math.pi, 0, 0), ceiling)


def wall(name, x0, x1, y0, y1, z0, z1, material=None):
    box(name, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), material or MATS["wall"])


def flight(name, x0, x1, y_top, y_bot, z_top):
    """STEPS steps descending from (y_top, z_top) toward y_bot, plus the sloped soffit slab under them."""
    sgn = 1 if y_bot > y_top else -1
    for i in range(STEPS):
        top = z_top - (i + 1) * RISE
        yc = y_top + sgn * (i + 0.5) * RUN
        box(f"{name}_s{i}", (x1 - x0, RUN, RISE), ((x0 + x1) / 2, yc, top - RISE / 2), MATS["stair"])
        box(f"{name}_n{i}", (x1 - x0 - 0.04, 0.04, 0.012), ((x0 + x1) / 2, yc - sgn * (RUN / 2 - 0.02), top + 0.006), MATS["nosing"])
    # soffit: a sloped slab joining the step undersides
    length = math.hypot(SYH - SYL, FH / 2)
    ang = math.atan2(FH / 2, SYH - SYL)
    yc = (y_top + y_bot) / 2
    zc = z_top - FH / 4 - 0.16
    box(f"{name}_soffit", (x1 - x0, length, 0.14), ((x0 + x1) / 2, yc, zc), MATS["concrete"], rot=(-ang * sgn, 0, 0))
    # handrail on the outer wall
    xr = x0 + 0.06 if x0 < SXM else x1 - 0.06
    box(f"{name}_rail", (0.04, length, 0.04), (xr, yc, z_top - FH / 4 + 0.85), MATS["rail"], rot=(-ang * sgn, 0, 0))


def apartment_door(name, x, z, y, number, ours=False):
    box(f"{name}_frame", (0.95, 0.06, 2.1), (x, y - 0.01, z + 1.05), MATS["glass"])
    box(f"{name}_leaf" if not ours else f"dyn_{name}", (0.85, 0.05, 2.0), (x, y - 0.035, z + 1.0), MATS["steel"], collection="dyn" if ours else "static")
    cyl(f"{name}_knob", 0.03, 0.12, (x + 0.32, y - 0.09, z + 1.0), MATS["rail"], rot=(math.pi / 2, 0, 0), verts=12)
    box(f"{name}_plate", (0.16, 0.01, 0.07), (x - 0.62, y - 0.015, z + 1.55), MATS["paper"])
    box(f"led_{name}_bell", (0.05, 0.01, 0.05), (x - 0.62, y - 0.02, z + 1.3), MATS["led_amber"], collection="leds")
    # newspaper and a takeout bag by some doors, an umbrella by ours
    if ours:
        cyl(f"{name}_umbrella", 0.015, 0.9, (x + 0.55, y - 0.15, z + 0.45), MATS["bike"], rot=(0.15, 0, 0), verts=8)


def corridor(f):
    z = f * FH
    slab(f"cor_floor_{f}", HX1, CX1, -0.15, CY1, z, MATS["floor"])
    # parapet (outer, south) with a top rail; the corridor is open to the street above it
    wall(f"cor_parapet_{f}", HX1, CX1, -0.3, -0.15, z, z + 1.1, MATS["concrete"])
    box(f"cor_parapet_cap_{f}", (CX1 - HX1, 0.22, 0.04), ((HX1 + CX1) / 2, -0.22, z + 1.12), MATS["rail"])
    wall(f"cor_back_{f}", HX1, CX1, CY1, CY1 + 0.15, z, z + FH)
    wall(f"cor_end_{f}", CX1, CX1 + 0.15, -0.3, CY1 + 0.15, z, z + FH)
    for i, x in enumerate((2.5, 5.5, 8.5, 11.5)):
        apartment_door(f"door_{f + 1}0{i + 1}", x, z, CY1, f"{f + 1}0{i + 1}", ours=(f == 4 and i == 3))
        # utility meter box between doors
        box(f"meter_{f}_{i}", (0.5, 0.18, 0.7), (x + 1.4, CY1 - 0.09, z + 1.6), MATS["steel"])
    for i, x in enumerate((1.5, 4.5, 7.5, 10.5)):
        fixture(f"cor_{f}_{i}", (x, 0.7, z + FH - SLAB), 0.6, "x")


def hall(f):
    z = f * FH
    slab(f"hall_floor_{f}", HX0, HX1, -0.15, HY1, z, MATS["floor"])
    # the hall is open to the street like the corridor
    wall(f"hall_parapet_{f}", HX0, HX1, -0.3, -0.15, z, z + 1.1, MATS["concrete"])
    box(f"hall_parapet_cap_{f}", (HX1 - HX0, 0.22, 0.04), ((HX0 + HX1) / 2, -0.22, z + 1.12), MATS["rail"])
    wall(f"hall_back_{f}", HX0, HX1, HY1, HY1 + 0.2, z, z + FH)
    # elevator doors and call panel
    box(f"elev_doors_{f}", (1.0, 0.06, 2.1), (-1.3, HY1 - 0.03, z + 1.05), MATS["mailbox"])
    box(f"elev_seam_{f}", (0.01, 0.065, 2.1), (-1.3, HY1 - 0.035, z + 1.05), MATS["rail"])
    box(f"elev_frame_{f}", (1.2, 0.08, 2.3), (-1.3, HY1 - 0.0, z + 1.15), MATS["steel"])
    box(f"elev_panel_{f}", (0.12, 0.03, 0.25), (-0.5, HY1 - 0.02, z + 1.1), MATS["steel"])
    box(f"led_elev_{f}", (0.03, 0.01, 0.03), (-0.5, HY1 - 0.04, z + 1.12), MATS["led_red"], collection="leds")
    box(f"elev_floorlamp_{f}", (0.5, 0.03, 0.12), (-1.3, HY1 - 0.02, z + 2.4), MATS["rail"])
    fixture(f"hall_{f}", (-1.3, 1.3, z + FH - SLAB), 1.2, "x")
    if f == 4:
        # OUT OF ORDER sheet taped across the doors
        plane("elev_sheet", 0.42, 0.3, (-1.3, HY1 - 0.07, z + 1.4), (math.pi / 2, 0, 0), MATS["paper"])
    if f == 2:
        # the vending machine you can hide behind: deep enough in the hall to leave the landing opening clear
        box("vend_body", (0.9, 0.75, 1.83), (-0.9, 0.55, z + 0.915), MATS["vend"], 0.01)
        box("led_vend_front", (0.7, 0.02, 1.0), (-0.9, 0.17, z + 1.15), MATS["led_vend"], collection="leds")
        area("a", "L_vend", (0.7, 1.0), (-0.9, 0.12, z + 1.15), (-0.9, -2, z + 0.8), 18, (0.85, 0.92, 1.0))


def stair_core():
    H = FH * FLOORS
    # outer walls
    wall("core_w", SX0 - 0.2, SX0, SY0 - 0.2, SY1 + 0.2, -0.0, H + 0.3)
    wall("core_n", SX0, SX1, SY1, SY1 + 0.2, 0, H + 0.3)
    wall("core_s", SX0, SX1, SY0 - 0.2, SY0, 0, H + 0.3)
    wall("core_e", SX1, SX1 + 0.2, SYL, SY1 + 0.2, 0, H + 0.3)
    wall("core_mid", SXM - 0.06, SXM + 0.06, SYL, SYH, 0, H)
    for f in range(FLOORS):
        z = f * FH
        # floor landing
        slab(f"land_{f}", SX0, SX1, SY0, SYL, z, MATS["floor"])
        fixture(f"land_{f}", ((SX0 + SX1) / 2, SYL / 2, z + FH - SLAB), 1.0, "x")
        exit_sign(f"exit_{f}", (SX1 - 0.04, SYL / 2, z + 2.3), "-x")
        # floor number stencil
        plane(f"floornum_{f}", 0.3, 0.3, (SX0 + 0.005, SYL / 2, z + 1.6), (math.pi / 2, 0, -math.pi / 2), MATS["paper"])
        if f > 0:
            # half landing below this floor, then the two flights
            zh = z - FH / 2
            slab(f"half_{f}", SX0, SX1, SYH, SY1, zh, MATS["floor"])
            fixture(f"half_{f}", ((SX0 + SX1) / 2, (SYH + SY1) / 2, min(zh + FH - 0.3, FH * FLOORS - SLAB)), 0.8, "x")
            # a narrow window on the half landing (street light comes in here)
            flight(f"fa_{f}", SX0, SXM - 0.06, SYL, SYH, z)
            flight(f"fb_{f}", SXM + 0.06, SX1, SYH, SYL, zh)
    # roof
    slab("roof_core", SX0 - 0.2, CX1 + 0.15, SY0 - 0.3, SY1 + 0.2, FH * FLOORS, MATS["concrete"])
    # landing openings on floors without halls get a steel door (2F, 4F); 1F opens to the lobby
    for f in (1, 3):
        z = f * FH
        box(f"core_door_{f}", (0.06, 1.0, 2.0), (SX1 + 0.1, SYL / 2, z + 1.0), MATS["steel"])
        wall(f"core_door_top_{f}", SX1, SX1 + 0.2, 0, SYL, z + 2.0, z + FH)


def ground_floor():
    # lobby: x -2.6..7, y 0..5
    slab("lobby_floor", SX1, 7.0, -0.5, 5.0, 0, MATS["tile"])
    wall("lobby_n", SX1, 7.0, 5.0, 5.2, 0, FH)
    wall("lobby_e", 7.0, 7.2, -0.5, 5.2, 0, FH)
    # front: glass auto doors between x 2.6 and 4.4, solid either side
    wall("lobby_s_w", SX1, 2.6, -0.7, -0.5, 0, FH)
    wall("lobby_s_e", 4.4, 7.2, -0.7, -0.5, 0, FH)
    wall("lobby_s_top", 2.6, 4.4, -0.7, -0.5, 2.3, FH)
    box("autodoor_frame", (1.8, 0.1, 0.06), (3.5, -0.6, 2.27), MATS["glass"])
    # glass_* is not baked: the runtime draws it as tinted transparent glass and slides it open
    box("glass_autodoor_l", (0.88, 0.03, 2.25), (3.06, -0.6, 1.125), MATS["glass"], collection="glass")
    box("glass_autodoor_r", (0.88, 0.03, 2.25), (3.94, -0.6, 1.125), MATS["glass"], collection="glass")
    # mailboxes on the east wall
    for i in range(5):
        for j in range(4):
            box(f"mailbox_{i}_{j}", (0.05, 0.36, 0.28), (6.95, 1.2 + j * 0.38, 0.6 + i * 0.3), MATS["mailbox"])
    box("notice_board", (0.6, 0.02, 0.45), (1.0, 4.98, 1.5), MATS["rail"])
    for i in range(4):
        plane(f"notice_{i}", 0.12, 0.16, (0.8 + (i % 2) * 0.3 - 0.0, 4.96, 1.4 + (i // 2) * 0.2), (math.pi / 2, 0, math.pi), MATS["paper"])
    cyl("lobby_plant_pot", 0.2, 0.45, (5.8, 4.4, 0.225), MATS["concrete"], verts=20)
    cyl("lobby_plant", 0.35, 0.9, (5.8, 4.4, 0.9), MATS["plant"], verts=10, r2=0.05)
    slab("lobby_ceiling", SX1, 7.2, -0.7, 5.2, FH - 0.02, MATS["concrete"])
    for i, x in enumerate((-0.5, 2.5, 5.5)):
        fixture(f"lobby_{i}", (x, 2.5, FH - SLAB), 1.2, "y")
    exit_sign("exit_lobby", (3.5, -0.45, 2.5), "y")


def outside():
    # street and parking south of the building
    box("ground", (40, 26, 0.2), (6, -13.5, -0.1), MATS["asphalt"])
    box("kerb", (40, 0.3, 0.12), (6, -7.0, 0.06), MATS["concrete"])
    # parking bays and the bicycle shelter
    for i in range(4):
        box(f"bay_line_{i}", (0.08, 4.8, 0.005), (8.0 + i * 2.6, -3.4, 0.003), MATS["line"])
    box("bike_roof", (5.0, 2.0, 0.06), (-2.0, -2.2, 2.2), MATS["concrete"])
    for i in range(3):
        cyl(f"bike_post_{i}", 0.04, 2.2, (-4.2 + i * 2.2, -3.1, 1.1), MATS["rail"], verts=10)
    for i in range(7):
        x = -4.2 + i * 0.7
        cyl(f"bike_wheel_a_{i}", 0.32, 0.04, (x, -1.6, 0.33), MATS["tyre"], rot=(0, math.pi / 2, 0), verts=18)
        cyl(f"bike_wheel_b_{i}", 0.32, 0.04, (x, -2.6, 0.33), MATS["tyre"], rot=(0, math.pi / 2, 0), verts=18)
        box(f"bike_frame_{i}", (0.04, 1.0, 0.05), (x, -2.1, 0.62), MATS["bike"], rot=(0.25, 0, 0))
    # building facade below the corridors (street side) and the rest of the block
    # (stops at the auto doors: a 0.4 m sill is more than the walker's autostep)
    wall("facade_base_w", SX0 - 0.2, 2.6, -0.75, -0.7, 0, 0.4, MATS["concrete"])
    wall("facade_base_e", 4.4, CX1 + 0.15, -0.75, -0.7, 0, 0.4, MATS["concrete"])
    # a traffic cone and a parked bicycle that fell over
    cyl("cone_0", 0.16, 0.6, (6.5, -6.0, 0.3), MATS["cone"], verts=16, r2=0.03)
    # street lamps (group c)
    for i, x in enumerate((-6.0, 6.0, 18.0)):
        cyl(f"lamp_pole_{i}", 0.07, 6.0, (x, -7.6, 3.0), MATS["rail"], verts=12)
        box(f"lamp_arm_{i}", (0.1, 1.2, 0.08), (x, -7.0, 6.0), MATS["rail"])
        box(f"led_lamp_{i}", (0.25, 0.45, 0.06), (x, -6.5, 5.95), MATS["led_amber"], collection="leds")
        point("c", f"L_street_{i}", (x, -6.5, 5.8), 900, 0.2, (1.0, 0.62, 0.3))
    # the kei car (a stand-in here; C3 loads the drivable one)
    cx, cy = 12.0, -3.4
    box("car_body", (1.45, 3.35, 0.75), (cx, cy, 0.62), MATS["car"], 0.12, segs=3)
    box("car_cabin", (1.35, 2.0, 0.65), (cx, cy + 0.2, 1.3), MATS["car"], 0.1, segs=3)
    box("car_glass", (1.37, 1.6, 0.45), (cx, cy + 0.25, 1.35), MATS["glass"], 0.05)
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl(f"car_wheel_{sx}_{sy}", 0.28, 0.18, (cx + sx * 0.66, cy + sy * 1.1, 0.28), MATS["tyre"], rot=(0, math.pi / 2, 0), verts=20)
    # big soft city glow from the south (also group c)
    area("c", "L_city", (30, 10), (6, -24, 12), (6, 0, 2), 1500, (0.5, 0.6, 0.9))


def importance(ob):
    n = ob.name
    if n.startswith(("ground", "kerb", "bay_", "roof", "facade", "lamp_", "bike_")):
        return 0.35
    if n.startswith(("cor_back", "cor_end", "core_n", "core_w", "core_s", "core_e", "hall_back", "lobby_n", "lobby_e")):
        return 0.6
    return 1.0


def build():
    MATS.update(M())
    stair_core()
    for f in (2, 4):
        hall(f)
    for f in range(1, FLOORS):
        corridor(f)
    # floors without a hall: a short wall closes the stair landing to the outside
    for f in (1, 3):
        slab(f"hall_floor_{f}", HX0, HX1, 0, HY1, f * FH, MATS["floor"])
        wall(f"hall_back_{f}", HX0, HX1, HY1, HY1 + 0.2, f * FH, f * FH + FH)
    ground_floor()
    outside()
    # spawn and points the runtime needs (Blender coords; yaw in degrees around z)
    marker("mk_start", (11.5, 0.9, 4 * FH + 0.05), 90)
    marker("mk_car", (12.0, -3.4, 0.0))
    marker("mk_cp_3f", (-4.8, 0.7, 2 * FH + 0.05), 0)
    marker("mk_cp_lobby", (-1.5, 1.0, 0.05), -90)
    marker("mk_hide_vend", (-0.05, 0.55, 2 * FH + 0.05))
    # the cleaners: climbing route from the lobby to 4F and back (waypoints along the stair centre lines)
    pts = []
    for f in range(0, 4):
        z = f * FH
        pts += [(-3.35, 0.7, z), (-3.35, SYL + 0.1, z), (-3.35, SYH, z + FH / 2), (-4.1, (SYH + SY1) / 2, z + FH / 2), (-4.85, SYH, z + FH / 2), (-4.85, SYL, z + FH)]
    for i, p in enumerate(pts):
        marker(f"mk_npc_{i:02d}", p)
    return dict(lights=LIGHTS, sky=(0.02, 0.025, 0.05, 0.6))
