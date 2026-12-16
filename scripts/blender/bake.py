"""
Build one era's room, unwrap a shared lightmap atlas, bake albedo + three light groups with Cycles, export glTF.

  blender -b --factory-startup --python scripts/blender/bake.py -- <era> <outdir> [samples] [size]

Writes <outdir>/room.glb, albedo.png, light.png (R = window/city, G = monitors, B = desk lamp; gamma-encoded
irradiance, see LIGHT_MAX) and bake.json. scripts/build-3d.sh turns them into the files under public/3d/.
"""

import json
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(__file__))
import bmesh  # noqa: E402
import bpy  # noqa: E402
import lib  # noqa: E402
import numpy as np  # noqa: E402
import room  # noqa: E402
from mathutils import Vector  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ERA = argv[0] if argv else "2026"
OUT = argv[1] if len(argv) > 1 else "/tmp/bake"
SAMPLES = int(argv[2]) if len(argv) > 2 else 256
SIZE = int(argv[3]) if len(argv) > 3 else 1024
# albedo carries the wood grain and small parts, so it gets twice the lightmap resolution
ALB = SIZE * 2
os.makedirs(OUT, exist_ok=True)
EYE = Vector((0.0, -0.55, 1.18))

t0 = time.time()
lib.reset()
info = room.build(ERA)
sc = bpy.context.scene


def log(*a):
    print(f"[bake {ERA} {time.time() - t0:6.1f}s]", *a, flush=True)


def objs(coll):
    c = bpy.data.collections.get(coll)
    return [o for o in c.objects if o.type == "MESH"] if c else []


static = objs("static")
dyn = objs("dyn")
log("static", len(static), "dyn", len(dyn))


# ------------------------------------------------------------------ lightmap UVs


def importance(ob) -> float:
    """Texel density multiplier: what sits on the desk near the eye gets more pixels than the far walls."""
    bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    centre = sum(bb, Vector()) / 8
    d = (centre - EYE).length
    k = max(0.35, min(2.6, 0.9 / max(d, 0.05)))
    if ob.name.startswith(("ceiling", "wall_b", "skirt", "door", "bed", "rug", "shelf", "book_", "floor", "wall_l", "wall_r")):
        k *= 0.5
    return k


def unwrap(ob):
    me = ob.data
    for uv in list(me.uv_layers):
        me.uv_layers.remove(uv)
    me.uv_layers.new(name="LM")
    for o in bpy.context.selected_objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    # normalise to world-space density, then apply importance
    a3 = sum(p.area for p in me.polygons)
    uvd = me.uv_layers["LM"].data
    auv = 0.0
    for p in me.polygons:
        pts = [uvd[i].uv for i in p.loop_indices]
        s = 0.0
        for i in range(len(pts)):
            x1, y1 = pts[i]
            x2, y2 = pts[(i + 1) % len(pts)]
            s += x1 * y2 - x2 * y1
        auv += abs(s) / 2
    if auv <= 0:
        return
    k = math.sqrt(a3 / auv) * importance(ob)
    for d in uvd:
        d.uv = d.uv * k


for ob in static + dyn:
    unwrap(ob)
log("unwrapped")

room_ob = lib.join("room", static, "static")
targets = [room_ob] + dyn
for o in bpy.context.selected_objects:
    o.select_set(False)
for o in targets:
    o.select_set(True)
bpy.context.view_layer.objects.active = room_ob
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
# select all UVs too (UV sync off: pack works on selected UVs)
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, margin_method="FRACTION", margin=0.004, scale=True, shape_method="CONCAVE")
bpy.ops.object.mode_set(mode="OBJECT")
for o in targets:
    us = [d.uv for d in o.data.uv_layers["LM"].data]
    lo = (min(u.x for u in us), min(u.y for u in us))
    hi = (max(u.x for u in us), max(u.y for u in us))
    if min(lo) < -1e-4 or max(hi) > 1 + 1e-4:
        log("UV OUT OF RANGE", o.name, lo, hi)
log("packed")


# ------------------------------------------------------------------ bake setup


