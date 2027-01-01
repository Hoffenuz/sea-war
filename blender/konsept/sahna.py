# Konsept-kadr: "jonli maket" — qatlamli dengiz xaritasi, suv oqqan zinalar, buylar, kemalar.
# Ishlatish: blender -b --factory-startup --python-exit-code 1 -P blender/konsept/sahna.py -- <maket|xarita|kino> <chiqish.png> [eni] [namuna]
import bpy, json, math, os, random, sys
import numpy as np
from mathutils import Vector, Matrix

ARG = sys.argv[sys.argv.index("--") + 1:]
MODE, OUT = ARG[0], ARG[1]
WIDTH = int(ARG[2]) if len(ARG) > 2 else 1600
SAMPLES = int(ARG[3]) if len(ARG) > 3 else 48
HERE = os.path.dirname(os.path.abspath(__file__))
ST = json.load(open(os.path.join(HERE, "holat.json"), encoding="utf8"))
N = ST["W"]
PAPER = MODE == "xarita"
STEP = 0.0 if PAPER else 0.42      # zina balandligi
RES = 20                           # bitta katakka to'g'ri keladigan bo'linma
SEA = 2 * STEP + 0.16              # o'z xaritamizdagi dengiz sathi
FONT = "C:/Windows/Fonts/georgiab.ttf"
random.seed(4); rng = np.random.default_rng(4)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
font = bpy.data.fonts.load(FONT)

def hexc(h, a=1.0):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (a,)

def col3(h): return np.array(hexc(h)[:3])

def mat(name, color="#ffffff", rough=0.6, metal=0.0, emit=0.0, attr=None, alpha=1.0, bump=None, coat=0.0, noise=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexc(color); b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal; b.inputs["Coat Weight"].default_value = coat
    if emit: b.inputs["Emission Color"].default_value = hexc(color); b.inputs["Emission Strength"].default_value = emit
    src = None
    if attr:
        a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = attr; src = a.outputs["Color"]
        if alpha < 1: nt.links.new(a.outputs["Alpha"], b.inputs["Alpha"]); m.surface_render_method = "BLENDED"
    if noise:                       # (kuch, masshtab, ikkinchi rang)
        tc = nt.nodes.new("ShaderNodeTexCoord"); n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = noise[1]; n.inputs["Detail"].default_value = 6
        nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
        r = nt.nodes.new("ShaderNodeValToRGB"); r.color_ramp.elements[0].position = 0.42; r.color_ramp.elements[1].position = 0.62
        mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"
        nt.links.new(n.outputs["Fac"], r.inputs["Fac"]); ml = nt.nodes.new("ShaderNodeMath"); ml.operation = "MULTIPLY"; ml.inputs[1].default_value = noise[0]
        nt.links.new(r.outputs["Color"], ml.inputs[0]); nt.links.new(ml.outputs[0], mx.inputs["Factor"])
        if src: nt.links.new(src, mx.inputs[6])
        else: mx.inputs[6].default_value = hexc(color)
        mx.inputs[7].default_value = hexc(noise[2]); src = mx.outputs[2]
    if src: nt.links.new(src, b.inputs["Base Color"])
    if bump:                        # (kuch, masshtab)
        tc = nt.nodes.new("ShaderNodeTexCoord"); n = nt.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = bump[1]; n.inputs["Detail"].default_value = 5
        nt.links.new(tc.outputs["Object"], n.inputs["Vector"])
        bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump[0]; bp.inputs["Distance"].default_value = 0.08
        nt.links.new(n.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m

M = dict(
    wood=mat("yogoch", "#7a5636", 0.5, bump=(0.12, 18), noise=(0.45, 2.2, "#5a3c24")),
    table=mat("stol", "#4a3021", 0.4, bump=(0.1, 6), noise=(0.5, 0.7, "#38231a"), coat=0.3),
    brass=mat("jez", "#c79a4b", 0.28, 0.9),
    hull=mat("korpus", "#a33125", 0.5), navy=mat("korpus2", "#1f4f78", 0.5), white=mat("oq", "#f3ece0", 0.5), deck=mat("paluba", "#b98652", 0.7, bump=(0.2, 20)),
    dark=mat("qora", "#23272e", 0.5), yellow=mat("sariq", "#e9a92f", 0.5), red=mat("qizil", "#d2392b", 0.45), glass=mat("oyna", "#17344a", 0.12),
    rust=mat("zang", "#9a4f2a", 0.9, bump=(0.6, 9), noise=(0.9, 4, "#5b2c19")), rust2=mat("zang2", "#6e3a22", 0.95, bump=(0.6, 9), noise=(0.8, 5, "#b06a3c")),
    rock=mat("qoya", "#8d8272", 0.95, bump=(0.9, 4), noise=(0.7, 3, "#6b6154")), plank=mat("taxta", "#8b5e38", 0.8),
    lamp=mat("chiroq", "#ffd58a", 0.3, emit=9.0), ink=mat("siyoh", "#1d2b3f", 0.8), sign=mat("belgi", "#fbf6ea", 0.55), foam=mat("kopik", "#ffffff", 0.7),
    paper=mat("qogoz", "#ead9b5", 0.9, bump=(0.12, 7), noise=(0.55, 1.4, "#d9c193")), reed=mat("qamish", "#7f8f45", 0.9), steam=mat("bug", "#fff7ea", 1.0),
)

def link(o): scene.collection.objects.link(o); return o

def mesh(name, v, f, material, smooth=False):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, p)) for p in v], [], f); me.update()
    me.materials.append(material)
    if smooth: me.shade_smooth()
    return link(bpy.data.objects.new(name, me))

def bevel(o, w=0.03, seg=2):
    b = o.modifiers.new("faska", "BEVEL"); b.width = w; b.segments = seg; b.limit_method = "ANGLE"; return o

