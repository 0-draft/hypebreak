"""
C6 level: a Japanese police interview room (取調室). About 4 x 3.5 m, 2.6 m ceiling: a steel table bolted to the floor,
two chairs facing each other, a desk lamp, a two-way mirror into a dark observation room, a wall clock, a wall AC
unit, a TV on a bracket, a steel door with a wired-glass window onto the corridor. Blender coordinates (z up).

Light groups: a = ceiling fluorescent (cold, flat), b = desk lamp (hot, harsh), c = TV + AC display + corridor
light through the door window.

Runtime contract:
  dyn_clock_hand_min / dyn_clock_hand_hr  origin at the clock centre, both pointing at 12; rotate about the wall
                                          normal (three.js local z; negative angle is clockwise as seen from the room)
  dyn_door      origin on the hinge line (floor), swings into the corridor
  dyn_coffee    paper cup, origin at the base centre
  dyn_folder    closed folder, origin at the bottom centre
  led_tv        screen plane, UV 0..1 (u to the right, v up as seen from the front)
  glass_mirror  the two-way mirror (dark); glass_door_window the wired glass in the door
"""

import math

from kit import LIGHTS, area, clear_glass, face_rot, marker, paint, point, reset_lights, rod, tiles
from lib import box, cyl, join, mat, plane, set_origin, sphere

X0, X1 = -2.0, 2.0
Y0, Y1 = -1.75, 1.75
H = 2.6
T = 0.15  # wall
DX0, DX1, DH = 0.85, 1.75, 2.05  # door opening in the north wall
MY0, MY1, MZ0, MZ1 = -0.85, 0.85, 0.95, 1.95  # mirror opening in the east wall

M: dict = {}


def mats():
    M.update(
        wall=paint("iv_wall", (0.7, 0.67, 0.58), 0.9, noise=0.25, noise_scale=5, grime=0.45, grime_h=0.35, streak=0.12),
        wall_dark=paint("iv_wall_obs", (0.2, 0.2, 0.21), 0.9, noise=0.3, noise_scale=6, grime=0.2),
        floor=tiles("iv_floor", (0.42, 0.42, 0.4), (0.36, 0.37, 0.36), size=0.45, mortar=(0.25, 0.25, 0.24), mortar_w=0.003, noise=0.5),
        ceiling=tiles("iv_ceiling", (0.82, 0.81, 0.77), (0.78, 0.77, 0.73), size=0.6, mortar=(0.55, 0.55, 0.52), mortar_w=0.008, noise=0.35, rough=0.95),
        cor_floor=tiles("iv_cor_floor", (0.3, 0.33, 0.32), (0.28, 0.3, 0.29), size=0.45, mortar=(0.2, 0.2, 0.2), mortar_w=0.003, noise=0.5),
        skirting=mat("iv_skirting", (0.16, 0.15, 0.14), 0.6, noise=0.2),
        rail=mat("iv_rail", (0.42, 0.33, 0.22), 0.55, noise=0.4, noise_scale=30),
        steel=mat("iv_steel", (0.5, 0.5, 0.49), 0.45, metal=0.7, noise=0.25, noise_scale=30),
        table_top=mat("iv_table_top", (0.56, 0.57, 0.55), 0.55, metal=0.4, noise=0.45, noise_scale=55),
        dark_steel=mat("iv_dark_steel", (0.12, 0.12, 0.13), 0.5, metal=0.6, noise=0.2),
        door=paint("iv_door", (0.48, 0.52, 0.5), 0.5, noise=0.2, noise_scale=12, grime=0.3, grime_h=0.25, metal=0.2),
        alu=mat("iv_alu", (0.62, 0.63, 0.64), 0.35, metal=0.9),
        seat=mat("iv_seat", (0.12, 0.13, 0.16), 0.8, noise=0.3, noise_scale=40),
        plastic=mat("iv_plastic", (0.86, 0.86, 0.83), 0.45, noise=0.08),
        black=mat("iv_black", (0.03, 0.03, 0.035), 0.4),
        paper=mat("iv_paper", (0.92, 0.91, 0.87), 0.9),
        manila=mat("iv_manila", (0.75, 0.6, 0.36), 0.85, noise=0.2, noise_scale=30),
        cup=mat("iv_cup", (0.93, 0.92, 0.88), 0.6),
        coffee=mat("iv_coffee", (0.07, 0.035, 0.015), 0.15),
        lamp=mat("iv_lamp_green", (0.12, 0.2, 0.15), 0.35, metal=0.3),
        wood=mat("iv_desk", (0.48, 0.4, 0.3), 0.6, noise=0.3, noise_scale=40),
        bolt=mat("iv_bolt", (0.3, 0.3, 0.3), 0.4, metal=1.0),
        mirror=mat("iv_mirror", (0.03, 0.035, 0.04), 0.05, metal=0.0),
        wired=clear_glass("iv_wired_glass", (0.85, 0.9, 0.88)),
        led_tube=mat("led_iv_tube", (1, 1, 1), 0.5, emit=(0.9, 0.96, 1.0), emit_strength=6.0),
        led_bulb=mat("led_iv_bulb", (1, 0.9, 0.7), 0.5, emit=(1.0, 0.78, 0.45), emit_strength=10.0),
        led_ac=mat("led_iv_ac", (0.3, 1, 0.6), 0.5, emit=(0.35, 1.0, 0.55), emit_strength=4.0),
        led_tv=mat("led_iv_tv", (0.2, 0.25, 0.3), 0.5, emit=(0.25, 0.32, 0.4), emit_strength=1.0),
        led_exit=mat("led_iv_exit", (0.1, 1, 0.3), 0.5, emit=(0.1, 1.0, 0.3), emit_strength=5.0),
    )


