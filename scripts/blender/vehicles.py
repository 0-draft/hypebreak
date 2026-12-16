"""
Model the C3 vehicles from code and export one glb (Blender 5.x, headless):

  blender -b --factory-startup --python scripts/blender/vehicles.py -- <outdir> [preview_dir]

Writes <outdir>/vehicles.glb with separate root nodes:
  kei_body (+ kei_headlights, kei_taillights, kei_brakelights, kei_steering, kei_phone, kei_wheel_fl/fr/rl/rr empties)
  kei_wheel
  sedan_body (+ sedan_headlights, sedan_taillights, sedan_brakelights, sedan_wheel_fl/fr/rl/rr empties)
  sedan_wheel
  police_car (+ police_lightbar_red, police_lightbar_blue, police_headlights, police_taillights, police_brakelights,
              police_wheel_fl/fr/rl/rr empties: place sedan_wheel copies there)
  barrier (+ barrier_lamp), cone

Blender axes: +Y forward, +Z up, +X right (driver's right). After the Y-up glTF export that is three's
-Z forward, +Y up, +X right. Every root sits at the origin; car origins are the chassis centre at axle
height, so the ground is at -wheel radius. Wheels face their outer side to +X (rotate the left ones by pi).
If a preview_dir is given, Eevee renders of every model are written there.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bmesh  # noqa: E402
import bpy  # noqa: E402
import lib  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = argv[0] if argv else os.path.join(os.environ.get("TMPDIR", "/tmp"), "hypebreak-vehicles")
PREVIEW = argv[1] if len(argv) > 1 else None
os.makedirs(OUT, exist_ok=True)

lib.reset()
R = math.radians


# ------------------------------------------------------------------ materials


def pmat(name, color, rough=0.5, metal=0.0, emit=None, alpha=1.0, coat=0.0):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1.0)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    if emit is not None:
        p.inputs["Emission Color"].default_value = (*emit, 1.0)
        p.inputs["Emission Strength"].default_value = 1.0
    if coat > 0:
        p.inputs["Coat Weight"].default_value = coat
        p.inputs["Coat Roughness"].default_value = 0.04
    if alpha < 1.0:
        p.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    m.use_backface_culling = False
    m.diffuse_color = (*color, alpha)
    return m


M = {
    "kei_paint": lambda: pmat("kei_paint", (0.82, 0.83, 0.82), 0.28, 0.0, coat=0.8),
    "sedan_paint": lambda: pmat("sedan_paint", (0.012, 0.012, 0.014), 0.22, 0.55, coat=1.0),
    "police_white": lambda: pmat("police_white", (0.85, 0.86, 0.86), 0.3, 0.0, coat=0.6),
    "police_black": lambda: pmat("police_black", (0.012, 0.012, 0.014), 0.25, 0.4, coat=0.8),
    "glass": lambda: pmat("glass", (0.01, 0.012, 0.016), 0.04, 0.0, alpha=0.68),
    "glass_tint": lambda: pmat("glass_tint", (0.004, 0.005, 0.006), 0.04, 0.0, alpha=0.88),
    "trim": lambda: pmat("trim_gloss_black", (0.015, 0.015, 0.016), 0.18),
    "plastic": lambda: pmat("plastic_black", (0.03, 0.03, 0.03), 0.7),
    "seam": lambda: pmat("panel_seam", (0.004, 0.004, 0.004), 0.95),
    "under": lambda: pmat("underbody", (0.02, 0.02, 0.022), 0.95),
    "chrome": lambda: pmat("chrome", (0.92, 0.92, 0.92), 0.07, 1.0),
    "fabric": lambda: pmat("seat_fabric", (0.045, 0.045, 0.05), 0.95),
    "dash": lambda: pmat("dash_plastic", (0.035, 0.035, 0.037), 0.75),
    "liner": lambda: pmat("headliner", (0.32, 0.30, 0.28), 0.95),
    "plate_kei": lambda: pmat("plate_kei", (0.85, 0.66, 0.06), 0.45),
    "plate": lambda: pmat("plate_white", (0.85, 0.86, 0.84), 0.45),
    "amber": lambda: pmat("amber_lens", (0.9, 0.42, 0.04), 0.15),
    "reflector": lambda: pmat("reflector_red", (0.5, 0.02, 0.02), 0.2),
    "tyre": lambda: pmat("tyre", (0.025, 0.025, 0.027), 0.88),
    "tyre_wall": lambda: pmat("tyre_wall", (0.035, 0.035, 0.037), 0.75),
    "rim": lambda: pmat("rim_silver", (0.62, 0.63, 0.65), 0.28, 1.0),
    "rim_dark": lambda: pmat("rim_dark", (0.06, 0.06, 0.065), 0.35, 0.8),
    "brake": lambda: pmat("brake_disc", (0.25, 0.25, 0.25), 0.45, 1.0),
    "screen": lambda: pmat("kei_phone_screen", (0.02, 0.03, 0.04), 0.2, emit=(0.05, 0.08, 0.1)),
    "phone": lambda: pmat("phone_body", (0.02, 0.02, 0.02), 0.4),
    "barrier_yellow": lambda: pmat("barrier_yellow", (0.95, 0.72, 0.02), 0.5),
    "barrier_black": lambda: pmat("barrier_black", (0.02, 0.02, 0.02), 0.6),
    "cone_red": lambda: pmat("cone_red", (0.9, 0.12, 0.03), 0.55),
    "cone_white": lambda: pmat("cone_white", (0.9, 0.9, 0.88), 0.35),
    "galv": lambda: pmat("galvanised", (0.45, 0.46, 0.47), 0.5, 0.9),
}


def mt(key):
    return M[key]()


def light_mat(name, base, emit):
    return pmat(name, base, 0.12, 0.0, emit=emit)


# ------------------------------------------------------------------ helpers


def pchip(keys):
    """Monotone cubic through (x, y) keys; flat outside the range."""
    keys = sorted(keys)
    xs = [k[0] for k in keys]
    ys = [k[1] for k in keys]
    n = len(xs)
    h = [xs[i + 1] - xs[i] for i in range(n - 1)]
    d = [(ys[i + 1] - ys[i]) / h[i] for i in range(n - 1)]
    m = [0.0] * n
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, n - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])

    def f(x):
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        i = max(j for j in range(n - 1) if xs[j] <= x)
        t = (x - xs[i]) / h[i]
        t2, t3 = t * t, t * t * t
        return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1]

    return f


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mesh_ob(name, bm, mats, collection):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    for m in mats:
        me.materials.append(m)
    lib.coll(collection).objects.link(ob)
    return ob


def tag(ob, key):
    ob.data.materials.clear()
    ob.data.materials.append(mt(key) if isinstance(key, str) else key)
    return ob


def box(name, size, loc, key, bev=0.0, rot=(0, 0, 0), col="tmp", segs=2):
    ob = lib.box(name, size, loc, None, bev, rot, col, segs if bev >= 0.02 else 1)
    return tag(ob, key)


def cyl(name, r, depth, loc, key, rot=(0, 0, 0), verts=24, bev=0.0, col="tmp", r2=None):
    ob = lib.cyl(name, r, depth, loc, None, rot, verts, bev, col, r2)
    return tag(ob, key)


def lathe(name, prof, n, mat_of, mats, axis="X", col="tmp", caps=False):
    """Revolve (r, h) points around `axis`; mat_of(i) picks the material slot of segment i."""
    bm = bmesh.new()
    rings = []
    for k in range(n):
        a = 2 * math.pi * k / n
        c, s = math.cos(a), math.sin(a)
        ring = []
        for r, h in prof:
            ring.append(bm.verts.new((h, r * c, r * s) if axis == "X" else (r * c, r * s, h)))
        rings.append(ring)
    for k in range(n):
        A, B = rings[k], rings[(k + 1) % n]
        for i in range(len(prof) - 1):
            if prof[i][0] < 1e-6 and prof[i + 1][0] < 1e-6:
                continue
            f = bm.faces.new((A[i], B[i], B[i + 1], A[i + 1]))
            f.material_index = mat_of(i)
    if caps:
        for idx in (0, len(prof) - 1):
            if prof[idx][0] > 1e-6:
                f = bm.faces.new([rings[k][idx] for k in range(n)])
                f.material_index = mat_of(min(idx, len(prof) - 2))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.normal_update()
    ob = mesh_ob(name, bm, mats, col)
    lib.smooth(ob, 50)
    return ob


def join(name, objs, col):
    return lib.join(name, objs, col)


def parent(child, par):
    child.parent = par
    child.matrix_parent_inverse.identity()


def empty(name, loc, par, col):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.1
    e.location = loc
    lib.coll(col).objects.link(e)
    parent(e, par)
    return e


class Hit:
    """Ray casts against a body so details sit exactly on the surface."""

    def __init__(self, ob):
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bm.transform(ob.matrix_world)
        self.t = BVHTree.FromBMesh(bm)
        bm.free()

    def front(self, x, z):
        h = self.t.ray_cast(Vector((x, 20, z)), Vector((0, -1, 0)))
        return h[0].y if h[0] else None

    def back(self, x, z):
        h = self.t.ray_cast(Vector((x, -20, z)), Vector((0, 1, 0)))
        return h[0].y if h[0] else None

    def top(self, x, y):
        h = self.t.ray_cast(Vector((x, y, 20)), Vector((0, 0, -1)))
        return h[0].z if h[0] else None

    def side(self, y, z):
        h = self.t.ray_cast(Vector((20, y, z)), Vector((-1, 0, 0)))
        return h[0].x if h[0] else None

    def normal_front(self, x, z):
        h = self.t.ray_cast(Vector((x, 20, z)), Vector((0, -1, 0)))
        return h[1]


def decal(name, hit, oy, sign, x0, x1, z0, z1, mat, wrap=0.0, nu=6, nv=3, offset=0.006, thick=0.025, col="tmp", taper=0.0):
    """A lamp lens that follows the body: rays fan out from (0, oy, z) over the x span (plus `wrap` degrees
    round the corner), each hit is pushed out along the surface normal, and the shell gets a thickness."""
    if x0 < 0:
        x0, x1, flip = -x1, -x0, -1
    else:
        flip = 1
    zm = (z0 + z1) / 2
    L = abs((hit.front(x0, zm) if sign > 0 else hit.back(x0, zm)) - oy)
    t0, t1 = math.atan2(x0, L), math.atan2(x1, L) + R(wrap)
    bm = bmesh.new()
    outer, inner = [], []
    for j in range(nv + 1):
        z = z0 + (z1 - z0) * j / nv
        ro, ri = [], []
        for i in range(nu + 1):
            th = t0 + (t1 - t0) * i / nu + R(taper) * (j / nv - 0.5) * (1 - i / nu)
            d = Vector((flip * math.sin(th), sign * math.cos(th), 0))
            loc, nrm, _, _ = hit.t.ray_cast(Vector((0, oy, z)), d)
            if loc is None:
                loc, nrm = Vector((0, oy, z)) + d * L, d
            if nrm.dot(d) < 0:
                nrm = -nrm
            ro.append(bm.verts.new(loc + nrm * offset))
            ri.append(bm.verts.new(loc - nrm * (thick - offset)))
        outer.append(ro)
        inner.append(ri)
    for j in range(nv):
        for i in range(nu):
            bm.faces.new((outer[j][i], outer[j][i + 1], outer[j + 1][i + 1], outer[j + 1][i]))
            bm.faces.new((inner[j][i], inner[j + 1][i], inner[j + 1][i + 1], inner[j][i + 1]))
    ring = [(0, i) for i in range(nu)] + [(j, nu) for j in range(nv)] + [(nv, i) for i in range(nu, 0, -1)] + [(j, 0) for j in range(nv, 0, -1)]
    for k in range(len(ring)):
        (a, b), (c, e) = ring[k], ring[(k + 1) % len(ring)]
        bm.faces.new((outer[a][b], inner[a][b], inner[c][e], outer[c][e]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_ob(name, bm, [mat], col)
    lib.smooth(ob, 45)
    return ob


# ------------------------------------------------------------------ body loft


def body_loft(name, P, col):
    """Loft a car shell along Y from cross sections. P holds the silhouette curves and the zone rules."""
    yF, yR = P["yF"], P["yR"]
    top = pchip(P["top"])
    belt_f = pchip(P["belt"])
    Wf = pchip(P["width"])
    Wr0 = P["roof_w"]
    F, Bs = P["floor"], P["sill"]
    lo = P.get("lo", False)

    def arch(y):
        z = Bs
        for yw, ra in P["wheels"]:
            dy = y - yw
            if abs(dy) < ra:
                z = max(z, math.sqrt(ra * ra - dy * dy) * P.get("arch_squash", 1.0))
        return z

    def section(y, inset=(0.0, 0.0)):
        dx, dz = inset
        W = Wf(y)
        Rt = top(y)
        belt = min(belt_f(y), Rt)
        A = arch(y)
        H = Rt - belt
        s = min(1.0, H / 0.16)
        Wr = W - 0.05 + (Wr0 - (W - 0.05)) * s
        crown = P["crown_hood"] + (P["crown_roof"] - P["crown_hood"]) * s
        wi = P.get("well", 0.24)
        mid = (A + 0.1 + belt - 0.04) / 2
        pts = [
            (0.0, F, "u"),
            (W - wi, F, "u"),
            (W - wi, A, "u"),
            (W - 0.045, A, "side"),
            (W - 0.008, A + 0.03, "side"),
            (W, min(A + 0.1, mid), "side"),
            (W + P.get("bulge", 0.008), mid, "side"),
            (W - 0.004, belt - 0.04, "side"),
            (W - 0.016, belt - 0.004, "shut"),
            (W - 0.022, belt, "frameb"),
            (W - 0.03, belt + 0.03 * s, "glass"),
            ((W - 0.03 + Wr) / 2, (belt + 0.03 * s + Rt - 0.065 * s) / 2, "glass"),
            (Wr, Rt - 0.065 * s, "framet"),
            (Wr - 0.022 * s - 0.01, Rt - 0.02 * s + crown * 0.15, "roof"),
            (Wr - 0.08, Rt + crown * 0.4, "top"),
            (Wr * 0.5, Rt + crown * 0.85, "top"),
            (0.0, Rt + crown, "end"),
        ]
        if lo:
            pts = [pts[i] for i in (0, 1, 2, 3, 6, 8, 10, 12, 13, 15, 16)]
        # rounded ends: shrink toward the section centre
        if dx or dz:
            zc = (F + Rt) / 2
            hz = (Rt + crown - F) / 2
            kz = max(0.0, (hz - dz) / hz)
            pts = [(x * (W - dx) / W, zc + (z - zc) * kz, t) for x, z, t in pts]
        return pts

    # stations
    ys = set()
    y = yR + P["round_r"][0]
    while y < yF - P["round_f"][0]:
        ys.add(round(y, 4))
        y += P["step"]
    for yw, ra in P["wheels"]:
        n = 6 if lo else 12
        for k in range(n + 1):
            ys.add(round(yw - ra + 2 * ra * k / n, 4))
    for y0, y1, st in P.get("dense", []):
        y = y0
        while y <= y1:
            ys.add(round(y, 4))
            y += st
    for yy in P["seams"] + P.get("xseams", []):
        ys.add(round(yy - 0.003, 4))
        ys.add(round(yy + 0.003, 4))
    for yy in P.get("extra", []):
        ys.add(round(yy, 4))
    ys = sorted(v for v in ys if yR + P["round_r"][0] - 1e-6 <= v <= yF - P["round_f"][0] + 1e-6)
    clean = []
    for v in ys:
        if clean and v - clean[-1] < 0.0025:
            continue
        clean.append(v)
    stations = [(v, (0.0, 0.0)) for v in clean]
    nr = 2 if lo else 4
    ry, rx, rz = P["round_f"]
    for k in range(1, nr + 1):
        t = (math.pi / 2) * k / nr
        stations.append((yF - ry + ry * math.sin(t), (rx * (1 - math.cos(t)), rz * (1 - math.cos(t)))))
    ry, rx, rz = P["round_r"]
    for k in range(1, nr + 1):
        t = (math.pi / 2) * k / nr
        stations.insert(0, (yR + ry - ry * math.sin(t), (rx * (1 - math.cos(t)), rz * (1 - math.cos(t)))))
    stations.sort(key=lambda s: s[0])

    shear = P.get("shear_f", (0.0, 0.0, 0.0))

    bm = bmesh.new()
    rings, tags = [], None
    for ys_, ins in stations:
        pts = section(ys_, ins)
        n = len(pts) - 1
        tags = [p[2] for p in pts]
        w = smoothstep(shear[1], shear[2], ys_) * shear[0]
        full = [(x, ys_ - w * (z - Bs), z) for x, z, _ in pts]
        full += [(-x, yy, z) for x, yy, z in reversed(full[1:-1])]
        rings.append([bm.verts.new(p) for p in full])
    Mn = len(rings[0])
    names = ["paint", "glass", "trim", "seam", "under", "paint2"]
    slot = {k: i for i, k in enumerate(names)}

    def face_mat(seg, x, y, z):
        t = tags[seg]
        if t == "u":
            return "under"
        side = P["side_zone"](y)
        if t in ("side", "shut", "frameb"):
            for sy in P["seams"]:
                if abs(y - sy) < 0.003 and z < belt_f(y) + 0.01:
                    return "seam"
            if t == "shut" and any(a < y < b for a, b in P.get("shut", [])):
                return "seam"
            if t == "frameb" and side == "glass":
                return P.get("frame_mat", "trim")
            return P["paint"](y, z)
        if t == "glass":
            if side == "glass":
                return "glass"
            if side == "trim":
                return "trim"
            return P["paint"](y, z)
        if t == "framet":
            return P.get("frame_mat", "trim") if side == "glass" else P["paint"](y, z)
        if t == "roof":
            return P["paint"](y, z)
        # top rows
        for sy in P.get("xseams", []):
            if abs(y - sy) < 0.003:
                return "seam"
        if P["top_glass"](y, z, abs(x)):
            return "glass"
        return P["paint"](y, z)

    for j in range(len(rings) - 1):
        for i in range(Mn):
            a, b = rings[j][i], rings[j][(i + 1) % Mn]
            c, d = rings[j + 1][(i + 1) % Mn], rings[j + 1][i]
            f = bm.faces.new((a, b, c, d))
            seg = i if i < n else Mn - i - 1
            cen = f.calc_center_median()
            f.material_index = slot[face_mat(seg, cen.x, cen.y, cen.z)]
    for ring, back in ((rings[0], True), (rings[-1], False)):
        f = bm.faces.new(list(reversed(ring)) if back else ring)
        f.material_index = slot[P["paint"](ring[0].co.y, 0.2)]
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5)
    # flat panels do not need the loft density: merge coplanar faces within a material
    bmesh.ops.dissolve_limit(bm, angle_limit=R(P.get("flat", 1.2)), use_dissolve_boundaries=False, verts=bm.verts, edges=bm.edges, delimit={"MATERIAL"})
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mats = [mt(P["paint_key"]), mt(P["glass_key"]), mt("trim"), mt("seam"), mt("under"), mt(P.get("paint2_key", P["paint_key"]))]
    ob = mesh_ob(name, bm, mats, col)
    ob.data.calc_loop_triangles()
    print(f"[vehicles] loft {name} stations={len(stations)} ring={Mn} tris={len(ob.data.loop_triangles)}")
    lib.smooth(ob, P.get("smooth", 38))
    return ob


# ------------------------------------------------------------------ wheels


def wheel(name, r, width, rim_r, spokes, style, col, n=32, lo=False):
    """Tyre + rim, hub at the origin, axle along X, outer face toward +X."""
    hw = width / 2
    tyre_prof = [
        (rim_r + 0.005, -hw + 0.01),
        (rim_r + 0.02, -hw - 0.002),
        (r - 0.045, -hw - 0.006),
        (r - 0.012, -hw + 0.008),
        (r, -hw + 0.03),
        (r, hw - 0.03),
        (r - 0.012, hw - 0.008),
        (r - 0.045, hw + 0.006),
        (rim_r + 0.02, hw + 0.002),
        (rim_r + 0.005, hw - 0.01),
    ]
    if lo:
        tyre_prof = [tyre_prof[i] for i in (0, 2, 4, 5, 7, 9)]
    parts = [lathe(name + "_tyre", tyre_prof, n, lambda i: 0 if (len(tyre_prof) // 2 - 2 <= i <= len(tyre_prof) // 2) else 1, [mt("tyre"), mt("tyre_wall")], col=col)]
    rim_key = "rim" if style != "dark" else "rim_dark"
    rim_prof = [
        (rim_r * 0.88, -hw + 0.012),
        (rim_r + 0.004, -hw + 0.012),
        (rim_r + 0.012, -hw + 0.004),
        (rim_r + 0.012, -hw + 0.016),
        (rim_r, -hw + 0.02),
        (rim_r, hw - 0.02),
        (rim_r + 0.014, hw - 0.012),
        (rim_r + 0.014, hw - 0.002),
        (rim_r - 0.004, hw + 0.002),
        (rim_r - 0.018, hw - 0.012),
    ]
    if lo:
        rim_prof = [rim_prof[i] for i in (1, 4, 5, 7, 8, 9)]
    parts.append(lathe(name + "_rim", rim_prof, n, lambda i: 0, [mt(rim_key)], col=col))
    face_x = hw - 0.018
    # dark barrel behind the spokes and a brake disc so the gaps read as depth
    parts.append(cyl(name + "_barrel", rim_r - 0.004, 0.004, (-hw + 0.03, 0, 0), "under", rot=(0, R(90), 0), verts=n))
    if not lo:
        parts.append(cyl(name + "_disc", rim_r * 0.72, 0.02, (-0.005, 0, 0), "brake", rot=(0, R(90), 0), verts=n))
        parts.append(box(name + "_caliper", (0.05, rim_r * 0.35, rim_r * 0.5), (0.005, -rim_r * 0.55, rim_r * 0.25), "rim_dark", bev=0.01))
    hub_r = rim_r * 0.3
    parts.append(cyl(name + "_hub", hub_r, 0.04, (face_x - 0.01, 0, 0), rim_key, rot=(0, R(90), 0), verts=max(12, n // 2), bev=0.008))
    parts.append(cyl(name + "_cap", hub_r * 0.45, 0.012, (face_x + 0.012, 0, 0), "trim", rot=(0, R(90), 0), verts=12))
    spoke_len = rim_r - hub_r + 0.004
    for k in range(spokes):
        a = 2 * math.pi * k / spokes
        rc = hub_r + spoke_len / 2 - 0.004
        wdt = (0.045 if style == "kei" else 0.026) * (rim_r / 0.165) ** 0.5
        parts.append(
            box(
                f"{name}_spoke{k}",
                (0.024, wdt, spoke_len),
                (face_x - 0.012, -math.sin(a) * rc, math.cos(a) * rc),
                rim_key,
                bev=0.0,
                rot=(a, 0, 0),
                segs=1,
            )
        )
        if style == "sedan" and not lo:
            b = a + math.pi / spokes
            parts.append(
                box(
                    f"{name}_spokeb{k}",
                    (0.02, wdt * 0.7, spoke_len),
                    (face_x - 0.018, -math.sin(b) * rc, math.cos(b) * rc),
                    rim_key,
                    rot=(b, 0, 0),
                    segs=1,
                )
            )
    if not lo:
        nuts = 4 if style == "kei" else 5
        for k in range(nuts):
            a = 2 * math.pi * k / nuts + 0.3
            parts.append(cyl(f"{name}_nut{k}", 0.011, 0.016, (face_x + 0.004, -math.sin(a) * hub_r * 0.62, math.cos(a) * hub_r * 0.62), "chrome", rot=(0, R(90), 0), verts=6))
    ob = join(name, parts, col)
    lib.set_origin(ob, (0, 0, 0))
    return ob


# ------------------------------------------------------------------ kei car


def build_kei():
    col = "kei"
    r_w = 0.28
    yFw, yRw = 1.20, -1.24
    P = dict(
        yF=1.70,
        yR=-1.70,
        floor=-0.075,
        sill=-0.09,
        well=0.24,
        wheels=[(yFw, 0.335), (yRw, 0.335)],
        top=[(1.70, 0.545), (1.45, 0.60), (1.22, 0.64), (1.06, 0.665), (0.96, 0.705), (0.32, 1.28), (0.2, 1.345), (0.05, 1.37), (-1.48, 1.37), (-1.56, 1.35), (-1.60, 1.29), (-1.665, 0.78), (-1.69, 0.68), (-1.70, 0.66)],
        belt=[(1.70, 0.545), (1.06, 0.665), (0.6, 0.67), (-1.3, 0.70), (-1.70, 0.70)],
        width=[(1.70, 0.715), (1.35, 0.735), (-1.6, 0.74), (-1.70, 0.735)],
        roof_w=0.655,
        crown_roof=0.025,
        crown_hood=0.03,
        round_f=(0.10, 0.12, 0.05),
        round_r=(0.05, 0.08, 0.035),
        shear_f=(0.12, 1.25, 1.5),
        step=0.085,
        dense=[(-1.69, -1.55, 0.02), (0.9, 1.08, 0.06), (0.16, 0.34, 0.06)],
        seams=[0.86, -0.025, -0.86],
        shut=[(1.07, 1.53)],
        side_zone=lambda y: "glass" if (0.04 < y < 1.2 or -0.83 < y < -0.07 or -1.44 < y < -0.92) else ("trim" if (-0.07 <= y <= 0.04 or -0.92 <= y <= -0.83) else "paint"),
        top_glass=lambda y, z, x: (0.27 < y < 1.04 and x < 0.57) or (-1.68 < y < -1.56 and 0.86 < z < 1.31 and x < 0.6),
        paint=lambda y, z: "paint",
        paint_key="kei_paint",
        glass_key="glass",
    )
    body = body_loft("kei_body", P, col)
    hit = Hit(body)
    det = []

    # --- front end
    yb = hit.front(0, 0.05)
    det.append(box("k_fbumper", (1.38, 0.24, 0.30), (0, yb - 0.08, 0.0), "kei_paint", bev=0.08, segs=3))
    det.append(box("k_fbumper_lip", (1.2, 0.1, 0.06), (0, yb - 0.03, -0.155), "plastic", bev=0.02))
    det.append(box("k_intake", (0.78, 0.05, 0.11), (0, yb + 0.035, -0.04), "plastic", bev=0.02))
    for sx in (-1, 1):
        det.append(box(f"k_fog{sx}", (0.14, 0.03, 0.05), (sx * 0.52, yb + 0.03, -0.05), "plastic", bev=0.012))
    yg = hit.front(0, 0.42)
    det.append(box("k_grille", (0.60, 0.04, 0.13), (0, yg + 0.005, 0.42), "plastic", bev=0.015))
    for k in range(3):
        det.append(box(f"k_slat{k}", (0.58, 0.02, 0.012), (0, yg + 0.02, 0.38 + k * 0.04), "trim"))
    det.append(box("k_emblem", (0.09, 0.02, 0.05), (0, yg + 0.03, 0.42), "chrome", bev=0.01))
    ypl = hit.front(0, 0.08)
    det.append(box("k_fplate", (0.33, 0.012, 0.165), (0, ypl + 0.012, 0.08), "plate_kei", bev=0.004, segs=1))
    heads = []
    head_m = light_mat("kei_head_lens", (0.75, 0.77, 0.8), (1.0, 0.95, 0.85))
    for sx in (-1, 1):
        heads.append(decal(f"k_head{sx}", hit, 1.2, 1, sx * 0.37, sx * 0.62, 0.34, 0.55, head_m, wrap=14, taper=-6))
        heads.append(cyl(f"k_proj{sx}", 0.042, 0.03, (sx * 0.47, hit.front(sx * 0.47, 0.44) + 0.012, 0.44), head_m, rot=(R(90), 0, 0), verts=14))
        det.append(decal(f"k_ind{sx}", hit, 1.2, 1, sx * 0.40, sx * 0.62, 0.30, 0.335, mt("amber"), wrap=14, nv=1))
    headlights = join("kei_headlights", heads, col)

    # --- rear end
    yrb = hit.back(0, 0.0)
    det.append(box("k_rbumper", (1.40, 0.2, 0.28), (0, yrb + 0.06, -0.01), "kei_paint", bev=0.08, segs=3))
    det.append(box("k_rbumper_lip", (1.1, 0.08, 0.05), (0, yrb + 0.02, -0.15), "plastic", bev=0.02))
    for sx in (-1, 1):
        det.append(box(f"k_rrefl{sx}", (0.1, 0.02, 0.03), (sx * 0.55, yrb - 0.035, 0.0), "reflector", bev=0.006))
    yrp = hit.back(0, 0.34)
    det.append(box("k_rplate_recess", (0.42, 0.02, 0.24), (0, yrp - 0.004, 0.34), "plastic", bev=0.01))
    det.append(box("k_rplate", (0.33, 0.012, 0.165), (0, yrp - 0.016, 0.33), "plate_kei", bev=0.004, segs=1))
    det.append(box("k_garnish", (0.6, 0.03, 0.06), (0, hit.back(0, 0.52) - 0.006, 0.52), "trim", bev=0.012))
    det.append(box("k_rwiper", (0.36, 0.015, 0.015), (0.05, hit.back(0.05, 0.93) - 0.02, 0.93), "plastic", rot=(0, R(-12), 0)))
    det.append(box("k_spoiler", (1.18, 0.2, 0.045), (0, -1.6, 1.39), "kei_paint", bev=0.018, rot=(R(-6), 0, 0)))
    tails, brakes = [], []
    tail_m = light_mat("kei_tail_lens", (0.45, 0.02, 0.02), (1.0, 0.05, 0.02))
    brake_m = light_mat("kei_brake_lens", (0.45, 0.02, 0.02), (1.0, 0.03, 0.02))
    for sx in (-1, 1):
        tails.append(decal(f"k_tail{sx}", hit, -1.2, -1, sx * 0.56, sx * 0.67, 0.80, 1.02, tail_m, wrap=12, nv=2))
        brakes.append(decal(f"k_brake{sx}", hit, -1.2, -1, sx * 0.56, sx * 0.67, 0.62, 0.78, brake_m, wrap=12, nv=2))
        det.append(decal(f"k_rev{sx}", hit, -1.2, -1, sx * 0.56, sx * 0.67, 0.585, 0.615, mt("chrome"), wrap=12, nv=1))
    brakes.append(box("k_hmsl", (0.36, 0.03, 0.025), (0, -1.70, 1.37), brake_m, bev=0.008))
    taillights = join("kei_taillights", tails, col)
    brakelights = join("kei_brakelights", brakes, col)

    # --- sides
    for sx in (-1, 1):
        xs = hit.side(0.95, 0.62)
        det.append(box(f"k_mirbase{sx}", (0.05, 0.12, 0.08), (sx * (xs + 0.01), 0.95, 0.72), "plastic", bev=0.015))
        det.append(box(f"k_mirror{sx}", (0.17, 0.09, 0.12), (sx * (xs + 0.1), 0.93, 0.80), "kei_paint", bev=0.035, rot=(0, 0, R(-8 * sx)), segs=3))
        det.append(box(f"k_mirglass{sx}", (0.14, 0.01, 0.09), (sx * (xs + 0.1), 0.885, 0.80), "chrome", rot=(0, 0, R(-8 * sx))))
        det.append(box(f"k_mirind{sx}", (0.08, 0.03, 0.015), (sx * (xs + 0.11), 0.94, 0.745), "amber"))
        for yh in (0.12, -0.73):
            xh = hit.side(yh, 0.6)
            det.append(box(f"k_handle{sx}{yh}", (0.02, 0.13, 0.03), (sx * (xh + 0.006), yh, 0.6), "plastic", bev=0.008))
        xi = hit.side(1.06, 0.38)
        det.append(box(f"k_siderep{sx}", (0.01, 0.06, 0.025), (sx * (xi + 0.002), 1.06, 0.38), "amber", bev=0.004))
        det.append(box(f"k_rocker{sx}", (0.03, 1.66, 0.06), (sx * (hit.side(0, -0.03) + 0.005), -0.02, -0.06), "plastic", bev=0.012))
    det = [d for d in det if d is not None]
    # wipers on the cowl
    for k, xw in enumerate((0.3, -0.25)):
        zc = hit.top(xw, 1.0)
        det.append(box(f"k_wiper{k}", (0.5, 0.02, 0.015), (xw, 1.0, zc + 0.02), "plastic", rot=(R(35), 0, R(4))))
    det.append(box("k_cowl", (1.3, 0.08, 0.02), (0, 1.07, hit.top(0, 1.07) + 0.004), "plastic", rot=(R(10), 0, 0)))
    det.append(cyl("k_antenna", 0.006, 0.22, (0, -1.35, 1.47), "trim", rot=(R(-35), 0, 0), verts=6))

    # --- interior (right-hand drive)
    det.append(box("k_floor", (1.30, 2.5, 0.03), (0, -0.15, -0.03), "dash"))
    det.append(box("k_dash", (1.34, 0.34, 0.2), (0, 0.98, 0.52), "dash", bev=0.04))
    det.append(box("k_dashtop", (1.3, 0.28, 0.05), (0, 1.08, 0.64), "dash", bev=0.02, rot=(R(-12), 0, 0)))
    det.append(box("k_cluster", (0.30, 0.10, 0.07), (0.33, 0.86, 0.66), "dash", bev=0.03))
    det.append(box("k_console", (0.22, 0.5, 0.2), (0, 0.66, 0.24), "dash", bev=0.03))
    det.append(box("k_screen", (0.18, 0.02, 0.1), (0, 0.80, 0.52), "trim", bev=0.01, rot=(R(10), 0, 0)))
    det.append(cyl("k_column", 0.035, 0.22, (0.33, 0.74, 0.47), "dash", rot=(R(-115), 0, 0), verts=12))
    for sx in (-1, 1):
        x = sx * 0.33
        det.append(box(f"k_seat{sx}", (0.46, 0.5, 0.13), (x, 0.12, 0.16), "fabric", bev=0.04))
        det.append(box(f"k_back{sx}", (0.46, 0.13, 0.6), (x, -0.16, 0.5), "fabric", bev=0.05, rot=(R(-14), 0, 0)))
        det.append(box(f"k_rest{sx}", (0.26, 0.1, 0.16), (x, -0.25, 0.9), "fabric", bev=0.04, rot=(R(-10), 0, 0)))
        det.append(box(f"k_door_in{sx}", (0.03, 1.7, 0.5), (sx * (0.74 - 0.07), -0.02, 0.36), "dash"))
    det.append(box("k_rseat", (1.2, 0.48, 0.13), (0, -0.78, 0.18), "fabric", bev=0.04))
    det.append(box("k_rback", (1.2, 0.13, 0.58), (0, -1.06, 0.53), "fabric", bev=0.05, rot=(R(-12), 0, 0)))
    det.append(box("k_liner", (1.25, 1.9, 0.02), (0, -0.55, 1.335), "liner"))
    det.append(box("k_mirror_in", (0.22, 0.03, 0.06), (0, 0.32, 1.25), "trim", bev=0.012))
    # phone holder on the dash, driver side of centre
    ph_loc = Vector((0.13, 0.80, 0.72))
    det.append(box("k_holder_arm", (0.02, 0.08, 0.02), (ph_loc.x, ph_loc.y + 0.06, ph_loc.z - 0.07), "plastic", rot=(R(40), 0, 0)))
    det.append(box("k_holder", (0.09, 0.016, 0.17), (ph_loc.x, ph_loc.y + 0.012, ph_loc.z), "phone", bev=0.008, rot=(R(-20), 0, R(12))))
    body = join("kei_body", [body] + det, col)

    # phone screen: faces the driver, uv (0,0) bottom-left as the driver sees it
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    hw, hh = 0.035, 0.074
    vs = [bm.verts.new(v) for v in ((-hw, 0, -hh), (hw, 0, -hh), (hw, 0, hh), (-hw, 0, hh))]
    f = bm.faces.new(vs)
    for loop, u in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop[uv].uv = u
    f.normal_update()
    if f.normal.y > 0:
        f.normal_flip()
    phone = mesh_ob("kei_phone", bm, [mt("screen")], col)
    phone.location = ph_loc
    phone.rotation_euler = (R(-20), 0, R(12))

    # steering wheel: axle along local Y, origin at the hub
    sp = [
        lib.torus("k_rim", 0.175, 0.017, (0, 0, 0), None, rot=(R(90), 0, 0), collection=col, major=20, minor=6),
        cyl("k_hubst", 0.055, 0.05, (0, 0.01, 0), "dash", rot=(R(90), 0, 0), verts=16, bev=0.01, col=col),
        box("k_sp1", (0.32, 0.02, 0.035), (0, 0.01, 0), "dash", col=col),
        box("k_sp2", (0.03, 0.02, 0.17), (0, 0.01, -0.085), "dash", col=col),
        box("k_horn", (0.03, 0.006, 0.03), (0, -0.017, 0), "chrome", col=col),
    ]
    tag(sp[0], "dash")
    steer = join("kei_steering", sp, col)
    lib.set_origin(steer, (0, 0, 0))
    steer.location = (0.33, 0.64, 0.55)
    steer.rotation_euler = (R(-24), 0, 0)

    for ch in (headlights, taillights, brakelights, phone, steer):
        if ch.name != "kei_phone" and ch.name != "kei_steering":
            lib.set_origin(ch, (0, 0, 0))
        parent(ch, body)
    for nm, x, y in (("fl", -0.62, yFw), ("fr", 0.62, yFw), ("rl", -0.62, yRw), ("rr", 0.62, yRw)):
        empty(f"kei_wheel_{nm}", (x, y, 0), body, col)
    empty("kei_cam_driver", (0.33, -0.12, 0.98), body, col)
    w = wheel("kei_wheel", r_w, 0.15, 0.165, 5, "kei", col, n=24)
    return body, w


# ------------------------------------------------------------------ sedan / police


def sedan_params(lo=False):
    yFw, yRw = 1.47, -1.45
    return dict(
        yF=2.45,
        yR=-2.45,
        floor=-0.12,
        sill=-0.14,
        well=0.28,
        wheels=[(yFw, 0.385), (yRw, 0.385)],
        top=[(2.45, 0.37), (2.2, 0.46), (1.6, 0.535), (1.05, 0.59), (0.80, 0.625), (0.70, 0.665), (0.05, 1.06), (-0.12, 1.125), (-0.3, 1.14), (-0.98, 1.13), (-1.18, 1.09), (-1.72, 0.765), (-1.86, 0.725), (-2.4, 0.71), (-2.45, 0.67)],
        belt=[(2.45, 0.37), (0.80, 0.625), (-1.2, 0.67), (-2.45, 0.68)],
        width=[(2.45, 0.84), (2.15, 0.89), (1.5, 0.905), (-1.6, 0.91), (-2.2, 0.89), (-2.45, 0.85)],
        roof_w=0.71,
        crown_roof=0.035,
        crown_hood=0.04,
        round_f=(0.12, 0.16, 0.07),
        round_r=(0.1, 0.14, 0.05),
        shear_f=(0.18, 2.0, 2.35),
        step=0.08 if not lo else 0.2,
        dense=[(0.66, 0.84, 0.06), (-0.2, 0.1, 0.1), (-1.26, -1.12, 0.07), (-1.9, -1.7, 0.1)] if not lo else [(0.7, 0.8, 0.1), (-0.15, 0.05, 0.2), (-1.25, -1.15, 0.1), (-1.85, -1.7, 0.15)],
        seams=[1.02, -0.02, -1.0] if not lo else [],
        xseams=[2.2, -1.9] if not lo else [],
        shut=[(0.82, 2.2), (-2.4, -1.9)] if not lo else [],
        side_zone=lambda y: "glass" if (0.06 < y < 0.86 or -1.1 < y < -0.1) else ("trim" if -0.1 <= y <= 0.06 else "paint"),
        top_glass=lambda y, z, x: (-0.04 < y < 0.79 and x < 0.66) or (-1.71 < y < -1.17 and x < 0.66),
        bulge=0.012,
        arch_squash=1.0,
        lo=lo,
    )


def build_sedan(police=False):
    """The black executive sedan, or (police=True) the same body as a white/black patrol car."""
    col = "police" if police else "sedan"
    pre = "police" if police else "sedan"
    root = "police_car" if police else "sedan_body"
    P = sedan_params()
    if police:
        P.update(
            paint=lambda y, z: "paint" if (-1.12 < y < 1.04 or z > 0.74) else "paint2",
            paint_key="police_white",
            paint2_key="police_black",
            glass_key="glass",
            frame_mat="trim",
        )
    else:
        P.update(paint=lambda y, z: "paint", paint_key="sedan_paint", glass_key="glass_tint", frame_mat="paint2", paint2_key="chrome")
    body = body_loft(root, P, col)
    bump = "police_black" if police else "sedan_paint"
    shiny = "trim" if police else "chrome"
    hit = Hit(body)
    det = []
    yb = hit.front(0, 0.0)
    det.append(box("s_fbumper", (1.74, 0.26, 0.32), (0, yb - 0.08, -0.04), bump, bev=0.1, segs=3))
    det.append(box("s_flip", (1.4, 0.1, 0.06), (0, yb - 0.02, -0.2), "plastic", bev=0.02))
    det.append(box("s_intake", (1.0, 0.05, 0.09), (0, yb + 0.04, -0.1), "plastic", bev=0.02))
    yg = hit.front(0, 0.25)
    det.append(box("s_grille_frame", (0.78, 0.06, 0.26), (0, yg + 0.01, 0.24), shiny, bev=0.02))
    det.append(box("s_grille", (0.72, 0.06, 0.21), (0, yg + 0.02, 0.24), "plastic", bev=0.01))
    for k in range(9):
        det.append(cyl(f"s_bar{k}", 0.006, 0.2, (-0.32 + k * 0.08, yg + 0.05, 0.24), shiny, verts=6))
    if not police:
        det.append(cyl("s_ornament", 0.035, 0.02, (0, yg + 0.06, 0.24), "chrome", rot=(R(90), 0, 0), verts=16))
    det.append(box("s_fplate", (0.33, 0.012, 0.165), (0, hit.front(0, -0.02) + 0.012, -0.02), "plate", bev=0.004, segs=1))
    heads = []
    head_m = light_mat(f"{pre}_head_lens", (0.7, 0.72, 0.75), (1.0, 0.97, 0.9))
    for sx in (-1, 1):
        heads.append(decal(f"s_head{sx}", hit, 1.6, 1, sx * 0.45, sx * 0.72, 0.22, 0.33, head_m, wrap=12, taper=-5, nv=2))
        for k in range(3):
            xk = sx * (0.5 + k * 0.08)
            heads.append(cyl(f"s_proj{sx}{k}", 0.026, 0.03, (xk, hit.front(xk, 0.275) + 0.01, 0.275), head_m, rot=(R(90), 0, 0), verts=12))
        det.append(decal(f"s_ind{sx}", hit, 1.6, 1, sx * 0.45, sx * 0.72, 0.195, 0.215, mt("amber"), wrap=12, nv=1))
    headlights = join(f"{pre}_headlights", heads, col)
    yrb = hit.back(0, 0.05)
    det.append(box("s_rbumper", (1.74, 0.24, 0.32), (0, yrb + 0.07, 0.02), bump, bev=0.1, segs=3))
    det.append(box("s_rlip", (1.3, 0.08, 0.05), (0, yrb + 0.02, -0.17), "plastic", bev=0.02))
    for sx in (-1, 1):
        det.append(cyl(f"s_exhaust{sx}", 0.04, 0.12, (sx * 0.5, yrb + 0.02, -0.17), "chrome", rot=(R(90), 0, 0), verts=12))
    det.append(box("s_rplate", (0.33, 0.012, 0.165), (0, hit.back(0, 0.4) - 0.012, 0.4), "plate", bev=0.004, segs=1))
    det.append(box("s_trunkchrome", (1.0, 0.02, 0.03), (0, hit.back(0, 0.53) - 0.008, 0.53), shiny, bev=0.008))
    tail_m = light_mat(f"{pre}_tail_lens", (0.4, 0.02, 0.02), (1.0, 0.04, 0.02))
    brake_m = light_mat(f"{pre}_brake_lens", (0.4, 0.02, 0.02), (1.0, 0.03, 0.02))
    tails, brakes = [], []
    for sx in (-1, 1):
        tails.append(decal(f"s_tail{sx}", hit, -1.6, -1, sx * 0.5, sx * 0.74, 0.55, 0.65, tail_m, wrap=10, nv=2))
        brakes.append(decal(f"s_brake{sx}", hit, -1.6, -1, sx * 0.34, sx * 0.49, 0.55, 0.65, brake_m, nu=3, nv=2))
        det.append(decal(f"s_rev{sx}", hit, -1.6, -1, sx * 0.5, sx * 0.74, 0.525, 0.545, mt("chrome"), wrap=10, nv=1))
    brakes.append(box("s_hmsl", (0.5, 0.035, 0.022), (0, -2.38, hit.top(0, -2.38) + 0.008), brake_m, bev=0.008))
    taillights = join(f"{pre}_taillights", tails, col)
    brakelights = join(f"{pre}_brakelights", brakes, col)
    for sx in (-1, 1):
        xs = hit.side(0.74, 0.58)
        det.append(box(f"s_mirbase{sx}", (0.05, 0.1, 0.06), (sx * (xs + 0.01), 0.74, 0.66), bump, bev=0.015))
        det.append(box(f"s_mirror{sx}", (0.2, 0.1, 0.12), (sx * (xs + 0.11), 0.72, 0.72), bump, bev=0.04, rot=(0, 0, R(-8 * sx)), segs=3))
        det.append(box(f"s_mirglass{sx}", (0.17, 0.01, 0.09), (sx * (xs + 0.11), 0.665, 0.72), "chrome", rot=(0, 0, R(-8 * sx))))
        for yh in (0.25, -0.75):
            xh = hit.side(yh, 0.55)
            det.append(box(f"s_handle{sx}{yh}", (0.02, 0.15, 0.03), (sx * (xh + 0.006), yh, 0.55), shiny, bev=0.008))
        det.append(box(f"s_sill{sx}", (0.02, 2.0, 0.025), (sx * (hit.side(-0.1, 0.02) + 0.004), -0.1, 0.02), shiny, bev=0.006))
    for k, xw in enumerate((0.35, -0.3)):
        det.append(box(f"s_wiper{k}", (0.6, 0.02, 0.015), (xw, 0.77, hit.top(xw, 0.77) + 0.02), "plastic", rot=(R(30), 0, R(3))))
    # interior, mostly hidden behind the tint
    det.append(box("s_floor", (1.6, 3.0, 0.03), (0, -0.4, -0.08), "dash"))
    det.append(box("s_dash", (1.6, 0.36, 0.22), (0, 0.72, 0.5), "dash", bev=0.05))
    for sx in (-1, 1):
        det.append(box(f"s_seat{sx}", (0.52, 0.52, 0.14), (sx * 0.4, -0.05, 0.12), "fabric", bev=0.05))
        det.append(box(f"s_back{sx}", (0.52, 0.14, 0.62), (sx * 0.4, -0.35, 0.46), "fabric", bev=0.05, rot=(R(-14), 0, 0)))
    det.append(box("s_rseat", (1.4, 0.52, 0.14), (0, -0.95, 0.14), "fabric", bev=0.05))
    det.append(box("s_rback", (1.4, 0.14, 0.55), (0, -1.22, 0.48), "fabric", bev=0.05, rot=(R(-18), 0, 0)))
    kids = [headlights, taillights, brakelights]
    if police:
        det += police_kit(hit, yb, col)
        red, blue, bar = police_lightbar(hit, col)
        det.append(bar)
        kids += [red, blue]
    body = join(root, [body] + det, col)
    for ch in kids:
        lib.set_origin(ch, (0, 0, 0))
        parent(ch, body)
    for nm, x, y in (("fl", -0.76, 1.47), ("fr", 0.76, 1.47), ("rl", -0.76, -1.45), ("rr", 0.76, -1.45)):
        empty(f"{pre}_wheel_{nm}", (x, y, 0), body, col)
    if police:
        return body
    w = wheel("sedan_wheel", 0.33, 0.225, 0.23, 5, "sedan", col, n=28)
    return body, w


def police_kit(hit, yb, col):
    """Push bar on the nose and POLICE lettering on the front doors."""
    parts = []
    yp = yb + 0.12
    for sx in (-1, 1):
        parts.append(cyl(f"pb_post{sx}", 0.025, 0.52, (sx * 0.3, yp, 0.0), "plastic", verts=10))
        parts.append(box(f"pb_mount{sx}", (0.04, 0.16, 0.04), (sx * 0.3, yp - 0.08, -0.05), "plastic"))
    for z in (0.16, -0.08):
        parts.append(cyl(f"pb_rail{z}", 0.022, 0.72, (0, yp + 0.01, z), "plastic", rot=(0, R(90), 0), verts=10))
    parts.append(box("pb_plate", (0.5, 0.012, 0.16), (0, yp + 0.005, 0.04), "plastic", bev=0.005, segs=1))
    for sx in (-1, 1):
        cu = bpy.data.curves.new(f"police_text{sx}", "FONT")
        cu.body = "POLICE"
        cu.size = 0.15
        cu.extrude = 0.003
        cu.align_x = "CENTER"
        cu.align_y = "CENTER"
        cu.resolution_u = 3
        t = bpy.data.objects.new(f"police_text{sx}", cu)
        lib.coll(col).objects.link(t)
        y0, z0 = 0.5, 0.36
        t.location = (sx * (hit.side(y0, z0) + 0.004), y0, z0)
        t.rotation_euler = (R(90), 0, R(90 * sx))
        bpy.context.view_layer.objects.active = t
        for o in bpy.context.selected_objects:
            o.select_set(False)
        t.select_set(True)
        bpy.ops.object.convert(target="MESH")
        t = bpy.context.active_object
        lib.apply_all(t)
        tag(t, "police_black")
        parts.append(t)
    return parts


def police_lightbar(hit, col):
    yl = -0.42
    zr = hit.top(0, yl)
    bar = [box("p_bar_base", (1.22, 0.3, 0.045), (0, yl, zr + 0.03), "plastic", bev=0.015, col=col)]
    for sx in (-1, 1):
        bar.append(box(f"p_bar_foot{sx}", (0.06, 0.26, 0.04), (sx * 0.5, yl, zr + 0.008), "plastic", col=col))
    red = box("police_lightbar_red", (0.55, 0.26, 0.1), (-0.29, yl, zr + 0.1), light_mat("police_red", (0.6, 0.02, 0.02), (1.0, 0.02, 0.01)), bev=0.035, segs=3, col=col)
    blue = box("police_lightbar_blue", (0.55, 0.26, 0.1), (0.29, yl, zr + 0.1), light_mat("police_blue", (0.02, 0.05, 0.6), (0.02, 0.15, 1.0)), bev=0.035, segs=3, col=col)
    bar.append(box("p_bar_mid", (0.05, 0.24, 0.11), (0, yl, zr + 0.1), "plastic", bev=0.01, col=col))
    base = join("p_lightbar_base", bar, col)
    return [red, blue, base]




# ------------------------------------------------------------------ barrier and cone


def striped_board(name, size, loc, period=0.16):
    """Box with diagonal yellow/black stripes cut into its faces."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    n = int(size[0] / period) + 4
    for k in range(-n, n + 1):
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-5, plane_co=Vector((k * period / 2, 0, 0)), plane_no=Vector((1, 0, 1)).normalized())
    for f in bm.faces:
        c = f.calc_center_median()
        f.material_index = int(math.floor((c.x + c.z) / (period / 2))) % 2
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    return mesh_ob(name, bm, [mt("barrier_yellow"), mt("barrier_black")], "barrier")