def box(c, s, material, bw=0.02, rot=0.0, parent=None):
    x, y, z = [k / 2 for k in s]
    v = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    o = mesh("quti", v, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], material)
    o.location = c; o.rotation_euler.z = rot; o.parent = parent
    return bevel(o, bw) if bw else o

def lathe(profile, material, loc=(0, 0, 0), seg=28, parent=None, smooth=True):  # profile: [(r, z)]
    v, f = [], []
    for r, z in profile:
        for k in range(seg): a = 2 * math.pi * k / seg; v.append((r * math.cos(a), r * math.sin(a), z))
    for i in range(len(profile) - 1):
        for k in range(seg): f.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k))
    f.append(tuple(range(seg - 1, -1, -1))); f.append(tuple((len(profile) - 1) * seg + k for k in range(seg)))
    o = mesh("aylanma", v, f, material); o.location = loc; o.parent = parent
    if smooth:
        for p in o.data.polygons: p.use_smooth = len(p.vertices) == 4
    return o

def text(s, loc, size, material, rot=(0, 0, 0), extrude=0.004, parent=None):
    c = bpy.data.curves.new("matn", "FONT"); c.body = str(s); c.font = font; c.size = size; c.align_x = "CENTER"; c.align_y = "CENTER"; c.extrude = extrude
    c.materials.append(material); o = link(bpy.data.objects.new("matn", c)); o.location = loc; o.rotation_euler = rot; o.parent = parent; return o

# ---------------------------------------------------------------- relyef va suv
H = np.array(ST["h"], float).reshape(N, N)

def up(a): return np.kron(a, np.ones((RES, RES)))

def blur(a, s):
    r = int(s * 3) + 1; k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    a = np.pad(a, r, mode="edge"); a = np.apply_along_axis(lambda m: np.convolve(m, k, "valid"), 0, a)
    return np.apply_along_axis(lambda m: np.convolve(m, k, "valid"), 1, a)

