# Build low-poly game assets for 汪义轩突围 (three.js).
# Run with Blender headless: blender -b -P build_assets.py -- <out_dir>
import bpy, bmesh, math, os, sys, json
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else os.path.join(os.path.dirname(__file__),'..','assets','models')
os.makedirs(OUT, exist_ok=True)

def reset():
    # 不要 read_factory_settings：它会重建 bpy.data，让全局材质引用失效
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    for c in list(bpy.data.cameras):
        bpy.data.cameras.remove(c)
    for l in list(bpy.data.lights):
        bpy.data.lights.remove(l)

def mat(name, color, metallic=0.0, rough=0.6):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = rough
    return m

def apply_tf(o):
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

def bevel(o, width=0.012, segments=2):
    if width <= 0: return
    bpy.context.view_layer.objects.active = o
    mod = o.modifiers.new('bev', 'BEVEL')
    mod.width = width
    mod.segments = segments
    mod.limit_method = 'ANGLE'
    mod.angle_limit = math.radians(40)
    bpy.ops.object.modifier_apply(modifier=mod.name)

def cube(name, sx, sy, sz, x, y, z, material, bev=0.012, rx=0, ry=0, rz=0):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z))
    o = bpy.context.active_object
    o.name = name
    o.scale = (sx, sy, sz)
    o.rotation_euler = (rx, ry, rz)
    apply_tf(o)
    bevel(o, bev, 2)
    o.data.materials.append(material)
    return o

def cyl(name, r, depth, x, y, z, material, axis='z', n=16, bev=0.0):
    rx = 0
    if axis == 'y': rx = math.pi/2
    if axis == 'x': rx = 0; ry = math.pi/2
    else: ry = 0
    bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=depth,
        location=(x, y, z), rotation=(rx, 0, 0) if axis == 'y' else ((0, math.pi/2, 0) if axis == 'x' else (0, 0, 0)))
    o = bpy.context.active_object
    o.name = name
    apply_tf(o)
    if bev > 0: bevel(o, bev, 1)
    o.data.materials.append(material)
    return o

def sphere(name, r, x, y, z, material, scale=(1,1,1), seg=12, rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=rings, radius=r, location=(x, y, z))
    o = bpy.context.active_object
    o.name = name
    o.scale = scale
    apply_tf(o)
    for p in o.data.polygons: p.use_smooth = True
    o.data.materials.append(material)
    return o

def join(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    return o

def export(name, obj, extras=None):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True,
                              export_apply=True, export_yup=True, export_materials='EXPORT',
                              export_cameras=False, export_lights=False)
    # stats
    me = obj.data
    tris = sum(max(1, len(p.vertices)-2) for p in me.polygons)
    bb = [obj.matrix_world @ Vector(c) for c in obj.bound_box]
    mn = [min(v[i] for v in bb) for i in range(3)]
    mx = [max(v[i] for v in bb) for i in range(3)]
    info = {'file': name+'.glb', 'bytes': os.path.getsize(path), 'verts': len(me.vertices),
            'tris': tris, 'dims_m': [round(mx[i]-mn[i],3) for i in range(3)],
            'materials': [m.name for m in me.materials]}
    if extras: info.update(extras)
    print('ASSET ' + json.dumps(info, ensure_ascii=False))
    return info

# ---------- materials ----------
GM   = mat('Gunmetal', (0.055,0.065,0.06), 0.75, 0.42)
POLY = mat('Polymer',  (0.075,0.080,0.070), 0.10, 0.72)
ACC  = mat('Accent',   (0.34,0.29,0.18), 0.45, 0.5)
SKIN = mat('Skin',     (0.55,0.40,0.30), 0.0, 0.75)
UNI  = mat('Uniform',  (0.20,0.24,0.17), 0.0, 0.86)
VEST = mat('Vest',     (0.14,0.16,0.12), 0.05, 0.8)
HELM = mat('Helmet',   (0.17,0.19,0.15), 0.15, 0.65)
BOOT = mat('Boots',    (0.07,0.06,0.05), 0.0, 0.9)
WOOD = mat('Wood',     (0.32,0.22,0.12), 0.0, 0.85)
MET  = mat('Metal',    (0.18,0.19,0.17), 0.6, 0.5)
RUST = mat('Rust',     (0.28,0.16,0.09), 0.15, 0.85)
GLASS= mat('Glass',    (0.08,0.13,0.15), 0.2, 0.16)
GLOVE= mat('Glove',    (0.10,0.11,0.09), 0.0, 0.92)
SLEEVE=mat('Sleeve',   (0.18,0.22,0.15), 0.0, 0.9)
TIRE = mat('Tire',     (0.03,0.03,0.03), 0.0, 0.95)
LAMP = mat('Lamp',     (0.95,0.83,0.55), 0.1, 0.3)
LENS = mat('Lens',     (0.10,0.22,0.26), 0.35, 0.12)