def wall(name, x0, x1, y0, y1, z0, z1, m=None):
    box(name, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m or M["wall"])


def shell():
    box("floor", (X1 - X0 + 2 * T, Y1 - Y0 + 2 * T, 0.1), (0, 0, -0.05), M["floor"])
    box("ceiling", (X1 - X0, Y1 - Y0, 0.05), (0, 0, H + 0.025), M["ceiling"])
    # walls (west, south full; north with the door; east with the mirror)
    wall("wall_w", X0 - T, X0, Y0 - T, Y1 + T, 0, H + 0.05)
    wall("wall_s", X0, X1, Y0 - T, Y0, 0, H + 0.05)
    wall("wall_n_a", X0, DX0, Y1, Y1 + T, 0, H + 0.05)
    wall("wall_n_b", DX1, X1 + T, Y1, Y1 + T, 0, H + 0.05)
    wall("wall_n_head", DX0, DX1, Y1, Y1 + T, DH, H + 0.05)
    wall("wall_e_a", X1, X1 + T, Y0 - T, MY0, 0, H + 0.05)
    wall("wall_e_b", X1, X1 + T, MY1, Y1, 0, H + 0.05)
    wall("wall_e_sill", X1, X1 + T, MY0, MY1, 0, MZ0)
    wall("wall_e_head", X1, X1 + T, MY0, MY1, MZ1, H + 0.05)
    # skirting (vinyl cove base) and a wooden chair rail
    sk, sz = 0.012, 0.08
    box("skirt_w", (sk, Y1 - Y0, sz), (X0 + sk / 2, 0, sz / 2), M["skirting"])
    box("skirt_s", (X1 - X0, sk, sz), (0, Y0 + sk / 2, sz / 2), M["skirting"])
    box("skirt_n_a", (DX0 - X0, sk, sz), ((X0 + DX0) / 2, Y1 - sk / 2, sz / 2), M["skirting"])
    box("skirt_n_b", (X1 - DX1, sk, sz), ((DX1 + X1) / 2, Y1 - sk / 2, sz / 2), M["skirting"])
    box("skirt_e", (sk, Y1 - Y0, sz), (X1 - sk / 2, 0, sz / 2), M["skirting"])
    rz, rh, rd = 0.9, 0.07, 0.02
    box("crail_w", (rd, Y1 - Y0, rh), (X0 + rd / 2, 0, rz), M["rail"], 0.005)
    box("crail_s", (X1 - X0, rd, rh), (0, Y0 + rd / 2, rz), M["rail"], 0.005)
    box("crail_n", (DX0 - X0 - 0.08, rd, rh), ((X0 + DX0 - 0.08) / 2, Y1 - rd / 2, rz), M["rail"], 0.005)
    box("crail_e_a", (rd, MY0 - Y0, rh), (X1 - rd / 2, (Y0 + MY0) / 2, rz), M["rail"], 0.005)
    box("crail_e_b", (rd, Y1 - MY1, rh), (X1 - rd / 2, (MY1 + Y1) / 2, rz), M["rail"], 0.005)
    # ceiling grid T-bars every 0.6 m
    for i in range(-3, 4):
        box(f"tbar_x_{i}", (X1 - X0, 0.022, 0.01), (0, i * 0.6, H - 0.005), M["plastic"])
    for i in range(-3, 4):
        box(f"tbar_y_{i}", (0.022, Y1 - Y0, 0.01), (i * 0.6, 0, H - 0.005), M["plastic"])