def sstep(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def layer(mask, soft=0.075): return sstep(blur(up(mask.astype(float)), RES * 0.13), 0.5 - soft * 3, 0.5 + soft * 3)

def noise(shape, cell):
    g = rng.random((shape[0] // cell + 3, shape[1] // cell + 3)); g = np.kron(g, np.ones((cell, cell))); return blur(g, cell * 0.6)[:shape[0], :shape[1]]

LV = np.where(H < 0, 2, H)
BASE = STEP * (layer(LV >= 1) + layer(LV >= 2))
SHAPE = BASE.shape

def heightmesh(name, z, color, material, keep=None, skirt=None, off=(0, 0), wall=None):
    n = z.shape[0]; s = N / n; xs = (np.arange(n) + 0.5) * s - N / 2
    X, Y = np.meshgrid(xs, -xs); v = np.stack([X + off[0], Y + off[1], z], -1).reshape(-1, 3)
    idx = np.arange(n * n).reshape(n, n); f = np.stack([idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:], idx[:-1, :-1]], -1).reshape(-1, 4)
    if keep is not None: kk = keep.reshape(-1); f = f[kk[f].any(1)]
    c = np.concatenate([color.reshape(-1, color.shape[-1]), np.ones((n * n, 4 - color.shape[-1]))], 1) if color.shape[-1] < 4 else color.reshape(-1, 4)
    f = [tuple(q) for q in f.tolist()]; v = v.tolist()
    if skirt is not None:
        ring = list(idx[0, :]) + list(idx[1:, -1]) + list(idx[-1, -2::-1]) + list(idx[-2:0:-1, 0]); b0 = len(v)
        lv = 8
        for q in range(1, lv + 1):
            for i in ring: p = v[i]; v.append([p[0], p[1], p[2] + (skirt - p[2]) * q / lv])
        m = len(ring); add = []
        for q in range(1, lv + 1):
            for k_, i in enumerate(ring): add.append(strata(np.array([v[b0 + (q - 1) * m + k_][2]]))[0].tolist() + [1.0] if wall is None else wall(q / lv, c[i]))
        c = np.concatenate([c, np.array(add)], 0)
        for q in range(lv):
            for k in range(m):
                a = ring[k] if q == 0 else b0 + (q - 1) * m + k; b = ring[(k + 1) % m] if q == 0 else b0 + (q - 1) * m + (k + 1) % m
                f.append((a, b0 + q * m + k, b0 + q * m + (k + 1) % m, b))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update(); me.materials.append(material); me.shade_smooth()
    at = me.color_attributes.new("rang", "FLOAT_COLOR", "POINT"); at.data.foreach_set("color", c.astype(np.float32).reshape(-1))
    return link(bpy.data.objects.new(name, me))

SAND = [col3("#b98552"), col3("#dba768"), col3("#f0cf93")]   # chuqur, o'rta, sayoz

def strata(z):                      # qatlamlar: zinalar yonida ko'rinadigan chiziqlar
    t = (np.sin(z * 26 + 0.7 * np.sin(z * 9)) * 0.5 + 0.5)[..., None]
    return col3("#8a552d") * (1 - t) + col3("#c98c4f") * t

def slope(z): gy, gx = np.gradient(z); return np.hypot(gx, gy) * SHAPE[0] / N

def carve(openmask):                # ochilgan katak biroz o'yiladi, atrofida qum labi qoladi
    return blur(up(openmask.astype(float)), RES * 0.10)

def sand_colors(z, mask, wet=0.0):
    l1, l2 = layer(LV >= 1)[..., None], layer(LV >= 2)[..., None]
    c = SAND[0] * (1 - l1) + SAND[1] * (l1 - l2) + SAND[2] * l2
    c = c * (0.88 + 0.24 * noise(SHAPE, 14)[..., None]) * (0.95 + 0.1 * noise(SHAPE, 4)[..., None])
    s = sstep(slope(z), 0.55, 1.5)[..., None]; c = c * (1 - s) + strata(z) * s
    w = sstep(mask, 0.06, 0.5)[..., None] * 0.55; c = c * (1 - w) + c * np.array([0.42, 0.40, 0.42]) * w   # nam qum
    return c

def grid_lines(z, off, material, w=0.018, lift=0.012, alpha_mask=None):
    if MODE == "kino": return
    n = z.shape[0]; s = N / n
    for k in range(1, N):
        for axis in (0, 1):
            pts = []
            i = k * RES
            for j in range(0, n, 2):
                zz = max(z[j, i - 1], z[j, i]) if axis == 0 else max(z[i - 1, j], z[i, j])
                x, y = ((i * s - N / 2, -(j + 0.5) * s + N / 2) if axis == 0 else ((j + 0.5) * s - N / 2, -i * s + N / 2)); pts.append((x + off[0], y + off[1], zz + lift))
            v, f = [], []
            for p in pts:
                dx, dy = (w / 2, 0) if axis == 0 else (0, w / 2); v += [(p[0] - dx, p[1] - dy, p[2]), (p[0] + dx, p[1] + dy, p[2])]
            for q in range(len(pts) - 1): f.append((2 * q, 2 * q + 1, 2 * q + 3, 2 * q + 2))
            mesh("chiziq", v, f, material)

def pos(i, off, z=None):
    r, c = divmod(i, N); lz = STEP * max(0, LV[r, c]) if z is None else z
    return Vector((c - N / 2 + 0.5 + off[0], N / 2 - r - 0.5 + off[1], lz))

# ---------------------------------------------------------------- kema modellari
def ship(L, loc, vertical, style="tirik", flip=False, tilt=(0, 0), z=0.0, scale=1.0):
    root = link(bpy.data.objects.new("kema", None)); root.location = (loc[0], loc[1], z); root.scale = (scale,) * 3
    root.rotation_euler = (tilt[0], tilt[1], (math.pi / 2 if vertical else 0) + (math.pi if flip else 0))
    rust = style == "zang"; pk = lambda m: (M["rust"] if m not in ("dark", "glass") else M["rust2"]) if rust else M[m]
    ln = L * 0.90 if L > 1 else 0.86; W = {1: 0.25, 2: 0.29, 3: 0.32, 4: 0.36}[L]; HH = {1: 0.17, 2: 0.22, 3: 0.26, 4: 0.30}[L]; ns = 15
    rings, v, f, deck = [], [], [], []
    for i in range(ns):
        t = i / (ns - 1); x = (t - 0.5) * ln
        w = W * (1 - max(0, (t - 0.55) / 0.45) ** 2.3) * (1 - 0.25 * max(0, (0.18 - t) / 0.18) ** 2); w = max(w, 0.012)
        top = HH * (1 + 0.55 * max(0, (t - 0.5) / 0.5) ** 2 + 0.12 * max(0, (0.25 - t) / 0.25)); sx = 0.12 * ln / 2 * max(0, (t - 0.6) / 0.4) ** 2
        prof = [(-0.35 * w, -0.16), (-0.78 * w, -0.08), (-0.94 * w, 0.03), (-w, top), (w, top), (0.94 * w, 0.03), (0.78 * w, -0.08), (0.35 * w, -0.16)]
        rings.append(len(v)); v += [(x + sx * (p[1] / top if p[1] > 0 else 0), p[0], p[1]) for p in prof]; deck.append((x + sx, w, top))
    for i in range(ns - 1):
        for k in range(7):
            if k == 3: continue
            a = rings[i] + k; b = rings[i + 1] + k; f.append((a, b, b + 1, a + 1))
    f.append(tuple(rings[0] + k for k in range(8))); f.append(tuple(rings[-1] + 7 - k for k in range(8)))
    o = mesh("korpus", v, f, pk("navy" if L in (2,) else "yellow" if L == 1 else "hull")); o.parent = root
    # oq bort chizig'i va paluba
    v2, f2 = [], []
    for i, (x, w, top) in enumerate(deck): v2 += [(x, -w * 0.97, top - 0.035), (x, w * 0.97, top - 0.035)]
    for i in range(ns - 1): f2.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1))
    d = mesh("paluba", v2, f2, pk("deck")); d.parent = root
    v3, f3 = [], []
    for sgn in (-1, 1):
        b0 = len(v3)
        for x, w, top in deck: v3 += [(x, sgn * w * 1.015, top - 0.07), (x, sgn * w * 1.03, top + 0.03), (x, sgn * w * 0.93, top + 0.03)]
        for i in range(ns - 1):
            for k in (0, 1): a = b0 + 3 * i + k; f3.append((a, a + 3, a + 4, a + 1))
    bw = mesh("bort", v3, f3, pk("white")); bw.parent = root
    top = HH
    def b(x, y, zz, sx, sy, sz, m, bw=0.02): box((x, y, top + zz + sz / 2 - 0.035), (sx, sy, sz), pk(m), bw, parent=root)
    def cyl(x, y, zz, r, h, m, r2=None): lathe([(r, 0), (r if r2 is None else r2, h)], pk(m), (x, y, top + zz - 0.035), 18, root)
    def gun(x, zz, s=1.0):
        lathe([(0.10 * s, 0), (0.10 * s, 0.07 * s), (0.07 * s, 0.11 * s)], pk("dark"), (x, 0, top + zz - 0.035), 16, root)
        g = lathe([(0.028 * s, 0), (0.028 * s, 0.27 * s), (0.036 * s, 0.27 * s), (0.036 * s, 0.31 * s)], pk("dark"), (x + 0.02, 0, top + zz + 0.04 * s), 12, root); g.rotation_euler.y = math.radians(68)
    if L == 4:                      # Flagman "Mavj"
        b(-0.45, 0, 0, 1.25, 0.42, 0.20, "white"); b(-0.30, 0, 0.20, 0.72, 0.36, 0.17, "white"); b(-0.12, 0, 0.37, 0.34, 0.32, 0.17, "white"); b(-0.12, 0, 0.54, 0.40, 0.38, 0.035, "hull", 0.01)
        b(0.052, 0, 0.42, 0.012, 0.26, 0.08, "glass", 0)
        cyl(-0.52, 0, 0.37, 0.12, 0.42, "yellow", 0.105); cyl(-0.52, 0, 0.72, 0.122, 0.09, "dark", 0.12)
        cyl(0.72, 0, 0, 0.022, 0.95, "plank"); cyl(-1.35, 0, 0, 0.022, 0.8, "plank"); gun(1.12, 0.03, 1.25); gun(-1.05, 0, 1.0)
        b(0.45, 0.0, 0, 0.30, 0.26, 0.09, "plank")
    elif L == 3:                    # Kreyser
        b(-0.25, 0, 0, 0.85, 0.38, 0.18, "white"); b(-0.02, 0, 0.18, 0.34, 0.32, 0.18, "white"); b(-0.02, 0, 0.36, 0.40, 0.37, 0.03, "navy", 0.01); b(0.155, 0, 0.23, 0.012, 0.24, 0.08, "glass", 0)
        cyl(-0.42, 0, 0.18, 0.10, 0.34, "hull"); cyl(-0.42, 0, 0.44, 0.102, 0.08, "dark"); cyl(0.42, 0, 0, 0.02, 0.7, "plank"); gun(0.75, 0.02, 1.05); gun(-0.98, 0, 0.85)
    elif L == 2:                    # Korvet
        b(-0.18, 0, 0, 0.55, 0.34, 0.16, "white"); b(-0.08, 0, 0.16, 0.28, 0.27, 0.15, "white"); b(-0.08, 0, 0.31, 0.33, 0.31, 0.025, "hull", 0.01); b(0.065, 0, 0.20, 0.012, 0.2, 0.07, "glass", 0)
        cyl(-0.34, 0, 0.16, 0.022, 0.42, "dark"); cyl(-0.34, 0, 0.5, 0.10, 0.02, "yellow"); gun(0.42, 0.01, 0.9)
    else:                           # Kater
        b(-0.08, 0, 0, 0.26, 0.26, 0.14, "white"); b(-0.08, 0, 0.14, 0.31, 0.30, 0.025, "navy", 0.01); b(0.055, 0, 0.05, 0.012, 0.18, 0.06, "glass", 0); cyl(-0.30, 0, 0, 0.014, 0.36, "dark"); b(-0.235, 0, 0.24, 0.13, 0.012, 0.09, "red", 0)
    return root

