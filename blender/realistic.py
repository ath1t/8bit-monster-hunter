# Smooth, skinned, textured cast for Shadebloom.
# Volumes are fused with a voxel remesh, UV-unwrapped, given packed PBR
# maps (albedo, normal, roughness/metal), and bound with automatic weights
# so the rig deforms the surface instead of swinging rigid blocks.
# Weapons and hard details are pinned to a single bone so they stay in the hand.

import math
import os
import bpy
from mathutils import Vector, Euler

SIZE = 256
_TEX = {}
_MATS = {}


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for block in (bpy.data.meshes, bpy.data.armatures, bpy.data.actions):
        for item in list(block):
            if item.users == 0 or block is bpy.data.actions:
                block.remove(item)


def _hash(ix, iy, seed):
    n = (ix * 374761393 + iy * 668265263 + seed * 1440662683) & 0xFFFFFFFF
    n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
    return (n & 0xFFFFFF) / 16777215.0


def _noise(x, y, seed):
    x0, y0 = math.floor(x), math.floor(y)
    fx, fy = x - x0, y - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    return (
        _hash(x0, y0, seed) * (1 - fx) * (1 - fy)
        + _hash(x0 + 1, y0, seed) * fx * (1 - fy)
        + _hash(x0, y0 + 1, seed) * (1 - fx) * fy
        + _hash(x0 + 1, y0 + 1, seed) * fx * fy
    )


def _fbm(x, y, seed):
    total, amp, freq, norm = 0.0, 1.0, 1.0, 0.0
    for i in range(4):
        total += _noise(x * freq, y * freq, seed + i * 17) * amp
        norm += amp
        amp *= 0.5
        freq *= 2.0
    return total / norm


def _image(name, pixels):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=False)
    img.pixels.foreach_set(pixels)
    img.pack()
    return img


def _pattern(kind, u, v, n, detail, seed):
    if kind == "scale":
        cell = 0.55 + 0.45 * math.sin(u * 46.0) * math.sin(v * 46.0)
        return n * 0.25 + cell * 0.75
    if kind == "cloth":
        weave = 0.5 + 0.5 * math.sin(u * 90.0) * math.sin(v * 90.0)
        return n * 0.45 + weave * 0.35 + detail * 0.2
    if kind == "fur":
        streak = 0.5 + 0.5 * math.sin(u * 8.0 + v * 70.0)
        return n * 0.35 + streak * 0.65
    if kind == "metal":
        scratch = _fbm(u * 48.0, v * 5.0, seed + 9)
        return n * 0.35 + scratch * 0.65
    if kind == "hide":
        pore = _fbm(u * 22.0, v * 22.0, seed + 4)
        return n * 0.55 + pore * 0.45
    if kind == "chitin":
        plate = 0.5 + 0.5 * math.sin(u * 18.0 + v * 6.0)
        return n * 0.4 + plate * 0.6
    return n * 0.75 + detail * 0.25


def texset(kind):
    """Albedo, OpenGL normal, and metallic-roughness (G=rough, B=metal)."""
    if _TEX and kind + "_alb" not in bpy.data.images:
        _TEX.clear()
        _MATS.clear()
    if kind in _TEX:
        return _TEX[kind]
    bases = {
        "skin": ((0.62, 0.42, 0.32), 0.55, 0.0, 9),
        "cloth": ((0.18, 0.22, 0.32), 0.78, 0.0, 3),
        "leather": ((0.32, 0.17, 0.10), 0.62, 0.0, 5),
        "metal": ((0.40, 0.41, 0.43), 0.4, 0.72, 11),
        "steel": ((0.30, 0.31, 0.33), 0.48, 0.5, 21),
        "hide": ((0.45, 0.28, 0.16), 0.72, 0.0, 7),
        "scale": ((0.16, 0.20, 0.18), 0.42, 0.18, 13),
        "fur": ((0.40, 0.24, 0.14), 0.86, 0.0, 4),
        "chitin": ((0.12, 0.18, 0.13), 0.38, 0.22, 15),
        "bone": ((0.82, 0.76, 0.62), 0.42, 0.04, 8),
    }
    base, rough, metal, seed = bases[kind]
    alb, nrm, mr, height = [], [], [], []
    for y in range(SIZE):
        row = []
        for x in range(SIZE):
            u, v = x / SIZE, y / SIZE
            n = _fbm(u * 7, v * 7, seed)
            detail = _fbm(u * 28, v * 28, seed + 3)
            h = _pattern(kind, u, v, n, detail, seed)
            row.append(h)
            tint = 0.68 + h * 0.55
            alb.extend((base[0] * tint, base[1] * tint, base[2] * tint, 1.0))
            r = min(1.0, max(0.04, rough + (detail - 0.5) * 0.22))
            mr.extend((1.0, r, metal, 1.0))
        height.append(row)
    normal = []
    for y in range(SIZE):
        for x in range(SIZE):
            hl = height[y][(x - 1) % SIZE]
            hr = height[y][(x + 1) % SIZE]
            hd = height[(y - 1) % SIZE][x]
            hu = height[(y + 1) % SIZE][x]
            nx, ny, nz = (hl - hr) * 2.2, (hd - hu) * 2.2, 1.0
            length = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            normal.extend((nx / length * 0.5 + 0.5, ny / length * 0.5 + 0.5, nz / length * 0.5 + 0.5, 1.0))
    packed = (_image(kind + "_alb", alb), _image(kind + "_nrm", normal), _image(kind + "_mr", mr))
    _TEX[kind] = packed
    return packed


