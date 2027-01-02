#!/usr/bin/env python3
"""Figuren-GLB für das Spiel packen: eine Fläche je Stufe, kompakte Zahlen, KTX2-Texturen.

python3 tools/assets/pack-figures.py <modellordner> <zielordner> [pfad/zu/ktx]

Erwartet je Figur <modellordner>/<id>/export/<id>.glb mit lod0 bis lod2 und
figur.json. Schreibt <ziel>/figuren/<id>.glb, <id>-{color,normal,surface}.ktx2
und figuren.json. Braucht Pillow, numpy und ktx aus KTX-Software 4.4.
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
out = target / 'figuren'
# 1024 Texel auf rund 4 m² Oberfläche genügen in der Nahansicht für 2 bis 3 mm.
SIZES = {'color': 1024, 'normal': 512, 'surface': 256}
TYPES = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def encode(a, kind, file):
    with tempfile.NamedTemporaryFile(suffix='.png') as png:
        Image.fromarray(a).save(png.name)
        color = kind == 'color'
        subprocess.run([ktx, 'create', '--format', 'R8G8B8A8_SRGB' if color else 'R8G8B8_UNORM',
                        '--assign-tf', 'srgb' if color else 'linear', '--assign-primaries', 'bt709',
                        '--generate-mipmap', '--mipmap-wrap', 'clamp', '--encode', 'uastc', '--uastc-quality', '2',
                        '--uastc-rdo', '--uastc-rdo-l', '1', '--zstd', '18', png.name, str(file)], check=True)


def pack(model):
    file = source / model / 'export' / (model + '.glb')
    data = file.read_bytes()
    digest = hashlib.sha256(data + pathlib.Path(__file__).read_bytes()).hexdigest()
    glb = out / (model + '.glb')
    parts = [out / f'{model}-{kind}.ktx2' for kind in SIZES]
    info = json.loads((file.parent / 'figur.json').read_text())
    if known.get(model) == digest and all(p.exists() for p in [glb, *parts]):
        return model, digest, info
    size = struct.unpack('<I', data[12:16])[0]
    doc, body = json.loads(data[20:20 + size]), data[28 + size:]

    def read(index):
        accessor = doc['accessors'][index]
        view = doc['bufferViews'][accessor['bufferView']]
        start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        width = WIDTH[accessor['type']]
        a = np.frombuffer(body, TYPES[accessor['componentType']], accessor['count'] * width, start)
        return a.reshape(-1, width) if width > 1 else a

    binary, views, accessors, meshes, nodes = b'', [], [], [], []

    def write(a, kind, component, normalized=False, role=None, bounds=False):
        nonlocal binary
        raw = a.tobytes()
        views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(raw), **({'target': role} if role else {})})
        if role == 34962:
            views[-1]['byteStride'] = a.strides[0]
        binary += raw + b'\0' * (-len(raw) % 4)
        accessors.append({'bufferView': len(views) - 1, 'componentType': component, 'count': len(a), 'type': kind,
                          **({'normalized': True} if normalized else {}),
                          **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if bounds else {})})
        return len(accessors) - 1

    names = [doc['nodes'][j]['name'] for j in doc['skins'][0]['joints']]
    levels = sorted((n for n in doc['nodes'] if re.fullmatch(r'lod\d', n.get('name', ''))), key=lambda n: n['name'])
    for level in levels:
        rows = {k: [] for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0', '_KLASSE')}
        index, offset = [], 0
        for p in doc['meshes'][level['mesh']]['primitives']:
            for key in rows:
                rows[key].append(read(p['attributes'][key]))
            if 'team' in doc['materials'][p['material']]['name']:
                rows['_KLASSE'][-1] = np.ones_like(rows['_KLASSE'][-1])
            index.append(read(p['indices']).astype(np.uint32) + offset)
            offset += len(rows['POSITION'][-1])
        a = {k: np.concatenate(v) for k, v in rows.items()}
        normal = np.zeros((offset, 4), np.int8)
        normal[:, :3] = np.round(a['NORMAL'] / np.maximum(np.linalg.norm(a['NORMAL'], axis=1, keepdims=True), 1e-6) * 127)
        uv = np.round(np.clip(a['TEXCOORD_0'], 0, 1) * 65535).astype(np.uint16)
        # Ganzzahlige Gewichte müssen zusammen genau 255 ergeben.
        w = a['WEIGHTS_0'] / np.maximum(a['WEIGHTS_0'].sum(1, keepdims=True), 1e-6)
        weight = np.floor(w * 255).astype(np.int32)
        weight[np.arange(offset), w.argmax(1)] += 255 - weight.sum(1)
        klass = np.zeros((offset, 4), np.uint8)
        klass[:, 0] = np.round(a['_KLASSE'])
        indices = np.concatenate(index)
        small = offset < 65536
        meshes.append({'name': level['name'], 'primitives': [{'material': 0, 'attributes': {
            'POSITION': write(a['POSITION'].astype(np.float32), 'VEC3', 5126, role=34962, bounds=True),
            'NORMAL': write(normal, 'VEC3', 5120, True, 34962),
            'TEXCOORD_0': write(uv, 'VEC2', 5123, True, 34962),
            'JOINTS_0': write(a['JOINTS_0'].astype(np.uint8), 'VEC4', 5121, role=34962),
            'WEIGHTS_0': write(weight.astype(np.uint8), 'VEC4', 5121, True, 34962),
            '_KLASSE': write(klass, 'SCALAR', 5121, role=34962)},
            'indices': write(indices.astype(np.uint16 if small else np.uint32), 'SCALAR', 5123 if small else 5125, role=34963)}]})
        nodes.append({'name': level['name'], 'mesh': len(meshes) - 1})
    material = next(m for m in doc['materials'] if 'team' not in m['name'])
    pbr = material['pbrMetallicRoughness']
    for kind, slot in (('color', pbr['baseColorTexture']), ('normal', material['normalTexture']), ('surface', pbr['metallicRoughnessTexture'])):
        view = doc['bufferViews'][doc['images'][doc['textures'][slot['index']]['source']]['bufferView']]
        image = Image.open(io.BytesIO(body[view.get('byteOffset', 0):][:view['byteLength']]))
        image = image.convert('RGBA' if kind == 'color' else 'RGB')
        factor = max(1, image.width // SIZES[kind])
        image = image.reduce(factor) if factor > 1 else image
        a = np.asarray(image).astype(np.float32)
        if kind == 'normal':
            v = a / 127.5 - 1
            a = (v / np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-4) + 1) * 127.5
        encode(np.clip(a + .5, 0, 255).astype(np.uint8), kind, out / f'{model}-{kind}.ktx2')
    textures = [{'sampler': 0, 'extensions': {'KHR_texture_basisu': {'source': i}}} for i in range(3)]
    packed = {'asset': {'version': '2.0', 'generator': 'pack-figures.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
              'nodes': nodes, 'meshes': meshes, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(binary)}],
              'extras': {'gelenke': names}, 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
              'textures': textures, 'images': [{'uri': f'{model}-{kind}.ktx2', 'mimeType': 'image/ktx2'} for kind in SIZES],
              'materials': [{'name': 'figur', 'doubleSided': True, 'alphaMode': 'MASK', 'alphaCutoff': .45, 'normalTexture': {'index': 1},
                             'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicRoughnessTexture': {'index': 2}}}],
              'extensionsUsed': ['KHR_mesh_quantization', 'KHR_texture_basisu'], 'extensionsRequired': ['KHR_mesh_quantization', 'KHR_texture_basisu']}
    text = json.dumps(packed, separators=(',', ':'), ensure_ascii=False).encode()
    text += b' ' * (-len(text) % 4)
    glb.write_bytes(b'glTF' + struct.pack('<II', 2, 28 + len(text) + len(binary)) + struct.pack('<I', len(text)) + b'JSON' + text
                    + struct.pack('<I', len(binary)) + b'BIN\0' + binary)
    return model, digest, info


models = sorted(p.parent.parent.name for p in source.glob('*/export/figur.json') if re.fullmatch(r'[a-z0-9-]+', p.parent.parent.name))
models = [m for m in models if not m.startswith('probe-')]
if not models:
    raise ValueError('Keine Figurenexporte gefunden')
out.mkdir(parents=True, exist_ok=True)
index = out / 'stand.json'
known = json.loads(index.read_text()) if index.exists() else {}
with pool.ThreadPoolExecutor(5) as workers:
    done = list(workers.map(pack, models))
index.write_text(json.dumps({m: d for m, d, _ in done}, indent=1))
(out / 'figuren.json').write_text(json.dumps({m: info['dreiecke'] for m, _, info in done}, separators=(',', ':')))
for old in out.glob('*'):
    if old.suffix in ('.glb', '.ktx2') and re.sub(r'(-(color|normal|surface))?\.\w+$', '', old.name) not in models:
        old.unlink()
disk = sum(p.stat().st_size for p in out.glob('*.ktx2')), sum(p.stat().st_size for p in out.glob('*.glb'))
print(f'{len(models)} Figuren, je {sum(s * s for s in SIZES.values()) * 4 / 3 / 2**20:.1f} MiB Textur auf der Grafikkarte. '
      f'Auf der Platte {disk[0] / 2**20:.1f} MiB Texturen und {disk[1] / 2**20:.1f} MiB Geometrie')
