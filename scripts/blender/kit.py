"""Shared bits for the C6/C7/C8 levels (interview.py, prison.py): bake lights per group, markers, signage text, grimy paint."""

import math

import bpy
from lib import MATS as _LIBMATS
from lib import _finish, apply_all
from mathutils import Vector

LIGHTS: dict[str, list] = {"a": [], "b": [], "c": []}


def reset_lights() -> None:
    for k in LIGHTS:
        LIGHTS[k] = []


def _link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def area(group, name, size, loc, look, energy, color=(1, 1, 1), spread=None):
    d = bpy.data.lights.new(name, "AREA")
    d.shape = "RECTANGLE"
    d.size, d.size_y = size
    d.energy = energy
    d.color = color
    if spread is not None:
        d.spread = math.radians(spread)
    o = _link(bpy.data.objects.new(name, d))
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
    o = _link(bpy.data.objects.new(name, d))
    o.location = loc
    LIGHTS[group].append(o)
    return o


def spot(group, name, loc, look, energy, angle=60.0, blend=0.3, radius=0.05, color=(1, 1, 1)):
    d = bpy.data.lights.new(name, "SPOT")
    d.energy = energy
    d.spot_size = math.radians(angle)
    d.spot_blend = blend
    d.shadow_soft_size = radius
    d.color = color
    o = _link(bpy.data.objects.new(name, d))
    o.location = loc
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y")
    LIGHTS[group].append(o)
    return o


def marker(name, loc, yaw=0.0):
    """Empty in `markers`. yaw (degrees, Blender, around z) points the empty's +X: that is the facing direction at runtime."""
    from lib import coll

    o = bpy.data.objects.new(name, None)
    o.empty_display_type = "ARROWS"
    o.location = loc
    o.rotation_euler = (0, 0, math.radians(yaw))
    coll("markers").objects.link(o)
    return o


def face_rot(phi):
    """Rotation that turns a +Z-facing plane/text so its front faces the horizontal direction `phi` (degrees), upright."""
    return (math.radians(90), 0, math.radians(phi + 90))


def text(name, s, loc, size, phi, material, collection="static", align="CENTER", spacing=1.0, bold=False):
    """Flat signage lettering (Blender's built-in font), converted to mesh, front facing direction `phi`."""
    bpy.ops.object.text_add(location=loc, rotation=face_rot(phi))
    ob = bpy.context.active_object
    ob.data.body = s
    ob.data.size = size
    ob.data.align_x = align
    ob.data.align_y = "CENTER"
    ob.data.resolution_u = 2
    ob.data.space_character = spacing
    if bold:
        ob.data.offset = size * 0.025
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.active_object
    apply_all(ob)
    return _finish(ob, name, material, collection)


