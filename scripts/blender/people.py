"""
Rigged, animated low-poly people for HYPEBREAK, built entirely from code (no downloaded meshes).

  PEOPLE_SRC=<dir with worker/suit/casual.glb> blender -b --factory-startup --python scripts/blender/people.py -- <outdir> [previewdir]

scripts/build-people.sh downloads the CC0 sources and runs this. With PEOPLE_SRC set the bodies are Quaternius'
CC0 characters re-skinned onto this rig (people_cc0.py, public/3d/people/LICENSE.md); without it they are the
metaball bodies described below. Either way the rig, bone names and clips are the same.

Writes <outdir>/people.glb: one armature ("rig") with five skinned meshes (cleaner, lookout, cop, guard, office)
that share it, and the clips idle, walk, search, torch_idle, phone, look_back. With a previewdir it also renders
preview PNGs there.

How the bodies are made: every character is a list of metaball elements (ellipsoids, and tapered chains of
them along the bones) grouped into layers: skin, top, bottom, hands, shoes, plus extras like a cap or a hood.
Each layer is polygonised, decimated to a triangle budget and painted with face-corner colours (one shared
material). Skin weights come from the same field that made the surface: each element carries a bone label, and
a vertex is weighted by how much each labelled element contributes to the field there, so the torso side stays
with the chest and the elbow blends where the two arm chains overlap.

Space: Blender Z up, the character faces -Y, +X is its left. After the glTF Y-up conversion three.js sees the
character facing +Z with the feet at y = 0.
"""

import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import bmesh  # noqa: E402
import bpy  # noqa: E402
import lib  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Euler, Matrix, Quaternion, Vector  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = argv[0] if argv else os.path.join(os.environ.get("TMPDIR", "/tmp"), "hypebreak-people")
PREVIEW = argv[1] if len(argv) > 1 else None
# a directory with the CC0 source glbs (worker.glb, suit.glb, casual.glb) switches to the re-skinned Quaternius
# bodies; without it the metaball bodies below are built
SRC = os.environ.get("PEOPLE_SRC") or None
os.makedirs(OUT, exist_ok=True)

FPS = 30
THR = 0.6  # metaball threshold
V = Vector

# ------------------------------------------------------------------ skeleton
# joint positions (metres), left side; the right side mirrors x.

SH = V((0.175, 0.01, 1.415))  # shoulder joint
_d1 = V((math.sin(math.radians(35)), 0.0, -math.cos(math.radians(35))))  # A-pose, 55 deg below horizontal
EL = SH + _d1 * 0.29
_d2 = V((0.568, -0.10, -0.811)).normalized()
WR = EL + _d2 * 0.26
_d3 = V((0.574, -0.05, -0.819)).normalized()
HT = WR + _d3 * 0.17
HIP = V((0.09, 0.0, 0.93))
KN = V((0.095, -0.005, 0.51))
AN = V((0.10, 0.02, 0.09))
BALL = V((0.105, -0.10, 0.025))
TOE = V((0.105, -0.175, 0.02))


def mx(v: Vector, side: str) -> Vector:
    return V((v.x, v.y, v.z)) if side == "L" else V((-v.x, v.y, v.z))


# palm frame (rest): a = along the hand, n = palm normal (towards the body, down), t = thumb side (forward)
def hand_frame(side: str):
    a = mx(_d3, side)
    n = mx(V((-0.819, 0.0, -0.574)), side)
    n = (n - a * n.dot(a)).normalized()
    t = V((0, -1, 0))
    t = (t - a * t.dot(a) - n * t.dot(n)).normalized()
    return a, n, t


def grip(side: str) -> Vector:
    """inside the closed fist"""
    a, n, _t = hand_frame(side)
    return mx(WR, side) + a * ((HT - WR).length * 0.42) + n * 0.03


BONES: list[tuple[str, Vector, Vector, str | None]] = []
BONE_PARENT: dict[str, str | None] = {}
DEFORM: list[str] = []
SPINE = {"hips": V((0, 0, 0.95)), "spine": V((0, 0, 1.05)), "spine1": V((0, 0, 1.20)), "neck": V((0, 0, 1.43)), "head": V((0, -0.005, 1.55)), "top": V((0, -0.005, 1.76))}
CLAV = V((0.035, 0.0, 1.405))  # inner end of the left shoulder bone
HEEL_OFF = V((0, 0.055, -0.07))  # ankle -> heel contact point
BALL_OFF = V((0, -0.11, -0.065))  # ankle -> ball contact point


def set_skeleton(j: dict | None = None) -> None:
    """(Re)build the bone layout. j overrides joint positions (left side) measured from another body:
    keys spine (dict like SPINE), clav, sh, el, wr, ht, hip, kn, an, ball, toe, heel."""
    global SH, EL, WR, HT, HIP, KN, AN, BALL, TOE, SPINE, CLAV, HEEL_OFF, BALL_OFF, BONES, BONE_PARENT, DEFORM
    if j:
        SPINE = j["spine"]
        CLAV, SH, EL, WR, HT = j["clav"], j["sh"], j["el"], j["wr"], j["ht"]
        HIP, KN, AN, BALL, TOE = j["hip"], j["kn"], j["an"], j["ball"], j["toe"]
        HEEL_OFF = V((0, j["heel"].y - AN.y, -AN.z))
        BALL_OFF = V((0, BALL.y - AN.y, -AN.z + 0.005))
    sp = SPINE
    BONES = [
        ("hips", sp["hips"], sp["spine"], None),
        ("spine", sp["spine"], sp["spine1"], "hips"),
        ("spine1", sp["spine1"], sp["neck"], "spine"),
        ("neck", sp["neck"], sp["head"], "spine1"),
        ("head", sp["head"], sp["top"], "neck"),
    ]
    for s in ("L", "R"):
        BONES += [
            (f"shoulder_{s}", mx(CLAV, s), mx(SH, s), "spine1"),
            (f"upperarm_{s}", mx(SH, s), mx(EL, s), f"shoulder_{s}"),
            (f"forearm_{s}", mx(EL, s), mx(WR, s), f"upperarm_{s}"),
            (f"hand_{s}", mx(WR, s), mx(HT, s), f"forearm_{s}"),
            (f"thigh_{s}", mx(HIP, s), mx(KN, s), "hips"),
            (f"shin_{s}", mx(KN, s), mx(AN, s), f"thigh_{s}"),
            (f"foot_{s}", mx(AN, s), mx(BALL, s), f"shin_{s}"),
            (f"toe_{s}", mx(BALL, s), mx(TOE, s), f"foot_{s}"),
        ]
    BONE_PARENT = {b[0]: b[3] for b in BONES}
    DEFORM = [b[0] for b in BONES]


set_skeleton()


def prop_aim(side: str) -> tuple[Vector, Vector]:
    """Rest direction a held prop points (out of the thumb side of the fist) and its up (back of the hand)."""
    a, n, t = hand_frame(side)
    aim = (t + a * 0.4).normalized()  # out of the thumb side of the fist, angled along the hand
    up = -n
    up = (up - aim * up.dot(aim)).normalized()
    return aim, up


# ------------------------------------------------------------------ metaball elements


class El:
    __slots__ = ("g", "co", "R", "s", "size", "q", "neg", "lab")

    def __init__(self, g, co, R, s, size, q, neg, lab):
        self.g, self.co, self.R, self.s, self.size, self.q, self.neg, self.lab = g, co, R, s, size, q, neg, lab


def kfac(s: float) -> float:
    """surface radius / element radius for an isolated element of stiffness s"""
    return math.sqrt(1 - (THR / s) ** (1 / 3))


def frame(d: Vector, side: Vector = V((1, 0, 0))) -> Quaternion:
    """rotation whose local Z is d and local X is as close to `side` as possible"""
    z = d.normalized()
    x = side - z * side.dot(z)
    if x.length < 1e-5:
        x = V((0, 1, 0)) - z * z.y
    x.normalize()
    y = z.cross(x)
    return Matrix((x, y, z)).transposed().to_quaternion()


def chain_R(rho: float, h: float, s: float) -> float:
    """element radius so a dense line of elements (spacing h) has surface radius rho"""
    lo, hi = rho * 1.0001, rho * 6
    for _ in range(50):
        R = (lo + hi) / 2
        a = (35 * h * R**6 * THR / (32 * s)) ** (1 / 7)
        r = math.sqrt(max(R * R - a * a, 0))
        if r < rho:
            lo = R
        else:
            hi = R
    return (lo + hi) / 2


