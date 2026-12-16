"""Small modeling helpers shared by the HYPEBREAK Blender scripts (Blender 5.x, run headless)."""

import math

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

MATS: dict[str, bpy.types.Material] = {}


def reset() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def coll(name: str) -> bpy.types.Collection:
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c


# ------------------------------------------------------------------ materials


def _principled(m: bpy.types.Material):
    m.use_nodes = True
    return m.node_tree.nodes.get("Principled BSDF")


def mat(name: str, color, rough: float = 0.6, metal: float = 0.0, emit=None, emit_strength: float = 0.0, noise: float = 0.0, noise_scale: float = 40.0):
    """Principled material. `noise` mixes a darker noise into the base colour so flat surfaces read as real material once baked."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    p = _principled(m)
    col = (*color, 1.0)
    p.inputs["Base Color"].default_value = col
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if emit is not None:
        p.inputs["Emission Color"].default_value = (*emit, 1.0)
        p.inputs["Emission Strength"].default_value = emit_strength
    if noise > 0:
        nt = m.node_tree
        tex = nt.nodes.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = noise_scale
        tex.inputs["Detail"].default_value = 6.0
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs["Factor"].default_value = noise
        mix.inputs["A"].default_value = col
        mix.inputs["B"].default_value = (color[0] * 0.55, color[1] * 0.55, color[2] * 0.55, 1.0)
        nt.links.new(tex.outputs["Fac"], mix.inputs["Factor"])
        # keep the effect gentle: factor = noise fac * strength
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        mul.inputs[1].default_value = noise
        nt.links.new(tex.outputs["Fac"], mul.inputs[0])
        nt.links.new(mul.outputs[0], mix.inputs["Factor"])
        nt.links.new(mix.outputs["Result"], p.inputs["Base Color"])
    MATS[name] = m
    return m


def wood(name: str, light, dark, scale: float = 6.0, planks: bool = False):
    """Procedural wood: noise stretched along X reads as grain; `planks` adds flooring seams. Baked into the albedo atlas."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    p = _principled(m)
    p.inputs["Roughness"].default_value = 0.5
    nt = m.node_tree
    L = nt.links
    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapn = nt.nodes.new("ShaderNodeMapping")
    mapn.inputs["Scale"].default_value = (scale * 0.4, scale * 14.0, scale * 14.0)
    L.new(coord.outputs["Object"], mapn.inputs["Vector"])
    grain = nt.nodes.new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value = 1.0
    grain.inputs["Detail"].default_value = 8.0
    grain.inputs["Distortion"].default_value = 0.6
    L.new(mapn.outputs["Vector"], grain.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (*dark, 1)
    ramp.color_ramp.elements[1].position = 0.65
    ramp.color_ramp.elements[1].color = (*light, 1)
    L.new(grain.outputs["Fac"], ramp.inputs["Fac"])
    out = ramp.outputs["Color"]
    if planks:
        brick = nt.nodes.new("ShaderNodeTexBrick")
        brick.inputs["Scale"].default_value = 1.0
        brick.inputs["Mortar Size"].default_value = 0.004
        brick.inputs["Brick Width"].default_value = 1.2
        brick.inputs["Row Height"].default_value = 0.15
        brick.inputs["Color1"].default_value = (1, 1, 1, 1)
        brick.inputs["Color2"].default_value = (0.82, 0.8, 0.78, 1)
        brick.inputs["Mortar"].default_value = (0.25, 0.25, 0.25, 1)
        L.new(coord.outputs["Object"], brick.inputs["Vector"])
        mul = nt.nodes.new("ShaderNodeMix")
        mul.data_type = "RGBA"
        mul.blend_type = "MULTIPLY"
        mul.inputs["Factor"].default_value = 1.0
        L.new(out, mul.inputs["A"])
        L.new(brick.outputs["Color"], mul.inputs["B"])
        out = mul.outputs["Result"]
    L.new(out, p.inputs["Base Color"])
    MATS[name] = m
    return m


def tabby(name: str, base, stripe):
    """Orange tabby fur: wave bands warped by noise (object space), mixed over the base colour."""
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    p = _principled(m)
    p.inputs["Roughness"].default_value = 0.95
    nt = m.node_tree
    L = nt.links
    coord = nt.nodes.new("ShaderNodeTexCoord")
    wave = nt.nodes.new("ShaderNodeTexWave")
    wave.wave_type = "BANDS"
    wave.bands_direction = "Y"
    wave.inputs["Scale"].default_value = 22.0
    wave.inputs["Distortion"].default_value = 5.0
    wave.inputs["Detail"].default_value = 3.0
    L.new(coord.outputs["Object"], wave.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (*stripe, 1)
    ramp.color_ramp.elements[1].position = 0.6
    ramp.color_ramp.elements[1].color = (*base, 1)
    L.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    L.new(ramp.outputs["Color"], p.inputs["Base Color"])
    MATS[name] = m
    return m


# ------------------------------------------------------------------ objects


def _finish(ob, name: str, material, collection: str):
    ob.name = name
    ob.data.name = name
    if material is not None:
        ob.data.materials.clear()
        ob.data.materials.append(material)
    c = coll(collection)
    for uc in list(ob.users_collection):
        uc.objects.unlink(ob)
    c.objects.link(ob)
    return ob


def apply_all(ob) -> None:
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    for md in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def bevel(ob, width: float, segments: int = 2):
    md = ob.modifiers.new("bevel", "BEVEL")
    md.width = width
    md.segments = segments
    md.limit_method = "ANGLE"
    md.harden_normals = False
    return md


def box(name, size, loc, material=None, bev: float = 0.0, rot=(0, 0, 0), collection: str = "static", segs: int = 2):
    """Axis box of `size` (x, y, z) centred at `loc`."""
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bev > 0:
        bevel(ob, bev, segs)
    apply_all(ob)
    return _finish(ob, name, material, collection)


def cyl(name, r, depth, loc, material=None, rot=(0, 0, 0), verts: int = 32, bev: float = 0.0, collection: str = "static", r2=None, fill: str = "NGON"):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, location=loc, rotation=rot, vertices=verts, end_fill_type=fill)
    else:
        bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=depth, location=loc, rotation=rot, vertices=verts, end_fill_type=fill)
    ob = bpy.context.active_object
    if bev > 0:
        bevel(ob, bev, 2)
    apply_all(ob)
    smooth(ob)
    return _finish(ob, name, material, collection)


