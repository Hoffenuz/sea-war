# O'yin modellari: har model — bitta mesh, bitta material, ranglari uchlarda (COLOR_0), alfa — yaltiroqlik.
# Tumshuq +X, suv chizig'i Z = 0, 1 katak = 1 birlik. Burchaklardagi soya (AO) ham rangga pishiriladi.
# Ishlatish: blender -b --factory-startup --python-exit-code 1 -P blender/modellar/modellar.py -- <chiqish.glb> [namuna.png]
import math, os, random, sys
import bmesh, bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ARG = sys.argv[sys.argv.index("--") + 1:]
OUT, SHOW = os.path.abspath(ARG[0]), os.path.abspath(ARG[1]) if len(ARG) > 1 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


# rang va yaltiroqlik
C = {k: lin(h) + [g] for k, (h, g) in dict(
    qizil=("#a8301f", 0.5), kok=("#1f4f78", 0.5), sariq=("#e9a92f", 0.45), oq=("#f5efe3", 0.45), suvosti=("#5d2a22", 0.25), paluba=("#c08d58", 0.15),
    yogoch=("#8b5e38", 0.2), qora=("#262b33", 0.4), oyna=("#1c3f5a", 0.95), jez=("#d0a04c", 0.8), signal=("#d2392b", 0.5), kulrang=("#8d97a1", 0.5), toq=("#4a5560", 0.45),
    zang=("#6e3a22", 0.05), zang2=("#9a4f2a", 0.05), qoya=("#948a7b", 0.05), qoya2=("#7b7164", 0.05), olov=("#ffd58a", 0.9), qamish=("#8f9c4b", 0.1), qamish2=("#6f7f3a", 0.1),
    boshoq=("#6b4023", 0.05), shox=("#7a6248", 0.05), barg=("#8a9a5a", 0.05), barg2=("#a3ab6a", 0.05), qogoz=("#f3ead2", 0.1), charm=("#5a3524", 0.35), siyoh=("#1d2b3f", 0.3),
).items()}


class Part:
    """Bitta model: shakllar qo'shiladi, oxirida bitta mesh bo'ladi"""
    def __init__(self): self.bm = bmesh.new(); self.col = self.bm.loops.layers.float_color.new("Color")

    def paint(self, faces, color, smooth=False):
        for f in faces:
            f.smooth = smooth
            for l in f.loops: l[self.col] = C[color]
        return faces

    def faces(self, verts, faces, color, smooth=False):
        vs = [self.bm.verts.new(v) for v in verts]
        return self.paint([self.bm.faces.new([vs[i] for i in f]) for f in faces], color if isinstance(color, str) else color[0], smooth)

    def box(self, c, s, color, bevel=0.02, rot=None, top=None, taper=1.0):
        x, y, z = [k / 2 for k in s]
        m = Matrix.Translation(c) @ (rot or Matrix())
        v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x * taper, -y * taper, z), (x * taper, -y * taper, z), (x * taper, y * taper, z), (-x * taper, y * taper, z)]
        fs = self.faces([m @ Vector(p) for p in v], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], color)
        if bevel:
            # pastki qirralar ko'rinmaydi, faska faqat yuqoriga
            es = [e for e in {e for f in fs for e in f.edges} if not all((m.inverted() @ v.co).z < -z + 1e-5 for v in e.verts)]
            self.paint(bmesh.ops.bevel(self.bm, geom=es, offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)["faces"], color)
        if top: self.paint([f for f in self.bm.faces if f.is_valid and abs(f.calc_center_median().z - (c[2] + z)) < 1e-4 and abs(f.calc_center_median().x - c[0]) < x and abs(f.calc_center_median().y - c[1]) < y and f.normal.z != 0], top)

    def lathe(self, profile, color, loc=(0, 0, 0), seg=16, rot=None, cap=True):
        """profile: [(radius, z[, rang])] — rang shu halqadan keyingi belbog'niki"""
        m = Matrix.Translation(loc) @ (rot or Matrix()); rings = []
        for p in profile: rings.append([self.bm.verts.new(m @ Vector((p[0] * math.cos(2 * math.pi * k / seg), p[0] * math.sin(2 * math.pi * k / seg), p[1]))) for k in range(seg)])
        for i in range(len(rings) - 1):
            c = profile[i][2] if len(profile[i]) > 2 else color
            self.paint([self.bm.faces.new((rings[i][k], rings[i][(k + 1) % seg], rings[i + 1][(k + 1) % seg], rings[i + 1][k])) for k in range(seg)], c, True)
        if cap:
            self.paint([self.bm.faces.new(rings[-1])], profile[-1][2] if len(profile[-1]) > 2 else color)
            self.paint([self.bm.faces.new(rings[0][::-1])], profile[0][2] if len(profile[0]) > 2 else color)

    def rod(self, a, b, r, color, seg=5, r2=None):
        a, b = Vector(a), Vector(b); d = b - a
        self.lathe([(r, 0), (r if r2 is None else r2, d.length)], color, a, seg, d.to_track_quat("Z", "Y").to_matrix().to_4x4())

    def torus(self, loc, R, r, colors, rot=None, seg=12, sub=5):
        m = Matrix.Translation(loc) @ (rot or Matrix()); g = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            g.append([self.bm.verts.new(m @ Vector(((R + r * math.cos(2 * math.pi * j / sub)) * math.cos(a), (R + r * math.cos(2 * math.pi * j / sub)) * math.sin(a), r * math.sin(2 * math.pi * j / sub)))) for j in range(sub)])
        for i in range(seg): self.paint([self.bm.faces.new((g[i][j], g[(i + 1) % seg][j], g[(i + 1) % seg][(j + 1) % sub], g[i][(j + 1) % sub])) for j in range(sub)], colors[i * 4 // seg % len(colors)], True)

    def flag(self, x, y, z, w, h, colors, n=5):
        """Yelvizakdagi bayroq: ikki tomoni ham ko'rinadi"""
        for s, off in ((1, 0.003), (-1, -0.003)):
            for b, color in enumerate(colors):
                v, k = [], len(colors)
                for i in range(n):
                    t = i / (n - 1); yy = y + 0.05 * math.sin(t * 5.2) * (0.3 + t) + off
                    v += [(x - w * t, yy, z + h * (1 - b / k) - 0.03 * t), (x - w * t, yy, z + h * (1 - (b + 1) / k) - 0.03 * t)]
                self.faces(v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1)[::s] for i in range(n - 1)], color, True)

    def done(self, name, ao=0.5, reach=0.5, rays=28):
        bm = self.bm; bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.normal_update()
        tree, rnd, dirs = BVHTree.FromBMesh(bm), random.Random(5), []
        while len(dirs) < rays:
            d = Vector([rnd.uniform(-1, 1) for _ in range(3)])
            if 0.1 < d.length < 1: dirs.append(d.normalized())
        if ao:
            for f in bm.faces:
                for l in f.loops:
                    n = l.vert.normal if f.smooth else f.normal; p = l.vert.co.lerp(f.calc_center_median(), 0.12) + f.normal * 0.004; hit = 0.0; total = 0
                    for d in dirs:
                        q = d if d.dot(n) > 0 else -d; total += 1
                        r = tree.ray_cast(p, q, reach)
                        if r[0] is not None: hit += 1 - r[3] / reach
                    k = 1 - ao * min(1, 1.5 * hit / total); c = l[self.col]; l[self.col] = (c[0] * k, c[1] * k, c[2] * k, c[3])
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(shared); me.color_attributes.active_color_index = me.color_attributes.render_color_index = 0
        o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
        print("MODEL", name, "uchburchak", len(me.polygons), "o'lcham", [round(x, 2) for x in o.dimensions]); return o


