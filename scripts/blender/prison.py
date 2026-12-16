"""
C7 / C8 level: a private prison run by the AI vendor "VENDOR", one connected level. Clean corporate paint over a
grim building. Blender coordinates (z up, metres); the runtime converts (x, y, z) -> (x, z, -y).

  cell block   x -4.3..16.3, y -0.2..14.2: two tiers of cells (5 per side per tier) facing a central hall, a
               straight stair at the west end, walkways and an east bridge on the upper tier, mess tables,
               the guard station (SE corner). Ground north row = cells 06..10: the player is in 07, Tanaka in 08.
  library      west of the cell block (x -12.3..-4.3, y 8..14), kiosk terminal
  yard         south (x -14..22, y -26..-0.2), fenced, basketball half court, benches, floodlights, watchtower
  corridor     east of the cell block (x 16.3..28, y 5.5..9.5), checkpoint desk, pilasters, carts
  laundry      x 28..40, y 1..15: washers, dryers, folding tables, the trolley
  dock         x 40.2..68, y -6..18, 9 m high: truck, racks, crates, pallets, catwalks (z 4.5), roller door east
  apron        outside the roller door

Light groups: a = institutional fluorescents (cell block, cells, library, corridor, laundry), b = monitors, kiosk,
signage, exit signs, c = yard floodlights, the dock's sodium high-bays, the apron flood and the night sky.

Runtime contract:
  dyn_cell_07 / dyn_cell_08  barred sliding doors, origin bottom centre; slide -x (three -x) by 1.0 m to open
  dyn_trolley                laundry trolley, origin bottom centre
  dyn_roller_door            origin at the top centre (z 5.0); scale y (three) toward 0 to roll it up into the drum
  glass_fence                yard fence fabric (see-through): needs a collider from its bounds in the chapter
  glass_slits, glass_booth, glass_tower, glass_office  windows
  led_kiosk                  kiosk screen, UV 0..1 (u right, v up from the front)
  led_monitor_0..3           guard station monitors, UV 0..1
  led_cell_07                the status lamp over the player's door (recolour it)
"""

import math

from kit import LIGHTS, area, clear_glass, marker, paint, point, reset_lights, rod, spot, stripes, text, tiles
from lib import box, cyl, join, mat, plane, set_origin, torus
from mathutils import Vector

P = 2.4  # cell pitch
TIER = 3.0
CBX0, CBX1, CBY0, CBY1 = -4.1, 16.1, 0.0, 14.0  # cell block interior
CBH = 7.2
WT = 0.2
M: dict = {}
GLASS = {"slits": [], "booth": [], "fence": [], "tower": [], "office": []}
LEDS: dict[str, list] = {}


def mats():
    M.update(
        cb_wall=paint("pr_cb_wall", (0.62, 0.62, 0.58), 0.9, noise=0.3, noise_scale=4, grime=0.5, grime_h=0.6, tier=TIER, streak=0.18),
        cell_wall=paint("pr_cell_wall", (0.7, 0.69, 0.63), 0.9, noise=0.35, noise_scale=6, grime=0.45, grime_h=0.5, tier=TIER, streak=0.2),
        corp=paint("pr_corp_white", (0.86, 0.87, 0.86), 0.5, noise=0.08, noise_scale=8, grime=0.25, grime_h=0.25, tier=TIER),
        teal=mat("pr_teal", (0.0, 0.42, 0.43), 0.45, noise=0.05),
        teal_dark=mat("pr_teal_dark", (0.02, 0.2, 0.22), 0.5),
        concrete=paint("pr_concrete", (0.45, 0.44, 0.41), 0.95, noise=0.5, noise_scale=3, grime=0.3, grime_h=0.4, streak=0.25),
        ext=paint("pr_exterior", (0.5, 0.49, 0.46), 0.95, noise=0.5, noise_scale=2, grime=0.45, grime_h=1.2, streak=0.35),
        floor=tiles("pr_floor", (0.38, 0.4, 0.38), (0.35, 0.37, 0.35), size=0.6, mortar=(0.22, 0.22, 0.21), mortar_w=0.004, noise=0.55),
        cell_floor=paint("pr_cell_floor", (0.4, 0.38, 0.35), 0.8, noise=0.5, noise_scale=7, grime=0.0),
        epoxy=paint("pr_epoxy", (0.28, 0.33, 0.33), 0.6, noise=0.5, noise_scale=5, grime=0.0),
        slab=paint("pr_slab", (0.5, 0.5, 0.48), 0.95, noise=0.4, noise_scale=3, grime=0.0),
        yard=tiles("pr_yard", (0.46, 0.45, 0.42), (0.43, 0.42, 0.4), size=3.0, mortar=(0.2, 0.2, 0.19), mortar_w=0.012, noise=0.6, rough=0.95),
        asphalt=mat("pr_asphalt", (0.1, 0.1, 0.105), 0.95, noise=0.45, noise_scale=50),
        dirt=mat("pr_dirt", (0.18, 0.16, 0.13), 1.0, noise=0.5, noise_scale=8),
        bars=mat("pr_bars", (0.22, 0.24, 0.25), 0.5, metal=0.6, noise=0.3, noise_scale=40),
        steel=mat("pr_steel", (0.5, 0.5, 0.49), 0.45, metal=0.7, noise=0.25, noise_scale=30),
        stainless=mat("pr_stainless", (0.68, 0.68, 0.67), 0.3, metal=1.0, noise=0.15, noise_scale=60),
        dark=mat("pr_dark_steel", (0.1, 0.1, 0.11), 0.5, metal=0.6, noise=0.2),
        galv=mat("pr_galv", (0.55, 0.56, 0.55), 0.5, metal=0.8, noise=0.35, noise_scale=12),
        grating=tiles("pr_grating", (0.2, 0.2, 0.2), (0.22, 0.22, 0.21), size=0.04, mortar=(0.05, 0.05, 0.05), mortar_w=0.12, noise=0.3, rough=0.6),
        yellow=mat("pr_yellow", (0.8, 0.6, 0.06), 0.6, noise=0.35, noise_scale=20),
        white_line=mat("pr_line", (0.8, 0.8, 0.76), 0.8, noise=0.3, noise_scale=20),
        orange=mat("pr_orange", (0.65, 0.25, 0.08), 0.8, noise=0.2),
        mattress=mat("pr_mattress", (0.22, 0.3, 0.38), 0.6, noise=0.25, noise_scale=20),
        blanket=mat("pr_blanket", (0.3, 0.3, 0.28), 0.95, noise=0.4, noise_scale=30),
        linen=mat("pr_linen", (0.82, 0.82, 0.78), 0.9, noise=0.2, noise_scale=20),
        orange_cloth=mat("pr_jumpsuit", (0.75, 0.35, 0.08), 0.9, noise=0.3, noise_scale=20),
        wood=mat("pr_wood", (0.45, 0.33, 0.21), 0.6, noise=0.35, noise_scale=30),
        pallet=mat("pr_pallet", (0.55, 0.45, 0.3), 0.85, noise=0.45, noise_scale=12),
        crate=mat("pr_crate", (0.42, 0.34, 0.22), 0.8, noise=0.45, noise_scale=8),
        cardboard=mat("pr_cardboard", (0.55, 0.42, 0.26), 0.9, noise=0.3, noise_scale=15),
        wrap=mat("pr_wrap", (0.75, 0.77, 0.78), 0.3, noise=0.25, noise_scale=6),
        plastic=mat("pr_plastic", (0.8, 0.8, 0.77), 0.5, noise=0.08),
        black=mat("pr_black", (0.03, 0.03, 0.035), 0.4),
        rubber=mat("pr_rubber", (0.04, 0.04, 0.04), 0.9),
        books=stripes("pr_books", [(0.45, 0.1, 0.08), (0.1, 0.2, 0.4), (0.15, 0.3, 0.15), (0.6, 0.55, 0.4), (0.2, 0.2, 0.22), (0.5, 0.35, 0.1), (0.7, 0.68, 0.6)], 0.035),
        canvas=mat("pr_canvas", (0.55, 0.52, 0.45), 0.95, noise=0.4, noise_scale=12),
        truck=mat("pr_truck", (0.86, 0.86, 0.84), 0.35, noise=0.15, noise_scale=6),
        jersey=paint("pr_jersey", (0.62, 0.6, 0.56), 0.95, noise=0.5, noise_scale=4, grime=0.4, grime_h=0.4),
        board=mat("pr_backboard", (0.85, 0.85, 0.82), 0.5, noise=0.25),
        red=mat("pr_red", (0.5, 0.06, 0.05), 0.6),
        glass=clear_glass("pr_glass", (0.85, 0.9, 0.9)),
        fence=clear_glass("pr_fence", (0.8, 0.8, 0.8)),
        led_tube=mat("led_pr_tube", (1, 1, 1), 0.5, emit=(0.88, 0.95, 1.0), emit_strength=6.0),
        led_sodium=mat("led_pr_sodium", (1, 0.6, 0.2), 0.5, emit=(1.0, 0.55, 0.16), emit_strength=8.0),
        led_flood=mat("led_pr_flood", (1, 1, 0.95), 0.5, emit=(1.0, 0.97, 0.9), emit_strength=10.0),
        led_screen=mat("led_pr_screen", (0.2, 0.4, 0.5), 0.5, emit=(0.25, 0.5, 0.6), emit_strength=2.0),
        led_kiosk=mat("led_pr_kiosk", (0.3, 0.8, 0.8), 0.5, emit=(0.3, 0.85, 0.85), emit_strength=2.0),
        led_sign=mat("led_pr_sign", (0.4, 1, 0.95), 0.5, emit=(0.45, 1.0, 0.95), emit_strength=4.0),
        led_exit=mat("led_pr_exit", (0.1, 1, 0.3), 0.5, emit=(0.1, 1.0, 0.3), emit_strength=5.0),
        led_green=mat("led_pr_green", (0.2, 1, 0.3), 0.5, emit=(0.2, 1.0, 0.3), emit_strength=5.0),
        led_red=mat("led_pr_red", (1, 0.1, 0.1), 0.5, emit=(1, 0.08, 0.05), emit_strength=6.0),
    )


# ------------------------------------------------------------------ helpers


def B(name, x0, x1, y0, y1, z0, z1, m, coll="static", bev=0.0):
    return box(name, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), m, bev=bev, collection=coll)


def led(group, ob):
    LEDS.setdefault(group, []).append(ob)
    return ob


def holed(name, along, c0, c1, a0, a1, z0, z1, holes, m):
    """A wall running along x (along='x', thickness c0..c1 in y) or y, from a0 to a1, with rectangular holes
    (h0, h1, hz0, hz1) cut through it."""
    holes = sorted(holes)
    out = []
    a = a0
    k = 0

    def piece(p0, p1, q0, q1):
        nonlocal k
        if p1 - p0 < 1e-4 or q1 - q0 < 1e-4:
            return
        k += 1
        if along == "x":
            out.append(B(f"{name}_{k}", p0, p1, c0, c1, q0, q1, m))
        else:
            out.append(B(f"{name}_{k}", c0, c1, p0, p1, q0, q1, m))

    for h0, h1, hz0, hz1 in holes:
        piece(a, h0, z0, z1)
        piece(h0, h1, z0, hz0)
        piece(h0, h1, hz1, z1)
        a = h1
    piece(a, a1, z0, z1)
    return out


def railing(name, p0, p1, z, h=1.05, infill=True, posts=1.5):
    """Steel guard rail from p0 to p1 (xy) standing on z: posts, top rail, and a mesh infill panel or a mid rail."""
    a, b = Vector((*p0, 0)), Vector((*p1, 0))
    d = b - a
    n = max(1, round(d.length / posts))
    ang = math.atan2(d.y, d.x)
    for i in range(n + 1):
        p = a + d * (i / n)
        box(f"{name}_post_{i}", (0.05, 0.05, h), (p.x, p.y, z + h / 2), M["bars"])
    c = (a + b) / 2
    box(f"{name}_top", (d.length + 0.05, 0.06, 0.05), (c.x, c.y, z + h), M["bars"], rot=(0, 0, ang))
    if infill:
        box(f"{name}_mesh", (d.length, 0.015, h - 0.2), (c.x, c.y, z + 0.1 + (h - 0.2) / 2), M["grating"], rot=(0, 0, ang))
        box(f"{name}_kick", (d.length, 0.02, 0.1), (c.x, c.y, z + 0.05), M["bars"], rot=(0, 0, ang))
    else:
        box(f"{name}_mid", (d.length, 0.04, 0.04), (c.x, c.y, z + h * 0.52), M["bars"], rot=(0, 0, ang))
        box(f"{name}_kick", (d.length, 0.012, 0.15), (c.x, c.y, z + 0.075), M["bars"], rot=(0, 0, ang))