def pbr(name, kind):
    if kind in _MATS:
        mat = _MATS[kind]
        if mat and mat.name in bpy.data.materials:
            return mat
    alb, nrm, mr = texset(kind)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.diffuse_color = (*_sample(alb), 1.0)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    def tex_node(img, loc, data=False):
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        node.location = loc
        if data:
            node.image.colorspace_settings.name = "Non-Color"
        return node
    a = tex_node(alb, (-520, 260))
    n = tex_node(nrm, (-520, 0), True)
    m = tex_node(mr, (-520, -260), True)
    normal = nt.nodes.new("ShaderNodeNormalMap")
    normal.location = (-220, 0)
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.location = (-220, -240)
    nt.links.new(a.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(n.outputs["Color"], normal.inputs["Color"])
    nt.links.new(normal.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(m.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    _MATS[kind] = mat
    return mat


def _sample(img):
    # Average-ish swatch for the Workbench viewport color.
    p = img.pixels
    return (p[0], p[1], p[2])


def sphere(loc, radius, segs=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=max(6, segs // 2), radius=radius, location=loc)
    return bpy.context.active_object


def capsule(a, b, radius, segs=8):
    a, b = Vector(a), Vector(b)
    mid = (a + b) * 0.5
    direction = b - a
    quat = direction.to_track_quat("Z", "Y")
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=radius, depth=max(0.02, direction.length), location=mid, rotation=quat.to_euler())
    cyl = bpy.context.active_object
    return [cyl, sphere(a, radius, segs), sphere(b, radius, segs)]


def fuse(parts, name, voxel, limit=7000):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    remesh = ob.modifiers.new("Remesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = voxel
    bpy.ops.object.modifier_apply(modifier="Remesh")
    if len(ob.data.polygons) > limit:
        dec = ob.modifiers.new("Decimate", "DECIMATE")
        dec.ratio = limit / len(ob.data.polygons)
        bpy.ops.object.modifier_apply(modifier="Decimate")
    smooth = ob.modifiers.new("Smooth", "SMOOTH")
    smooth.iterations = 4
    smooth.factor = 0.35
    bpy.ops.object.modifier_apply(modifier="Smooth")
    bpy.ops.object.shade_smooth()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.05, island_margin=0.02)
    bpy.ops.object.mode_set(mode="OBJECT")
    print(f"  {name}: {len(ob.data.polygons)} faces")
    return ob


def armature(name, bones):
    data = bpy.data.armatures.new(name)
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    edit = data.edit_bones
    for bname, head, tail, parent in bones:
        bone = edit.new(bname)
        bone.head = Vector(head)
        bone.tail = Vector(tail)
        if parent:
            bone.parent = edit[parent]
        try:
            bone.align_roll(Vector((1, 0, 0)))
        except Exception:
            pass
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj


def autoweight(mesh, arm):
    bpy.ops.object.select_all(action="DESELECT")
    mesh.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    try:
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    except RuntimeError as err:
        print("  auto-weight failed, using envelopes:", err)
        bpy.ops.object.parent_set(type="ARMATURE_ENVELOPE")


def pin(obj, arm, bone):
    obj.vertex_groups.clear()
    group = obj.vertex_groups.new(name=bone)
    group.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    obj.parent = arm
    for poly in obj.data.polygons:
        poly.use_smooth = True


def flat_blade(name, grip, tip, width, thickness, mat):
    grip, tip = Vector(grip), Vector(tip)
    mid = (grip + tip) * 0.5
    quat = (tip - grip).to_track_quat("Z", "Y")
    bpy.ops.mesh.primitive_cube_add(size=1, location=mid, rotation=quat.to_euler())
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (width, thickness, max(0.05, (tip - grip).length))
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    ob.data.materials.append(mat)
    bpy.ops.object.shade_smooth()
    return ob


def bake(arm, name, frames, pose_fn):
    if arm.animation_data is None:
        arm.animation_data_create()
    action = bpy.data.actions.new(name)
    arm.animation_data.action = action
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    for f in range(frames):
        pose = pose_fn(f / max(1, frames - 1))
        for bone in arm.pose.bones:
            bone.rotation_mode = "XYZ"
            spec = pose.get(bone.name, (0.0, 0.0, 0.0))
            if isinstance(spec, dict):
                bone.rotation_euler = Euler(spec.get("rot", (0.0, 0.0, 0.0)))
                bone.location = Vector(spec.get("loc", (0.0, 0.0, 0.0)))
            else:
                bone.rotation_euler = Euler(spec)
                bone.location = Vector((0.0, 0.0, 0.0))
            bone.keyframe_insert("rotation_euler", frame=f + 1)
            bone.keyframe_insert("location", frame=f + 1)
    for fc in action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"
    bpy.ops.object.mode_set(mode="OBJECT")
    arm.animation_data.action = None


def export_glb(path):
    for obj in bpy.context.scene.objects:
        if obj.type == "ARMATURE" and obj.animation_data:
            obj.animation_data.action = None
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.mode_set(mode="POSE")
            bpy.ops.pose.select_all(action="SELECT")
            bpy.ops.pose.transforms_clear()
            bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=False,
        export_yup=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_skins=True,
        export_morph=False,
        export_lights=False,
        export_cameras=False,
        export_image_format="JPEG",
        export_jpeg_quality=76,
    )
    print("exported", os.path.basename(path), os.path.getsize(path))


def _wave(t, speed=1.0, phase=0.0):
    return math.sin((t + phase) * math.tau * speed)


# Arms hang and bend so the hands sit in front of the hips, already closed on a grip.
HUMANOID = [
    ("Root", (0, 0, 0.98), (0, 0, 1.12), None),
    ("Hips", (0, 0, 0.98), (0, -0.02, 1.14), "Root"),
    ("Spine", (0, -0.02, 1.14), (0, -0.04, 1.40), "Hips"),
    ("Chest", (0, -0.04, 1.40), (0, -0.05, 1.56), "Spine"),
    ("Head", (0, -0.04, 1.56), (0, -0.08, 1.80), "Chest"),
    ("ArmL", (-0.16, -0.04, 1.46), (-0.32, -0.10, 1.20), "Chest"),
    ("ForeL", (-0.32, -0.10, 1.20), (-0.22, -0.18, 1.02), "ArmL"),
    ("HandL", (-0.22, -0.18, 1.02), (-0.16, -0.30, 0.94), "ForeL"),
    ("Thread", (-0.28, -0.14, 1.14), (-0.30, -0.30, 1.28), "ForeL"),
    ("ArmR", (0.16, -0.04, 1.46), (0.32, -0.10, 1.20), "Chest"),
    ("ForeR", (0.32, -0.10, 1.20), (0.22, -0.18, 1.02), "ArmR"),
    ("HandR", (0.22, -0.18, 1.02), (0.16, -0.30, 0.94), "ForeR"),
    ("ThighL", (-0.09, 0.0, 0.96), (-0.11, 0.02, 0.50), "Hips"),
    ("ShinL", (-0.11, 0.02, 0.50), (-0.11, 0.0, 0.06), "ThighL"),
    ("ThighR", (0.09, 0.0, 0.96), (0.11, 0.02, 0.50), "Hips"),
    ("ShinR", (0.11, 0.02, 0.50), (0.11, 0.0, 0.06), "ThighR"),
]

GRIP_R = Vector((0.18, -0.26, 0.96))
GRIP_L = Vector((-0.18, -0.26, 0.96))


def anim_humanoid(arm):
    def idle(t):
        s = _wave(t) * 0.04
        return {"Spine": (0.04 + s, 0, 0), "Head": (-0.05, 0, 0), "Chest": (s, 0, 0), "Thread": (_wave(t, 3) * 0.4, 0, 0)}
    def run(t):
        s = _wave(t)
        return {
            "Hips": (0.08 * s, 0, 0), "Spine": (0.16, 0, 0), "Head": (-0.06, 0, 0),
            "ThighL": (0.7 * s, 0, 0), "ThighR": (-0.7 * s, 0, 0),
            "ShinL": (max(-s, 0) * 0.85, 0, 0), "ShinR": (max(s, 0) * 0.85, 0, 0),
            "ArmL": (-0.5 * s, 0, 0), "ArmR": (0.5 * s, 0, 0),
            "Thread": (_wave(t, 4) * 0.5, 0, 0),
        }
    def attack(t):
        if t < 0.3:
            u = math.sin((t / 0.3) * math.pi * 0.5)
            return {"Spine": (-0.22 * u, 0, 0), "ArmR": (-1.05 * u, 0, 0), "ForeR": (-0.3 * u, 0, 0), "Head": (0.1 * u, 0, 0)}
        if t < 0.55:
            u = math.sin(((t - 0.3) / 0.25) * math.pi * 0.5)
            return {"Spine": (-0.22 + 0.6 * u, 0, 0), "ArmR": (-1.05 + 1.85 * u, 0, 0), "ForeR": (-0.3 + 0.5 * u, 0, 0)}
        u = (t - 0.55) / 0.45
        return {"Spine": (0.38 * (1 - u), 0, 0), "ArmR": (0.8 * (1 - u), 0, 0)}
    def dodge(t):
        lean = math.sin(t * math.pi)
        return {"Spine": (0.7 * lean, 0, 0), "Hips": (0.25 * lean, 0, 0), "ThighL": (0.4 * lean, 0, 0), "Head": (-0.2 * lean, 0, 0)}
    def silk(t):
        rise = math.sin(min(1, t / 0.7) * math.pi)
        return {"Spine": (-0.35 * rise, 0, 0), "ArmR": (-1.4 * rise, 0, 0), "ArmL": (-1.2 * rise, 0, 0), "Head": (-0.35 * rise, 0, 0), "Thread": (0.9 * rise, 0, 0)}
    def death(t):
        return {"Hips": (0.4 * t, 0, 0), "Spine": (1.1 * t, 0, 0), "Head": (0.5 * t, 0, 0), "ArmL": (0.5 * t, 0, 0), "ArmR": (0.6 * t, 0, 0)}
    def charge(t):
        u = min(1, t * 1.3)
        return {"Spine": (-0.15 * u, 0, 0), "ArmR": (-1.3 * u, 0, 0), "ForeR": (-0.2 * u, 0, 0), "Head": (0.12 * u, 0, 0)}
    def sharpen(t):
        return {"Spine": (0.55, 0, 0), "ArmR": (0.8, 0, 0), "ForeR": (0.5 + 0.12 * _wave(t, 2), 0, 0), "Head": (0.25, 0, 0)}
    def ride(t):
        bob = _wave(t) * 0.03
        # Drop the pelvis and spread the thighs so the hunter straddles, instead of standing on the saddle.
        return {
            "Hips": {"rot": (0.08 + bob, 0, 0), "loc": (0.0, 0.04, -0.28)},
            "Spine": (0.22, 0, 0), "Head": (-0.08, 0, 0),
            "ThighL": (1.15, 0.15, 0.55), "ThighR": (1.15, -0.15, -0.55),
            "ShinL": (-1.35, 0, 0), "ShinR": (-1.35, 0, 0),
            "ArmL": (0.35, 0, 0.25), "ArmR": (0.45, 0, -0.15),
        }
    for name, frames, fn in (
        ("Idle", 28, idle), ("Run", 18, run), ("Attack", 16, attack), ("Dodge", 12, dodge),
        ("Silk", 14, silk), ("Death", 16, death), ("Charge", 14, charge), ("Sharpen", 16, sharpen), ("Ride", 16, ride),
    ):
        bake(arm, name, frames, fn)


def _join(parts, name, mat):
    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        if mat.name not in [m.name for m in part.data.materials]:
            part.data.materials.append(mat)
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.active_object
    ob.name = name
    return ob


def gripping_hand(arm, bone, grip, side=1):
    """Fingers curled around a short vertical hilt, one mesh so the fist is a single draw."""
    skin = pbr("Skin", "skin")
    parts = [sphere(grip + Vector((0.0, 0.012, -0.01)), 0.034, 8)]
    for i in range(4):
        spread = (i - 1.5) * 0.016 * side
        base = grip + Vector((spread, 0.02, -0.055))
        mid = base + Vector((spread * 0.3, -0.028, -0.012))
        tip = base + Vector((spread * 0.15, -0.012, 0.02))
        for a, b, radius in ((base, mid, 0.011), (mid, tip, 0.008)):
            parts.extend(capsule(a, b, radius, 5))
    thumb_a = grip + Vector((-0.028 * side, 0.01, -0.02))
    thumb_b = grip + Vector((-0.01 * side, -0.02, -0.04))
    parts.extend(capsule(thumb_a, thumb_b, 0.012, 5))
    pin(_join(parts, bone + "Fist", skin), arm, bone)


def finish_humanoid(kind, arm, grip, weapons=False, hammer=False):
    metal = pbr("Metal", "metal")
    leather = pbr("Leather", "leather")
    gripping_hand(arm, "HandR", grip, 1)
    gripping_hand(arm, "HandL", GRIP_L, -1)
    if weapons:
        pin(flat_blade("WeaponLong", grip, grip + Vector((0.04, -0.16, 0.92)), 0.04, 0.012, metal), arm, "HandR")
        pin(flat_blade("WeaponLongHilt", grip + Vector((0, 0.01, -0.02)), grip + Vector((0.0, 0.02, -0.14)), 0.032, 0.032, leather), arm, "HandR")
        pin(flat_blade("WeaponCleaver", grip, grip + Vector((0.08, -0.1, 0.58)), 0.11, 0.018, metal), arm, "HandR")
        pin(flat_blade("WeaponFangR", grip, grip + Vector((0.02, -0.1, 0.36)), 0.028, 0.01, metal), arm, "HandR")
        pin(flat_blade("WeaponFangL", GRIP_L, GRIP_L + Vector((-0.02, -0.1, 0.36)), 0.028, 0.01, metal), arm, "HandL")
    if hammer:
        pin(flat_blade("Hammer", grip, grip + Vector((0.02, -0.05, 0.42)), 0.06, 0.06, metal), arm, "HandR")
    # Threadling on the off forearm.
    silk = pbr("Silk", "bone")
    body = sphere((-0.29, -0.2, 1.18), 0.035, 8)
    body.name = "Threadling"
    body.data.materials.append(silk)
    wing = pbr(kind + "Wing", "bone")
    for side, nm in ((-1, "WingL"), (1, "WingR")):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.29 + side * 0.055, -0.2, 1.24))
        w = bpy.context.active_object
        w.name = "Thread" + nm
        w.scale = (0.06, 0.012, 0.03)
        bpy.ops.object.transform_apply(scale=True)
        w.data.materials.append(wing)
        pin(w, arm, "Thread")
    pin(body, arm, "Thread")
    anim_humanoid(arm)


def build_humanoid(dye="cloth", weapons=False, hammer=False, arm_name="Hunter"):
    cloth = pbr("Cloth", dye)
    parts = []
    parts += capsule((0, -0.02, 1.16), (0, -0.04, 1.5), 0.16)
    parts.append(sphere((0, 0.04, 1.72), 0.17, 12))  # hood
    parts.append(sphere((0, -0.07, 1.66), 0.12, 14))
    parts.append(sphere((0, 0, 0.98), 0.15, 12))
    parts += capsule((-0.09, 0, 0.96), (-0.11, 0.01, 0.08), 0.075)
    parts += capsule((0.09, 0, 0.96), (0.11, 0.01, 0.08), 0.075)
    parts += capsule((-0.16, -0.04, 1.46), (-0.32, -0.10, 1.20), 0.055)
    parts += capsule((-0.32, -0.10, 1.20), (-0.22, -0.18, 1.02), 0.042)
    parts += capsule((0.16, -0.04, 1.46), (0.32, -0.10, 1.20), 0.055)
    parts += capsule((0.32, -0.10, 1.20), (0.22, -0.18, 1.02), 0.042)
    body = fuse(parts, "Body", 0.026, 9000)
    body.data.materials.append(cloth)
    arm = armature(arm_name, HUMANOID)
    autoweight(body, arm)
    # Face sits in the hood opening, skinned only to the head.
    skin = pbr("Skin", "skin")
    face = sphere((0, -0.12, 1.66), 0.09, 12)
    face.name = "Face"
    face.data.materials.append(skin)
    pin(face, arm, "Head")
    for side, x in (("L", -0.035), ("R", 0.035)):
        eye = sphere((x, -0.19, 1.68), 0.016, 8)
        eye.name = "Eye" + side
        eye.data.materials.append(pbr("EyeWhite", "bone"))
        pin(eye, arm, "Head")
        pupil = sphere((x, -0.202, 1.682), 0.008, 6)
        pupil.name = "Pupil" + side
        pupil.data.materials.append(pbr("Pupil", "chitin"))
        pin(pupil, arm, "Head")
    plate = pbr("Plate", "steel")
    chest = sphere((0, -0.14, 1.36), 0.12, 10)
    chest.scale = (1.15, 0.35, 0.85)
    bpy.ops.object.transform_apply(scale=True)
    chest.name = "Cuirass"
    chest.data.materials.append(plate)
    pin(chest, arm, "Chest")
    for side, x in (("L", -0.2), ("R", 0.2)):
        pad = sphere((x, -0.08, 1.48), 0.075, 8)
        pad.scale = (1.25, 0.38, 0.72)
        bpy.ops.object.transform_apply(scale=True)
        pad.name = "Pauldron" + side
        pad.data.materials.append(plate)
        pin(pad, arm, "Chest")
    belt = sphere((0, -0.04, 1.08), 0.1, 8)
    belt.scale = (1.5, 0.7, 0.35)
    bpy.ops.object.transform_apply(scale=True)
    belt.data.materials.append(pbr("Belt", "leather"))
    pin(belt, arm, "Hips")
    leather = pbr("Leather", "leather")
    for side, bone in ((-1, "ShinL"), (1, "ShinR")):
        parts = capsule((0.11 * side, 0.02, 0.18), (0.11 * side, 0.0, 0.02), 0.055, 6)
        foot = sphere((0.11 * side, -0.05, 0.035), 0.048, 6)
        foot.scale = (0.85, 1.45, 0.55)
        bpy.ops.object.transform_apply(scale=True)
        parts.append(foot)
        pin(_join(parts, bone + "Boot", leather), arm, bone)
    fur = pbr("Fur", "fur")
    hair = []
    for x in (-0.035, 0.0, 0.035):
        hair.extend(capsule((x, 0.02, 1.78), (x * 1.5, 0.1, 1.42), 0.016, 5))
    pin(_join(hair, "Hair", fur), arm, "Head")
    finish_humanoid(arm_name, arm, GRIP_R, weapons=weapons, hammer=hammer)
    return arm


def anim_quad(arm, prefix_legs=True):
    def idle(t):
        s = _wave(t) * 0.04
        return {"Body": (s, 0, 0), "Head": (s * 1.5, 0, 0), "Tail": (0.12 * _wave(t, 1, 0.2), 0, 0)}
    def run(t):
        s = _wave(t)
        return {
            "Body": (0.06, 0, 0), "Head": (-0.08, 0, 0), "Tail": (0.15 * s, 0, 0),
            "LegFL": (0.65 * s, 0, 0), "LegBR": (0.65 * s, 0, 0),
            "LegFR": (-0.65 * s, 0, 0), "LegBL": (-0.65 * s, 0, 0),
        }
    def attack(t):
        if t < 0.35:
            u = t / 0.35
            return {"Body": (-0.15 * u, 0, 0), "Head": (-0.35 * u, 0, 0)}
        u = math.sin(min(1, (t - 0.35) / 0.4) * math.pi)
        return {"Body": (-0.15 + 0.45 * u, 0, 0), "Head": (-0.35 + 0.7 * u, 0, 0)}
    def death(t):
        return {"Body": (0.2 * t, 0, 0), "Head": (0.7 * t, 0, 0)}
    def cast(t):
        u = math.sin(t * math.pi)
        return {"Body": (-0.2 * u, 0, 0), "Head": (-0.55 * u, 0, 0)}
    for name, frames, fn in (("Idle", 24, idle), ("Run", 16, run), ("Attack", 14, attack), ("Cast", 14, cast), ("Death", 14, death)):
        bake(arm, name, frames, fn)


def build_cat():
    fur = pbr("Fur", "fur")
    parts = []
    parts.append(sphere((0, 0.02, 0.28), 0.16, 12))
    parts.append(sphere((0, -0.2, 0.36), 0.12, 12))
    parts += capsule((0, 0.16, 0.3), (0, 0.42, 0.4), 0.025, 6)
    for y, x in ((-0.05, -0.08), (-0.05, 0.08), (0.16, -0.08), (0.16, 0.08)):
        parts += capsule((x, y, 0.2), (x, y, 0.04), 0.028, 6)
    body = fuse(parts, "Body", 0.018)
    body.data.materials.append(fur)
    bones = [
        ("Root", (0, 0, 0.26), (0, -0.05, 0.26), None),
        ("Body", (0, 0.05, 0.28), (0, -0.12, 0.32), "Root"),
        ("Head", (0, -0.12, 0.34), (0, -0.32, 0.38), "Body"),
        ("Tail", (0, 0.18, 0.3), (0, 0.46, 0.42), "Body"),
        ("LegFL", (-0.08, -0.05, 0.2), (-0.08, -0.05, 0.03), "Body"),
        ("LegFR", (0.08, -0.05, 0.2), (0.08, -0.05, 0.03), "Body"),
        ("LegBL", (-0.08, 0.16, 0.2), (-0.08, 0.16, 0.03), "Body"),
        ("LegBR", (0.08, 0.16, 0.2), (0.08, 0.16, 0.03), "Body"),
    ]
    arm = armature("Soot", bones)
    autoweight(body, arm)
    for side, x in (("L", -0.04), ("R", 0.04)):
        eye = sphere((x, -0.28, 0.38), 0.018, 6)
        eye.data.materials.append(pbr("CatEye", "bone"))
        pin(eye, arm, "Head")
    anim_quad(arm)
    return arm


def build_dog():
    fur = pbr("DogFur", "fur")
    parts = []
    parts += capsule((0, 0.35, 0.62), (0, -0.35, 0.58), 0.16, 10)
    parts.append(sphere((0, -0.58, 0.72), 0.13, 12))
    parts += capsule((0, -0.68, 0.66), (0, -0.9, 0.62), 0.06, 8)
    parts += capsule((0, 0.4, 0.68), (0, 0.75, 0.86), 0.03, 6)
    for y in (-0.28, 0.28):
        for x in (-0.12, 0.12):
            parts += capsule((x, y, 0.5), (x, y, 0.04), 0.045, 8)
    body = fuse(parts, "Body", 0.026)
    body.data.materials.append(fur)
    bones = [
        ("Root", (0, 0, 0.6), (0, -0.1, 0.6), None),
        ("Body", (0, 0.1, 0.62), (0, -0.4, 0.6), "Root"),
        ("Head", (0, -0.45, 0.66), (0, -0.85, 0.7), "Body"),
        ("Tail", (0, 0.4, 0.68), (0, 0.78, 0.88), "Body"),
        ("LegFL", (-0.12, -0.28, 0.5), (-0.12, -0.28, 0.04), "Body"),
        ("LegFR", (0.12, -0.28, 0.5), (0.12, -0.28, 0.04), "Body"),
        ("LegBL", (-0.12, 0.28, 0.52), (-0.12, 0.28, 0.04), "Body"),
        ("LegBR", (0.12, 0.28, 0.52), (0.12, 0.28, 0.04), "Body"),
    ]
    arm = armature("Bramble", bones)
    autoweight(body, arm)
    saddle = sphere((0, 0.0, 0.8), 0.1, 8)
    saddle.scale = (1.1, 1.6, 0.35)
    bpy.ops.object.transform_apply(scale=True)
    saddle.data.materials.append(pbr("Saddle", "leather"))
    pin(saddle, arm, "Body")
    for side, x in (("L", -0.05), ("R", 0.05)):
        eye = sphere((x, -0.68, 0.76), 0.02, 6)
        eye.data.materials.append(pbr("DogEye", "chitin"))
        pin(eye, arm, "Head")
    anim_quad(arm)
    return arm


def build_boar():
    hide = pbr("BoarHide", "hide")
    parts = []
    parts += capsule((0, 0.55, 0.72), (0, -0.55, 0.78), 0.32, 12)
    parts.append(sphere((0, -0.85, 0.78), 0.22, 12))
    parts += capsule((0, -0.95, 0.7), (0, -1.25, 0.64), 0.12, 8)
    parts.append(sphere((-0.14, -0.95, 0.98), 0.07, 8))
    parts.append(sphere((0.14, -0.95, 0.98), 0.07, 8))
    for y in (-0.3, 0.45):
        for x in (-0.22, 0.22):
            parts += capsule((x, y, 0.6), (x, y, 0.05), 0.07, 8)
    body = fuse(parts, "Body", 0.035)
    body.data.materials.append(hide)
    bones = [
        ("Root", (0, 0, 0.7), (0, -0.1, 0.7), None),
        ("Body", (0, 0.2, 0.74), (0, -0.55, 0.78), "Root"),
        ("Head", (0, -0.6, 0.78), (0, -1.2, 0.7), "Body"),
        ("Tail", (0, 0.6, 0.74), (0, 1.05, 0.85), "Body"),
        ("LegFL", (-0.22, -0.3, 0.55), (-0.22, -0.3, 0.04), "Body"),
        ("LegFR", (0.22, -0.3, 0.55), (0.22, -0.3, 0.04), "Body"),
        ("LegBL", (-0.22, 0.45, 0.55), (-0.22, 0.45, 0.04), "Body"),
        ("LegBR", (0.22, 0.45, 0.55), (0.22, 0.45, 0.04), "Body"),
    ]
    arm = armature("Tuskbane", bones)
    autoweight(body, arm)
    ivory = pbr("Ivory", "bone")
    for side, x in ((-1, -0.08), (1, 0.08)):
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.035, depth=0.36, location=(x, -1.15, 0.58), rotation=(1.7, 0.2 * side, 0))
        tusk = bpy.context.active_object
        tusk.data.materials.append(ivory)
        pin(tusk, arm, "Head")
    for i, y in enumerate((-0.15, 0.05, 0.25, 0.45)):
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.04, depth=0.16, location=(0, y, 1.08))
        br = bpy.context.active_object
        br.data.materials.append(pbr(f"Bristle{i}", "fur"))
        pin(br, arm, "Body")
    eye_m = pbr("BoarEye", "chitin")
    for x in (-0.1, 0.1):
        eye = sphere((x, -0.98, 0.9), 0.035, 8)
        eye.data.materials.append(eye_m)
        pin(eye, arm, "Head")
    anim_quad(arm)
    return arm


