# Konsept modellarni bitta GLB to'plamga yig'adi: har model — bitta mesh, bitta material, ranglari uchlarda (COLOR_0).
# Rang kanalining alfasi — yaltiroqlik (0 xira, 1 silliq). Tumshuq +X, suv chizig'i Z = 0.
# Ishlatish: blender -b --factory-startup --python-exit-code 1 -P blender/konsept/eksport.py -- <chiqish.glb>
import math, os, random, sys
import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, "sahna.py"), encoding="utf8").read().split("# ---------------------------------------------------------------- ikki taxta")[0]
TARGET = os.path.abspath(sys.argv[-1])
sys.argv = sys.argv[:sys.argv.index("--")] + ["--", "maket", "x.png"]
exec(compile(src, "sahna", "exec"))

GLOSS = dict(oyna=0.95, jez=0.75, korpus=0.45, korpus2=0.45, sariq=0.45, oq=0.4, qizil=0.5, qora=0.4, belgi=0.35)
shared = bpy.data.materials.new("umumiy"); shared.use_nodes = True
ready = []


def take(name):                     # sahnadagi hamma meshni bitta nomli modelga aylantiradi
    bpy.context.view_layer.update()
    ms = [o for o in scene.collection.objects if o.type == "MESH" and o not in ready]
    for o in scene.collection.objects: o.select_set(o in ms)
    bpy.context.view_layer.objects.active = ms[0]
    bpy.ops.object.convert(target="MESH")
    for o in ms:
        me = o.data; at = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER"); mats = list(me.materials)
        for p in me.polygons:
            m = mats[p.material_index]; c = m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value
            for li in p.loop_indices: at.data[li].color = (c[0], c[1], c[2], GLOSS.get(m.name.split(".")[0], 0.1))
        me.materials.clear(); me.materials.append(shared)
        for p in me.polygons: p.material_index = 0
    bpy.ops.object.join()
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM"); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = name
    o.data.color_attributes.active_color = o.data.color_attributes["Color"]
    for e in [e for e in scene.collection.objects if e not in ready and e is not o]: bpy.data.objects.remove(e)
    ready.append(o); o.hide_set(True)
    o.data.calc_loop_triangles(); print("MODEL", name, "uchburchak", len(o.data.loop_triangles), "o'lcham", [round(x, 2) for x in o.dimensions])


for L, name in ((4, "flagman"), (3, "kreyser"), (2, "korvet"), (1, "kater")):
    ship(L, (0, 0), False); take("kema_" + name)

# Buy: qalqovuch va ustun; raqam belgisi o'yinda kameraga qaragan alohida yuzada chiziladi
lathe([(0.10, -0.12), (0.26, -0.05), (0.29, 0.03), (0.26, 0.10), (0.15, 0.13)], M["red"], seg=20)
lathe([(0.292, 0.005), (0.292, 0.045)], M["white"], seg=20); lathe([(0.12, 0.13), (0.05, 0.34)], M["white"], seg=12)
take("belgi_buy")

HALF = (N / 2 - 0.5, -(N / 2 - 0.5)) # pos(0, HALF) koordinata boshiga tushadi
hitmark(0, HALF, 0.0); take("belgi_tegish")

lighthouse((0, 0, 0), 0.66); take("manzara_mayoq")

random.seed(11)
import bmesh
for x, y, s, sub in ((0.02, 0.0, 0.42, 2), (-0.24, 0.2, 0.24, 1), (0.22, -0.24, 0.27, 1)):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); sd = random.random() * 50
    for v in bm.verts:
        n = math.sin(v.co.x * 3.1 + sd) * math.cos(v.co.y * 2.7 + sd * 1.7) + 0.6 * math.sin(v.co.z * 4.3 + sd); v.co *= 1 + 0.16 * n
        v.co.z = max(v.co.z, -0.2)
    me = bpy.data.meshes.new("qoya"); bm.to_mesh(me); bm.free(); me.materials.append(M["rock"]); o = link(bpy.data.objects.new("qoya", me))
    o.location = (x, y, 0.02); o.scale = (s, s * 0.95, s * 0.85); o.rotation_euler.z = random.uniform(0, 6.28)
    for p in me.polygons: p.use_smooth = sub > 1
take("manzara_qoya")

lathe([(0.9, 0), (0.95, 0.12), (0.6, 0.35), (0.62, 0.75), (0.35, 0.95)], M["brass"]); take("buyum_chiroq")
lathe([(0.34, 0.95), (0.55, 1.5), (0.42, 2.2), (0.26, 2.6)], M["lamp"], seg=20); take("buyum_chiroq_shisha")

for o in scene.collection.objects: o.hide_set(False); o.select_set(True)
bpy.ops.export_scene.gltf(filepath=TARGET, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_animations=False,
                          export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_materials="EXPORT")
print("TAYYOR", TARGET)