def paint(name, color, rough=0.85, noise=0.3, noise_scale=6.0, grime=0.35, grime_h=0.5, tier=0.0, streak=0.0, metal=0.0):
    """Painted / concrete surface with mottling, a darker scuffed band near each floor (world z, repeating every
    `tier` metres if set) and optional vertical drip streaks. All procedural, baked into the albedo atlas."""
    if name in _LIBMATS:
        return _LIBMATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    L = nt.links
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    base = (*color, 1.0)
    dark = (color[0] * 0.5, color[1] * 0.48, color[2] * 0.45, 1.0)
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = noise_scale
    nz.inputs["Detail"].default_value = 8.0
    nz.inputs["Roughness"].default_value = 0.6
    L.new(geo.outputs["Position"], nz.inputs["Vector"])
    f = nt.nodes.new("ShaderNodeMath")
    f.operation = "MULTIPLY"
    f.inputs[1].default_value = noise
    L.new(nz.outputs["Fac"], f.inputs[0])
    out = f.outputs[0]
    if grime > 0:
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        L.new(geo.outputs["Position"], sep.inputs["Vector"])
        z = sep.outputs["Z"]
        if tier > 0:
            md = nt.nodes.new("ShaderNodeMath")
            md.operation = "FLOORED_MODULO"
            md.inputs[1].default_value = tier
            L.new(z, md.inputs[0])
            z = md.outputs[0]
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.0
        mr.inputs["From Max"].default_value = grime_h
        mr.inputs["To Min"].default_value = grime
        mr.inputs["To Max"].default_value = 0.0
        L.new(z, mr.inputs["Value"])
        # break the band up with a second, coarser noise
        n2 = nt.nodes.new("ShaderNodeTexNoise")
        n2.inputs["Scale"].default_value = 3.0
        L.new(geo.outputs["Position"], n2.inputs["Vector"])
        mul = nt.nodes.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        L.new(mr.outputs["Result"], mul.inputs[0])
        L.new(n2.outputs["Fac"], mul.inputs[1])
        add = nt.nodes.new("ShaderNodeMath")
        add.operation = "ADD"
        add.use_clamp = True
        L.new(out, add.inputs[0])
        L.new(mul.outputs[0], add.inputs[1])
        out = add.outputs[0]
    if streak > 0:
        mp = nt.nodes.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value = (9.0, 9.0, 0.35)
        L.new(geo.outputs["Position"], mp.inputs["Vector"])
        n3 = nt.nodes.new("ShaderNodeTexNoise")
        n3.inputs["Scale"].default_value = 2.0
        n3.inputs["Detail"].default_value = 3.0
        L.new(mp.outputs["Vector"], n3.inputs["Vector"])
        mr3 = nt.nodes.new("ShaderNodeMapRange")
        mr3.inputs["From Min"].default_value = 0.55
        mr3.inputs["From Max"].default_value = 0.75
        mr3.inputs["To Min"].default_value = 0.0
        mr3.inputs["To Max"].default_value = streak
        L.new(n3.outputs["Fac"], mr3.inputs["Value"])
        add = nt.nodes.new("ShaderNodeMath")
        add.operation = "ADD"
        add.use_clamp = True
        L.new(out, add.inputs[0])
        L.new(mr3.outputs["Result"], add.inputs[1])
        out = add.outputs[0]
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = base
    mix.inputs["B"].default_value = dark
    L.new(out, mix.inputs["Factor"])
    L.new(mix.outputs["Result"], p.inputs["Base Color"])
    _LIBMATS[name] = m
    return m


def tiles(name, c1, c2, size=0.3, mortar=(0.2, 0.2, 0.2), mortar_w=0.004, noise=0.25, rough=0.6, axis="z"):
    """Square tiles / vinyl squares on a floor (axis z) or wall (axis x / y): a checker-free grid with per-tile tint."""
    if name in _LIBMATS:
        return _LIBMATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    L = nt.links
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Roughness"].default_value = rough
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    mp = nt.nodes.new("ShaderNodeMapping")
    if axis == "x":
        mp.inputs["Rotation"].default_value = (0, math.radians(90), 0)
    elif axis == "y":
        mp.inputs["Rotation"].default_value = (math.radians(90), 0, 0)
    L.new(geo.outputs["Position"], mp.inputs["Vector"])
    br = nt.nodes.new("ShaderNodeTexBrick")
    br.offset = 0.0
    br.inputs["Scale"].default_value = 1.0
    br.inputs["Brick Width"].default_value = size
    br.inputs["Row Height"].default_value = size
    br.inputs["Mortar Size"].default_value = mortar_w
    br.inputs["Bias"].default_value = 0.0
    br.inputs["Color1"].default_value = (*c1, 1)
    br.inputs["Color2"].default_value = (*c2, 1)
    br.inputs["Mortar"].default_value = (*mortar, 1)
    L.new(mp.outputs["Vector"], br.inputs["Vector"])
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 18.0
    nz.inputs["Detail"].default_value = 8.0
    L.new(geo.outputs["Position"], nz.inputs["Vector"])
    f = nt.nodes.new("ShaderNodeMath")
    f.operation = "MULTIPLY"
    f.inputs[1].default_value = noise
    L.new(nz.outputs["Fac"], f.inputs[0])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    L.new(f.outputs[0], mix.inputs["Factor"])
    L.new(br.outputs["Color"], mix.inputs["A"])
    mix.inputs["B"].default_value = (0.45, 0.43, 0.4, 1)
    L.new(mix.outputs["Result"], p.inputs["Base Color"])
    _LIBMATS[name] = m
    return m