def lighthouse(loc, s=1.0):
    r = link(bpy.data.objects.new("mayoq", None)); r.location = loc; r.scale = (s,) * 3
    R = lambda z: 0.36 - 0.10 * z / 1.7
    for k in range(5): z0, z1 = k * 0.34, (k + 1) * 0.34; lathe([(R(z0), z0), (R(z1), z1)], M["white" if k % 2 == 0 else "red"], parent=r)
    lathe([(0.36, 1.70), (0.36, 1.76)], M["dark"], parent=r); lathe([(0.17, 1.76), (0.17, 2.04)], M["lamp"], parent=r)
    lathe([(0.27, 2.04), (0.20, 2.14), (0.02, 2.30)], M["red"], parent=r); return r

def rocks(cells, off, z=0):
    import bmesh
    for i in cells:
        for q in range(4):
            bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=1)
            sd = random.random() * 50
            for v in bm.verts:
                n = math.sin(v.co.x * 3.1 + sd) * math.cos(v.co.y * 2.7 + sd * 1.7) + 0.6 * math.sin(v.co.z * 4.3 + sd); v.co *= 1 + 0.16 * n
                if v.co.z < -0.2: v.co.z = -0.2
            me = bpy.data.meshes.new("qoya"); bm.to_mesh(me); bm.free(); me.materials.append(M["rock"]); o = link(bpy.data.objects.new("qoya", me))
            p = pos(i, off); o.location = p + Vector((random.uniform(-0.22, 0.22), random.uniform(-0.22, 0.22), z + 0.02)); s = random.uniform(0.26, 0.46); o.scale = (s, s * random.uniform(0.8, 1.1), s * random.uniform(0.55, 0.9)); o.rotation_euler.z = random.random() * 6

CAMYAW = 0.0
def buoy(i, n, off, z, s=1.0):
    p = pos(i, off, z); r = link(bpy.data.objects.new("buy", None)); r.location = p; r.rotation_euler = (random.uniform(-0.05, 0.05), random.uniform(-0.05, 0.05), CAMYAW); r.scale = (s,) * 3
    lathe([(0.10, -0.12), (0.26, -0.05), (0.29, 0.03), (0.26, 0.10), (0.15, 0.13)], M["red"], parent=r); lathe([(0.292, 0.005), (0.292, 0.045)], M["white"], parent=r)
    lathe([(0.12, 0.13), (0.05, 0.34)], M["white"], parent=r)
    d = link(bpy.data.objects.new("disk", None)); d.parent = r; d.location = (0, 0, 0.55); d.rotation_euler.x = math.radians(50 if MODE != "kino" else 74)
    c = {0: "ink", 1: "ink", 2: "ink"}.get(n, "ink")
    lathe([(0.30, -0.03), (0.30, 0.02)], M["red" if n else "navy"], parent=d, seg=36); lathe([(0.255, 0.0), (0.255, 0.032)], M["sign"], parent=d, seg=36)
    text(n, (0, -0.012, 0.036), 0.46, M[c], parent=d)

def hitmark(i, off, z):             # tegilgan, lekin turi noma'lum bo'lak: yo'nalishni oshkor qilmaydi
    p = pos(i, off, z)
    lathe([(0.36, -0.02), (0.30, 0.06), (0.16, 0.13), (0.03, 0.15)], M["rust2"], p, 20)
    for k in range(5):
        a = k * 2 * math.pi / 5 + 0.3; b = box(p + Vector((math.cos(a) * 0.17, math.sin(a) * 0.17, 0.19)), (0.07, 0.035, 0.40), M["plank"], 0.008); b.rotation_euler = (math.sin(a) * -0.55, math.cos(a) * 0.55, a)
    lathe([(0.012, 0), (0.012, 0.62)], M["dark"], p + Vector((0, 0, 0.1)), 8)
    v = [(0, 0, 0.72), (0, 0, 0.50), (0.30, 0.05, 0.61)]; fl = mesh("bayroq", v, [(0, 1, 2), (2, 1, 0)], M["red"]); fl.location = p; fl.rotation_euler.z = CAMYAW