shared = bpy.data.materials.new("umumiy"); shared.use_nodes = True
RX = lambda a: Matrix.Rotation(a, 4, "X")
RY = lambda a: Matrix.Rotation(a, 4, "Y")
RZ = lambda a: Matrix.Rotation(a, 4, "Z")
UP = -0.035                            # paluba bortdan shuncha past


def hull(p, L, W, H, color, ns=17, ports=0):
    """Korpus: suv osti, oq chiziq, bort va ustki oq hoshiya; ichida paluba. Qaytaradi: (x → yarim eni, balandligi)"""
    def at(t):
        w = W * (1 - max(0, (t - 0.52) / 0.48) ** 2.4) * (1 - 0.42 * max(0, (0.2 - t) / 0.2) ** 2.2)
        top = H * (1 + 0.62 * max(0, (t - 0.45) / 0.55) ** 2 + 0.16 * max(0, (0.3 - t) / 0.3) ** 2)
        return max(w, 0.014), top, 0.13 * L / 2 * max(0, (t - 0.6) / 0.4) ** 2 - 0.05 * max(0, (0.12 - t) / 0.12)
    bands = ["suvosti", "suvosti", "oq", color, color, "oq", "oq"]
    rings, deck = [], []
    for i in range(ns):
        t = i / (ns - 1); x = (t - 0.5) * L; w, top, rake = at(t); sec = [(-0.25, -0.17), (-0.74, -0.1), (-0.9, 0.035), (-0.915, 0.065), (-0.98, top * 0.62), (-1.0, top), (-1.035, top + 0.035), (-0.93, top + 0.035)]
        X = lambda z: x + rake * max(-0.4, z / top)
        rings.append([p.bm.verts.new((X(z), y * w, z)) for y, z in sec] + [p.bm.verts.new((X(z), -y * w, z)) for y, z in sec[::-1]]); deck.append((x + rake, w * 0.94, top + UP))
    n = len(rings[0]); half = n // 2
    for i in range(ns - 1):
        for k in range(n - 1):
            if k == half - 1: continue
            b = bands[k] if k < half - 1 else bands[n - 2 - k]
            p.paint([p.bm.faces.new((rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k])[::-1])], b, 0 < k < n - 2 and b == color)
        p.paint([p.bm.faces.new((rings[i][n - 1], rings[i][0], rings[i + 1][0], rings[i + 1][n - 1])[::-1])], "suvosti")
    for r, s in ((rings[0], 1), (rings[-1], -1)):
        for k in range(half - 1): p.paint([p.bm.faces.new((r[k], r[k + 1], r[n - 2 - k], r[n - 1 - k])[::s])], bands[k])
    v = [q for x, w, z in deck for q in ((x, -w, z), (x, w, z))]
    p.faces(v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(ns - 1)], "paluba")
    v = [q for x, w, z in deck for s in (-1, 1) for q in ((x, s * w * 0.99, z), (x, s * w * 0.99, z + 0.07))]   # bortning ichki tomoni
    p.faces(v, [(4 * i, 4 * i + 1, 4 * i + 5, 4 * i + 4) for i in range(ns - 1)] + [(4 * i + 2, 4 * i + 6, 4 * i + 7, 4 * i + 3) for i in range(ns - 1)], "oq")
    for q in range(ports):
        t = 0.17 + 0.40 * q / max(1, ports - 1); x = (t - 0.5) * L; w, top, _ = at(t)
        for s in (-1, 1): p.lathe([(0.032, 0, "jez"), (0.032, 0.012, "jez"), (0.022, 0.013, "oyna")], "oyna", (x, s * w * 0.965, top * 0.66), 8, RX(-s * math.pi / 2))
    w, top, rake = at(0.9)
    for s in (-1, 1): p.box((0.4 * L + rake * 0.7, s * (w * 0.97 + 0.01), top * 0.72), (0.02, 0.018, 0.1), "qora", 0); p.box((0.4 * L + rake * 0.7, s * (w * 0.97 + 0.014), top * 0.72 - 0.05), (0.08, 0.018, 0.022), "qora", 0)
    return lambda x: at(x / L + 0.5)