# =====================================================================
# WEAPONS  (muzzle points -Y in Blender -> +Z in glTF; rotate in three)
# =====================================================================
def gun_common(objs, scale=1.0):
    return objs

# first-person hands / forearm (helps the weapon not look like it floats)
def add_hands(grip_y, grip_z, left_y=None, left_z=None):
    objs=[]
    objs.append(cube('r_hand', 0.075, 0.105, 0.115, 0.0, grip_y, grip_z, GLOVE, 0.018))
    for i in range(3):
        objs.append(cube('r_finger_%d'%i, 0.070, 0.020, 0.022, 0.0, grip_y-0.045, grip_z+0.030+i*0.032, GLOVE, 0.006))
    objs.append(cube('r_sleeve', 0.095, 0.34, 0.115, 0.012, grip_y+0.20, grip_z-0.055, SLEEVE, 0.02, rx=-0.52))
    if left_y is not None:
        objs.append(cube('l_hand', 0.080, 0.105, 0.10, -0.01, left_y, left_z, GLOVE, 0.018))
        objs.append(cube('l_sleeve', 0.090, 0.30, 0.11, 0.01, left_y+0.17, left_z+0.02, SLEEVE, 0.018, rx=-0.60))
    return objs

# ---- pistol ----
def build_pistol():
    reset()
    objs=[]
    objs.append(cube('slide', 0.036, 0.20, 0.046, 0, -0.045, 0.035, GM, 0.006))
    objs.append(cube('frame', 0.032, 0.155, 0.040, 0, 0.015, 0.004, POLY, 0.006))
    objs.append(cube('grip', 0.033, 0.062, 0.125, 0, 0.075, -0.075, POLY, 0.008, rx=-0.22))
    objs.append(cube('grip_panel', 0.036, 0.044, 0.075, 0, 0.082, -0.078, ACC, 0.004, rx=-0.22))
    objs.append(cyl('barrel', 0.011, 0.05, 0, -0.155, 0.036, GM, 'y', 12))
    objs.append(cube('trigger_guard', 0.028, 0.045, 0.010, 0, 0.028, -0.020, GM, 0.004))
    objs.append(cube('front_sight', 0.007, 0.010, 0.012, 0, -0.132, 0.062, GM, 0.002))
    objs.append(cube('rear_sight', 0.020, 0.008, 0.010, 0, 0.040, 0.062, GM, 0.002))
    objs.append(cube('eject_port', 0.004, 0.035, 0.014, 0.019, -0.045, 0.045, MET, 0.002))
    objs += add_hands(0.075, -0.075)
    o=join('weapon_pistol', objs)
    export('weapon_pistol', o, {'kind':'pistol'})