def mirror():
    # aluminium frame proud of the wall, the dark pane set into the opening
    f, d = 0.05, 0.03
    box("mir_frame_t", (d, MY1 - MY0 + 2 * f, f), (X1 - d / 2, 0, MZ1 + f / 2), M["alu"])
    box("mir_frame_b", (d, MY1 - MY0 + 2 * f, f), (X1 - d / 2, 0, MZ0 - f / 2), M["alu"])
    box("mir_frame_l", (d, f, MZ1 - MZ0), (X1 - d / 2, MY0 - f / 2, (MZ0 + MZ1) / 2), M["alu"])
    box("mir_frame_r", (d, f, MZ1 - MZ0), (X1 - d / 2, MY1 + f / 2, (MZ0 + MZ1) / 2), M["alu"])
    box("glass_mirror", (0.012, MY1 - MY0, MZ1 - MZ0), (X1 + 0.04, 0, (MZ0 + MZ1) / 2), M["mirror"], collection="glass")
    # the observation room behind it: dark walls, a desk with a recorder, a chair
    OX1 = 3.7
    box("obs_floor", (OX1 - X1, 2.8, 0.1), ((X1 + OX1) / 2, 0, -0.05), M["cor_floor"])
    box("obs_ceiling", (OX1 - X1, 2.8, 0.05), ((X1 + OX1) / 2, 0, H + 0.025), M["wall_dark"])
    wall("obs_e", OX1, OX1 + T, -1.4 - T, 1.4 + T, 0, H + 0.05, M["wall_dark"])
    wall("obs_s", X1 + T, OX1, -1.4 - T, -1.4, 0, H + 0.05, M["wall_dark"])
    wall("obs_n", X1 + T, OX1, 1.4, 1.4 + T, 0, H + 0.05, M["wall_dark"])
    wall("obs_w_s", X1 + T, X1 + T + 0.01, -1.4, Y0 - T, 0, H, M["wall_dark"])
    box("obs_desk", (0.5, 1.6, 0.04), (X1 + 0.45, 0, 0.74), M["dark_steel"])
    for sy in (-0.7, 0.7):
        box(f"obs_desk_leg_{sy}", (0.45, 0.04, 0.72), (X1 + 0.45, sy, 0.36), M["dark_steel"])
    box("obs_recorder", (0.3, 0.4, 0.08), (X1 + 0.45, 0.3, 0.8), M["black"], 0.01)
    box("obs_chair", (0.45, 0.45, 0.45), (X1 + 1.15, 0.2, 0.225), M["seat"], 0.03)


