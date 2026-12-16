"""
Re-skin Quaternius' CC0 "Ultimate Animated Character Pack" people onto the HYPEBREAK rig (scripts/blender/people.py).

The source glbs (Worker, Business Man, Casual) share one 62-bone rig in a T-pose. For each one we drop its
animations, pose its arms into our A-pose, bake that pose into the mesh, scale it to 1.78 m, fold its weights onto
our 23 bones (fingers into the hand, chest into spine1, ...), turn its flat materials into face-corner colours
(recoloured per role) and hand it back as one mesh. Our skeleton is measured from the same baked pose, so the
clips authored in people.py fit these bodies.

Sources and licence: public/3d/people/LICENSE.md.
"""

import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

import people as P

V = Vector
SCALE = 0.96  # the pack's people are ~1.86 m to the top of the hair

# file stem -> where scripts/build-people.sh downloads it from (poly.pizza mirrors of the Quaternius pack)
SOURCES = {
    "worker": "https://static.poly.pizza/3a5f3056-ffe6-42eb-bd52-122afcbd22b2.glb",
    "suit": "https://static.poly.pizza/e599abbe-7d73-488c-9d7e-3ead281e705c.glb",
    "casual": "https://static.poly.pizza/90a9e2d4-053f-42f1-99a2-8f5e1180ea7f.glb",
}

# their bone (without .L/.R) -> ours
BONE_MAP = {
    "Root": "hips", "Body": "hips", "Hips": "hips", "Abdomen": "spine", "Torso": "spine1", "Chest": "spine1",
    "Neck": "neck", "Head": "head", "Shoulder": "shoulder", "UpperArm": "upperarm", "LowerArm": "forearm",
    "Wrist": "hand", "UpperLeg": "thigh", "LowerLeg": "shin", "Foot": "foot",
}
FINGERS = ("Thumb", "Index", "Middle", "Ring", "Pinky")


def our_bone(name: str) -> str | None:
    base, _, side = name.partition(".")
    if base.rstrip("0123456789") in FINGERS:
        return f"hand_{side}"
    b = BONE_MAP.get(base)
    if b is None:
        return None
    return f"{b}_{side}" if side else b


def srgb_lin(h: str) -> np.ndarray:
    return np.array(P.srgb(h), dtype=np.float32)


# ------------------------------------------------------------------ import + pose


