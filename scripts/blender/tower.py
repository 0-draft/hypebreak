"""
C4 level: "Deadline Tower", the HQ of a hyped AI startup, Tokyo, 05:00. Two baked areas in one atlas:

  lobby  ground floor at z = 0: glass street front with a revolving door, the side door the player slipped
         through, reception with a sleeping guard, speed gates (one maintenance lane left open), four lifts in
         night mode and the STAFF ONLY / 非常階段 door to the service stair.
  41F    at z = 30: stair landing, a patrolled corridor with glazed meeting rooms, a kitchen/printer nook, a dark
         open office, and the "server room" that is really a call centre: a wall of prop racks, then 4 x 6 desks.

Blender coordinates (z up); the runtime converts (x, y, z) -> (x, z, -y). Marker yaw is the empty's +X axis.

Light groups: a = ceiling lights (lobby downlights at night level, 41F corridor / emergency lights, cold),
b = screens (reception monitors, the call centre, rack LEDs, KPI board),
c = outside (street lamps, city glow through the glass, sky) + exit signs + the logo and the LED signage wall.
"""

import math
import os
import random

import bpy
import lib
from lib import box, coll, cyl, mat, plane, sphere, wood
from mathutils import Euler, Matrix, Vector

LIGHTS = {"a": [], "b": [], "c": []}
MATS = {}
FONTS = {}
RNG = random.Random(41)

# lobby
LH = 5.0  # lobby ceiling
# 41F
Z41 = 30.0
CH = 2.8  # office ceiling height


# ------------------------------------------------------------------ materials


def tiles(name, color, joint, w, h, offset=0.5, vary=0.08, noise=0.2, noise_scale=30.0, rough=0.5, mortar=0.004):
    """Floor/ceiling tiles from a brick texture on object coordinates (horizontal surfaces only)."""
    if name in lib.MATS:
        return lib.MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Roughness"].default_value = rough
    L = nt.links
    coord = nt.nodes.new("ShaderNodeTexCoord")
    br = nt.nodes.new("ShaderNodeTexBrick")
    br.offset = offset
    br.offset_frequency = 2
    br.inputs["Scale"].default_value = 1.0
    br.inputs["Mortar Size"].default_value = mortar
    br.inputs["Mortar Smooth"].default_value = 0.1
    br.inputs["Brick Width"].default_value = w
    br.inputs["Row Height"].default_value = h
    br.inputs["Bias"].default_value = 0.0
    br.inputs["Color1"].default_value = (*color, 1)
    br.inputs["Color2"].default_value = (*(c * (1 - vary) for c in color), 1)
    br.inputs["Mortar"].default_value = (*joint, 1)
    L.new(coord.outputs["Object"], br.inputs["Vector"])
    out = br.outputs["Color"]
    if noise > 0:
        tex = nt.nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = noise_scale
        tex.inputs["Detail"].default_value = 6.0
        L.new(coord.outputs["Object"], tex.inputs["Vector"])
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        mul.inputs[1].default_value = noise
        L.new(tex.outputs["Fac"], mul.inputs[0])
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        L.new(mul.outputs[0], mix.inputs["Factor"])
        L.new(out, mix.inputs["A"])
        mix.inputs["B"].default_value = (color[0] * 0.5, color[1] * 0.5, color[2] * 0.5, 1)
        out = mix.outputs["Result"]
    L.new(out, p.inputs["Base Color"])
    lib.MATS[name] = m
    return m


def M():
    led = lambda n, c, s=6.0: mat(n, c, 0.5, emit=c, emit_strength=s)  # noqa: E731
    return dict(
        # lobby
        stone_floor=tiles("stone_floor", (0.44, 0.42, 0.4), (0.16, 0.15, 0.14), 1.2, 0.6, noise=0.35, noise_scale=3.0, rough=0.15),
        stone_wall=mat("stone_wall", (0.6, 0.57, 0.52), 0.6, noise=0.35, noise_scale=9),
        stone_dark=mat("stone_dark", (0.17, 0.165, 0.16), 0.4, noise=0.3, noise_scale=14),
        logo_panel=mat("logo_panel", (0.055, 0.06, 0.068), 0.5, noise=0.25, noise_scale=30),
        plaster=mat("plaster", (0.72, 0.72, 0.7), 0.9, noise=0.08, noise_scale=6),
        solid_white=mat("solid_white", (0.78, 0.77, 0.74), 0.35, noise=0.05, noise_scale=10),
        steel=mat("steel", (0.55, 0.56, 0.57), 0.35, noise=0.12, noise_scale=60),
        steel_dark=mat("steel_dark", (0.2, 0.2, 0.21), 0.4),
        bronze=mat("bronze", (0.22, 0.17, 0.12), 0.35),
        black=mat("black_plastic", (0.035, 0.035, 0.04), 0.4),
        glass_black=mat("glass_black", (0.02, 0.02, 0.025), 0.1),
        frosted=mat("frosted", (0.66, 0.7, 0.72), 0.3, noise=0.05),
        teal=mat("sofa_teal", (0.06, 0.22, 0.24), 0.8, noise=0.2, noise_scale=50),
        mustard=mat("chair_mustard", (0.5, 0.33, 0.06), 0.8, noise=0.2, noise_scale=50),
        rug=mat("rug", (0.24, 0.22, 0.2), 0.95, noise=0.4, noise_scale=80),
        oak=wood("oak", (0.5, 0.36, 0.22), (0.32, 0.21, 0.12), 5.0),
        walnut=wood("walnut", (0.26, 0.17, 0.1), (0.14, 0.09, 0.05), 5.0),
        plant=mat("plant", (0.07, 0.17, 0.06), 0.9, noise=0.5, noise_scale=25),
        soil=mat("soil", (0.08, 0.06, 0.05), 1.0),
        planter=mat("planter", (0.2, 0.2, 0.19), 0.7, noise=0.3, noise_scale=12),
        paver=tiles("paver", (0.33, 0.32, 0.3), (0.12, 0.12, 0.12), 0.3, 0.3, noise=0.4, noise_scale=2.0, rough=0.9),
        asphalt=mat("asphalt", (0.07, 0.07, 0.075), 0.95, noise=0.4, noise_scale=60),
        concrete=mat("concrete", (0.4, 0.39, 0.37), 0.95, noise=0.5, noise_scale=5),
        paint_line=mat("paint_line", (0.8, 0.8, 0.75), 0.8),
        cone=mat("cone", (0.85, 0.3, 0.05), 0.6),
        sign_red=mat("sign_red", (0.62, 0.06, 0.05), 0.5),
        sign_white=mat("sign_white", (0.88, 0.88, 0.86), 0.6),
        paper=mat("paper", (0.9, 0.89, 0.85), 0.9),
        # 41F
        carpet=tiles("carpet", (0.16, 0.17, 0.2), (0.12, 0.12, 0.14), 0.5, 0.5, offset=0.0, vary=0.18, noise=0.45, noise_scale=40.0, rough=1.0, mortar=0.002),
        raised=tiles("raised_floor", (0.36, 0.37, 0.39), (0.1, 0.1, 0.11), 0.6, 0.6, offset=0.0, vary=0.05, noise=0.25, noise_scale=8.0, rough=0.7, mortar=0.003),
        ceil_grid=tiles("ceil_grid", (0.7, 0.7, 0.68), (0.4, 0.4, 0.4), 0.6, 0.6, offset=0.0, vary=0.03, noise=0.15, noise_scale=20.0, rough=0.95, mortar=0.012),
        ceil_dark=tiles("ceil_dark", (0.38, 0.38, 0.38), (0.15, 0.15, 0.16), 0.6, 0.6, offset=0.0, vary=0.04, noise=0.15, noise_scale=20.0, rough=0.95, mortar=0.012),
        drywall=mat("drywall", (0.68, 0.67, 0.64), 0.9, noise=0.12, noise_scale=8),
        accent=mat("wall_accent", (0.13, 0.15, 0.2), 0.9, noise=0.15, noise_scale=8),
        skirting=mat("skirting", (0.08, 0.08, 0.085), 0.6),
        laminate=mat("laminate", (0.62, 0.61, 0.58), 0.4, noise=0.08, noise_scale=30),
        fabric=mat("screen_fabric", (0.2, 0.24, 0.29), 0.95, noise=0.35, noise_scale=90),
        chair=mat("chair_mesh", (0.07, 0.07, 0.08), 0.8, noise=0.25, noise_scale=120),
        rack=mat("rack", (0.045, 0.045, 0.05), 0.5),
        rack_door=mat("rack_door", (0.09, 0.09, 0.1), 0.5, noise=0.3, noise_scale=200),
        ply=wood("plywood", (0.62, 0.5, 0.34), (0.48, 0.37, 0.24), 3.0),
        blind=mat("blind", (0.42, 0.41, 0.39), 0.95, noise=0.15, noise_scale=40),
        orange=mat("print_orange", (0.85, 0.28, 0.05), 0.8),
        whiteboard=mat("whiteboard", (0.85, 0.86, 0.86), 0.3),
        sticky=mat("sticky", (0.95, 0.82, 0.15), 0.9),
        mug=mat("mug", (0.85, 0.84, 0.8), 0.3),
        cardboard=mat("cardboard", (0.45, 0.33, 0.2), 0.9, noise=0.3, noise_scale=30),
        fridge=mat("fridge", (0.7, 0.7, 0.7), 0.4),
        cable=mat("cable", (0.03, 0.03, 0.03), 0.7),
        # glows (leds collection, drawn unlit by the runtime)
        led_warm=led("led_warm", (1.0, 0.86, 0.68)),
        led_cold=led("led_cold", (0.85, 0.93, 1.0)),
        led_off=led("led_off", (0.12, 0.125, 0.13), 1.0),
        led_screen=led("led_screen", (0.5, 0.68, 1.0), 4.0),
        led_screen_dim=led("led_screen_dim", (0.2, 0.3, 0.5), 2.0),
        led_cctv=led("led_cctv", (0.4, 0.55, 0.6), 3.0),
        led_logo=led("led_logo", (0.85, 0.93, 1.0), 8.0),
        led_signage=led("led_signage", (0.35, 0.3, 1.0), 5.0),
        led_red=led("led_red", (1.0, 0.07, 0.05)),
        led_green=led("led_green", (0.1, 1.0, 0.3), 5.0),
        led_blue=led("led_blue", (0.15, 0.45, 1.0), 5.0),
        led_amber=led("led_amber", (1.0, 0.55, 0.18), 8.0),
        led_kpi=led("led_kpi", (1.0, 0.45, 0.12), 4.0),
    )


def font(kind):
    if kind in FONTS:
        return FONTS[kind]
    data = bpy.utils.system_resource("DATAFILES", path="fonts") or ""
    cands = {
        "logo": ["/System/Library/Fonts/Supplemental/Arial Black.ttf", os.path.join(data, "Inter.woff2")],
        "sans": ["/System/Library/Fonts/Supplemental/Arial Bold.ttf", os.path.join(data, "Inter.woff2")],
        "jp": [os.path.join(data, "Noto Sans CJK Regular.woff2")],
    }[kind]
    f = None
    for p in cands:
        if os.path.exists(p):
            try:
                f = bpy.data.fonts.load(p)
                break
            except RuntimeError:
                pass
    FONTS[kind] = f
    return f


