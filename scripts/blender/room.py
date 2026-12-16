"""
The player's room ("ghost", a one-room apartment at night) for one era.

Blender is Z-up, metres. The camera sits in the chair at about (0, -0.55, 1.18) looking +Y at the desk;
the window is in the front wall (y = 0.9) behind the monitors, with the city and the company tower outside.

Object naming is the contract with the runtime (src/view3d):
  screen_main, screen_side, screen_phone   emissive screens, UV0 = 0..1 across the display
  dyn_*                                    separate nodes the runtime animates (pivot = object origin)
  led_*                                    tiny emissive parts the runtime colours
  everything else                          merged into one baked mesh
"""

import math

import bpy
from lib import tabby, bevel, bm_mesh, box, coll, cyl, join, mat, plane, rot, set_origin, smooth, sphere, torus, wood, apply_all
from mathutils import Vector

ROOM = dict(x0=-1.75, x1=1.75, y0=-2.3, y1=0.9, h=2.45, wall=0.12)
DESK_Z = 0.74
WIN = dict(x0=-1.05, x1=1.05, z0=0.98, z1=2.2)

# per-era screen specs: visible display size (m) and whether the side screen is portrait
SCREENS = {
    "2026": dict(main=(0.62, 0.3875), side=(0.30, 0.48), side_portrait=True),
    "2016": dict(main=(0.60, 0.3375), side=(0.29, 0.465), side_portrait=True),
    "2008": dict(main=(0.47, 0.294), side=(0.25, 0.40), side_portrait=True),
    "1999": dict(main=(0.36, 0.27), side=(0.24, 0.18), side_portrait=False),
}


def materials():
    return dict(
        wall=mat("wall", (0.62, 0.6, 0.56), 0.9, noise=0.15, noise_scale=8),
        ceil=mat("ceil", (0.7, 0.69, 0.66), 0.95),
        floor=wood("floor", (0.42, 0.28, 0.17), (0.26, 0.15, 0.08), 1.5, planks=True),
        desk=wood("desk", (0.52, 0.37, 0.23), (0.33, 0.21, 0.11), 2.5),
        steel=mat("steel", (0.08, 0.08, 0.09), 0.35, 0.8),
        alu=mat("alu", (0.55, 0.56, 0.58), 0.3, 1.0),
        plastic=mat("plastic", (0.035, 0.035, 0.04), 0.45),
        plastic_gray=mat("plastic_gray", (0.2, 0.2, 0.21), 0.5),
        beige=mat("beige", (0.72, 0.68, 0.58), 0.5, noise=0.08, noise_scale=60),
        glass_black=mat("glass_black", (0.005, 0.005, 0.006), 0.1),
        frame=mat("frame", (0.78, 0.78, 0.76), 0.5),
        blind=mat("blind", (0.75, 0.74, 0.7), 0.6),
        fabric=mat("fabric", (0.12, 0.13, 0.16), 0.95, noise=0.3, noise_scale=120),
        bed=mat("bed", (0.32, 0.34, 0.4), 0.95, noise=0.25, noise_scale=30),
        rug=mat("rug", (0.2, 0.09, 0.08), 0.98, noise=0.4, noise_scale=90),
        mug=mat("mug", (0.85, 0.84, 0.8), 0.25),
        coffee=mat("coffee", (0.06, 0.03, 0.015), 0.1),
        paper=mat("paper", (0.86, 0.85, 0.8), 0.9),
        note=mat("note", (0.95, 0.85, 0.25), 0.9),
        note_pink=mat("note_pink", (0.95, 0.45, 0.6), 0.9),
        book_r=mat("book_r", (0.45, 0.08, 0.07), 0.7),
        book_b=mat("book_b", (0.08, 0.16, 0.35), 0.7),
        book_g=mat("book_g", (0.12, 0.28, 0.16), 0.7),
        book_y=mat("book_y", (0.75, 0.6, 0.15), 0.7),
        can=mat("can", (0.12, 0.55, 0.25), 0.25, 0.9),
        can2=mat("can2", (0.1, 0.1, 0.12), 0.25, 0.9),
        pot=mat("pot", (0.55, 0.3, 0.2), 0.8),
        leaf=mat("leaf", (0.25, 0.3, 0.1), 0.7),
        dead_leaf=mat("dead_leaf", (0.4, 0.3, 0.12), 0.8),
        soil=mat("soil", (0.08, 0.05, 0.03), 1.0),
        cat=tabby("cat", (0.8, 0.42, 0.15), (0.55, 0.25, 0.07)),
        cat_white=mat("cat_white", (0.9, 0.88, 0.84), 0.9),
        cat_dark=mat("cat_dark", (0.05, 0.03, 0.02), 0.6),
        cushion=mat("cushion", (0.45, 0.12, 0.14), 0.95, noise=0.2, noise_scale=50),
        door=mat("door", (0.55, 0.5, 0.44), 0.6),
        cable=mat("cable", (0.02, 0.02, 0.02), 0.5),
        poster=mat("poster", (0.1, 0.05, 0.12), 0.8),
        poster_sun=mat("poster_sun", (0.9, 0.35, 0.3), 0.8),
        poster_grid=mat("poster_grid", (0.4, 0.15, 0.6), 0.8),
        clock_face=mat("clock_face", (0.9, 0.9, 0.86), 0.6),
        ac=mat("ac", (0.88, 0.88, 0.86), 0.5),
        hoodie=mat("hoodie", (0.16, 0.16, 0.18), 0.95, noise=0.3, noise_scale=80),
        pizza=mat("pizza", (0.62, 0.45, 0.28), 0.9, noise=0.2, noise_scale=20),
        screen_off=mat("screen", (0.0, 0.0, 0.0), 0.2, emit=(1, 1, 1), emit_strength=0.0),
        led=mat("led", (0.0, 0.0, 0.0), 0.3, emit=(0.2, 1, 0.4), emit_strength=2.0),
        bulb=mat("bulb", (1, 0.9, 0.7), 0.3, emit=(1, 0.85, 0.6), emit_strength=8.0),
        rgb=mat("rgb", (0, 0, 0), 0.3, emit=(0.6, 0.2, 1.0), emit_strength=3.0),
    )