def sphere(name, r, loc, material=None, scale=(1, 1, 1), collection: str = "static", seg: int = 32):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=seg // 2)
    ob = bpy.context.active_object
    ob.scale = scale
    apply_all(ob)
    smooth(ob)
    return _finish(ob, name, material, collection)


def torus(name, R, r, loc, material=None, rot=(0, 0, 0), collection: str = "static", major: int = 32, minor: int = 12):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot, major_segments=major, minor_segments=minor)
    ob = bpy.context.active_object
    apply_all(ob)
    smooth(ob)
    return _finish(ob, name, material, collection)


def plane(name, w, h, loc, rot=(0, 0, 0), material=None, collection: str = "static"):
    """w along local x, h along local y."""
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.scale = (w, h, 1)
    apply_all(ob)
    return _finish(ob, name, material, collection)


def smooth(ob, angle: float = 40.0) -> None:
    """Shade smooth below `angle` degrees (Blender 4.1+ removed auto smooth; this bakes it into custom normals-free split)."""
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))


def join(name: str, objs, collection: str = "static"):
    objs = [o for o in objs if o is not None]
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    ob.data.name = name
    c = coll(collection)
    for uc in list(ob.users_collection):
        uc.objects.unlink(ob)
    c.objects.link(ob)
    return ob


def set_origin(ob, point) -> None:
    """Move the object's origin to `point` (world) without moving the mesh, so runtime animation pivots there."""
    p = Vector(point)
    ob.data.transform(Matrix.Translation(ob.location - p))
    ob.location = p


def bm_mesh(name: str, build, material=None, collection: str = "static"):
    """Build a mesh with bmesh: build(bm) adds geometry."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    build(bm)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return _finish(ob, name, material, collection)


def rot(x=0.0, y=0.0, z=0.0):
    return Euler((math.radians(x), math.radians(y), math.radians(z)))