class Body:
    """Element list for one character."""

    def __init__(self):
        self.els: list[El] = []

    def blob(self, g, co, semi, lab, rot=None, s=2.5, neg=False):
        semi = V(semi)
        m = max(semi)
        R = m / kfac(s)
        q = rot if isinstance(rot, Quaternion) else (Euler([math.radians(a) for a in rot]).to_quaternion() if rot else Quaternion())
        self.els.append(El(g, V(co), R, s, (semi.x / m, semi.y / m, semi.z / m), q, neg, lab if isinstance(lab, dict) else {lab: 1.0}))

    def chain(self, g, pts, radii, lab, s=2.5, side=V((1, 0, 0)), dens=0.3):
        """Tapered tube through pts. radii: per point, a float or (rx, ry) for an elliptic cross-section
        (rx along `side`). lab: bone name, dict, or callable(point) -> dict."""
        for i in range(len(pts) - 1):
            p0, p1 = V(pts[i]), V(pts[i + 1])
            r0, r1 = radii[i], radii[i + 1]
            r0 = (r0, r0) if isinstance(r0, (int, float)) else r0
            r1 = (r1, r1) if isinstance(r1, (int, float)) else r1
            L = (p1 - p0).length
            h = max(min(r0[1], r1[1]) * dens, 0.004)
            n = max(2, math.ceil(L / h))
            h = L / n
            q = frame(p1 - p0, side)
            last = i == len(pts) - 2
            for k in range(n + (1 if last else 0)):
                t = k / n
                p = p0.lerp(p1, t)
                rx = r0[0] + (r1[0] - r0[0]) * t
                ry = r0[1] + (r1[1] - r0[1]) * t
                R = chain_R(ry, h, s)
                lb = lab(p) if callable(lab) else lab
                self.els.append(El(g, p, R, s, (rx / ry, 1.0, 1.0), q, False, lb if isinstance(lb, dict) else {lb: 1.0}))


def lab_torso(p: Vector) -> dict:
    z = p.z
    for zj, a, b in ((1.05, "hips", "spine"), (1.20, "spine", "spine1"), (1.44, "spine1", "neck")):
        if z < zj + 0.04:
            if z < zj - 0.04:
                return {a: 1.0}
            t = (z - (zj - 0.04)) / 0.08
            return {a: 1 - t, b: t}
    return {"neck": 1.0}


# ------------------------------------------------------------------ the body plan


def build_body(B: Body, P: dict):
    """P: groups per region and thickness offsets per region (clothing ease).
    keys: g_torso, g_pelvis, g_arm, g_leg, g_hand, g_foot, g_head, g_neck; e_torso, e_arm, e_leg, e_foot; belly; hair_top"""
    et, ea, el, ef = P.get("e_torso", 0.0), P.get("e_arm", 0.0), P.get("e_leg", 0.0), P.get("e_foot", 0.0)
    gt, gp, ga, gl = P["g_torso"], P["g_pelvis"], P["g_arm"], P["g_leg"]
    belly = P.get("belly", 0.0)
    chest = P.get("chest", 0.0)
    # torso: elliptic sections, hips to the shoulder line
    tz = [0.90, 0.97, 1.04, 1.11, 1.19, 1.27, 1.34, 1.40, 1.44]
    tr = [(0.150, 0.098), (0.153, 0.100), (0.143, 0.095 + belly * 0.5), (0.138 + belly * 0.3, 0.097 + belly), (0.146, 0.102 + belly * 0.6),
          (0.160 + chest, 0.106 + chest), (0.165 + chest, 0.103 + chest), (0.150, 0.092), (0.11, 0.075)]
    ty = [0.006, 0.004, 0.0, -0.004, -0.006, -0.006, -0.002, 0.004, 0.006]
    gsplit = P.get("waist", 1.06)  # where the top layer ends and the pelvis layer starts
    pts = [V((0, ty[i], z)) for i, z in enumerate(tz)]
    rad = [(r[0] + et, r[1] + et) for r in tr]
    # top layer: from a bit below the split up; pelvis layer: from the crotch up to a bit above the split
    top = [(p, r) for p, r in zip(pts, rad) if p.z >= gsplit - 0.09]
    bot = [(p, (r[0] - et + el, r[1] - et + el)) for p, r in zip(pts, rad) if p.z <= gsplit + 0.03]
    B.chain(gt, [p for p, _ in top], [r for _, r in top], lab_torso)
    B.chain(gp, [V((0, 0.012, 0.84))] + [p for p, _ in bot], [(0.07 + el, 0.06 + el)] + [r for _, r in bot], lab_torso)
    if gt != gp and P.get("hem", True):
        # a hem roll where the top layer ends so the layering reads
        hz = gsplit - 0.07
        B.chain(gt, [V((0, 0.004, hz)), V((0, 0.004, hz + 0.03))], [(0.150 + et + 0.008, 0.100 + et + 0.006)] * 2, lab_torso, s=3.5)
    # buttocks, pecs, shoulder girdle, lats
    for s, sx in (("L", 1), ("R", -1)):
        B.blob(gp, (0.06 * sx, 0.045, 0.90), (0.072 + el, 0.065 + el, 0.08 + el * 0.5), "hips")
        B.blob(gt, (0.072 * sx, -0.055, 1.30), (0.07 + et, 0.05 + et * 0.7 + chest, 0.06 + et * 0.5), "spine1")
        B.blob(gt, (0.10 * sx, 0.04, 1.30), (0.065 + et, 0.06 + et, 0.10), "spine1")
        # trapezius slope neck -> shoulder
        B.chain(gt, [V((0.04 * sx, 0.012, 1.445)), V((0.17 * sx, 0.012, 1.425))], [0.05 + et, 0.052 + et], {f"shoulder_{s}": 0.7, "spine1": 0.3})
        # deltoid
        B.blob(gt, (0.188 * sx, 0.008, 1.395), (0.062 + ea, 0.062 + ea, 0.07 + ea), {f"shoulder_{s}": 0.35, f"upperarm_{s}": 0.65})
        sh, el_, wr = mx(SH, s), mx(EL, s), mx(WR, s)
        # upper arm (a bit of biceps forward), forearm (fuller near the elbow)
        mid = sh.lerp(el_, 0.45) + V((0, -0.006, 0))
        B.chain(ga, [sh, mid, el_], [0.050 + ea, 0.046 + ea, 0.040 + ea], f"upperarm_{s}")
        fm = el_.lerp(wr, 0.3)
        B.chain(ga, [el_, fm, wr], [0.041 + ea, 0.040 + ea, 0.030 + ea], f"forearm_{s}", side=V((0, -1, 0)))
        if P.get("cuff"):
            c0 = el_.lerp(wr, 0.86)
            B.chain(ga, [c0, el_.lerp(wr, 0.98)], [0.034 + ea + 0.006] * 2, f"forearm_{s}", s=3.5)
        # hand: mitten (palm + finger block) and thumb
        a, n, t = hand_frame(s)
        hr = P.get("e_hand", 0.0)
        qh = frame(a, t)
        gh = P["g_hand"]
        B.chain(gh, [wr - a * 0.01, wr + a * 0.03], [(0.030 + hr, 0.024 + hr)] * 2, {f"hand_{s}": 0.6, f"forearm_{s}": 0.4}, side=t)
        B.blob(gh, wr + a * 0.055 + n * 0.004, (0.042 + hr, 0.018 + hr, 0.045 + hr), f"hand_{s}", rot=qh, s=3.0)
        B.blob(gh, wr + a * 0.115 + n * 0.012, (0.039 + hr, 0.016 + hr, 0.045 + hr), f"hand_{s}", rot=frame(a + n * 0.35, t), s=3.0)
        th0 = wr + a * 0.03 + t * 0.026 + n * 0.008
        th1 = th0 + (a * 0.55 + t * 0.55 + n * 0.45).normalized() * 0.05
        B.chain(gh, [th0, th1], [0.014 + hr, 0.011 + hr], f"hand_{s}", s=3.0)
        # legs
        hp, kn, an = mx(HIP, s), mx(KN, s), mx(AN, s)
        tm = hp.lerp(kn, 0.4) + V((0, -0.008, 0))
        B.chain(gl, [hp + V((0, 0, 0.02)), tm, kn], [0.088 + el, 0.075 + el, 0.055 + el], f"thigh_{s}")
        B.blob(gl, kn + V((0, -0.022, 0.02)), (0.042 + el * 0.6, 0.03 + el * 0.6, 0.04), {f"thigh_{s}": 0.5, f"shin_{s}": 0.5})
        cf = kn.lerp(an, 0.3) + V((0, 0.012, 0))
        lo = an + V((0, 0, 0.03))
        B.chain(gl, [kn, cf, lo], [0.050 + el, 0.052 + el, 0.035 + el], f"shin_{s}")
        if P.get("leg_cuff"):
            B.chain(gl, [an + V((0, 0, 0.055)), an + V((0, 0, 0.085))], [0.044 + el + 0.006] * 2, f"shin_{s}", s=3.5)
        # foot / shoe
        gf = P["g_foot"]
        heel = an + V((0, 0.035, -0.045))
        bl = mx(BALL, s) + V((0, 0, 0.022))
        tip = mx(TOE, s) + V((0, 0.0, 0.02))
        B.chain(gf, [an + V((0, 0.005, 0.03)), an + V((0, -0.01, -0.01))], [0.040 + ef, 0.046 + ef], {f"shin_{s}": 0.5, f"foot_{s}": 0.5})
        B.chain(gf, [heel, bl], [(0.042 + ef, 0.04 + ef), (0.048 + ef, 0.032 + ef)], f"foot_{s}", side=V((1, 0, 0)))
        B.chain(gf, [bl, tip], [(0.048 + ef, 0.032 + ef), (0.04 + ef, 0.025 + ef)], f"toe_{s}", side=V((1, 0, 0)))
    # neck and head
    gn, gh = P["g_neck"], P["g_head"]
    B.chain(gn, [V((0, 0.012, 1.40)), V((0, 0.0, 1.50)), V((0, -0.005, 1.585))], [0.054, 0.052, 0.050], lambda p: {"spine1": 1.0} if p.z < 1.43 else {"neck": 1.0})
    head(B, gh, P)