# ------------------------------------------------------------------ shell


def shell(M):
    R = ROOM
    w = R["wall"]
    out = []
    out.append(box("floor", (R["x1"] - R["x0"], R["y1"] - R["y0"], 0.04), (0, (R["y0"] + R["y1"]) / 2, -0.02), M["floor"]))
    out.append(box("ceiling", (R["x1"] - R["x0"], R["y1"] - R["y0"], 0.04), (0, (R["y0"] + R["y1"]) / 2, R["h"] + 0.02), M["ceil"]))
    cy = (R["y0"] + R["y1"]) / 2
    ly = R["y1"] - R["y0"]
    out.append(box("wall_l", (w, ly, R["h"]), (R["x0"] - w / 2, cy, R["h"] / 2), M["wall"]))
    out.append(box("wall_r", (w, ly, R["h"]), (R["x1"] + w / 2, cy, R["h"] / 2), M["wall"]))
    out.append(box("wall_b", (R["x1"] - R["x0"] + 2 * w, w, R["h"]), (0, R["y0"] - w / 2, R["h"] / 2), M["wall"]))
    # front wall with the window opening
    fy = R["y1"] + w / 2
    full = R["x1"] - R["x0"] + 2 * w
    out.append(box("wall_f_bot", (full, w, WIN["z0"]), (0, fy, WIN["z0"] / 2), M["wall"]))
    out.append(box("wall_f_top", (full, w, R["h"] - WIN["z1"]), (0, fy, (R["h"] + WIN["z1"]) / 2), M["wall"]))
    side = (full - (WIN["x1"] - WIN["x0"])) / 2
    out.append(box("wall_f_l", (side, w, WIN["z1"] - WIN["z0"]), (R["x0"] - w + side / 2, fy, (WIN["z0"] + WIN["z1"]) / 2), M["wall"]))
    out.append(box("wall_f_r", (side, w, WIN["z1"] - WIN["z0"]), (R["x1"] + w - side / 2, fy, (WIN["z0"] + WIN["z1"]) / 2), M["wall"]))
    # skirting
    for name, size, loc in [
        ("skirt_l", (0.012, ly, 0.07), (R["x0"] + 0.006, cy, 0.035)),
        ("skirt_r", (0.012, ly, 0.07), (R["x1"] - 0.006, cy, 0.035)),
        ("skirt_b", (R["x1"] - R["x0"], 0.012, 0.07), (0, R["y0"] + 0.006, 0.035)),
        ("skirt_f", (R["x1"] - R["x0"], 0.012, 0.07), (0, R["y1"] - 0.006, 0.035)),
    ]:
        out.append(box(name, size, loc, M["frame"]))
    # ceiling light (off: the room is lit by screens)
    out.append(cyl("ceiling_lamp", 0.22, 0.06, (0, -0.6, R["h"] - 0.03), M["ac"], verts=48, bev=0.01))
    return out


def window(M):
    out = []
    x0, x1, z0, z1 = WIN["x0"], WIN["x1"], WIN["z0"], WIN["z1"]
    y = ROOM["y1"] + ROOM["wall"] * 0.5
    t = 0.045
    # aluminium sash frame: outer frame + centre mullion (Japanese sliding window)
    out.append(box("win_frame_b", (x1 - x0, 0.1, t), (0, y, z0 + t / 2), M["frame"], 0.004))
    out.append(box("win_frame_t", (x1 - x0, 0.1, t), (0, y, z1 - t / 2), M["frame"], 0.004))
    out.append(box("win_frame_l", (t, 0.1, z1 - z0), (x0 + t / 2, y, (z0 + z1) / 2), M["frame"], 0.004))
    out.append(box("win_frame_r", (t, 0.1, z1 - z0), (x1 - t / 2, y, (z0 + z1) / 2), M["frame"], 0.004))
    out.append(box("win_mullion", (0.05, 0.07, z1 - z0 - 2 * t), (0.02, y - 0.012, (z0 + z1) / 2), M["frame"], 0.004))
    out.append(box("win_mullion2", (0.05, 0.07, z1 - z0 - 2 * t), (-0.02, y + 0.022, (z0 + z1) / 2), M["frame"], 0.004))
    # sill inside
    out.append(box("win_sill", (x1 - x0 + 0.12, 0.2, 0.03), (0, ROOM["y1"] - 0.06, z0 - 0.015), M["frame"], 0.006))
    # venetian blind pulled most of the way up, a little crooked, cord hanging
    for i in range(14):
        out.append(box(f"blind_{i}", (x1 - x0 - 0.08, 0.05, 0.004), (0, ROOM["y1"] - 0.035, z1 - 0.05 - i * 0.011), M["blind"], rot=(math.radians(8), math.radians(0.8), 0)))
    out.append(box("blind_rail", (x1 - x0 - 0.04, 0.06, 0.03), (0, ROOM["y1"] - 0.035, z1 - 0.02), M["frame"], 0.004))
    out.append(cyl("blind_cord", 0.0025, 0.75, (x1 - 0.12, ROOM["y1"] - 0.06, z1 - 0.45), M["blind"], verts=6))
    # air conditioner above the window (every Japanese apartment)
    ac = box("ac_body", (0.8, 0.24, 0.27), (0.35, ROOM["y1"] - 0.12, ROOM["h"] - 0.2), M["ac"], 0.04, segs=4)
    out.append(ac)
    out.append(box("ac_vent", (0.68, 0.02, 0.03), (0.35, ROOM["y1"] - 0.245, ROOM["h"] - 0.31), M["plastic_gray"], 0.006))
    out.append(box("led_ac", (0.012, 0.004, 0.006), (0.7, ROOM["y1"] - 0.242, ROOM["h"] - 0.26), M["led"], collection="leds"))
    return out