def gpu():
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.refresh_devices()
    have = False
    for d in prefs.devices:
        d.use = d.type == "METAL"
        have = have or d.use
    sc.cycles.device = "GPU" if have else "CPU"
    log("device", sc.cycles.device)


sc.render.engine = "CYCLES"
gpu()
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 6
sc.cycles.diffuse_bounces = 4
sc.render.bake.margin = 6
sc.render.bake.margin_type = "EXTEND"
sc.world = bpy.data.worlds.new("night")
sc.world.use_nodes = True
bg = sc.world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0, 0, 0, 1)


def new_image(name, float_buf=True, size=None):
    size = size or SIZE
    img = bpy.data.images.new(name, size, size, alpha=False, float_buffer=float_buf)
    img.colorspace_settings.name = "Non-Color" if float_buf else "sRGB"
    return img


def target(img):
    """Point every material of the bake targets at `img` (an unlinked, active image node)."""
    seen = set()
    for ob in targets:
        for slot in ob.material_slots:
            m = slot.material
            if m is None or m.name in seen:
                continue
            seen.add(m.name)
            nt = m.node_tree
            n = nt.nodes.get("__bake")
            if n is None:
                n = nt.nodes.new("ShaderNodeTexImage")
                n.name = "__bake"
            n.image = img
            n.select = True
            nt.nodes.active = n


def bake(kind, img, passes):
    target(img)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in targets:
        o.select_set(True)
    bpy.context.view_layer.objects.active = room_ob
    t = time.time()
    bpy.ops.object.bake(type=kind, pass_filter=passes, use_clear=True, margin=6)
    log("baked", img.name, kind, sorted(passes), f"{time.time() - t:.1f}s")


# ------------------------------------------------------------------ light groups


def area(name, size, loc, look, energy, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, "AREA")
    d.shape = "RECTANGLE"
    d.size, d.size_y = size
    d.energy = energy
    d.color = color
    o = bpy.data.objects.new(name, d)
    sc.collection.objects.link(o)
    o.location = loc
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y")
    return o


W = room.WIN
win_c = Vector(((W["x0"] + W["x1"]) / 2, room.ROOM["y1"] + 0.3, (W["z0"] + W["z1"]) / 2))
# city glow + moon: a big soft panel outside the window, slightly from above
g_window = [
    area("L_city", (W["x1"] - W["x0"], W["z1"] - W["z0"]), win_c, win_c + Vector((0, -1, -0.25)), 220),
    area("L_moon", (0.6, 0.6), win_c + Vector((-1.5, 1.5, 2.0)), Vector((0, 0, 0.5)), 90),
]
screens = objs("screens")
leds = objs("leds")
bulb = bpy.data.lights.new("L_lamp", "POINT")
bulb.energy = 9.0
bulb.shadow_soft_size = 0.02
bulb_ob = bpy.data.objects.new("L_lamp", bulb)
sc.collection.objects.link(bulb_ob)
bulb_ob.location = info["bulb"]


def screen_glow(on: bool):
    m = bpy.data.materials["screen"]
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Emission Strength"].default_value = 6.0 if on else 0.0
    p.inputs["Emission Color"].default_value = (1, 1, 1, 1)


def only(group: str):
    for o in g_window:
        o.hide_render = group != "window"
    bulb_ob.hide_render = group != "lamp"
    screen_glow(group == "monitor")
    for o in leds:
        o.hide_render = True


