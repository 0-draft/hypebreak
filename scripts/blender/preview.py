"""Quick look at the modelled room: `blender -b --python scripts/blender/preview.py -- 2026 out.png [view]`."""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bpy  # noqa: E402
import lib  # noqa: E402
import room  # noqa: E402
from mathutils import Vector  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
era = argv[0] if argv else "2026"
out = argv[1] if len(argv) > 1 else "/tmp/preview.png"
view = argv[2] if len(argv) > 2 else "screen"

lib.reset()
info = room.build(era)
sc = bpy.context.scene

VIEWS = {
    "screen": ((0.0, -0.5, 1.2), (0.0, 0.5, 1.0), 62),
    "wide": ((0.9, -2.0, 1.7), (-0.2, 0.5, 0.9), 70),
    "desk": ((0.05, -0.35, 1.15), (-0.1, 0.35, 0.74), 60),
    "cat": ((-0.2, -0.05, 1.0), (-0.47, 0.37, 0.8), 45),
}
pos, look, fov = VIEWS[view]
cam_data = bpy.data.cameras.new("cam")
cam_data.angle = math.radians(fov)
cam = bpy.data.objects.new("cam", cam_data)
sc.collection.objects.link(cam)
cam.location = pos
cam.rotation_mode = "QUATERNION"
cam.rotation_quaternion = (Vector(look) - Vector(pos)).to_track_quat("-Z", "Y")
sc.camera = cam

# preview lighting: monitor glow + lamp + moonlight from the window
def area(name, size, loc, look, color, energy):
    d = bpy.data.lights.new(name, "AREA")
    d.shape = "RECTANGLE"
    d.size, d.size_y = size
    d.color = color
    d.energy = energy
    o = bpy.data.objects.new(name, d)
    sc.collection.objects.link(o)
    o.location = loc
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y")


area("mon", (0.6, 0.38), (0, 0.4, 1.13), (0, -1, 1.0), (0.3, 1.0, 0.5), 30)
area("win", (2.0, 1.2), (0, 1.0, 1.6), (0, -1, 1.2), (0.45, 0.55, 1.0), 25)
pl = bpy.data.lights.new("lamp", "POINT")
pl.energy = 6
pl.color = (1.0, 0.75, 0.5)
pl.shadow_soft_size = 0.03
lo = bpy.data.objects.new("lamp", pl)
sc.collection.objects.link(lo)
lo.location = info["bulb"]

sc.world = bpy.data.worlds.new("w")
sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.004, 0.005, 0.01, 1)
sc.render.engine = "CYCLES"
sc.cycles.samples = 48
sc.cycles.use_denoising = True
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    sc.cycles.device = "GPU"
except Exception as e:  # noqa: BLE001
    print("GPU setup failed", e)
sc.render.resolution_x = 1280
sc.render.resolution_y = 800
sc.view_settings.view_transform = "AgX"
sc.view_settings.exposure = 1.0
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
tris = sum(len(o.data.loop_triangles) if o.type == "MESH" and (o.data.calc_loop_triangles() or True) else 0 for o in sc.objects)
print("TRIS", tris, "OBJECTS", len([o for o in sc.objects if o.type == "MESH"]))