def door():
    # frame (steel, painted) and the leaf with a wired-glass window
    jt, jd = 0.05, T + 0.04
    yc = Y1 + T / 2
    box("door_jamb_l", (jt, jd, DH + jt), (DX0 - jt / 2, yc, (DH + jt) / 2), M["door"])
    box("door_jamb_r", (jt, jd, DH + jt), (DX1 + jt / 2, yc, (DH + jt) / 2), M["door"])
    box("door_head", (DX1 - DX0 + 2 * jt, jd, jt), ((DX0 + DX1) / 2, yc, DH + jt / 2), M["door"])
    w, h, t = DX1 - DX0 - 0.01, DH - 0.015, 0.045
    yl = Y1 + T - t / 2 - 0.005
    xc = (DX0 + DX1) / 2
    wx0, wx1, wz0, wz1 = xc - 0.12, xc + 0.12, 1.42, 1.78
    parts = [
        box("dl_a", (wx0 - DX0 - 0.005, t, h), ((DX0 + 0.005 + wx0) / 2, yl, h / 2 + 0.008), M["door"]),
        box("dl_b", (DX1 - 0.005 - wx1, t, h), ((wx1 + DX1 - 0.005) / 2, yl, h / 2 + 0.008), M["door"]),
        box("dl_c", (wx1 - wx0, t, wz0 - 0.008), (xc, yl, (wz0 + 0.008) / 2), M["door"]),
        box("dl_d", (wx1 - wx0, t, h + 0.008 - wz1), (xc, yl, (wz1 + h + 0.008) / 2), M["door"]),
        # lever handle, escutcheon, kick plate (room side)
        box("dl_esc", (0.05, 0.01, 0.2), (DX1 - 0.09, yl - t / 2 - 0.005, 1.02), M["alu"]),
        box("dl_lever", (0.14, 0.022, 0.022), (DX1 - 0.15, yl - t / 2 - 0.035, 1.05), M["alu"], 0.006),
        cyl("dl_lever_neck", 0.012, 0.03, (DX1 - 0.09, yl - t / 2 - 0.02, 1.05), M["alu"], rot=(math.pi / 2, 0, 0), verts=10),
        box("dl_kick", (w - 0.06, 0.004, 0.25), (xc, yl - t / 2 - 0.002, 0.14), M["alu"]),
        box("dl_closer", (0.32, 0.06, 0.06), (DX0 + 0.25, yl + t / 2 + 0.03, DH - 0.08), M["dark_steel"]),
    ]
    # glazing bead around the glass (room side)
    for k, (sx, sz, px, pz) in enumerate(
        (
            (0.28, 0.02, xc, wz1 + 0.01),
            (0.28, 0.02, xc, wz0 - 0.01),
            (0.02, 0.36, wx0 - 0.01, (wz0 + wz1) / 2),
            (0.02, 0.36, wx1 + 0.01, (wz0 + wz1) / 2),
        )
    ):
        parts.append(box(f"dl_bead_{k}", (sx, 0.012, sz), (px, yl - t / 2 - 0.006, pz), M["dark_steel"]))
    # wire mesh inside the glass (moves with the leaf)
    for i in range(1, 6):
        x = wx0 + i * (wx1 - wx0) / 6
        parts.append(box(f"dl_wire_v{i}", (0.0025, 0.004, wz1 - wz0), (x, yl, (wz0 + wz1) / 2), M["dark_steel"]))
    for i in range(1, 8):
        z = wz0 + i * (wz1 - wz0) / 8
        parts.append(box(f"dl_wire_h{i}", (wx1 - wx0, 0.004, 0.0025), (xc, yl, z), M["dark_steel"]))
    leaf = join("dyn_door", parts, "dyn")
    set_origin(leaf, (DX0 + 0.005, yl + t / 2, 0.0))
    box("glass_door_window", (wx1 - wx0, 0.006, wz1 - wz0), (xc, yl + 0.006, (wz0 + wz1) / 2), M["wired"], collection="glass")
    # switch plate and a fire alarm by the door
    # wall calendar left of the clock (sheets + a red date band) and a laminated rules notice
    plane("calendar", 0.3, 0.42, (-1.45, Y1 - 0.004, 1.65), face_rot(-90), M["paper"])
    plane("calendar_band", 0.3, 0.05, (-1.45, Y1 - 0.005, 1.82), face_rot(-90), mat("iv_red", (0.55, 0.08, 0.06), 0.7))
    for i in range(5):
        plane(f"calendar_row_{i}", 0.26, 0.004, (-1.45, Y1 - 0.005, 1.5 + i * 0.05), face_rot(-90), M["black"])
    plane("notice", 0.21, 0.297, (DX0 - 0.45, Y1 - 0.004, 1.5), face_rot(-90), M["paper"])
    box("switch", (0.07, 0.01, 0.12), (DX0 - 0.2, Y1 - 0.005, 1.2), M["plastic"], 0.003)
    box("vent_grille", (0.4, 0.01, 0.2), (-1.2, Y0 + 0.005, 2.3), M["alu"])
    for i in range(6):
        box(f"vent_slat_{i}", (0.38, 0.012, 0.008), (-1.2, Y0 + 0.012, 2.22 + i * 0.03), M["dark_steel"])
    cyl("smoke_det", 0.06, 0.03, (-0.9, 0.4, H - 0.015), M["plastic"], verts=20)
    box("outlet", (0.07, 0.01, 0.12), (X0 + 0.005, -1.0, 0.3), M["plastic"], 0.003, rot=(0, 0, math.pi / 2))


