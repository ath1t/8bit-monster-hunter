# Shadebloom Hollow — procedural low-poly cast and UI art.
# Run: blender -b -P blender/build_all.py
# Models are rigid-skinned (one bone per body part) and exported as GLB
# with baked idle / run / attack / cast / death clips. UI art is rendered
# with the Workbench engine so it stays deterministic on a headless CPU.

import bpy
import json
import math
import os
import struct
import sys
from mathutils import Vector, Euler

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODEL_DIR = os.path.join(ROOT, "assets", "models")
UI_DIR = os.path.join(ROOT, "assets", "ui")
ICON_DIR = os.path.join(ROOT, "assets", "icons")
os.makedirs(MODEL_DIR, exist_ok=True)
os.makedirs(UI_DIR, exist_ok=True)
os.makedirs(ICON_DIR, exist_ok=True)

# ---------------------------------------------------------------------------
# Scene helpers
# ---------------------------------------------------------------------------

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 24
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def material(name, rgb, rough=0.55, metal=0.0, emit=0.0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1.0)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        bsdf.inputs["Emission Color"].default_value = (*rgb, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit
    return m


def _activate(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def _flat(ob):
    for poly in ob.data.polygons:
        poly.use_smooth = False


def _group(ob, bone):
    vg = ob.vertex_groups.new(name=bone)
    vg.add(list(range(len(ob.data.vertices))), 1.0, "REPLACE")


def cube(name, loc, dim, mat, bone, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = dim
    _activate(ob)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ob.data.materials.append(mat)
    _flat(ob)
    _group(ob, bone)
    return ob


def ball(name, loc, radius, mat, bone, segs=8):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segs, ring_count=max(4, segs // 2), radius=radius, location=loc
    )
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    _flat(ob)
    _group(ob, bone)
    return ob


def cone(name, loc, radius, depth, mat, bone, rot=(0, 0, 0), verts=6):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=radius, radius2=0.0, depth=depth, location=loc, rotation=rot
    )
    ob = bpy.context.active_object
    ob.name = name
    _activate(ob)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ob.data.materials.append(mat)
    _flat(ob)
    _group(ob, bone)
    return ob


def segment(name, a, b, r0, r1, mat, bone, verts=8):
    """Tapered limb from point a to point b, skinned to one bone."""
    a = Vector(a)
    b = Vector(b)
    mid = (a + b) / 2
    direction = b - a
    length = max(0.02, direction.length)
    quat = direction.to_track_quat("Z", "Y")
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r0, radius2=r1, depth=length,
        location=mid, rotation=quat.to_euler(),
    )
    ob = bpy.context.active_object
    ob.name = name
    _activate(ob)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ob.data.materials.append(mat)
    _flat(ob)
    _group(ob, bone)
    return ob


def ellipsoid(name, loc, radii, mat, bone, segs=10):
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segs, ring_count=max(5, segs // 2), radius=1.0, location=loc,
    )
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = radii
    _activate(ob)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ob.data.materials.append(mat)
    _flat(ob)
    _group(ob, bone)
    return ob


def flat_blade(name, grip, tip, width, thickness, mat, bone):
    """A flat blade whose grip sits on `grip`. Every vertex belongs to `bone` (the hand)."""
    grip = Vector(grip)
    tip = Vector(tip)
    mid = (grip + tip) / 2
    direction = tip - grip
    length = max(0.05, direction.length)
    quat = direction.to_track_quat("Z", "Y")
    bpy.ops.mesh.primitive_cube_add(size=1, location=mid, rotation=quat.to_euler())
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = (width, thickness, length)
    _activate(ob)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ob.data.materials.append(mat)
    _flat(ob)
    _group(ob, bone)
    return ob


def bind(ob, arm):
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    ob.parent = arm
    return ob


def cyl(name, loc, radius, depth, mat, bone, rot=(0, 0, 0), verts=7):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot
    )
    ob = bpy.context.active_object
    ob.name = name
    _activate(ob)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ob.data.materials.append(mat)
    _flat(ob)
    _group(ob, bone)
    return ob


def make_armature(name, bones):
    arm_data = bpy.data.armatures.new(name)
    arm = bpy.data.objects.new(name, arm_data)
    bpy.context.scene.collection.objects.link(arm)
    _activate(arm)
    bpy.ops.object.mode_set(mode="EDIT")
    edit = arm.data.edit_bones
    for bname, head, tail, parent in bones:
        b = edit.new(bname)
        b.head = Vector(head)
        b.tail = Vector(tail)
        if parent:
            b.parent = edit[parent]
        # Local +X swings limbs forward (character faces -Y).
        try:
            b.align_roll(Vector((1, 0, 0)))
        except Exception:
            pass
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def join_skin(parts, arm, mesh_name="Body"):
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    body = bpy.context.active_object
    body.name = mesh_name
    mod = body.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    body.parent = arm
    return body


