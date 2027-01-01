#!/usr/bin/env python3
"""Einheiten und Landschaftsteile für das Spiel packen: drei Stufen und ihre KTX2-Atlanten in einer Datei.

python3 tools/assets/pack-units.py <modellordner> <zielordner> [pfad/zu/ktx]

Erwartet je Einheit <modellordner>/<id>/export/<id>.glb, lod1.glb, lod2.glb und
einheit.json mit Drehpunkten. Schreibt <ziel>/einheiten/<id>.glb und
einheiten.json. Rohstoffe, Tiere, Ruinen, Wracks, Gerüste und Geschosse kommen
mit teile.json nach <ziel>/landschaft. Braucht Pillow, numpy und ktx aus KTX-Software 4.4.
"""
import concurrent.futures as pool
import hashlib
import io
import json
import pathlib
import re
import struct
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

source, target = (pathlib.Path(p) for p in sys.argv[1:3])
ktx = sys.argv[3] if len(sys.argv) > 3 else 'ktx'
# Landschaftsteile liegen getrennt, weil das Spiel sie nicht wie Einheiten bewegt.
SCENERY = re.compile(r'(ruin|wreck|scaffold|projectile|gold|iron|stone|support|mallard)-(?!thrower)|(deer|fish|red-kite|pebble|volcano|river-bridge|moored-skiff)$')
# Kleine oder einfarbige Teile kommen mit der halben Kantenlänge aus.
SMALL = re.compile(r'(scaffold|projectile|support|mallard|gold|iron|stone|ruin-wall|ruin-house|ruin-farm)|(deer|fish|red-kite|pebble|river-bridge|moored-skiff)$')
# Kantenlängen je Stufe. Die meisten Einheiten sind 2 bis 6 m lang.
SIZES = [{'color': 1024, 'normal': 512, 'surface': 512}, {'color': 512, 'normal': 256, 'surface': 256}, {'color': 256, 'normal': 128, 'surface': 128}]
TYPES = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def encode(image, kind, size):
    image = image.convert('RGB')
    factor = max(1, image.width // size)
    a = np.asarray(image.reduce(factor) if factor > 1 else image).astype(np.float32)
    if kind == 'normal':
        v = a / 127.5 - 1
        a = (v / np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-4) + 1) * 127.5
    color = kind == 'color'
    with tempfile.TemporaryDirectory() as folder:
        png, file = f'{folder}/a.png', f'{folder}/a.ktx2'
        Image.fromarray(np.clip(a + .5, 0, 255).astype(np.uint8)).save(png)
        subprocess.run([ktx, 'create', '--format', 'R8G8B8_SRGB' if color else 'R8G8B8_UNORM',
                        '--assign-tf', 'srgb' if color else 'linear', '--assign-primaries', 'bt709',
                        '--generate-mipmap', '--mipmap-wrap', 'clamp', '--encode', 'uastc', '--uastc-quality', '2',
                        '--uastc-rdo', '--uastc-rdo-l', '1', '--zstd', '18', png, file], check=True)
        return pathlib.Path(file).read_bytes()