def fluoro(group_name, x, y, z, length=1.2, along="x", energy=60, color=(0.9, 0.96, 1.0), name=None):
    """A ceiling fluorescent batten: steel body, led tube (joined later per area), and its group-a bake light."""
    sx, sy = (length, 0.14) if along == "x" else (0.14, length)
    nm = name or f"fx_{group_name}_{len(LEDS.get(group_name, []))}"
    box(f"{nm}_body", (sx, sy, 0.06), (x, y, z - 0.03), M["steel"])
    led(group_name, box(f"led_{nm}", (sx * 0.94, sy * 0.45, 0.025), (x, y, z - 0.072), M["led_tube"], collection="leds"))
    area("a", f"L_{nm}", (sx * 0.9, sy * 0.6), (x, y, z - 0.09), (x, y, z - 3), energy, color)


def exit_sign(name, x, y, z, phi):
    a = math.radians(phi)
    nx, ny = math.cos(a), math.sin(a)
    w = 0.38
    box(f"{name}_case", (0.05, w, 0.15), (x, y, z), M["steel"], rot=(0, 0, a))
    led("exit", box(f"led_{name}", (0.01, w * 0.9, 0.12), (x + nx * 0.028, y + ny * 0.028, z), M["led_exit"], rot=(0, 0, a), collection="leds"))
    area("b", f"L_{name}", (w, 0.12), (x + nx * 0.06, y + ny * 0.06, z), (x + nx * 3, y + ny * 3, z - 1), 3, (0.2, 1, 0.4))


def sign(name, s, x, y, z, phi, size, panel=None, m_text=None, m_panel=None, glow=False, energy=0.0):
    """Corporate signage: an optional white panel with lettering on it. glow=True makes the letters an led_ mesh."""
    a = math.radians(phi)
    nx, ny = math.cos(a), math.sin(a)
    if panel:
        pw, ph = panel
        box(f"{name}_panel", (0.03, pw, ph), (x - nx * 0.0, y - ny * 0.0, z), m_panel or M["corp"], rot=(0, 0, a))
        off = 0.018
    else:
        off = 0.004
    loc = (x + nx * off, y + ny * off, z)
    if glow:
        t = text(f"led_{name}", s, loc, size, phi, M["led_sign"], collection="leds")
        led(f"sign_{name}", t)
        if energy > 0:
            area("b", f"L_{name}", (max(0.3, size * len(s) * 0.55), size), (loc[0] + nx * 0.15, loc[1] + ny * 0.15, z), (loc[0] + nx * 4, loc[1] + ny * 4, z - 0.6), energy, (0.45, 1.0, 0.95))
        return t
    return text(f"{name}_text", s, loc, size, phi, m_text or M["teal"])


# ------------------------------------------------------------------ cell block


def by(row, d0, d1):
    return (d0, d1) if row == "s" else (CBY1 - d1, CBY1 - d0)


def cb(name, row, x0, x1, d0, d1, z0, z1, m, coll="static", bev=0.0):
    y0, y1 = by(row, d0, d1)
    return B(name, x0, x1, y0, y1, z0, z1, m, coll, bev)


def cell(num, ix, row, tier):
    z = tier * TIER
    x0 = ix * P + 0.1
    x1 = x0 + 2.2
    t = f"{num:02d}"
    n = f"cell_{t}"
    key = num in (7, 8)
    phi = 90 if row == "s" else -90
    sgn = 1 if row == "s" else -1
    # bunk on the west partition: steel tray on two legs, mattress, pillow, folded blanket
    cb(f"{n}_bunk", row, x0 + 0.02, x0 + 0.82, 0.05, 2.0, z + 0.38, z + 0.44, M["steel"])
    for dd in (0.1, 1.95):
        cb(f"{n}_bunkleg_{dd}", row, x0 + 0.74, x0 + 0.8, dd - 0.03, dd + 0.03, z, z + 0.38, M["steel"])
    cb(f"{n}_mattress", row, x0 + 0.05, x0 + 0.79, 0.08, 1.97, z + 0.44, z + 0.56, M["mattress"], bev=0.03)
    cb(f"{n}_pillow", row, x0 + 0.15, x0 + 0.69, 0.12, 0.45, z + 0.56, z + 0.64, M["linen"], bev=0.03)
    cb(f"{n}_blanket", row, x0 + 0.1, x0 + 0.74, 1.5, 1.9, z + 0.56, z + 0.65, M["blanket"], bev=0.02)
    # steel toilet / sink combo in the back corner
    cb(f"{n}_wc_unit", row, x1 - 0.55, x1 - 0.02, 0.02, 0.4, z, z + 0.95, M["stainless"], bev=0.02)
    bx, bd = x1 - 0.285, 0.55
    y0, y1 = by(row, bd - 0.01, bd + 0.01)
    cyl(f"{n}_wc_bowl", 0.19, 0.4, (bx, (y0 + y1) / 2, z + 0.2), M["stainless"], verts=16)
    cb(f"{n}_sink", row, x1 - 0.45, x1 - 0.12, 0.25, 0.42, z + 0.9, z + 0.96, M["dark"])
    # desk, stool and shelf on the east partition
    cb(f"{n}_desk", row, x1 - 0.5, x1 - 0.02, 1.0, 1.8, z + 0.72, z + 0.76, M["steel"])
    cb(f"{n}_desk_brace", row, x1 - 0.06, x1 - 0.02, 1.1, 1.7, z + 0.45, z + 0.72, M["steel"])
    y0, y1 = by(row, 1.38, 1.42)
    cyl(f"{n}_stool", 0.16, 0.04, (x1 - 0.68, (y0 + y1) / 2, z + 0.45), M["steel"], verts=14)
    cyl(f"{n}_stool_post", 0.03, 0.43, (x1 - 0.68, (y0 + y1) / 2, z + 0.215), M["steel"], verts=8)
    cb(f"{n}_shelf", row, x1 - 0.28, x1 - 0.02, 0.9, 1.9, z + 1.55, z + 1.58, M["steel"])
    if key or tier == 0:
        cb(f"{n}_shelf_books", row, x1 - 0.24, x1 - 0.04, 1.0, 1.3, z + 1.58, z + 1.8, M["books"])
        cb(f"{n}_shelf_box", row, x1 - 0.25, x1 - 0.05, 1.5, 1.75, z + 1.58, z + 1.68, M["cardboard"])
        cb(f"{n}_folded", row, x1 - 0.45, x1 - 0.1, 1.2, 1.6, z + 0.76, z + 0.82, M["orange_cloth"], bev=0.01)
    # caged ceiling light
    y0, y1 = by(row, 1.2, 1.6)
    yc = (y0 + y1) / 2
    box(f"{n}_light", (0.26, 0.5, 0.06), (x0 + 1.1, yc, z + 2.77), M["dark"])
    led("cells", box(f"led_{n}_light", (0.2, 0.44, 0.02), (x0 + 1.1, yc, z + 2.73), M["led_tube"], collection="leds"))
    area("a", f"L_{n}", (0.2, 0.44), (x0 + 1.1, yc, z + 2.71), (x0 + 1.1, yc, z), 22, (0.95, 0.97, 1.0))
    # fixed bars (west half of the front) and the lintel
    fd0, fd1 = 2.885, 2.91
    for k in range(10):
        bx0 = x0 + 0.05 + k * 0.11
        cb(f"{n}_bar_{k}", row, bx0, bx0 + 0.022, fd0, fd1, z, z + 2.2, M["bars"])
    for hz in (0.1, 1.05, 2.15):
        cb(f"{n}_band_{hz}", row, x0, x0 + 1.14, fd0 - 0.005, fd1 + 0.005, z + hz - 0.03, z + hz + 0.03, M["bars"])
    cb(f"{n}_jamb", row, x0 + 1.12, x0 + 1.16, fd0 - 0.01, fd1 + 0.01, z, z + 2.2, M["bars"])
    cb(f"{n}_lintel", row, x0, x1, 2.85, 3.0, z + 2.24, z + 2.8, M["cell_wall"])
    cb(f"{n}_track", row, x0, x1, 2.93, 3.02, z + 2.19, z + 2.24, M["dark"])
    # the barred sliding door (dyn for the player's and Tanaka's cells)
    dx0, dx1 = x0 + 1.14, x0 + 2.18
    dd0, dd1 = 2.95, 2.985
    dyn = key and tier == 0
    parts = []
    cname = f"dyn_cell_{t}" if dyn else f"{n}_door"
    col = "dyn" if dyn else "static"
    parts.append(cb(f"{n}_d_stile_a", row, dx0, dx0 + 0.05, dd0, dd1, z + 0.01, z + 2.18, M["bars"], col))
    parts.append(cb(f"{n}_d_stile_b", row, dx1 - 0.05, dx1, dd0, dd1, z + 0.01, z + 2.18, M["bars"], col))
    for hz in (0.06, 1.0, 1.22, 2.13):
        parts.append(cb(f"{n}_d_rail_{hz}", row, dx0 + 0.05, dx1 - 0.05, dd0, dd1, z + hz - 0.03, z + hz + 0.03, M["bars"], col))
    for k in range(8):
        bx0 = dx0 + 0.1 + k * 0.11
        parts.append(cb(f"{n}_d_bar_{k}", row, bx0, bx0 + 0.022, dd0 + 0.005, dd1 - 0.005, z + 0.09, z + 2.1, M["bars"], col))
    parts.append(cb(f"{n}_d_hatch", row, dx0 + 0.32, dx0 + 0.72, dd0 - 0.005, dd1 + 0.005, z + 1.03, z + 1.19, M["steel"], col))
    parts.append(cb(f"{n}_d_lock", row, dx1 - 0.16, dx1 - 0.04, dd1, dd1 + 0.06, z + 0.95, z + 1.25, M["steel"], col))
    door = join(cname, parts, col)
    if dyn:
        yy = by(row, dd0, dd1)
        set_origin(door, ((dx0 + dx1) / 2, (yy[0] + yy[1]) / 2, z))
    # number plate on the lintel (corporate white, teal lettering) and the status lamp
    yp = by(row, 3.0, 3.015)
    yc = (yp[0] + yp[1]) / 2
    box(f"{n}_plate", (0.72, 0.015, 0.2), (x0 + 0.6, yc, z + 2.5), M["corp"])
    sign(f"{n}_num", f"UNIT {num}" if key else f"{num:02d}", x0 + 0.6, yc + sgn * 0.008, z + 2.5, phi, 0.12 if key else 0.13)
    lamp = box(f"led_cell_{t}" if key else f"led_{n}_status", (0.06, 0.02, 0.06), (x0 + 1.65, yc + sgn * 0.01, z + 2.5), M["led_green"], collection="leds")
    if not key:
        led("status", lamp)
    # slit window (hole cut in the back wall elsewhere); its glass
    ys = (-0.1, -0.09) if row == "s" else (CBY1 + 0.09, CBY1 + 0.1)
    GLASS["slits"].append(B(f"glass_{n}_slit", x0 + 1.33, x0 + 1.47, ys[0], ys[1], z + 1.3, z + 2.3, M["glass"], "glass"))
    return x0


def slit_holes(tier_list):
    holes = []
    for tier in tier_list:
        for ix in range(5):
            x0 = ix * P + 0.1
            holes.append((x0 + 1.33, x0 + 1.47, tier * TIER + 1.3, tier * TIER + 2.3))
    return holes