def build_spider():
    chitin = pbr("Chitin", "chitin")
    parts = [sphere((0, 0.35, 0.62), 0.42, 14), sphere((0, -0.18, 0.5), 0.24, 12)]
    for i in range(8):
        side = -1 if i < 4 else 1
        y = -0.02 + (i % 4) * 0.18
        hip = Vector((side * 0.2, y, 0.5))
        knee = Vector((side * 0.55, y, 0.32))
        foot = Vector((side * 0.95, y, 0.05))
        parts += capsule(hip, knee, 0.045, 6)
        parts += capsule(knee, foot, 0.03, 6)
    body = fuse(parts, "Body", 0.022)
    body.data.materials.append(chitin)
    bones = [
        ("Root", (0, 0, 0.55), (0, -0.05, 0.55), None),
        ("Body", (0, 0.2, 0.6), (0, -0.15, 0.55), "Root"),
        ("Head", (0, -0.15, 0.5), (0, -0.45, 0.46), "Body"),
    ]
    for i in range(8):
        side = -1 if i < 4 else 1
        y = -0.02 + (i % 4) * 0.18
        bones.append((f"Leg{i}", (side * 0.2, y, 0.5), (side * 0.55, y, 0.32), "Body"))
        bones.append((f"Shin{i}", (side * 0.55, y, 0.32), (side * 0.95, y, 0.05), f"Leg{i}"))
    arm = armature("Silkreaver", bones)
    autoweight(body, arm)
    eye_m = pbr("SpiderEye", "bone")
    for i in range(4):
        eye = sphere((-0.08 + i * 0.05, -0.36, 0.62), 0.022, 6)
        eye.data.materials.append(eye_m)
        pin(eye, arm, "Head")
    def run(t):
        pose = {"Body": (0.03 * _wave(t, 2), 0, 0), "Head": (0.08 * _wave(t), 0, 0)}
        for i in range(8):
            s = _wave(t, 1, i * 0.12)
            pose[f"Leg{i}"] = (0.5 * s, 0, 0)
            pose[f"Shin{i}"] = (0.45 * max(-s, 0), 0, 0)
        return pose
    def idle(t):
        pose = {"Body": (0.02 * _wave(t), 0, 0)}
        for i in range(8):
            pose[f"Leg{i}"] = (0.06 * _wave(t, 1, i * 0.1), 0, 0)
        return pose
    bake(arm, "Idle", 20, idle)
    bake(arm, "Run", 16, run)
    bake(arm, "Attack", 12, lambda t: {"Head": (-0.4 * math.sin(t * math.pi), 0, 0), "Body": (-0.1 * math.sin(t * math.pi), 0, 0)})
    bake(arm, "Cast", 12, lambda t: {"Head": (0.25 * math.sin(t * math.pi), 0, 0)})
    bake(arm, "Death", 12, lambda t: {"Body": (0.15 * t, 0, 0), "Head": (0.5 * t, 0, 0)})
    return arm