# ------------------------------------------------------------------ helpers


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


def spot(group, name, loc, energy, angle=80.0, blend=0.6, radius=0.06, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, "SPOT")
    d.energy = energy
    d.spot_size = math.radians(angle)
    d.spot_blend = blend
    d.shadow_soft_size = radius
    d.color = color
    o = bpy.data.objects.new(name, d)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc
    LIGHTS[group].append(o)
    return o


def marker(name, loc, yaw=0.0):
    """yaw in degrees: the direction (atan2(dy, dx)) the marker faces."""
    o = bpy.data.objects.new(name, None)
    o.empty_display_type = "ARROWS"
    o.location = loc
    o.rotation_euler = (0, 0, math.radians(yaw))
    coll("markers").objects.link(o)
    return o


def blk(name, x0, x1, y0, y1, z0, z1, material, collection="static", bev=0.0):
    return box(name, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), material, bev=bev, collection=collection)


def text(name, body, size, loc, face, material, collection="static", depth=0.01, kind="sans", align="CENTER"):
    """Extruded text standing on a wall: `face` = direction the text faces (degrees, atan2), back flush with `loc`."""
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    f = font(kind)
    if f is not None:
        cu.font = f
    cu.size = size
    cu.extrude = depth / 2
    cu.align_x = align
    cu.align_y = "CENTER"
    tmp = bpy.data.objects.new(name + "_tmp", cu)
    bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    bpy.data.curves.remove(cu)
    me.transform(Euler((math.pi / 2, 0, math.radians(face + 90))).to_matrix().to_4x4())
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    fx, fy = math.cos(math.radians(face)), math.sin(math.radians(face))
    ob.location = (loc[0] + fx * depth / 2, loc[1] + fy * depth / 2, loc[2])
    return lib._finish(ob, name, material, collection)


class Frame:
    """Local frame for furniture: local +X is `yaw` degrees in the world, parts are placed in local coordinates."""

    def __init__(self, x, y, z, yaw):
        self.o = Vector((x, y, z))
        self.yaw = math.radians(yaw)
        self.R = Matrix.Rotation(self.yaw, 3, "Z")

    def p(self, lx, ly, lz):
        return tuple(self.o + self.R @ Vector((lx, ly, lz)))

    def d(self, lx, ly, lz):
        return tuple(self.R @ Vector((lx, ly, lz)))

    def box(self, name, size, lp, material, rot=(0, 0, 0), collection="static", bev=0.0):
        return box(name, size, self.p(*lp), material, bev=bev, rot=(rot[0], rot[1], rot[2] + self.yaw), collection=collection)

    def cyl(self, name, r, depth, lp, material, rot=(0, 0, 0), verts=12, collection="static", r2=None):
        return cyl(name, r, depth, self.p(*lp), material, rot=(rot[0], rot[1], rot[2] + self.yaw), verts=verts, collection=collection, r2=r2)


def office_chair(name, x, y, z, yaw, seat=None, tall=False):
    f = Frame(x, y, z, yaw)
    m = seat or MATS["chair"]
    for k in range(5):
        a = k * 2 * math.pi / 5 + 0.3
        f.box(f"{name}_leg{k}", (0.3, 0.045, 0.035), (0.15 * math.cos(a), 0.15 * math.sin(a), 0.07), MATS["black"], rot=(0, 0, a))
        f.cyl(f"{name}_cast{k}", 0.03, 0.03, (0.29 * math.cos(a), 0.29 * math.sin(a), 0.03), MATS["black"], rot=(math.pi / 2, 0, a), verts=8)
    f.cyl(f"{name}_lift", 0.028, 0.34, (0, 0, 0.26), MATS["steel_dark"], verts=10)
    f.box(f"{name}_seat", (0.5, 0.5, 0.08), (0.02, 0, 0.47), m, bev=0.025)
    bh = 0.72 if tall else 0.52
    f.box(f"{name}_spine", (0.04, 0.07, 0.28), (-0.24, 0, 0.56), MATS["black"])
    f.box(f"{name}_back", (0.07, 0.46, bh), (-0.27, 0, 0.66 + bh / 2), m, rot=(0, math.radians(-9), 0), bev=0.025)
    for s in (-1, 1):
        f.box(f"{name}_armp{s}", (0.04, 0.03, 0.2), (0.0, s * 0.26, 0.58), MATS["black"])
        f.box(f"{name}_arm{s}", (0.26, 0.06, 0.03), (0.02, s * 0.26, 0.69), MATS["black"], bev=0.01)


def plant(name, x, y, z, h=1.4, r=0.24):
    cyl(f"{name}_pot", r, 0.55, (x, y, z + 0.275), MATS["planter"], verts=16, r2=r * 0.8)
    cyl(f"{name}_soil", r * 0.92, 0.02, (x, y, z + 0.54), MATS["soil"], verts=16)
    for i in range(4):
        a = i * 1.7
        rr = 0.22 + 0.06 * (i % 2)
        sphere(f"{name}_leaf{i}", rr, (x + 0.12 * math.cos(a), y + 0.12 * math.sin(a), z + 0.55 + h * (0.3 + 0.17 * i)), MATS["plant"], scale=(1, 1, 1.3), seg=8)


def exit_sign(name, loc, face, group="c"):
    """Green 非常口 box sign: case + glowing face (leds) + its light (group c)."""
    x, y, z = loc
    fx, fy = round(math.cos(math.radians(face))), round(math.sin(math.radians(face)))
    w, d = (0.36, 0.05) if fx == 0 else (0.05, 0.36)
    box(f"{name}_case", (w, d, 0.15), loc, MATS["steel"])
    lsz = (w * 0.92, 0.01, 0.12) if fx == 0 else (0.01, d * 0.92, 0.12)
    box(f"led_{name}", lsz, (x + fx * 0.03, y + fy * 0.03, z), MATS["led_green"], collection="leds")
    area(group, f"L_{name}", (0.34, 0.12), (x + fx * 0.05, y + fy * 0.05, z), (x + fx * 2, y + fy * 2, z - 0.8), 3, (0.2, 1, 0.4))


def downlight(name, x, y, z, energy, group="a", led="led_warm"):
    cyl(f"{name}_trim", 0.1, 0.012, (x, y, z - 0.006), MATS["steel"], verts=16)
    cyl(f"led_{name}", 0.075, 0.006, (x, y, z - 0.014), MATS[led], verts=16, collection="leds")
    if energy > 0:
        spot(group, f"L_{name}", (x, y, z - 0.05), energy, 85, 0.7, 0.06)


def cctv(name, x, y, z, yaw):
    cyl(f"{name}_base", 0.09, 0.03, (x, y, z - 0.015), MATS["solid_white"], verts=16)
    sphere(f"{name}_dome", 0.075, (x, y, z - 0.03), MATS["glass_black"], scale=(1, 1, 0.8), seg=12)
    marker(name.replace("cctv", "mk_cam"), (x, y, z - 0.08), yaw)


# ------------------------------------------------------------------ lobby


def lobby():
    S = MATS
    # floor, ceiling, walls
    blk("lb_floor", -12.3, 12.3, -8.2, 4.3, -0.2, 0, S["stone_floor"])
    blk("lb_alc_floor", -5.3, 5.3, 4.3, 8.8, -0.2, 0, S["stone_floor"])
    blk("lb_ceil", -12.3, 12.3, -8.2, 4.3, LH, LH + 0.15, S["plaster"])
    blk("lb_alc_ceil", -5.0, 5.0, 4.0, 8.5, 3.2, 3.3, S["plaster"])
    blk("lb_bulkhead", -5.3, 5.3, 3.85, 4.3, 3.2, LH, S["plaster"])
    blk("lb_wall_w", -12.6, -12.0, -8.2, 4.3, 0, LH, S["stone_wall"])
    blk("lb_wall_e", 12.0, 12.6, -8.2, 4.3, 0, LH, S["stone_wall"])
    blk("lb_wall_nw", -12.3, -5.3, 4.0, 4.3, 0, LH, S["stone_wall"])
    blk("lb_wall_ne", 5.3, 12.3, 4.0, 4.3, 0, LH, S["stone_wall"])
    blk("lb_alc_w", -5.3, -5.0, 4.0, 8.8, 0, 3.3, S["stone_dark"])
    blk("lb_alc_n", -5.3, 5.3, 8.5, 8.8, 0, 3.3, S["stone_dark"])
    # east alcove wall with the service door opening y 6.6..7.65 (1.05 clear)
    blk("lb_alc_e0", 5.0, 5.3, 4.0, 6.6, 0, 3.3, S["stone_dark"])
    blk("lb_alc_e1", 5.0, 5.3, 7.65, 8.8, 0, 3.3, S["stone_dark"])
    blk("lb_alc_e2", 5.0, 5.3, 6.6, 7.65, 2.15, 3.3, S["stone_dark"])
    # stone panel reveals and skirting
    for i, y in enumerate((-6.8, -4.4, -2.0, 0.4, 2.8)):
        blk(f"lb_rev_w{i}", -12.0, -11.99, y - 0.006, y + 0.006, 0.1, LH, S["stone_dark"])
    for i, x in enumerate((-10.8, -8.4, -6.6, 6.6, 8.4, 10.8)):
        blk(f"lb_rev_n{i}", x - 0.006, x + 0.006, 3.99, 4.0, 0.1, LH, S["stone_dark"])
    for i in range(1, 4):
        blk(f"lb_rev_h{i}", -12.0, -11.99, -8.2, 4.0, i * 1.25 - 0.004, i * 1.25 + 0.004, S["stone_dark"])
    blk("lb_skirt_w", -12.0, -11.98, -8.0, 4.0, 0, 0.1, S["stone_dark"])
    blk("lb_skirt_nw", -12.0, -5.3, 3.98, 4.0, 0, 0.1, S["stone_dark"])
    blk("lb_skirt_ne", 5.3, 12.0, 3.98, 4.0, 0, 0.1, S["stone_dark"])
    # shadow-gap cove along the ceiling edge
    blk("lb_cove_w", -12.0, -11.85, -8.0, 4.0, LH - 0.12, LH, S["steel_dark"])
    blk("lb_cove_n", -12.0, 12.0, 3.85, 4.0, LH - 0.12, LH, S["steel_dark"])

    facade()
    outside()
    reception()
    logo_wall()
    gates()
    lifts()
    service_door()
    lounge()
    # planters
    for i, (x, y) in enumerate(((-6.0, -7.4), (4.6, -7.4), (10.6, -7.4), (-6.8, 3.55), (6.8, 3.55))):
        blk(f"planter_{i}", x - 0.7, x + 0.7, y - 0.28, y + 0.28, 0, 0.62, S["planter"], bev=0.01)
        blk(f"planter_soil_{i}", x - 0.64, x + 0.64, y - 0.22, y + 0.22, 0.6, 0.63, S["soil"])
        for k in range(4):
            sphere(f"planter_shrub_{i}_{k}", 0.26, (x - 0.5 + k * 0.33, y + 0.03 * (k % 2), 0.82 + 0.06 * ((k * 7) % 3)), S["plant"], scale=(1, 0.9, 0.85), seg=10)
    plant("lb_tree_0", 11.2, 3.3, 0, h=1.8, r=0.3)
    plant("lb_tree_1", -11.2, -6.9, 0, h=1.8, r=0.3)
    # downlights at night level (group a)
    k = 0
    for y in (-5.6, -1.8, 2.0):
        for x in (-9.0, -4.5, 0.0, 4.5, 9.0):
            downlight(f"dl_{k}", x, y, LH, 140)
            k += 1
    for x in (-3.0, 0.0, 3.0):
        downlight(f"dl_{k}", x, 6.0, 3.2, 70)
        k += 1
    # CCTV domes: markers mk_cam_N at the dome, yaw = where they look
    cctv("cctv_0", -10.8, -6.9, LH, 25)
    cctv("cctv_1", 10.8, 3.0, LH, -135)
    cctv("cctv_2", 0.0, 8.1, 3.2, -90)
    cctv("cctv_3", -10.8, 3.0, LH, -45)
    # exit signs (group c)
    exit_sign("exit_side", (-9.5, -7.86, 2.62), 90)
    exit_sign("exit_service", (4.97, 7.12, 2.95), 180)