def corridor():
    # the corridor outside the door: lit, so a cold wash comes through the wired glass (group c)
    cy0, cy1 = Y1 + T, Y1 + T + 1.8
    box("cor_floor", (6.0, cy1 - cy0, 0.1), (0.8, (cy0 + cy1) / 2, -0.05), M["cor_floor"])
    box("cor_ceiling", (6.0, cy1 - cy0, 0.05), (0.8, (cy0 + cy1) / 2, H + 0.025), M["ceiling"])
    wall("cor_n", -2.2, 3.8, cy1, cy1 + T, 0, H + 0.05)
    wall("cor_w", -2.2 - T, -2.2, cy0, cy1, 0, H + 0.05)
    wall("cor_e", 3.8, 3.8 + T, cy0, cy1, 0, H + 0.05)
    box("cor_skirt", (6.0, 0.012, 0.08), (0.8, cy1 - 0.006, 0.04), M["skirting"])
    box("cor_fix", (1.2, 0.15, 0.05), (1.3, cy0 + 0.9, H - 0.025), M["steel"])
    box("led_cor_tube", (1.1, 0.06, 0.02), (1.3, cy0 + 0.9, H - 0.06), M["led_tube"], collection="leds")
    area("c", "L_corridor", (1.1, 0.1), (1.3, cy0 + 0.9, H - 0.08), (1.3, cy0 + 0.9, 0), 70, (0.88, 0.95, 1.0))
    # green exit sign down the corridor
    box("cor_exit_case", (0.36, 0.04, 0.14), (3.0, cy1 - 0.03, 2.3), M["steel"])
    box("led_cor_exit", (0.32, 0.01, 0.11), (3.0, cy1 - 0.055, 2.3), M["led_exit"], collection="leds")
    # room-number plate beside the door
    box("cor_plate", (0.2, 0.01, 0.08), (DX1 + 0.25, cy0 + 0.005, 1.75), M["plastic"])