def build_wyvern():
    scale = pbr("Wyrm", "scale")
    parts = []
    parts += capsule((0, 0.15, 0.95), (0, -0.45, 1.35), 0.22, 10)
    parts.append(sphere((0, -0.85, 1.55), 0.16, 12))
    parts += capsule((0, 0.25, 0.9), (0, 1.15, 0.55), 0.08, 8)
    parts += capsule((-0.16, 0.05, 0.85), (-0.2, 0.05, 0.06), 0.07, 8)
    parts += capsule((0.16, 0.05, 0.85), (0.2, 0.05, 0.06), 0.07, 8)
    parts += capsule((-0.25, -0.4, 1.2), (-0.45, -0.5, 0.7), 0.05, 6)
    parts += capsule((0.25, -0.4, 1.2), (0.45, -0.5, 0.7), 0.05, 6)
    body = fuse(parts, "Body", 0.032)
    body.data.materials.append(scale)
    bones = [
        ("Root", (0, 0, 0.95), (0, -0.1, 1.0), None),
        ("Hips", (0, 0.15, 0.95), (0, -0.1, 1.05), "Root"),
        ("Spine", (0, -0.1, 1.1), (0, -0.45, 1.4), "Hips"),
        ("Chest", (0, -0.45, 1.4), (0, -0.7, 1.55), "Spine"),
        ("Head", (0, -0.7, 1.55), (0, -1.1, 1.55), "Chest"),
        ("Tail", (0, 0.3, 0.9), (0, 1.2, 0.5), "Hips"),
        ("WingL", (-0.2, -0.3, 1.45), (-1.15, -0.15, 1.6), "Chest"),
        ("WingR", (0.2, -0.3, 1.45), (1.15, -0.15, 1.6), "Chest"),
        ("ThighL", (-0.16, 0.05, 0.85), (-0.2, 0.05, 0.05), "Hips"),
        ("ThighR", (0.16, 0.05, 0.85), (0.2, 0.05, 0.05), "Hips"),
        ("ArmL", (-0.25, -0.4, 1.2), (-0.5, -0.5, 0.7), "Chest"),
        ("ArmR", (0.25, -0.4, 1.2), (0.5, -0.5, 0.7), "Chest"),
    ]
    arm = armature("Embercrest", bones)
    autoweight(body, arm)
    membrane = pbr("Membrane", "leather")
    for side, bone in ((-1, "WingL"), (1, "WingR")):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(side * 0.7, -0.2, 1.5))
        wing = bpy.context.active_object
        wing.scale = (0.9, 0.45, 0.02)
        bpy.ops.object.transform_apply(scale=True)
        wing.data.materials.append(membrane)
        bpy.ops.object.shade_smooth()
        pin(wing, arm, bone)
    for x in (-0.06, 0.06):
        eye = sphere((x, -0.98, 1.62), 0.025, 8)
        eye.data.materials.append(pbr("WyrmEye", "bone"))
        pin(eye, arm, "Head")
    def idle(t):
        s = _wave(t) * 0.05
        return {"Spine": (s, 0, 0), "Head": (-0.08 + s, 0, 0), "Tail": (0.1 * _wave(t), 0, 0), "WingL": (0, 0, 0.08 * s), "WingR": (0, 0, -0.08 * s)}
    def run(t):
        s = _wave(t)
        return {"Spine": (0.2, 0, 0), "ThighL": (0.65 * s, 0, 0), "ThighR": (-0.65 * s, 0, 0), "ArmL": (-0.35 * s, 0, 0), "ArmR": (0.35 * s, 0, 0), "Tail": (0.2 * s, 0, 0)}
    def attack(t):
        u = math.sin(t * math.pi)
        if t < 0.3:
            return {"Spine": (-0.25 * (t / 0.3), 0, 0), "Head": (-0.4 * (t / 0.3), 0, 0)}
        return {"Spine": (-0.25 + 0.7 * u, 0, 0), "Head": (-0.4 + 0.9 * u, 0, 0), "Tail": (0.4 * u, 0, 0)}
    bake(arm, "Idle", 20, idle)
    bake(arm, "Run", 14, run)
    bake(arm, "Attack", 14, attack)
    bake(arm, "Cast", 14, lambda t: {"Spine": (-0.45 * math.sin(t * math.pi), 0, 0), "Head": (-0.2 * math.sin(t * math.pi), 0, 0), "WingL": (0, -0.3 * math.sin(t * math.pi), 0.4 * math.sin(t * math.pi)), "WingR": (0, 0.3 * math.sin(t * math.pi), -0.4 * math.sin(t * math.pi))})
    bake(arm, "Death", 14, lambda t: {"Spine": (0.8 * t, 0, 0), "Head": (0.4 * t, 0, 0), "Hips": (0.3 * t, 0, 0)})
    return arm