# ------------------------------------------------------------------ furniture


def desk(M):
    out = []
    z = DESK_Z
    out.append(box("desk_top", (1.9, 0.75, 0.032), (0, 0.5, z - 0.016), M["desk"], 0.004, segs=3))
    for sx in (-1, 1):
        x = sx * 0.85
        out.append(box(f"desk_leg_{sx}", (0.06, 0.06, z - 0.06), (x, 0.5, (z - 0.06) / 2 + 0.03), M["steel"], 0.006))
        out.append(box(f"desk_foot_{sx}", (0.07, 0.66, 0.03), (x, 0.5, 0.015), M["steel"], 0.008))
        out.append(box(f"desk_arm_{sx}", (0.05, 0.6, 0.03), (x, 0.5, z - 0.05), M["steel"], 0.006))
    out.append(box("desk_beam", (1.64, 0.05, 0.06), (0, 0.62, z - 0.07), M["steel"], 0.006))
    # cable tray under the desk
    out.append(box("desk_tray", (0.9, 0.12, 0.05), (0, 0.78, z - 0.09), M["steel"], 0.003))
    return out


def chair_and_room(M):
    out = []
    # bed in the back-left corner
    out.append(box("bed_frame", (1.0, 2.0, 0.3), (-1.2, -1.2, 0.15), M["desk"], 0.01))
    out.append(box("bed_mattress", (0.96, 1.96, 0.18), (-1.2, -1.2, 0.39), M["bed"], 0.05, segs=4))
    out.append(box("bed_pillow", (0.55, 0.36, 0.12), (-1.2, -2.0, 0.53), M["mug"], 0.05, segs=4))
    out.append(box("bed_blanket", (0.98, 1.1, 0.06), (-1.2, -0.85, 0.5), M["hoodie"], 0.03, rot=(0, math.radians(2), math.radians(-3)), segs=3))
    # rug under the chair
    out.append(box("rug", (1.5, 1.1, 0.012), (0.1, -0.35, 0.006), M["rug"], 0.004))
    # door behind, with a little window of light under it
    out.append(box("door", (0.82, 0.04, 2.0), (1.0, ROOM["y0"] + 0.02, 1.0), M["door"], 0.006))
    out.append(cyl("door_knob", 0.025, 0.06, (0.68, ROOM["y0"] + 0.07, 0.95), M["alu"], rot=(math.radians(90), 0, 0), verts=16))
    for name, size, loc in [
        ("door_trim_l", (0.05, 0.02, 2.05), (0.565, ROOM["y0"] + 0.01, 1.025)),
        ("door_trim_r", (0.05, 0.02, 2.05), (1.435, ROOM["y0"] + 0.01, 1.025)),
        ("door_trim_t", (0.92, 0.02, 0.05), (1.0, ROOM["y0"] + 0.01, 2.025)),
    ]:
        out.append(box(name, size, loc, M["frame"]))
    # light switch
    out.append(box("switch", (0.07, 0.01, 0.11), (0.4, ROOM["y0"] + 0.005, 1.2), M["ac"], 0.004))
    # bookshelf on the right wall
    sx = ROOM["x1"] - 0.15
    for i, z in enumerate((0.02, 0.4, 0.78, 1.16)):
        out.append(box(f"shelf_{i}", (0.3, 0.8, 0.02), (sx, -0.6, z + 0.01), M["desk"], 0.002))
    out.append(box("shelf_side_a", (0.3, 0.02, 1.2), (sx, -0.2, 0.6), M["desk"], 0.002))
    out.append(box("shelf_side_b", (0.3, 0.02, 1.2), (sx, -1.0, 0.6), M["desk"], 0.002))
    cols = ["book_r", "book_b", "book_g", "book_y", "plastic_gray"]
    k = 0
    for i, z in enumerate((0.04, 0.42, 0.8)):
        y = -0.98
        while y < -0.26:
            k += 1
            th = 0.025 + (k * 37 % 5) * 0.008
            hgt = 0.22 + (k * 13 % 7) * 0.018
            tilt = 8 if k % 11 == 0 else 0
            out.append(box(f"book_{k}", (0.2, th, hgt), (sx + 0.02, y + th / 2, z + hgt / 2), M[cols[k * 7 % len(cols)]], 0.002, rot=(math.radians(tilt), 0, 0)))
            y += th + 0.003
            if k % 9 == 0:
                y += 0.06
    # poster on the right wall: synthwave sunset over a grid
    px = ROOM["x1"] - 0.004
    out.append(plane("poster", 0.6, 0.84, (px, 0.1, 1.55), rot(90, 0, -90), M["poster"]))
    out.append(cyl("poster_sun", 0.17, 0.002, (px - 0.002, 0.1, 1.68), M["poster_sun"], rot=(0, math.radians(90), 0), verts=48))
    for i in range(6):
        out.append(box(f"poster_line_{i}", (0.002, 0.5, 0.006), (px - 0.003, 0.1, 1.38 - i * 0.04), M["poster_grid"]))
    # wall clock on the left wall: face is baked, hands are dyn_* (runtime shows the mission time)
    cx = ROOM["x0"] + 0.03
    out.append(cyl("clock_rim", 0.16, 0.05, (cx, 0.0, 1.85), M["plastic"], rot=(0, math.radians(90), 0), verts=48, bev=0.008))
    out.append(cyl("clock_face", 0.145, 0.004, (cx + 0.026, 0.0, 1.85), M["clock_face"], rot=(0, math.radians(90), 0), verts=48))
    for i in range(12):
        a = i / 12 * math.tau
        L = 0.03 if i % 3 == 0 else 0.015
        out.append(box(f"clock_tick_{i}", (0.003, 0.006, L), (cx + 0.029, math.sin(a) * 0.12, 1.85 + math.cos(a) * 0.12), M["plastic"], rot=(-a, 0, 0)))
    for name, L, wdt in (("dyn_clock_h", 0.075, 0.009), ("dyn_clock_m", 0.11, 0.006)):
        h = box(name, (0.003, wdt, L), (cx + 0.033, 0.0, 1.85 + L / 2 - 0.012), M["plastic"], collection="dyn")
        set_origin(h, (cx + 0.033, 0.0, 1.85))
    return out