# ---------------------------------------------------------------- ikki taxta
def frame(off, top):
    t, w = 0.34, N / 2
    for sx, sy, lx, ly in ((0, 1, N + 2 * t, t), (0, -1, N + 2 * t, t), (1, 0, t, N), (-1, 0, t, N)):
        box((off[0] + sx * (w + t / 2), off[1] + sy * (w + t / 2), (top - 0.75) / 2 + 0.02), (lx, ly, top + 0.75), M["wood"], 0.05)
    for sx in (-1, 1):
        for sy in (-1, 1): box((off[0] + sx * (w + t / 2), off[1] + sy * (w + t / 2), top + 0.055), (t * 1.25, t * 1.25, 0.05), M["brass"], 0.02)
    for k in range(N):
        text("ABCDEFGHIJ"[k], (off[0] - w + k + 0.5, off[1] + w + t / 2, top + 0.045), 0.27, M["sign"]); text(k + 1, (off[0] - w - t / 2, off[1] + w - k - 0.5, top + 0.045), 0.25, M["sign"])

def water_material(name, alpha=0.93, bumpk=0.16, scale=5.5):
    m = mat(name, "#2a9db0", 0.10, attr="rang", alpha=alpha, bump=(bumpk, scale)); m.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.6; return m

def board_enemy(off):
    D = ST["en"]; opn = np.array(D["open"], bool).reshape(N, N); hit = np.array(D["hit"]).reshape(N, N); wet = opn | (hit > 0)
    c = carve(wet); zone = sstep(c, 0.30, 0.72); terr = BASE - 0.17 * zone + 0.018 * noise(SHAPE, 10) * (1 - zone)
    heightmesh("relyef", terr, sand_colors(BASE, c), mat("qum", "#ffffff", 0.95, attr="rang", bump=(0.22, 11)), skirt=-0.62, off=off)
    wz = BASE - 0.055; s = slope(BASE); fall = sstep(s, 0.45, 1.2); gy, gx = np.gradient(blur(BASE, 2))
    n1 = blur(rng.random((1, SHAPE[1])).repeat(3, 0), 0.9)[:1]; n2 = blur(rng.random((SHAPE[0], 1)).repeat(3, 1), 0.9)[:, :1]
    streak = np.where(np.abs(gy) > np.abs(gx), n1.repeat(SHAPE[0], 0), n2.repeat(SHAPE[1], 1)); m1 = blur(rng.random((1, SHAPE[1])).repeat(3, 0), 2.6)[:1]; m2 = blur(rng.random((SHAPE[0], 1)).repeat(3, 1), 2.6)[:, :1]; wide = np.where(np.abs(gy) > np.abs(gx), m1.repeat(SHAPE[0], 0), m2.repeat(SHAPE[1], 1))
    streak = np.clip(0.6 * sstep(streak, 0.38, 0.68) + 0.7 * sstep(wide, 0.44, 0.60), 0, 1)
    foot = np.clip(blur(fall, RES * 0.13) * 1.5 - fall, 0, 1)
    depth = [col3("#1b6f95"), col3("#2499ad"), col3("#49c4bd")]; l1, l2 = layer(LV >= 1)[..., None], layer(LV >= 2)[..., None]
    col = depth[0] * (1 - l1) + depth[1] * (l1 - l2) + depth[2] * l2
    edge = 1 - sstep(np.abs(c - 0.46), 0.02, 0.13); f = np.clip(fall * (0.10 + 0.72 * streak) + foot * (0.25 + 0.9 * noise(SHAPE, 3)) + edge * 0.65 * noise(SHAPE, 5), 0, 0.95)[..., None]
    col = col * (1 - 0.55 * fall[..., None]) + col3("#7fd6dc") * 0.55 * fall[..., None]
    col = col * (1 - f) + np.array([0.93, 0.98, 1.0]) * f
    heightmesh("suv", wz + 0.03 * fall, np.concatenate([col, np.full(SHAPE + (1,), 0.93) + 0.07 * f], -1), water_material("suv"), keep=c > 0.42, off=off)
    grid_lines(np.where(c > 0.42, wz, terr), off, mat("toric", "#7d4e29", 0.9), 0.020, 0.012)
    for i, n in D["buoys"]: buoy(i, n, off, STEP * LV.reshape(-1)[i] - 0.05)
    for s_ in D["ships"]:
        if s_["sunk"]:
            cs = s_["cells"]; a, b = pos(cs[0], off), pos(cs[-1], off); m = (a + b) / 2; ship(s_["L"], m, len(cs) > 1 and cs[1] - cs[0] == N, "zang", tilt=(0.30, 0.05), z=m.z - 0.10, scale=0.96)
        else:
            for i in s_["cells"]:
                if D["hit"][i]: hitmark(i, off, STEP * LV.reshape(-1)[i] - 0.05)
    rk = [i for i in range(N * N) if H.reshape(-1)[i] < 0]; rocks(rk, off, 0.0); q = pos(rk[0], off) + pos(rk[-1], off); lighthouse((q.x / 2, q.y / 2, 2 * STEP + 0.12), 0.66)
    frame(off, 0.04)