def build_barrier():
    col = "barrier"
    parts = [striped_board("b_top", (2.5, 0.035, 0.2), (0, 0, 0.92)), striped_board("b_low", (2.5, 0.035, 0.16), (0, 0, 0.52))]
    for sx in (-1, 1):
        x = sx * 1.12
        for sy in (-1, 1):
            parts.append(box(f"b_leg{sx}{sy}", (0.05, 0.05, 1.08), (x, sy * 0.19, 0.5), "galv", rot=(R(sy * 21), 0, 0), col=col))
        parts.append(box(f"b_foot{sx}", (0.08, 0.9, 0.05), (x, 0, 0.025), "barrier_black", bev=0.01, col=col))
        parts.append(box(f"b_brace{sx}", (0.03, 0.56, 0.03), (x, 0, 0.3), "galv", col=col))
    lamp_base = box("b_lamp_base", (0.12, 0.06, 0.04), (1.0, 0, 1.04), "barrier_black", col=col)
    parts.append(lamp_base)
    ob = join("barrier", parts, col)
    lib.set_origin(ob, (0, 0, 0))
    lamp = cyl("barrier_lamp", 0.07, 0.07, (1.0, 0, 1.095), light_mat("barrier_lamp_lens", (0.9, 0.45, 0.02), (1.0, 0.5, 0.02)), rot=(R(90), 0, 0), verts=16, bev=0.012, col=col)
    lib.set_origin(lamp, (0, 0, 0))
    parent(lamp, ob)
    return ob