def gun(p, x, z, s=1.0, back=False):
    d = -1 if back else 1
    p.lathe([(0.115 * s, 0), (0.115 * s, 0.025 * s)], "toq", (x, 0, z), 12)
    p.lathe([(0.088 * s, 0.025 * s), (0.092 * s, 0.085 * s), (0.055 * s, 0.13 * s)], "kulrang", (x, 0, z), 10)
    r = RY(d * math.radians(74))
    p.lathe([(0.026 * s, 0), (0.021 * s, 0.27 * s), (0.032 * s, 0.275 * s), (0.032 * s, 0.31 * s), (0.012 * s, 0.311 * s)], "toq", (x + d * 0.03 * s, 0, z + 0.08 * s), 8, r)


def windows(p, x, y, z, w, n, h=0.06, side=False):
    """Oynalar qatori: old (x tekislikda) yoki yon tomonlarda"""
    for i in range(n):
        o = (i - (n - 1) / 2) * w
        if side:
            for s in (-1, 1): p.box((x + o, s * y, z), (w * 0.62, 0.012, h), "oyna", 0)
        else: p.box((x, y + o, z), (0.012, w * 0.72, h), "oyna", 0)


def funnel(p, x, z, r, h, color, band="oq"):
    t = RY(-0.07)
    p.lathe([(r * 1.12, 0, "qora"), (r * 1.12, 0.03, color), (r, 0.032, color), (r * 0.96, h * 0.52, band), (r * 0.95, h * 0.68, color), (r * 0.93, h * 0.84, "qora"), (r * 1.02, h * 0.85, "qora"), (r * 1.02, h, "qora"), (r * 0.78, h, "qora"), (r * 0.74, h * 0.9, "qora")], "qora", (x, 0, z), 14, t)


def mast(p, x, z, h, yards=1, nest=False):
    p.rod((x, 0, z), (x, 0, z + h), 0.02, "yogoch", 6, 0.011)
    for i in range(yards): p.rod((x, -0.16 + 0.05 * i, z + h * (0.72 + 0.14 * i)), (x, 0.16 - 0.05 * i, z + h * (0.72 + 0.14 * i)), 0.009, "yogoch", 4)
    if nest: p.lathe([(0.03, 0), (0.05, 0.05), (0.045, 0.05)], "oq", (x, 0, z + h * 0.5), 8)


def boat(p, x, y, z, s=1.0):
    """Qutqaruv qayig'i: oq korpus, ustida brezent"""
    for k, (t0, c) in enumerate((("past", "oq"), ("ust", "signal"))):
        v, f, n = [], [], 7
        for i in range(n):
            t = i / (n - 1) * 2 - 1; w = 0.045 * s * math.sqrt(max(0, 1 - abs(t) ** 2.4)) + 0.002; X = x + t * 0.13 * s
            v += [(X, y - w, z), (X, y - w * 0.5, z - 0.05 * s), (X, y + w * 0.5, z - 0.05 * s), (X, y + w, z)] if k == 0 else [(X, y - w, z), (X, y, z + 0.022 * s), (X, y, z + 0.022 * s), (X, y + w, z)]
        for i in range(n - 1):
            for q in range(3):
                if k and q == 1: continue
                a = 4 * i + q; f.append((a, a + 1, a + 5, a + 4) if k == 0 else (a, a + 4, a + 5, a + 1))
        p.faces(v, f, c, True)
    for dx in (-0.08, 0.08): p.rod((x + dx * s, y, z - 0.09 * s), (x + dx * s, y, z - 0.03 * s), 0.009, "toq", 4)