def cell_block():
    m = M
    # floors: hall centre, the four end bays, the two cell rows
    B("cb_floor_hall", CBX0, CBX1, 3.0, 11.0, -0.2, 0, m["epoxy"])
    B("cb_floor_w_s", CBX0, -0.1, 0, 3.0, -0.2, 0, m["epoxy"])
    B("cb_floor_w_n", CBX0, -0.1, 11.0, 14.0, -0.2, 0, m["epoxy"])
    B("cb_floor_e_s", 12.1, CBX1, 0, 3.0, -0.2, 0, m["epoxy"])
    B("cb_floor_e_n", 12.1, CBX1, 11.0, 14.0, -0.2, 0, m["epoxy"])
    B("cb_floor_cells_s", -0.1, 12.1, 0, 3.0, -0.2, 0, m["cell_floor"])
    B("cb_floor_cells_n", -0.1, 12.1, 11.0, 14.0, -0.2, 0, m["cell_floor"])
    # outer walls; the south one has the cell slits and the yard door, the north one the slits
    yard_door = (-3.6, -2.2, 0, 2.4)
    holed("cb_wall_s", "x", -0.2, 0.0, -4.3, 16.3, 0, CBH, slit_holes((0, 1)) + [yard_door], m["cb_wall"])
    holed("cb_wall_n", "x", 14.0, 14.2, -4.3, 16.3, 0, CBH, slit_holes((0, 1)), m["cb_wall"])
    holed("cb_wall_w", "y", -4.3, -4.1, 0.0, 14.0, 0, CBH, [(11.2, 12.8, 0, 2.4)], m["cb_wall"])
    holed("cb_wall_e", "y", 16.1, 16.3, 0.0, 14.0, 0, CBH, [(6.0, 9.0, 0, 2.8)], m["cb_wall"])
    # exterior skin on the yard side: corporate white paint over the concrete, the teal band, the logo
    holed("cb_skin_s", "x", -0.23, -0.2, -4.3, 16.3, 0, CBH, slit_holes((0, 1)) + [yard_door], m["ext"])
    B("cb_skin_band", -4.3, 16.3, -0.25, -0.23, 5.4, 6.2, m["teal"])
    B("cb_skin_paint_lo", -4.3, 16.3, -0.245, -0.23, 0.0, 0.08, m["teal_dark"])
    sign("cb_logo", "VENDOR", 6.0, -0.25, 6.55, -90, 0.75, m_text=m["corp"])
    sign("cb_slogan", "REHABILITATION, OPTIMIZED.", 6.0, -0.25, 5.8, -90, 0.42, m_text=m["corp"])
    B("cb_roof", -4.4, 16.4, -0.3, 14.3, CBH, CBH + 0.25, m["slab"])
    B("cb_parapet_s", -4.4, 16.4, -0.3, -0.1, CBH + 0.25, CBH + 0.8, m["ext"])
    # roof trusses
    for i, x in enumerate((0.0, 4.8, 9.6, 14.4)):
        B(f"cb_truss_{i}", x - 0.15, x + 0.15, 0.0, 14.0, CBH - 0.55, CBH, m["dark"])
    # cell partitions and the slab between tiers / the walkways
    for row in ("s", "n"):
        for tier in (0, 1):
            z = tier * TIER
            for k in range(6):
                cb(f"cb_part_{row}{tier}_{k}", row, k * P - 0.1, k * P + 0.1, 0.0, 3.0, z, z + 2.8, m["cell_wall"])
        cb(f"cb_slab_{row}_0", row, -0.1, 12.1, 0.0, 3.0, 2.8, 3.0, m["slab"])
        cb(f"cb_slab_{row}_1", row, -0.1, 12.1, 0.0, 3.0, 5.8, 6.0, m["slab"])
        # wall above the upper cells up to the roof
        cb(f"cb_attic_{row}", row, -0.1, 12.1, 2.85, 3.0, 6.0, CBH - 0.55, m["cb_wall"])
    # walkways (z 3.0): south x -0.1..13.5, north x -4.1..13.5, the east bridge between them
    B("cb_walk_s", -0.1, 13.5, 3.0, 4.4, 2.8, 3.0, m["grating"])
    B("cb_walk_n", CBX0, 13.5, 9.6, 11.0, 2.8, 3.0, m["grating"])
    B("cb_walk_ne", CBX0, -0.1, 11.0, 14.0, 2.8, 3.0, m["grating"])
    B("cb_bridge", 12.1, 13.5, 4.4, 9.6, 2.8, 3.0, m["grating"])
    B("cb_walk_se", 12.1, 13.5, 0.0, 3.0, 2.8, 3.0, m["grating"])
    # walkway supports
    for x in (2.4, 7.2, 12.0):
        B(f"cb_col_s_{x}", x - 0.1, x + 0.1, 4.2, 4.4, 0, 2.8, m["bars"])
        B(f"cb_col_n_{x}", x - 0.1, x + 0.1, 9.6, 9.8, 0, 2.8, m["bars"])
    B("cb_col_nw", -2.9, -2.7, 9.6, 9.8, 0, 2.8, m["bars"])
    B("cb_col_be", 13.3, 13.5, 7.0, 7.2, 0, 2.8, m["bars"])
    # rails
    railing("rail_s", (-0.1, 4.4), (12.1, 4.4), 3.0)
    railing("rail_s_w", (-0.1, 3.0), (-0.1, 4.4), 3.0)
    railing("rail_n", (-2.9, 9.6), (12.1, 9.6), 3.0)
    railing("rail_bw", (12.1, 4.4), (12.1, 9.6), 3.0)
    railing("rail_be", (13.5, 0.0), (13.5, 14.0), 3.0)
    railing("rail_stair_top", (-4.1, 9.6), (-2.9, 9.6), 3.0, infill=True) if False else None
    # stair at the west end: x -4.1..-2.9, rising north from y 4.6 to the north walkway at y 9.6
    n = 17
    rise, run = TIER / n, 5.0 / n
    for i in range(n):
        B(f"cb_stair_{i}", -4.1, -2.9, 4.6 + i * run, 4.6 + (i + 1) * run, 0, (i + 1) * rise, m["concrete"])
        B(f"cb_nosing_{i}", -4.08, -2.92, 4.6 + i * run, 4.6 + i * run + 0.04, (i + 1) * rise, (i + 1) * rise + 0.006, m["yellow"])
    L = math.hypot(5.0, TIER)
    ang = math.atan2(TIER, 5.0)
    box("cb_stair_rail", (0.05, L, 0.05), (-2.92, 7.1, TIER / 2 + 1.0), m["bars"], rot=(ang, 0, 0))
    box("cb_stair_mesh", (0.015, L, 0.8), (-2.92, 7.1, TIER / 2 + 0.5), m["grating"], rot=(ang, 0, 0))
    box("cb_stair_post_top", (0.05, 0.05, 1.05), (-2.92, 9.6, 3.0 + 0.52), m["bars"])
    box("cb_stair_post_bot", (0.05, 0.05, 1.05), (-2.92, 4.6, 0.52), m["bars"])
    # cells
    for tier in (0, 1):
        for ix in range(5):
            cell(1 + ix + tier * 10, ix, "s", tier)
            cell(6 + ix + tier * 10, ix, "n", tier)
    # safety line painted in front of the ground-floor cells
    B("cb_line_s", -0.1, 12.1, 3.45, 3.55, 0, 0.003, m["yellow"])
    B("cb_line_n", -0.1, 12.1, 10.45, 10.55, 0, 0.003, m["yellow"])
    # teal corporate band on the end walls, slogans
    B("cb_band_w", -4.1, -4.08, 0.0, 11.0, 1.1, 1.25, m["teal"])
    B("cb_band_e", 16.08, 16.1, 0.0, 6.0, 1.1, 1.25, m["teal"])
    B("cb_band_e2", 16.08, 16.1, 9.0, 14.0, 1.1, 1.25, m["teal"])
    sign("cb_wall_logo", "VENDOR", 16.09, 7.5, 5.2, 180, 0.9, glow=True, energy=12)
    sign("cb_wall_tag", "CORRECTIONS AS A SERVICE", 16.09, 7.5, 4.35, 180, 0.3, m_text=m["corp"])
    sign("cb_wall_safe", "YOUR SAFETY IS OUR PRODUCT", -4.09, 7.0, 5.0, 0, 0.32, panel=(5.6, 0.6))
    sign("cb_wall_rate", "HOW WAS YOUR STAY? RATE US 1-5", -4.09, 2.0, 1.75, 0, 0.13, panel=(2.6, 0.3))
    sign("cb_dir_laundry", "LAUNDRY / LOADING", 16.09, 7.5, 3.15, 180, 0.2, panel=(2.8, 0.36))
    sign("cb_dir_yard", "YARD", -2.9, 0.01, 2.65, 90, 0.18, panel=(0.9, 0.3))
    sign("cb_dir_lib", "LIBRARY", -4.09, 12.0, 2.65, 0, 0.18, panel=(1.4, 0.3))
    # door frames
    B("cb_yard_frame_t", -3.7, -2.1, 0.0, 0.08, 2.4, 2.5, m["bars"])
    B("cb_east_gate_frame", 16.0, 16.1, 5.9, 9.1, 2.8, 2.95, m["bars"])
    # a steel gate slid open beside the east doorway
    B("cb_east_gate", 15.9, 15.97, 9.05, 12.05, 0.02, 2.75, m["bars"])
    exit_sign("exit_cb_e", 16.07, 7.5, 2.55, 180)
    exit_sign("exit_cb_s", -2.9, 0.03, 2.95, 90)
    # mess tables: steel tables with four pedestal stools each, bolted down
    for i, x in enumerate((2.5, 6.0, 9.5)):
        B(f"mess_top_{i}", x - 0.9, x + 0.9, 6.6, 7.4, 0.72, 0.76, m["stainless"])
        B(f"mess_ped_{i}", x - 0.08, x + 0.08, 6.92, 7.08, 0, 0.72, m["steel"])
        B(f"mess_foot_{i}", x - 0.6, x + 0.6, 6.85, 7.15, 0, 0.06, m["steel"])
        for sx in (-0.5, 0.5):
            for sy in (6.2, 7.8):
                cyl(f"mess_stool_{i}_{sx}_{sy}", 0.17, 0.04, (x + sx, sy, 0.45), m["stainless"], verts=16)
                cyl(f"mess_stoolpost_{i}_{sx}_{sy}", 0.035, 0.43, (x + sx, sy, 0.215), m["steel"], verts=8)
        B(f"mess_tray_{i}", x - 0.6, x - 0.25, 6.75, 7.0, 0.76, 0.78, m["orange"])
    # lighting: high-bay battens under the trusses, battens under the walkways, the stair
    for x in (2.4, 7.2, 12.0):
        for y in (5.5, 8.5):
            fluoro("hall", x, y, CBH - 0.6, 1.5, "x", 260)
    for i in range(5):
        x = i * P + 1.3
        fluoro("hall", x, 3.7, 2.79, 1.0, "x", 45)
        fluoro("hall", x, 10.3, 2.79, 1.0, "x", 45)
        fluoro("hall", x, 3.7, 5.79 + 0.0, 1.0, "x", 40)
        fluoro("hall", x, 10.3, 5.79 + 0.0, 1.0, "x", 40)
    fluoro("hall", -3.5, 2.0, 2.79, 1.0, "y", 50)
    fluoro("hall", -2.0, 12.5, 2.79, 1.0, "y", 50)
    fluoro("hall", 14.5, 12.5, 2.79, 1.0, "y", 50)
    fluoro("hall", -3.5, 7.0, CBH - 0.6, 1.2, "y", 120)
    guard_station()