# ------------------------------------------------------------------ desk items


def monitors(M, era: str):
    """Monitors for the era. Screens are separate objects with clean 0..1 UVs."""
    S = SCREENS[era]
    out = []
    mw, mh = S["main"]
    sw, sh = S["side"]
    if era == "1999":
        # beige CRT: deep tapered body, screen set into a thick bezel
        cz = DESK_Z + 0.07 + 0.2
        bez = 0.05
        out.append(box("mon_bezel", (mw + 2 * bez, 0.06, mh + 2 * bez), (0, 0.38, cz), M["beige"], 0.015, segs=3))
        out.append(cyl("mon_body", 0.25, 0.36, (0, 0.59, cz - 0.01), M["beige"], rot=(math.radians(-90), 0, 0), verts=4, r2=0.15, bev=0.02))
        bpy.context.active_object.rotation_euler = (math.radians(-90), 0, math.radians(45))
        apply_all(bpy.context.active_object)
        out.append(box("mon_base", (0.3, 0.26, 0.07), (0, 0.52, DESK_Z + 0.035), M["beige"], 0.02, segs=3))
        out.append(box("mon_power", (0.018, 0.01, 0.018), (mw / 2, 0.348, cz - mh / 2 - 0.028), M["plastic_gray"], 0.003))
        out.append(box("led_power", (0.006, 0.004, 0.006), (mw / 2 - 0.03, 0.348, cz - mh / 2 - 0.028), M["led"], collection="leds"))
        main = screen("screen_main", mw, mh, (0, 0.348, cz), curved=0.012)
        # small second CRT on the right, turned towards the chair
        sz = DESK_Z + 0.05 + 0.16
        sx = 0.62
        ang = -22
        r = math.radians(ang)
        side_parts = [
            box("mon2_bezel", (sw + 0.08, 0.05, sh + 0.08), (0, 0, 0), M["beige"], 0.012, segs=3),
            box("mon2_body", (0.28, 0.28, 0.24), (0, 0.16, -0.005), M["beige"], 0.03, segs=3),
            box("mon2_base", (0.22, 0.2, 0.05), (0, 0.12, -0.165), M["beige"], 0.015),
        ]
        side = screen("screen_side", sw, sh, (0, -0.026, 0), curved=0.01)
        for p in side_parts + [side]:
            p.location = Vector((sx + p.location.x * math.cos(r) - p.location.y * math.sin(r), 0.45 + p.location.x * math.sin(r) + p.location.y * math.cos(r), sz + p.location.z))
            p.rotation_euler = (0, 0, r)
            apply_all(p)
        out += side_parts
        return out
    thick = {"2026": 0.012, "2016": 0.018, "2008": 0.045}[era]
    bez = {"2026": 0.008, "2016": 0.016, "2008": 0.03}[era]
    body = M["plastic"] if era != "2008" else M["plastic_gray"]
    cz = DESK_Z + 0.2 + mh / 2
    out.append(box("mon_bezel", (mw + 2 * bez, thick, mh + 2 * bez + (0.02 if era == "2008" else 0.012)), (0, 0.42, cz - (0.01 if era == "2008" else 0.006)), body, 0.004, segs=2))
    out.append(box("mon_back", (mw * 0.7, 0.04 if era != "2026" else 0.03, mh * 0.6), (0, 0.42 + thick / 2 + 0.02, cz), body, 0.02, segs=3))
    if era == "2026":
        # monitor arm clamped to the back of the desk
        out.append(cyl("arm_post", 0.018, 0.42, (0, 0.82, DESK_Z + 0.21), M["alu"], verts=24))
        out.append(box("arm_clamp", (0.07, 0.08, 0.05), (0, 0.82, DESK_Z + 0.02), M["alu"], 0.006))
        out.append(box("arm_a", (0.04, 0.28, 0.03), (0, 0.67, DESK_Z + 0.38), M["alu"], 0.01, rot=(math.radians(-12), 0, 0)))
        out.append(cyl("arm_joint", 0.022, 0.05, (0, 0.54, cz - 0.02), M["alu"], verts=24))
    else:
        out.append(box("mon_neck", (0.06, 0.03, 0.22), (0, 0.48, DESK_Z + 0.12), body, 0.008))
        out.append(box("mon_foot", (0.26 if era == "2016" else 0.3, 0.2, 0.015), (0, 0.46, DESK_Z + 0.0075), body, 0.006))
    out.append(box("mon_logo", (0.03, 0.002, 0.004), (0, 0.42 - thick / 2 - 0.001, cz - mh / 2 - bez * 0.6), M["plastic_gray"]))
    out.append(box("led_power", (0.004, 0.003, 0.003), (mw / 2 - 0.01, 0.42 - thick / 2 - 0.001, cz - mh / 2 - bez * 0.55), M["led"], collection="leds"))
    main = screen("screen_main", mw, mh, (0, 0.42 - thick / 2 - 0.0012, cz))
    # side monitor, portrait, turned towards the chair
    sx = mw / 2 + 0.2 + (0.04 if era == "2008" else 0.0)
    r = math.radians(-28)
    sz = DESK_Z + 0.17 + sh / 2
    parts = [
        box("mon2_bezel", (sw + 2 * bez, thick, sh + 2 * bez), (0, 0, 0), body, 0.004),
        box("mon2_back", (sw * 0.6, 0.03, sh * 0.5), (0, thick / 2 + 0.015, 0), body, 0.015),
        box("mon2_neck", (0.05, 0.03, 0.2), (0, 0.05, -sh / 2 - 0.05), body, 0.006),
        box("mon2_foot", (0.2, 0.18, 0.015), (0, 0.04, -sh / 2 - 0.16), body, 0.006),
    ]
    side = screen("screen_side", sw, sh, (0, -thick / 2 - 0.0012, 0))
    for p in parts + [side]:
        p.location = Vector((sx + p.location.x * math.cos(r) - p.location.y * math.sin(r), 0.4 + p.location.x * math.sin(r) + p.location.y * math.cos(r), sz + p.location.z))
        p.rotation_euler = (0, 0, r)
        apply_all(p)
    out += parts
    return out