def facade():
    S = MATS
    y = -8.0
    # mullions every 1.5 m (inside face), transom at 2.4 m, head and sill tracks
    for i in range(17):
        x = -12.0 + i * 1.5
        if abs(x) < 1.4:
            continue
        blk(f"fc_mull_{i}", x - 0.035, x + 0.035, y - 0.02, y + 0.16, 0, LH, S["steel_dark"])
    blk("fc_mull_door", -10.035, -9.965, y - 0.02, y + 0.16, 0, LH, S["steel_dark"])
    blk("fc_transom_w", -12.0, -1.5, y - 0.02, y + 0.12, 2.38, 2.45, S["steel_dark"])
    blk("fc_transom_e", 1.5, 12.0, y - 0.02, y + 0.12, 2.38, 2.45, S["steel_dark"])
    blk("fc_head", -12.0, 12.0, y - 0.05, y + 0.12, LH - 0.08, LH, S["steel_dark"])
    blk("fc_sill_w", -12.0, -10.0, y - 0.03, y + 0.1, 0, 0.04, S["steel_dark"])
    blk("fc_sill_m", -9.0, -1.5, y - 0.03, y + 0.1, 0, 0.04, S["steel_dark"])
    blk("fc_sill_e", 1.5, 12.0, y - 0.03, y + 0.1, 0, 0.04, S["steel_dark"])
    # glass (not baked, drawn by the runtime) and the invisible walls behind it
    blk("glass_facade_0", -12.0, -10.0, y - 0.01, y + 0.01, 0.04, LH, S["frosted"], "glass")
    blk("glass_facade_1", -9.0, -1.5, y - 0.01, y + 0.01, 0.04, LH, S["frosted"], "glass")
    blk("glass_facade_2", 1.5, 12.0, y - 0.01, y + 0.01, 0.04, LH, S["frosted"], "glass")
    blk("glass_side_transom", -10.0, -9.0, y - 0.01, y + 0.01, 2.45, LH, S["frosted"], "glass")
    blk("glass_revolve_transom", -1.5, 1.5, y - 0.01, y + 0.01, 2.75, LH, S["frosted"], "glass")
    # the side door the player slipped through: glass leaf + a steel pull handle, hinge at x = -9.97
    blk("glass_side_door", -9.96, -9.04, y - 0.012, y + 0.012, 0.02, 2.36, S["frosted"], "glass")
    blk("side_door_pull", -9.17, -9.14, y + 0.03, y + 0.06, 0.7, 1.5, S["steel"])
    blk("side_door_pull_a", -9.17, -9.14, y + 0.01, y + 0.03, 0.72, 0.75, S["steel"])
    blk("side_door_pull_b", -9.17, -9.14, y + 0.01, y + 0.03, 1.45, 1.48, S["steel"])
    blk("side_door_closer", -9.95, -9.6, y + 0.02, y + 0.08, 2.28, 2.36, S["steel_dark"])
    blk("col_facade_w", -12.0, -1.5, y - 0.1, y + 0.05, 0, 3.0, S["frosted"], "colliders")
    blk("col_facade_e", 1.5, 12.0, y - 0.1, y + 0.05, 0, 3.0, S["frosted"], "colliders")
    # revolving door at (0, -8): canopy, floor ring, central post, curved drum glass and four wings (closed)
    cx, cy = 0.0, y
    cyl("rv_canopy", 1.52, 0.32, (cx, cy, 2.59), S["steel_dark"], verts=40)
    cyl("rv_ring", 1.5, 0.012, (cx, cy, 0.006), S["steel"], verts=40)
    cyl("rv_post", 0.07, 2.43, (cx, cy, 1.215), S["steel"], verts=16)

    def drum(a0, a1):
        def build(bm):
            n = 16
            vs = []
            for i in range(n + 1):
                a = math.radians(a0 + (a1 - a0) * i / n)
                vs.append((bm.verts.new((cx + 1.42 * math.cos(a), cy + 1.42 * math.sin(a), 0.02)), bm.verts.new((cx + 1.42 * math.cos(a), cy + 1.42 * math.sin(a), 2.43))))
            for i in range(n):
                bm.faces.new((vs[i][0], vs[i + 1][0], vs[i + 1][1], vs[i][1]))

        return build

    lib.bm_mesh("glass_revolve_drum_w", drum(120, 240), S["frosted"], "glass")
    lib.bm_mesh("glass_revolve_drum_e", drum(-60, 60), S["frosted"], "glass")
    for i in range(4):
        a = math.radians(45 + 90 * i)
        mx, my = cx + 0.72 * math.cos(a), cy + 0.72 * math.sin(a)
        box(f"glass_revolve_wing_{i}", (1.3, 0.02, 2.3), (mx, my, 1.21), S["frosted"], rot=(0, 0, a), collection="glass")
        box(f"rv_wing_edge_{i}", (0.04, 0.04, 2.3), (cx + 1.37 * math.cos(a), cy + 1.37 * math.sin(a), 1.21), S["steel"], rot=(0, 0, a))
        box(f"rv_wing_brush_{i}", (1.3, 0.04, 0.05), (mx, my, 0.045), S["black"], rot=(0, 0, a))
    blk("col_revolve", -1.5, 1.5, cy - 1.5, cy + 1.5, 0, 3.0, S["frosted"], "colliders")
    blk("rv_mat", -1.3, 1.3, -6.5, -5.4, 0, 0.008, S["rug"])


def outside():
    S = MATS
    blk("ext_sidewalk", -24, 24, -15.0, -8.2, -0.2, 0, S["paver"])
    blk("ext_kerb", -24, 24, -15.2, -15.0, -0.32, 0.0, S["concrete"])
    blk("ext_road", -24, 24, -27, -15.2, -0.5, -0.15, S["asphalt"])
    for i in range(8):
        blk(f"ext_line_{i}", -22 + i * 6, -19 + i * 6, -21.1, -20.95, -0.15, -0.145, S["paint_line"])
    blk("ext_canopy", -3.0, 3.0, -10.6, -8.0, 3.3, 3.45, S["steel_dark"])
    blk("ext_bollard_row", -3.0, 3.0, -14.4, -14.3, 0, 0.01, S["concrete"])
    for i, x in enumerate((-2.4, -0.8, 0.8, 2.4)):
        cyl(f"ext_bollard_{i}", 0.1, 0.8, (x, -14.35, 0.4), S["steel_dark"], verts=12)
    for i, x in enumerate((-15.0, 0.0, 15.0)):
        cyl(f"ext_lamp_pole_{i}", 0.08, 7.0, (x, -14.6, 3.5), S["steel_dark"], verts=12)
        box(f"ext_lamp_arm_{i}", (0.1, 1.4, 0.08), (x, -14.0, 7.0), S["steel_dark"])
        box(f"led_ext_lamp_{i}", (0.28, 0.5, 0.05), (x, -13.45, 6.95), S["led_amber"], collection="leds")
        point("c", f"L_street_{i}", (x, -13.45, 6.8), 1300, 0.25, (1.0, 0.65, 0.35))
    # city glow from across the street (big, soft) and the sky through the glass
    area("c", "L_city_lobby", (40, 8), (0, -32, 9), (0, 0, 1), 3200, (0.5, 0.6, 0.9))


def reception():
    S = MATS
    # counter faces west (visitors), the guard sits east of it facing west
    blk("rcp_body", 6.6, 7.3, -3.5, 0.5, 0, 1.05, S["solid_white"], bev=0.01)
    blk("rcp_plinth", 6.64, 7.3, -3.46, 0.46, 0, 0.08, S["stone_dark"])
    box("led_rcp_strip", (0.01, 3.9, 0.015), (6.62, -1.5, 0.085), S["led_cold"], collection="leds")
    blk("rcp_top", 6.48, 7.36, -3.56, 0.56, 1.05, 1.09, S["stone_dark"], bev=0.005)
    blk("rcp_work", 7.3, 8.05, -3.5, 0.5, 0.72, 0.76, S["walnut"])
    blk("rcp_end_s", 7.3, 8.05, -3.5, -3.46, 0, 0.72, S["solid_white"])
    blk("rcp_end_n", 7.3, 8.05, 0.46, 0.5, 0, 0.72, S["solid_white"])
    blk("rcp_ped", 7.35, 7.85, 0.0, 0.46, 0, 0.7, S["solid_white"])
    text("rcp_sign", "RECEPTION  受付", 0.09, (6.6, -1.5, 0.62), 180, S["steel"], kind="jp", depth=0.008)
    # monitor bank: CCTV wall + work screens facing the guard
    for i, y in enumerate((-2.75, -1.95, -1.05, -0.25)):
        f = Frame(7.45, y, 0.76, 0)
        f.box(f"rcp_mon_base_{i}", (0.2, 0.24, 0.015), (0, 0, 0.008), S["black"])
        f.box(f"rcp_mon_neck_{i}", (0.03, 0.05, 0.22), (-0.02, 0, 0.12), S["black"])
        f.box(f"rcp_mon_{i}", (0.035, 0.6, 0.36), (0.0, 0, 0.36), S["black"], bev=0.004)
        f.box(f"led_rcp_mon_{i}", (0.004, 0.56, 0.32), (0.019, 0, 0.36), S["led_cctv" if i % 2 == 0 else "led_screen"], collection="leds")
        area("b", f"L_rcp_mon_{i}", (0.56, 0.32), f.p(0.03, 0, 0.36), f.p(2.0, 0, 0.0), 5)
    blk("rcp_kbd", 7.65, 7.8, -1.75, -1.3, 0.76, 0.78, S["black"])
    blk("rcp_log", 7.6, 7.85, -2.6, -2.25, 0.76, 0.775, S["paper"])
    cyl("rcp_thermos", 0.04, 0.24, (7.55, 0.1, 0.88), S["steel_dark"], verts=12)
    blk("rcp_phone", 7.5, 7.7, -3.3, -3.05, 0.76, 0.82, S["black"])
    cyl("rcp_cap", 0.11, 0.07, (7.8, -0.6, 0.795), S["steel_dark"], verts=14)
    box("rcp_cap_peak", (0.1, 0.16, 0.01), (7.7, -0.6, 0.77), S["black"])
    # the night guard's chair; the guard sleeps in it facing the desk
    office_chair("guard_chair", 8.7, -1.5, 0, 180, tall=True)
    marker("mk_guard", (8.7, -1.5, 0.0), 180)
    # a cabinet and a key box behind the guard
    blk("rcp_cab", 10.9, 11.95, -4.6, -3.4, 0, 1.0, S["solid_white"])
    blk("rcp_keybox", 11.9, 11.98, -4.4, -3.8, 1.4, 1.9, S["steel"])