# ---- rifle ----
def build_rifle():
    reset()
    objs=[]
    objs.append(cube('receiver', 0.072, 0.30, 0.105, 0, 0.02, 0.02, GM, 0.008))
    objs.append(cube('receiver_top', 0.060, 0.26, 0.030, 0, -0.01, 0.086, GM, 0.004))
    objs.append(cube('handguard', 0.062, 0.24, 0.075, 0, -0.31, 0.018, POLY, 0.008))
    for i in range(4):
        objs.append(cube('hg_slot_%d'%i, 0.010, 0.040, 0.022, -0.032 if i%2 else 0.032, -0.26-i*0.045, 0.045, GM, 0.002))
    objs.append(cyl('barrel', 0.011, 0.34, 0, -0.53, 0.030, GM, 'y', 14))
    objs.append(cyl('muzzle', 0.018, 0.065, 0, -0.715, 0.030, ACC, 'y', 14, 0.003))
    objs.append(cube('stock', 0.055, 0.25, 0.085, 0, 0.31, 0.005, POLY, 0.008, rx=0.04))
    objs.append(cube('stock_pad', 0.060, 0.030, 0.105, 0, 0.445, 0.0, VEST, 0.005))
    objs.append(cube('grip', 0.045, 0.065, 0.15, 0, 0.115, -0.10, POLY, 0.008, rx=-0.28))
    objs.append(cube('mag', 0.052, 0.09, 0.20, 0, -0.055, -0.115, ACC, 0.006, rx=0.14))
    objs.append(cube('top_rail', 0.030, 0.24, 0.016, 0, -0.01, 0.110, GM, 0.002))
    objs.append(cube('front_sight', 0.006, 0.012, 0.030, 0, -0.40, 0.098, GM, 0.002))
    objs.append(cube('rear_sight', 0.028, 0.010, 0.024, 0, 0.10, 0.108, GM, 0.002))
    # optic
    objs.append(cyl('scope', 0.038, 0.20, 0, -0.02, 0.135, GM, 'y', 18))
    objs.append(cyl('scope_front', 0.045, 0.028, 0, -0.125, 0.135, GM, 'y', 18, 0.002))
    objs.append(cyl('scope_lens', 0.035, 0.008, 0, -0.141, 0.135, LENS, 'y', 18))
    objs.append(cube('scope_mount_f', 0.030, 0.028, 0.040, 0, -0.08, 0.105, MET, 0.003))
    objs.append(cube('scope_mount_r', 0.030, 0.028, 0.040, 0, 0.05, 0.105, MET, 0.003))
    objs.append(cube('trigger_guard', 0.030, 0.055, 0.012, 0, 0.045, -0.060, GM, 0.003))
    objs.append(cube('sling_loop', 0.010, 0.020, 0.045, 0, -0.42, -0.030, MET, 0.002))
    objs += add_hands(0.115, -0.10, -0.315, -0.015)
    o=join('weapon_rifle', objs)
    export('weapon_rifle', o, {'kind':'rifle'})

# ---- sniper ----
def build_sniper():
    reset()
    objs=[]
    objs.append(cube('receiver', 0.070, 0.34, 0.10, 0, 0.03, 0.02, GM, 0.008))
    objs.append(cube('stock', 0.060, 0.34, 0.10, 0, 0.37, 0.00, POLY, 0.01, rx=0.05))
    objs.append(cube('cheek_rest', 0.055, 0.16, 0.045, 0, 0.33, 0.075, VEST, 0.008))
    objs.append(cube('grip', 0.045, 0.07, 0.16, 0, 0.14, -0.105, POLY, 0.008, rx=-0.3))
    objs.append(cube('mag', 0.050, 0.10, 0.16, 0, -0.03, -0.10, ACC, 0.006, rx=0.1))
    objs.append(cube('handguard', 0.060, 0.30, 0.075, 0, -0.33, 0.02, POLY, 0.008))
    objs.append(cyl('barrel', 0.013, 0.60, 0, -0.74, 0.032, GM, 'y', 16))
    objs.append(cyl('muzzle', 0.022, 0.10, 0, -1.06, 0.032, ACC, 'y', 16, 0.004))
    objs.append(cube('bipod_l', 0.010, 0.010, 0.16, -0.045, -0.56, -0.07, MET, 0.002, rz=0.25))
    objs.append(cube('bipod_r', 0.010, 0.010, 0.16, 0.045, -0.56, -0.07, MET, 0.002, rz=-0.25))
    objs.append(cube('rail', 0.030, 0.30, 0.016, 0, 0.0, 0.11, GM, 0.002))
    # big scope
    objs.append(cyl('scope', 0.050, 0.34, 0, -0.02, 0.19, GM, 'y', 20))
    objs.append(cyl('scope_obj', 0.062, 0.10, 0, -0.19, 0.19, GM, 'y', 20, 0.003))
    objs.append(cyl('scope_lens', 0.050, 0.010, 0, -0.245, 0.19, LENS, 'y', 20))
    objs.append(cube('mount_f', 0.032, 0.03, 0.06, 0, -0.10, 0.13, MET, 0.003))
    objs.append(cube('mount_r', 0.032, 0.03, 0.06, 0, 0.08, 0.13, MET, 0.003))
    objs += add_hands(0.14, -0.105, -0.34, 0.0)
    o=join('weapon_sniper', objs)
    export('weapon_sniper', o, {'kind':'sniper'})