def table():
    tz = 0.72
    box("table_top", (1.2, 0.75, 0.03), (0, 0, tz - 0.015), M["table_top"], 0.006)
    box("table_apron_n", (1.1, 0.02, 0.08), (0, 0.33, tz - 0.07), M["steel"])
    box("table_apron_s", (1.1, 0.02, 0.08), (0, -0.33, tz - 0.07), M["steel"])
    box("table_apron_e", (0.02, 0.65, 0.08), (0.55, 0, tz - 0.07), M["steel"])
    box("table_apron_w", (0.02, 0.65, 0.08), (-0.55, 0, tz - 0.07), M["steel"])
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * 0.54, sy * 0.31
            box(f"table_leg_{sx}_{sy}", (0.04, 0.04, tz - 0.03), (x, y, (tz - 0.03) / 2), M["steel"], 0.004)
            box(f"table_plate_{sx}_{sy}", (0.12, 0.12, 0.008), (x, y, 0.004), M["dark_steel"])
            for bx in (-1, 1):
                for by in (-1, 1):
                    cyl(f"table_bolt_{sx}_{sy}_{bx}_{by}", 0.008, 0.012, (x + bx * 0.04, y + by * 0.04, 0.012), M["bolt"], verts=6)
    # foot bar between legs, a cuff ring welded to the player's side
    box("table_footbar", (1.04, 0.025, 0.025), (0, 0, 0.12), M["steel"])
    from lib import torus

    torus("table_cuff_ring", 0.03, 0.006, (0.0, -0.36, tz - 0.12), M["alu"], rot=(0, math.pi / 2, 0), major=16, minor=6)


def chair(name, x, y, facing):
    """Steel stacking chair. facing: +1 sits facing +y (back toward -y), -1 the other way."""
    s = facing
    seat_z = 0.44
    box(f"{name}_seat", (0.42, 0.4, 0.05), (x, y, seat_z - 0.025), M["seat"], 0.015)
    box(f"{name}_back", (0.4, 0.03, 0.28), (x, y - s * 0.21, seat_z + 0.32), M["seat"], 0.012, rot=(-s * 0.12, 0, 0))
    for sx in (-1, 1):
        cyl(f"{name}_leg_f_{sx}", 0.011, seat_z - 0.05, (x + sx * 0.19, y + s * 0.17, (seat_z - 0.05) / 2), M["steel"], verts=8)
        cyl(f"{name}_leg_b_{sx}", 0.011, seat_z + 0.48, (x + sx * 0.19, y - s * 0.2, (seat_z + 0.48) / 2 - 0.03), M["steel"], verts=8, rot=(-s * 0.06, 0, 0))
        box(f"{name}_rail_{sx}", (0.02, 0.38, 0.02), (x + sx * 0.19, y, seat_z - 0.07), M["steel"])
        cyl(f"{name}_foot_f_{sx}", 0.014, 0.02, (x + sx * 0.19, y + s * 0.17, 0.01), M["black"], verts=8)
        cyl(f"{name}_foot_b_{sx}", 0.014, 0.02, (x + sx * 0.19, y - s * 0.22, 0.01), M["black"], verts=8)


def lamp():
    # a cheap green-shaded desk lamp on the detective's side, turned toward the player
    from mathutils import Vector

    bx, by = 0.42, 0.24
    tz = 0.72
    cyl("lamp_base", 0.085, 0.025, (bx, by, tz + 0.0125), M["lamp"], verts=24, bev=0.004)
    top = Vector((bx, by, tz + 0.42))
    rod("lamp_stem", (bx, by, tz + 0.02), top, 0.01, M["alu"])
    cyl("lamp_knuckle", 0.016, 0.03, tuple(top), M["dark_steel"], rot=(0, math.pi / 2, 0), verts=12)
    head = Vector((bx - 0.1, by - 0.2, tz + 0.48))
    rod("lamp_arm", tuple(top), tuple(head), 0.009, M["alu"])
    # shade: open cone, wide end aimed down at the player's chest
    aim = (Vector((0.0, -0.82, 1.05)) - head).normalized()
    q = aim.to_track_quat("-Z", "Y")
    c = head + aim * 0.06
    cyl("lamp_shade", 0.095, 0.15, tuple(c), M["lamp"], rot=q.to_euler(), verts=28, r2=0.03, fill="NOTHING")
    cyl("lamp_shade_cap", 0.034, 0.02, tuple(c - aim * 0.075), M["lamp"], rot=q.to_euler(), verts=16)
    bulb = tuple(c - aim * 0.02)
    sphere("led_lamp", 0.028, bulb, M["led_bulb"], collection="leds", seg=12)
    point("b", "L_lamp", bulb, 45, 0.015, (1.0, 0.78, 0.5))
    return bulb