def build_cone():
    col = "cone"
    prof = [(0.0, 0.035), (0.16, 0.035), (0.155, 0.1), (0.13, 0.22), (0.11, 0.33), (0.09, 0.43), (0.068, 0.53), (0.04, 0.66), (0.03, 0.70), (0.0, 0.70)]
    zs = [p[1] for p in prof]
    body = lathe("c_body", prof, 20, lambda i: 1 if (0.22 <= zs[i] < 0.33 or 0.43 <= zs[i] < 0.53) else 0, [mt("cone_red"), mt("cone_white")], axis="Z", col=col)
    base = box("c_base", (0.4, 0.4, 0.035), (0, 0, 0.0175), "cone_red", bev=0.03, col=col)
    ob = join("cone", [body, base], col)
    lib.set_origin(ob, (0, 0, 0))
    return ob


# ------------------------------------------------------------------ build + export

kei, kei_w = build_kei()
sedan, sedan_w = build_sedan()
police = build_sedan(police=True)
barrier = build_barrier()
cone = build_cone()
roots = [kei, kei_w, sedan, sedan_w, police, barrier, cone]
for o in list(bpy.data.objects):
    if o.users_collection and o.users_collection[0].name == "tmp":
        bpy.data.objects.remove(o)

for o in bpy.context.selected_objects:
    o.select_set(False)