def head(B: Body, g: str, P: dict):
    hb = "head"
    hs = P.get("head_s", 1.0)

    def b(co, semi, rot=None, s=3.0, neg=False, lab=hb):
        B.blob(g, co, [x * hs for x in semi], lab, rot=rot, s=s, neg=neg)

    b((0, 0.010, 1.668), (0.079, 0.094, 0.094))  # cranium
    b((0, 0.000, 1.700), (0.074, 0.090, 0.07))
    b((0, -0.040, 1.600), (0.060, 0.062, 0.058), s=3.0)  # lower face / jaw
    for sx in (1, -1):
        b((0.042 * sx, -0.032, 1.585), (0.024, 0.04, 0.03), rot=(0, 0, -20 * sx), s=3.0)  # jaw corner
        b((0.045 * sx, -0.072, 1.637), (0.018, 0.016, 0.014), s=4.0)  # cheekbone
        b((0.079 * sx, 0.004, 1.640), (0.012, 0.022, 0.031), rot=(10, 0, 0), s=4.0)  # ear
        b((0.031 * sx, -0.092, 1.659), (0.020, 0.018, 0.013), s=3.0, neg=True)  # eye socket
    b((0, -0.077, 1.550), (0.026, 0.024, 0.022), s=3.0)  # chin
    b((0, -0.088, 1.676), (0.058, 0.018, 0.014), s=4.0)  # brow ridge
    b((0, -0.100, 1.637), (0.011, 0.016, 0.026), rot=(-18, 0, 0), s=4.0)  # nose bridge
    b((0, -0.108, 1.618), (0.015, 0.012, 0.011), s=4.0)  # nose tip
    b((0, -0.090, 1.588), (0.022, 0.012, 0.008), s=4.0)  # lips
    ht = P.get("hair")
    if ht is not None:
        top = P.get("hair_top", 0.0)
        B.blob("hair", (0, 0.010, 1.668), (0.079 + ht, 0.094 + ht, 0.094 + ht), hb, s=3.0)
        B.blob("hair", (0, 0.000, 1.700 + top * 0.5), (0.074 + ht + top * 0.5, 0.090 + ht + top * 0.6, 0.07 + ht + top), hb, s=3.0)
        B.blob("hair", (0, 0.06, 1.62), (0.06 + ht, 0.05 + ht, 0.05), hb, s=3.0)  # back of the skull down to the nape


# keep the hair shell above the hairline: forehead z 1.70, nape ~1.58
HAIR_CLIP = (V((0, -0.09, 1.712)), V((0, 0.63, 1.0)).normalized())


# ------------------------------------------------------------------ characters


def srgb(h: str) -> tuple:
    h = h.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


SKIN = {"a": "#c99a7c", "b": "#a8755a", "c": "#dcb091", "d": "#8a5a42"}


def face_paint(c: Vector, skin):
    """colour for a face of the skin layer at centre c (rest pose): skin, with the eye sockets a shade darker"""
    x, y, z = abs(c.x), c.y, c.z
    if y < -0.06 and 0.012 < x < 0.054 and 1.643 < z < 1.672:
        return tuple(v * 0.8 for v in skin)
    return skin


def _cuff_plane(s):
    el, wr = mx(EL, s), mx(WR, s)
    return el.lerp(wr, 0.84), (wr - el).normalized()


def in_cuff(c: Vector) -> bool:
    co, no = _cuff_plane("L" if c.x > 0 else "R")
    return (c - co).dot(no) > 0 and c.z > 0.8


def cuff_cuts(g):
    return [(g, *_cuff_plane(s)) for s in ("L", "R")]


def char_cleaner():
    B = Body()
    P = dict(hair=0.004, g_torso="top", g_pelvis="top", g_arm="top", g_leg="top", g_hand="hands", g_foot="shoes", g_head="skin", g_neck="skin",
             e_torso=0.022, e_arm=0.016, e_leg=0.018, e_foot=0.012, e_hand=0.006, belly=0.012, cuff=True, leg_cuff=True)
    build_body(B, P)
    # belt
    belt(B, "belt", 1.01, 0.022 + 0.152, 0.022 + 0.104, 0.017)
    for sx in (1, -1):  # chest pockets
        B.blob("top", (0.075 * sx, -0.122, 1.30), (0.045, 0.012, 0.045), "spine1", s=5.0)
    B.blob("top", (0.0, -0.035, 1.43), (0.075, 0.07, 0.03), {"spine1": 0.6, "neck": 0.4}, s=4.0)  # collar
    skin, dark = srgb(SKIN["a"]), srgb("#2a2420")
    suit, stripe, glove, boot = srgb("#3b4652"), srgb("#a9b0a8"), srgb("#2b2b2b"), srgb("#3a2a1e")

    def paint(g, c, n):
        if g == "hair":
            return dark
        if g == "skin":
            return face_paint(c, skin)
        if g == "top":
            z = c.z
            if 1.215 < z < 1.245 and c.y < 0.02 and abs(c.x) < 0.2 or 0.33 < z < 0.365:
                return stripe
            return suit
        if g == "hands":
            return glove
        if g == "shoes":
            return srgb("#1a1512") if c.z < 0.02 else boot
        if g == "belt":
            return srgb("#c9a640") if c.y < -0.11 and abs(c.x) < 0.025 else srgb("#1e1c1a")
        if g == "cap":
            return srgb("#26313d")
        return (1, 0, 1)

    acc = [cap_work("cap")]
    return B, paint, acc, dict(skin=650, top=1350, hands=240, shoes=300, belt=130, hair=200), [("top", (0, 0, 1.215)), ("top", (0, 0, 1.245)), ("top", (0, 0, 0.33)), ("top", (0, 0, 0.365))]


def char_lookout():
    B = Body()
    P = dict(hair=0.005, g_torso="top", g_pelvis="bottom", g_arm="top", g_leg="bottom", g_hand="skin", g_foot="shoes", g_head="skin", g_neck="skin",
             e_torso=0.036, e_arm=0.026, e_leg=0.008, e_foot=0.014, e_hand=0.0, cuff=True, waist=1.04, chest=0.004, hair_top=0.006)
    build_body(B, P)
    # hood of the hoodie under the bomber: bunched around the back of the neck, drooping onto the upper back
    hood = [V((0.085, -0.045, 1.455)), V((0.095, 0.03, 1.49)), V((0.05, 0.085, 1.515)), V((0, 0.10, 1.52)), V((-0.05, 0.085, 1.515)), V((-0.095, 0.03, 1.49)), V((-0.085, -0.045, 1.455))]
    B.chain("hood", hood, [0.03, 0.04, 0.045, 0.046, 0.045, 0.04, 0.03], {"spine1": 0.5, "neck": 0.5}, s=3.0)
    B.blob("hood", (0, 0.135, 1.43), (0.085, 0.035, 0.075), {"spine1": 0.8, "neck": 0.2}, s=3.0)
    for sx in (1, -1):  # drawstrings
        B.chain("hood", [V((0.03 * sx, -0.135, 1.43)), V((0.032 * sx, -0.15, 1.33))], [0.007, 0.006], "spine1", s=4.0)
    skin, hair = srgb(SKIN["b"]), srgb("#1b1714")
    jacket, rib, jeans, hoodie = srgb("#23272b"), srgb("#3a3f45"), srgb("#3c4f6b"), srgb("#7a7d80")

    def paint(g, c, n):
        if g == "hair":
            return hair
        if g == "skin":
            return face_paint(c, skin)
        if g == "top":
            if c.z < 1.03 or c.z > 1.455 or in_cuff(c):
                return rib
            if c.y < -0.09 and abs(c.x) < 0.045 and 1.03 < c.z < 1.42:
                return hoodie  # open jacket shows the hoodie
            return jacket
        if g == "hood":
            return hoodie
        if g == "bottom":
            if c.y < -0.09 and abs(c.x) < 0.01 and 0.88 < c.z < 1.0:
                return tuple(v * 0.7 for v in jeans)
            return jeans
        if g == "shoes":
            if c.z < 0.028:
                return srgb("#e6e4de")
            return srgb("#2c2c2e")
        return (1, 0, 1)

    return B, paint, [], dict(skin=800, top=900, bottom=560, shoes=300, hood=240, hair=240), [("shoes", (0, 0, 0.028)), ("top", (0, 0, 1.03)), ("top", (0.045, 0, 0), (1, 0, 0)), ("top", (-0.045, 0, 0), (1, 0, 0)),
                                                                                 ("top", (0, 0, 1.42))] + cuff_cuts("top")