def build_serpent():
    hide = pbr("Serpent", "scale")
    parts = []
    for i in range(7):
        y = i * 0.48
        r = 0.22 - i * 0.02
        parts.append(sphere((0, y, 0.4), r, 12))
    parts.append(sphere((0, -0.35, 0.5), 0.2, 12))
    body = fuse(parts, "Body", 0.028)
    body.data.materials.append(hide)
    bones = []
    for i in range(6):
        y = i * 0.5
        bones.append((f"Seg{i}", (0, y, 0.4), (0, y + 0.5, 0.4), None if i == 0 else f"Seg{i-1}"))
    bones.append(("Head", (0, 0, 0.42), (0, -0.55, 0.52), "Seg0"))
    arm = armature("Stormspine", bones)
    autoweight(body, arm)
    fin = pbr("Fin", "bone")
    for i in range(5):
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.04, depth=0.18, location=(0, 0.3 + i * 0.48, 0.62))
        f = bpy.context.active_object
        f.data.materials.append(fin)
        pin(f, arm, f"Seg{min(i, 5)}")
    for x in (-0.08, 0.08):
        eye = sphere((x, -0.42, 0.58), 0.03, 8)
        eye.data.materials.append(pbr("SerpentEye", "bone"))
        pin(eye, arm, "Head")
    def idle(t):
        pose = {"Head": (0.06 * _wave(t), 0, 0)}
        for i in range(6):
            pose[f"Seg{i}"] = (0.04 * _wave(t, 1, i * 0.08), 0, 0.1 * _wave(t, 1, i * 0.1))
        return pose
    def run(t):
        pose = {"Head": (-0.08, 0, 0.15 * _wave(t))}
        for i in range(6):
            pose[f"Seg{i}"] = (0.05 * _wave(t, 2, i * 0.1), 0, 0.28 * _wave(t, 1, i * 0.14))
        return pose
    bake(arm, "Idle", 24, idle)
    bake(arm, "Run", 16, run)
    bake(arm, "Attack", 14, lambda t: {"Head": (-0.7 * math.sin(t * math.pi), 0, 0), "Seg0": (-0.35 * math.sin(t * math.pi), 0, 0)})
    bake(arm, "Cast", 14, lambda t: {"Head": (-0.45 * math.sin(t * math.pi), 0, 0), "Seg1": (0.2 * math.sin(t * math.pi), 0, 0)})
    bake(arm, "Death", 14, lambda t: {"Head": (0.5 * t, 0, 0), **{f"Seg{i}": (0.1 * t, 0, 0.25 * t * (i - 2)) for i in range(6)}})
    return arm