def guard_station():
    m = M
    x0, x1, y0, y1 = 13.6, CBX1, 0.0, 4.6
    # half walls with glazing above; door gap on the west side (y 0.5..1.6)
    B("gs_wall_n", x0, x1, y1 - 0.15, y1, 0, 1.05, m["corp"])
    B("gs_wall_w_a", x0, x0 + 0.15, 1.6, y1, 0, 1.05, m["corp"])
    B("gs_wall_w_b", x0, x0 + 0.15, 0.0, 0.5, 0, 2.8, m["corp"])
    B("gs_post_nw", x0, x0 + 0.15, y1 - 0.15, y1, 1.05, 2.8, m["corp"])
    B("gs_post_w", x0, x0 + 0.15, 1.6, 1.75, 1.05, 2.8, m["corp"])
    B("gs_head_w", x0, x0 + 0.15, 0.5, 1.6, 2.2, 2.8, m["corp"])
    B("gs_sill_n", x0, x1, y1 - 0.2, y1, 1.05, 1.1, m["dark"])
    B("gs_roof", x0, x1, y0, y1, 2.8, 2.95, m["corp"])
    B("gs_fascia", x0 - 0.02, x1, y1, y1 + 0.03, 2.5, 2.95, m["teal"])
    sign("gs_name", "VENDOR SECURE OPERATIONS", (x0 + x1) / 2, y1 + 0.03, 2.72, 90, 0.16, m_text=m["corp"])
    GLASS["booth"].append(B("glass_gs_n", x0 + 0.15, x1, y1 - 0.09, y1 - 0.07, 1.1, 2.8, m["glass"], "glass"))
    GLASS["booth"].append(B("glass_gs_w", x0 + 0.06, x0 + 0.08, 1.75, y1 - 0.15, 1.1, 2.8, m["glass"], "glass"))
    # console along the north glass with four monitors facing the guard
    B("gs_console", x0 + 0.3, x1 - 0.1, y1 - 0.85, y1 - 0.15, 0, 0.78, m["dark"])
    B("gs_console_top", x0 + 0.25, x1 - 0.05, y1 - 0.9, y1 - 0.15, 0.78, 0.82, m["steel"])
    for i in range(4):
        x = x0 + 0.55 + i * 0.52
        box(f"gs_mon_{i}", (0.5, 0.05, 0.32), (x, y1 - 0.45, 1.05), m["black"], 0.01)
        box(f"gs_mon_stand_{i}", (0.06, 0.06, 0.22), (x, y1 - 0.42, 0.9), m["black"])
        led(f"monitor_{i}", plane(f"led_monitor_{i}", 0.46, 0.28, (x, y1 - 0.476, 1.05), (math.radians(90), 0, 0), m["led_screen"], collection="leds"))
        area("b", f"L_mon_{i}", (0.44, 0.26), (x, y1 - 0.5, 1.05), (x, y1 - 3, 0.9), 4, (0.5, 0.8, 1.0))
    box("gs_chair_seat", (0.48, 0.46, 0.08), (x0 + 1.3, y1 - 1.5, 0.48), m["black"], 0.03)
    cyl("gs_chair_post", 0.03, 0.44, (x0 + 1.3, y1 - 1.5, 0.22), m["steel"], verts=8)
    box("gs_chair_back", (0.46, 0.06, 0.5), (x0 + 1.3, y1 - 1.75, 0.82), m["black"], 0.03)
    B("gs_keys", x1 - 0.06, x1, 0.8, 1.5, 1.2, 1.9, m["steel"])
    B("gs_file", x1 - 0.5, x1 - 0.02, 0.05, 0.6, 0, 1.3, m["steel"])
    fluoro("gs", (x0 + x1) / 2, 2.3, 2.79, 1.2, "x", 50)


# ------------------------------------------------------------------ library


def library():
    m = M
    X0, X1, Y0, Y1, H = -12.3, -4.3, 8.0, 14.0, 3.2
    B("lib_floor", X0, X1, Y0, Y1, -0.2, 0, tiles("pr_lib_floor", (0.4, 0.33, 0.27), (0.37, 0.3, 0.25), size=0.5, mortar=(0.2, 0.17, 0.14), mortar_w=0.003, noise=0.5))
    B("lib_wall_w", X0 - 0.2, X0, Y0 - 0.2, Y1 + 0.2, 0, H, m["cb_wall"])
    B("lib_wall_s", X0, X1, Y0 - 0.2, Y0, 0, H, m["cb_wall"])
    B("lib_wall_n", X0, X1, Y1, Y1 + 0.2, 0, H, m["cb_wall"])
    B("lib_roof", X0 - 0.2, X1, Y0 - 0.2, Y1 + 0.2, H, H + 0.2, m["slab"])
    B("lib_skirt_n", X0, X1, Y1 - 0.012, Y1, 0, 0.1, m["dark"])
    B("lib_skirt_s", X0, X1, Y0, Y0 + 0.012, 0, 0.1, m["dark"])
    B("lib_skirt_w", X0, X0 + 0.012, Y0, Y1, 0, 0.1, m["dark"])
    # wall shelving (north and west walls)
    def shelf_unit(name, x0, x1, y0, y1, h, along):
        B(f"{name}_back", x0, x1, y0, y1, 0, h, m["wood"]) if False else None
        B(f"{name}_carcass_a", x0, x0 + 0.03 if along == "x" else x1, y0, y1 if along == "x" else y0 + 0.03, 0, h, m["wood"])
        B(f"{name}_carcass_b", x1 - 0.03 if along == "x" else x0, x1, y1 - 0.03 if along == "y" else y0, y1, 0, h, m["wood"])
        nshelf = int(h / 0.38)
        for k in range(nshelf + 1):
            zz = 0.08 + k * 0.38
            B(f"{name}_board_{k}", x0, x1, y0, y1, zz - 0.02, zz, m["wood"])
            if k < nshelf:
                fill = 0.75 if (k + len(name)) % 3 else 0.45
                if along == "x":
                    B(f"{name}_books_{k}", x0 + 0.04, x0 + 0.04 + (x1 - x0 - 0.08) * fill, y0 + 0.03, y1 - 0.02, zz, zz + 0.26, m["books"])
                else:
                    B(f"{name}_books_{k}", x0 + 0.03, x1 - 0.02, y0 + 0.04, y0 + 0.04 + (y1 - y0 - 0.08) * fill, zz, zz + 0.26, m["books"])

    for i in range(4):
        shelf_unit(f"lib_shelf_n_{i}", X0 + 0.3 + i * 1.6, X0 + 1.8 + i * 1.6, Y1 - 0.35, Y1, 2.0, "x")
    for i in range(3):
        shelf_unit(f"lib_shelf_w_{i}", X0, X0 + 0.35, Y0 + 0.4 + i * 1.6, Y0 + 1.9 + i * 1.6, 2.0, "y")
    # a freestanding double-sided stack in the middle
    for side, (ya, yb) in enumerate(((11.0, 11.32), (11.34, 11.66))):
        for i in range(2):
            shelf_unit(f"lib_stack_{side}_{i}", -10.8 + i * 1.5, -9.3 + i * 1.5, ya, yb, 1.6, "x")
    # reading tables with chairs
    for i, x in enumerate((-10.0, -7.6)):
        B(f"lib_table_{i}", x - 0.8, x + 0.8, 9.1, 9.9, 0.72, 0.76, m["wood"])
        for sx in (-0.72, 0.72):
            for sy in (9.15, 9.85):
                B(f"lib_tleg_{i}_{sx}_{sy}", x + sx - 0.03, x + sx + 0.03, sy - 0.03, sy + 0.03, 0, 0.72, m["steel"])
        for sx in (-0.4, 0.4):
            for sy, back in ((8.65, 8.45), (10.35, 10.55)):
                B(f"lib_chair_{i}_{sx}_{sy}", x + sx - 0.21, x + sx + 0.21, sy - 0.2, sy + 0.2, 0.42, 0.46, m["plastic"])
                B(f"lib_chairback_{i}_{sx}_{sy}", x + sx - 0.2, x + sx + 0.2, back - 0.02, back + 0.02, 0.46, 0.85, m["plastic"])
                for lx in (-0.18, 0.18):
                    for ly in (-0.17, 0.17):
                        B(f"lib_cleg_{i}_{sx}_{sy}_{lx}_{ly}", x + sx + lx - 0.012, x + sx + lx + 0.012, sy + ly - 0.012, sy + ly + 0.012, 0, 0.42, m["steel"])
        B(f"lib_book_open_{i}", x - 0.3, x, 9.3, 9.55, 0.76, 0.78, m["linen"])
    # the kiosk terminal against the south wall, facing north
    kx, ky = -6.2, Y0
    B("kiosk_base", kx - 0.35, kx + 0.35, ky + 0.02, ky + 0.42, 0, 0.08, m["dark"])
    B("kiosk_body", kx - 0.28, kx + 0.28, ky + 0.05, ky + 0.35, 0.08, 1.1, m["corp"], bev=0.02)
    box("kiosk_head", (0.66, 0.12, 0.52), (kx, ky + 0.24, 1.45), m["corp"], 0.02, rot=(math.radians(-12), 0, 0))
    box("kiosk_bezel", (0.58, 0.02, 0.42), (kx, ky + 0.305, 1.452), m["black"], rot=(math.radians(-12), 0, 0))
    sp = plane("led_kiosk", 0.52, 0.36, (kx, ky + 0.318, 1.455), (math.radians(90 - 12), 0, math.radians(180)), m["led_kiosk"], collection="leds")
    sp.rotation_euler = (0, 0, 0)
    led("kiosk", sp)
    B("kiosk_shelf", kx - 0.25, kx + 0.25, ky + 0.35, ky + 0.5, 1.0, 1.03, m["dark"])
    B("kiosk_band", kx - 0.285, kx + 0.285, ky + 0.35, ky + 0.355, 0.85, 0.95, m["teal"])
    sign("kiosk_brand", "VENDOR LEARN", kx, ky + 0.31, 1.82, 90, 0.08, m_text=m["teal"])
    area("b", "L_kiosk", (0.5, 0.34), (kx, ky + 0.36, 1.45), (kx, ky + 3, 1.2), 5, (0.4, 0.9, 0.9))
    sign("lib_poster", "KNOWLEDGE IS A SUBSCRIPTION", -8.3, Y0 + 0.02, 2.2, 90, 0.16, panel=(3.4, 0.34))
    sign("lib_name", "LIBRARY", -8.3, Y1 - 0.0, 2.55, -90, 0.2, m_text=m["teal"]) if False else None
    for x in (-10.0, -6.5):
        for y in (9.5, 12.5):
            fluoro("lib", x, y, H, 1.2, "x", 55)


# ------------------------------------------------------------------ yard