def char_cop():
    B = Body()
    P = dict(hair=0.003, g_torso="vest", g_pelvis="bottom", g_arm="top", g_leg="bottom", g_hand="skin", g_foot="shoes", g_head="skin", g_neck="skin",
             e_torso=0.034, e_arm=0.012, e_leg=0.012, e_foot=0.01, waist=1.05, chest=0.006, belly=0.006)
    build_body(B, P)
    # shirt torso under the vest only shows at the shoulders; the arm chains carry the sleeves
    B.chain("top", [V((0, 0.006, 1.36)), V((0, 0.006, 1.44))], [(0.16, 0.10), (0.12, 0.08)], lab_torso)
    belt(B, "belt", 1.0, 0.012 + 0.152 + 0.008, 0.012 + 0.104 + 0.006, 0.02)
    B.blob("belt", (-0.175, 0.01, 0.96), (0.025, 0.045, 0.06), "hips", s=4.0)  # holster
    B.blob("belt", (0.17, -0.03, 0.98), (0.02, 0.03, 0.035), "hips", s=4.0)  # pouch
    B.blob("vest", (-0.07, -0.14, 1.32), (0.03, 0.012, 0.04), "spine1", s=5.0)  # radio
    collar(B, "top")
    skin, hair = srgb(SKIN["c"]), srgb("#4a3a2c")
    navy, vest, pants = srgb("#2d3a55"), srgb("#1c1f24"), srgb("#22283a")

    def paint(g, c, n):
        if g == "hair":
            return hair
        if g == "skin":
            return face_paint(c, skin)
        if g == "top":
            return navy
        if g == "vest":
            if c.y > 0.09 and 1.24 < c.z < 1.30 and abs(c.x) < 0.11:
                return srgb("#c8ccd2")  # POLICE panel
            return vest
        if g == "bottom":
            return pants
        if g == "belt":
            return srgb("#141414")
        if g == "shoes":
            return srgb("#111111")
        if g == "cap":
            if c.z < 1.735 and c.y > -0.1:
                return srgb("#c8ccd2") if abs(c.z - 1.725) < 0.007 else srgb("#14161a")
            return navy if c.z > 1.70 else srgb("#14161a")
        return (1, 0, 1)

    return B, paint, [cap_police("cap")], dict(skin=850, top=550, vest=600, bottom=600, shoes=280, belt=180, hair=200), [
        ("vest", (0, 0, 1.24)), ("vest", (0, 0, 1.30)), ("vest", (0.11, 0, 0), (1, 0, 0)), ("vest", (-0.11, 0, 0), (1, 0, 0))]


def char_guard():
    B = Body()
    P = dict(hair=0.0025, g_torso="top", g_pelvis="bottom", g_arm="top", g_leg="bottom", g_hand="skin", g_foot="shoes", g_head="skin", g_neck="skin",
             e_torso=0.028, e_arm=0.02, e_leg=0.01, e_foot=0.01, waist=1.03, belly=0.018, cuff=True)
    build_body(B, P)
    belt(B, "belt", 0.99, 0.01 + 0.152 + 0.008, 0.01 + 0.104 + 0.008, 0.016)
    collar(B, "collar")
    skin, hair = srgb(SKIN["d"]), srgb("#141210")
    jacket, pants = srgb("#262a30"), srgb("#2a2c30")

    def paint(g, c, n):
        if g == "hair":
            return hair
        if g == "skin":
            return face_paint(c, skin)
        if g == "top":
            if c.y < -0.08 and 0.06 < c.x < 0.12 and 1.26 < c.z < 1.31:
                return srgb("#b8bcc0")  # SECURITY patch
            if c.z < 1.0:
                return tuple(v * 0.8 for v in jacket)
            return jacket
        if g == "collar":
            return srgb("#8fa1b3")
        if g == "bottom":
            return pants
        if g == "belt":
            return srgb("#111111")
        if g == "shoes":
            return srgb("#121212")
        return (1, 0, 1)

    patch = [("top", (0.06, 0, 0), (1, 0, 0)), ("top", (0.12, 0, 0), (1, 0, 0)), ("top", (0, 0, 1.26)), ("top", (0, 0, 1.31))]
    return B, paint, [], dict(skin=850, top=1000, bottom=600, shoes=280, belt=150, collar=150, hair=220), patch


def char_office():
    B = Body()
    P = dict(hair=0.006, g_torso="top", g_pelvis="bottom", g_arm="top", g_leg="bottom", g_hand="skin", g_foot="shoes", g_head="skin", g_neck="skin",
             e_torso=0.008, e_arm=0.008, e_leg=0.012, e_foot=0.006, waist=1.0, belly=0.022, hair_top=0.012, hem=False)
    build_body(B, P)
    belt(B, "belt", 0.985, 0.012 + 0.152 + 0.004, 0.012 + 0.104 + 0.012, 0.012)
    collar(B, "top")
    skin, hair = srgb(SKIN["c"]), srgb("#3b2b20")
    shirt, slacks = srgb("#b9c7d6"), srgb("#3a3d44")

    def paint(g, c, n):
        if g == "hair":
            return hair
        if g == "skin":
            return face_paint(c, skin)
        if g == "top":
            if c.y < -0.09 and abs(c.x) < 0.006 and c.z < 1.42:
                return tuple(v * 0.85 for v in shirt)  # placket
            return shirt
        if g == "bottom":
            return slacks
        if g == "belt":
            return srgb("#2a1d14")
        if g == "shoes":
            return srgb("#3b2516")
        if g == "lanyard":
            return srgb("#f0f0f0") if c.z < 1.27 else srgb("#2f6fd0")
        return (1, 0, 1)

    return B, paint, [lanyard("lanyard")], dict(skin=850, top=950, bottom=600, shoes=260, belt=120, hair=300), []


def belt(B: Body, g, z, rx, ry, r):
    pts = [V((rx * math.cos(a), ry * math.sin(a) + 0.004, z)) for a in np.linspace(0, 2 * math.pi, 25)]
    B.chain(g, pts, [r] * len(pts), lab_torso, s=4.0, side=V((0, 0, 1)))
    B.blob(g, (0, -ry - 0.006, z), (0.03, 0.01, 0.024), "hips", s=5.0)  # buckle


def collar(B: Body, g):
    for sx in (1, -1):
        B.chain(g, [V((0.0, -0.07, 1.42)), V((0.045 * sx, -0.055, 1.455)), V((0.06 * sx, 0.0, 1.475)), V((0.035 * sx, 0.05, 1.475)), V((0.0, 0.062, 1.47))],
                [0.01, 0.013, 0.014, 0.014, 0.014], {"neck": 0.5, "spine1": 0.5}, s=4.0)


# ------------------------------------------------------------------ accessory meshes (bmesh, rigid to a bone)


class Acc:
    def __init__(self, g, build, bone):
        self.g, self.build, self.bone = g, build, bone


def cap_work(g):
    def build(bm):
        # crown: half an ellipsoid over the skull, tilted back; brim: a curved half-ring in front, 6 mm thick
        m = bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=12, radius=1.0)
        bmesh.ops.delete(bm, geom=[v for v in m["verts"] if v.co.z < -0.05], context="VERTS")
        crown = list(bm.verts)
        for v in crown:
            v.co = V((v.co.x * 0.097, v.co.y * 0.111 + 0.008, 1.684 + v.co.z * 0.09))
        bmesh.ops.rotate(bm, verts=crown, cent=(0, 0.0, 1.684), matrix=Matrix.Rotation(math.radians(-7), 3, "X"))
        n = 13
        ring_in, ring_out = [], []
        for i in range(n):
            a = math.radians(-78 + 156 * i / (n - 1))
            ext = 0.075 * math.cos(a) ** 1.6 + 0.008
            ix, iy = 0.095 * math.sin(a), -0.108 * math.cos(a)
            d = V((math.sin(a) / 0.095, -math.cos(a) / 0.108, 0)).normalized()
            for zoff, ring in ((0.0, ring_in), (0.006, ring_out)):
                p_in = V((ix, iy + 0.006, 1.684 + zoff))
                p_out = p_in + d * ext + V((0, 0, -0.03 * math.cos(a) ** 2 * ext / 0.083))
                ring.append((bm.verts.new(p_in), bm.verts.new(p_out)))
        for i in range(n - 1):
            (a0, b0), (a1, b1) = ring_in[i], ring_in[i + 1]
            (c0, d0), (c1, d1) = ring_out[i], ring_out[i + 1]
            bm.faces.new((a0, a1, b1, b0))
            bm.faces.new((c0, d0, d1, c1))
            bm.faces.new((b0, b1, d1, d0))
        for i in (0, n - 1):
            (a0, b0), (c0, d0) = ring_in[i], ring_out[i]
            bm.faces.new((a0, b0, d0, c0) if i == 0 else (a0, c0, d0, b0))
        brim = [v for v in bm.verts if v not in crown]
        bmesh.ops.rotate(bm, verts=brim, cent=(0, 0.0, 1.684), matrix=Matrix.Rotation(math.radians(-7), 3, "X"))

    return Acc(g, build, "head")


