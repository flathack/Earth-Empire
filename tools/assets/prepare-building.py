"""Local Blender batch tool for static buildings. See docs/modelle/lieferung.md."""
import argparse
import csv
import json
import math
from pathlib import Path
import sys
import tempfile

import bmesh
import bpy
from mathutils import Matrix

ROOT = Path(__file__).resolve().parents[2]


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument('id')
    parser.add_argument('source', type=Path)
    parser.add_argument('--height', required=True, type=float, help='Height above ground in metres')
    parser.add_argument('--cut', type=float, help='Remove everything below this source Y before scaling')
    parser.add_argument('--budgets', type=int, nargs=4, default=[60000, 30000, 15000, 8000])
    parser.add_argument('--texture-sizes', type=int, nargs=4, default=[2048, 1024, 512, 256])
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    with (ROOT / 'docs/modelle/gebaeude.csv').open(encoding='utf-8-sig') as file:
        ids = {row['Modell-ID'] for row in csv.DictReader(file, delimiter=';')}
    if args.id not in ids or not args.source.is_file() or args.source.suffix.lower() != '.glb':
        parser.error('Expected a building catalogue ID and a local GLB')
    if args.source.resolve().is_relative_to((ROOT / 'build/prepared' / args.id).resolve()):
        parser.error('Source must be outside the output directory')
    if not math.isfinite(args.height) or args.height <= 0:
        parser.error('Height must be finite and positive')
    if not all(a > b for a, b in zip(args.budgets, args.budgets[1:] + [0])):
        parser.error('Expected four decreasing positive triangle targets')
    if min(args.texture_sizes) <= 0 or args.texture_sizes != sorted(args.texture_sizes, reverse=True):
        parser.error('Texture limits must be positive and non-increasing')
    return args


def trim(mesh, ground):
    bm = bmesh.new()
    try:
        bm.from_mesh(mesh)
        result = bmesh.ops.bisect_plane(
            bm, geom=[*bm.verts, *bm.edges, *bm.faces], dist=1e-6,
            plane_co=(0, 0, ground), plane_no=(0, 0, 1), clear_inner=True)
        boundary = [e for e in result['geom_cut'] if isinstance(e, bmesh.types.BMEdge) and e.is_boundary]
        if boundary:
            faces = bmesh.ops.holes_fill(bm, edges=boundary, sides=0)['faces']
            if any(e.is_boundary for e in boundary):
                raise ValueError('Unclosed section. Choose another plane or repair the source.')
            bmesh.ops.triangulate(bm, faces=faces)
        bm.to_mesh(mesh)
        mesh.update()
    finally:
        bm.free()


def prepare(args):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(args.source.resolve()), merge_vertices=True)
    scene = bpy.context.scene
    objects = [o for o in scene.objects if o.type == 'MESH']
    if not objects or bpy.data.actions or any(o.type == 'ARMATURE' for o in scene.objects):
        raise ValueError('Expected static meshes without animation')
    if any(o.data.shape_keys or o.modifiers for o in objects):
        raise ValueError('Apply shape keys and modifiers before delivery')
    # Bake parent transforms before discarding hierarchy. Blender Z is glTF Y.
    world = [o.matrix_world.copy() for o in objects]
    for obj, transform in zip(objects, world):
        obj.data = obj.data.copy()
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.data.transform(transform)
        if transform.determinant() < 0:
            obj.data.flip_normals()
    bpy.context.view_layer.update()
    low = min(v.co.z for obj in objects for v in obj.data.vertices)
    high = max(v.co.z for obj in objects for v in obj.data.vertices)
    ground = low if args.cut is None else args.cut
    if not low <= ground < high:
        raise ValueError('Ground must be within the original height range')
    factor = args.height / (high - ground)
    change = Matrix.Scale(factor, 4) @ Matrix.Translation((0, 0, -ground))
    for obj in objects:
        if ground > low:
            trim(obj.data, ground)
        obj.data.transform(change)
    objects = [o for o in objects if o.data.polygons]
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    total = sum(len(o.data.loop_triangles) for o in objects)
    if not total:
        raise ValueError('No triangles above ground')
    return objects, dict(source_min=low, source_max=high, ground=ground, scale=factor,
                         height=args.height, triangles=total)


def export(args, directory):
    objects, info = prepare(args)
    modifiers = [o.modifiers.new('Distance', 'DECIMATE') for o in objects]
    levels = []
    for i, target in enumerate(args.budgets):
        name = f'lod{i}' if i else args.id
        ratio = target / max(info['triangles'], args.budgets[0])
        for image in bpy.data.images:
            width, height = image.size
            limit = args.texture_sizes[i]
            if max(width, height) > limit:
                scale = limit / max(width, height)
                image.scale(max(1, round(width * scale)), max(1, round(height * scale)))
        for modifier in modifiers:
            modifier.ratio = ratio
            modifier.use_collapse_triangulate = True
        bpy.context.view_layer.update()
        graph = bpy.context.evaluated_depsgraph_get()
        meshes = [o.evaluated_get(graph).data for o in objects]
        count = sum(len(m.loop_triangles) for m in meshes)
        if not count:
            raise ValueError('Empty LOD')
        result = bpy.ops.export_scene.gltf(
            filepath=str(directory / (name + '.glb')), export_format='GLB',
            use_selection=True, export_apply=True, export_yup=True,
            export_image_format='AUTO', export_animations=False)
        if 'FINISHED' not in result:
            raise ValueError('GLB export failed')
        levels.append(dict(name=name, target=target, triangles=count, texture_limit=args.texture_sizes[i]))
        print('LOD', i, count, flush=True)
    info['levels'] = levels
    (directory / 'preparation.json').write_text(json.dumps(info, indent=2) + '\n')


if __name__ == '__main__':
    options = arguments()
    parent = ROOT / 'build/prepared'
    parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=parent) as tmp:
        folder = Path(tmp)
        export(options, folder)
        destination = parent / options.id
        destination.mkdir(exist_ok=True)
        for file in folder.iterdir():
            file.replace(destination / file.name)
        print(destination)