# ---------------------------------------------------------------- kemalar
def flagman():
    p = Part(); hull(p, 3.6, 0.34, 0.27, "qizil", 19, 8); z = 0.27 + UP
    # Eshkak g'ildirak qutilari: paroxodning belgisi, tepadan ham taniladi
    for s in (-1, 1):
        n, R, x0 = 9, 0.30, -0.18; a = [math.pi * i / (n - 1) for i in range(n)]
        v = [(x0 + R * math.cos(t), s * 0.33, 0.10 + R * math.sin(t)) for t in a] + [(x0 + R * math.cos(t), s * 0.455, 0.10 + R * math.sin(t)) for t in a]
        o = s > 0
        p.faces(v, [((i, i + 1, n + i + 1, n + i) if o else (n + i, n + i + 1, i + 1, i)) for i in range(n - 1)], "sariq", True)
        p.faces(v, [tuple(range(n, 2 * n)) if not o else tuple(range(2 * n - 1, n - 1, -1))], "oq")
        for i in range(1, n - 1): p.box((x0 + 0.17 * math.cos(a[i]), s * 0.458, 0.10 + 0.17 * math.sin(a[i])), (0.17, 0.012, 0.022), "qizil", 0, RY(-a[i]))
        p.lathe([(0.07, 0, "jez"), (0.055, 0.02, "jez")], "jez", (x0, s * 0.455, 0.115), 10, RX(-s * math.pi / 2))
        p.box((x0, s * 0.39, 0.06), (0.72, 0.14, 0.03), "yogoch", 0)
    p.box((-0.42, 0, z + 0.1), (1.5, 0.46, 0.2), "oq", 0.018, top="paluba"); windows(p, -0.42, 0.232, z + 0.11, 0.17, 8, 0.07, True)
    p.box((-0.34, 0, z + 0.285), (0.98, 0.4, 0.17), "oq", 0.018, top="paluba"); windows(p, -0.30, 0.202, z + 0.295, 0.16, 5, 0.06, True); windows(p, 0.152, 0, z + 0.295, 0.1, 3)
    p.box((-0.02, 0, z + 0.45), (0.30, 0.36, 0.16), "oq", 0.018); windows(p, 0.132, 0, z + 0.465, 0.085, 4, 0.065); windows(p, -0.02, 0.182, z + 0.465, 0.12, 2, 0.065, True)
    p.box((-0.01, 0, z + 0.545), (0.38, 0.44, 0.03), "qizil", 0.012)
    p.lathe([(0.035, 0), (0.035, 0.05), (0.028, 0.055)], "jez", (0.06, 0, z + 0.56), 8)
    funnel(p, -0.48, z + 0.37, 0.115, 0.5, "sariq", "qizil"); p.rod((-0.62, 0.0, z + 0.37), (-0.64, 0, z + 0.78), 0.014, "jez", 5)
    for x in (-0.78, -0.98):
        for s in (-1, 1): boat(p, x + 0.02, s * 0.2, z + 0.31, 0.8)
    mast(p, 0.72, z, 1.0, 2, True); mast(p, -1.36, z, 0.82, 1)
    p.rod((0.72, 0, z + 0.96), (1.72, 0, 0.46), 0.005, "qora", 3); p.rod((0.72, 0, z + 0.96), (0.1, 0, z + 0.56), 0.005, "qora", 3); p.rod((-1.36, 0, z + 0.78), (-0.5, 0, z + 0.84), 0.005, "qora", 3)
    gun(p, 1.12, z + 0.015, 1.25); gun(p, -1.1, z, 1.0, True)
    p.box((0.47, 0, z + 0.035), (0.26, 0.24, 0.07), "yogoch", 0.012); p.box((0.47, 0, z + 0.075), (0.22, 0.2, 0.015), "charm", 0)
    for x, y in ((0.86, 0.14), (0.88, -0.13)): p.box((x, y, z + 0.045), (0.09, 0.09, 0.09), "yogoch", 0.008, RZ(0.3 * y * 9))
    p.lathe([(0.03, 0), (0.045, 0.06), (0.045, 0.075)], "jez", (1.42, 0, z + 0.06), 8)
    for s in (-1, 1): p.torus((0.14, s * 0.215, z + 0.43), 0.035, 0.011, ["signal", "oq"], RX(math.pi / 2), 8, 4)
    p.rod((-1.72, 0, z + 0.02), (-1.78, 0, z + 0.36), 0.01, "yogoch", 4); p.flag(-1.78, 0, z + 0.16, 0.22, 0.19, ["kok", "sariq", "kok"])
    p.flag(0.72, 0, z + 0.98, 0.20, 0.07, ["signal"], 4)
    return p.done("kema_flagman")