def pack(model):
    scenery = bool(SCENERY.match(model))
    out = target / ('landschaft' if scenery else 'einheiten')
    folder = source / model / 'export'
    files = [(folder / name).read_bytes() for name in (model + '.glb', 'lod1.glb', 'lod2.glb')]
    info = json.loads((folder / 'einheit.json').read_text())
    digest = hashlib.sha256(b''.join(files) + pathlib.Path(__file__).read_bytes()).hexdigest()
    glb = out / (model + '.glb')
    share = 2 if scenery and SMALL.match(model) else 1
    if known[out.name].get(model) == digest and glb.exists():
        return model, digest, info
    binary, views, accessors, meshes, nodes, images, materials = bytearray(), [], [], [], [], [], []

    def raw(data, **extra):
        views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data), **extra})
        binary.extend(data + b'\0' * (-len(data) % 4))
        return len(views) - 1

    def write(a, kind, component, normalized=False, role=34962, bounds=False):
        view = raw(a.tobytes(), target=role, **({'byteStride': a.strides[0]} if role == 34962 else {}))
        accessors.append({'bufferView': view, 'componentType': component, 'count': len(a), 'type': kind,
                          **({'normalized': True} if normalized else {}),
                          **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if bounds else {})})
        return len(accessors) - 1

    for level, data in enumerate(files):
        size = struct.unpack('<I', data[12:16])[0]
        doc, body = json.loads(data[20:20 + size]), data[28 + size:]

        def read(index):
            accessor = doc['accessors'][index]
            view = doc['bufferViews'][accessor['bufferView']]
            start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
            width = WIDTH[accessor['type']]
            a = np.frombuffer(body, TYPES[accessor['componentType']], accessor['count'] * width, start)
            return a.reshape(-1, width) if width > 1 else a

        plain = next(m for m in doc['materials'] if 'team' not in m['name'])
        pbr = plain['pbrMetallicRoughness']
        for kind, slot in (('color', pbr['baseColorTexture']), ('normal', plain['normalTexture']), ('surface', pbr['metallicRoughnessTexture'])):
            view = doc['bufferViews'][doc['images'][doc['textures'][slot['index']]['source']]['bufferView']]
            image = Image.open(io.BytesIO(body[view.get('byteOffset', 0):][:view['byteLength']]))
            images.append({'bufferView': raw(encode(image, kind, SIZES[level][kind] // share)), 'mimeType': 'image/ktx2'})
        first = len(images) - 3
        for name in ('einheit', 'einheit_team'):
            materials.append({'name': name, 'normalTexture': {'index': first + 1}, 'occlusionTexture': {'index': first + 2}, 'doubleSided': True,
                              'pbrMetallicRoughness': {'baseColorTexture': {'index': first}, 'metallicRoughnessTexture': {'index': first + 2}}})
        for node in doc['nodes']:
            if 'mesh' not in node:
                continue
            primitives = []
            for p in doc['meshes'][node['mesh']]['primitives']:
                position, normal = (read(p['attributes'][k]) for k in ('POSITION', 'NORMAL'))
                packed = np.zeros((len(normal), 4), np.int8)
                packed[:, :3] = np.round(normal / np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-6) * 127)
                uv = np.round(np.clip(read(p['attributes']['TEXCOORD_0']), 0, 1) * 65535).astype(np.uint16)
                index = read(p['indices'])
                small = len(position) < 65536
                team = 'team' in doc['materials'][p['material']]['name']
                primitives.append({'material': 2 * level + team, 'attributes': {
                    'POSITION': write(position, 'VEC3', 5126, bounds=True), 'NORMAL': write(packed, 'VEC3', 5120, True),
                    'TEXCOORD_0': write(uv, 'VEC2', 5123, True)},
                    'indices': write(index.astype(np.uint16 if small else np.uint32), 'SCALAR', 5123 if small else 5125, role=34963)})
            meshes.append({'name': node['name'], 'primitives': primitives})
            nodes.append({'name': node['name'], 'mesh': len(meshes) - 1, **({'translation': node['translation']} if 'translation' in node else {})})
    packed = {'asset': {'version': '2.0', 'generator': 'pack-units.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
              'nodes': nodes, 'meshes': meshes, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(binary)}],
              'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'materials': materials,
              'textures': [{'sampler': 0, 'extensions': {'KHR_texture_basisu': {'source': i}}} for i in range(len(images))], 'images': images,
              'extensionsUsed': ['KHR_mesh_quantization', 'KHR_texture_basisu'], 'extensionsRequired': ['KHR_mesh_quantization', 'KHR_texture_basisu']}
    text = json.dumps(packed, separators=(',', ':'), ensure_ascii=False).encode()
    text += b' ' * (-len(text) % 4)
    glb.write_bytes(b'glTF' + struct.pack('<II', 2, 28 + len(text) + len(binary)) + struct.pack('<I', len(text)) + b'JSON' + text
                    + struct.pack('<I', len(binary)) + b'BIN\0' + binary)
    return model, digest, info


models = sorted(p.parent.parent.name for p in source.glob('*/export/einheit.json') if re.fullmatch(r'[A-Za-z0-9-]+', p.parent.parent.name))
if not models:
    raise ValueError('Keine Einheitenexporte gefunden')
known = {}
for name in ('einheiten', 'landschaft'):
    (target / name).mkdir(parents=True, exist_ok=True)
    index = target / name / 'stand.json'
    known[name] = json.loads(index.read_text()) if index.exists() else {}
with pool.ThreadPoolExecutor(5) as workers:
    done = list(workers.map(pack, models))
for name, listing in (('einheiten', 'einheiten.json'), ('landschaft', 'teile.json')):
    out = target / name
    part = [d for d in done if bool(SCENERY.match(d[0])) == (name == 'landschaft')]
    names = {m for m, _, _ in part}
    (out / 'stand.json').write_text(json.dumps({m: d for m, d, _ in part}, indent=1))
    (out / listing).write_text(json.dumps({m: info['dreiecke'] for m, _, info in part}, separators=(',', ':')))
    for old in out.glob('*.glb'):
        if old.stem in known[name] and old.stem not in names:
            old.unlink()
    print(f'{len(part)} Modelle unter {name}, auf der Platte {sum((out / (m + ".glb")).stat().st_size for m in names) / 2**20:.1f} MiB')