def yard():
    m = M
    X0, X1, Y0, Y1 = -14.0, 22.0, -26.0, -0.23
    B("yard_slab", X0, X1, Y0, Y1, -0.2, 0, m["yard"])
    # drains and patched cracks
    for i, (x, y) in enumerate(((0, -8), (12, -14), (-6, -20))):
        B(f"yard_drain_{i}", x - 0.3, x + 0.3, y - 0.3, y + 0.3, 0, 0.004, m["dark"])
    # basketball half court (lines are 4 mm paint)
    cx, cy = 10.0, -12.0
    lw = 0.05
    B("court_base", cx - 7.5, cx + 7.5, cy - 7.0, cy - 7.0 + lw, 0, 0.003, m["white_line"])
    B("court_side_w", cx - 7.5, cx - 7.5 + lw, cy - 7.0, cy + 7.0, 0, 0.003, m["white_line"])
    B("court_side_e", cx + 7.5 - lw, cx + 7.5, cy - 7.0, cy + 7.0, 0, 0.003, m["white_line"])
    B("court_half", cx - 7.5, cx + 7.5, cy + 7.0 - lw, cy + 7.0, 0, 0.003, m["white_line"])
    B("court_key_w", cx - 2.45, cx - 2.4, cy - 7.0, cy - 1.2, 0, 0.003, m["white_line"])
    B("court_key_e", cx + 2.4, cx + 2.45, cy - 7.0, cy - 1.2, 0, 0.003, m["white_line"])
    B("court_ft", cx - 2.45, cx + 2.45, cy - 1.25, cy - 1.2, 0, 0.003, m["white_line"])
    B("court_paint", cx - 2.4, cx + 2.4, cy - 6.95, cy - 1.25, 0, 0.002, m["orange"])
    # hoop: pole, arm, backboard, rim
    hx, hy = cx, cy - 8.2
    cyl("hoop_pole", 0.08, 3.4, (hx, hy, 1.7), m["galv"], verts=12)
    box("hoop_arm", (0.08, 1.2, 0.08), (hx, hy + 0.6, 3.3), m["galv"])
    box("hoop_board", (1.8, 0.04, 1.05), (hx, hy + 1.2, 3.45), m["board"])
    box("hoop_square", (0.59, 0.045, 0.45), (hx, hy + 1.2, 3.25), m["white_line"]) if False else None
    box("hoop_square_t", (0.59, 0.046, 0.04), (hx, hy + 1.2, 3.45), m["red"])
    box("hoop_square_l", (0.04, 0.046, 0.45), (hx - 0.29, hy + 1.2, 3.25), m["red"])
    box("hoop_square_r", (0.04, 0.046, 0.45), (hx + 0.29, hy + 1.2, 3.25), m["red"])
    torus("hoop_rim", 0.23, 0.01, (hx, hy + 1.45, 3.05), m["orange"], major=20, minor=6)
    cyl("hoop_net", 0.22, 0.4, (hx, hy + 1.45, 2.85), m["linen"], verts=12, r2=0.15, fill="NOTHING")
    box("hoop_pad", (0.3, 0.3, 1.8), (hx, hy, 0.9), m["teal"])
    # concrete benches with steel seats
    for i, (x, y, rz) in enumerate(((-8.0, -6.0, 0), (-8.0, -12.0, 0), (-8.0, -18.0, 0), (2.0, -24.0, 90), (-4.0, -24.0, 90))):
        r = math.radians(rz)
        for k in (-0.8, 0.8):
            dx, dy = (0, k) if rz == 0 else (k, 0)
            box(f"bench_leg_{i}_{k}", (0.4, 0.15, 0.42) if rz == 0 else (0.15, 0.4, 0.42), (x + dx, y + dy, 0.21), m["concrete"])
        box(f"bench_seat_{i}", (0.45, 2.0, 0.06), (x, y, 0.45), m["galv"], rot=(0, 0, r))
    # pull-up bars
    for k in (-0.8, 0.8):
        cyl(f"pullup_post_{k}", 0.05, 2.4, (-2.0 + k, -16.0, 1.2), m["galv"], verts=10)
    cyl("pullup_bar", 0.02, 1.6, (-2.0, -16.0, 2.3), m["galv"], rot=(0, math.pi / 2, 0), verts=8)
    # fence: kerb, posts, top outriggers with barbed strands, fabric as see-through glass
    runs = [((X0, -0.23), (X0, Y0)), ((X0, Y0), (X1, Y0)), ((X1, Y0), (X1, -0.23)), ((X0, -0.23), (-4.3, -0.23)), ((16.3, -0.23), (X1, -0.23))]
    fh = 4.0
    for ri, (a, b) in enumerate(runs):
        a, b = Vector((*a, 0)), Vector((*b, 0))
        d = b - a
        ang = math.atan2(d.y, d.x)
        c = (a + b) / 2
        box(f"fence_kerb_{ri}", (d.length + 0.3, 0.3, 0.3), (c.x, c.y, 0.15), m["concrete"], rot=(0, 0, ang))
        nposts = max(1, round(d.length / 3.0))
        for i in range(nposts + 1):
            p = a + d * (i / nposts)
            cyl(f"fence_post_{ri}_{i}", 0.05, fh + 0.3, (p.x, p.y, (fh + 0.3) / 2), m["galv"], verts=10)
        for k, zz in enumerate((0.32, fh / 2, fh)):
            box(f"fence_rail_{ri}_{k}", (d.length, 0.04, 0.04), (c.x, c.y, zz), m["galv"], rot=(0, 0, ang))
        GLASS["fence"].append(box(f"glass_fence_{ri}", (d.length, 0.01, fh - 0.32), (c.x, c.y, 0.32 + (fh - 0.32) / 2), m["fence"], rot=(0, 0, ang), collection="glass"))
        # outward-leaning outrigger strands
        out = Vector((-math.sin(ang), math.cos(ang), 0))
        cen = Vector((4.0, -13.0, 0))
        if out.dot(c - cen) < 0:
            out = -out
        for k in range(3):
            o = out * (0.15 + k * 0.17)
            box(f"fence_wire_{ri}_{k}", (d.length, 0.008, 0.008), (c.x + o.x, c.y + o.y, fh + 0.15 + k * 0.15), m["dark"], rot=(0, 0, ang))
    # watchtower in the south-east corner (outside the fence line, looking in)
    tx, ty = X1 + 2.5, Y0 - 2.5
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(f"tower_leg_{sx}_{sy}", (0.2, 0.2, 6.0), (tx + sx * 1.2, ty + sy * 1.2, 3.0), m["galv"])
    for k, zz in enumerate((2.0, 4.0)):
        for sx in (-1, 1):
            box(f"tower_brace_x_{k}_{sx}", (2.4, 0.08, 0.08), (tx, ty + sx * 1.2, zz), m["galv"])
            box(f"tower_brace_y_{k}_{sx}", (0.08, 2.4, 0.08), (tx + sx * 1.2, ty, zz), m["galv"])
    B("tower_floor", tx - 1.6, tx + 1.6, ty - 1.6, ty + 1.6, 6.0, 6.2, m["concrete"])
    for i, (x0, x1, y0, y1) in enumerate(((-1.6, 1.6, -1.6, -1.45), (-1.6, 1.6, 1.45, 1.6), (-1.6, -1.45, -1.45, 1.45), (1.45, 1.6, -1.45, 1.45))):
        B(f"tower_wall_{i}", tx + x0, tx + x1, ty + y0, ty + y1, 6.2, 7.2, m["corp"])
        B(f"tower_post_{i}", tx + (x0 if x1 - x0 < 1 else x0), tx + (x1 if x1 - x0 < 1 else x0 + 0.15), ty + (y0 if y1 - y0 < 1 else y0), ty + (y1 if y1 - y0 < 1 else y0 + 0.15), 7.2, 8.4, m["corp"])
        GLASS["tower"].append(B(f"glass_tower_{i}", tx + x0 + 0.05, tx + x1 - 0.05, ty + y0 + 0.05, ty + y1 - 0.05, 7.2, 8.4, m["glass"], "glass"))
    B("tower_roof", tx - 2.0, tx + 2.0, ty - 2.0, ty + 2.0, 8.4, 8.6, m["teal"])
    sign("tower_logo", "VENDOR", tx, ty + 2.01, 8.5, 90, 0.16, m_text=m["corp"]) if False else None
    for k in range(20):
        box(f"tower_rung_{k}", (0.5, 0.04, 0.04), (tx, ty + 1.35, 0.3 + k * 0.29), m["galv"])
    for sx in (-1, 1):
        box(f"tower_ladder_{sx}", (0.04, 0.06, 6.0), (tx + sx * 0.25, ty + 1.35, 3.0), m["galv"])
    # searchlight on the tower (group c)
    cyl("tower_search", 0.25, 0.4, (tx - 1.2, ty + 1.2, 8.85), m["dark"], rot=(math.radians(60), 0, math.radians(135)), verts=16)
    spot("c", "L_tower", (tx - 1.4, ty + 1.4, 8.8), (4.0, -12.0, 0), 9000, 28, 0.4, 0.1, (1.0, 0.97, 0.9))
    # floodlight poles
    for i, (x, y) in enumerate(((X0 + 0.8, -1.2), (X0 + 0.8, Y0 + 0.8), (X1 - 0.8, -1.2), (6.0, Y0 + 0.8))):
        cyl(f"flood_pole_{i}", 0.12, 10.0, (x, y, 5.0), m["galv"], verts=12, r2=0.08)
        aim = Vector((4.0, -13.0, 0.0))
        d = (aim - Vector((x, y, 10.0))).normalized()
        q = d.to_track_quat("-Z", "Y").to_euler()
        for k in (-0.35, 0.35):
            side = Vector((-d.y, d.x, 0)).normalized() * k
            hp = (x + side.x, y + side.y, 10.1)
            box(f"flood_head_{i}_{k}", (0.6, 0.5, 0.15), hp, m["dark"], rot=q)
            led("flood", box(f"led_flood_{i}_{k}", (0.5, 0.4, 0.02), (hp[0] + d.x * 0.09, hp[1] + d.y * 0.09, hp[2] + d.z * 0.09), m["led_flood"], rot=q, collection="leds"))
        spot("c", f"L_flood_{i}", (x + d.x * 0.3, y + d.y * 0.3, 10.0), tuple(aim), 16000, 75, 0.5, 0.3, (1.0, 0.96, 0.88))


# ------------------------------------------------------------------ corridor, laundry


def corridor():
    m = M
    X0, X1, Y0, Y1, H = 16.3, 27.8, 5.5, 9.5, 3.2
    B("cor_floor", X0, X1, Y0, Y1, -0.2, 0, m["floor"])
    B("cor_wall_s", X0, X1, Y0 - 0.2, Y0, 0, H, m["cb_wall"])
    B("cor_wall_n", X0, X1, Y1, Y1 + 0.2, 0, H, m["cb_wall"])
    B("cor_roof", X0, X1, Y0 - 0.2, Y1 + 0.2, H, H + 0.2, m["slab"])
    B("cor_band_s", X0, X1, Y0, Y0 + 0.01, 1.1, 1.25, m["teal"])
    B("cor_band_n", X0, X1, Y1 - 0.01, Y1, 1.1, 1.25, m["teal"])
    B("cor_skirt_s", X0, X1, Y0, Y0 + 0.012, 0, 0.1, m["dark"])
    B("cor_skirt_n", X0, X1, Y1 - 0.012, Y1, 0, 0.1, m["dark"])
    # pilasters (full cover)
    for x in (19.5, 23.5):
        B(f"cor_pil_s_{x}", x - 0.3, x + 0.3, Y0, Y0 + 0.4, 0, H, m["cb_wall"])
        B(f"cor_pil_n_{x}", x - 0.3, x + 0.3, Y1 - 0.4, Y1, 0, H, m["cb_wall"])
    # checkpoint desk (waist cover) on the north wall, a steel barricade (waist) on the south
    B("cor_desk", 20.6, 22.4, Y1 - 0.85, Y1 - 0.05, 0, 1.05, m["corp"])
    B("cor_desk_top", 20.55, 22.45, Y1 - 0.9, Y1 - 0.05, 1.05, 1.09, m["dark"])
    box("cor_desk_mon", (0.45, 0.05, 0.3), (21.5, Y1 - 0.35, 1.3), m["black"], 0.01)
    B("cor_barricade", 24.8, 26.2, Y0 + 0.1, Y0 + 0.7, 0, 1.05, m["yellow"])
    for k in range(4):
        B(f"cor_barricade_stripe_{k}", 24.9 + k * 0.35, 25.05 + k * 0.35, Y0 + 0.69, Y0 + 0.71, 0.2, 0.9, m["black"])
    # laundry carts parked against the wall (waist cover)
    for i, x in enumerate((17.6, 26.4)):
        y = Y1 - 0.55 if i == 0 else Y0 + 1.25
        B(f"cor_cart_{i}", x - 0.6, x + 0.6, y - 0.35, y + 0.35, 0.15, 1.0, m["canvas"])
        B(f"cor_cart_frame_{i}", x - 0.62, x + 0.62, y - 0.37, y + 0.37, 0.9, 1.0, m["galv"])
        for sx in (-0.5, 0.5):
            for sy in (-0.28, 0.28):
                cyl(f"cor_cart_wheel_{i}_{sx}_{sy}", 0.07, 0.04, (x + sx, y + sy, 0.07), m["rubber"], rot=(math.pi / 2, 0, 0), verts=10)
    sign("cor_sign", "LAUNDRY  >", 22.0, Y0 + 0.01, 2.3, 90, 0.16, panel=(1.6, 0.32))
    sign("cor_sign2", "SMILE. YOU ARE TRAINING DATA.", 18.2, Y1 - 0.01, 2.3, -90, 0.12, panel=(2.8, 0.28))
    # CCTV dome
    for x in (18.0, 26.0):
        torus(f"cor_cctv_{x}", 0.08, 0.04, (x, 7.5, H - 0.05), m["dark"], major=12, minor=6)
    for x in (17.8, 20.8, 23.8, 26.8):
        fluoro("cor", x, 7.5, H, 1.2, "x", 60)
    exit_sign("exit_cor", 27.75, 8.6, 2.6, 180) if False else None