def build_small(kind):
    if kind == "pebblit":
        mat = pbr("Rock", "hide")
        parts = [sphere((0, 0, 0.16), 0.12, 10), sphere((0, -0.14, 0.14), 0.07, 8)]
        body = fuse(parts, "Body", 0.016)
        body.data.materials.append(mat)
        bones = [
            ("Root", (0, 0, 0.14), (0, -0.02, 0.14), None),
            ("Body", (0, 0.02, 0.16), (0, -0.08, 0.16), "Root"),
            ("Head", (0, -0.08, 0.15), (0, -0.2, 0.14), "Body"),
        ]
        arm = armature("Pebblit", bones)
        autoweight(body, arm)
        bake(arm, "Idle", 12, lambda t: {"Body": (0.05 * _wave(t), 0, 0), "Head": (0.08 * _wave(t), 0, 0)})
        bake(arm, "Run", 10, lambda t: {"Body": (0.12 * _wave(t, 2), 0, 0), "Head": (-0.06, 0, 0)})
        bake(arm, "Attack", 10, lambda t: {"Head": (-0.3 * math.sin(t * math.pi), 0, 0)})
        bake(arm, "Death", 10, lambda t: {"Body": (0.4 * t, 0, 0)})
        return arm
    mat = pbr("Wisp", "scale")
    parts = capsule((0, 0.05, 0.26), (0, -0.22, 0.28), 0.04, 6)
    parts.append(sphere((0, -0.24, 0.3), 0.055, 8))
    body = fuse(parts, "Body", 0.012)
    body.data.materials.append(mat)
    bones = [
        ("Root", (0, 0, 0.26), (0, -0.05, 0.26), None),
        ("Body", (0, 0, 0.26), (0, -0.18, 0.28), "Root"),
        ("Head", (0, -0.18, 0.28), (0, -0.32, 0.3), "Body"),
        ("WingL", (0, -0.05, 0.3), (-0.2, -0.02, 0.34), "Body"),
        ("WingR", (0, -0.05, 0.3), (0.2, -0.02, 0.34), "Body"),
    ]
    arm = armature("Wispwyrm", bones)
    autoweight(body, arm)
    membrane = pbr("WispWing", "bone")
    for side, bone in ((-1, "WingL"), (1, "WingR")):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(side * 0.12, -0.05, 0.32))
        w = bpy.context.active_object
        w.scale = (0.14, 0.06, 0.008)
        bpy.ops.object.transform_apply(scale=True)
        w.data.materials.append(membrane)
        pin(w, arm, bone)
    bake(arm, "Idle", 12, lambda t: {"WingL": (0, 0, 0.5 * _wave(t, 2)), "WingR": (0, 0, -0.5 * _wave(t, 2)), "Body": (0.08 * _wave(t), 0, 0)})
    bake(arm, "Run", 10, lambda t: {"WingL": (0, 0, 0.7 * _wave(t, 3)), "WingR": (0, 0, -0.7 * _wave(t, 3))})
    bake(arm, "Attack", 10, lambda t: {"Head": (-0.4 * math.sin(t * math.pi), 0, 0)})
    bake(arm, "Death", 10, lambda t: {"Body": (0.6 * t, 0, 0)})
    return arm