# =====================================================================
# SOLDIER (faces -Y; feet at z=0)
# =====================================================================
def build_soldier():
    reset()
    objs=[]
    # legs / boots
    for s in (-1,1):
        objs.append(cube('boot_%d'%s, 0.115, 0.28, 0.11, s*0.105, -0.03, 0.055, BOOT, 0.02))
        objs.append(cube('shin_%d'%s, 0.105, 0.13, 0.40, s*0.105, 0.0, 0.32, UNI, 0.015))
        objs.append(cube('thigh_%d'%s, 0.140, 0.15, 0.36, s*0.105, 0.0, 0.71, UNI, 0.02))
        objs.append(cube('knee_%d'%s, 0.12, 0.14, 0.12, s*0.105, 0.0, 0.50, VEST, 0.015))
    # hips / torso
    objs.append(cube('hips', 0.32, 0.20, 0.16, 0, 0, 0.94, UNI, 0.02))
    objs.append(cube('torso', 0.36, 0.21, 0.42, 0, 0, 1.20, UNI, 0.025))
    objs.append(cube('vest', 0.40, 0.25, 0.30, 0, -0.005, 1.23, VEST, 0.02))
    objs.append(cube('vest_plate', 0.26, 0.05, 0.20, 0, -0.14, 1.25, VEST, 0.01))
    for i in range(3):
        objs.append(cube('pouch_%d'%i, 0.085, 0.055, 0.10, -0.13+i*0.13, -0.17, 1.16, UNI, 0.012))
    objs.append(cube('belt', 0.36, 0.23, 0.05, 0, 0, 1.03, BOOT, 0.01))
    # backpack
    objs.append(cube('pack', 0.28, 0.14, 0.30, 0, 0.17, 1.24, VEST, 0.02))
    # arms
    for s in (-1,1):
        objs.append(cube('shoulder_%d'%s, 0.13, 0.15, 0.16, s*0.255, 0, 1.36, UNI, 0.02))
        objs.append(cube('upperarm_%d'%s, 0.105, 0.12, 0.26, s*0.255, -0.02, 1.20, UNI, 0.015, rx=0.25))
        objs.append(cube('forearm_%d'%s, 0.095, 0.12, 0.24, s*0.235, -0.14, 1.08, UNI, 0.015, rx=0.75))
        objs.append(cube('hand_%d'%s, 0.075, 0.09, 0.08, s*0.20, -0.25, 1.03, SKIN, 0.012))
    # head / helmet
    objs.append(cyl('neck', 0.055, 0.10, 0, 0, 1.47, SKIN, 'z', 10))
    objs.append(sphere('head', 0.105, 0, -0.005, 1.58, SKIN, (1,1,1.12), 14, 10))
    objs.append(cube('helmet', 0.215, 0.225, 0.10, 0, 0, 1.665, HELM, 0.03))
    objs.append(cube('helmet_brim', 0.23, 0.10, 0.035, 0, -0.115, 1.63, HELM, 0.012))
    objs.append(cube('goggles', 0.19, 0.035, 0.045, 0, -0.105, 1.60, LENS, 0.008))
    objs.append(cube('mask', 0.135, 0.045, 0.075, 0, -0.095, 1.53, VEST, 0.015))
    # rifle held across chest, pointing -Y
    rx = 0.0
    objs.append(cube('rifle_body', 0.055, 0.34, 0.075, 0.04, -0.20, 1.09, GM, 0.006))
    objs.append(cube('rifle_hg', 0.050, 0.18, 0.060, 0.04, -0.40, 1.09, POLY, 0.006))
    objs.append(cyl('rifle_barrel', 0.010, 0.24, 0.04, -0.56, 1.095, GM, 'y', 10))
    objs.append(cyl('rifle_mag', 0.028, 0.12, 0.04, -0.19, 1.00, GM, 'y', 10))
    objs.append(cube('rifle_stock', 0.045, 0.16, 0.070, 0.04, -0.02, 1.09, POLY, 0.006))
    o=join('enemy_soldier', objs)
    export('enemy_soldier', o, {'kind':'soldier','height':1.75})