def laundry():
    m = M
    X0, X1, Y0, Y1, H = 28.0, 40.0, 1.0, 15.0, 4.0
    B("ld_floor", X0, X1, Y0, Y1, -0.2, 0, m["epoxy"])
    holed("ld_wall_w", "y", X0 - 0.2, X0, Y0 - 0.2, Y1 + 0.2, 0, H, [(5.5, 9.5, 0, 2.9)], m["cb_wall"])
    B("ld_wall_s", X0, X1, Y0 - 0.2, Y0, 0, H, m["cb_wall"])
    B("ld_wall_n", X0, X1, Y1, Y1 + 0.2, 0, H, m["cb_wall"])
    B("ld_roof", X0 - 0.2, X1, Y0 - 0.2, Y1 + 0.2, H, H + 0.2, m["slab"])
    B("ld_band_s", X0, X1, Y0, Y0 + 0.01, 1.6, 1.7, m["teal"])
    sign("ld_name", "VENDOR CLEAN", 34.0, Y0 + 0.01, 3.0, 90, 0.35, m_text=m["teal"])
    sign("ld_note", "WASH CYCLE IS NOT A BREAK", 34.0, Y1 - 0.01, 3.2, -90, 0.16, panel=(3.0, 0.3))
    # washers along the north wall (full cover), dryers stacked on the south wall
    for i in range(5):
        x = 29.4 + i * 2.15
        B(f"ld_washer_{i}", x - 0.6, x + 0.6, Y1 - 1.1, Y1 - 0.05, 0, 1.55, m["stainless"], bev=0.02)
        B(f"ld_washer_panel_{i}", x - 0.6, x + 0.6, Y1 - 1.13, Y1 - 1.1, 1.25, 1.5, m["dark"])
        cyl(f"ld_washer_door_{i}", 0.3, 0.06, (x, Y1 - 1.13, 0.75), m["dark"], rot=(math.pi / 2, 0, 0), verts=24)
        cyl(f"ld_washer_glass_{i}", 0.22, 0.07, (x, Y1 - 1.135, 0.75), m["black"], rot=(math.pi / 2, 0, 0), verts=24)
        led("washers", box(f"led_washer_{i}", (0.12, 0.01, 0.05), (x + 0.35, Y1 - 1.14, 1.38), m["led_green"], collection="leds"))
        cyl(f"ld_washer_pipe_{i}", 0.05, H - 1.55, (x, Y1 - 0.3, 1.55 + (H - 1.55) / 2), m["galv"], verts=10)
    for i in range(4):
        x = 29.2 + i * 1.3
        B(f"ld_dryer_{i}", x - 0.6, x + 0.6, Y0 + 0.05, Y0 + 1.0, 0, 2.3, m["stainless"], bev=0.02)
        for zz in (0.6, 1.7):
            cyl(f"ld_dryer_door_{i}_{zz}", 0.3, 0.05, (x, Y0 + 1.02, zz), m["dark"], rot=(math.pi / 2, 0, 0), verts=20)
    # duct along the ceiling
    B("ld_duct", 28.5, 39.5, Y1 - 0.9, Y1 - 0.3, H - 0.6, H - 0.15, m["galv"])
    # folding tables (waist cover with baskets)
    for i, x in enumerate((32.0, 36.6)):
        B(f"ld_table_{i}", x - 1.5, x + 1.5, 7.4, 8.6, 0.88, 0.92, m["stainless"])
        B(f"ld_table_base_{i}", x - 1.4, x + 1.4, 7.5, 8.5, 0, 0.88, m["steel"])
        B(f"ld_basket_{i}_a", x - 1.2, x - 0.6, 7.6, 8.1, 0.92, 1.1, m["plastic"])
        B(f"ld_folded_{i}", x - 0.2, x + 0.6, 7.7, 8.3, 0.92, 1.02, m["orange_cloth"])
        B(f"ld_folded2_{i}", x + 0.8, x + 1.3, 7.8, 8.3, 0.92, 0.98, m["linen"])
    # linen cages (full cover)
    for i, (x, y) in enumerate(((34.5, 3.2), (37.6, 12.2))):
        B(f"ld_cage_{i}", x - 0.55, x + 0.55, y - 0.4, y + 0.4, 0.1, 1.9, m["galv"])
        B(f"ld_cage_linen_{i}", x - 0.5, x + 0.5, y - 0.35, y + 0.35, 0.12, 1.4, m["linen"])
    # static carts
    for i, (x, y) in enumerate(((30.0, 4.0), (31.5, 11.5))):
        B(f"ld_cart_{i}", x - 0.55, x + 0.55, y - 0.35, y + 0.35, 0.15, 1.0, m["canvas"])
        B(f"ld_cart_rim_{i}", x - 0.58, x + 0.58, y - 0.38, y + 0.38, 0.92, 1.0, m["galv"])
    # the trolley the player hides in (dyn)
    tx, ty = 38.4, 4.3
    parts = [
        B("tr_bin", tx - 0.6, tx + 0.6, ty - 0.38, ty + 0.38, 0.2, 0.95, m["canvas"], "dyn"),
        B("tr_rim", tx - 0.63, tx + 0.63, ty - 0.41, ty + 0.41, 0.92, 0.98, m["galv"], "dyn"),
        B("tr_base", tx - 0.62, tx + 0.62, ty - 0.4, ty + 0.4, 0.14, 0.2, m["galv"], "dyn"),
        B("tr_linen", tx - 0.55, tx + 0.55, ty - 0.33, ty + 0.33, 0.95, 1.05, m["linen"], "dyn"),
    ]
    for sx in (-0.52, 0.52):
        for sy in (-0.3, 0.3):
            parts.append(cyl(f"tr_wheel_{sx}_{sy}", 0.07, 0.04, (tx + sx, ty + sy, 0.07), m["rubber"], rot=(math.pi / 2, 0, 0), verts=10, collection="dyn"))
    tr = join("dyn_trolley", parts, "dyn")
    set_origin(tr, (tx, ty, 0.0))
    for x in (30.0, 34.0, 38.0):
        for y in (4.0, 7.0, 11.0):
            fluoro("laundry", x, y, H, 1.2, "x", 55)
    exit_sign("exit_ld", X1 - 0.03, 6.75, 3.25, 180)


# ------------------------------------------------------------------ dock