def kreyser():
    p = Part(); hull(p, 2.68, 0.30, 0.22, "kok", 17, 6); z = 0.22 + UP
    p.box((-0.30, 0, z + 0.08), (1.0, 0.4, 0.16), "oq", 0.016, top="paluba"); windows(p, -0.30, 0.202, z + 0.09, 0.16, 5, 0.055, True)
    p.box((0.0, 0, z + 0.25), (0.32, 0.34, 0.18), "oq", 0.018); windows(p, 0.162, 0, z + 0.27, 0.08, 4, 0.06); windows(p, 0, 0.172, z + 0.27, 0.13, 2, 0.06, True)
    p.box((0.0, 0, z + 0.352), (0.40, 0.42, 0.028), "kok", 0.01); p.box((-0.04, 0, z + 0.4), (0.14, 0.14, 0.07), "kulrang", 0.012); p.lathe([(0.03, 0), (0.045, 0.05)], "jez", (0.1, 0, z + 0.365), 8)
    funnel(p, -0.36, z + 0.15, 0.1, 0.40, "signal", "oq")
    for s in (-1, 1): boat(p, -0.64, s * 0.16, z + 0.25, 0.75)
    mast(p, 0.44, z, 0.74, 2); p.rod((0.44, 0, z + 0.7), (1.26, 0, 0.36), 0.005, "qora", 3); p.rod((0.44, 0, z + 0.7), (-0.34, 0, z + 0.52), 0.005, "qora", 3)
    gun(p, 0.78, z + 0.01, 1.1); gun(p, -1.0, z, 0.9, True)
    p.box((0.55, 0.0, z + 0.03), (0.1, 0.2, 0.06), "yogoch", 0.01)
    for s in (-1, 1): p.torus((-0.30, s * 0.212, z + 0.125), 0.032, 0.01, ["signal", "oq"], RX(math.pi / 2), 8, 4)
    p.rod((-1.27, 0, z + 0.02), (-1.32, 0, z + 0.28), 0.009, "yogoch", 4); p.flag(-1.32, 0, z + 0.13, 0.24, 0.14, ["kok", "sariq", "kok"])
    return p.done("kema_kreyser")


def korvet():
    p = Part(); hull(p, 1.78, 0.27, 0.19, "toq", 15, 4); z = 0.19 + UP
    p.box((-0.16, 0, z + 0.075), (0.62, 0.35, 0.15), "oq", 0.016, top="paluba"); windows(p, -0.18, 0.177, z + 0.085, 0.15, 3, 0.05, True)
    p.box((-0.02, 0, z + 0.225), (0.26, 0.28, 0.15), "oq", 0.016); windows(p, 0.132, 0, z + 0.24, 0.075, 3, 0.055); windows(p, -0.02, 0.142, z + 0.24, 0.11, 2, 0.055, True)
    p.box((-0.02, 0, z + 0.31), (0.33, 0.35, 0.025), "signal", 0.01)
    p.lathe([(0.05, 0), (0.035, 0.05), (0.03, 0.27)], "kulrang", (-0.33, 0, z + 0.15), 8)
    p.box((-0.58, 0, z + 0.04), (0.17, 0.2, 0.08), "yogoch", 0.012); p.rod((-0.58, 0, z + 0.08), (-0.72, 0, z + 0.2), 0.012, "toq", 5)
    gun(p, 0.46, z + 0.01, 0.95); p.torus((-0.42, 0.184, z + 0.09), 0.03, 0.01, ["signal", "oq"], RX(math.pi / 2), 8, 4); p.torus((-0.42, -0.184, z + 0.09), 0.03, 0.01, ["signal", "oq"], RX(math.pi / 2), 8, 4)
    p.rod((0.06, 0.1, z + 0.32), (0.06, 0.1, z + 0.6), 0.008, "toq", 4)
    p.rod((-0.84, 0, z + 0.02), (-0.88, 0, z + 0.25), 0.008, "yogoch", 4); p.flag(-0.88, 0, z + 0.12, 0.19, 0.12, ["kok", "sariq", "kok"], 4)
    o = p.done("kema_korvet")
    # Sonar diski alohida: markazi (−0.33, 0, 0.575), o'yinda aylanadi
    q = Part(); q.lathe([(0.028, -0.02), (0.028, 0.02)], "toq", seg=8); t = Matrix.Translation((0.02, 0, 0.06)) @ RY(math.radians(62))
    q.lathe([(0.02, 0.0, "kulrang"), (0.13, 0.055, "sariq"), (0.15, 0.06, "sariq"), (0.125, 0.065, "sariq"), (0.02, 0.018, "sariq")], "sariq", seg=14, rot=t); q.rod(t @ Vector((0, 0, 0.018)), t @ Vector((0, 0, 0.12)), 0.007, "toq", 4)
    q.done("korvet_sonar_burish", 0.35)
    return o