def logo_wall():
    S = MATS
    blk("logo_panel", 11.84, 12.0, -6.5, 2.5, 0, LH, S["logo_panel"])
    for i in range(1, 15):
        y = -6.5 + i * 0.6
        blk(f"logo_flute_{i}", 11.83, 11.84, y - 0.008, y + 0.008, 0.1, LH, S["black"])
    blk("logo_skirt", 11.82, 11.84, -6.5, 2.5, 0, 0.1, S["black"])
    text("led_logo", "DEADLINE", 1.05, (11.83, -2.0, 3.25), 180, S["led_logo"], collection="leds", depth=0.06, kind="logo")
    text("logo_tag", "SHIP FIRST. THINK NEVER.", 0.2, (11.83, -2.0, 2.35), 180, S["steel"], depth=0.015, kind="sans")
    # halo off the letters onto the wall and into the room (group c)
    area("c", "L_logo_wash", (7.0, 0.3), (11.2, -2.0, LH - 0.15), (11.95, -2.0, 2.4), 90, (0.8, 0.9, 1.0))
    area("c", "L_logo_glow", (6.6, 0.8), (11.74, -2.0, 3.25), (6.0, -2.0, 2.0), 70, (0.85, 0.93, 1.0))


def gates():
    S = MATS
    y0, y1, yc = 4.4, 5.8, 5.1
    peds = (-2.52, -1.42, -0.32, 0.78)
    for i, x in enumerate(peds):
        blk(f"gate_ped_{i}", x - 0.1, x + 0.1, y0, y1, 0, 0.95, S["steel"], bev=0.01)
        blk(f"gate_top_{i}", x - 0.11, x + 0.11, y0 - 0.01, y1 + 0.01, 0.95, 0.99, S["glass_black"], bev=0.005)
        box(f"led_gate_{i}", (0.02, 1.2, 0.006), (x, yc, 0.993), S["led_red"], collection="leds")
        blk(f"gate_reader_{i}", x - 0.08, x + 0.08, y0 + 0.05, y0 + 0.25, 0.99, 1.0, S["black"])
        box(f"led_gate_reader_{i}", (0.05, 0.05, 0.004), (x, y0 + 0.15, 1.002), S["led_red"], collection="leds")
    # glass flaps, two per lane, closed; origin at the pedestal edge so the runtime can swing/retract them
    for i in range(3):
        xl, xr = peds[i] + 0.1, peds[i + 1] - 0.1
        l = blk(f"glass_gate_{i}_l", xl, xl + 0.44, yc - 0.008, yc + 0.008, 0.42, 1.22, S["frosted"], "glass")
        r = blk(f"glass_gate_{i}_r", xr - 0.44, xr, yc - 0.008, yc + 0.008, 0.42, 1.22, S["frosted"], "glass")
        lib.set_origin(l, (xl, yc, 0.82))
        lib.set_origin(r, (xr, yc, 0.82))
        blk(f"col_gate_{i}", xl, xr, yc - 0.05, yc + 0.05, 0, 1.3, S["frosted"], "colliders")
    # the wide accessible / maintenance lane x 0.88..1.98: its swing leaf is propped open (the sneak route)
    cyl("gate_side_post", 0.05, 1.02, (2.04, yc, 0.51), S["steel"], verts=14)
    g = blk("glass_gate_side", 1.97, 1.986, yc + 0.08, yc + 1.0, 0.25, 1.05, S["frosted"], "glass")
    lib.set_origin(g, (2.04, yc, 0.65))
    box("gate_side_bar", (0.03, 0.92, 0.03), (1.978, yc + 0.54, 1.06), S["steel"])
    cyl("gate_cone", 0.15, 0.55, (2.45, 6.1, 0.275), S["cone"], verts=14, r2=0.025)
    box("gate_cone_base", (0.34, 0.34, 0.03), (2.45, 6.1, 0.015), S["black"])
    # frosted fill screens either side, so the gates are the only way through
    blk("gate_fill_w", -5.0, -2.62, yc - 0.02, yc + 0.02, 0.06, 1.1, S["frosted"])
    blk("gate_fill_w_rail", -5.0, -2.62, yc - 0.03, yc + 0.03, 1.1, 1.14, S["steel"])
    blk("gate_fill_w_shoe", -5.0, -2.62, yc - 0.04, yc + 0.04, 0, 0.06, S["steel"])
    blk("gate_fill_e", 2.1, 5.0, yc - 0.02, yc + 0.02, 0.06, 1.1, S["frosted"])
    blk("gate_fill_e_rail", 2.1, 5.0, yc - 0.03, yc + 0.03, 1.1, 1.14, S["steel"])
    blk("gate_fill_e_shoe", 2.1, 5.0, yc - 0.04, yc + 0.04, 0, 0.06, S["steel"])
    # standee: night mode notice
    blk("gate_standee_post", -4.42, -4.38, 7.88, 7.92, 0, 1.2, S["steel"])
    blk("gate_standee_base", -4.6, -4.2, 7.7, 8.1, 0, 0.02, S["steel"])
    blk("gate_standee_sign", -4.7, -4.1, 7.89, 7.91, 1.2, 1.62, S["sign_white"])
    text("gate_standee_txt", "NIGHT MODE\n01:00-06:00", 0.07, (-4.4, 7.888, 1.41), -90, S["black"], depth=0.004)


def lifts():
    S = MATS
    yw = 8.5
    for i, x in enumerate((-3.75, -1.25, 1.25, 3.75)):
        blk(f"lift_jamb_l_{i}", x - 0.72, x - 0.57, yw - 0.06, yw, 0, 2.55, S["bronze"])
        blk(f"lift_jamb_r_{i}", x + 0.57, x + 0.72, yw - 0.06, yw, 0, 2.55, S["bronze"])
        blk(f"lift_head_{i}", x - 0.72, x + 0.72, yw - 0.06, yw, 2.4, 2.55, S["bronze"])
        blk(f"lift_door_l_{i}", x - 0.57, x - 0.003, yw - 0.04, yw - 0.005, 0, 2.4, S["steel"])
        blk(f"lift_door_r_{i}", x + 0.003, x + 0.57, yw - 0.04, yw - 0.005, 0, 2.4, S["steel"])
        blk(f"lift_sill_{i}", x - 0.6, x + 0.6, yw - 0.1, yw, 0, 0.004, S["steel_dark"])
        blk(f"lift_ind_{i}", x - 0.3, x + 0.3, yw - 0.03, yw, 2.72, 2.88, S["glass_black"])
        box(f"led_lift_ind_{i}", (0.22, 0.006, 0.07), (x, yw - 0.033, 2.8), S["led_red"], collection="leds")
    for i, x in enumerate((-2.5, 2.5)):
        blk(f"lift_call_{i}", x - 0.07, x + 0.07, yw - 0.02, yw, 0.95, 1.3, S["steel"])
        cyl(f"led_lift_call_{i}", 0.022, 0.006, (x, yw - 0.023, 1.15), S["led_red"], rot=(math.pi / 2, 0, 0), verts=12, collection="leds")
    # signage over the lift lobby
    text("lift_sign", "ELEVATORS  1F - 48F", 0.12, (0.0, 3.85, 3.6), -90, S["sign_white"], depth=0.01)


def service_door():
    S = MATS
    # frame
    blk("svc_jamb_s", 4.98, 5.32, 6.55, 6.6, 0, 2.2, S["steel_dark"])
    blk("svc_jamb_n", 4.98, 5.32, 7.65, 7.7, 0, 2.2, S["steel_dark"])
    blk("svc_head", 4.98, 5.32, 6.55, 7.7, 2.15, 2.2, S["steel_dark"])
    # leaf (dyn): hinge on the south jamb at (5.15, 6.61); swings east into the stair
    leaf = blk("svc_leaf", 5.125, 5.175, 6.615, 7.635, 0.01, 2.14, S["steel"])
    bar = blk("svc_bar", 5.07, 5.125, 6.8, 7.5, 0.98, 1.03, S["steel_dark"])
    kick = blk("svc_kick", 5.12, 5.125, 6.65, 7.6, 0.01, 0.25, S["steel_dark"])
    plate = blk("svc_plate", 5.118, 5.125, 6.85, 7.4, 1.45, 1.7, S["sign_red"])
    t1 = text("svc_plate_txt", "STAFF ONLY", 0.085, (5.118, 7.125, 1.575), 180, S["sign_white"], depth=0.004)
    d = lib.join("dyn_service_door", [leaf, bar, kick, plate, t1], "dyn")
    lib.set_origin(d, (5.15, 6.61, 0.0))
    # sign above the door
    blk("svc_sign", 4.97, 5.0, 6.7, 7.55, 2.28, 2.62, S["sign_white"])
    text("svc_sign_jp", "非常階段", 0.15, (4.97, 7.125, 2.5), 180, S["sign_red"], depth=0.006, kind="jp")
    text("svc_sign_en", "STAFF ONLY / EMERGENCY STAIRS", 0.048, (4.97, 7.125, 2.36), 180, S["black"], depth=0.004)
    marker("mk_service", (4.3, 7.125, 0.05), 0)
    # the stair vestibule behind it
    blk("vs_floor", 5.3, 8.9, 4.3, 9.1, -0.2, 0, S["concrete"])
    blk("vs_ceil", 5.3, 8.9, 4.3, 9.1, 3.3, 3.45, S["concrete"])
    blk("vs_e", 8.6, 8.9, 4.3, 9.1, 0, 3.3, S["concrete"])
    blk("vs_n", 5.3, 8.9, 8.8, 9.1, 0, 3.3, S["concrete"])
    for i in range(8):
        y = 4.45 + i * 0.3
        blk(f"vs_step_{i}", 7.2, 8.6, y, y + 0.3, 0, (i + 1) * 0.2, S["concrete"])
        blk(f"vs_nose_{i}", 7.2, 8.6, y, y + 0.04, (i + 1) * 0.2, (i + 1) * 0.2 + 0.008, S["steel_dark"])
    blk("vs_half", 7.2, 8.6, 6.85, 8.8, 0, 1.6, S["concrete"])
    blk("vs_rail", 7.16, 7.2, 4.45, 6.85, 0.95, 0.99, S["steel_dark"])
    for i in range(3):
        blk(f"vs_rail_post_{i}", 7.17, 7.2, 4.6 + i * 1.0, 4.63 + i * 1.0, 0, 0.95 + i * 0.66, S["steel_dark"])
    text("vs_floor_no", "1F", 0.5, (8.6, 6.0, 2.4), 180, S["sign_white"], depth=0.01, kind="sans")
    box("vs_fix", (0.12, 1.0, 0.06), (6.4, 7.0, 3.27), S["steel"])
    box("led_vs_fix", (0.08, 0.92, 0.02), (6.4, 7.0, 3.23), S["led_cold"], collection="leds")
    area("a", "L_vs_fix", (0.1, 0.92), (6.4, 7.0, 3.2), (6.4, 7.0, 0), 35)
    exit_sign("exit_vs", (8.57, 5.6, 2.5), 180)