def cap_police(g):
    def build(bm):
        # band (cylinder) + crown (wider squashed disc on top) + visor
        r1 = bmesh.ops.create_cone(bm, cap_ends=False, segments=20, radius1=1.0, radius2=1.0, depth=1.0)
        vs = r1["verts"]
        for v in vs:
            v.co = V((v.co.x * 0.088, v.co.y * 0.104 + 0.005, 1.722 + v.co.z * 0.04))
        r2 = bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=1.0, radius2=1.0, depth=1.0)
        for v in r2["verts"]:
            v.co = V((v.co.x * 0.105, v.co.y * 0.118 + 0.012, 1.762 + v.co.z * 0.03 + 0.012 * (v.co.y)))
        r3 = bmesh.ops.create_circle(bm, cap_ends=True, segments=16, radius=1.0)
        face = [f for f in bm.faces if all(v in r3["verts"] for v in f.verts)]
        ext = bmesh.ops.extrude_face_region(bm, geom=face)
        top = [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, verts=top, vec=(0, 0, 0.006))
        for v in list(set(r3["verts"]) | set(top)):
            x, y = v.co.x, v.co.y
            v.co.x = x * 0.08
            v.co.y = -0.07 - max(-y, 0) * 0.05 if y < 0 else -0.07
            v.co.z += 1.700 + 0.03 * (v.co.y + 0.07)

    return Acc(g, build, "head")


def lanyard(g):
    def build(bm):
        # strap from the back of the neck to a card on the chest; the card hangs at the top of the belly
        pts = [V((0.0, 0.065, 1.465)), V((0.065, 0.02, 1.462)), V((0.07, -0.06, 1.43)), V((0.03, -0.125, 1.32)), V((0.0, -0.13, 1.285)),
               V((-0.03, -0.125, 1.32)), V((-0.07, -0.06, 1.43)), V((-0.065, 0.02, 1.462)), V((0.0, 0.065, 1.465))]
        ring = []
        for i, p in enumerate(pts):
            d = (pts[(i + 1) % len(pts)] - pts[i - 1]).normalized()
            out = V((p.x, p.y, 0)).normalized() if V((p.x, p.y, 0)).length > 1e-4 else V((0, -1, 0))
            w = d.cross(out).normalized() * 0.008
            ring.append((bm.verts.new(p + w), bm.verts.new(p - w)))
        for i in range(len(ring) - 1):
            a0, b0 = ring[i]
            a1, b1 = ring[i + 1]
            bm.faces.new((a0, b0, b1, a1))
        card = bmesh.ops.create_cube(bm, size=1.0)
        for v in card["verts"]:
            v.co = V((v.co.x * 0.055, -0.138 + v.co.y * 0.004, 1.245 + v.co.z * 0.08))

    return Acc(g, build, "spine1")


CHARS = {"cleaner": char_cleaner, "lookout": char_lookout, "cop": char_cop, "guard": char_guard, "office": char_office}


# ------------------------------------------------------------------ meshing


def polygonise(els: list[El], name: str, res: float) -> bpy.types.Object:
    mb = bpy.data.metaballs.new(name)
    mb.resolution = res
    mb.render_resolution = res
    mb.threshold = THR
    for e in els:
        m = mb.elements.new(type="ELLIPSOID")
        m.co = e.co
        m.radius = e.R
        m.stiffness = e.s
        m.size_x, m.size_y, m.size_z = e.size
        m.rotation = e.q
        m.use_negative = e.neg
    o = bpy.data.objects.new(name, mb)
    bpy.context.scene.collection.objects.link(o)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    bpy.data.metaballs.remove(mb)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def decimate(ob, tris: int):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bm.to_mesh(ob.data)
    bm.free()
    cur = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if cur > tris:
        md = ob.modifiers.new("dec", "DECIMATE")
        md.decimate_type = "COLLAPSE"
        md.ratio = tris / cur
        md.use_symmetry = True
        md.symmetry_axis = "X"
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        ob.modifiers.clear()
        old = ob.data
        ob.data = me
        bpy.data.meshes.remove(old)
    clean(ob)


def clean(ob):
    """drop degenerate faces / loose geometry the decimator leaves behind"""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges[:], dist=1e-5)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-9], context="FACES")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.validate(clean_customdata=False)


def field_weights(els: list[El], co: np.ndarray) -> np.ndarray:
    """per-vertex bone weights from the labelled element fields; shape (n, len(DEFORM))"""
    bi = {b: i for i, b in enumerate(DEFORM)}
    W = np.zeros((len(co), len(DEFORM)))
    nearest = np.full(len(co), 1e9)
    nb = np.zeros(len(co), dtype=int)
    for e in els:
        if e.neg:
            continue
        Rm = np.array(e.q.to_matrix())
        d = (co - np.array(e.co)) @ Rm  # into element space (Rm columns = local axes)
        d /= np.array(e.size)
        r2 = (d * d).sum(1) / (e.R * e.R)
        f = np.clip(1 - r2, 0, None) ** 3 * e.s
        # fallback for verts outside every element: the nearest element's label
        closer = r2 < nearest
        nearest = np.where(closer, r2, nearest)
        main = max(e.lab, key=e.lab.get)
        nb = np.where(closer, bi[main], nb)
        for b, w in e.lab.items():
            W[:, bi[b]] += f * w
    empty = W.sum(1) < 1e-6
    W[empty, nb[empty]] = 1.0
    # keep four, drop slivers, normalise
    idx = np.argsort(-W, axis=1)
    W2 = np.zeros_like(W)
    rows = np.arange(len(co))[:, None]
    W2[rows, idx[:, :4]] = W[rows, idx[:, :4]]
    W2 /= W2.sum(1, keepdims=True)
    W2[W2 < 0.03] = 0
    W2 /= W2.sum(1, keepdims=True)
    return W2


def paint_layer(ob, g, paint, cuts):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    for cut in cuts:
        if cut[0] == g:
            no = cut[2] if len(cut) > 2 else (0, 0, 1)
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=cut[1], plane_no=no)
    bm.to_mesh(ob.data)
    bm.free()
    me = ob.data
    attr = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    cols = np.zeros((len(me.loops), 4), dtype=np.float32)
    for p in me.polygons:
        c = paint(g, p.center, p.normal)
        for li in p.loop_indices:
            cols[li] = (*c, 1.0)
    attr.data.foreach_set("color", cols.ravel())


def build_character(kind: str, mat) -> tuple[bpy.types.Object, list[El]]:
    B, paint, accs, budget, cuts = CHARS[kind]()
    parts = []
    groups = sorted({e.g for e in B.els})
    for g in groups:
        els = [e for e in B.els if e.g == g]
        res = 0.0045 if g in ("skin",) else (0.0055 if g in ("hands", "hood", "belt", "collar", "shoes") else 0.008)
        ob = polygonise(els, f"{kind}_{g}", res)
        if g == "shoes":  # flat soles
            for v in ob.data.vertices:
                if v.co.z < 0.008:
                    v.co.z = max(0.0, (v.co.z - 0.004) * 0.25)
        if g == "hair":
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=HAIR_CLIP[0], plane_no=HAIR_CLIP[1], clear_inner=True)
            bm.to_mesh(ob.data)
            bm.free()
        decimate(ob, budget.get(g, 300))
        paint_layer(ob, g, paint, cuts)
        parts.append(ob)
    for a in accs:
        me = bpy.data.meshes.new(f"{kind}_{a.g}")
        bm = bmesh.new()
        a.build(bm)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(ob)
        paint_layer(ob, a.g, paint, [])
        ob["rigid"] = a.bone
        parts.append(ob)
    # weights per part, before joining (rigid accessories go wholly to their bone)
    for ob in parts:
        me = ob.data
        co = np.array([v.co[:] for v in me.vertices])
        if "rigid" in ob:
            W = np.zeros((len(co), len(DEFORM)))
            W[:, DEFORM.index(ob["rigid"])] = 1.0
        else:
            W = field_weights(B.els, co)
        for bi, b in enumerate(DEFORM):
            nz = np.nonzero(W[:, bi])[0]
            if len(nz) == 0:
                continue
            vg = ob.vertex_groups.get(b) or ob.vertex_groups.new(name=b)
            for i in nz:
                vg.add([int(i)], float(W[i, bi]), "REPLACE")
        me.materials.append(mat)
        for p in me.polygons:
            p.use_smooth = True
    bpy.ops.object.select_all(action="DESELECT")
    for ob in parts:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = kind
    ob.data.name = kind
    ob.data.validate(clean_customdata=False)
    return ob, B.els


# ------------------------------------------------------------------ rig