def kater():
    p = Part(); hull(p, 0.84, 0.23, 0.15, "sariq", 11, 0); z = 0.15 + UP
    p.box((-0.05, 0, z + 0.075), (0.27, 0.27, 0.15), "oq", 0.018); windows(p, 0.087, 0, z + 0.095, 0.085, 3, 0.06); windows(p, -0.05, 0.137, z + 0.095, 0.11, 2, 0.055, True)
    p.box((-0.05, 0, z + 0.162), (0.34, 0.33, 0.026), "kok", 0.01)
    p.lathe([(0.028, 0), (0.034, 0.045), (0.02, 0.05)], "jez", (0.05, 0, z + 0.172), 8)
    p.lathe([(0.035, 0), (0.03, 0.1, "qora"), (0.03, 0.13, "qora")], "signal", (-0.13, 0.07, z + 0.17), 8)
    p.box((0.24, 0, z + 0.02), (0.11, 0.13, 0.04), "yogoch", 0.01); p.box((-0.30, 0, z + 0.025), (0.11, 0.22, 0.05), "yogoch", 0.01)
    for s in (-1, 1): p.torus((-0.05, s * 0.147, z + 0.04), 0.032, 0.011, ["signal", "oq"], RX(math.pi / 2), 8, 4)
    p.rod((-0.37, 0, z), (-0.39, 0, z + 0.34), 0.009, "yogoch", 4); p.flag(-0.39, 0, z + 0.19, 0.19, 0.13, ["signal"], 4)
    return p.done("kema_kater")


# ---------------------------------------------------------------- belgilar va manzara
def buoy():
    p = Part(); p.lathe([(0.08, -0.13), (0.25, -0.06), (0.295, 0.02, "oq"), (0.295, 0.06, "signal"), (0.25, 0.12, "oq"), (0.13, 0.15, "oq"), (0.05, 0.38, "jez"), (0.06, 0.39, "jez"), (0.03, 0.43, "jez")], "signal", seg=10)  # jangda 50 tagacha, soyasi bilan ikki marta chiziladi
    for k in range(3): a = 2 * math.pi * k / 3; p.rod((0.2 * math.cos(a), 0.2 * math.sin(a), 0.12), (0.05 * math.cos(a), 0.05 * math.sin(a), 0.36), 0.011, "jez", 3)
    return p.done("belgi_buy", 0.35)


def hit():                              # yo'nalishni oshkor qilmaydi: har tomondan bir xil
    p = Part(); p.lathe([(0.37, -0.02, "zang"), (0.31, 0.05, "zang2"), (0.17, 0.11, "qora"), (0.06, 0.09, "qora")], "qora", seg=14)
    for k in range(5):
        a = 2 * math.pi * k / 5 + 0.3; d = Vector((math.cos(a), math.sin(a), 0))
        p.box(d * 0.2 + Vector((0, 0, 0.17)), (0.035, 0.085, 0.34), "yogoch" if k % 2 else "zang2", 0, RZ(a) @ RY(0.5), taper=0.55)
    p.rod((0, 0, 0.05), (0, 0, 0.72), 0.012, "qora", 5); p.flag(0, 0, 0.5, 0.3, 0.2, ["signal"], 4); p.flag(0, 0, 0.5, -0.3, 0.2, ["signal"], 4)
    return p.done("belgi_tegish", 0.45)


def lighthouse():
    p = Part(); R = lambda z: 0.25 - 0.075 * z / 1.12; prof = []
    for k in range(5): prof += [(R(k * 0.224), k * 0.224, "oq" if k % 2 == 0 else "signal")]
    p.lathe([(0.33, -0.02, "qoya"), (0.33, 0.05, "qoya"), (0.26, 0.05, "qoya")] + [(r, z + 0.05, c) for r, z, c in prof] + [(R(1.12), 1.17, "qora")], "oq", seg=20)
    p.lathe([(0.17, 0), (0.255, 0.035), (0.255, 0.06), (0.12, 0.06)], "qora", (0, 0, 1.15), 16); p.torus((0, 0, 1.285), 0.245, 0.008, ["qora"], None, 16, 4)
    for k in range(8): a = math.pi * k / 4; p.rod((0.245 * math.cos(a), 0.245 * math.sin(a), 1.2), (0.245 * math.cos(a), 0.245 * math.sin(a), 1.285), 0.007, "qora", 3)
    p.lathe([(0.115, 0), (0.115, 0.17)], "olov", (0, 0, 1.21), 12); p.lathe([(0.17, 0), (0.15, 0.04), (0.02, 0.15), (0.02, 0.2)], "signal", (0, 0, 1.38), 14)
    for k in range(6): a = math.pi * k / 3; p.rod((0.12 * math.cos(a), 0.12 * math.sin(a), 1.2), (0.12 * math.cos(a), 0.12 * math.sin(a), 1.39), 0.009, "qora", 3)
    p.box((0, -0.25, 0.14), (0.11, 0.05, 0.2), "yogoch", 0.012); p.box((0, -0.215, 0.5), (0.06, 0.04, 0.09), "oyna", 0); p.box((0, -0.185, 0.86), (0.05, 0.04, 0.08), "oyna", 0)
    return p.done("manzara_mayoq")