def screen(name: str, w: float, h: float, loc, curved: float = 0.0):
    """A display surface facing -Y (towards the chair). UV (0,0) bottom-left .. (1,1) top-right as seen from the front."""
    nx, ny = (24, 16) if curved else (1, 1)

    def build(bm):
        verts = {}
        for j in range(ny + 1):
            for i in range(nx + 1):
                u, v = i / nx, j / ny
                x = (u - 0.5) * w
                z = (v - 0.5) * h
                # CRT bulge towards the viewer
                y = -curved * (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2) if curved else 0.0
                verts[i, j] = bm.verts.new((x, y, z))
        uvl = bm.loops.layers.uv.new("UVMap")
        for j in range(ny):
            for i in range(nx):
                # counter-clockwise seen from -Y, so the normal faces the chair
                quad = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                f = bm.faces.new([verts[q] for q in quad])
                for loop, q in zip(f.loops, quad):
                    loop[uvl].uv = (q[0] / nx, q[1] / ny)

    ob = bm_mesh(name, build, bpy.data.materials["screen"], "screens")
    ob.location = loc
    if curved:
        smooth(ob, 80)
    return ob


def keyboard(M, era: str):
    out = []
    kz = DESK_Z
    ky = 0.25
    beige = era == "1999"
    case = M["beige"] if beige else M["plastic"]
    cap = M["beige"] if beige else M["plastic_gray"]
    w = 0.44 if era in ("1999", "2008") else 0.36
    out.append(box("kb_case", (w, 0.135, 0.022), (-0.04, ky, kz + 0.011), case, 0.006, rot=(math.radians(3), 0, 0), segs=3))
    left = -0.04 - w / 2 + 0.012
    right = -0.04 + w / 2 - 0.012
    u = (right - left) / 15.0
    caps = []
    # five rows with the staggered offsets of a real board; the last key of each row stretches to the edge
    for r_i, (off, last) in enumerate(((0.0, 2.0), (1.5, 1.5), (1.75, 2.25), (2.25, 2.75), (1.25, 0.0))):
        y = ky + 0.04 - r_i * u
        zc = kz + 0.025 + (4 - r_i) * 0.0009
        x = left
        if r_i == 4:
            # bottom row: modifiers, a long space bar, modifiers
            for kw in (1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25):
                caps.append(box(f"kc_{r_i}_{len(caps)}", (kw * u - u * 0.14, u * 0.86, 0.008), (x + kw * u / 2, y, zc), cap, 0.002, segs=1))
                x += kw * u
            continue
        if off:
            caps.append(box(f"kc_{r_i}_m", (off * u - u * 0.14, u * 0.86, 0.008), (x + off * u / 2, y, zc), cap, 0.002, segs=1))
            x += off * u
        while right - x > last * u + 0.5 * u:
            caps.append(box(f"kc_{r_i}_{len(caps)}", (u * 0.86, u * 0.86, 0.008), (x + u / 2, y, zc), cap, 0.002, segs=1))
            x += u
        caps.append(box(f"kc_{r_i}_e", (right - x - u * 0.14, u * 0.86, 0.008), ((x + right) / 2, y, zc), cap, 0.002, segs=1))
    out.append(join("keyboard_caps", caps))
    # mouse + pad
    out.append(box("mousepad", (0.26, 0.21, 0.003), (0.36, 0.25, kz + 0.0015), M["fabric"], 0.002))
    ms = sphere("mouse", 0.03, (0.36, 0.25, kz + 0.012), M["plastic"] if not beige else M["beige"], scale=(1.0, 1.75, 0.55))
    out.append(ms)
    if era != "2026":
        out.append(cyl("mouse_cable", 0.002, 0.3, (0.36, 0.45, kz + 0.004), M["cable"], rot=(math.radians(90), 0, 0), verts=6))
    return out