def denoise(img):
    """Run the baked image through the compositor's OIDN denoise (Blender 5: scene.compositing_node_group)."""
    raw = np.array(img.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
    try:
        tree = bpy.data.node_groups.new("denoise", "CompositorNodeTree")
        tree.interface.new_socket(name="Image", in_out="OUTPUT", socket_type="NodeSocketColor")
        n_img = tree.nodes.new("CompositorNodeImage")
        n_img.image = img
        n_dn = tree.nodes.new("CompositorNodeDenoise")
        n_out = tree.nodes.new("NodeGroupOutput")
        tree.links.new(n_img.outputs["Image"], n_dn.inputs["Image"])
        tree.links.new(n_dn.outputs["Image"], n_out.inputs[0])
        sc.compositing_node_group = tree
        sc.render.resolution_x = SIZE
        sc.render.resolution_y = SIZE
        sc.render.resolution_percentage = 100
        sc.render.use_compositing = True
        sc.render.image_settings.file_format = "OPEN_EXR"
        sc.render.image_settings.color_depth = "32"
        path = os.path.join(OUT, f"_dn_{img.name}.exr")
        sc.render.filepath = path
        sc.view_settings.view_transform = "Standard"
        # rendering the scene itself is wasted work; one sample is enough, the compositor output is what we keep
        keep = sc.cycles.samples
        sc.cycles.samples = 1
        bpy.ops.render.render(write_still=True)
        sc.cycles.samples = keep
        sc.compositing_node_group = None
        res = bpy.data.images.load(path)
        res.colorspace_settings.name = "Non-Color"
        out = np.array(res.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
        bpy.data.images.remove(res)
        os.remove(path)
        diff = float(np.abs(out[:, :, :3] - raw[:, :, :3]).mean())
        log("denoised", img.name, f"mean change {diff:.4f}")
        return out
    except Exception as e:  # noqa: BLE001
        log("denoise failed, using raw bake:", repr(e))
        return raw


# ------------------------------------------------------------------ bake

albedo = new_image("albedo", float_buf=False, size=ALB)
only("none")
sc.cycles.samples = 8
bake("DIFFUSE", albedo, {"COLOR"})
albedo.filepath_raw = os.path.join(OUT, "albedo.png")
albedo.file_format = "PNG"
albedo.save()

sc.cycles.samples = SAMPLES
chans = []
for group in ("window", "monitor", "lamp"):
    img = new_image(f"light_{group}")
    only(group)
    bake("DIFFUSE", img, {"DIRECT", "INDIRECT"})
    px = denoise(img)
    # irradiance without albedo: average RGB (lights are white)
    chans.append(px[:, :, :3].mean(axis=2))
    np.save(os.path.join(OUT, f"light_{group}.npy"), chans[-1])

# each channel is normalised to its own range; the runtime multiplies by light_max[i] to get irradiance back
light_max = [float(np.percentile(c, 99.7)) * 1.15 + 1e-6 for c in chans]
stats = {g: dict(p50=float(np.percentile(c, 50)), max=m) for g, c, m in zip(("window", "monitor", "lamp"), chans, light_max)}
log("stats", stats)
rgb = np.stack([c / m for c, m in zip(chans, light_max)], axis=2)
enc = np.clip(rgb, 0, 1) ** (1 / 2.2)
out = np.ones((SIZE, SIZE, 4), dtype=np.float32)
out[:, :, :3] = enc
lm = bpy.data.images.new("light", SIZE, SIZE, alpha=False, float_buffer=False)
lm.colorspace_settings.name = "Non-Color"
lm.pixels.foreach_set(out.ravel())
lm.filepath_raw = os.path.join(OUT, "light.png")
lm.file_format = "PNG"
lm.save()

# ------------------------------------------------------------------ export

only("none")
for o in bpy.context.selected_objects:
    o.select_set(False)
keep = targets + screens + leds
for o in keep:
    o.select_set(True)
# drop the bake helper nodes so the exporter doesn't try to embed the atlas
for m in bpy.data.materials:
    if m.node_tree and "__bake" in m.node_tree.nodes:
        m.node_tree.nodes.remove(m.node_tree.nodes["__bake"])
# the baked meshes only need their atlas UVs; one material each is enough (the runtime replaces it)
plain = lib.mat("baked", (1, 1, 1), 1.0)
for ob in targets:
    ob.data.materials.clear()
    ob.data.materials.append(plain)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, "room.glb"),
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
    export_yup=True,
    export_lights=False,
    export_cameras=False,
)
tris = 0
for o in keep:
    o.data.calc_loop_triangles()
    tris += len(o.data.loop_triangles)
json.dump(dict(era=ERA, size=SIZE, samples=SAMPLES, light_max=light_max, albedo_size=ALB, tris=tris, stats=stats, bulb=list(info["bulb"])), open(os.path.join(OUT, "bake.json"), "w"), indent=1)
log("done", tris, "tris")