def board_own(off):
    D = ST["me"]; dry = np.array(D["open"], bool).reshape(N, N); hit = np.array(D["hit"]).reshape(N, N); sunkc = hit == 2; d2 = dry | sunkc
    c = carve(d2); terr = BASE + 0.0
    heightmesh("tub", terr, sand_colors(BASE, np.zeros(SHAPE)), mat("qum2", "#ffffff", 0.95, attr="rang", bump=(0.22, 11)), skirt=-0.62, off=off)
    l1, l2 = layer(LV >= 1)[..., None], layer(LV >= 2)[..., None]
    col = col3("#0e4f7c") * (1 - l1) + col3("#1c84a3") * (l1 - l2) + col3("#45bdb8") * l2
    e = (1 - sstep(np.abs(c - 0.50), 0.0, 0.12))[..., None] * 0.9; col = col * (1 - e) + np.array([0.95, 0.99, 1.0]) * e
    waves = 0.014 * np.sin(np.linspace(0, 38, SHAPE[1]))[None, :] * np.cos(np.linspace(0, 31, SHAPE[0]))[:, None]
    wz = SEA + waves; wz = np.where(c > 0.5, np.maximum(terr - 0.05, wz - (c - 0.5) * 7.0), wz)
    al = np.where(c > 0.80, 0.0, 0.96)
    heightmesh("dengiz", wz, np.concatenate([col, al[..., None]], -1), water_material("dengiz", 0.95, 0.22, 4.0), keep=c < 0.86, off=off, skirt=0.03, wall=lambda t, c0: list(np.array(c0[:3]) * (1 - 0.55 * t)) + [0.96])
    frame(off, 0.04)
    lz = mat("tor2", "#bfe9ee", 0.8); grid_lines(np.where(c > 0.5, terr, SEA + 0.02), off, lz, 0.014, 0.006)
    for s_ in D["ships"]:
        cs = s_["cells"]; a, b = pos(cs[0], off), pos(cs[-1], off); m = (a + b) / 2; vert = len(cs) > 1 and cs[1] - cs[0] == N
        if s_["sunk"]: ship(s_["L"], m, vert, "zang", tilt=(0.38, 0.0), z=m.z + 0.12, scale=0.96)
        else:
            ship(s_["L"], m, vert, z=SEA + 0.0, flip=vert)
            for i in cs:
                if D["hit"][i]:
                    p = pos(i, off, SEA + 0.34)
                    for q, (rr, dz) in enumerate(((0.12, 0.10), (0.16, 0.28), (0.12, 0.46))): lathe([(0.02, -rr), (rr * 0.8, -rr * 0.55), (rr, 0), (rr * 0.8, rr * 0.55), (0.02, rr)], M["dark"], p + Vector((0.05 * q, 0.03 * q, dz)), 14)
    for i, k in D["buoys"]: buoy(i, k, off, STEP * LV.reshape(-1)[i] + 0.02, 0.72)
    rk = [i for i in range(N * N) if H.reshape(-1)[i] < 0]; rocks(rk, off, 0.12); q = pos(rk[0], off) + pos(rk[-1], off); lighthouse((q.x / 2, q.y / 2, SEA + 0.10), 0.66)

GAP = 12.7
OWN, EN = (-GAP / 2, 0.0), (GAP / 2, 0.0)

def ink_map(z=-0.615):
    def ink(pts, w=0.045, z=z, m="ink", closed=False):
        v, f = [], []; pts = [Vector((a, b, 0)) for a, b in pts]; n = len(pts)
        for i, q in enumerate(pts):
            d = (pts[(i + 1) % n] - pts[i - 1]) if closed else (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]); nn = Vector((-d.y, d.x, 0)).normalized() * w / 2
            v += [(q.x - nn.x, q.y - nn.y, z), (q.x + nn.x, q.y + nn.y, z)]
        for i in range(n if closed else n - 1): j = (i + 1) % n; f.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
        mesh("siyoh", v, f, M[m])
    for a in (0, 0.22): x, y = 15.1 - a, 7.35 - a; ink([(-x, -y), (x, -y), (x, y), (-x, y)], 0.06 if a == 0 else 0.025, closed=True)
    for k in range(-14, 15, 2): ink([(k, -7.1), (k, 7.1)], 0.014)
    for k in range(-6, 7, 2): ink([(-14.9, k), (14.9, k)], 0.014)
    for r0, ph in ((1.0, 0), (0.62, math.pi / 4)):
        for q in range(4): a = q * math.pi / 2 + ph; cx, cy = 0.0, -4.9; tip = (cx + math.cos(a) * r0, cy + math.sin(a) * r0); sd = 0.16; l = [(cx, cy, z + 0.005), (cx + math.cos(a + math.pi / 4) * sd, cy + math.sin(a + math.pi / 4) * sd, z + 0.005), (tip[0], tip[1], z + 0.005), (cx + math.cos(a - math.pi / 4) * sd, cy + math.sin(a - math.pi / 4) * sd, z + 0.005)]; mesh("shamolguli", l, [(0, 1, 2)], M["paper"]); mesh("shamolguli", l, [(0, 2, 3)], M["ink"]); ink([(cx, cy), tip], 0.02)
    ink([(math.cos(a / 24 * math.pi) * 0.78, -4.9 + math.sin(a / 24 * math.pi) * 0.78) for a in range(48)], 0.03, closed=True); text("N", (0, -3.65, z + 0.005), 0.42, M["ink"], extrude=0.002)
    text("MENING DENGIZIM", (OWN[0], -6.35, z + 0.005), 0.62, M["ink"], extrude=0.002); text("SAROB DENGIZI", (EN[0], -6.35, z + 0.005), 0.62, M["ink"], extrude=0.002)