def lamp(M):
    """Architect lamp in the back-left corner; the bulb is a bake light source (lamp group)."""
    out = []
    bx, by = -0.72, 0.72
    out.append(cyl("lamp_base", 0.075, 0.025, (bx, by, DESK_Z + 0.0125), M["steel"], verts=40, bev=0.006))
    a1 = (bx, by, DESK_Z + 0.02)
    a2 = (bx + 0.05, by - 0.1, DESK_Z + 0.42)
    a3 = (bx + 0.25, by - 0.28, DESK_Z + 0.5)
    for i, (p, q) in enumerate(((a1, a2), (a2, a3))):
        pv, qv = Vector(p), Vector(q)
        d = qv - pv
        ob = cyl(f"lamp_arm_{i}", 0.009, d.length, (pv + qv) / 2, M["steel"], verts=12)
        ob.rotation_mode = "QUATERNION"
        ob.rotation_quaternion = d.to_track_quat("Z", "Y")
        apply_all(ob)
        out.append(ob)
    out.append(sphere("lamp_joint", 0.018, a2, M["steel"], seg=16))
    # shade: wide opening faces down towards the keyboard, narrow end points up and back
    axis = Vector((0.15, 0.55, 1.0)).normalized()
    hc = Vector(a3) + Vector((0.03, -0.02, -0.04))
    head = cyl("lamp_head", 0.08, 0.12, hc, M["steel"], verts=40, r2=0.03, fill="NOTHING")
    head.rotation_mode = "QUATERNION"
    head.rotation_quaternion = axis.to_track_quat("Z", "Y")
    md = head.modifiers.new("solid", "SOLIDIFY")
    md.thickness = 0.003
    apply_all(head)
    out.append(head)
    cap = cyl("lamp_cap", 0.03, 0.03, hc + axis * 0.07, M["steel"], verts=24)
    cap.rotation_mode = "QUATERNION"
    cap.rotation_quaternion = axis.to_track_quat("Z", "Y")
    apply_all(cap)
    out.append(cap)
    bulb = sphere("led_lampbulb", 0.022, hc + axis * 0.01, M["bulb"], seg=16, collection="leds")
    return out, hc + axis * 0.015


def clutter(M, era: str):
    out = []
    z = DESK_Z
    # mug of cold coffee, with a stain ring next to it
    out.append(cyl("mug", 0.04, 0.095, (0.68, 0.42, z + 0.0475), M["mug"], verts=40, bev=0.004))
    out.append(cyl("mug_coffee", 0.036, 0.003, (0.68, 0.42, z + 0.08), M["coffee"], verts=32))
    out.append(torus("mug_handle", 0.028, 0.007, (0.725, 0.42, z + 0.05), M["mug"], rot=(math.radians(90), 0, 0), major=24, minor=8))
    out.append(torus("coffee_ring", 0.04, 0.0015, (0.58, 0.5, z + 0.0005), M["coffee"], major=32, minor=4))
    # drinks of the era
    drinks = {"2026": 3, "2016": 2, "2008": 1, "1999": 0}[era]
    for i in range(drinks):
        c = cyl(f"can_{i}", 0.033, 0.12 if i else 0.15, (0.75 - i * 0.075, 0.58 + (i % 2) * 0.05, z + (0.06 if i else 0.075)), M["can" if i % 2 == 0 else "can2"], verts=32, bev=0.003)
        out.append(c)
    if drinks:
        out.append(cyl("can_fallen", 0.033, 0.12, (0.74, 0.74, z + 0.033), M["can2"], rot=(0, math.radians(90), math.radians(30)), verts=32, bev=0.003))
    # notebooks and papers
    out.append(box("notebook", (0.15, 0.21, 0.012), (-0.3, 0.36, z + 0.006), M["book_b"], 0.002, rot=(0, 0, math.radians(14))))
    out.append(box("notebook_paper", (0.14, 0.2, 0.004), (-0.3, 0.36, z + 0.014), M["paper"], 0.001, rot=(0, 0, math.radians(14))))
    for i in range(4):
        out.append(box(f"paper_{i}", (0.21, 0.297, 0.0008), (-0.62 + i * 0.01, 0.3 + i * 0.004, z + 0.0004 + i * 0.0009), M["paper"], rot=(0, 0, math.radians(-8 + i * 7))))
    # stack of books on the left, a pen
    for i, (c, t) in enumerate((("book_r", 0.035), ("book_y", 0.028), ("book_g", 0.04))):
        out.append(box(f"desk_book_{i}", (0.17, 0.24, t), (-0.68, 0.5, z + sum((0.035, 0.028, 0.04)[:i]) + t / 2), M[c], 0.003, rot=(0, 0, math.radians((-6, 4, -2)[i]))))
    out.append(cyl("pen", 0.004, 0.14, (-0.22, 0.3, z + 0.016), M["book_b"], rot=(0, math.radians(90), math.radians(30)), verts=8))
    # sticky notes on the monitor bezel and the desk
    mw, mh = SCREENS[era]["main"]
    top = DESK_Z + 0.2 + mh if era != "1999" else DESK_Z + 0.07 + 0.2 + mh / 2
    # stuck to the top edge of the bezel, mostly sticking up above it (not over the display)
    out.append(box("note_a", (0.06, 0.001, 0.06), (-mw / 2 + 0.05, 0.405, top + 0.034), M["note"], rot=(0, math.radians(-6), 0)))
    out.append(box("note_b", (0.06, 0.001, 0.06), (mw / 2 - 0.06, 0.405, top + 0.03), M["note_pink"], rot=(0, math.radians(4), 0)))
    out.append(box("note_c", (0.07, 0.07, 0.001), (0.12, 0.42, z + 0.0006), M["note"], rot=(0, 0, math.radians(20))))
    # plant that has given up
    px, py, z = -0.75, 0.86, 0.98
    out.append(cyl("pot", 0.06, 0.1, (px, py, z + 0.05), M["pot"], verts=32, r2=0.075, bev=0.004))
    out.append(cyl("soil", 0.068, 0.004, (px, py, z + 0.096), M["soil"], verts=32))
    for i in range(7):
        a = i / 7 * math.tau
        lf = box(f"leaf_{i}", (0.012, 0.06, 0.002), (px + math.cos(a) * 0.03, py + math.sin(a) * 0.03, z + 0.115 - (i % 3) * 0.01), M["dead_leaf" if i % 2 else "leaf"], rot=(math.radians(50 + (i % 3) * 25), 0, a + math.pi / 2))
        out.append(lf)
    z = DESK_Z
    # headphones on the desk
    hp = []
    hp.append(torus("hp_band", 0.085, 0.009, (0.0, 0.0, 0.0), M["plastic"], rot=(0, 0, 0), major=32, minor=8))
    hp.append(cyl("hp_cup_l", 0.045, 0.035, (-0.085, 0.0, 0.0), M["plastic"], rot=(0, math.radians(90), 0), verts=32, bev=0.01))
    hp.append(cyl("hp_cup_r", 0.045, 0.035, (0.085, 0.0, 0.0), M["plastic"], rot=(0, math.radians(90), 0), verts=32, bev=0.01))
    h = join("headphones", hp)
    h.location = (-0.78, 0.24, z + 0.03)
    h.rotation_euler = (math.radians(80), 0, math.radians(-30))
    apply_all(h)
    out.append(h)
    # pizza box under it all, 1999 gets a pager instead of cans
    out.append(box("pizza_box", (0.33, 0.33, 0.04), (-0.4, 0.62, z + 0.02), M["pizza"], 0.003, rot=(0, 0, math.radians(-7))))
    if era == "1999":
        out.append(box("pager", (0.05, 0.075, 0.018), (0.72, 0.6, z + 0.009), M["plastic"], 0.004, rot=(0, 0, math.radians(15))))
    return out