def lounge():
    S = MATS
    blk("lg_rug", -11.0, -6.6, -4.2, 0.6, 0, 0.012, S["rug"])

    def sofa(name, x, y, yaw, length=2.2, m=None):
        m = m or S["teal"]
        f = Frame(x, y, 0, yaw)
        f.box(f"{name}_base", (0.86, length, 0.22), (0, 0, 0.17), m, bev=0.02)
        n = 3 if length > 1.5 else 1
        w = (length - 0.04) / n
        for i in range(n):
            f.box(f"{name}_cush{i}", (0.66, w - 0.02, 0.14), (0.08, -length / 2 + 0.02 + w * (i + 0.5), 0.35), m, bev=0.04)
        f.box(f"{name}_back", (0.22, length, 0.5), (-0.33, 0, 0.53), m, bev=0.04)
        for s in (-1, 1):
            f.box(f"{name}_arm{s}", (0.86, 0.18, 0.4), (0, s * (length / 2 + 0.09), 0.38), m, bev=0.04)
            for t in (-1, 1):
                f.box(f"{name}_foot{s}{t}", (0.04, 0.04, 0.06), (t * 0.36, s * (length / 2 + 0.09), 0.03), S["black"])

    sofa("lg_sofa_a", -8.8, -3.5, 90)
    sofa("lg_sofa_b", -8.8, -0.1, -90)
    sofa("lg_chair_a", -6.9, -1.8, 180, 0.8, S["mustard"])
    blk("lg_table", -9.6, -8.0, -2.3, -1.3, 0.36, 0.41, S["oak"], bev=0.01)
    for sx in (-9.5, -8.1):
        for sy in (-2.2, -1.4):
            blk(f"lg_tleg_{sx}_{sy}", sx - 0.025, sx + 0.025, sy - 0.025, sy + 0.025, 0, 0.36, S["black"])
    blk("lg_book_0", -9.3, -8.95, -2.0, -1.75, 0.41, 0.43, S["sign_red"])
    blk("lg_book_1", -9.25, -8.9, -1.95, -1.7, 0.43, 0.445, S["paper"])
    cyl("lg_vase", 0.07, 0.2, (-8.4, -1.6, 0.51), S["planter"], verts=12)
    # LED signage wall on the west wall (group c): ads that never stop
    blk("lg_sign_frame", -12.0, -11.9, -3.4, 1.4, 1.2, 4.0, S["black"])
    box("led_signage", (0.01, 4.6, 2.6), (-11.895, -1.0, 2.6), S["led_signage"], collection="leds")
    area("c", "L_signage", (4.6, 2.6), (-11.86, -1.0, 2.6), (-6.0, -1.0, 2.0), 160, (0.5, 0.45, 1.0))
    text("lg_hiring", "WE'RE HIRING  10x ENGINEERS / 0x SLEEP", 0.11, (-12.0, -1.0, 0.95), 0, S["steel"], depth=0.006)


# ------------------------------------------------------------------ 41F


def floor41():
    S = MATS
    z = Z41
    zc = z + CH
    # floors
    blk("f41_floor_w", -15.0, 1.0, -10.0, 6.5, z - 0.2, z, S["carpet"])
    blk("f41_floor_cor", 1.0, 15.0, 4.5, 6.5, z - 0.2, z, S["carpet"])
    blk("f41_floor_cc", 1.0, 15.0, -10.0, 4.5, z - 0.2, z, S["raised"])
    blk("f41_floor_land", -12.0, -10.5, 6.5, 9.9, z - 0.2, z, S["concrete"])
    # ceilings
    blk("f41_ceil_w", -15.0, 1.0, -10.0, 4.5, zc, zc + 0.1, S["ceil_grid"])
    blk("f41_ceil_cor", -15.0, 15.0, 4.5, 6.5, zc, zc + 0.1, S["drywall"])
    blk("f41_ceil_cc", 1.0, 15.0, -10.0, 4.5, zc, zc + 0.1, S["ceil_dark"])
    # corridor north wall (core side) with the stair door x -11.85..-10.8
    blk("f41_wall_n0", -15.3, -11.85, 6.5, 6.7, z, zc, S["drywall"])
    blk("f41_wall_n1", -10.8, 15.3, 6.5, 6.7, z, zc, S["drywall"])
    blk("f41_wall_n2", -11.85, -10.8, 6.5, 6.7, z + 2.15, zc, S["drywall"])
    blk("f41_wall_e", 15.0, 15.3, -10.2, 6.7, z, zc, S["drywall"])
    blk("f41_skirt_n0", -15.0, -11.85, 6.48, 6.5, z, z + 0.08, S["skirting"])
    blk("f41_skirt_n1", -10.8, 15.0, 6.48, 6.5, z, z + 0.08, S["skirting"])
    # windows: south (city side) and west, full height with mullions; glass not baked, colliders behind it
    for i in range(21):
        x = -15.0 + i * 1.5
        blk(f"f41_mull_s{i}", x - 0.03, x + 0.03, -10.0, -9.86, z, zc, S["steel_dark"])
    for i in range(12):
        y = -10.0 + i * 1.5
        blk(f"f41_mull_w{i}", -15.0, -14.86, y - 0.03, y + 0.03, z, zc, S["steel_dark"])
    blk("f41_sill_s", -15.0, 15.0, -10.0, -9.9, z, z + 0.05, S["steel_dark"])
    blk("f41_sill_w", -15.0, -14.9, -10.0, 6.5, z, z + 0.05, S["steel_dark"])
    blk("f41_head_s", -15.0, 15.0, -10.0, -9.86, zc - 0.1, zc, S["steel_dark"])
    blk("f41_head_w", -15.0, -14.86, -10.0, 6.5, zc - 0.1, zc, S["steel_dark"])
    blk("f41_spandrel_s", -15.3, 15.3, -10.3, -10.0, z - 1.2, z, S["concrete"])
    blk("f41_spandrel_w", -15.3, -15.0, -10.3, 6.7, z - 1.2, z, S["concrete"])
    blk("glass_win_s", -15.0, 15.0, -10.02, -10.0, z + 0.05, zc, S["frosted"], "glass")
    blk("glass_win_w", -15.02, -15.0, -10.0, 6.5, z + 0.05, zc, S["frosted"], "glass")
    blk("col_win_s", -15.0, 15.0, -10.05, -9.9, z, z + 3.0, S["frosted"], "colliders")
    blk("col_win_w", -15.05, -14.9, -10.0, 6.5, z, z + 3.0, S["frosted"], "colliders")
    # the city glows up through the glass onto the ceilings (group c)
    area("c", "L_city_s", (34, 4), (0, -16, z - 3.5), (0, -6, zc + 0.5), 5200, (0.5, 0.6, 0.9))
    area("c", "L_city_w", (20, 4), (-21, -2, z - 3.5), (-11, -2, zc + 0.5), 3000, (0.5, 0.6, 0.9))

    stair41()
    corridor41()
    rooms41()
    nook41()
    open_office41()
    call_centre()


def stair41():
    S = MATS
    z = Z41
    # core x -15..-10.5, y 6.7..9.9; landing at the door, switchback flights to the west
    blk("st_w", -15.3, -15.0, 6.7, 10.2, z - 3.6, z + 4.2, S["concrete"])
    blk("st_n", -15.3, -10.2, 9.9, 10.2, z - 3.6, z + 4.2, S["concrete"])
    blk("st_e", -10.5, -10.2, 6.7, 10.2, z - 3.6, z + 4.2, S["concrete"])
    blk("st_s", -15.3, -12.0, 6.5, 6.7, z - 3.6, z, S["concrete"])
    blk("st_s_up", -15.3, -10.2, 6.5, 6.7, z + CH, z + 4.2, S["concrete"])
    blk("st_mid", -14.0, -12.0, 8.25, 8.4, z - 3.6, z + 4.2, S["concrete"])
    blk("st_top", -15.3, -10.2, 6.5, 10.2, z + 4.2, z + 4.4, S["concrete"])
    blk("st_bottom", -15.3, -10.2, 6.5, 10.2, z - 3.8, z - 3.6, S["concrete"])
    FH, N = 3.2, 8
    rise, run = FH / 2 / N, 2.0 / N
    for i in range(N):
        x0 = -12.0 - (i + 1) * run
        # up flight A (y 6.7..8.25), rising west from the landing to the half landing at +1.6
        blk(f"st_a{i}", x0, x0 + run, 6.7, 8.25, z, z + (i + 1) * rise, S["concrete"])
        blk(f"st_an{i}", x0, x0 + 0.035, 6.7, 8.25, z + (i + 1) * rise, z + (i + 1) * rise + 0.006, S["steel_dark"])
        # down flight D (y 8.4..9.9), falling west to the half landing at -1.6
        blk(f"st_d{i}", x0, x0 + run, 8.4, 9.9, z - (i + 1) * rise - 0.2, z - (i + 1) * rise, S["concrete"])
        # flight B over D: from the upper half landing back east up to 42F
        blk(f"st_b{i}", x0, x0 + run, 8.4, 9.9, z + FH - (i + 1) * rise - 0.2, z + FH - (i + 1) * rise, S["concrete"])
    blk("st_half_up", -15.0, -14.0, 6.7, 9.9, z + FH / 2 - 0.2, z + FH / 2, S["concrete"])
    blk("st_half_dn", -15.0, -14.0, 6.7, 9.9, z - FH / 2 - 0.2, z - FH / 2, S["concrete"])
    blk("st_land_42", -12.0, -10.5, 6.7, 9.9, z + FH - 0.2, z + FH, S["concrete"])
    blk("st_rail_a", -14.0, -12.0, 8.21, 8.25, z + 0.95, z + 0.99, S["steel_dark"])
    blk("st_rail_land", -12.04, -12.0, 8.25, 9.9, z + 0.95, z + 0.99, S["steel_dark"])
    blk("st_rail_post", -12.04, -12.0, 9.0, 9.04, z, z + 0.95, S["steel_dark"])
    text("st_41", "41F", 0.55, (-11.25, 9.9, z + 1.6), -90, S["sign_white"], depth=0.01, kind="sans")
    box("st_fix", (0.12, 0.9, 0.06), (-11.25, 8.3, z + 3.0 - 0.23), S["steel"])
    box("led_st_fix", (0.08, 0.82, 0.02), (-11.25, 8.3, z + 3.0 - 0.27), S["led_cold"], collection="leds")
    area("a", "L_st_fix", (0.1, 0.82), (-11.25, 8.3, z + 2.7), (-11.25, 8.3, z), 30)
    exit_sign("exit_st", (-10.53, 7.6, z + 2.3), 180)
    # landing door (dyn): hinge on the west jamb at x -11.84, swings north into the landing
    blk("st_jamb_w", -11.9, -11.85, 6.48, 6.72, z, z + 2.2, S["steel_dark"])
    blk("st_jamb_e", -10.8, -10.75, 6.48, 6.72, z, z + 2.2, S["steel_dark"])
    blk("st_head", -11.9, -10.75, 6.48, 6.72, z + 2.15, z + 2.2, S["steel_dark"])
    leaf = blk("st_leaf", -11.835, -10.815, 6.575, 6.625, z + 0.01, z + 2.14, S["steel"])
    bar = blk("st_bar", -11.6, -11.0, 6.625, 6.68, z + 0.98, z + 1.03, S["steel_dark"])
    pull = blk("st_pull", -11.05, -11.0, 6.52, 6.575, z + 0.9, z + 1.15, S["steel_dark"])
    d = lib.join("dyn_stair_door_41f", [leaf, bar, pull], "dyn")
    lib.set_origin(d, (-11.84, 6.6, z))
    text("st_door_sign", "非常階段  EXIT STAIRS", 0.11, (-11.33, 6.5, z + 2.45), -90, S["sign_white"], depth=0.006, kind="jp")
    marker("mk_cp_41f", (-11.25, 8.3, z + 0.05), -90)
    marker("mk_41f_start", (-11.33, 5.75, z + 0.05), 0)