BUILDERS = {
    "hunter": lambda: build_humanoid("cloth", weapons=True, arm_name="Hunter"),
    "smith": lambda: build_humanoid("leather", hammer=True, arm_name="Smith"),
    "clerk": lambda: build_humanoid("cloth", arm_name="Clerk"),
    "soot": build_cat,
    "bramble": build_dog,
    "tuskbane": build_boar,
    "silkreaver": build_spider,
    "embercrest": build_wyvern,
    "stormspine": build_serpent,
    "pebblit": lambda: build_small("pebblit"),
    "wispwyrm": lambda: build_small("wisp"),
}

FILES = {
    "hunter": "hunter.glb",
    "smith": "npc_smith.glb",
    "clerk": "npc_clerk.glb",
    "soot": "soot.glb",
    "bramble": "bramble.glb",
    "tuskbane": "tuskbane.glb",
    "silkreaver": "silkreaver.glb",
    "embercrest": "embercrest.glb",
    "stormspine": "stormspine.glb",
    "pebblit": "pebblit.glb",
    "wispwyrm": "wispwyrm.glb",
}


def place(name):
    clear_scene()
    print("place", name)
    return BUILDERS[name]()


def export_all(model_dir):
    os.makedirs(model_dir, exist_ok=True)
    # Warm the shared maps once.
    for kind in ("skin", "cloth", "leather", "metal", "steel", "hide", "scale", "fur", "chitin", "bone"):
        texset(kind)
    for name, filename in FILES.items():
        print("building", name)
        place(name)
        export_glb(os.path.join(model_dir, filename))