def phone(M, era: str):
    """Phone lying on the desk right of the keyboard. dyn_phone buzzes; screen_phone shows intercepted messages."""
    z = DESK_Z
    if era == "1999":
        # pager-era flip phone, closed, with an outer LCD
        body = box("dyn_phone", (0.05, 0.095, 0.022), (0.62, 0.22, z + 0.011), M["plastic_gray"], 0.008, rot=(0, 0, math.radians(-12)), collection="dyn", segs=3)
        sc = screen("screen_phone", 0.026, 0.02, (0, 0, 0))
        sc.rotation_euler = (math.radians(-90), 0, math.radians(-12))
        sc.location = (0.62 + math.sin(math.radians(12)) * 0.02, 0.22 + 0.02, z + 0.0225)
        apply_all(sc)
        set_origin(body, (0.62, 0.22, z))
        return [body], sc
    w, h = {"2026": (0.072, 0.155), "2016": (0.07, 0.145), "2008": (0.062, 0.115)}[era]
    body = box("dyn_phone", (w, h, 0.008), (0.62, 0.22, z + 0.004), M["plastic"], 0.004, rot=(0, 0, math.radians(-12)), collection="dyn", segs=3)
    sc = screen("screen_phone", w - 0.008, h - (0.012 if era != "2008" else 0.04), (0, 0, 0))
    sc.rotation_euler = (math.radians(-90), 0, math.radians(-12))
    sc.location = (0.62, 0.22, z + 0.0085)
    apply_all(sc)
    set_origin(body, (0.62, 0.22, z))
    return [body], sc


def pc_and_router(M, era: str):
    out = []
    # tower PC on the floor right of the desk
    tower = box("pc_case", (0.21, 0.45, 0.46), (0.7, 0.45, 0.23), M["beige"] if era == "1999" else M["plastic"], 0.008, segs=2)
    out.append(tower)
    if era in ("2016", "2026"):
        out.append(box("pc_glass", (0.002, 0.38, 0.38), (0.594, 0.45, 0.24), M["glass_black"]))
        out.append(box("led_rgb", (0.004, 0.38, 0.006), (0.596, 0.45, 0.06), M["rgb"], collection="leds"))
        for i, y in enumerate((0.33, 0.57)):
            out.append(torus(f"led_fan_{i}", 0.05, 0.006, (0.6, y, 0.3), M["rgb"], rot=(0, math.radians(90), 0), collection="leds", major=24, minor=6))
    out.append(box("led_pc", (0.004, 0.004, 0.004), (0.7, 0.224, 0.42), M["led"], collection="leds"))
    # router on a small wall shelf to the left of the window; its LEDs blink with traffic, click it to bounce
    rx, ry, rz = -1.45, 0.72, 1.15
    out.append(box("router_shelf", (0.3, 0.2, 0.018), (rx, ry, rz - 0.009), M["desk"], 0.002))
    r = box("dyn_router", (0.18, 0.12, 0.035), (rx, ry, rz + 0.0175), M["plastic"] if era != "1999" else M["beige"], 0.006, collection="dyn")
    set_origin(r, (rx, ry, rz))
    for i in range(2):
        out.append(cyl(f"router_ant_{i}", 0.004, 0.14, (rx - 0.06 + i * 0.12, ry + 0.05, rz + 0.1), M["plastic"], rot=(math.radians(-10), math.radians(-12 + i * 24), 0), verts=8))
    for i in range(5):
        out.append(box(f"led_router_{i}", (0.006, 0.002, 0.004), (rx - 0.04 + i * 0.02, ry - 0.061, rz + 0.025), M["led"], collection="leds"))
    # cables: monitor to tray, a power strip on the floor
    out.append(box("power_strip", (0.32, 0.06, 0.035), (0.1, 0.75, 0.0175), M["ac"], 0.006))
    for i in range(3):
        out.append(cyl(f"cable_{i}", 0.004, DESK_Z - 0.02, (-0.06 + i * 0.05, 0.86, DESK_Z / 2), M["cable"], verts=6))
    return out, [r]