def corridor41():
    S = MATS
    z = Z41
    zc = z + CH
    # lifts (night mode) and WCs on the core wall
    for i, x in enumerate((-2.0, 0.6)):
        blk(f"c41_lift_frame_{i}", x - 0.7, x + 0.7, 6.44, 6.5, z, z + 2.45, S["bronze"])
        blk(f"c41_lift_door_{i}", x - 0.55, x + 0.55, 6.42, 6.44, z, z + 2.3, S["steel"])
        blk(f"c41_lift_seam_{i}", x - 0.004, x + 0.004, 6.415, 6.42, z, z + 2.3, S["steel_dark"])
        box(f"led_c41_lift_{i}", (0.2, 0.006, 0.06), (x, 6.417, z + 2.6), S["led_red"], collection="leds")
    blk("c41_call", 3.0 - 0.06, 3.0 + 0.06, 6.47, 6.5, z + 1.0, z + 1.3, S["steel"])
    for i, (x, lab) in enumerate(((7.2, "WC"), (9.0, "WC"))):
        blk(f"c41_wc_door_{i}", x - 0.45, x + 0.45, 6.46, 6.5, z, z + 2.1, S["oak"])
        text(f"c41_wc_sign_{i}", lab, 0.12, (x, 6.46, z + 1.6), -90, S["steel"], depth=0.006)
    # the wall print
    blk("c41_print", -9.0, -4.0, 6.48, 6.5, z + 0.9, z + 2.3, S["orange"])
    text("c41_print_txt", "SHIP IT", 0.95, (-6.5, 6.48, z + 1.62), -90, S["sign_white"], depth=0.008, kind="logo")
    text("c41_print_sub", "move fast and fix it in the postmortem", 0.075, (-6.5, 6.48, z + 1.08), -90, S["sign_white"], depth=0.004)
    # corridor lights: every other one lit, at night level (group a)
    for i, x in enumerate((-13.0, -9.0, -5.0, -1.0, 3.0, 7.0, 11.0)):
        box(f"c41_fix_{i}", (1.2, 0.18, 0.04), (x, 5.5, zc - 0.02), S["steel"])
        lit = i % 2 == 0
        box(f"led_c41_fix_{i}", (1.12, 0.12, 0.01), (x, 5.5, zc - 0.045), S["led_cold" if lit else "led_off"], collection="leds")
        if lit:
            area("a", f"L_c41_fix_{i}", (1.1, 0.12), (x, 5.5, zc - 0.06), (x, 5.5, z), 20, (0.85, 0.93, 1.0))
    exit_sign("exit_c41_e", (14.97, 5.5, zc - 0.3), 180)
    exit_sign("exit_c41_w", (-12.6, 6.47, zc - 0.32), -90)


def glass_wall(name, x0, x1, y0, y1, door=None):
    """Full-height glazed partition along x (y0 == y1) or y, with tracks, mullions and a frosted band; door=(a, b)."""
    S = MATS
    z = Z41
    zc = z + CH
    along_x = abs(y1 - y0) < 1e-6
    a0, a1 = (x0, x1) if along_x else (y0, y1)
    c = y0 if along_x else x0

    def seg(n, s0, s1, z0, z1, m, col="static", t=0.02):
        if along_x:
            return blk(n, s0, s1, c - t, c + t, z0, z1, m, col)
        return blk(n, c - t, c + t, s0, s1, z0, z1, m, col)

    spans = [(a0, door[0]), (door[1], a1)] if door else [(a0, a1)]
    for i, (s0, s1) in enumerate(spans):
        if s1 - s0 < 0.05:
            continue
        seg(f"glass_{name}_{i}", s0, s1, z + 0.04, zc - 0.05, S["frosted"], "glass", 0.006)
        seg(f"{name}_btrack_{i}", s0, s1, z, z + 0.04, S["steel_dark"], t=0.025)
        seg(f"{name}_band_{i}", s0, s1, z + 1.05, z + 1.2, S["frosted"], t=0.008)
        seg(f"col_{name}_{i}", s0, s1, z, z + 2.6, S["frosted"], "colliders", 0.04)
    seg(f"{name}_ttrack", a0, a1, zc - 0.05, zc, S["steel_dark"], t=0.03)
    k = 0
    for s in [a0, a1] + (list(door) if door else []):
        seg(f"{name}_post_{k}", s - 0.025, s + 0.025, z, zc, S["steel_dark"], t=0.03)
        k += 1
    if door:
        seg(f"{name}_dhead", door[0], door[1], z + 2.1, zc - 0.05, S["frosted"], "glass", 0.006)
        seg(f"{name}_dhead_bar", door[0], door[1], z + 2.07, z + 2.1, S["steel_dark"], t=0.03)


def rooms41():
    S = MATS
    z = Z41
    zc = z + CH
    # meeting rooms PIVOT (x -13.4..-9.4) and RUNWAY (-9.4..-5.4), y -0.5..4.5; glazed to the corridor
    glass_wall("mra_front", -13.4, -9.4, 4.5, 4.5, door=(-10.5, -9.5))
    glass_wall("mra_side", -13.4, -13.4, -0.5, 4.5)
    glass_wall("mrb_front", -9.4, -5.4, 4.5, 4.5, door=(-6.5, -5.5))
    # doors swung open into the rooms (glass)
    blk("glass_mra_door", -10.47, -10.46, 3.52, 4.47, z + 0.02, z + 2.06, S["frosted"], "glass")
    blk("glass_mrb_door", -6.47, -6.46, 3.52, 4.47, z + 0.02, z + 2.06, S["frosted"], "glass")
    blk("mr_wall_ab", -9.48, -9.32, -0.6, 4.48, z, zc, S["drywall"])
    blk("mr_wall_bn", -5.48, -5.32, -0.6, 4.48, z, zc, S["drywall"])
    blk("mr_wall_s", -13.45, -5.32, -0.68, -0.5, z, zc, S["accent"])
    blk("mr_skirt_s", -13.45, -5.32, -0.7, -0.68, z, z + 0.08, S["skirting"])
    # "AI FIRST" on the open-office side of the rooms
    text("of_print", "AI FIRST", 0.8, (-9.4, -0.68, z + 1.7), -90, S["sign_white"], depth=0.01, kind="logo")
    text("of_print_sub", "(humans second, sleep third)", 0.09, (-9.4, -0.68, z + 1.12), -90, S["drywall"], depth=0.004)
    for name, x0, x1 in (("mra", -13.4, -9.4), ("mrb", -9.4, -5.4)):
        cx = (x0 + x1) / 2
        blk(f"{name}_table", cx - 0.6, cx + 0.6, 0.6, 3.0, z + 0.72, z + 0.76, S["oak"], bev=0.01)
        blk(f"{name}_tleg_n", cx - 0.06, cx + 0.06, 2.3, 2.6, z, z + 0.72, S["steel_dark"])
        blk(f"{name}_tleg_s", cx - 0.06, cx + 0.06, 1.0, 1.3, z, z + 0.72, S["steel_dark"])
        for j, y in enumerate((1.1, 1.8, 2.5)):
            office_chair(f"{name}_ch_w{j}", cx - 1.0, y + RNG.uniform(-0.1, 0.1), z, RNG.uniform(-15, 15))
            office_chair(f"{name}_ch_e{j}", cx + 1.0, y + RNG.uniform(-0.1, 0.1), z, 180 + RNG.uniform(-15, 15))
        blk(f"{name}_tv", x1 - 0.12 if name == "mra" else x0 + 0.08, x1 - 0.08 if name == "mra" else x0 + 0.12, 1.0, 2.8, z + 1.1, z + 2.1, S["glass_black"])
    # RUNWAY's whiteboard
    blk("mrb_wb", -7.8, -6.0, -0.5, -0.47, z + 0.9, z + 2.1, S["whiteboard"])
    text("mrb_wb_txt", "Q3: AGI\nQ4: profit?", 0.14, (-6.9, -0.47, z + 1.5), 90, S["sign_red"], depth=0.003)
    # PIVOT's sign
    text("mra_name", "PIVOT", 0.12, (-11.4, 4.51, z + 1.45), 90, S["steel_dark"], depth=0.004)
    text("mrb_name", "RUNWAY", 0.12, (-7.4, 4.51, z + 1.45), 90, S["steel_dark"], depth=0.004)
    marker("mk_hide_1", (-9.0, -0.15, z), 45)