def props():
    tz = 0.72
    # paper cup of vending coffee on the player's side
    cup = cyl("dyn_coffee", 0.04, 0.095, (-0.22, -0.16, tz + 0.0475), M["cup"], verts=20, r2=0.03, collection="dyn")
    surf = cyl("coffee_surface", 0.037, 0.002, (-0.22, -0.16, tz + 0.082), M["coffee"], verts=20, collection="dyn")
    cup = join("dyn_coffee", [cup, surf], "dyn")
    set_origin(cup, (-0.22, -0.16, tz))
    # closed folder at the detective's right hand
    fo = box("dyn_folder", (0.24, 0.315, 0.012), (0.12, 0.18, tz + 0.006), M["manila"], 0.002, collection="dyn")
    tab = box("folder_tab", (0.08, 0.02, 0.003), (0.17, 0.345, tz + 0.0115), M["manila"], collection="dyn")
    label = box("folder_label", (0.1, 0.04, 0.001), (0.12, 0.12, tz + 0.0125), M["paper"], collection="dyn")
    fo = join("dyn_folder", [fo, tab, label], "dyn")
    set_origin(fo, (0.12, 0.18, tz))
    # a ballpoint pen and a blank statement form
    plane("form", 0.21, 0.297, (-0.35, 0.1, tz + 0.001), material=M["paper"])
    cyl("pen", 0.004, 0.14, (-0.18, 0.12, tz + 0.005), M["black"], rot=(0, math.pi / 2, 0.3), verts=8)


def clock():
    cx, cy, cz = -0.7, Y1 - 0.022, 2.05
    r = 0.155
    cyl("clock_case", r + 0.015, 0.04, (cx, cy, cz), M["black"], rot=(math.pi / 2, 0, 0), verts=40, bev=0.005)
    cyl("clock_face", r, 0.002, (cx, cy - 0.021, cz), M["paper"], rot=(math.pi / 2, 0, 0), verts=40)
    for i in range(60):
        a = math.radians(i * 6)
        big = i % 5 == 0
        ln = 0.025 if big else 0.01
        rr = r - 0.012 - ln / 2
        box(
            f"clock_tick_{i}",
            (0.006 if big else 0.0025, 0.001, ln),
            (cx + math.sin(a) * rr, cy - 0.023, cz + math.cos(a) * rr),
            M["black"],
            rot=(0, a, 0),
        )
    yb = cy - 0.026
    hr = box("dyn_clock_hand_hr", (0.012, 0.002, 0.085), (cx, yb, cz + 0.085 / 2 - 0.015), M["black"], collection="dyn")
    set_origin(hr, (cx, yb, cz))
    mn = box("dyn_clock_hand_min", (0.008, 0.002, 0.13), (cx, yb - 0.003, cz + 0.13 / 2 - 0.02), M["black"], collection="dyn")
    set_origin(mn, (cx, yb - 0.003, cz))
    cyl("clock_pin", 0.008, 0.008, (cx, yb - 0.007, cz), M["alu"], rot=(math.pi / 2, 0, 0), verts=12)


def ac():
    # wall split unit high on the west wall, display facing the room
    x = X0 + 0.13
    box("ac_body", (0.24, 0.82, 0.28), (x, -0.55, 2.3), M["plastic"], 0.03, segs=3)
    box("ac_louver", (0.02, 0.7, 0.05), (x + 0.12, -0.55, 2.19), M["dark_steel"], 0.005)
    box("ac_stain", (0.004, 0.3, 0.12), (X0 + 0.002, -0.4, 2.08), mat("iv_stain", (0.45, 0.4, 0.3), 0.9, noise=0.5, noise_scale=20))
    box("led_ac", (0.004, 0.05, 0.018), (x + 0.121, -0.3, 2.32), M["led_ac"], collection="leds")
    point("c", "L_ac", (x + 0.14, -0.3, 2.32), 0.15, 0.01, (0.4, 1.0, 0.6))
    # drain pipe down the wall
    cyl("ac_pipe", 0.012, 0.45, (X0 + 0.03, -0.92, 1.95), M["plastic"], verts=10)