def build_rig():
    arm = bpy.data.armatures.new("rig")
    ob = bpy.data.objects.new("rig", arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    eb = {}
    for name, h, t, par in BONES:
        b = arm.edit_bones.new(name)
        b.head, b.tail = h, t
        if par:
            b.parent = eb[par]
            b.use_connect = (eb[par].tail - h).length < 1e-4
        # roll: bone Z towards the character's front (-Y) for vertical bones, up for the rest
        b.align_roll(V((0, -1, 0)) if abs((t - h).normalized().z) > 0.7 else V((0, 0, 1)))
        eb[name] = b
    for s in ("L", "R"):
        aim, up = prop_aim(s)
        g = grip(s)
        b = arm.edit_bones.new(f"prop_{s}")
        b.head, b.tail = g, g + aim * 0.08
        b.align_roll(up)
        b.parent = eb[f"hand_{s}"]
        b.use_deform = False
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob


# ------------------------------------------------------------------ posing


class Rest:
    def __init__(self, rig):
        self.q = {}
        self.head = {}
        self.dir = {}
        for b in rig.data.bones:
            self.q[b.name] = b.matrix_local.to_quaternion()
            self.head[b.name] = b.head_local.copy()
            self.dir[b.name] = (b.tail_local - b.head_local).normalized()
        self.len = {b.name: b.length for b in rig.data.bones}


def E(x=0.0, y=0.0, z=0.0) -> Quaternion:
    """rotation from degrees about the armature axes, applied X then Y then Z"""
    return Euler((math.radians(x), math.radians(y), math.radians(z)), "XYZ").to_quaternion()


def mirror_q(q: Quaternion) -> Quaternion:
    """mirror a rotation across the x = 0 plane"""
    return Quaternion((q.w, q.x, -q.y, -q.z))


def orient(rest_dir: Vector, rest_sec: Vector, d: Vector, sec: Vector) -> Quaternion:
    def fr(z, x):
        z = z.normalized()
        x = (x - z * x.dot(z)).normalized()
        return Matrix((x, z.cross(x), z)).transposed()

    return (fr(d, sec) @ fr(rest_dir, rest_sec).transposed()).to_quaternion()


def two_bone(a: Vector, target: Vector, l1: float, l2: float, pole: Vector) -> tuple[Vector, Vector, float]:
    """knee/elbow position for root a reaching target; returns (mid, end, overshoot)"""
    d = target - a
    dist = d.length
    over = max(0.0, dist - (l1 + l2) * 0.9995)
    dist = min(dist, (l1 + l2) * 0.9995)
    dn = d.normalized()
    cos_a = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
    cos_a = max(-1.0, min(1.0, cos_a))
    sin_a = math.sqrt(1 - cos_a * cos_a)
    p = (pole - dn * pole.dot(dn)).normalized()
    mid = a + dn * (l1 * cos_a) + p * (l1 * sin_a)
    return mid, a + dn * dist, over


class Pose:
    """One frame: relative rotations for the spine chain, explicit targets for limbs."""

    def __init__(self):
        self.hips_off = V((0, 0, 0))
        self.rel: dict[str, Quaternion] = {}
        self.feet: dict[str, tuple[Vector, Quaternion]] = {}  # side -> (ankle pos, foot abs rot)
        self.arms: dict[str, dict] = {}  # side -> spec
        self.toe: dict[str, float] = {}


def solve(rest: Rest, pose: Pose) -> tuple[dict, Vector, float]:
    """absolute armature-space rotations for every bone + hips translation"""
    R: dict[str, Quaternion] = {}
    pos: dict[str, Vector] = {}
    over = 0.0

    def fk(name, absq=None):
        par = BONE_PARENT.get(name) if name not in ("prop_L", "prop_R") else f"hand_{name[-1]}"
        if par is None:
            R[name] = pose.rel.get(name, Quaternion())
            pos[name] = rest.head[name] + pose.hips_off
            return
        R[name] = absq if absq is not None else R[par] @ pose.rel.get(name, Quaternion())
        pos[name] = pos[par] + R[par] @ (rest.head[name] - rest.head[par])

    for b in ("hips", "spine", "spine1", "neck", "head", "shoulder_L", "shoulder_R"):
        fk(b)
    for s in ("L", "R"):
        # legs
        fk(f"thigh_{s}", Quaternion())
        hip = pos[f"thigh_{s}"]
        if s in pose.feet:
            ank, fq = pose.feet[s]
            pole = R["hips"] @ V((0, -1, 0))
            side = R["hips"] @ V((1, 0, 0))
            kn, ank2, o = two_bone(hip, ank, rest.len[f"thigh_{s}"], rest.len[f"shin_{s}"], pole)
            over = max(over, o)
            R[f"thigh_{s}"] = orient(rest.dir[f"thigh_{s}"], V((1, 0, 0)), kn - hip, side)
            R[f"shin_{s}"] = orient(rest.dir[f"shin_{s}"], V((1, 0, 0)), ank2 - kn, side)
            pos[f"shin_{s}"] = kn
            R[f"foot_{s}"] = fq
            pos[f"foot_{s}"] = ank2
        else:
            R[f"thigh_{s}"] = R["hips"] @ pose.rel.get(f"thigh_{s}", Quaternion())
            fk(f"shin_{s}")
            fk(f"foot_{s}")
        fk(f"toe_{s}", R[f"foot_{s}"] @ E(x=pose.toe.get(s, 0.0)))
        # arms
        spec = pose.arms.get(s)
        if spec and "wrist" in spec:
            sh = pos[f"upperarm_{s}"] = pos[f"shoulder_{s}"] + R[f"shoulder_{s}"] @ (rest.head[f"upperarm_{s}"] - rest.head[f"shoulder_{s}"])
            el, wr, o = two_bone(sh, spec["wrist"], rest.len[f"upperarm_{s}"], rest.len[f"forearm_{s}"], spec["pole"])
            flex = (wr - el) - (el - sh).normalized() * (wr - el).dot((el - sh).normalized())
            sec_u = flex if flex.length > 1e-3 else spec["pole"]
            R[f"upperarm_{s}"] = orient(rest.dir[f"upperarm_{s}"], V((0, -1, 0)), el - sh, sec_u)
            R[f"forearm_{s}"] = orient(rest.dir[f"forearm_{s}"], V((0, -1, 0)), wr - el, spec["thumb"])
            pos[f"forearm_{s}"] = el
            pos[f"hand_{s}"] = wr
            if "aim" in spec:  # point the held prop
                aim0, up0 = prop_aim(s)
                R[f"hand_{s}"] = orient(aim0, up0, spec["aim"], spec["up"])
            else:
                R[f"hand_{s}"] = R[f"forearm_{s}"] @ spec.get("hand", Quaternion())
        else:
            fk(f"upperarm_{s}")
            fk(f"forearm_{s}")
            fk(f"hand_{s}")
    return R, pose.hips_off, over


def key_pose(rig, rest: Rest, pose: Pose, frame: int, prev: dict):
    R, off, over = solve(rest, pose)
    for pb in rig.pose.bones:
        n = pb.name
        if n not in R:
            continue
        par = BONE_PARENT.get(n) if not n.startswith("prop_") else f"hand_{n[-1]}"
        rel = R[n] if par is None else R[par].inverted() @ R[n]
        q = rest.q[n].inverted() @ rel @ rest.q[n]
        if n in prev and prev[n].dot(q) < 0:
            q = -q
        prev[n] = q
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = q
        pb.keyframe_insert("rotation_quaternion", frame=frame)
        if par is None:
            pb.location = rest.q[n].inverted() @ off
            pb.keyframe_insert("location", frame=frame)
    return over


# ------------------------------------------------------------------ clips


def smooth(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def arm_hang(pose: Pose, s: str, swing: float = 0.0, bend: float = 12.0, out: float = 12.0, fwd: float = 4.0):
    """relaxed hanging arm: lower from the A pose to `out` deg from vertical, swing (deg, + forward), elbow bend"""
    sx = 1 if s == "L" else -1
    down = E(y=(35 - out) * sx) if s == "L" else mirror_q(E(y=(35 - out)))
    up = E(x=-(swing + fwd)) @ down
    pose.rel[f"upperarm_{s}"] = up
    d = _d1 if s == "L" else mx(_d1, "R")
    k = d.cross(V((0, -1, 0))).normalized()
    pose.rel[f"forearm_{s}"] = Quaternion(k, math.radians(bend))
    pose.rel[f"hand_{s}"] = Quaternion(k, math.radians(bend * 0.2))


def foot_flat(s: str, y: float = 0.0, x: float = 0.0, yaw: float = 0.0) -> tuple[Vector, Quaternion]:
    a = mx(AN, s)
    return V((a.x + x, a.y + y, a.z)), E(z=yaw)


def standing(pose: Pose, t: float, sway: float, period: float, phase: float = 0.0):
    """feet planted, hips shift sideways over the feet (weight shift), slight breathing"""
    w = math.sin(2 * math.pi * (t / period + phase))
    pose.hips_off = V((sway * w, 0.0, -0.012 - 0.006 * abs(w)))
    pose.rel["hips"] = E(y=-2.2 * w)
    pose.rel["spine"] = E(y=1.2 * w)
    pose.rel["spine1"] = E(x=-1.2 * math.sin(2 * math.pi * t / 4.0), y=0.8 * w)
    pose.feet["L"] = foot_flat("L", y=0.03, x=0.01, yaw=6)
    pose.feet["R"] = foot_flat("R", y=-0.03, x=-0.01, yaw=-8)


def clip_idle(t):
    p = Pose()
    standing(p, t, 0.018, 4.0)
    br = math.sin(2 * math.pi * t / 4.0 * 2)
    p.rel["shoulder_L"] = E(y=0.8 * br)
    p.rel["shoulder_R"] = mirror_q(E(y=0.8 * br))
    look = math.sin(2 * math.pi * t / 4.0)
    p.rel["neck"] = E(x=2, z=4 * look)
    p.rel["head"] = E(x=-2, z=5 * look, y=-2 * math.sin(2 * math.pi * t / 4 + 1))
    arm_hang(p, "L", swing=1.5 * br, bend=14)
    arm_hang(p, "R", swing=-1.5 * br, bend=10)
    return p


STRIDE_FRONT, STRIDE_BACK = 0.27, 0.33


def leg_cycle(s: str, u: float, step_len: float, stance: float, lift: float, hip_drop: float):
    """ankle position and foot rotation for phase u in [0,1) of this leg (0 = heel strike)"""
    base = mx(AN, s)
    heel, ball = HEEL_OFF, BALL_OFF  # ankle -> heel / ball contact, foot space
    travel = step_len * stance  # the planted foot moves back at the walking speed
    y0, y1 = -travel * 0.44, travel * 0.56  # contact (front), toe-off (back); +Y is back
    if u < stance:
        k = u / stance
        y = y0 + (y1 - y0) * k
        if k < 0.12:  # heel rock: toes up -> flat
            ang = 14 * (1 - smooth(k / 0.12))
            piv = heel
        elif k < 0.62:
            ang, piv = 0.0, None
        else:  # heel rise about the ball
            ang = -32 * smooth((k - 0.62) / 0.38) ** 1.2
            piv = ball
        q = E(x=-ang)
        if piv is None:
            pos = V((base.x, base.y + y, base.z))
        else:
            # keep the pivot on the floor where a flat foot would have it
            ground = V((base.x, base.y + y, base.z)) + piv
            pos = ground - q @ piv
        return pos, q
    k = (u - stance) / (1 - stance)
    e = smooth(k)
    y = y1 + (y0 - y1) * e
    ang0, ang1 = -32.0, 14.0
    ang = ang0 + (ang1 - ang0) * smooth(min(1, k * 1.15))
    q = E(x=-ang)
    # interpolate between toe-off and heel-strike ankle heights, plus clearance
    p0 = V((base.x, base.y + y, base.z)) + ball - E(x=-ang0) @ ball
    p1 = V((base.x, base.y + y, base.z)) + heel - E(x=-ang1) @ heel
    z = p0.z + (p1.z - p0.z) * e + lift * math.sin(math.pi * min(1.0, k * 1.1)) ** 1.5
    return V((base.x, base.y + y, z)), q


def walk_pose(t, period, step_len, stance=0.6, crouch=0.0, lift=0.06, arms=True, lean=4.0):
    p = Pose()
    ph = (t / period) % 1.0
    for s, off in (("L", 0.0), ("R", 0.5)):
        u = (ph + off) % 1.0
        p.feet[s] = leg_cycle(s, u, step_len, stance, lift, crouch)
        k = u / stance if u < stance else None
        p.toe[s] = 0.0 if k is None or k < 0.62 else -32 * smooth((k - 0.62) / 0.38)
    c2 = math.cos(4 * math.pi * (ph - 0.1))
    p.hips_off = V((0.012 * math.sin(2 * math.pi * (ph - 0.1)), 0.0, -0.032 - crouch - 0.012 * c2))
    yaw = 5.0 * math.cos(2 * math.pi * ph)  # left leg forward at ph=0 -> left hip forward = -Z
    roll = 3.0 * math.sin(2 * math.pi * (ph - 0.05))
    p.rel["hips"] = E(x=lean * 0.4, y=-roll, z=-yaw)
    p.rel["spine"] = E(x=lean * 0.3, y=roll * 0.6, z=yaw * 0.6)
    p.rel["spine1"] = E(x=lean * 0.3 + 1.0 * c2, y=roll * 0.3, z=yaw * 0.9)
    p.rel["neck"] = E(x=-lean * 0.5, z=-yaw * 0.25)
    p.rel["head"] = E(x=-lean * 0.4 - 1.0 * c2, z=-yaw * 0.2)
    if arms:
        sw = 16 * math.cos(2 * math.pi * ph)
        arm_hang(p, "L", swing=-sw, bend=14 + max(0, -sw) * 0.9)
        arm_hang(p, "R", swing=sw, bend=14 + max(0, sw) * 0.9)
    return p


def clip_walk(t):
    return walk_pose(t, 1.2, 1.2)


def torch_arm(p: Pose, R_chest: Quaternion, chest_pos: Vector, aim: Vector, s="R"):
    """right hand forward at chest height pointing the torch along aim (armature space)"""
    sx = 1 if s == "L" else -1
    wrist = chest_pos + R_chest @ V((0.10 * sx, -0.30, -0.02))
    p.arms[s] = dict(wrist=wrist, pole=R_chest @ V((0.4 * sx, 0.2, -1)), thumb=R_chest @ V((-0.3 * sx, 0, 1)), aim=aim, up=R_chest @ V((0, 0, 1)))


def chest_frame(rest: Rest, p: Pose):
    R, _, _ = solve(rest, p)
    pos = rest.head["spine1"] + p.hips_off
    return R["spine1"], pos + R["spine1"] @ V((0, 0, 0.16))


def clip_search(t, rest):
    period = 1.6
    p = walk_pose(t, period, 1.12, stance=0.64, crouch=0.035, lift=0.05, arms=False, lean=8.0)
    sweep = math.sin(2 * math.pi * t / (period * 2))
    p.rel["spine"] = p.rel["spine"] @ E(z=10 * sweep)
    p.rel["spine1"] = p.rel["spine1"] @ E(z=14 * sweep)
    p.rel["neck"] = E(x=-3, z=8 * math.sin(2 * math.pi * t / (period * 2) - 0.4))
    p.rel["head"] = E(x=-2, z=8 * math.sin(2 * math.pi * t / (period * 2) - 0.6))
    Rc, cp = chest_frame(rest, p)
    aim = (Rc @ V((0.0, -1, -0.22))).normalized()
    torch_arm(p, Rc, cp, aim)
    arm_hang(p, "L", swing=10, bend=35, out=14)
    return p


def clip_torch_idle(t, rest):
    p = Pose()
    standing(p, t, 0.012, 6.0)
    look = math.sin(2 * math.pi * t / 6.0)
    look2 = math.sin(2 * math.pi * t / 3.0 + 0.7)
    p.rel["spine"] = p.rel["spine"] @ E(z=9 * look)
    p.rel["spine1"] = p.rel["spine1"] @ E(x=3 + 2 * look2, z=13 * look)
    p.rel["neck"] = E(z=10 * math.sin(2 * math.pi * t / 6.0 - 0.35))
    p.rel["head"] = E(x=-2 + 3 * look2, z=8 * math.sin(2 * math.pi * t / 6.0 - 0.5))
    Rc, cp = chest_frame(rest, p)
    aim = (Rc @ V((0.05 * look2, -1, -0.28 - 0.06 * look2))).normalized()
    torch_arm(p, Rc, cp, aim)
    arm_hang(p, "L", swing=4, bend=22, out=13)
    return p


def clip_phone(t, rest):
    p = Pose()
    standing(p, t, 0.022, 3.0)
    pace = math.sin(2 * math.pi * t / 6.0)
    p.rel["hips"] = p.rel["hips"] @ E(z=8 * pace)
    p.rel["spine1"] = p.rel["spine1"] @ E(x=3, z=-4 * pace)
    p.feet["L"] = foot_flat("L", y=0.04, x=0.012, yaw=6 + 6 * pace)
    p.feet["R"] = foot_flat("R", y=-0.04, x=-0.012, yaw=-8 + 6 * pace)
    p.rel["neck"] = E(x=6, y=-4, z=4 * math.sin(2 * math.pi * t / 3.0))
    p.rel["head"] = E(x=6, y=-6, z=-3 * pace)
    R, _, _ = solve(rest, p)
    hp = rest.head["head"] + p.hips_off
    # head position under the pose
    pos = {"hips": rest.head["hips"] + p.hips_off}
    for b in ("spine", "spine1", "neck", "head"):
        par = BONE_PARENT[b]
        pos[b] = pos[par] + R[par] @ (rest.head[b] - rest.head[par])
    hp = pos["head"]
    Rh = R["head"]
    ear = hp + Rh @ V((-0.10, 0.0, 0.10))
    p.arms["R"] = dict(wrist=ear + Rh @ V((-0.06, 0.04, -0.10)), pole=V((-0.5, 0.3, -1)), thumb=Rh @ V((0, -1, 0.3)),
                       aim=(Rh @ V((0, -0.35, 1))).normalized(), up=(Rh @ V((-1, 0, 0))).normalized())
    gest = max(0.0, math.sin(2 * math.pi * t / 3.0 + 1.2))
    arm_hang(p, "L", swing=6 + 14 * gest, bend=20 + 40 * gest, out=12)
    return p


def clip_look_back(t):
    p = Pose()
    standing(p, t, 0.008, 3.0)
    T = 3.0
    turn = smooth(t / 0.7) - smooth((t - 2.0) / 0.8)
    a = -120 * turn  # over the right shoulder
    p.rel["hips"] = p.rel["hips"] @ E(z=a * 0.12)
    p.rel["spine"] = p.rel["spine"] @ E(z=a * 0.18)
    p.rel["spine1"] = p.rel["spine1"] @ E(x=-3 * turn, z=a * 0.24)
    p.rel["neck"] = E(z=a * 0.22, x=-4 * turn)
    p.rel["head"] = E(z=a * 0.24, x=-3 * turn)
    p.feet["R"] = foot_flat("R", y=-0.03, x=-0.01, yaw=-8 - 10 * turn)
    arm_hang(p, "L", swing=-6 * turn, bend=14, out=12)
    arm_hang(p, "R", swing=8 * turn, bend=16, out=12)
    _ = T
    return p


CLIPS = {
    "idle": (4.0, lambda t, r: clip_idle(t)),
    "walk": (1.2, lambda t, r: clip_walk(t)),
    "search": (3.2, clip_search),
    "torch_idle": (6.0, clip_torch_idle),
    "phone": (6.0, clip_phone),
    "look_back": (3.0, lambda t, r: clip_look_back(t)),
}


def make_clips(rig):
    rest = Rest(rig)
    rig.animation_data_create()
    sc = bpy.context.scene
    sc.render.fps = FPS
    acts = {}
    for name, (dur, fn) in CLIPS.items():
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        rig.animation_data.action = act
        n = round(dur * FPS)
        prev: dict = {}
        worst = 0.0
        for f in range(n + 1):
            t = (f % n) / FPS  # last key == first key: seamless loop
            worst = max(worst, key_pose(rig, rest, fn(t, rest), f, prev))
        act.use_frame_range = True
        act.frame_start, act.frame_end = 0, n
        acts[name] = act
        tr = rig.animation_data.nla_tracks.new()
        tr.name = name
        tr.strips.new(name, 0, act)
        tr.mute = True
        rig.animation_data.action = None
        print(f"[people] clip {name}: {dur:.2f}s, {n + 1} keys, max IK overshoot {worst * 100:.1f} cm")
    return acts


# ------------------------------------------------------------------ previews


def render_previews(rig, meshes, outdir):
    """Night-ish Eevee renders: every character front / side / back, and per clip frames (scratch, not shipped)."""
    os.makedirs(outdir, exist_ok=True)
    sc = bpy.context.scene
    gap = 0.75
    rigs = []
    for i, ob in enumerate(meshes):
        r = rig.copy()
        r.animation_data_clear()
        r.animation_data_create()
        sc.collection.objects.link(r)
        r.location.x = (i - (len(meshes) - 1) / 2) * gap
        ob.parent = r
        ob.matrix_parent_inverse.identity()
        ob.modifiers["rig"].object = r
        rigs.append(r)
        # a stand-in torch on the right-hand socket, to check the prop axis (+Y of prop_R = aim)
        tm = bpy.data.meshes.new(f"torch{i}")
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.018, radius2=0.024, depth=0.2)
        bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(-90), 3, "X"))
        bm.to_mesh(tm)
        bm.free()
        to = bpy.data.objects.new(f"torch{i}", tm)
        sc.collection.objects.link(to)
        to.parent = r
        to.parent_type = "BONE"
        to.parent_bone = "prop_R"
        to.location = (0, -0.08 + 0.06, 0)
    rig.hide_render = True
    floor = bpy.data.meshes.new("floor")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=6)
    bm.to_mesh(floor)
    bm.free()
    fo = bpy.data.objects.new("floor", floor)
    fm = bpy.data.materials.new("floor")
    fm.use_nodes = True
    fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.05, 0.05, 0.055, 1)
    floor.materials.append(fm)
    sc.collection.objects.link(fo)

    def light(name, kind, loc, energy, color, size=1.0):
        d = bpy.data.lights.new(name, kind)
        d.energy = energy
        d.color = color
        if kind == "AREA":
            d.size = size
        o = bpy.data.objects.new(name, d)
        sc.collection.objects.link(o)
        o.location = loc
        o.rotation_mode = "QUATERNION"
        o.rotation_quaternion = (V((0, 0, 1.0)) - V(loc)).to_track_quat("-Z", "Y")
        return o

    light("key", "AREA", (-2.5, -4.0, 3.5), 900, (1.0, 0.92, 0.82), 3.0)
    light("rim", "AREA", (3.0, 3.5, 3.0), 500, (0.55, 0.7, 1.0), 2.0)
    light("fill", "AREA", (3.5, -3.0, 1.2), 160, (0.6, 0.7, 1.0), 3.0)
    sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.012, 0.014, 0.02, 1)
    cam_d = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            continue
    sc.view_settings.view_transform = "AgX"
    sc.render.resolution_x, sc.render.resolution_y = 1600, 800

    def shot(name, loc, look, lens=50, res=(1600, 800), ortho=None):
        sc.render.resolution_x, sc.render.resolution_y = res
        cam.location = loc
        cam.rotation_mode = "QUATERNION"
        cam.rotation_quaternion = (V(look) - V(loc)).to_track_quat("-Z", "Y")
        if ortho:
            cam_d.type = "ORTHO"
            cam_d.ortho_scale = ortho
        else:
            cam_d.type = "PERSP"
            cam_d.lens = lens
        sc.render.filepath = os.path.join(outdir, name + ".png")
        bpy.ops.render.render(write_still=True)

    def play(clip, frame):
        for r in rigs:
            act = bpy.data.actions[clip]
            r.animation_data.action = act
            if hasattr(r.animation_data, "action_slot") and act.slots:
                r.animation_data.action_slot = act.slots[0]
        sc.frame_set(frame)

    play("idle", 0)
    shot("front", (0, -9, 1.0), (0, 0, 0.9), ortho=4.2)
    shot("back", (0, 9, 1.0), (0, 0, 0.9), ortho=4.2)
    shot("three_q", (5.5, -7.5, 1.9), (0, 0, 0.85), lens=60)
    for i, k in enumerate(m.name for m in meshes):
        x = rigs[i].location.x
        shot(f"face_{k}", (x + 0.35, -1.1, 1.66), (x, 0, 1.63), lens=85, res=(600, 700))
        for o in meshes:
            o.hide_render = o is not meshes[i]
        shot(f"side_{k}", (x + 3.0, 0, 1.0), (x, 0, 0.9), ortho=2.1, res=(700, 900))
        for o in meshes:
            o.hide_render = False
    for clip in CLIPS:
        n = round(CLIPS[clip][0] * FPS)
        for j, f in enumerate(range(0, n, max(1, n // 4))[:4]):
            play(clip, f)
            shot(f"clip_{clip}_{j}", (6.0, -6.0, 1.6), (0, 0, 0.9), lens=50)
    print("[people] previews in", outdir)


# ------------------------------------------------------------------ main


def main():
    lib.reset()
    sc = bpy.context.scene
    sc.render.fps = FPS
    mat = bpy.data.materials.new("people")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.82
    ca = nt.nodes.new("ShaderNodeVertexColor")
    ca.layer_name = "Color"
    nt.links.new(ca.outputs["Color"], bsdf.inputs["Base Color"])
    if SRC:
        # CC0 bodies (scripts/blender/people_cc0.py); this also re-measures the skeleton before the rig is built
        sys.modules.setdefault("people", sys.modules[__name__])  # people_cc0 must see this module's globals
        import people_cc0  # noqa: E402

        meshes, _j = people_cc0.build_cast(SRC, mat)
    else:
        meshes = [build_character(kind, mat)[0] for kind in CHARS]
    rig = build_rig()
    for ob in meshes:
        ob.parent = rig
        md = ob.modifiers.new("rig", "ARMATURE")
        md.object = rig
        ob.data.calc_loop_triangles()
        print(f"[people] {ob.name}: {len(ob.data.loop_triangles)} tris, {len(ob.data.vertices)} verts")
    for act in list(bpy.data.actions):  # the CC0 sources bring their own clips; ship only ours
        if act.name not in CLIPS:
            bpy.data.actions.remove(act)
    make_clips(rig)
    bpy.ops.object.select_all(action="DESELECT")
    path = os.path.join(OUT, "people.glb")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=False,
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_def_bones=False,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_frame_step=1,
        export_optimize_animation_size=True,
        export_anim_slide_to_zero=True,
        export_vertex_color="MATERIAL",
        export_all_vertex_colors=False,
        export_morph=False,
        export_rest_position_armature=True,
        export_cameras=False,
        export_lights=False,
    )
    print(f"[people] wrote {path} {os.path.getsize(path) / 1024:.0f} KB")
    if PREVIEW:
        render_previews(rig, meshes, PREVIEW)


if __name__ == "__main__":
    main()
