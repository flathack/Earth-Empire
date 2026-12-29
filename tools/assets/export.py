"""Run inside Blender from the repository root. No installed add-ons needed."""
import json
import struct
import zlib
from pathlib import Path
import bpy
import bmesh
from mathutils import Matrix

OUT = Path("build/assets").resolve()
# Transform both mesh and animated node basis. Blender's Y-up exporter
# performs the inverse conversion on the way back to glTF.
BASIS = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))


def texture(tree, name, suffix):
    path = OUT / f"{name}-{suffix}.png"
    data = path.with_suffix(".rgba").read_bytes()
    assert len(data) == 256 * 256 * 4
    rows = b"".join(b"\x00" + data[i:i+1024] for i in range(0, len(data), 1024))
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B", 256, 256, 8, 6, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))
    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(path), check_existing=True)
    if suffix != "albedo":
        tex.image.colorspace_settings.name = "Non-Color"
    return tex.outputs["Color"]


def material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    tree = mat.node_tree
    link = tree.links.new
    shader = tree.nodes.get("Principled BSDF")
    link(texture(tree, name, "albedo"), shader.inputs["Base Color"])
    normal = tree.nodes.new("ShaderNodeNormalMap")
    link(texture(tree, name, "normal"), normal.inputs["Color"])
    link(normal.outputs[0], shader.inputs["Normal"])
    split = tree.nodes.new("ShaderNodeSeparateColor")
    link(texture(tree, name, "orm"), split.inputs[0])
    link(split.outputs[1], shader.inputs["Roughness"])
    link(split.outputs[2], shader.inputs["Metallic"])
    group = bpy.data.node_groups.get("glTF Material Output")
    if group is None:
        group = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        group.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    output = tree.nodes.new("ShaderNodeGroup")
    output.node_tree = group
    link(split.outputs[0], output.inputs["Occlusion"])
    return mat


def geometry(part, mat, reduce):
    mesh = bpy.data.meshes.new(part["name"])
    mesh.from_pydata([(x, -z, y) for x, y, z in part["vertices"]], [], part["faces"])
    mesh.materials.append(mat)
    colors = mesh.color_attributes.new(name="Tint", type="FLOAT_COLOR", domain="POINT")
    for item, rgb in zip(colors.data, part["colors"], strict=True):
        item.color = (*rgb, 1.)
    obj = bpy.data.objects.new(part["name"], mesh)
    bpy.context.collection.objects.link(obj)
    if reduce:
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.00001)
        bm.to_mesh(mesh)
        bm.free()
        modifier = obj.modifiers.new("Far", "DECIMATE")
        modifier.ratio = 0.44
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    # Dominant-axis projection in local metres for repeatable texel density.
    uv = mesh.uv_layers.new()
    for face in mesh.polygons:
        if part["frames"]:
            face.use_smooth = True
        axis = max(range(3), key=lambda k: abs(face.normal[k]))
        for i in face.loop_indices:
            p = mesh.vertices[mesh.loops[i].vertex_index].co
            uv.data[i].uv = p[(axis+1) % 3], p[(axis+2) % 3]
    return obj


def export(name, level):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.frame_start, scene.frame_end, scene.render.fps = 0, 24, 25
    materials = {}
    parts = json.loads((OUT / f"{name}{level}.json").read_text())
    for part in parts:
        key = part["material"]
        if key not in materials:
            materials[key] = material(key)
        obj = geometry(part, materials[key], level and not part["frames"])
        obj.rotation_mode = "QUATERNION"
        for frame, values in enumerate(part["frames"]):
            world = Matrix([values[i:i+4] for i in range(0, 16, 4)]).transposed()
            obj.matrix_world = BASIS @ world @ BASIS.transposed()
            for prop in ("location", "rotation_quaternion"):
                obj.keyframe_insert(data_path=prop, frame=frame)
        if not part["frames"]:
            # Two regular glTF nodes share the same mesh and materials.
            copy = obj.copy()
            copy.name = "second-" + obj.name
            copy.location.x = 6.
            bpy.context.collection.objects.link(copy)
    scene.frame_set(0)
    result = bpy.ops.export_scene.gltf(
        filepath=str(OUT / f"{name}{level}.glb"), export_format="GLB",
        export_yup=True, export_vertex_color="ACTIVE", export_image_format="AUTO",
        export_animations=bool(parts[0]["frames"]), export_animation_mode="SCENE",
        export_anim_scene_split_object=False, export_frame_range=True, export_force_sampling=True, export_optimize_animation_size=False)
    if result != {"FINISHED"}:
        raise RuntimeError(result)


for asset in ("walk", "march", "house", "skiff", "attack", "work", "mine", "idle"):
    for lod in (0, 1):
        export(asset, lod)