class Source:
    def __init__(self, path: str):
        # keep this file's material names as authored: park earlier imports' names out of the way first
        for m in bpy.data.materials:
            if m.name != "people" and not m.name.startswith("~"):
                m.name = "~" + m.name
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=path)
        self.objs = [o for o in bpy.data.objects if o not in before]
        self.arm = next(o for o in self.objs if o.type == "ARMATURE")
        self.meshes = [o for o in self.objs if o.type == "MESH" and o.vertex_groups]
        arm = self.arm
        if arm.animation_data:
            arm.animation_data.action = None
            for t in list(arm.animation_data.nla_tracks):
                arm.animation_data.nla_tracks.remove(t)
        for pb in arm.pose.bones:
            pb.location = (0, 0, 0)
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.rotation_euler = (0, 0, 0)
            pb.scale = (1, 1, 1)
        bpy.context.view_layer.update()

    def rest_head(self, b: str) -> Vector:
        return self.arm.matrix_world @ self.arm.data.bones[b].head_local

    def empty(self, name: str) -> Vector:
        return next(o for o in self.objs if o.name.startswith(name)).matrix_world.translation.copy()

    def curl(self, s: str, deg: float, thumb: float):
        """close the fingers of one hand towards the palm (palm faces -Z in the T-pose)"""
        arm = self.arm
        mw = arm.matrix_world
        down = V((0, 0, -1))
        for f, n, amt in [(f, 4, deg) for f in ("Index", "Middle", "Ring", "Pinky")] + [("Thumb", 3, thumb)]:
            names = [f"{f}{k}.{s}" for k in range(1, n + 1)]
            heads = [self.rest_head(b) for b in names]
            d = (heads[-1] - heads[1]).normalized()
            axis = d.cross(down).normalized()
            pos = heads[1]
            acc = Quaternion()
            for k in range(1, n):
                q = Quaternion(axis, math.radians(amt * k))
                rest_w = mw @ arm.data.bones[names[k]].matrix_local
                M = Matrix.Translation(pos) @ q.to_matrix().to_4x4() @ Matrix.Translation(-heads[k]) @ rest_w
                arm.pose.bones[names[k]].matrix = mw.inverted() @ M
                bpy.context.view_layer.update()
                if k + 1 < n:
                    pos = pos + q @ (heads[k + 1] - heads[k])
                acc = q
            _ = acc

    def pose_arms(self):
        """swing the T-pose arms down into people.py's A-pose directions"""
        arm = self.arm
        mw = arm.matrix_world
        for s in ("L", "R"):
            chain = [f"UpperArm.{s}", f"LowerArm.{s}", f"Wrist.{s}"]
            heads = [self.rest_head(b) for b in chain] + [self.rest_head(f"Middle4.{s}")]
            want = [P.mx(P._d1, s), P.mx(P._d2, s), P.mx(P._d3, s)]
            pos = heads[0]
            for i, b in enumerate(chain):
                rest_dir = heads[i + 1] - heads[i]
                q = rest_dir.rotation_difference(want[i])
                rest_w = mw @ arm.data.bones[b].matrix_local
                M = Matrix.Translation(pos) @ q.to_matrix().to_4x4() @ Matrix.Translation(-heads[i]) @ rest_w
                arm.pose.bones[b].matrix = mw.inverted() @ M
                bpy.context.view_layer.update()
                pos = pos + q @ rest_dir

    def joints(self) -> dict:
        """our joint positions (left side), measured from the posed source, scaled and centred"""
        arm, mw = self.arm, self.arm.matrix_world
        ph = {pb.name: mw @ pb.head for pb in arm.pose.bones}
        dy = -ph["Hips"].y
        f = lambda v: V((v.x * SCALE, (v.y + dy) * SCALE, v.z * SCALE))  # noqa: E731
        spine = {"hips": f(ph["Hips"]), "spine": f(ph["Abdomen"]), "spine1": f(ph["Torso"]), "neck": f(ph["Neck"]), "head": f(ph["Head"])}
        for k in spine:
            spine[k].x = 0.0
        spine["top"] = V((0, spine["head"].y, 1.76))
        # the rig's foot bone is an IK handle on the floor under the ankle; the ankle joint sits above it
        fh = f(ph["Foot.L"])
        an = V((fh.x, fh.y, 0.085))
        hip, kn = f(ph["UpperLeg.L"]), f(ph["LowerLeg.L"])
        # the foot from the shoe mesh: heel = back, toe = front, ball ~30 % back from the toe
        feet = next(o for o in self.meshes if o.name.endswith("_Feet"))
        co = np.array([(feet.matrix_world @ v.co)[:] for v in feet.data.vertices])
        co = co[co[:, 0] > 0]
        toe_y, heel_y = (co[:, 1].min() + dy) * SCALE, (co[:, 1].max() + dy) * SCALE
        ball = V((an.x, toe_y + 0.3 * (heel_y - toe_y), 0.025))
        wr = f(ph["Wrist.L"])
        tip = f(ph["Middle4.L"])
        return dict(
            spine=spine, clav=f(ph["Shoulder.L"]), sh=f(ph["UpperArm.L"]), el=f(ph["LowerArm.L"]), wr=wr,
            ht=wr + P._d3 * ((tip - wr).length + 0.02), hip=hip, kn=kn, an=an, ball=ball,
            toe=V((an.x, toe_y + 0.012, 0.02)), heel=V((an.x, heel_y - 0.012, 0.0)), dy=dy,
        )

    def remove(self):
        for o in self.objs:
            bpy.data.objects.remove(o, do_unlink=True)


# ------------------------------------------------------------------ bake one character


def corner_colours(ob, recolour: dict) -> np.ndarray:
    """linear RGB per loop from the source materials; recolour maps material name (or 'Part/material') to sRGB hex"""
    me = ob.data
    part = ob.name.split("_")[-1]
    attr = me.color_attributes.get("Color")
    vc = None
    if attr is not None and attr.domain == "CORNER":
        vc = np.zeros(len(me.loops) * 4, dtype=np.float32)
        attr.data.foreach_get("color", vc)
        vc = vc.reshape(-1, 4)[:, :3]
    out = np.zeros((len(me.loops), 3), dtype=np.float32)
    for mi, m in enumerate(me.materials):
        nt = m.node_tree
        bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        base = np.array(bsdf.inputs["Base Color"].default_value[:3], dtype=np.float32)
        mult = None
        link = next((l for l in nt.links if l.to_socket == bsdf.inputs["Base Color"]), None)  # noqa: E741
        if link and link.from_node.type == "MIX":
            mix = link.from_node
            b = next(i for i in mix.inputs if i.identifier == "B_Color")
            base = np.array(b.default_value[:3], dtype=np.float32)
            mult = vc  # Quaternius multiplies a baked vertex shade by a flat colour
        key = f"{part}/{m.name}" if f"{part}/{m.name}" in recolour else m.name
        if key in recolour:
            base = srgb_lin(recolour[key])
        loops = [li for p in me.polygons if p.material_index == mi for li in p.loop_indices]
        if not loops:
            continue
        li = np.array(loops)
        if mult is None:
            out[li] = base
        else:
            # the baked shade varies per corner; average it per vertex so the colour doesn't split every vertex
            lv = np.array([me.loops[k].vertex_index for k in loops])
            acc = np.zeros((len(me.vertices), 3), dtype=np.float32)
            cnt = np.zeros(len(me.vertices), dtype=np.float32)
            np.add.at(acc, lv, mult[li])
            np.add.at(cnt, lv, 1)
            out[li] = acc[lv] / cnt[lv, None] * base
    return out