# =====================================================================
# PROPS
# =====================================================================
def build_crate():
    reset()
    objs=[]
    objs.append(cube('crate_body', 1.10, 1.10, 1.10, 0, 0, 0.56, WOOD, 0.02))
    for s in (-1,1):
        objs.append(cube('crate_post_x_%d'%s, 0.09, 1.16, 1.16, s*0.51, 0, 0.58, MET, 0.008))
        objs.append(cube('crate_post_y_%d'%s, 1.16, 0.09, 1.16, 0, s*0.51, 0.58, MET, 0.008))
    for z in (0.18, 0.98):
        objs.append(cube('crate_band_%d'%int(z*10), 1.14, 1.14, 0.06, 0, 0, z, MET, 0.006))
    objs.append(cube('crate_mark', 0.36, 0.02, 0.22, 0, -0.57, 0.62, ACC, 0.002))
    o=join('crate_wood', objs)
    export('crate_wood', o, {'kind':'crate'})

def build_locker():
    reset()
    objs=[]
    objs.append(cube('locker_body', 1.10, 0.58, 1.95, 0, 0, 1.0, MET, 0.02))
    objs.append(cube('locker_door', 0.98, 0.04, 1.82, 0, -0.31, 1.02, MET, 0.015))
    for i in range(4):
        objs.append(cube('vent_%d'%i, 0.30, 0.02, 0.025, 0, -0.34, 1.55+i*0.07, BOOT, 0.003))
    objs.append(cube('handle', 0.06, 0.06, 0.22, 0.36, -0.35, 1.02, ACC, 0.008))
    objs.append(cube('lock_plate', 0.12, 0.03, 0.16, 0.32, -0.34, 0.92, ACC, 0.005))
    objs.append(cube('feet', 1.0, 0.5, 0.06, 0, 0, 0.03, BOOT, 0.005))
    o=join('locker_metal', objs)
    export('locker_metal', o, {'kind':'locker'})

def build_car():
    reset()
    objs=[]
    objs.append(cube('car_body', 4.3, 1.95, 0.62, 0, 0, 0.70, RUST, 0.06))
    objs.append(cube('car_hood', 1.30, 1.85, 0.26, 1.45, 0, 1.07, RUST, 0.04))
    objs.append(cube('car_cabin', 2.15, 1.76, 0.72, -0.25, 0, 1.28, RUST, 0.05))
    objs.append(cube('windshield', 0.06, 1.55, 0.50, 0.82, 0, 1.38, GLASS, 0.01, ry=-0.25))
    objs.append(cube('rear_glass', 0.06, 1.55, 0.46, -1.30, 0, 1.36, GLASS, 0.01, ry=0.25))
    for s in (-1,1):
        objs.append(cube('side_glass_%d'%s, 1.55, 0.04, 0.40, -0.25, s*0.89, 1.40, GLASS, 0.008))
        objs.append(cube('bumper_%d'%s, 0.22, 1.98, 0.18, s*2.20, 0, 0.48, MET, 0.02))
        for x in (1.35,-1.35):
            objs.append(cyl('wheel_%d_%d'%(s,int(x)), 0.44, 0.30, x, s*0.98, 0.46, TIRE, 'y', 14))
            objs.append(cyl('hub_%d_%d'%(s,int(x)), 0.22, 0.32, x, s*0.99, 0.46, MET, 'y', 12))
        objs.append(cube('light_%d'%s, 0.08, 0.34, 0.16, 2.16, s*0.62, 0.86, LAMP, 0.015))
    objs.append(cube('roof_rack', 1.8, 1.5, 0.06, -0.25, 0, 1.68, MET, 0.01))
    o=join('car_wreck', objs)
    export('car_wreck', o, {'kind':'car','dims':'length_x'})

def build_barrel():
    reset()
    objs=[]
    objs.append(cyl('barrel_body', 0.30, 0.88, 0, 0, 0.45, RUST, 'z', 16))
    objs.append(cyl('barrel_top', 0.31, 0.06, 0, 0, 0.90, RUST, 'z', 16))
    objs.append(cyl('barrel_bottom', 0.31, 0.06, 0, 0, 0.04, RUST, 'z', 16))
    for z in (0.22, 0.46, 0.70):
        objs.append(cyl('ring_%d'%int(z*100), 0.315, 0.035, 0, 0, z, MET, 'z', 16))
    objs.append(cube('barrel_label', 0.20, 0.02, 0.14, 0, -0.30, 0.56, ACC, 0.002))
    o=join('barrel_rust', objs)
    export('barrel_rust', o, {'kind':'barrel'})

for fn in (build_pistol, build_rifle, build_sniper, build_soldier, build_crate, build_locker, build_car, build_barrel):
    fn()
print('DONE', OUT)