def dock():
    m = M
    X0, X1, Y0, Y1, H = 40.2, 68.0, -6.0, 18.0, 9.0
    CW = 4.5  # catwalk deck height
    B("dk_floor", X0, X1, Y0, Y1, -0.2, 0, tiles("pr_dock_floor", (0.4, 0.4, 0.38), (0.38, 0.38, 0.36), size=4.0, mortar=(0.2, 0.2, 0.2), mortar_w=0.006, noise=0.7, rough=0.9))
    holed("dk_wall_w", "y", 40.0, X0, Y0 - 0.2, Y1 + 0.2, 0, H, [(5.0, 8.5, 0, 3.0)], m["concrete"])
    holed("dk_wall_e", "y", X1, X1 + 0.2, Y0 - 0.2, Y1 + 0.2, 0, H, [(1.5, 6.5, 0, 5.0)], m["concrete"])
    B("dk_wall_s", X0, X1, Y0 - 0.2, Y0, 0, H, m["concrete"])
    B("dk_wall_n", X0, X1, Y1, Y1 + 0.2, 0, H, m["concrete"])
    B("dk_roof", 40.0, X1 + 0.2, Y0 - 0.2, Y1 + 0.2, H, H + 0.25, m["slab"])
    for i, x in enumerate((46.0, 52.0, 58.0, 64.0)):
        B(f"dk_truss_{i}", x - 0.15, x + 0.15, Y0, Y1, H - 0.7, H, m["dark"])
    # corporate paint: a teal dado and the bay graphics
    for nm, a in (("s", (X0, X1, Y0, Y0 + 0.01)), ("n", (X0, X1, Y1 - 0.01, Y1))):
        B(f"dk_dado_{nm}", *a, 0, 1.2, m["teal_dark"])
    sign("dk_logo", "VENDOR LOGISTICS", 54.0, Y0 + 0.01, 7.0, 90, 1.0, m_text=m["corp"])
    sign("dk_bay", "BAY 01", X1 - 0.01, 4.0, 6.0, 180, 0.6, m_text=m["corp"])
    sign("dk_slogan", "SAFETY FIRST. LIABILITY SECOND.", 54.0, Y1 - 0.01, 3.0, -90, 0.4, m_text=m["yellow"])
    # yellow floor hatching around the truck bay, bollards at the roller door
    for k in range(10):
        B(f"dk_hatch_{k}", 51.0 + k * 1.2, 51.5 + k * 1.2, 1.9, 2.0, 0, 0.003, m["yellow"])
        B(f"dk_hatch_n_{k}", 51.0 + k * 1.2, 51.5 + k * 1.2, 6.0, 6.1, 0, 0.003, m["yellow"])
    for y in (1.2, 6.8):
        cyl(f"dk_bollard_{y}", 0.12, 1.1, (X1 - 0.3, y, 0.55), m["yellow"], verts=14)
    # roller door: drum housing, guides, and the curtain (dyn, origin at its top)
    B("dk_drum", X1 - 0.6, X1, 1.2, 6.8, 5.0, 5.7, m["galv"])
    for y in (1.45, 6.55):
        B(f"dk_guide_{y}", X1 - 0.15, X1, y - 0.06, y + 0.06, 0, 5.0, m["dark"])
    rd = B("dyn_roller_door", X1 - 0.12, X1 - 0.04, 1.5, 6.5, 0.0, 5.0, tiles("pr_roller", (0.55, 0.56, 0.55), (0.52, 0.53, 0.52), size=0.12, mortar=(0.3, 0.3, 0.3), mortar_w=0.06, noise=0.3, rough=0.5, axis="x"), "dyn")
    set_origin(rd, (X1 - 0.08, 4.0, 5.0))
    # the truck, backed in, cab toward the door
    truck()
    # pallet racking in the north half: two rows with a cross aisle at x 52..54.6
    def rack(name, xa, xb, y0, y1, levels=(0.15, 1.5, 2.85)):
        nb = round((xb - xa) / 2.7)
        for i in range(nb + 1):
            x = xa + i * (xb - xa) / nb
            for yy in (y0, y1 - 0.08):
                B(f"{name}_up_{i}_{yy}", x - 0.05, x + 0.05, yy, yy + 0.08, 0, 4.0, m["teal"])
        for lv in levels:
            for yy in (y0, y1 - 0.06):
                B(f"{name}_beam_{lv}_{yy}", xa, xb, yy, yy + 0.06, lv + 0.05, lv + 0.15, m["orange"])
        for i in range(nb):
            xa_, xb_ = xa + i * (xb - xa) / nb + 0.1, xa + (i + 1) * (xb - xa) / nb - 0.1
            for k, lv in enumerate(levels):
                full = (i + k + len(name)) % 3 != 0 or lv < 0.2
                B(f"{name}_pal_{i}_{k}", xa_, xb_, y0 + 0.05, y1 - 0.05, lv + 0.15, lv + 0.3, m["pallet"])
                if full:
                    B(f"{name}_load_{i}_{k}", xa_ + 0.05, xb_ - 0.05, y0 + 0.08, y1 - 0.08, lv + 0.3, lv + 1.2, m["wrap"] if (i + k) % 2 else m["cardboard"])

    rack("dk_rack_a", 44.5, 52.6, 12.4, 13.6)
    rack("dk_rack_b", 55.0, 63.1, 12.4, 13.6)
    rack("dk_rack_c", 46.0, 51.4, 9.0, 10.2)
    rack("dk_rack_d", 56.5, 61.9, 9.0, 10.2)
    # crates (full cover, 2.2 m), pallet stacks and jersey barriers (waist cover), a forklift
    def crate(name, x, y, sx=1.2, sy=1.2, h=1.1, stack=2):
        for k in range(stack):
            B(f"{name}_{k}", x - sx / 2, x + sx / 2, y - sy / 2, y + sy / 2, k * h, (k + 1) * h - 0.01, m["crate"], bev=0.01)
            for j in (0.25, 0.75):
                B(f"{name}_slat_{k}_{j}", x - sx / 2 - 0.01, x + sx / 2 + 0.01, y - sy / 2 - 0.01, y + sy / 2 + 0.01, k * h + h * j - 0.04, k * h + h * j + 0.04, m["wood"])

    def pallet_stack(name, x, y, h=1.05):
        B(f"{name}_pal", x - 0.6, x + 0.6, y - 0.5, y + 0.5, 0, 0.15, m["pallet"])
        B(f"{name}_load", x - 0.55, x + 0.55, y - 0.45, y + 0.45, 0.15, h, m["wrap"], bev=0.03)

    def jersey(name, x, y, along="x"):
        sx, sy = (2.0, 0.6) if along == "x" else (0.6, 2.0)
        B(f"{name}_base", x - sx / 2, x + sx / 2, y - sy / 2, y + sy / 2, 0, 0.3, m["jersey"])
        B(f"{name}_top", x - (sx / 2 if along == "x" else 0.15), x + (sx / 2 if along == "x" else 0.15), y - (0.15 if along == "x" else sy / 2), y + (0.15 if along == "x" else sy / 2), 0.3, 1.0, m["jersey"])

    pallet_stack("dk_ps_0", 43.4, 3.0)
    pallet_stack("dk_ps_1", 43.4, 10.6)
    jersey("dk_jb_0", 46.5, 6.75, "y")
    crate("dk_cr_0", 45.6, -2.2)
    crate("dk_cr_1", 46.9, -2.2, stack=1)
    crate("dk_cr_2", 52.8, -0.6)
    crate("dk_cr_3", 58.0, -3.8, 1.4, 1.4, 1.2, 2)
    crate("dk_cr_4", 63.0, -1.4, stack=1)
    crate("dk_cr_5", 49.2, 15.6)
    crate("dk_cr_6", 60.6, 15.5, stack=1)
    pallet_stack("dk_ps_2", 50.0, 0.4)
    pallet_stack("dk_ps_3", 55.8, -2.6)
    pallet_stack("dk_ps_4", 61.0, 0.2)
    pallet_stack("dk_ps_5", 65.4, 9.4)
    pallet_stack("dk_ps_6", 54.0, 15.6)
    jersey("dk_jb_1", 49.0, -4.6, "x")
    jersey("dk_jb_2", 64.5, 11.3, "y") if False else None
    jersey("dk_jb_3", 63.4, 8.3, "x")
    forklift(53.4, -4.2)
    # small dock office in the SE corner (solid walls, a window)
    ox0, ox1, oy0, oy1 = 63.0, X1, Y0, -1.6
    B("dk_office_w", ox0, ox0 + 0.15, oy0, oy1, 0, 2.8, m["corp"])
    holed("dk_office_n", "x", oy1 - 0.15, oy1, ox0, X1, 0, 2.8, [(64.0, 66.4, 1.0, 2.2)], m["corp"])
    B("dk_office_roof", ox0, X1, oy0, oy1, 2.8, 2.95, m["corp"])
    GLASS["office"].append(B("glass_office", 64.0, 66.4, oy1 - 0.09, oy1 - 0.07, 1.0, 2.2, m["glass"], "glass"))
    B("dk_office_desk", 64.2, 66.2, oy1 - 0.9, oy1 - 0.2, 0, 0.76, m["wood"])
    sign("dk_office_sign", "DISPATCH", 64.6, oy1 + 0.005, 2.5, 90, 0.16, m_text=m["teal"]) if False else None
    # catwalks: west (x 40.2..42.2) and north (y 16..18) at 4.5 m, a bridge out to x 60 at y 7.2..8.4
    gt = 0.12
    B("cw_west", X0, 42.2, Y0, Y1, CW - gt, CW, m["grating"])
    B("cw_north", 42.2, X1, 16.0, Y1, CW - gt, CW, m["grating"])
    B("cw_bridge", 42.2, 60.0, 7.2, 8.4, CW - gt, CW, m["grating"])
    B("cw_landing_s", 42.2, 44.4, Y0, -4.8, CW - gt, CW, m["grating"])
    railing("cw_rail_w_a", (42.2, -4.8), (42.2, 7.2), CW, 1.1, infill=False)
    railing("cw_rail_w_b", (42.2, 8.4), (42.2, 16.0), CW, 1.1, infill=False)
    railing("cw_rail_n", (42.2, 16.0), (66.8, 16.0), CW, 1.1, infill=False)
    railing("cw_rail_br_s", (42.2, 7.2), (60.0, 7.2), CW, 1.1, infill=False)
    railing("cw_rail_br_n", (42.2, 8.4), (60.0, 8.4), CW, 1.1, infill=False)
    railing("cw_rail_br_e", (60.0, 7.2), (60.0, 8.4), CW, 1.1, infill=False)
    railing("cw_rail_land", (44.4, -4.8), (44.4, -4.8 + 0.01), CW, 1.1, infill=False) if False else None
    railing("cw_rail_land_n", (42.2, -4.8), (44.4, -4.8), CW, 1.1, infill=False)
    # catwalk supports (also cover on the floor)
    for x in (48.0, 54.0, 60.0):
        B(f"cw_col_br_{x}", x - 0.15, x + 0.15, 7.65, 7.95, 0, CW - gt, m["dark"])
    for y in (-2.0, 3.0, 11.0):
        B(f"cw_col_w_{y}", 42.05, 42.35, y - 0.15, y + 0.15, 0, CW - gt, m["dark"])
    for x in (46.0, 52.0, 58.0, 64.0):
        B(f"cw_col_n_{x}", x - 0.15, x + 0.15, 15.85, 16.15, 0, CW - gt, m["dark"])
    # stair S1 along the south wall: rises west from x 51.4 to the landing at x 44.4
    n = 25
    rise, run = CW / n, 0.28
    for i in range(n):
        xa = 44.4 + (n - 1 - i) * run
        B(f"cw_st1_{i}", xa, xa + run, Y0, -4.8, 0, (i + 1) * rise, m["concrete"] if i < 0 else m["dark"])
        B(f"cw_st1_nose_{i}", xa, xa + 0.04, Y0, -4.8, (i + 1) * rise, (i + 1) * rise + 0.006, m["yellow"])
    L = math.hypot(n * run, CW)
    ang = math.atan2(CW, n * run)
    box("cw_st1_rail", (L, 0.05, 0.05), (44.4 + n * run / 2, -4.8, CW / 2 + 1.0), m["bars"], rot=(0, ang, 0))
    box("cw_st1_mid", (L, 0.04, 0.04), (44.4 + n * run / 2, -4.8, CW / 2 + 0.5), m["bars"], rot=(0, ang, 0))
    # stair S2 along the east wall: rises north from y 9.0 to the north catwalk at y 16
    for i in range(n):
        ya = 9.0 + i * run
        B(f"cw_st2_{i}", 66.8, X1, ya, ya + run, 0, (i + 1) * rise, m["dark"])
        B(f"cw_st2_nose_{i}", 66.8, X1, ya + run - 0.04, ya + run, (i + 1) * rise, (i + 1) * rise + 0.006, m["yellow"])
    L2 = math.hypot(n * run, CW)
    ang2 = math.atan2(CW, n * run)
    box("cw_st2_rail", (0.05, L2, 0.05), (66.8, 9.0 + n * run / 2, CW / 2 + 1.0), m["bars"], rot=(ang2, 0, 0))
    box("cw_st2_mid", (0.04, L2, 0.04), (66.8, 9.0 + n * run / 2, CW / 2 + 0.5), m["bars"], rot=(ang2, 0, 0))
    B("cw_st2_land", 66.8, X1, 16.0 - 0.0, 16.0, CW - gt, CW, m["grating"]) if False else None
    # sodium high-bays (group c)
    for x in (46.0, 54.0, 62.0):
        for y in (-1.5, 6.0, 13.0):
            cyl(f"dk_hb_{x}_{y}", 0.25, 0.35, (x, y, H - 0.9), m["dark"], verts=16, r2=0.12)
            led("sodium", cyl(f"led_dk_hb_{x}_{y}", 0.22, 0.02, (x, y, H - 1.08), m["led_sodium"], verts=16, collection="leds"))
            point("c", f"L_hb_{x}_{y}", (x, y, H - 1.2), 1400, 0.15, (1.0, 0.58, 0.2))
    # a fluorescent over the laundry door so the threshold isn't black, the exit sign over the roller door
    exit_sign("exit_dk", X1 - 0.03, 4.0, 5.95, 180) if False else None
    exit_sign("exit_dk_w", X0 + 0.03, 6.75, 3.3, 0)


def truck():
    m = M
    y0, y1 = 2.78, 5.22
    yc = (y0 + y1) / 2
    # box body
    B("truck_box", 52.0, 59.6, y0, y1, 1.15, 3.75, m["truck"], bev=0.03)
    B("truck_box_rear", 51.95, 52.0, y0 + 0.05, y1 - 0.05, 1.2, 3.7, m["galv"])
    B("truck_box_seam", 51.94, 51.95, yc - 0.01, yc + 0.01, 1.2, 3.7, m["dark"])
    for zz in (1.5, 2.4, 3.3):
        B(f"truck_box_bar_{zz}", 51.92, 51.95, yc - 0.6, yc - 0.55, zz - 0.2, zz + 0.2, m["dark"]) if False else None
    B("truck_band_s", 52.1, 59.5, y0 - 0.005, y0, 1.3, 1.6, m["teal"])
    B("truck_band_n", 52.1, 59.5, y1, y1 + 0.005, 1.3, 1.6, m["teal"])
    sign("truck_logo_s", "VENDOR LOGISTICS", 55.8, y0 - 0.005, 2.6, -90, 0.45, m_text=m["teal"])
    sign("truck_logo_n", "VENDOR LOGISTICS", 55.8, y1 + 0.005, 2.6, 90, 0.45, m_text=m["teal"])
    B("truck_bumper_r", 51.8, 52.1, y0 + 0.1, y1 - 0.1, 0.8, 1.0, m["dark"])
    # chassis and cab
    B("truck_chassis", 52.2, 62.2, yc - 0.55, yc + 0.55, 0.65, 1.15, m["dark"])
    B("truck_cab", 59.8, 62.3, y0 + 0.03, y1 - 0.03, 0.95, 2.6, m["truck"], bev=0.06)
    B("truck_cab_roof", 59.9, 61.8, y0 + 0.13, y1 - 0.13, 2.6, 3.0, m["truck"], bev=0.05)
    B("truck_windscreen", 62.28, 62.32, y0 + 0.2, y1 - 0.2, 1.8, 2.5, m["black"])
    B("truck_grille", 62.3, 62.36, y0 + 0.4, y1 - 0.4, 1.0, 1.6, m["dark"])
    B("truck_bumper_f", 62.3, 62.5, y0, y1, 0.6, 0.95, m["dark"])
    for y, s in ((y0, -1), (y1, 1)):
        B(f"truck_cabwin_{s}", 60.6, 62.0, y + s * 0.01 - 0.02, y + s * 0.01 + 0.02, 1.8, 2.45, m["black"])
        B(f"truck_mirror_{s}", 62.1, 62.2, y + s * 0.25 - 0.05, y + s * 0.25 + 0.05, 1.9, 2.3, m["dark"])
        B(f"truck_step_{s}", 60.4, 61.2, y - s * 0.08 - 0.12, y - s * 0.08 + 0.12, 0.45, 0.52, m["galv"])
    led("truck", box("led_truck_head_l", (0.02, 0.3, 0.15), (62.37, y0 + 0.3, 1.2), m["led_flood"], collection="leds"))
    led("truck", box("led_truck_head_r", (0.02, 0.3, 0.15), (62.37, y1 - 0.3, 1.2), m["led_flood"], collection="leds"))
    for i, x in enumerate((53.4, 54.5, 61.0)):
        for s, y in ((-1, y0 + 0.2), (1, y1 - 0.2)):
            cyl(f"truck_wheel_{i}_{s}", 0.5, 0.32, (x, y, 0.5), m["rubber"], rot=(math.pi / 2, 0, 0), verts=20)
            cyl(f"truck_hub_{i}_{s}", 0.2, 0.33, (x, y, 0.5), m["galv"], rot=(math.pi / 2, 0, 0), verts=12)
    B("truck_mudguard_s", 52.9, 55.0, y0 - 0.02, y0 + 0.3, 1.0, 1.15, m["dark"])
    B("truck_mudguard_n", 52.9, 55.0, y1 - 0.3, y1 + 0.02, 1.0, 1.15, m["dark"])
    B("truck_side_guard_s", 55.4, 59.8, y0 + 0.02, y0 + 0.08, 0.5, 0.95, m["galv"])
    B("truck_side_guard_n", 55.4, 59.8, y1 - 0.08, y1 - 0.02, 0.5, 0.95, m["galv"])
    B("truck_tank", 57.0, 58.4, y0 + 0.1, y0 + 0.6, 0.55, 1.0, m["galv"])