TRIS = 3900  # per character


def decimate(ob, ratio: float):
    """quadric collapse that leaves material borders and small features (eyes, brows, tie) alone"""
    if ratio >= 0.999:
        return
    me = ob.data
    small = {i for i, m in enumerate(me.materials) if m.name.split(".")[0] in ("Eye", "Eyebrows", "Moustache", "Tie", "Skin_Darker")}
    vmat: dict[int, set] = {}
    for p in me.polygons:
        for v in p.vertices:
            vmat.setdefault(v, set()).add(p.material_index)
    keep = [v for v, ms in vmat.items() if len(ms) > 1 or ms & small]
    g = ob.vertex_groups.new(name="_keep")
    g.add(keep, 1.0, "REPLACE")
    md = ob.modifiers.new("dec", "DECIMATE")
    md.decimate_type = "COLLAPSE"
    md.ratio = ratio
    md.use_symmetry = True
    md.symmetry_axis = "X"
    md.vertex_group = "_keep"
    md.invert_vertex_group = True
    md.vertex_group_factor = 1000.0
    dg = bpy.context.evaluated_depsgraph_get()
    new = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear()
    old = ob.data
    ob.data = new
    bpy.data.meshes.remove(old)
    ob.vertex_groups.remove(ob.vertex_groups["_keep"])