def light(kind, loc, energy, color, size=1.0, target=None, angle=None):
    l = bpy.data.lights.new("chiroq", kind); l.energy = energy; l.color = hexc(color)[:3]
    if kind == "AREA": l.size = size
    if kind == "SUN": l.angle = angle or 0.03
    o = link(bpy.data.objects.new("chiroq", l)); o.location = loc
    o.rotation_euler = (Vector(target or (0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); return o

def camera(loc, target, lens, fstop=None, focus=None, ortho=None):
    c = bpy.data.cameras.new("kamera"); c.lens = lens; o = link(bpy.data.objects.new("kamera", c)); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    if ortho: c.type = "ORTHO"; c.ortho_scale = ortho
    if fstop: c.dof.use_dof = True; c.dof.aperture_fstop = fstop; c.dof.focus_distance = (Vector(focus or target) - Vector(loc)).length
    scene.camera = o; return o

def board_paper(off, D, own):
    opn = np.array(D["open"], bool).reshape(N, N); hit = np.array(D["hit"]).reshape(N, N); o = layer(opn | (hit == 2) | ((hit > 0) & (not own)))[..., None]
    l1, l2 = layer(LV >= 1), layer(LV >= 2); mixl = lambda a, b, c: col3(a) * (1 - l1[..., None]) + col3(b) * (l1 - l2)[..., None] + col3(c) * l2[..., None]
    land = mixl("#d9c08c", "#e9d6a8", "#f6ead0"); sea = mixl("#5f9fb9", "#8fc3c9", "#bfe0d6"); n = (0.94 + 0.12 * noise(SHAPE, 9))[..., None]
    c = (land * o + sea * (1 - o) if own else sea * o + land * (1 - o)) * n
    rim = (1 - sstep(np.abs(o[..., 0] - 0.5), 0.0, 0.5))[..., None] * 0.75; c = c * (1 - rim) + col3("#2f6f8c") * rim
    for l in (l1, l2): e = (1 - sstep(np.abs(l - 0.5), 0.0, 0.5))[..., None] * 0.8; c = c * (1 - e) + col3("#7a5a35") * e
    heightmesh("xarita", np.zeros(SHAPE), c, mat("xr", "#ffffff", attr="rang"), off=off)
    grid_lines(np.zeros(SHAPE), off, mat("tor3", "#6d5637"), 0.016, 0.01)
    def edge(d, w): 
        k = N / 2 + d; q = [(-k, -k), (k, -k), (k, k), (-k, k)]
        for i in range(4): (x0, y0), (x1, y1) = q[i], q[(i + 1) % 4]; cx, cy = (x0 + x1) / 2 + off[0], (y0 + y1) / 2 + off[1]; box((cx, cy, 0.02), (abs(x1 - x0) + w, abs(y1 - y0) + w, 0.01), M["ink"], 0)
    edge(0.04, 0.07); edge(0.52, 0.03)
    for k in range(N): text("ABCDEFGHIJ"[k], (off[0] - N / 2 + k + 0.5, off[1] + N / 2 + 0.28, 0.03), 0.30, M["ink"]); text(k + 1, (off[0] - N / 2 - 0.28, off[1] + N / 2 - k - 0.5, 0.03), 0.28, M["ink"])
    for s_ in D["ships"]:
        cs = s_["cells"]; a, b = pos(cs[0], off, 0), pos(cs[-1], off, 0); m = (a + b) / 2; vert = len(cs) > 1 and cs[1] - cs[0] == N
        if own or s_["sunk"]: ship(s_["L"], m, vert, "zang" if s_["sunk"] else "tirik", z=0.25, flip=vert)
        for i in cs:
            if D["hit"][i] and (s_["sunk"] or not own or D["hit"][i] == 1):
                q = pos(i, off, 1.9)
                for r in (45, -45): x = box(q, (0.74, 0.10, 0.02), M["red"], 0, math.radians(r))
    f_ = 0.72 if own else 1.0
    for i, k in D["buoys"]: q = pos(i, off, 2.0); lathe([(0.36 * f_, 0), (0.36 * f_, 0.02)], M["red" if k else "navy"], q, 40); lathe([(0.30 * f_, 0.02), (0.30 * f_, 0.03)], M["sign"], q, 40); text(k, q + Vector((0, -0.012, 0.05)), 0.50 * f_, M["ink"])
    rk = [i for i in range(N * N) if H.reshape(-1)[i] < 0]; q = (pos(rk[0], off, 0) + pos(rk[-1], off, 0)) / 2
    lathe([(0.92, 0.03), (0.92, 0.05)], M["ink"], q, 48); lathe([(0.88, 0.05), (0.88, 0.06)], M["deck"], q, 48)
    for k in range(12): a = k * math.pi / 6; r = box(q + Vector((math.cos(a) * 0.62, math.sin(a) * 0.62, 0.1)), (0.30, 0.035, 0.02), M["ink"], 0, a)
    lathe([(0.30, 0.1), (0.30, 0.12)], M["red"], q, 32); lathe([(0.17, 0.12), (0.17, 0.14)], M["sign"], q, 32)

def flatten():                      # yorug'liksiz, tekis bosma bo'yoq
    for m in bpy.data.materials:
        nt = m.node_tree
        if not nt: continue
        b = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None); out = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL")
        if not b: continue
        e = nt.nodes.new("ShaderNodeEmission"); s = b.inputs["Base Color"]
        if s.is_linked: nt.links.new(s.links[0].from_socket, e.inputs["Color"])
        else: e.inputs["Color"].default_value = s.default_value
        nt.links.new(e.outputs[0], out.inputs["Surface"])

if PAPER:
    for k, c in dict(hull="#1f3f63", navy="#1f3f63", yellow="#1f3f63", deck="#e2cfa3", white="#f8f0dc", dark="#1d2b3f", glass="#1d2b3f", plank="#7a5a35", rust="#9c4a32", rust2="#6d2f20", red="#c5321f").items(): M[k] = mat("q_" + k, c)
    M["paper"] = mat("q_qogoz", "#ecdcb8", noise=(0.6, 0.5, "#e0cb9f"))
    mesh("varaq", [(-20, -12, -0.7), (20, -12, -0.7), (20, 12, -0.7), (-20, 12, -0.7)], [(0, 1, 2, 3)], M["paper"]); ink_map(-0.6)
    board_paper(OWN, ST["me"], True); board_paper(EN, ST["en"], False); flatten()

w = bpy.data.worlds.new("dunyo"); scene.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = hexc("#9fb7c9"); w.node_tree.nodes["Background"].inputs[1].default_value = 0.55

if MODE == "kino":
    nt = w.node_tree; tc = nt.nodes.new("ShaderNodeTexCoord"); sp = nt.nodes.new("ShaderNodeSeparateXYZ"); rm = nt.nodes.new("ShaderNodeValToRGB"); nt.links.new(tc.outputs["Generated"], sp.inputs[0]); nt.links.new(sp.outputs[2], rm.inputs[0]); nt.links.new(rm.outputs[0], nt.nodes["Background"].inputs[0]); nt.nodes["Background"].inputs[1].default_value = 0.8
    e_ = rm.color_ramp.elements; e_[0].position = 0.0; e_[0].color = hexc("#f6d9a8"); e_[1].position = 0.55; e_[1].color = hexc("#4f93b5"); x_ = e_.new(0.16); x_.color = hexc("#cfe0dd")
    M["table"] = mat("sahro", "#d9ae74", 0.95, bump=(0.4, 0.8), noise=(0.5, 0.3, "#c08f58"))
if MODE in ("maket", "kino"):
    CAMYAW = 0.0 if MODE == "maket" else math.radians(-38)
    board_enemy(EN); board_own(OWN)
    box((0, 0, -0.80), (60, 44, 0.3) if MODE == "maket" else (900, 900, 0.3), M["table"], 0.0)
    # taxtalar ostidagi eski xarita
    v, f, m = [], [], 40
    for j in range(m + 1):
        for i in range(m + 1):
            x, y = (i / m - 0.5) * 32, (j / m - 0.5) * 16.5; e = max(abs(i / m - 0.5), abs(j / m - 0.5)) * 2
            v.append((x + 0.12 * math.sin(j * 1.9), y + 0.12 * math.sin(i * 1.7), -0.63 + 0.55 * max(0, e - 0.90) ** 1.5 * 6 * (0.6 + 0.4 * math.sin(i * 0.5 + j * 0.3))))
    for j in range(m):
        for i in range(m): a = j * (m + 1) + i; f.append((a, a + 1, a + m + 2, a + m + 1))
    mesh("xarita", v, f, M["paper"], True)
    ink_map()
    # stol ustidagi buyumlar: kerosin chiroq va o'ralgan xarita
    L0 = (0.0, 10.2, -0.62); lathe([(0.9, 0), (0.95, 0.12), (0.6, 0.35), (0.62, 0.75), (0.35, 0.95)], M["brass"], L0); lathe([(0.34, 0.95), (0.55, 1.5), (0.42, 2.2), (0.26, 2.6)], mat("shisha", "#ffc978", 0.3, emit=2.2), L0); lathe([(0.45, 2.6), (0.30, 2.95), (0.08, 3.1)], M["brass"], L0)
    for dx, ln_ in ((-9, 7.0), (9.5, 6.0)):
        r_ = lathe([(0.10, 0), (0.42, 0), (0.42, ln_), (0.10, ln_)], M["paper"], (dx, 10.4, -0.2)); r_.rotation_euler = (0, math.radians(90), math.radians(8 if dx < 0 else -10)); r_.location.x -= ln_ / 2
    light("POINT", (0, 9.4, 2.4), 260, "#ffb35a")
    light("SUN", (-9, -7, 13), 3.6, "#ffe2b8", target=(0, 0, 0), angle=0.035); light("AREA", (14, 10, 11), 900, "#9fd0ff", 10, (4, 0, 0)); light("AREA", (-15, 9, 7), 500, "#ffc98a", 6, (-4, 0, 0))

if MODE == "maket":
    camera((0.0, -19.6, 20.6), (0.0, -0.85, 0.0), 37)
elif MODE == "kino":
    e = EN; camera((e[0] - 4.3, e[1] - 8.3, 2.35), (e[0] + 0.35, e[1] - 2.0, 0.92), 33, 2.4, (e[0] - 0.4, e[1] - 3.2, 0.6))
    ball = mat("suvshar", "#58c6dc", 0.04, coat=1.0, alpha=1.0); T = Vector((e[0] + 1.35, e[1] - 2.3, 2.15)); V = Vector((1.0, -0.12, -0.55)).normalized()
    def drop(c, r):
        o = lathe([(r * math.sin(math.pi * k / 14) + 1e-4, -r * math.cos(math.pi * k / 14)) for k in range(15)], ball, c, 24); return o
    big = drop(T, 0.27); big.rotation_mode = "QUATERNION"; big.rotation_quaternion = V.to_track_quat("Z", "Y"); big.scale = (0.92, 0.92, 1.35)
    for v_ in big.data.vertices: n_ = math.sin(v_.co.x * 21 + 1) * math.cos(v_.co.y * 17) + math.sin(v_.co.z * 13 + v_.co.x * 9); v_.co *= 1 + 0.05 * n_
    for q in range(90):
        t = random.random() ** 0.7; s_ = 0.42 * t + 0.05; c = T - V * (0.25 + 2.7 * t) + Vector((random.uniform(-s_, s_) * 0.5, random.uniform(-s_, s_) * 0.5, random.uniform(-s_, s_) * 0.5 + 0.35 * t * t)); drop(c, random.uniform(0.012, 0.062) * (1.3 - t))

scene.render.engine = "BLENDER_EEVEE"
ev = scene.eevee; ev.taa_render_samples = SAMPLES
for k, v_ in (("use_raytracing", True), ("use_shadows", True)):
    if hasattr(ev, k): setattr(ev, k, v_)
scene.render.resolution_x = WIDTH; scene.render.resolution_y = int(WIDTH * 9 / 16)
if PAPER:
    camera((0, -0.55, 40), (0, -0.55, 0), 50, ortho=26.6); scene.view_settings.view_transform = "Standard"
else: scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Medium High Contrast"; scene.view_settings.exposure = 0.35
scene.render.filepath = OUT; scene.render.image_settings.file_format = "PNG"
bpy.ops.render.render(write_still=True); print("TAYYOR", OUT)