def rock(p, x, y, s, sub, rnd, squash=0.85):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); sd = rnd.random() * 50; v = []
    for q in bm.verts:
        n = math.sin(q.co.x * 3.1 + sd) * math.cos(q.co.y * 2.7 + sd * 1.7) + 0.6 * math.sin(q.co.z * 4.3 + sd) + 0.35 * math.sin(q.co.x * 7 + q.co.y * 5 + sd); c = q.co * (1 + 0.15 * n); c.z = max(c.z, -0.2); v.append((x + c.x * s, y + c.y * s * 0.95, 0.02 + c.z * s * squash))
    f = [tuple(q.index for q in g.verts) for g in bm.faces]; bm.free(); fs = p.faces(v, f, "qoya")
    for g in fs:
        if rnd.random() < 0.35: p.paint([g], "qoya2")


def rocks():
    p, rnd = Part(), random.Random(11)
    for x, y, s, sub in ((0.03, 0.0, 0.40, 2), (-0.25, 0.2, 0.23, 1), (0.24, -0.24, 0.25, 1), (0.28, 0.24, 0.12, 1)): rock(p, x, y, s, sub, rnd)
    return p.done("manzara_qoya", 0.55)


def reeds():
    p, rnd = Part(), random.Random(3)
    for k in range(13):
        a, r = rnd.random() * 6.28, 0.03 + rnd.random() * 0.17; x, y, h = r * math.cos(a), r * math.sin(a), 0.42 + rnd.random() * 0.36; lx, ly = 0.11 * math.cos(a), 0.11 * math.sin(a)
        if k < 5: p.rod((x, y, 0), (x + lx * 0.4, y + ly * 0.4, h), 0.009, "qamish2", 3); p.lathe([(0.008, 0), (0.021, 0.02), (0.021, 0.1), (0.006, 0.13)], "boshoq", (x + lx * 0.4, y + ly * 0.4, h), 6)
        else:
            s = Vector((-math.sin(a), math.cos(a), 0)) * 0.02; b, m, t = Vector((x, y, 0)), Vector((x + lx * 0.4, y + ly * 0.4, h * 0.6)), Vector((x + lx * 1.5, y + ly * 1.5, h * 0.95))
            for q in (1, -1): p.faces([b - s, b + s, m + s, m - s, t], [(0, 1, 2, 3)[::q], (3, 2, 4)[::q]], "qamish" if k % 2 else "qamish2")
    return p.done("manzara_qamish", 0.5, 0.25)


def saxaul():
    p, rnd = Part(), random.Random(8)
    def grow(a, d, l, r, n):
        b = a + d * l; p.rod(a, b, r, "shox", 5, r * 0.65)
        if n == 0: return rock_leaf(b)
        for _ in range(2 if n > 1 else 2): grow(b, (d + Vector((rnd.uniform(-0.9, 0.9), rnd.uniform(-0.9, 0.9), rnd.uniform(-0.1, 0.5)))).normalized(), l * 0.68, r * 0.62, n - 1)
    def rock_leaf(c):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1); s = rnd.uniform(0.07, 0.11); v = [(c.x + q.co.x * s * 1.25, c.y + q.co.y * s * 1.25, c.z + q.co.z * s * 0.7) for q in bm.verts]; f = [tuple(q.index for q in g.verts) for g in bm.faces]; bm.free()
        p.faces([Vector(q) + Vector((rnd.uniform(-0.015, 0.015),) * 3) for q in v], f, rnd.choice(["barg", "barg2"]))
    grow(Vector((0, 0, -0.02)), Vector((0.25, 0.1, 1)).normalized(), 0.2, 0.035, 2); grow(Vector((0.02, 0.03, -0.02)), Vector((-0.6, -0.3, 1)).normalized(), 0.16, 0.026, 1)
    return p.done("manzara_saksovul", 0.55, 0.3)


# ---------------------------------------------------------------- stol buyumlari
def lamp():
    p = Part(); p.lathe([(0.86, 0), (0.94, 0.06), (0.9, 0.14), (0.52, 0.24), (0.36, 0.36), (0.58, 0.5), (0.66, 0.7), (0.56, 0.88), (0.3, 0.95), (0.3, 1.02), (0.4, 1.04), (0.4, 1.1)], "jez", seg=28)
    p.lathe([(0.06, 0), (0.13, 0.01), (0.13, 0.05), (0.05, 0.06)], "jez", (0.66, 0, 1.0), 10, RY(math.pi / 2)); p.rod((0.3, 0, 1.0), (0.67, 0, 1.0), 0.025, "jez", 6); p.done("buyum_chiroq", 0.45, 0.8)
    p = Part(); p.lathe([(0.33, 1.08), (0.5, 1.42), (0.53, 1.66), (0.36, 2.15), (0.28, 2.7)], "olov", seg=20); p.done("buyum_chiroq_shisha", 0)