def build(src: Source, kind: str, recolour: dict, mat, j: dict, extras=()) -> bpy.types.Object:
    dg = bpy.context.evaluated_depsgraph_get()
    tri = {o.name.split("_")[-1]: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in src.meshes}
    total = sum(tri.values())
    # the head keeps more of its detail than the clothes
    head_r = min(1.0, max(0.6, TRIS * 0.4 / max(tri.get("Head", 1), 1)))
    rest_r = min(1.0, max(0.3, (TRIS - tri.get("Head", 0) * head_r) / max(total - tri.get("Head", 0), 1)))
    ratios = {k: (head_r if k == "Head" else rest_r) for k in tri}
    bi = {b: i for i, b in enumerate(P.DEFORM)}
    parts = []
    for ob in src.meshes:
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        me.transform(ob.matrix_world)
        me.transform(Matrix.Diagonal((SCALE, SCALE, SCALE, 1.0)) @ Matrix.Translation((0, j["dy"], 0)))
        if police_cap in extras and ob.name.endswith("_Head"):
            # the cap replaces the hair on top of the head
            bm = bmesh.new()
            bm.from_mesh(me)
            mats = [m.name for m in me.materials]
            cut = j["hair_z0"] + 0.004
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if mats[f.material_index].startswith("Hair") and f.calc_center_median().z > cut], context="FACES")
            bm.to_mesh(me)
            bm.free()
        no = bpy.data.objects.new(f"{kind}_{ob.name.split('_')[-1]}", me)
        bpy.context.scene.collection.objects.link(no)
        while me.uv_layers:
            me.uv_layers.remove(me.uv_layers[0])
        # glTF import leaves every hard edge as split vertices; weld them so the decimator sees one surface
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
        bm.to_mesh(me)
        bm.free()
        decimate(no, ratios[no.name.split("_")[-1]])
        me = no.data
        # drop the source's custom split normals (after decimation they split almost every corner): smooth, with
        # hard edges only where the surface really folds
        if me.has_custom_normals:
            with bpy.context.temp_override(object=no, active_object=no):
                bpy.ops.mesh.customdata_custom_splitnormals_clear()
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(50))
        cols = corner_colours(no, recolour)
        # weights: fold the source groups onto ours
        names = [g.name for g in ob.vertex_groups]
        W = np.zeros((len(me.vertices), len(P.DEFORM)))
        for v in me.vertices:
            for g in v.groups:
                ours = our_bone(names[g.group]) if g.group < len(names) else None
                if ours is not None and g.weight > 0:
                    W[v.index, bi[ours]] += g.weight
        co = np.array([v.co[:] for v in me.vertices])
        # toes: the front of the shoe bends with the toe bone
        for s, sx in (("L", 1), ("R", -1)):
            fi, ti = bi[f"foot_{s}"], bi[f"toe_{s}"]
            side = co[:, 0] * sx > 0
            t = np.clip((j["ball"].y - co[:, 1]) / 0.03, 0, 1) * side * (co[:, 2] < 0.12)
            moved = W[:, fi] * t
            W[:, fi] -= moved
            W[:, ti] += moved
        empty = W.sum(1) < 1e-6
        W[empty, bi["hips"]] = 1.0
        idx = np.argsort(-W, axis=1)
        rows = np.arange(len(W))[:, None]
        W2 = np.zeros_like(W)
        W2[rows, idx[:, :4]] = W[rows, idx[:, :4]]
        W2 /= W2.sum(1, keepdims=True)
        W2[W2 < 0.02] = 0
        W2 /= W2.sum(1, keepdims=True)
        no.vertex_groups.clear()
        for b, i in bi.items():
            nz = np.nonzero(W2[:, i])[0]
            if len(nz):
                vg = no.vertex_groups.new(name=b)
                for k in nz:
                    vg.add([int(k)], float(W2[k, i]), "REPLACE")
        # one shared vertex-colour material
        for a in list(me.color_attributes):
            me.color_attributes.remove(a)
        ca = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
        ca.data.foreach_set("color", np.hstack([cols, np.ones((len(cols), 1), dtype=np.float32)]).ravel())
        me.materials.clear()
        me.materials.append(mat)
        for p in me.polygons:
            p.material_index = 0
        parts.append(no)
    for e in extras:
        parts.append(e(kind, mat, j))
    bpy.ops.object.select_all(action="DESELECT")
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = kind
    ob.data.name = kind
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.validate(clean_customdata=False)
    return ob


def police_cap(kind, mat, j):
    """people.py's peaked work cap, stretched over the measured hair and coloured as a patrol cap"""
    acc = P.cap_work("cap")
    me = bpy.data.meshes.new(f"{kind}_cap")
    bm = bmesh.new()
    acc.build(bm)
    # cap_work fits a crown centred at (0, 0.008, 1.684) with semi-axes 0.097 / 0.111 / 0.09
    # the hair under the crown is cut away in build(), so fit the skull (+ a little for the cut hair line)
    hx = j["skull_hx"] + 0.014
    hy = (j["skull_y1"] - j["skull_y0"]) / 2 + 0.014
    cy = (j["skull_y1"] + j["skull_y0"]) / 2
    zb, zt = j["hair_z0"], j["skull_top"] + 0.02
    sx, sy, sz = hx / 0.097, hy / 0.111, (zt - zb) / 0.09
    for v in bm.verts:
        v.co = V((v.co.x * sx, (v.co.y - 0.008) * sy + cy, (v.co.z - 1.684) * sz + zb))
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(me.name, me)
    bpy.context.scene.collection.objects.link(ob)
    navy, band, peak = srgb_lin("#1f2c48"), srgb_lin("#d6dae0"), srgb_lin("#0f1114")
    cols = np.zeros((len(me.loops), 4), dtype=np.float32)
    for p in me.polygons:
        c = p.center
        if abs(p.normal.z) > 0.6 and c.z < zb + 0.03 and c.y < cy - 0.5 * hy:
            col = peak
        elif c.z < zb + 0.022:
            col = band
        else:
            col = navy
        for li in p.loop_indices:
            cols[li] = (*col, 1.0)
    ca = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    ca.data.foreach_set("color", cols.ravel())
    me.materials.append(mat)
    vg = ob.vertex_groups.new(name="head")
    vg.add(list(range(len(me.vertices))), 1.0, "REPLACE")
    return ob


