"""
Build one chapter level, unwrap a shared lightmap atlas, bake albedo + three light groups with Cycles, export glTF.

  blender -b --factory-startup --python scripts/blender/bake_level.py -- <level> <outdir> [samples] [size]

A level module (scripts/blender/<level>.py) has `build()` returning
  dict(lights={"a": [light objects], "b": [...], "c": [...]}, sky=(r, g, b, strength) or None)
and puts objects in collections:
  static   baked, joined into one mesh, also the collision mesh at runtime
  dyn      baked, kept separate (doors, props the game moves); name them dyn_*
  leds     not baked: emissive surfaces drawn unlit at runtime; name them led_*
  markers  empties exported as nodes (mk_* spawn points, waypoints, triggers)
  colliders  invisible collision-only boxes (col_*), exported, not baked
Optionally `importance(ob) -> float` scales an object's lightmap texel density.

Writes level.glb, albedo.png, light.png (R = group a, G = b, B = c) and bake.json.
"""

import importlib
import json
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(__file__))
import bpy  # noqa: E402
import lib  # noqa: E402
import numpy as np  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
LEVEL = argv[0] if argv else "building"
OUT = argv[1] if len(argv) > 1 else "/tmp/bake-level"
SAMPLES = int(argv[2]) if len(argv) > 2 else 192
SIZE = int(argv[3]) if len(argv) > 3 else 2048
ALB = int(os.environ.get("ALB", SIZE))
os.makedirs(OUT, exist_ok=True)

t0 = time.time()
lib.reset()
mod = importlib.import_module(LEVEL)
info = mod.build()
sc = bpy.context.scene


def log(*a):
    print(f"[bake {LEVEL} {time.time() - t0:6.1f}s]", *a, flush=True)


def objs(c):
    col = bpy.data.collections.get(c)
    return [o for o in col.objects if o.type == "MESH"] if col else []


static = objs("static")
dyn = objs("dyn")
log("static", len(static), "dyn", len(dyn))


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
    k = math.sqrt(a3 / auv) * (mod.importance(ob) if hasattr(mod, "importance") else 1.0)
    for d in uvd:
        d.uv = d.uv * k


for ob in static + dyn:
    unwrap(ob)
log("unwrapped")

level_ob = lib.join("level", static, "static")
targets = [level_ob] + dyn
for o in bpy.context.selected_objects:
    o.select_set(False)
for o in targets:
    o.select_set(True)
bpy.context.view_layer.objects.active = level_ob
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.select_all(action="SELECT")
bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, margin_method="FRACTION", margin=0.003, scale=True, shape_method="CONCAVE")
bpy.ops.object.mode_set(mode="OBJECT")
log("packed")

prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.refresh_devices()
have = False
for d in prefs.devices:
    d.use = d.type == "METAL"
    have = have or d.use
sc.render.engine = "CYCLES"
sc.cycles.device = "GPU" if have else "CPU"
log("device", sc.cycles.device)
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
    bpy.context.view_layer.objects.active = level_ob
    t = time.time()
    bpy.ops.object.bake(type=kind, pass_filter=passes, use_clear=True, margin=6)
    log("baked", img.name, kind, sorted(passes), f"{time.time() - t:.1f}s")


groups = info["lights"]
sky = info.get("sky")


def only(group):
    for g, lights in groups.items():
        for o in lights:
            o.hide_render = g != group
    for o in objs("leds"):
        o.hide_render = True
    bg.inputs["Color"].default_value = (*sky[:3], 1) if sky and group == "c" else (0, 0, 0, 1)
    bg.inputs["Strength"].default_value = sky[3] if sky and group == "c" else 0.0


def denoise(img):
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
        return out
    except Exception as e:  # noqa: BLE001
        log("denoise failed, using raw bake:", repr(e))
        return raw


albedo = new_image("albedo", float_buf=False, size=ALB)
only("none")
sc.cycles.samples = 8
bake("DIFFUSE", albedo, {"COLOR"})
albedo.filepath_raw = os.path.join(OUT, "albedo.png")
albedo.file_format = "PNG"
albedo.save()

sc.cycles.samples = SAMPLES
chans = []
for group in ("a", "b", "c"):
    img = new_image(f"light_{group}")
    only(group)
    bake("DIFFUSE", img, {"DIRECT", "INDIRECT"})
    px = denoise(img)
    chans.append(px[:, :, :3].mean(axis=2))

light_max = [float(np.percentile(c, 99.7)) * 1.15 + 1e-6 for c in chans]
log("light_max", light_max)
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

only("none")
for o in bpy.context.selected_objects:
    o.select_set(False)
markers = [o for o in (bpy.data.collections.get("markers").objects if bpy.data.collections.get("markers") else [])]
cols = objs("colliders")
keep = targets + objs("leds") + objs("glass") + cols
for o in keep + markers:
    o.select_set(True)
for m in bpy.data.materials:
    if m.node_tree and "__bake" in m.node_tree.nodes:
        m.node_tree.nodes.remove(m.node_tree.nodes["__bake"])
plain = lib.mat("baked", (1, 1, 1), 1.0)
for ob in targets + cols + objs("glass"):
    ob.data.materials.clear()
    ob.data.materials.append(plain)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, "level.glb"),
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
    export_yup=True,
    export_lights=False,
    export_cameras=False,
    export_extras=True,
)
tris = 0
for o in keep:
    o.data.calc_loop_triangles()
    tris += len(o.data.loop_triangles)
json.dump(dict(level=LEVEL, size=SIZE, samples=SAMPLES, light_max=light_max, albedo_size=ALB, tris=tris), open(os.path.join(OUT, "bake.json"), "w"), indent=1)
log("done", tris, "tris")