keep = []


def walk(o):
    keep.append(o)
    for c in o.children:
        walk(c)


for r in roots:
    walk(r)
# only the phone screen is textured at runtime; dropping the other UV sets keeps the glb small
for o in keep:
    if o.type == "MESH" and o.name != "kei_phone":
        for uv in list(o.data.uv_layers):
            o.data.uv_layers.remove(uv)
for o in keep:
    o.select_set(True)
bpy.ops.export_scene.gltf(
    filepath=os.path.join(OUT, "vehicles.glb"),
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials="EXPORT",
    export_yup=True,
    export_lights=False,
    export_cameras=False,
    export_extras=False,
)


def tris(o):
    n = 0
    for x in [o] + list(o.children_recursive):
        if x.type == "MESH":
            x.data.calc_loop_triangles()
            n += len(x.data.loop_triangles)
    return n


for r in roots:
    print(f"[vehicles] {r.name:12s} tris={tris(r):5d} children={[c.name for c in r.children]}")

# ------------------------------------------------------------------ previews
if PREVIEW:
    os.makedirs(PREVIEW, exist_ok=True)
    sc = bpy.context.scene
    try:
        sc.render.engine = "BLENDER_EEVEE"
    except TypeError:
        sc.render.engine = "BLENDER_EEVEE_NEXT"
    sc.render.resolution_x = 1100
    sc.render.resolution_y = 680
    sc.view_settings.view_transform = "AgX"
    sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    bgn = sc.world.node_tree.nodes["Background"]
    bgn.inputs["Color"].default_value = (0.05, 0.06, 0.08, 1)
    bgn.inputs["Strength"].default_value = 1.0
    gm = pmat("ground", (0.04, 0.04, 0.045), 0.8)
    bpy.ops.mesh.primitive_plane_add(size=40)
    ground = bpy.context.active_object
    ground.data.materials.append(gm)

    def light(name, kind, loc, energy, color=(1, 1, 1), size=3.0):
        d = bpy.data.lights.new(name, kind)
        d.energy = energy
        d.color = color
        if kind == "AREA":
            d.size = size
        o = bpy.data.objects.new(name, d)
        sc.collection.objects.link(o)
        o.location = loc
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y")
        return o

    light("key", "AREA", (4, 5, 6), 1500, (1.0, 0.95, 0.9), 4)
    light("fill", "AREA", (-5, -3, 3), 600, (0.6, 0.7, 1.0), 4)
    light("rim", "AREA", (0, -7, 3), 500, (1, 1, 1), 5)
    cam_d = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.rotation_mode = "QUATERNION"
    shots = {
        "kei_body": (0.28, 7.0, 0.7),
        "sedan_body": (0.33, 9.0, 0.6),
        "police_car": (0.33, 9.0, 0.6),
        "kei_wheel": (0.0, 1.4, 0.0),
        "sedan_wheel": (0.0, 1.6, 0.0),
        "barrier": (0.0, 5.0, 0.5),
        "cone": (0.0, 2.2, 0.35),
    }
    views = {"front34": (1.0, 1.0, 0.35), "rear34": (-1.0, -1.1, 0.4), "side": (1.0, 0.0, 0.12), "top": (0.4, 0.5, 1.6)}

    dups = {}
    for body_ob, wob in ((kei, kei_w), (sedan, sedan_w), (police, sedan_w)):
        dups[body_ob.name] = []
        for e in body_ob.children:
            if "_wheel_" in e.name:
                d = wob.copy()
                d.parent = None
                sc.collection.objects.link(d)
                d.location = e.matrix_world.translation
                d.rotation_euler = (0, 0, math.pi if e.location.x < 0 else 0)
                dups[body_ob.name].append(d)
                keep.append(d)

    def show(root):
        vis = set(o.name for o in [root] + list(root.children_recursive) + dups.get(root.name, []))
        for o in keep:
            o.hide_render = o.name not in vis

    for r in roots:
        lift, dist, cz = shots[r.name]
        show(r)
        ground.location = (0, 0, -lift)
        vlist = views if r.name.endswith("body") or r.name == "police_car" else {"front34": (1.0, 0.6, 0.3), "side": (1.0, 0.0, 0.1)}
        if r.name.endswith("wheel"):
            ground.location = (0, 0, -1)
        for vn, d in vlist.items():
            dv = Vector(d).normalized() * dist
            tgt = Vector((0, 0, cz))
            cam.location = tgt + dv
            cam.rotation_quaternion = (tgt - cam.location).to_track_quat("-Z", "Y")
            cam_d.angle = R(40)
            sc.render.filepath = os.path.join(PREVIEW, f"{r.name}_{vn}.png")
            bpy.ops.render.render(write_still=True)
    # interior close-up through the driver window
    show(kei)
    ground.location = (0, 0, -0.28)
    cam.location = Vector((1.9, 0.2, 1.15))
    tgt = Vector((0.2, 0.75, 0.6))
    cam.rotation_quaternion = (tgt - cam.location).to_track_quat("-Z", "Y")
    sc.render.filepath = os.path.join(PREVIEW, "kei_interior.png")
    bpy.ops.render.render(write_still=True)
    print("[vehicles] previews in", PREVIEW)