def tv():
    # TV on a tilting wall bracket, west wall, turned toward the player's chair
    phi = -38.0
    px, py, pz = X0 + 0.32, 0.85, 2.0
    box("tv_bracket_plate", (0.01, 0.12, 0.2), (X0 + 0.005, py, pz), M["dark_steel"])
    box("tv_bracket_arm", (0.26, 0.04, 0.04), (X0 + 0.14, py - 0.03, pz), M["dark_steel"], rot=(0, 0, math.radians(-12)))
    a = math.radians(phi)
    box("tv_body", (0.045, 0.76, 0.45), (px, py, pz), M["black"], 0.008, rot=(0, 0, a))
    nx, ny = math.cos(a), math.sin(a)
    sx, sy = px + nx * 0.024, py + ny * 0.024
    plane("led_tv", 0.72, 0.405, (sx, sy, pz), face_rot(phi), M["led_tv"], collection="leds")
    area("c", "L_tv", (0.7, 0.4), (sx + nx * 0.02, sy + ny * 0.02, pz), (sx + nx * 3, sy + ny * 3, pz - 0.6), 9, (0.55, 0.7, 1.0))


def side_desk():
    # the recording officer's desk in the south-west corner, laptop closed
    x, y = -1.45, -1.38
    box("sdesk_top", (0.9, 0.6, 0.03), (x, y, 0.715), M["wood"], 0.004)
    for sx in (-1, 1):
        box(f"sdesk_side_{sx}", (0.03, 0.56, 0.7), (x + sx * 0.42, y, 0.35), M["steel"])
    box("sdesk_modesty", (0.82, 0.02, 0.35), (x, y - 0.27, 0.5), M["steel"])
    box("laptop", (0.33, 0.23, 0.02), (x + 0.05, y + 0.05, 0.74), M["dark_steel"], 0.006)
    for i in range(3):
        box(f"sdesk_papers_{i}", (0.21, 0.297, 0.004), (x - 0.27, y + 0.02, 0.732 + i * 0.004), M["paper"], rot=(0, 0, 0.05 * i))
    chair("schair", x + 0.05, y + 0.55, -1)


def ceiling_light():
    # a two-tube recessed troffer over the table
    box("troffer", (1.25, 0.32, 0.04), (0, 0, H - 0.02), M["plastic"])
    for i, dy in enumerate((-0.07, 0.07)):
        cyl(f"led_tube_{i}", 0.013, 1.15, (0, dy, H - 0.055), M["led_tube"], rot=(0, math.pi / 2, 0), verts=10, collection="leds")
    for i in range(5):
        box(f"troffer_louver_{i}", (0.008, 0.3, 0.03), (-0.5 + i * 0.25, 0, H - 0.055), M["alu"])
    area("a", "L_troffer", (1.15, 0.25), (0, 0, H - 0.075), (0, 0, 0), 140, (0.9, 0.96, 1.0))


def importance(ob):
    n = ob.name
    if n.startswith(("obs_", "cor_")):
        return 0.45
    if n.startswith(("table_bolt", "clock_tick", "dl_wire", "tbar_")):
        return 0.6
    return 1.0


def build():
    reset_lights()
    mats()
    shell()
    mirror()
    door()
    corridor()
    table()
    chair("chair_player", 0.0, -0.82, 1)
    chair("chair_det", 0.0, 0.85, -1)
    bulb = lamp()
    props()
    clock()
    ac()
    tv()
    side_desk()
    ceiling_light()
    marker("mk_player", (0.0, -0.82, 0.0), 90)
    marker("mk_detective", (0.0, 0.85, 0.0), -90)
    marker("mk_lamp", bulb)
    marker("mk_cam_mirror", (X1 + 0.75, 0.0, 1.5), 180)
    return dict(lights=LIGHTS, sky=None)