def cat(M):
    """An orange tabby asleep in a loaf on a cushion, left of the keyboard. Metaballs → mesh, then features."""
    cx, cy, cz = -0.47, 0.37, DESK_Z
    out = [cyl("cat_cushion", 0.13, 0.04, (cx, cy, cz + 0.02), M["cushion"], verts=48, bev=0.018)]
    base = cz + 0.04
    # the cat faces the chair (-Y) a little turned to the right, head resting on its front paws
    yaw = math.radians(180 - 30)

    def P(x, y, z):
        y -= 0.06
        return (cx + x * math.cos(yaw) - y * math.sin(yaw), cy + x * math.sin(yaw) + y * math.cos(yaw), base + z)

    mb = bpy.data.metaballs.new("catmb")
    mb.resolution = 0.005
    mb.render_resolution = 0.005
    mb.threshold = 0.6
    mbo = bpy.data.objects.new("catmb", mb)
    bpy.context.scene.collection.objects.link(mbo)

    def ball(co, r, size=None, stiff=2.0):
        e = mb.elements.new()
        e.co = P(*co)
        # with threshold 0.6 the visible surface sits at ~0.58 of the element radius; scale so `r` is the visible radius
        e.radius = r * 1.72
        e.stiffness = stiff
        if size:
            e.type = "ELLIPSOID"
            e.size_x, e.size_y, e.size_z = size

    # local frame: +y is the cat's front (towards the chair after yaw), z up
    ball((0, -0.005, 0.05), 0.075, (0.85, 1.1, 0.62))  # loaf body
    ball((0, -0.06, 0.052), 0.065, (0.95, 0.8, 0.7))  # haunches
    ball((0, 0.115, 0.075), 0.052, (1.05, 0.9, 0.88))  # head
    ball((0, 0.158, 0.064), 0.02, stiff=1.6)  # muzzle
    for s in (-1, 1):
        ball((0.028 * s, 0.155, 0.012), 0.017, (1.0, 1.5, 0.65), stiff=1.6)  # front paws
        ball((0.032 * s, 0.135, 0.07), 0.022, stiff=1.4)  # cheeks
    # tail curling round the right side to the front
    for i in range(16):
        a = math.radians(-100 + i * 11)
        ball((math.cos(a) * 0.07 + 0.006, math.sin(a) * 0.095, 0.018), 0.017 - i * 0.0003, stiff=2.0)
    bpy.context.view_layer.update()
    for o in bpy.context.selected_objects:
        o.select_set(False)
    mbo.select_set(True)
    bpy.context.view_layer.objects.active = mbo
    bpy.ops.object.convert(target="MESH")
    body = bpy.context.active_object
    md = body.modifiers.new("dec", "DECIMATE")
    md.ratio = 0.5
    sm = body.modifiers.new("smooth", "SMOOTH")
    sm.factor = 0.8
    sm.iterations = 2
    apply_all(body)
    smooth(body, 80)
    body.data.materials.clear()
    body.data.materials.append(M["cat"])
    parts = [body]
    for s in (-1, 1):
        # ears: flattened cones leaning out and back
        e = cyl(f"cat_ear_{s}", 0.022, 0.042, P(0.03 * s, 0.11, 0.12), M["cat"], verts=16, r2=0.003, collection="dyn")
        e.scale = (1.0, 0.55, 1.0)
        e.rotation_euler = (math.radians(-15), math.radians(22 * s), yaw)
        apply_all(e)
        parts.append(e)
        inner = cyl(f"cat_ear_in_{s}", 0.016, 0.028, P(0.03 * s, 0.116, 0.119), M["cushion"], verts=12, r2=0.002, collection="dyn")
        inner.scale = (1.0, 0.35, 1.0)
        inner.rotation_euler = (math.radians(-15), math.radians(22 * s), yaw)
        apply_all(inner)
        parts.append(inner)
        # closed eyes: thin dark slits
        eye = sphere(f"cat_eye_{s}", 0.009, P(0.022 * s, 0.158, 0.084), M["cat_dark"], scale=(1.0, 0.3, 0.16), collection="dyn", seg=12)
        eye.rotation_euler = (0, math.radians(-12 * s), yaw)
        apply_all(eye)
        parts.append(eye)
    parts.append(sphere("cat_nose", 0.006, P(0, 0.176, 0.068), M["cushion"], scale=(1.2, 0.8, 0.7), collection="dyn", seg=10))
    # white bib and paws
    parts.append(sphere("cat_bib", 0.024, P(0, 0.14, 0.045), M["cat_white"], scale=(1.1, 0.6, 0.9), collection="dyn", seg=16))
    c = join("dyn_cat", parts, "dyn")
    set_origin(c, (cx, cy, base))
    return out, c


# ------------------------------------------------------------------ build


def build(era: str):
    M = materials()
    static = []
    static += shell(M)
    static += window(M)
    static += desk(M)
    static += chair_and_room(M)
    static += monitors(M, era)
    static += keyboard(M, era)
    lamp_parts, bulb = lamp(M)
    static += lamp_parts
    static += clutter(M, era)
    _, phone_screen = phone(M, era)
    pc, _ = pc_and_router(M, era)
    static += pc
    cush, _ = cat(M)
    static += cush
    return dict(bulb=bulb)