def stripes(name, colors, width=0.03, axis="x", rough=0.7):
    """Book spines / slats: bands of random colours from `colors` along `axis` (world)."""
    if name in _LIBMATS:
        return _LIBMATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    L = nt.links
    p = nt.nodes.get("Principled BSDF")
    p.inputs["Roughness"].default_value = rough
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    L.new(geo.outputs["Position"], sep.inputs["Vector"])
    # x + y so shelves along either wall direction get bands
    add = nt.nodes.new("ShaderNodeMath")
    add.operation = "ADD"
    L.new(sep.outputs["X"], add.inputs[0])
    L.new(sep.outputs["Y"], add.inputs[1])
    dv = nt.nodes.new("ShaderNodeMath")
    dv.operation = "DIVIDE"
    dv.inputs[1].default_value = width
    L.new(add.outputs[0], dv.inputs[0])
    fl = nt.nodes.new("ShaderNodeMath")
    fl.operation = "FLOOR"
    L.new(dv.outputs[0], fl.inputs[0])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    L.new(fl.outputs[0], comb.inputs["X"])
    L.new(sep.outputs["Z"], comb.inputs["Y"])
    wn = nt.nodes.new("ShaderNodeTexWhiteNoise")
    wn.noise_dimensions = "2D"
    rnd = nt.nodes.new("ShaderNodeMath")
    rnd.operation = "SNAP"
    rnd.inputs[1].default_value = 0.9
    L.new(sep.outputs["Z"], rnd.inputs[0])
    comb2 = nt.nodes.new("ShaderNodeCombineXYZ")
    L.new(fl.outputs[0], comb2.inputs["X"])
    L.new(rnd.outputs[0], comb2.inputs["Y"])
    L.new(comb2.outputs["Vector"], wn.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    els = ramp.color_ramp.elements
    els[0].position = 0.0
    els[0].color = (*colors[0], 1)
    els[1].position = 1.0 / len(colors)
    els[1].color = (*colors[1], 1)
    for i, c in enumerate(colors[2:], start=2):
        e = els.new(i / len(colors))
        e.color = (*c, 1)
    L.new(wn.outputs["Value"], ramp.inputs["Fac"])
    L.new(ramp.outputs["Color"], p.inputs["Base Color"])
    _LIBMATS[name] = m
    return m


def clear_glass(name, tint=(0.8, 0.9, 0.9)):
    """Bake-time glass: light passes (wired-glass windows, slits). The exporter swaps it for a plain material."""
    if name in _LIBMATS:
        return _LIBMATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        if n.type == "BSDF_PRINCIPLED":
            nt.nodes.remove(n)
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    tr.inputs["Color"].default_value = (*tint, 1)
    out = nt.nodes.get("Material Output")
    nt.links.new(tr.outputs["BSDF"], out.inputs["Surface"])
    _LIBMATS[name] = m
    return m


def rod(name, p0, p1, r, material, verts=10, collection="static", r2=None):
    """Cylinder from p0 to p1."""
    from lib import cyl

    a, b = Vector(p0), Vector(p1)
    d = b - a
    q = d.normalized().to_track_quat("Z", "Y")
    ob = cyl(name, r, d.length, tuple((a + b) / 2), material, rot=q.to_euler(), verts=verts, collection=collection, r2=r2)
    return ob