def nook41():
    S = MATS
    z = Z41
    zc = z + CH
    # kitchen run on the west side (against RUNWAY's wall)
    blk("nk_base", -5.32, -4.72, 0.3, 3.4, z, z + 0.86, S["solid_white"])
    blk("nk_top", -5.32, -4.68, 0.28, 3.42, z + 0.86, z + 0.9, S["stone_dark"])
    blk("nk_kick", -4.74, -4.72, 0.3, 3.4, z, z + 0.1, S["skirting"])
    for i in range(5):
        y = 0.3 + i * 0.62
        blk(f"nk_door_gap_{i}", -4.725, -4.72, y - 0.003, y + 0.003, z + 0.1, z + 0.86, S["skirting"])
    blk("nk_sink", -5.2, -4.8, 1.2, 1.7, z + 0.895, z + 0.905, S["steel"])
    cyl("nk_tap", 0.012, 0.28, (-5.25, 1.45, z + 1.04), S["steel"], verts=8)
    blk("nk_coffee", -5.3, -4.9, 2.3, 2.65, z + 0.9, z + 1.35, S["black"], bev=0.01)
    box("led_nk_coffee", (0.004, 0.05, 0.02), (-4.898, 2.47, z + 1.25), S["led_blue"], collection="leds")
    blk("nk_micro", -5.3, -4.9, 2.8, 3.3, z + 0.9, z + 1.2, S["fridge"])
    blk("nk_upper", -5.32, -4.97, 0.3, 3.4, z + 1.5, z + 2.2, S["solid_white"])
    box("led_nk_under", (0.04, 2.9, 0.01), (-5.05, 1.85, z + 1.495), S["led_warm"], collection="leds")
    area("a", "L_nk_under", (0.06, 2.9), (-5.05, 1.85, z + 1.48), (-5.05, 1.85, z), 10, (1.0, 0.9, 0.75))
    blk("nk_fridge", -5.32, -4.62, 3.55, 4.25, z, z + 1.8, S["fridge"], bev=0.01)
    blk("nk_fridge_h", -4.63, -4.61, 3.65, 3.68, z + 0.9, z + 1.6, S["steel_dark"])
    blk("nk_note", -4.97, -4.968, 1.0, 1.3, z + 1.7, z + 1.95, S["paper"])
    # high table with stools
    blk("nk_table", -3.8, -3.0, 1.2, 2.8, z + 1.02, z + 1.06, S["oak"])
    blk("nk_table_leg", -3.46, -3.34, 1.9, 2.1, z, z + 1.02, S["steel_dark"])
    for i, y in enumerate((1.4, 2.6)):
        cyl(f"nk_stool_{i}", 0.18, 0.04, (-4.15, y, z + 0.75), S["black"], verts=14)
        cyl(f"nk_stool_leg_{i}", 0.025, 0.73, (-4.15, y, z + 0.365), S["steel_dark"], verts=8)
        cyl(f"nk_stool_ft_{i}", 0.18, 0.02, (-4.15, y, z + 0.01), S["steel_dark"], verts=14)
    # printer against the call centre wall side, with a pocket behind it (hide spot 0)
    f = Frame(-0.1, 2.2, z, 180)
    f.box("pr_body", (0.66, 0.7, 0.9), (0, 0, 0.45), S["solid_white"], bev=0.01)
    f.box("pr_scan", (0.6, 0.66, 0.16), (-0.02, 0, 0.98), S["solid_white"], bev=0.01)
    f.box("pr_lid", (0.5, 0.6, 0.03), (-0.04, 0, 1.075), S["steel_dark"])
    f.box("pr_panel", (0.04, 0.3, 0.12), (0.34, 0.15, 1.0), S["black"], rot=(0, math.radians(-30), 0))
    f.box("pr_tray", (0.2, 0.5, 0.02), (0.38, 0, 0.82), S["steel_dark"])
    f.box("pr_paper", (0.18, 0.4, 0.01), (0.38, 0, 0.835), S["paper"])
    f.box("pr_drawers", (0.005, 0.6, 0.5), (0.333, 0, 0.3), S["steel_dark"])
    box("led_pr_status", (0.004, 0.03, 0.015), f.p(0.365, 0.25, 1.0), S["led_amber"], collection="leds")
    for i in range(3):
        blk(f"pr_box_{i}", 0.35, 0.9, 1.1, 1.6, z + i * 0.3, z + (i + 1) * 0.3 - 0.005, S["cardboard"])
    marker("mk_hide_0", (0.65, 2.25, z), 180)
    blk("nk_bin", 0.4, 0.8, 3.95, 4.3, z, z + 0.6, S["steel_dark"])
    plant("nk_plant", -1.1, -0.1, z, h=1.2)


def desk_unit(name, x, y, z, yaw, screen=True, monitor=True, chair=True, light=0.0, screen_name=None, chair_off=(0, 0, 0)):
    """Workstation in a local frame: the operator looks along local +X; desk 1.4 wide (local y), 0.75 deep."""
    S = MATS
    f = Frame(x, y, z, yaw)
    f.box(f"{name}_top", (0.75, 1.4, 0.025), (0, 0, 0.7425), S["laminate"], bev=0.004)
    for s in (-1, 1):
        f.box(f"{name}_leg{s}", (0.68, 0.035, 0.73), (0, s * 0.665, 0.365), S["steel_dark"])
    f.box(f"{name}_modesty", (0.02, 1.3, 0.35), (0.33, 0, 0.5), S["steel_dark"])
    f.box(f"{name}_tray", (0.14, 1.2, 0.07), (0.25, 0, 0.62), S["steel_dark"])
    if screen:
        f.box(f"{name}_screen", (0.03, 1.4, 0.45), (0.39, 0, 0.98), S["fabric"])
    if monitor:
        f.box(f"{name}_mbase", (0.2, 0.24, 0.012), (0.2, 0, 0.761), S["black"])
        f.box(f"{name}_mneck", (0.03, 0.05, 0.2), (0.22, 0, 0.86), S["black"])
        f.box(f"{name}_mon", (0.035, 0.6, 0.36), (0.19, 0, 1.13), S["black"], bev=0.004)
        if light > 0:
            f.box(screen_name or f"led_{name}_mon", (0.004, 0.56, 0.32), (0.171, 0, 1.13), S["led_screen"], collection="leds")
            area("b", f"L_{name}_mon", (0.56, 0.32), f.p(0.165, 0, 1.13), f.p(-1.6, 0, 0.6), light)
        else:
            f.box(f"{name}_mscreen", (0.004, 0.56, 0.32), (0.171, 0, 1.13), S["glass_black"])
        f.box(f"{name}_kbd", (0.14, 0.44, 0.02), (-0.1, 0, 0.765), S["black"])
        f.box(f"{name}_mouse", (0.1, 0.06, 0.025), (-0.1, -0.35, 0.767), S["black"])
    if chair:
        office_chair(f"{name}_chair", *f.p(-0.83 + chair_off[0], chair_off[1], 0)[:2], z, math.degrees(f.yaw) + chair_off[2])
    return f


def open_office41():
    S = MATS
    z = Z41
    # two dark clusters of 2 x 3 desks; monitors off
    hide = None
    for c, cx in enumerate((-10.2, -4.4)):
        # r 0: desks north of the divider (operators face south), r 1: south of it (operators face north)
        for r, dy in enumerate((0.375, -0.375)):
            for k in range(3):
                x = cx + (k - 1) * 1.4
                y = -5.4 + dy
                op_yaw = -90 if dy > 0 else 90
                no_chair = c == 1 and r == 1 and k == 0
                desk_unit(f"of_{c}{r}{k}", x, y, z, op_yaw, screen=False, chair=not no_chair, chair_off=(RNG.uniform(-0.1, 0.05), RNG.uniform(-0.15, 0.15), RNG.uniform(-25, 25)))
                if no_chair:
                    hide = (x, y)
        blk(f"of_div_{c}", cx - 2.1, cx + 2.1, -5.42, -5.38, z + 0.755, z + 1.25, S["fabric"])
    # hide spot 2: under the desk with no chair, facing out from under it
    marker("mk_hide_2", (hide[0], hide[1] - 0.05, z), -90)
    # bean bag, standing whiteboard, plants
    sphere("of_beanbag", 0.45, (-1.2, -8.4, z + 0.3), S["mustard"], scale=(1, 1, 0.65), seg=16)
    blk("of_wb", -13.0, -11.4, -8.9, -8.86, z + 0.8, z + 1.9, S["whiteboard"])
    for s in (-1, 1):
        blk(f"of_wb_leg{s}", -12.2 + s * 0.8 - 0.02, -12.2 + s * 0.8 + 0.02, -8.95, -8.81, z, z + 1.95, S["steel_dark"])
    text("of_wb_txt", "DAYS SINCE LAST\nPIVOT: 0", 0.13, (-12.2, -8.86, z + 1.35), 90, S["accent"], depth=0.003)
    plant("of_plant_0", -14.3, -9.3, z, h=1.3)
    plant("of_plant_1", 0.3, -9.3, z, h=1.3)
    plant("of_plant_2", -14.3, -0.9, z, h=1.0)
    # emergency lights only
    for i, (x, y) in enumerate(((-10.0, -2.4), (-3.0, -7.4))):
        downlight(f"of_em_{i}", x, y, z + CH, 18, led="led_cold")