def compass():
    p = Part(); p.lathe([(0.56, 0), (0.62, 0.05), (0.62, 0.17), (0.57, 0.22), (0.5, 0.22), (0.49, 0.15, "qogoz"), (0.02, 0.15, "qogoz")], "jez", seg=28)
    for k in range(8): a = math.pi * k / 4; p.box((0.38 * math.cos(a), 0.38 * math.sin(a), 0.153), (0.13 if k % 2 == 0 else 0.07, 0.022, 0.004), "siyoh", 0, RZ(a))
    p.faces([(-0.05, 0, 0.175), (0.05, 0, 0.175), (0, 0.36, 0.175)], [(0, 1, 2)], "signal"); p.faces([(0.05, 0, 0.175), (-0.05, 0, 0.175), (0, -0.36, 0.175)], [(0, 1, 2)], "siyoh"); p.lathe([(0.035, 0.15), (0.035, 0.19), (0.015, 0.2)], "jez", seg=8)
    p.torus((0, 0.72, 0.09), 0.1, 0.022, ["jez"], None, 12, 5); p.done("buyum_kompas", 0.5, 0.5)


def spyglass():
    p = Part(); p.lathe([(0.1, 0, "jez"), (0.13, 0.03, "jez"), (0.13, 0.1, "jez"), (0.1, 0.13, "jez"), (0.1, 0.72, "jez"), (0.135, 0.74, "jez"), (0.135, 0.82, "charm"), (0.13, 0.83, "charm"), (0.13, 1.5, "jez"), (0.165, 1.52, "jez"), (0.165, 1.62, "charm"), (0.16, 1.63, "charm"), (0.17, 2.35, "jez"), (0.2, 2.38, "jez"), (0.2, 2.55, "jez"), (0.165, 2.55, "oyna")], "oyna", (-1.25, 0, 0.2), 18, RY(math.pi / 2)); p.done("buyum_durbin", 0.4, 0.4)


for build in (flagman, kreyser, korvet, kater, buoy, hit, lighthouse, rocks, reeds, saxaul, lamp, compass, spyglass): build()

if SHOW:                                # tekshiruv uchun bitta varaqda hamma model
    spots = {"kema_flagman": (0, 3.2), "kema_kreyser": (3.6, 3.2), "kema_korvet": (0, 1.9), "korvet_sonar_burish": (-0.33, 1.9, 0.575), "kema_kater": (1.7, 1.9), "belgi_buy": (2.8, 1.9), "belgi_tegish": (3.7, 1.9), "manzara_mayoq": (4.7, 1.9),
             "manzara_qoya": (-1.2, 0.4), "manzara_qamish": (-0.2, 0.4), "manzara_saksovul": (0.8, 0.4), "buyum_chiroq": (2.2, 0.2), "buyum_chiroq_shisha": (2.2, 0.2), "buyum_kompas": (3.8, 0.2), "buyum_durbin": (5.2, -0.2)}
    nt = shared.node_tree; b = nt.nodes["Principled BSDF"]; a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"; nt.links.new(a.outputs["Color"], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = 0.5
    old = {}
    for o in list(scene.collection.objects): s = spots[o.name]; old[o] = o.location.copy(); o.location = (s[0], s[1], s[2] if len(s) > 2 else 0)
    cam = bpy.data.objects.new("k", bpy.data.cameras.new("k")); scene.collection.objects.link(cam); scene.camera = cam; cam.data.type = "ORTHO"; cam.data.ortho_scale = 8.6; cam.location = (1.9, -9.0, 8.2); cam.rotation_euler = (math.radians(54), 0, 0)
    sun = bpy.data.objects.new("q", bpy.data.lights.new("q", "SUN")); scene.collection.objects.link(sun); sun.data.energy = 3.4; sun.rotation_euler = (math.radians(42), math.radians(-28), 0)
    w = bpy.data.worlds.new("w"); scene.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (0.5, 0.62, 0.72, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    scene.render.engine = "BLENDER_EEVEE"; scene.render.resolution_x, scene.render.resolution_y = 1700, 1000; scene.render.filepath = SHOW; scene.view_settings.view_transform = "Standard"; bpy.ops.render.render(write_still=True)
    for o, l in old.items(): o.location = l
    for o in (cam, sun): bpy.data.objects.remove(o)
    nt.nodes.remove(a)

for o in scene.collection.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_animations=False,
                          export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_materials="EXPORT")
print("TAYYOR", OUT, os.path.getsize(OUT) // 1024, "KB")