def measure_head(src: Source, j: dict):
    """head top and the hair volume above the brows (for fitting a cap)"""
    head = next(o for o in src.meshes if o.name.endswith("_Head"))
    me = head.data
    names = [m.name for m in me.materials]
    co = np.array([(head.matrix_world @ v.co)[:] for v in me.vertices])
    co[:, 1] += j["dy"]
    co *= SCALE
    j["head_top"] = float(co[:, 2].max())
    eye = [i for i, n in enumerate(names) if n.startswith("Eye") and not n.startswith("Eyebrow")]
    brow = [i for i, n in enumerate(names) if n.startswith("Eyebrows")]
    ez = max(co[[vi for p in me.polygons if p.material_index in brow for vi in p.vertices], 2]) if brow else j["head_top"] - 0.1
    _ = eye
    z0 = float(ez + 0.012)
    up = co[co[:, 2] > z0]
    j["hair_z0"] = z0
    j["hair_hx"] = float(np.percentile(np.abs(up[:, 0]), 99))
    y0, y1 = np.percentile(up[:, 1], 1), np.percentile(up[:, 1], 97)
    j["hair_hy"] = float((y1 - y0) / 2)
    j["hair_cy"] = float((y1 + y0) / 2)
    skin = [i for i, n in enumerate(names) if n == "Skin"]
    sv = np.array(sorted({vi for p in me.polygons if p.material_index in skin for vi in p.vertices}))
    sk = co[sv]
    sk = sk[sk[:, 2] > z0]
    if len(sk) < 8:  # helmet / hair cover the whole skull: fall back to the hair volume
        sk = up
    j["skull_hx"] = float(np.abs(sk[:, 0]).max())
    j["skull_y0"], j["skull_y1"] = float(sk[:, 1].min()), float(sk[:, 1].max())
    j["skull_top"] = float(sk[:, 2].max())


# ------------------------------------------------------------------ the cast

SKIN = {"a": "#c99a7c", "b": "#9c6b50", "c": "#e0b598", "d": "#7a4e3a"}

CAST = {
    # night-shift cleaner: the worker in a dark work vest and trousers; hi-vis stripes kept as reflective grey
    "cleaner": ("worker", {
        "Worker_Vest": "#2c3742", "Worker_Yellow": "#a6aeb0", "Head/Worker_Yellow": "#28323d", "LightBrown": "#454b52",
        "Brown": "#303b47", "Brown2": "#28313b", "Moustache": "#2a211b",
    }, ()),
    # the lookout: black tee, dark jeans, dark sneakers
    "lookout": ("casual", {
        "LightBrown": "#202326", "White": "#cfcfcf", "LightBlue": "#2c3b55", "Red_Dark": "#2b2b2e", "Skin": SKIN["b"], "Skin_Darker": "#3a2a22", "Hair": "#16120f",
    }, ()),
    # patrol officer: navy shirt and trousers, black shoes, peaked cap
    "cop": ("casual", {
        "LightBrown": "#2b3854", "White": "#141518", "LightBlue": "#1d2333", "Red_Dark": "#111214", "Skin": SKIN["c"], "Skin_Darker": SKIN["c"], "Hair": "#2a2019",
    }, (police_cap,)),
    # building security: black suit, white shirt, black tie
    "guard": ("suit", {
        "Suit": "#1c1e22", "Suit.001": "#1c1e22", "Tie": "#0e0f11", "Skin": SKIN["d"], "Hair": "#121010",
    }, ()),
    # office worker: grey suit, pale shirt, red tie
    "office": ("suit", {
        "Suit": "#454952", "Suit.001": "#4d525c", "Tie": "#7a2e2e", "White": "#dfe5ec", "Skin": SKIN["c"], "Hair": "#3b2b20",
    }, ()),
}


def build_cast(src_dir: str, mat) -> tuple[list, dict]:
    """returns (meshes, joints) and leaves people.py's skeleton set to the measured joints"""
    cache: dict[str, Source] = {}
    j = None
    out = []
    for kind, (stem, recolour, extras) in CAST.items():
        if stem not in cache:
            src = Source(os.path.join(src_dir, f"{stem}.glb"))
            src.curl("R", 62, 25)  # a fist for the torch / phone
            src.curl("L", 18, 8)  # relaxed
            src.pose_arms()
            cache[stem] = src
            if j is None:
                j = src.joints()
                measure_head(src, j)
                P.set_skeleton(j)
        src = cache[stem]
        jj = dict(j)
        measure_head(src, jj)
        jj["dy"] = src.joints()["dy"]
        out.append(build(src, kind, recolour, mat, jj, extras))
    for s in cache.values():
        s.remove()
    for m in list(bpy.data.meshes):
        if m.users == 0:
            bpy.data.meshes.remove(m)
    return out, j