def loose_mesh(name, loc, dim, mat, rot=(0, 0, 0)):
    """Unskinned prop (a weapon) parented later by the caller."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = dim
    _activate(ob)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    ob.data.materials.append(mat)
    _flat(ob)
    return ob


def bake(arm, name, frames, pose_fn):
    if arm.animation_data is None:
        arm.animation_data_create()
    action = bpy.data.actions.new(name)
    arm.animation_data.action = action
    _activate(arm)
    bpy.ops.object.mode_set(mode="POSE")
    for f in range(frames):
        pose = pose_fn(f / max(1, frames - 1))
        for bone in arm.pose.bones:
            bone.rotation_mode = "XYZ"
            bone.rotation_euler = Euler(pose.get(bone.name, (0.0, 0.0, 0.0)))
            bone.keyframe_insert("rotation_euler", frame=f + 1)
    for fc in action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"
    action.name = name
    bpy.ops.object.mode_set(mode="OBJECT")
    # Leave the action unassigned so the bind pose stays put. The glTF
    # exporter picks up every action in the file as its own clip.
    arm.animation_data.action = None
    return action


def export_glb(path):
    arms = [ob for ob in bpy.context.scene.objects if ob.type == "ARMATURE"]
    for arm in arms:
        if arm.animation_data:
            arm.animation_data.action = None
        _activate(arm)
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
        export_nla_strips=False,
        export_skins=True,
        export_morph=False,
        export_lights=False,
        export_cameras=False,
        export_optimize_animation_size=True,
        export_anim_slide_to_zero=True,
        export_rest_position_armature=True,
    )
    print("exported", os.path.basename(path), os.path.getsize(path))


# ---------------------------------------------------------------------------
# Shared palettes and clips
# ---------------------------------------------------------------------------

SKIN = (0.80, 0.60, 0.45)
INK = (0.10, 0.11, 0.14)
CLOTH = (0.18, 0.24, 0.38)
CLOTH_D = (0.11, 0.13, 0.18)
SCARF = (0.78, 0.28, 0.22)
BRASS = (0.74, 0.56, 0.28)
STEEL = (0.62, 0.66, 0.72)
BONE = (0.86, 0.80, 0.66)
HAIR = (0.07, 0.06, 0.06)
EYE = (0.93, 0.90, 0.82)


def wave(t, speed=1.0, phase=0.0):
    return math.sin((t + phase) * math.tau * speed)


def anim_humanoid(arm):
    # Rotations are bone-local. On this rig, X swings limbs forward and back.
    # Kept modest so rigid parts stay joined at the joints.
    def idle(t):
        s = wave(t) * 0.045
        flap = wave(t, 3) * 0.35
        return {
            "Spine": (0.05 + s, 0, 0), "Head": (-0.06 + s * 0.4, 0, 0),
            "ArmL": (0.18, 0, 0), "ArmR": (0.22, 0, 0),
            "Thread": (flap, 0, 0),
        }

    def run(t):
        s = wave(t)
        flap = wave(t, 4) * 0.45
        return {
            "Spine": (0.22, 0, 0),
            "Head": (-0.08, 0, 0),
            "Hips": (0.06 * s, 0, 0),
            "ThighL": (0.75 * s, 0, 0),
            "ThighR": (-0.75 * s, 0, 0),
            "ShinL": (max(-s, 0) * 0.7, 0, 0),
            "ShinR": (max(s, 0) * 0.7, 0, 0),
            "ArmL": (-0.55 * s, 0, 0),
            "ArmR": (0.55 * s, 0, 0),
            "Thread": (flap, 0, 0),
        }

    def attack(t):
        # Anticipation, then the cut, then a short recover.
        if t < 0.28:
            u = math.sin((t / 0.28) * math.pi * 0.5)
            return {"Spine": (-0.18 * u, 0, 0), "ArmR": (-0.95 * u, 0, 0), "ForeR": (-0.25 * u, 0, 0), "Head": (0.08 * u, 0, 0)}
        if t < 0.55:
            u = math.sin(((t - 0.28) / 0.27) * math.pi * 0.5)
            return {"Spine": (-0.18 + 0.55 * u, 0, 0), "ArmR": (-0.95 + 1.7 * u, 0, 0), "ForeR": (-0.25 + 0.45 * u, 0, 0), "Head": (0.08 - 0.16 * u, 0, 0)}
        u = (t - 0.55) / 0.45
        return {"Spine": (0.37 * (1 - u), 0, 0), "ArmR": (0.75 * (1 - u), 0, 0), "ForeR": (0.2 * (1 - u), 0, 0)}

    def dodge(t):
        lean = math.sin(t * math.pi)
        return {"Spine": (0.55 * lean, 0, 0), "ThighL": (0.35 * lean, 0, 0), "ThighR": (0.2 * lean, 0, 0), "Head": (-0.15 * lean, 0, 0)}

    def silk(t):
        rise = math.sin(min(1, t / 0.72) * math.pi)
        return {
            "Spine": (-0.28 * rise, 0, 0), "ArmR": (-1.25 * rise, 0, 0), "ArmL": (-1.05 * rise, 0, 0),
            "Head": (-0.3 * rise, 0, 0), "Thread": (0.8 * rise, 0, 0),
        }

    def death(t):
        k = t
        return {"Spine": (0.9 * k, 0, 0), "Head": (0.4 * k, 0, 0), "ThighL": (0.3 * k, 0, 0), "ArmL": (0.4 * k, 0, 0), "ArmR": (0.4 * k, 0, 0)}

    def charge(t):
        hold = min(1, t * 1.4)
        return {"Spine": (-0.12 * hold, 0, 0), "ArmR": (-1.15 * hold, 0, 0), "Head": (0.1 * hold, 0, 0)}

    def sharpen(t):
        return {"Spine": (0.45, 0, 0), "ArmR": (0.7, 0, 0), "ForeR": (0.4 + 0.15 * wave(t, 2), 0, 0), "Head": (0.2, 0, 0)}

    def ride(t):
        s = wave(t) * 0.04
        return {
            "Spine": (0.1 + s, 0, 0),
            "ThighL": (0.85, 0, 0), "ThighR": (0.85, 0, 0),
            "ShinL": (0.7, 0, 0), "ShinR": (0.7, 0, 0),
            "ArmL": (0.35, 0, 0), "ArmR": (0.4, 0, 0),
        }

    bake(arm, "Idle", 24, idle)
    bake(arm, "Run", 16, run)
    bake(arm, "Attack", 14, attack)
    bake(arm, "Dodge", 12, dodge)
    bake(arm, "Silk", 12, silk)
    bake(arm, "Death", 16, death)
    bake(arm, "Charge", 12, charge)
    bake(arm, "Sharpen", 16, sharpen)
    bake(arm, "Ride", 16, ride)


def anim_quad(arm, attack_bone="Head"):
    def idle(t):
        s = wave(t) * 0.03
        return {"Body": (s, 0, 0), "Head": (s * 2, 0, 0), "Tail": (0, 0, 0.15 * wave(t, 1, 0.2))}

    def run(t):
        s = wave(t)
        return {
            "Body": (0.08, 0, 0.04 * s),
            "Head": (-0.1, 0, 0),
            "LegFL": (0.7 * s, 0, 0),
            "LegBR": (0.7 * s, 0, 0),
            "LegFR": (-0.7 * s, 0, 0),
            "LegBL": (-0.7 * s, 0, 0),
            "Tail": (0.2, 0, 0.3 * s),
        }

    def attack(t):
        s = math.sin(t * math.pi)
        pose = {"Body": (-0.25 * s, 0, 0), "Head": (-0.5 * s, 0, 0), "Tail": (0.3 * s, 0, 0)}
        pose[attack_bone] = pose.get(attack_bone, (0, 0, 0))
        return pose

    def death(t):
        k = t
        return {"Body": (0, 0, 1.2 * k), "Head": (0.8 * k, 0, 0), "LegFL": (0.6 * k, 0, 0), "LegFR": (-0.4 * k, 0, 0)}

    def cast(t):
        s = math.sin(t * math.pi)
        return {"Body": (-0.2 * s, 0, 0), "Head": (-0.7 * s, 0, 0), "Tail": (0.4 * s, 0, 0)}

    bake(arm, "Idle", 20, idle)
    bake(arm, "Run", 14, run)
    bake(arm, "Attack", 12, attack)
    bake(arm, "Cast", 14, cast)
    bake(arm, "Death", 14, death)


def anim_spider(arm):
    def idle(t):
        s = wave(t) * 0.05
        pose = {"Body": (0, 0, s), "Head": (0.08 + s, 0, 0)}
        for i in range(8):
            pose[f"Leg{i}"] = (0.08 * wave(t, 1, i * 0.1), 0, 0)
        return pose

    def run(t):
        pose = {"Body": (0.04, 0, 0.06 * wave(t, 2)), "Head": (0.08 * wave(t), 0, 0)}
        for i in range(8):
            s = wave(t, 1, i * 0.12)
            pose[f"Leg{i}"] = (0.55 * s, 0, 0)
            pose[f"Shin{i}"] = (0.4 * max(-s, 0), 0, 0)
        return pose

    def attack(t):
        s = math.sin(t * math.pi)
        return {"Body": (-0.2 * s, 0, 0.15 * s), "Head": (-0.6 * s, 0, 0)}

    def cast(t):
        s = math.sin(t * math.pi)
        return {"Body": (0.25 * s, 0, 0), "Head": (0.4 * s, 0, 0)}

    def death(t):
        return {"Body": (0, 0, 0.8 * t), "Head": (0.7 * t, 0, 0)}

    bake(arm, "Idle", 18, idle)
    bake(arm, "Run", 12, run)
    bake(arm, "Attack", 12, attack)
    bake(arm, "Cast", 12, cast)
    bake(arm, "Death", 12, death)


def anim_serpent(arm):
    def idle(t):
        pose = {}
        for i in range(6):
            pose[f"Seg{i}"] = (0.04 * wave(t, 1, i * 0.08), 0, 0.12 * wave(t, 1, i * 0.12))
        pose["Head"] = (0.08 * wave(t), 0, 0)
        return pose

    def run(t):
        pose = {}
        for i in range(6):
            pose[f"Seg{i}"] = (0.05 * wave(t, 2, i * 0.1), 0, 0.35 * wave(t, 1, i * 0.16))
        pose["Head"] = (-0.1, 0, 0.2 * wave(t))
        return pose

    def attack(t):
        s = math.sin(t * math.pi)
        return {"Seg0": (-0.4 * s, 0, 0), "Head": (-0.8 * s, 0, 0), "Seg1": (-0.2 * s, 0, 0)}

    def cast(t):
        s = math.sin(t * math.pi)
        return {"Seg0": (-0.55 * s, 0, 0), "Head": (-0.4 * s, 0, 0.2 * s), "Seg2": (0.2 * s, 0, 0)}

    def death(t):
        pose = {"Head": (0.6 * t, 0, 0)}
        for i in range(6):
            pose[f"Seg{i}"] = (0.15 * t, 0, 0.4 * t * (i - 2.5))
        return pose

    bake(arm, "Idle", 24, idle)
    bake(arm, "Run", 16, run)
    bake(arm, "Attack", 12, attack)
    bake(arm, "Cast", 14, cast)
    bake(arm, "Death", 14, death)


HUMANOID_BONES = [
    ("Root", (0, 0, 0.98), (0, 0, 1.12), None),
    ("Hips", (0, 0, 0.98), (0, -0.02, 1.14), "Root"),
    ("Spine", (0, -0.02, 1.14), (0, -0.04, 1.40), "Hips"),
    ("Chest", (0, -0.04, 1.40), (0, -0.05, 1.56), "Spine"),
    ("Head", (0, -0.04, 1.56), (0, -0.08, 1.80), "Chest"),
    ("ArmL", (-0.20, -0.04, 1.48), (-0.46, -0.06, 1.26), "Chest"),
    ("ForeL", (-0.46, -0.06, 1.26), (-0.62, -0.12, 1.08), "ArmL"),
    ("HandL", (-0.62, -0.12, 1.08), (-0.70, -0.30, 0.98), "ForeL"),
    ("Thread", (-0.50, -0.16, 1.22), (-0.50, -0.34, 1.38), "ForeL"),
    ("ArmR", (0.20, -0.04, 1.48), (0.46, -0.06, 1.26), "Chest"),
    ("ForeR", (0.46, -0.06, 1.26), (0.62, -0.12, 1.08), "ArmR"),
    ("HandR", (0.62, -0.12, 1.08), (0.72, -0.32, 0.98), "ForeR"),
    ("ThighL", (-0.10, 0.0, 0.96), (-0.12, 0.02, 0.50), "Hips"),
    ("ShinL", (-0.12, 0.02, 0.50), (-0.12, -0.02, 0.04), "ThighL"),
    ("ThighR", (0.10, 0.0, 0.96), (0.12, 0.02, 0.50), "Hips"),
    ("ShinR", (0.12, 0.02, 0.50), (0.12, -0.02, 0.04), "ThighR"),
]


def build_humanoid(name, palette, export_path=None, do_reset=True, weapons=False, smith=False, scroll=False):
    if do_reset:
        reset()
    cloth = material(f"{name}Cloth", palette.get("cloth", CLOTH))
    dark = material(f"{name}Dark", palette.get("dark", CLOTH_D))
    scarf_m = material(f"{name}Scarf", palette.get("scarf", SCARF))
    skin = material(f"{name}Skin", palette.get("skin", SKIN), 0.65, 0.0)
    brass = material(f"{name}Brass", palette.get("brass", BRASS), 0.4, 0.55)
    steel = material(f"{name}Steel", STEEL, 0.32, 0.72)
    bone = material(f"{name}Bone", BONE, 0.5, 0.05)
    hair = material(f"{name}Hair", HAIR, 0.7, 0.0)
    eye = material(f"{name}Eye", EYE, 0.3, 0.0)
    parts = []
    P = parts.append
    # Rounded torso and limbs. Each piece is skinned to the bone it hangs from.
    P(ellipsoid("Hips", (0, 0, 0.98), (0.16, 0.11, 0.11), dark, "Hips"))
    P(segment("ThighL", (-0.10, 0.0, 0.96), (-0.12, 0.02, 0.50), 0.09, 0.07, dark, "ThighL"))
    P(segment("ShinL", (-0.12, 0.02, 0.50), (-0.12, -0.02, 0.08), 0.065, 0.05, cloth, "ShinL"))
    P(ellipsoid("BootL", (-0.12, -0.05, 0.06), (0.07, 0.11, 0.05), bone, "ShinL", 8))
    P(segment("ThighR", (0.10, 0.0, 0.96), (0.12, 0.02, 0.50), 0.09, 0.07, dark, "ThighR"))
    P(segment("ShinR", (0.12, 0.02, 0.50), (0.12, -0.02, 0.08), 0.065, 0.05, cloth, "ShinR"))
    P(ellipsoid("BootR", (0.12, -0.05, 0.06), (0.07, 0.11, 0.05), bone, "ShinR", 8))
    P(segment("Torso", (0, -0.02, 1.14), (0, -0.04, 1.48), 0.16, 0.20, cloth, "Spine"))
    P(ellipsoid("Chest", (0, -0.10, 1.36), (0.15, 0.06, 0.12), brass, "Chest", 8))
    P(ellipsoid("PauldronL", (-0.22, -0.04, 1.48), (0.08, 0.07, 0.07), brass, "Chest", 8))
    P(ellipsoid("PauldronR", (0.22, -0.04, 1.48), (0.08, 0.07, 0.07), brass, "Chest", 8))
    P(cube("Belt", (0, -0.06, 1.08), (0.30, 0.12, 0.06), brass, "Hips"))
    P(cube("Haori", (0, 0.06, 0.86), (0.28, 0.08, 0.32), cloth, "Hips"))
    P(ellipsoid("Head", (0, -0.06, 1.66), (0.13, 0.14, 0.15), skin, "Head"))
    P(ellipsoid("Hood", (0, 0.02, 1.72), (0.15, 0.15, 0.13), dark, "Head", 8))
    P(ellipsoid("Hair", (0, 0.0, 1.82), (0.10, 0.10, 0.05), hair, "Head", 8))
    P(ball("EyeL", (-0.045, -0.16, 1.68), 0.022, eye, "Head", 6))
    P(ball("EyeR", (0.045, -0.16, 1.68), 0.022, eye, "Head", 6))
    P(cube("Brow", (0, -0.15, 1.73), (0.12, 0.03, 0.025), hair, "Head"))
    P(cube("Scarf", (0, -0.12, 1.50), (0.22, 0.08, 0.06), scarf_m, "Chest"))
    P(cube("ScarfTail", (0.12, -0.06, 1.28), (0.06, 0.04, 0.26), scarf_m, "Spine"))
    P(segment("ArmL", (-0.20, -0.04, 1.48), (-0.46, -0.06, 1.26), 0.07, 0.055, cloth, "ArmL"))
    P(segment("ForeL", (-0.46, -0.06, 1.26), (-0.62, -0.12, 1.08), 0.055, 0.045, skin, "ForeL"))
    P(ellipsoid("FistL", (-0.66, -0.18, 1.04), (0.045, 0.05, 0.04), skin, "HandL", 6))
    P(segment("ArmR", (0.20, -0.04, 1.48), (0.46, -0.06, 1.26), 0.07, 0.055, cloth, "ArmR"))
    P(segment("ForeR", (0.46, -0.06, 1.26), (0.62, -0.12, 1.08), 0.055, 0.045, skin, "ForeR"))
    P(ellipsoid("FistR", (0.66, -0.18, 1.04), (0.045, 0.05, 0.04), skin, "HandR", 6))
    # Threadling: a small silk-wasp riding the off forearm.
    silk_c = material(f"{name}Thread", (0.86, 0.55, 0.22), 0.4, 0.1, 0.35)
    wing_c = material(f"{name}Wing", (0.92, 0.78, 0.55), 0.3, 0.0, 0.2)
    P(ellipsoid("ThreadBody", (-0.50, -0.18, 1.24), (0.035, 0.055, 0.03), silk_c, "Thread", 6))
    P(cube("ThreadWingL", (-0.56, -0.18, 1.28), (0.07, 0.02, 0.035), wing_c, "Thread"))
    P(cube("ThreadWingR", (-0.44, -0.18, 1.28), (0.07, 0.02, 0.035), wing_c, "Thread"))
    if smith:
        P(cube("Apron", (0, -0.14, 1.05), (0.30, 0.05, 0.42), material(f"{name}Apron", (0.35, 0.22, 0.14), 0.7), "Spine"))
    if scroll:
        P(cube("Scroll", (-0.55, -0.22, 1.12), (0.05, 0.12, 0.05), bone, "HandL"))
    arm = make_armature(name, HUMANOID_BONES)
    join_skin(parts, arm)
    grip = Vector((0.66, -0.20, 1.02))
    if weapons:
        edge = material(f"{name}Edge", (0.82, 0.86, 0.90), 0.22, 0.82)
        wrap = material(f"{name}Wrap", (0.28, 0.16, 0.12), 0.55, 0.0)
        # Grip is the fist. The blade leaves the hand, so it rides every clip.
        bind(flat_blade("WeaponLong", grip, grip + Vector((0.08, -0.22, 0.92)), 0.055, 0.018, edge, "HandR"), arm)
        bind(flat_blade("WeaponLongHilt", grip + Vector((0, 0.02, -0.02)), grip + Vector((-0.02, 0.04, -0.16)), 0.04, 0.04, wrap, "HandR"), arm)
        bind(flat_blade("WeaponCleaver", grip, grip + Vector((0.12, -0.16, 0.72)), 0.16, 0.028, edge, "HandR"), arm)
        bind(flat_blade("WeaponFangR", grip, grip + Vector((0.04, -0.16, 0.42)), 0.04, 0.016, edge, "HandR"), arm)
        lg = Vector((-0.66, -0.20, 1.02))
        bind(flat_blade("WeaponFangL", lg, lg + Vector((-0.04, -0.16, 0.42)), 0.04, 0.016, edge, "HandL"), arm)
    if smith:
        bind(flat_blade("Hammer", grip, grip + Vector((0.02, -0.08, 0.48)), 0.07, 0.07, steel, "HandR"), arm)
    anim_humanoid(arm)
    if export_path:
        export_glb(export_path)
    return arm


def build_hunter(export_path=None, do_reset=True):
    return build_humanoid(
        "Hunter",
        {"cloth": CLOTH, "dark": CLOTH_D, "scarf": SCARF},
        export_path=export_path,
        do_reset=do_reset,
        weapons=True,
    )


def build_smith(export_path=None, do_reset=True):
    return build_humanoid(
        "Smith",
        {"cloth": (0.32, 0.18, 0.14), "dark": (0.16, 0.10, 0.08), "scarf": (0.55, 0.32, 0.16), "skin": (0.62, 0.42, 0.32)},
        export_path=export_path,
        do_reset=do_reset,
        smith=True,
    )


def build_clerk(export_path=None, do_reset=True):
    return build_humanoid(
        "Clerk",
        {"cloth": (0.32, 0.28, 0.42), "dark": (0.16, 0.14, 0.22), "scarf": (0.85, 0.75, 0.45), "skin": (0.84, 0.66, 0.52)},
        export_path=export_path,
        do_reset=do_reset,
        scroll=True,
    )


def quad_bones(body_len, hip_z, chest_z):
    return [
        ("Root", (0, 0, hip_z), (0, -0.1, hip_z), None),
        ("Body", (0, body_len * 0.15, hip_z), (0, -body_len * 0.35, chest_z), "Root"),
        ("Head", (0, -body_len * 0.35, chest_z), (0, -body_len * 0.35 - 0.45, chest_z + 0.05), "Body"),
        ("Tail", (0, body_len * 0.45, hip_z), (0, body_len * 0.45 + 0.55, hip_z + 0.15), "Body"),
        ("LegFL", (-0.16, -body_len * 0.22, hip_z), (-0.18, -body_len * 0.22, 0.02), "Body"),
        ("LegFR", (0.16, -body_len * 0.22, hip_z), (0.18, -body_len * 0.22, 0.02), "Body"),
        ("LegBL", (-0.16, body_len * 0.28, hip_z * 0.95), (-0.18, body_len * 0.28, 0.02), "Body"),
        ("LegBR", (0.16, body_len * 0.28, hip_z * 0.95), (0.18, body_len * 0.28, 0.02), "Body"),
    ]


def build_cat(export_path=None, do_reset=True):
    if do_reset:
        reset()
    fur = material("SootFur", (0.16, 0.15, 0.17), 0.7)
    fur2 = material("SootBelly", (0.28, 0.26, 0.24), 0.7)
    scarf_m = material("SootScarf", SCARF)
    eye = material("SootEye", (0.95, 0.85, 0.35), 0.3, 0.0, 0.4)
    bell = material("Bell", BRASS, 0.3, 0.7)
    parts = []
    P = parts.append
    P(ellipsoid("Body", (0, 0.04, 0.28), (0.16, 0.22, 0.14), fur, "Body"))
    P(ellipsoid("Belly", (0, 0.04, 0.22), (0.10, 0.16, 0.06), fur2, "Body", 8))
    P(ellipsoid("Head", (0, -0.22, 0.36), (0.12, 0.13, 0.12), fur, "Head"))
    P(cone("EarL", (-0.07, -0.20, 0.50), 0.035, 0.11, fur, "Head"))
    P(cone("EarR", (0.07, -0.20, 0.50), 0.035, 0.11, fur, "Head"))
    P(ball("EyeL", (-0.05, -0.32, 0.38), 0.028, eye, "Head", 6))
    P(ball("EyeR", (0.05, -0.32, 0.38), 0.028, eye, "Head", 6))
    P(cube("Scarf", (0, -0.16, 0.28), (0.14, 0.05, 0.04), scarf_m, "Head"))
    P(ball("Bell", (0, -0.18, 0.22), 0.028, bell, "Head", 6))
    P(segment("Tail", (0, 0.22, 0.32), (0, 0.48, 0.42), 0.03, 0.015, fur, "Tail"))
    for side, bone, y in ((-1, "LegFL", -0.06), (1, "LegFR", -0.06), (-1, "LegBL", 0.16), (1, "LegBR", 0.16)):
        P(segment(bone, (side * 0.08, y, 0.22), (side * 0.10, y, 0.04), 0.035, 0.025, fur, bone))
    arm = make_armature("Soot", quad_bones(0.55, 0.28, 0.34))
    join_skin(parts, arm)
    anim_quad(arm)
    if export_path:
        export_glb(export_path)
    return arm


def build_dog(export_path=None, do_reset=True):
    if do_reset:
        reset()
    fur = material("BrambleFur", (0.55, 0.32, 0.18), 0.65)
    fur2 = material("BrambleDark", (0.28, 0.16, 0.10), 0.6)
    saddle = material("Saddle", (0.25, 0.18, 0.12), 0.55)
    brass = material("Buckle", BRASS, 0.35, 0.6)
    eye = material("DogEye", (0.15, 0.12, 0.1))
    nose = material("Nose", (0.1, 0.08, 0.08))
    parts = []
    P = parts.append
    P(ellipsoid("Body", (0, 0.05, 0.64), (0.18, 0.42, 0.18), fur, "Body"))
    P(ellipsoid("Chest", (0, -0.32, 0.60), (0.16, 0.18, 0.16), fur2, "Body", 8))
    P(ellipsoid("Head", (0, -0.62, 0.74), (0.12, 0.16, 0.12), fur, "Head"))
    P(ellipsoid("Snout", (0, -0.82, 0.66), (0.07, 0.12, 0.07), fur2, "Head", 8))
    P(ball("Nose", (0, -0.94, 0.66), 0.035, nose, "Head", 6))
    P(ellipsoid("EarL", (-0.10, -0.55, 0.92), (0.03, 0.04, 0.08), fur2, "Head", 6))
    P(ellipsoid("EarR", (0.10, -0.55, 0.92), (0.03, 0.04, 0.08), fur2, "Head", 6))
    P(ball("EyeL", (-0.07, -0.72, 0.78), 0.028, eye, "Head", 6))
    P(ball("EyeR", (0.07, -0.72, 0.78), 0.028, eye, "Head", 6))
    P(ellipsoid("Saddle", (0, -0.02, 0.84), (0.14, 0.18, 0.04), saddle, "Body", 8))
    P(cube("Strap", (0, -0.18, 0.62), (0.32, 0.04, 0.05), brass, "Body"))
    P(segment("Tail", (0, 0.42, 0.70), (0, 0.78, 0.88), 0.035, 0.018, fur, "Tail"))
    for side, bone, y in ((-1, "LegFL", -0.28), (1, "LegFR", -0.28), (-1, "LegBL", 0.30), (1, "LegBR", 0.30)):
        P(segment(bone, (side * 0.12, y, 0.52), (side * 0.14, y, 0.04), 0.055, 0.04, fur2, bone))
    arm = make_armature("Bramble", quad_bones(1.15, 0.62, 0.7))
    join_skin(parts, arm)
    anim_quad(arm)
    if export_path:
        export_glb(export_path)
    return arm


def build_tuskbane(export_path=None, do_reset=True):
    if do_reset:
        reset()
    hide = material("TuskHide", (0.55, 0.34, 0.18), 0.7)
    dark = material("TuskDark", (0.28, 0.16, 0.10), 0.65)
    bristle = material("Bristle", (0.36, 0.18, 0.10), 0.8)
    ivory = material("Ivory", (0.9, 0.86, 0.72), 0.4, 0.05)
    eye = material("BoarEye", (0.15, 0.08, 0.06))
    hoof = material("Hoof", (0.12, 0.1, 0.09))
    parts = []
    P = parts.append
    P(ellipsoid("Body", (0, 0.1, 0.78), (0.42, 0.72, 0.36), hide, "Body"))
    P(ellipsoid("Shoulder", (0, -0.35, 0.88), (0.46, 0.32, 0.32), dark, "Body", 8))
    P(ellipsoid("Head", (0, -0.95, 0.82), (0.24, 0.28, 0.20), hide, "Head"))
    P(ellipsoid("Snout", (0, -1.28, 0.70), (0.16, 0.22, 0.13), dark, "Head", 8))
    P(cone("TuskL", (-0.10, -1.28, 0.58), 0.045, 0.38, ivory, "Head", rot=(1.85, 0.25, 0.35)))
    P(cone("TuskR", (0.10, -1.28, 0.58), 0.045, 0.38, ivory, "Head", rot=(1.85, -0.25, -0.35)))
    P(ball("EyeL", (-0.12, -1.08, 0.96), 0.04, eye, "Head", 6))
    P(ball("EyeR", (0.12, -1.08, 0.96), 0.04, eye, "Head", 6))
    P(ellipsoid("EarL", (-0.18, -0.82, 1.05), (0.04, 0.06, 0.08), dark, "Head", 6))
    P(ellipsoid("EarR", (0.18, -0.82, 1.05), (0.04, 0.06, 0.08), dark, "Head", 6))
    for i, y in enumerate((-0.2, 0.05, 0.32, 0.55)):
        P(cone(f"Bristle{i}", (0, y, 1.12), 0.055, 0.22 + (i % 2) * 0.06, bristle, "Body"))
    P(segment("Tail", (0, 0.75, 0.72), (0, 1.15, 0.85), 0.06, 0.025, dark, "Tail"))
    for side, bone, y in ((-1, "LegFL", -0.35), (1, "LegFR", -0.35), (-1, "LegBL", 0.45), (1, "LegBR", 0.45)):
        P(segment(bone, (side * 0.22, y, 0.62), (side * 0.26, y, 0.06), 0.09, 0.06, dark, bone))
        P(ellipsoid(bone + "H", (side * 0.26, y - 0.02, 0.05), (0.07, 0.09, 0.04), hoof, bone, 6))
    arm = make_armature("Tuskbane", quad_bones(1.7, 0.72, 0.82))
    join_skin(parts, arm)
    anim_quad(arm)
    if export_path:
        export_glb(export_path)
    return arm


def build_spider(export_path=None, do_reset=True):
    if do_reset:
        reset()
    moss = material("Moss", (0.22, 0.38, 0.26), 0.6)
    ink = material("Ink", (0.08, 0.10, 0.09), 0.5)
    eye = material("SpiderEye", (0.95, 0.62, 0.18), 0.3, 0.0, 1.2)
    fang = material("Fang", (0.75, 0.78, 0.7), 0.35, 0.2)
    parts = []
    P = parts.append
    bones = [("Root", (0, 0, 0.55), (0, -0.1, 0.55), None),
             ("Body", (0, 0.15, 0.62), (0, -0.25, 0.58), "Root"),
             ("Head", (0, -0.25, 0.55), (0, -0.62, 0.48), "Body")]
    P(ellipsoid("Abdomen", (0, 0.38, 0.66), (0.42, 0.50, 0.38), moss, "Body"))
    P(ellipsoid("Cephalo", (0, -0.22, 0.50), (0.26, 0.28, 0.20), ink, "Head"))
    P(cone("FangL", (-0.08, -0.48, 0.36), 0.035, 0.20, fang, "Head", rot=(1.55, 0, 0.35)))
    P(cone("FangR", (0.08, -0.48, 0.36), 0.035, 0.20, fang, "Head", rot=(1.55, 0, -0.35)))
    for i in range(4):
        P(ball(f"Eye{i}", (-0.09 + i * 0.06, -0.42, 0.64), 0.032, eye, "Head", 6))
    for i in range(8):
        side = -1 if i < 4 else 1
        idx = i % 4
        y = -0.05 + idx * 0.20
        hip = (side * 0.22, y, 0.52)
        knee = (side * 0.58, y + side * 0.04, 0.36)
        foot = (side * 0.92, y + side * 0.02, 0.06)
        upper, lower = f"Leg{i}", f"Shin{i}"
        bones.append((upper, hip, knee, "Body"))
        bones.append((lower, knee, foot, upper))
        P(segment(upper, hip, knee, 0.045, 0.032, ink, upper, verts=6))
        P(segment(lower, knee, foot, 0.032, 0.02, ink, lower, verts=6))
        P(ball(lower + "J", knee, 0.04, moss, upper, 5))
    arm = make_armature("Silkreaver", bones)
    join_skin(parts, arm)
    anim_spider(arm)
    if export_path:
        export_glb(export_path)
    return arm


def build_wyvern(export_path=None, do_reset=True):
    if do_reset:
        reset()
    hide = material("WyrmHide", (0.18, 0.16, 0.17), 0.55)
    ember = material("Ember", (0.85, 0.32, 0.12), 0.4, 0.1, 0.6)
    membrane = material("Membrane", (0.45, 0.16, 0.1), 0.5)
    horn = material("Horn", (0.3, 0.22, 0.16), 0.4, 0.15)
    eye = material("WyrmEye", (1.0, 0.75, 0.2), 0.2, 0.0, 1.4)
    teeth = material("Teeth", BONE, 0.4, 0.05)
    bones = [
        ("Root", (0, 0, 0.9), (0, -0.1, 1.0), None),
        ("Hips", (0, 0.15, 0.95), (0, -0.15, 1.05), "Root"),
        ("Spine", (0, -0.15, 1.05), (0, -0.45, 1.35), "Hips"),
        ("Chest", (0, -0.45, 1.35), (0, -0.7, 1.55), "Spine"),
        ("Head", (0, -0.7, 1.55), (0, -1.15, 1.6), "Chest"),
        ("Tail", (0, 0.35, 0.95), (0, 1.15, 0.7), "Hips"),
        ("WingL", (-0.25, -0.25, 1.4), (-1.3, -0.1, 1.55), "Chest"),
        ("WingR", (0.25, -0.25, 1.4), (1.3, -0.1, 1.55), "Chest"),
        ("ArmL", (-0.28, -0.45, 1.15), (-0.55, -0.55, 0.7), "Chest"),
        ("ArmR", (0.28, -0.45, 1.15), (0.55, -0.55, 0.7), "Chest"),
        ("ThighL", (-0.16, 0.05, 0.85), (-0.22, 0.05, 0.05), "Hips"),
        ("ThighR", (0.16, 0.05, 0.85), (0.22, 0.05, 0.05), "Hips"),
    ]
    parts = []
    P = parts.append
    P(ellipsoid("Hips", (0, 0.12, 0.95), (0.26, 0.24, 0.22), hide, "Hips"))
    P(ellipsoid("Spine", (0, -0.28, 1.22), (0.24, 0.26, 0.22), hide, "Spine"))
    P(ellipsoid("Chest", (0, -0.52, 1.42), (0.24, 0.22, 0.20), ember, "Chest"))
    P(ellipsoid("Head", (0, -0.95, 1.55), (0.14, 0.26, 0.13), hide, "Head"))
    P(ellipsoid("Jaw", (0, -1.05, 1.42), (0.11, 0.20, 0.05), hide, "Head", 8))
    P(cone("Crest", (0, -0.75, 1.85), 0.08, 0.4, ember, "Head", rot=(0.4, 0, 0)))
    P(cone("HornL", (-0.12, -0.8, 1.7), 0.04, 0.28, horn, "Head", rot=(0.5, 0.4, 0)))
    P(cone("HornR", (0.12, -0.8, 1.7), 0.04, 0.28, horn, "Head", rot=(0.5, -0.4, 0)))
    P(ball("EyeL", (-0.1, -1.05, 1.64), 0.04, eye, "Head", 6))
    P(ball("EyeR", (0.1, -1.05, 1.64), 0.04, eye, "Head", 6))
    P(cube("Tooth", (0, -1.22, 1.4), (0.12, 0.08, 0.08), teeth, "Head"))
    P(cube("WingL", (-0.8, -0.15, 1.48), (1.0, 0.55, 0.05), membrane, "WingL", rot=(0, 0.2, 0.3)))
    P(cube("WingR", (0.8, -0.15, 1.48), (1.0, 0.55, 0.05), membrane, "WingR", rot=(0, -0.2, -0.3)))
    P(cube("ArmL", (-0.4, -0.5, 0.95), (0.12, 0.12, 0.45), hide, "ArmL"))
    P(cube("ArmR", (0.4, -0.5, 0.95), (0.12, 0.12, 0.45), hide, "ArmR"))
    P(segment("ThighL", (-0.16, 0.08, 0.85), (-0.20, 0.06, 0.06), 0.09, 0.06, hide, "ThighL"))
    P(segment("ThighR", (0.16, 0.08, 0.85), (0.20, 0.06, 0.06), 0.09, 0.06, hide, "ThighR"))
    P(segment("Tail", (0, 0.32, 0.9), (0, 1.05, 0.62), 0.10, 0.04, hide, "Tail"))
    P(cone("TailTip", (0, 1.15, 0.7), 0.1, 0.35, ember, "Tail", rot=(1.57, 0, 0)))
    arm = make_armature("Embercrest", bones)

    def clips(t_arm):
        def idle(t):
            s = wave(t) * 0.05
            return {"Spine": (s, 0, 0), "Head": (-0.1 + s, 0, 0), "WingL": (0, 0, 0.08 * s), "WingR": (0, 0, -0.08 * s), "Tail": (0.1 * wave(t), 0, 0.2 * wave(t, 1, 0.2))}

        def run(t):
            s = wave(t)
            return {
                "Hips": (0.1, 0, 0.05 * s), "Spine": (0.25, 0, 0), "Head": (-0.15, 0, 0),
                "ThighL": (0.7 * s, 0, 0), "ThighR": (-0.7 * s, 0, 0),
                "ArmL": (-0.4 * s, 0, 0), "ArmR": (0.4 * s, 0, 0),
                "Tail": (0.2, 0, 0.25 * s), "WingL": (0, 0, 0.15), "WingR": (0, 0, -0.15),
            }

        def attack(t):
            s = math.sin(t * math.pi)
            return {"Spine": (-0.3 * s, 0, 0), "Head": (-0.7 * s, 0, 0), "ArmL": (-0.6 * s, 0, 0), "ArmR": (-0.6 * s, 0, 0), "Tail": (0.8 * s, 0, 0)}

        def cast(t):
            s = math.sin(t * math.pi)
            return {"Spine": (-0.45 * s, 0, 0), "Head": (-0.3 * s, 0, 0), "Chest": (-0.2 * s, 0, 0), "WingL": (0, -0.4 * s, 0.5 * s), "WingR": (0, 0.4 * s, -0.5 * s)}

        def death(t):
            return {"Hips": (1.1 * t, 0, 0), "Spine": (0.6 * t, 0, 0), "Head": (0.5 * t, 0, 0), "WingL": (0, 0, 0.8 * t), "WingR": (0, 0, -0.8 * t)}

        bake(t_arm, "Idle", 20, idle)
        bake(t_arm, "Run", 14, run)
        bake(t_arm, "Attack", 12, attack)
        bake(t_arm, "Cast", 14, cast)
        bake(t_arm, "Death", 14, death)

    join_skin(parts, arm)
    clips(arm)
    if export_path:
        export_glb(export_path)
    return arm


def build_serpent(export_path=None, do_reset=True):
    if do_reset:
        reset()
    hide = material("CoilHide", (0.08, 0.12, 0.2), 0.45)
    fin = material("Fin", (0.25, 0.75, 0.85), 0.35, 0.1, 0.8)
    belly = material("Belly", (0.16, 0.2, 0.28), 0.5)
    horn = material("SHorn", (0.55, 0.7, 0.78), 0.3, 0.3)
    eye = material("SEye", (0.7, 0.9, 1.0), 0.2, 0.0, 1.6)
    bones = []
    parts = []
    P = parts.append
    for i in range(6):
        y = i * 0.62
        parent = None if i == 0 else f"Seg{i-1}"
        bones.append((f"Seg{i}", (0, y, 0.42), (0, y + 0.62, 0.42), parent))
        rad = 0.28 - i * 0.025
        P(ball(f"Seg{i}", (0, y + 0.3, 0.42), rad, hide if i % 2 == 0 else belly, f"Seg{i}", 8))
        if i < 5:
            P(cone(f"Fin{i}", (0, y + 0.3, 0.42 + rad), 0.05, 0.22, fin, f"Seg{i}"))
    bones.append(("Head", (0, 0, 0.42), (0, -0.7, 0.55), "Seg0"))
    P(ellipsoid("Head", (0, -0.32, 0.58), (0.18, 0.34, 0.16), hide, "Head"))
    P(ellipsoid("Jaw", (0, -0.42, 0.44), (0.14, 0.24, 0.05), belly, "Head", 8))
    P(cone("HornL", (-0.12, -0.15, 0.78), 0.05, 0.4, horn, "Head", rot=(0.6, 0.5, 0)))
    P(cone("HornR", (0.12, -0.15, 0.78), 0.05, 0.4, horn, "Head", rot=(0.6, -0.5, 0)))
    P(ball("EyeL", (-0.12, -0.55, 0.66), 0.05, eye, "Head", 6))
    P(ball("EyeR", (0.12, -0.55, 0.66), 0.05, eye, "Head", 6))
    P(cube("Mane", (0, -0.1, 0.78), (0.08, 0.4, 0.16), fin, "Head"))
    arm = make_armature("Stormspine", bones)
    join_skin(parts, arm)
    anim_serpent(arm)
    if export_path:
        export_glb(export_path)
    return arm


def build_pebblit(export_path=None, do_reset=True):
    if do_reset:
        reset()
    rock = material("Pebble", (0.45, 0.42, 0.38), 0.8)
    dark = material("PebbleDark", (0.22, 0.2, 0.18), 0.7)
    eye = material("PebEye", (0.2, 0.25, 0.18))
    bones = [
        ("Root", (0, 0, 0.16), (0, -0.05, 0.16), None),
        ("Body", (0, 0.02, 0.16), (0, -0.08, 0.18), "Root"),
        ("Head", (0, -0.1, 0.16), (0, -0.22, 0.16), "Body"),
    ]
    parts = []
    P = parts.append
    P(ball("Body", (0, 0.02, 0.16), 0.14, rock, "Body", 6))
    P(cube("Plate", (0, 0.02, 0.26), (0.16, 0.18, 0.06), dark, "Body"))
    P(ball("Head", (0, -0.16, 0.14), 0.08, rock, "Head", 6))
    P(ball("EyeL", (-0.04, -0.22, 0.16), 0.018, eye, "Head", 5))
    P(ball("EyeR", (0.04, -0.22, 0.16), 0.018, eye, "Head", 5))
    arm = make_armature("Pebblit", bones)

    def idle(t):
        return {"Body": (0.05 * wave(t), 0, 0), "Head": (0.1 * wave(t, 1, 0.2), 0, 0)}

    def run(t):
        return {"Body": (0.15 * wave(t, 2), 0, 0), "Head": (-0.1, 0, 0.1 * wave(t))}

    def death(t):
        return {"Body": (0, 0, 1.0 * t), "Head": (0.4 * t, 0, 0)}

    join_skin(parts, arm)
    bake(arm, "Idle", 12, idle)
    bake(arm, "Run", 10, run)
    bake(arm, "Attack", 10, run)
    bake(arm, "Death", 10, death)
    if export_path:
        export_glb(export_path)
    return arm


def build_wisp(export_path=None, do_reset=True):
    if do_reset:
        reset()
    body_m = material("WispBody", (0.35, 0.55, 0.42), 0.4, 0.0, 0.3)
    wing = material("WispWing", (0.7, 0.85, 0.55), 0.3, 0.0, 0.5)
    eye = material("WispEye", (0.95, 0.95, 0.7), 0.2, 0.0, 0.8)
    bones = [
        ("Root", (0, 0, 0.25), (0, -0.05, 0.25), None),
        ("Body", (0, 0, 0.25), (0, -0.2, 0.28), "Root"),
        ("Head", (0, -0.2, 0.28), (0, -0.36, 0.3), "Body"),
        ("WingL", (-0.02, -0.05, 0.28), (-0.28, -0.02, 0.32), "Body"),
        ("WingR", (0.02, -0.05, 0.28), (0.28, -0.02, 0.32), "Body"),
    ]
    parts = []
    P = parts.append
    P(cyl("Body", (0, -0.05, 0.26), 0.05, 0.32, body_m, "Body", rot=(1.57, 0, 0)))
    P(ball("Head", (0, -0.24, 0.28), 0.07, body_m, "Head", 6))
    P(ball("EyeL", (-0.03, -0.28, 0.32), 0.018, eye, "Head", 5))
    P(ball("EyeR", (0.03, -0.28, 0.32), 0.018, eye, "Head", 5))
    P(cube("WingL", (-0.16, -0.04, 0.3), (0.22, 0.1, 0.02), wing, "WingL"))
    P(cube("WingR", (0.16, -0.04, 0.3), (0.22, 0.1, 0.02), wing, "WingR"))
    arm = make_armature("Wispwyrm", bones)

    def idle(t):
        s = wave(t, 2)
        return {"Body": (0.1 * s, 0, 0), "WingL": (0, 0, 0.4 * s), "WingR": (0, 0, -0.4 * s), "Head": (-0.1 * s, 0, 0)}

    def death(t):
        return {"Body": (0.8 * t, 0, 0), "WingL": (0, 0, 0.6 * t), "WingR": (0, 0, -0.6 * t)}

    join_skin(parts, arm)
    bake(arm, "Idle", 12, idle)
    bake(arm, "Run", 10, idle)
    bake(arm, "Attack", 10, idle)
    bake(arm, "Death", 10, death)
    if export_path:
        export_glb(export_path)
    return arm


# ---------------------------------------------------------------------------
# UI renders (Workbench)
# ---------------------------------------------------------------------------

def _camera(distance, look_z, height=None, ortho=False, lens=50):
    cam_data = bpy.data.cameras.new("Cam")
    if ortho:
        cam_data.type = "ORTHO"
        cam_data.ortho_scale = distance
    else:
        cam_data.lens = lens
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    h = look_z * 1.15 if height is None else height
    cam.location = (distance * 0.72, -distance, h)
    direction = Vector((0, 0, look_z)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return cam


def _rest_pose():
    """Stacked NLA tracks would mash every clip into one pose. Icons show the bind pose."""
    for ob in list(bpy.context.scene.objects):
        if ob.type != "ARMATURE" or not ob.animation_data:
            continue
        for track in ob.animation_data.nla_tracks:
            track.mute = True
        _activate(ob)
        bpy.ops.object.mode_set(mode="POSE")
        bpy.ops.pose.select_all(action="SELECT")
        bpy.ops.pose.transforms_clear()
        bpy.ops.object.mode_set(mode="OBJECT")


def _stage(bg=(0.09, 0.08, 0.07), floor=True):
    scene = bpy.context.scene
    # EEVEE so the baked color, normal, and roughness maps show up in the UI art.
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 16
    world = bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    world.color = bg
    background = world.node_tree.nodes.get("Background")
    if background:
        background.inputs[0].default_value = (0.62, 0.66, 0.7, 1.0)
        background.inputs[1].default_value = 0.55
    sun = bpy.data.lights.new("Key", "SUN")
    sun.energy = 4.2
    sun.angle = 0.35
    sun_ob = bpy.data.objects.new("Key", sun)
    bpy.context.scene.collection.objects.link(sun_ob)
    sun_ob.rotation_euler = (0.85, 0.2, 0.55)
    fill = bpy.data.lights.new("Fill", "SUN")
    fill.energy = 1.6
    fill_ob = bpy.data.objects.new("Fill", fill)
    bpy.context.scene.collection.objects.link(fill_ob)
    fill_ob.rotation_euler = (1.1, -0.5, -1.4)
    # Workbench ignores the world color in background renders, so a card sits behind the subject.
    bpy.ops.mesh.primitive_plane_add(size=18, location=(0, 4.2, 1.2), rotation=(math.pi / 2, 0, 0))
    card = bpy.context.active_object
    card.data.materials.append(material("Backdrop", bg, 1.0))
    _flat(card)
    if floor:
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=2.4, depth=0.04, location=(0, 0, -0.02))
        disc = bpy.context.active_object
        disc.data.materials.append(material("Ground", (0.12, 0.11, 0.1), 0.9))
        _flat(disc)
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.compression = 15
    _rest_pose()


def render_still(path, size, distance, look_z, bg=(0.09, 0.08, 0.07), lens=48, floor=True):
    _stage(bg, floor=floor)
    _camera(distance, look_z, lens=lens)
    scene = bpy.context.scene
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("rendered", os.path.basename(path))


def show_longblade_only():
    for ob in bpy.context.scene.objects:
        if ob.name.startswith(("WeaponCleaver", "WeaponFang")):
            ob.hide_render = True


def _move_roots(before, loc, rot_z):
    for ob in bpy.data.objects:
        if ob in before or ob.parent is not None:
            continue
        ob.location.x += loc[0]
        ob.location.y += loc[1]
        ob.location.z += loc[2]
        ob.rotation_euler.z += rot_z


def render_glb(glb, path, size, dist, look, longblade=False):
    reset()
    bpy.ops.import_scene.gltf(filepath=glb)
    if longblade:
        show_longblade_only()
    render_still(path, size, dist, look)


def render_wide(path, w, h, distance, look_z, bg=(0.07, 0.08, 0.1)):
    _stage(bg)
    _camera(distance, look_z, height=look_z + distance * 0.35, lens=42)
    scene = bpy.context.scene
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("rendered", os.path.basename(path))


def icon_prop(kind):
    """A single prop centered for an item icon. Caller has already reset()."""
    if kind == "longblade":
        steel = material("IBlade", (0.78, 0.82, 0.88), 0.3, 0.8)
        wrap = material("IWrap", (0.30, 0.16, 0.14))
        loose_mesh("Blade", (0, 0, 0.7), (0.08, 0.03, 1.3), steel)
        loose_mesh("Hilt", (0, 0, 0.08), (0.1, 0.06, 0.28), wrap)
        loose_mesh("Guard", (0, 0, 0.22), (0.28, 0.05, 0.06), material("IGuard", BRASS, 0.35, 0.6))
    elif kind == "cleaver":
        steel = material("CBlade", (0.7, 0.74, 0.8), 0.3, 0.75)
        loose_mesh("Blade", (0, 0, 0.65), (0.28, 0.06, 1.15), steel)
        loose_mesh("Hilt", (0, 0, 0.05), (0.1, 0.08, 0.3), material("CWrap", (0.2, 0.14, 0.1)))
    elif kind == "fangs":
        steel = material("FBlade", (0.8, 0.84, 0.9), 0.28, 0.8)
        loose_mesh("L", (-0.12, 0, 0.45), (0.06, 0.03, 0.85), steel, rot=(0.2, 0, 0.15))
        loose_mesh("R", (0.12, 0, 0.45), (0.06, 0.03, 0.85), steel, rot=(0.2, 0, -0.15))
    elif kind == "draught":
        glass = material("Glass", (0.35, 0.62, 0.45), 0.25, 0.05)
        loose_mesh("Bottle", (0, 0, 0.32), (0.22, 0.22, 0.5), glass)
        loose_mesh("Neck", (0, 0, 0.64), (0.1, 0.1, 0.18), material("Cork", (0.45, 0.3, 0.16)))
    elif kind == "strong":
        glass = material("Glass2", (0.55, 0.28, 0.22), 0.25, 0.05)
        loose_mesh("Bottle", (0, 0, 0.34), (0.26, 0.26, 0.55), glass)
        loose_mesh("Neck", (0, 0, 0.68), (0.12, 0.12, 0.16), material("Cork2", (0.5, 0.34, 0.18)))
    elif kind == "trap":
        iron = material("Iron", (0.4, 0.42, 0.46), 0.4, 0.7)
        loose_mesh("JawL", (-0.16, 0, 0.18), (0.08, 0.28, 0.28), iron, rot=(0, 0.4, 0))
        loose_mesh("JawR", (0.16, 0, 0.18), (0.08, 0.28, 0.28), iron, rot=(0, -0.4, 0))
        loose_mesh("Base", (0, 0, 0.04), (0.4, 0.28, 0.06), iron)
    elif kind == "tranq":
        glass = material("Vial", (0.45, 0.4, 0.7), 0.25, 0.1)
        loose_mesh("Vial", (0, 0, 0.28), (0.16, 0.16, 0.46), glass)
        loose_mesh("Stop", (0, 0, 0.54), (0.08, 0.08, 0.1), material("Stop", (0.2, 0.16, 0.22)))
    elif kind == "ration":
        cloth = material("Wrap", (0.62, 0.48, 0.28), 0.7)
        loose_mesh("Pack", (0, 0, 0.16), (0.4, 0.28, 0.22), cloth)
        loose_mesh("Tie", (0, 0, 0.16), (0.08, 0.32, 0.08), material("Tie", SCARF))
    elif kind == "whetstone":
        stone = material("Stone", (0.55, 0.52, 0.48), 0.85)
        loose_mesh("Stone", (0, 0, 0.08), (0.46, 0.2, 0.1), stone, rot=(0, 0, 0.2))
    elif kind == "armor":
        plate = material("Plate", (0.45, 0.5, 0.58), 0.4, 0.55)
        cloth = material("Pad", CLOTH)
        loose_mesh("Chest", (0, 0, 0.4), (0.5, 0.24, 0.46), plate)
        loose_mesh("Pauldron", (-0.32, 0, 0.55), (0.18, 0.18, 0.16), plate)
        loose_mesh("PauldronR", (0.32, 0, 0.55), (0.18, 0.18, 0.16), plate)
        loose_mesh("Sash", (0, -0.1, 0.22), (0.4, 0.08, 0.1), cloth)
    elif kind == "shard":
        gem = material("Shard", (0.85, 0.62, 0.28), 0.25, 0.4, 0.3)
        loose_mesh("Gem", (0, 0, 0.28), (0.22, 0.16, 0.4), gem, rot=(0.2, 0.3, 0.4))
    elif kind == "herb":
        leaf = material("Leaf", (0.3, 0.55, 0.28), 0.55)
        stem = material("Stem", (0.3, 0.22, 0.12))
        loose_mesh("Stem", (0, 0, 0.2), (0.04, 0.04, 0.4), stem)
        loose_mesh("Leaf", (0.08, 0, 0.38), (0.18, 0.06, 0.22), leaf, rot=(0, 0.4, 0.5))
        loose_mesh("Leaf2", (-0.06, 0, 0.28), (0.16, 0.05, 0.18), leaf, rot=(0, -0.3, -0.6))
    else:
        loose_mesh("Box", (0, 0, 0.2), (0.3, 0.3, 0.3), material("Fallback", BRASS))


def build_emblem(pad=1.0):
    """Crest for the PWA icon: a silk arc over a brass fang. Original mark."""
    reset()
    indigo = material("Indigo", (0.18, 0.24, 0.42))
    silk = material("Silk", (0.86, 0.42, 0.32), 0.35, 0.1)
    brass = material("Fang", BRASS, 0.35, 0.55)
    bone = material("Disc", (0.90, 0.84, 0.7))
    # Background disc is the icon field; maskable version keeps it inside the safe area.
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=0.92 * pad, depth=0.08, location=(0, 0, 0))
    disc = bpy.context.active_object
    disc.data.materials.append(indigo)
    _flat(disc)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.46 * pad, minor_radius=0.045 * pad, major_segments=28, minor_segments=6,
        location=(0, 0, 0.12), rotation=(1.2, 0.4, 0.2),
    )
    ring = bpy.context.active_object
    ring.scale = (1, 0.72, 1)
    _activate(ring)
    bpy.ops.object.transform_apply(scale=True)
    ring.data.materials.append(silk)
    _flat(ring)
    cone("Fang", (0, 0.02, 0.28 * pad), 0.16 * pad, 0.62 * pad, brass, "Root", rot=(0.5, 0, 0))
    # The cone helper assigns a vertex group; that's fine, it isn't skinned.
    ball("Bead", (0, -0.05, 0.62 * pad), 0.07 * pad, bone, "Root", 6)


def main():
    import realistic
    if os.environ.get("MHW_SKIP_MODELS") == "1":
        print("keeping exported models")
    else:
        print("building realistic models")
        realistic.export_all(MODEL_DIR)

    print("rendering ui from the exported meshes")
    portraits = [
        ("hunter.glb", "portrait_hunter.png", 512, 3.4, 1.15, True),
        ("soot.glb", "portrait_soot.png", 384, 1.35, 0.38, False),
        ("bramble.glb", "portrait_bramble.png", 384, 2.3, 0.6, False),
        ("tuskbane.glb", "icon_tuskbane.png", 256, 3.8, 0.75, False),
        ("silkreaver.glb", "icon_silkreaver.png", 256, 2.8, 0.55, False),
        ("embercrest.glb", "icon_embercrest.png", 256, 3.8, 1.05, False),
        ("stormspine.glb", "icon_stormspine.png", 256, 4.4, 0.5, False),
        ("npc_smith.glb", "portrait_smith.png", 384, 3.4, 1.15, False),
        ("npc_clerk.glb", "portrait_clerk.png", 384, 3.4, 1.15, False),
    ]
    for glb, png, size, dist, look, blade in portraits:
        render_glb(os.path.join(MODEL_DIR, glb), os.path.join(UI_DIR, png), size, dist, look, blade)

    for kind, filename in (
        ("longblade", "icon_longblade.png"),
        ("cleaver", "icon_cleaver.png"),
        ("fangs", "icon_fangs.png"),
        ("draught", "icon_draught.png"),
        ("strong", "icon_strong.png"),
        ("trap", "icon_trap.png"),
        ("tranq", "icon_tranq.png"),
        ("ration", "icon_ration.png"),
        ("whetstone", "icon_whetstone.png"),
        ("armor", "icon_armor.png"),
        ("shard", "icon_shard.png"),
        ("herb", "icon_herb.png"),
    ):
        reset()
        icon_prop(kind)
        render_still(os.path.join(UI_DIR, filename), 256, 1.7, 0.4, lens=55)

    # Key art: hunter and the boar, no title lettering (the page sets the name).
    reset()
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODEL_DIR, "hunter.glb"))
    show_longblade_only()
    _move_roots(before, (-1.25, 0.15, 0), 0.5)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(MODEL_DIR, "tuskbane.glb"))
    _move_roots(before, (1.4, 0.45, 0), -0.75)
    render_wide(os.path.join(UI_DIR, "splash.png"), 1280, 720, 6.2, 0.95, bg=(0.11, 0.13, 0.16))

    indigo = (0.16, 0.20, 0.34)
    build_emblem(pad=1.0)
    render_still(os.path.join(ICON_DIR, "icon-512.png"), 512, 2.15, 0.32, bg=indigo, lens=45, floor=False)
    build_emblem(pad=1.0)
    render_still(os.path.join(ICON_DIR, "icon-192.png"), 192, 2.15, 0.32, bg=indigo, lens=45, floor=False)
    # Maskable: the fang and arc stay inside the center safe zone.
    build_emblem(pad=0.58)
    render_still(os.path.join(ICON_DIR, "icon-maskable-512.png"), 512, 2.35, 0.28, bg=indigo, lens=45, floor=False)

    print("--- glb clips ---")
    for fn in sorted(os.listdir(MODEL_DIR)):
        if not fn.endswith(".glb"):
            continue
        report_glb(os.path.join(MODEL_DIR, fn))


def report_glb(path):
    data = open(path, "rb").read()
    length = struct.unpack_from("<I", data, 12)[0]
    js = json.loads(data[20:20 + length])
    anims = [a.get("name") for a in js.get("animations", [])]
    print(f"{os.path.basename(path):22} {os.path.getsize(path):7}B  anims={anims}")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        import traceback
        traceback.print_exc()
        sys.exit(1)