def forklift(x, y):
    m = M
    B("fl_body", x - 0.6, x + 0.9, y - 0.55, y + 0.55, 0.2, 1.2, m["yellow"], bev=0.04)
    B("fl_counter", x + 0.7, x + 1.05, y - 0.55, y + 0.55, 0.2, 1.3, m["dark"])
    B("fl_seat", x + 0.1, x + 0.55, y - 0.25, y + 0.25, 1.2, 1.35, m["black"])
    for sx in (-0.55, 0.9):
        for sy in (-0.5, 0.5):
            B(f"fl_guard_{sx}_{sy}", x + sx - 0.03, x + sx + 0.03, y + sy - 0.03, y + sy + 0.03, 1.2, 2.15, m["dark"])
    B("fl_guard_top", x - 0.58, x + 0.93, y - 0.53, y + 0.53, 2.12, 2.18, m["dark"])
    B("fl_mast", x - 0.75, x - 0.6, y - 0.45, y + 0.45, 0.1, 2.3, m["dark"])
    for sy in (-0.3, 0.3):
        B(f"fl_fork_{sy}", x - 1.85, x - 0.75, y + sy - 0.06, y + sy + 0.06, 0.08, 0.13, m["galv"])
    for sx in (-0.35, 0.7):
        for sy in (-0.55, 0.55):
            cyl(f"fl_wheel_{sx}_{sy}", 0.25, 0.2, (x + sx, y + sy, 0.25), m["rubber"], rot=(math.pi / 2, 0, 0), verts=16)
    pallet_load = B("fl_pallet", x - 1.9, x - 0.8, y - 0.5, y + 0.5, 0.13, 0.28, m["pallet"])
    return pallet_load


def outside():
    m = M
    # apron outside the roller door, the compound's perimeter wall around everything
    B("ap_slab", 68.2, 86.0, -10.0, 20.0, -0.2, 0, m["asphalt"])
    B("ground", -24.0, 90.0, -36.0, 28.0, -0.4, -0.02, m["dirt"])
    for k in range(6):
        B(f"ap_line_{k}", 70.0 + k * 2.5, 70.12 + k * 2.5, -2.0, 10.0, 0, 0.003, m["yellow"])
    for i, (x0, x1, y0, y1) in enumerate(((-24.0, 90.0, -36.0, -35.6), (-24.0, 90.0, 27.6, 28.0), (-24.0, -23.6, -36.0, 28.0), (89.6, 90.0, -36.0, 28.0))):
        B(f"perim_{i}", x0, x1, y0, y1, -0.02, 6.0, m["ext"])
        B(f"perim_cap_{i}", x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1, 6.0, 6.2, m["concrete"])
    # service yard between the library and the yard fence (ground only), loading lamp outside the door
    cyl("ap_pole", 0.12, 8.0, (74.0, 12.0, 4.0), m["galv"], verts=12)
    box("ap_head", (0.6, 0.4, 0.15), (73.6, 11.4, 8.0), m["dark"], rot=(0, math.radians(20), 0))
    led("flood", box("led_ap_head", (0.5, 0.3, 0.02), (73.6, 11.4, 7.91), m["led_flood"], collection="leds"))
    spot("c", "L_apron", (73.6, 11.4, 7.8), (70.0, 4.0, 0.0), 9000, 80, 0.5, 0.3, (1.0, 0.95, 0.85))
    # exterior walls of the dock/laundry seen from the apron and yard: corporate paint band
    B("dk_ext_band", X1E, X1E + 0.02, -6.2, 18.2, 6.2, 7.0, m["teal"])
    sign("dk_ext_logo", "VENDOR", X1E + 0.02, 12.0, 7.6, 0, 0.9, m_text=m["corp"])


X1E = 68.2


def merge_leds_and_glass():
    for k, objs in LEDS.items():
        if k.startswith(("monitor_", "kiosk")) or len(objs) < 2:
            continue
        join(f"led_{k}", objs, "leds")
    for k, objs in GLASS.items():
        if len(objs) > 1:
            join(f"glass_{k}", objs, "glass")
        elif objs:
            objs[0].name = f"glass_{k}"


def markers():
    from kit import marker as mk

    mk("mk_cell_player", (3.9, 12.6, 0.0), -90)
    mk("mk_cell_tanaka", (6.3, 12.6, 0.0), -90)
    mk("mk_bunk", (2.9, 13.0, 0.0), 0)
    mk("mk_mess", (6.0, 6.2, 0.0), 90)
    mk("mk_yard_start", (-2.9, -1.4, 0.0), -90)
    mk("mk_yard_fight", (4.0, -13.0, 0.0), -90)
    mk("mk_kiosk", (-6.2, 9.05, 0.0), -90)
    mk("mk_trolley", (37.3, 4.3, 0.0), 0)
    mk("mk_dock_door", (39.3, 6.75, 0.0), 0)
    mk("mk_c8_start", (17.4, 7.5, 0.0), 0)
    mk("mk_drone", (54.0, 6.0, 6.0), 180)
    mk("mk_exit", (72.0, 4.0, 0.0), 0)
    # enemy spawns: corridor, laundry, dock floor, dock catwalks; each faces where the player comes from
    spawns = [
        (25.5, 6.2, 0.0, (17.0, 7.5)),
        (27.0, 8.8, 0.0, (17.0, 7.5)),
        (24.0, 9.2, 0.0, (17.0, 7.5)),
        (33.0, 6.6, 0.0, (28.0, 7.5)),
        (37.0, 9.4, 0.0, (28.0, 7.5)),
        (30.5, 12.6, 0.0, (28.0, 7.5)),
        (38.6, 2.6, 0.0, (28.0, 7.5)),
        (35.2, 12.4, 0.0, (28.0, 7.5)),
        (46.4, -3.4, 0.0, (40.2, 6.75)),
        (50.6, 11.1, 0.0, (40.2, 6.75)),
        (54.2, -0.8, 0.0, (40.2, 6.75)),
        (58.8, 14.8, 0.0, (40.2, 6.75)),
        (63.8, 7.5, 0.0, (40.2, 6.75)),
        (60.4, 1.4, 0.0, (40.2, 6.75)),
        (56.0, 7.0, 0.0, (40.2, 6.75)),
        (41.2, 12.0, 4.5, (40.2, 6.75)),
        (50.0, 17.0, 4.5, (40.2, 6.75)),
        (58.6, 7.8, 4.5, (40.2, 6.75)),
        (66.0, 17.0, 4.5, (40.2, 6.75)),
        (65.6, 0.0, 0.0, (40.2, 6.75)),
    ]
    for i, (x, y, z, (fx, fy)) in enumerate(spawns):
        mk(f"mk_enemy_{i:02d}", (x, y, z), math.degrees(math.atan2(fy - y, fx - x)))
    # cover: floor points on the player's (west / entry) side of cover, yaw pointing at the cover = toward the threat
    covers = [
        (19.0, 6.15, 19.5, 5.7),  # corridor pilaster S1
        (19.0, 8.85, 19.5, 9.3),  # pilaster N1
        (20.1, 8.3, 21.5, 9.0),  # checkpoint desk
        (23.0, 6.15, 23.5, 5.7),  # pilaster S2
        (23.0, 8.85, 23.5, 9.3),  # pilaster N2
        (24.3, 6.0, 25.5, 6.0),  # barricade
        (29.8, 3.2, 30.0, 4.0),  # laundry cart
        (30.1, 8.0, 31.0, 8.0),  # folding table 1
        (34.7, 8.0, 35.6, 8.0),  # folding table 2
        (33.7, 3.2, 34.5, 3.2),  # linen cage
        (31.0, 11.5, 31.5, 11.5),  # cart
        (36.8, 12.2, 37.6, 12.2),  # cage 2
        (42.6, 3.0, 43.4, 3.0),  # dock pallet stack
        (42.6, 10.6, 43.4, 10.6),  # dock pallet stack
        (45.8, 6.75, 46.5, 6.75),  # jersey
        (44.7, -2.2, 45.6, -2.2),  # crate stack
        (49.2, 0.4, 50.0, 0.4),  # pallet stack
        (47.6, 7.8, 48.0, 7.8),  # bridge column
        (51.6, 4.0, 52.0, 4.0),  # truck rear
        (51.9, -0.6, 52.8, -0.6),  # crate
        (45.3, 9.6, 46.0, 9.6),  # rack C end
        (55.0, -2.6, 55.8, -2.6),  # pallet stack
        (57.1, -3.8, 58.0, -3.8),  # big crate
        (53.6, 7.8, 54.0, 7.8),  # bridge column 2
        (55.9, 9.6, 56.5, 9.6),  # rack D end
        (60.2, 0.2, 61.0, 0.2),  # pallet stack
        (62.6, 8.3, 63.4, 8.3),  # jersey
        (62.3, -1.4, 63.0, -1.4),  # crate
        (48.4, 15.6, 49.2, 15.6),  # crate north
        (43.0, 13.0, 44.5, 13.0),  # rack A end
    ]
    for i, (x, y, cx, cy) in enumerate(covers):
        mk(f"mk_cover_{i:02d}", (x, y, 0.0), math.degrees(math.atan2(cy - y, cx - x)))
    # guard patrols: hall loop around the mess tables, yard loop
    for i, p in enumerate(((0.8, 5.0), (6.0, 5.0), (11.4, 5.0), (11.4, 9.0), (6.0, 9.0), (0.8, 9.0))):
        mk(f"mk_patrol_a_{i}", (*p, 0.0))
    for i, p in enumerate(((-10.5, -3.5), (4.0, -3.5), (19.0, -3.5), (19.0, -22.5), (4.0, -22.5), (-10.5, -22.5))):
        mk(f"mk_patrol_b_{i}", (*p, 0.0))


def importance(ob):
    n = ob.name
    if n.startswith(("ground", "perim", "cb_roof", "lib_roof", "cor_roof", "ld_roof", "dk_roof", "cb_parapet", "ap_")):
        return 0.12
    if n.startswith(("cell_07", "cell_08", "dyn_cell", "kiosk", "led_", "lib_", "mess_", "gs_")):
        return 1.0
    if n.startswith("cell_"):
        return 0.45 if "_1" not in n[5:7] else 0.35
    if n.startswith(("yard_slab", "dk_wall", "cb_skin", "fence_", "tower_", "flood_", "dk_floor", "dk_ext")):
        return 0.3
    if n.startswith(("cb_wall", "cb_attic", "cb_slab", "cb_truss", "dk_truss", "dk_dado", "dk_logo", "dk_slogan", "dk_bay")):
        return 0.4
    if n.startswith(("cw_", "dk_rack", "dk_hatch")):
        return 0.45
    return 0.6


def build():
    reset_lights()
    LEDS.clear()
    for k in GLASS:
        GLASS[k] = []
    mats()
    cell_block()
    library()
    yard()
    corridor()
    laundry()
    dock()
    outside()
    merge_leds_and_glass()
    markers()
    return dict(lights=LIGHTS, sky=(0.02, 0.025, 0.05, 0.6))