def call_centre():
    S = MATS
    z = Z41
    zc = z + CH
    # walls: west drywall, north wall with the glazed entrance and its door
    blk("cc_wall_w", 1.0, 1.2, -10.0, 4.5, z, zc, S["drywall"])
    blk("cc_wall_n0", 1.0, 5.0, 4.3, 4.5, z, zc, S["drywall"])
    blk("cc_wall_n1", 9.0, 15.0, 4.3, 4.5, z, zc, S["drywall"])
    blk("cc_head", 5.0, 9.0, 4.3, 4.5, z + 2.3, zc, S["steel_dark"])
    for i, x in enumerate((5.0, 6.5, 7.55, 9.0)):
        blk(f"cc_post_{i}", x - 0.03, x + 0.03, 4.32, 4.48, z, z + 2.3, S["steel_dark"])
    blk("glass_cc_side_l", 5.03, 6.47, 4.395, 4.405, z + 0.02, z + 2.3, S["frosted"], "glass")
    blk("glass_cc_side_r", 7.58, 8.97, 4.395, 4.405, z + 0.02, z + 2.3, S["frosted"], "glass")
    blk("col_cc_side_l", 5.0, 6.5, 4.35, 4.45, z, z + 2.3, S["frosted"], "colliders")
    blk("col_cc_side_r", 7.55, 9.0, 4.35, 4.45, z, z + 2.3, S["frosted"], "colliders")
    blk("cc_band_l", 5.03, 6.47, 4.385, 4.415, z + 1.05, z + 1.2, S["frosted"])
    blk("cc_band_r", 7.58, 8.97, 4.385, 4.415, z + 1.05, z + 1.2, S["frosted"])
    # the door: glass pane (glass_server_door) + steel stiles and pull (dyn_server_door); hinge x 6.52, opens inward
    blk("glass_server_door", 6.57, 7.475, 4.395, 4.405, z + 0.09, z + 2.21, S["frosted"], "glass")
    parts = [
        blk("sd_stile_h", 6.535, 6.57, 4.38, 4.42, z + 0.01, z + 2.27, S["steel_dark"]),
        blk("sd_stile_l", 7.475, 7.515, 4.38, 4.42, z + 0.01, z + 2.27, S["steel_dark"]),
        blk("sd_rail_b", 6.535, 7.515, 4.38, 4.42, z + 0.01, z + 0.09, S["steel_dark"]),
        blk("sd_rail_t", 6.535, 7.515, 4.38, 4.42, z + 2.21, z + 2.27, S["steel_dark"]),
        blk("sd_pull", 7.36, 7.39, 4.42, 4.47, z + 0.8, z + 1.6, S["steel"]),
        blk("sd_pull_i", 7.36, 7.39, 4.33, 4.38, z + 0.95, z + 1.15, S["steel"]),
    ]
    d = lib.join("dyn_server_door", parts, "dyn")
    lib.set_origin(d, (6.535, 4.4, z))
    blk("col_server_door", 6.5, 7.55, 4.36, 4.44, z, z + 2.3, S["frosted"], "colliders")
    # card reader on the corridor side
    blk("cc_reader", 9.2, 9.3, 4.5, 4.53, z + 1.1, z + 1.28, S["black"], bev=0.005)
    box("led_reader", (0.04, 0.004, 0.015), (9.25, 4.533, z + 1.24), S["led_red"], collection="leds")
    blk("cc_reader_pad", 9.21, 9.29, 4.53, 4.532, z + 1.12, z + 1.2, S["steel_dark"])
    text("cc_sign", "SERVER ROOM  サーバールーム", 0.1, (7.0, 4.5, z + 2.55), 90, S["sign_white"], depth=0.006, kind="jp")
    text("cc_sign_sub", "AUTHORIZED PERSONNEL ONLY  /  AI INFERENCE CLUSTER", 0.045, (7.0, 4.5, z + 2.4), 90, S["steel"], depth=0.003)
    blk("cc_skirt_w", 1.2, 1.22, -9.9, 4.3, z, z + 0.08, S["skirting"])
    blk("cc_skirt_e", 14.98, 15.0, -9.9, 4.3, z, z + 0.08, S["skirting"])
    # rack wall: 18 prop racks facing the door, plywood backs
    for i in range(18):
        x = 2.9 + i * 0.6
        blk(f"rk_{i:02d}", x - 0.29, x + 0.29, 2.1, 3.1, z, z + 2.0, S["rack"])
        blk(f"rk_door_{i:02d}", x - 0.26, x + 0.26, 3.1, 3.115, z + 0.08, z + 1.94, S["rack_door"])
        blk(f"rk_back_{i:02d}", x - 0.27, x + 0.27, 2.085, 2.1, z + 0.05, z + 1.95, S["ply"])
        g, b = [], []
        for k in range(6):
            lz = z + 0.35 + k * 0.26 + RNG.uniform(-0.04, 0.04)
            lx = x - 0.2 + RNG.uniform(0, 0.12)
            g.append(box(f"led_rk_g_{i}_{k}", (0.018, 0.004, 0.008), (lx, 3.118, lz), S["led_green"], collection="leds"))
            if k % 2 == 0:
                b.append(box(f"led_rk_b_{i}_{k}", (0.03, 0.004, 0.008), (lx + 0.08, 3.118, lz + 0.02), S["led_blue"], collection="leds"))
            if k == 3 and i % 5 == 2:
                g.append(box(f"led_rk_a_{i}_{k}", (0.018, 0.004, 0.008), (lx + 0.2, 3.118, lz), S["led_amber"], collection="leds"))
        lib.join(f"led_rack_g_{i:02d}", g, "leds")
        lib.join(f"led_rack_b_{i:02d}", b, "leds")
    blk("rk_ladder", 2.6, 13.4, 2.4, 2.8, z + 2.2, z + 2.24, S["steel_dark"])
    for i in range(4):
        blk(f"rk_ladder_rod_{i}", 3.0 + i * 3.3, 3.02 + i * 3.3, 2.59, 2.61, z + 2.24, zc, S["steel_dark"])
    text("rk_sticker", "RENTAL - RETURN BY FRI", 0.04, (8.0, 2.085, z + 1.5), -90, S["paper"], depth=0.002)
    blk("rk_strip", 5.0, 5.5, 1.85, 1.92, z, z + 0.05, S["black"])
    area("b", "L_racks", (10.8, 1.6), (8.0, 3.3, z + 1.1), (8.0, 6.0, z + 0.6), 10, (0.4, 0.9, 0.8))
    # 4 rows x 6 desks; operators face south; row 0 is nearest the racks
    seat = 0
    for r in range(4):
        ys = -0.6 - 2.7 * r
        cy = ys + 0.375
        for k, cx in enumerate((3.0, 4.4, 5.8, 8.8, 10.2, 11.6)):
            haruki = r == 3 and k == 5
            jit = (RNG.uniform(-0.06, 0.08), RNG.uniform(-0.08, 0.08), RNG.uniform(-12, 12))
            off = (-0.25, 0.9, -35) if haruki else jit
            f = desk_unit(f"cc_{r}{k}", cx, cy, z, -90, light=5.0, screen_name=f"led_mon_{seat:02d}", chair_off=off)
            # the marker sits under the chair's seat (the jitter included), facing the monitor
            sx, sy, _ = f.p(-0.83 + jit[0], jit[1], 0)
            if haruki:
                sx, sy, _ = f.p(-0.83, 0, 0)
            marker(f"mk_seat_{seat:02d}", (sx, sy, z), -90)
            # headset on the desk
            lib.torus(f"cc_{r}{k}_headset", 0.08, 0.008, f.p(0.0, 0.48, 0.764), S["black"], major=12, minor=4)
            f.cyl(f"cc_{r}{k}_cup_a", 0.035, 0.025, (0.0, 0.4, 0.768), S["black"], verts=10)
            f.cyl(f"cc_{r}{k}_cup_b", 0.035, 0.025, (0.0, 0.56, 0.768), S["black"], verts=10)
            # cable drop from the overhead tray to the desk
            f.cyl(f"cc_{r}{k}_drop", 0.012, zc - 0.35 - z - 1.2, (0.39, 0.55, 1.2 + (zc - 0.35 - z - 1.2) / 2), S["cable"], verts=6)
            if haruki:
                # Haruki's desk: sticky notes on the bezel, a cat mug
                for j, (ly, lz) in enumerate(((-0.27, 1.27), (0.27, 1.25), (0.25, 1.0))):
                    f.box(f"hk_sticky_{j}", (0.004, 0.07, 0.07), (0.17, ly, lz), S["sticky"], rot=(math.radians(6 * (j - 1)), 0, 0))
                f.box("hk_sticky_desk", (0.08, 0.08, 0.002), (-0.25, 0.3, 0.756), S["sticky"], rot=(0, 0, 0.3))
                f.cyl("hk_mug", 0.042, 0.1, (-0.12, -0.5, 0.805), S["mug"], verts=16)
                f.cyl("hk_mug_coffee", 0.038, 0.002, (-0.12, -0.5, 0.849), S["walnut"], verts=16)
                hx, hy, hz = f.p(-0.12, -0.555, 0.81)
                lib.torus("hk_mug_handle", 0.028, 0.008, (hx, hy, hz), S["mug"], rot=(math.pi / 2, 0, f.yaw), major=10, minor=4)
                for s in (-1, 1):
                    f.cyl(f"hk_mug_ear{s}", 0.014, 0.03, (-0.12 + 0.02, -0.5 + s * 0.022, 0.865), S["mug"], verts=4, r2=0.0)
                f.box("hk_photo", (0.01, 0.1, 0.13), (0.1, -0.6, 0.82), S["black"], rot=(0, math.radians(-12), 0))
                tx, ty, _ = f.p(-0.7, 0, 0)
                marker("mk_terminal", (tx, ty, z), -90)
            seat += 1
        # overhead cable tray along the row, hung on rods
        blk(f"cc_tray_{r}", 2.3, 12.3, cy - 0.54, cy - 0.24, zc - 0.38, zc - 0.33, S["steel_dark"])
        for i, x in enumerate((2.5, 6.5, 8.3, 12.1)):
            blk(f"cc_tray_rod_{r}_{i}", x - 0.01, x + 0.01, cy - 0.4, cy - 0.38, zc - 0.33, zc, S["steel_dark"])
    # blinds pulled most of the way down on the city side
    for i in range(9):
        x0 = 1.2 + i * (13.8 / 9)
        drop = 1.0 + 0.35 * ((i * 3) % 4) / 3
        blk(f"cc_blind_{i}", x0 + 0.02, x0 + 13.8 / 9 - 0.02, -9.85, -9.83, zc - 0.1 - drop - 0.3, zc - 0.1, S["blind"])
        blk(f"cc_blind_bar_{i}", x0 + 0.02, x0 + 13.8 / 9 - 0.02, -9.86, -9.82, zc - 0.1 - drop - 0.33, zc - 0.1 - drop - 0.3, S["steel_dark"])
    blk("cc_blind_box", 1.2, 15.0, -9.86, -9.76, zc - 0.12, zc, S["steel_dark"])
    # KPI board and slogan
    blk("cc_kpi_frame", 14.9, 15.0, -5.6, -2.4, z + 1.3, z + 2.4, S["black"])
    box("led_kpi", (0.01, 3.0, 0.95), (14.895, -4.0, z + 1.85), S["led_kpi"], collection="leds")
    area("b", "L_kpi", (3.0, 0.95), (14.88, -4.0, z + 1.85), (8.0, -4.0, z + 1.0), 14, (1.0, 0.6, 0.3))
    text("cc_slogan", "OUR AI NEVER SLEEPS", 0.32, (1.2, -4.0, z + 2.2), 0, S["sign_white"], depth=0.01, kind="logo")
    text("cc_slogan_sub", "(please do not tell the customers)", 0.07, (1.2, -4.0, z + 1.85), 0, S["drywall"], depth=0.004)
    # dim ceiling: troffers off, two emergency lights
    for r in range(3):
        for x in (4.0, 7.3, 10.6, 13.4):
            box(f"cc_troffer_{r}_{x}", (0.6, 1.2, 0.03), (x, -1.9 - r * 2.7, zc - 0.015), S["frosted"])
    for i, (x, y) in enumerate(((3.6, 1.2), (13.6, -6.0))):
        downlight(f"cc_em_{i}", x, y, zc, 10, led="led_cold")
    exit_sign("exit_cc", (7.0, 4.27, z + 2.45), -90)


# ------------------------------------------------------------------ build


def importance(ob):
    n = ob.name
    if n.startswith(("ext_", "f41_spandrel", "st_bottom", "st_top", "st_d", "st_half_dn", "st_b", "st_land_42", "vs_ceil")):
        return 0.3
    if n.startswith(("lb_ceil", "lb_alc_ceil", "lb_bulkhead", "f41_ceil", "st_w", "st_n", "st_e", "st_s", "st_mid", "rk_back", "cc_troffer")):
        return 0.5
    if n.startswith(("hk_", "cc_", "rcp_", "led_", "logo_", "lift_", "gate_")):
        return 1.15
    return 1.0


def build():
    MATS.update(M())
    lobby()
    floor41()
    marker("mk_start", (-9.5, -7.0, 0.05), 65)
    for i, p in enumerate(((-14.2, 5.5), (-6.0, 5.5), (2.5, 5.5), (10.0, 5.5), (-1.0, 5.5), (-2.2, 2.6), (-2.2, -2.2), (-8.0, -2.4), (-14.2, -2.4))):
        marker(f"mk_patrol_{i}", (p[0], p[1], Z41), 0)
    marker("mk_light_desk", (7.7, -1.5, 1.3))
    marker("mk_light_lifts", (0.0, 6.6, 3.0))
    marker("mk_light_41f_corridor", (2.0, 5.5, Z41 + 2.6))
    marker("mk_light_41f_nook", (-3.0, 2.0, Z41 + 2.6))
    marker("mk_light_41f_cc", (7.3, -4.0, Z41 + 2.6))
    # point each patrol marker at the next one
    col = bpy.data.collections["markers"]
    pts = sorted([o for o in col.objects if o.name.startswith("mk_patrol_")], key=lambda o: int(o.name.split("_")[-1]))
    for i, o in enumerate(pts):
        nxt = pts[(i + 1) % len(pts)].location
        o.rotation_euler = (0, 0, math.atan2(nxt.y - o.location.y, nxt.x - o.location.x))
    # glass and colliders are exported but must not shadow the bake
    for c in ("glass", "colliders"):
        cc = bpy.data.collections.get(c)
        for o in cc.objects if cc else []:
            o.hide_render = True
    return dict(lights=LIGHTS, sky=(0.02, 0.025, 0.05, 0.6))
