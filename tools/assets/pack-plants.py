#!/usr/bin/env python3
"""Pflanzen für das Spiel packen: alle Formen in einer GLB, dazu gemeinsame KTX2-Texturen.

python3 tools/assets/pack-plants.py <modellordner> <zielordner> [pfad/zu/ktx]

Erwartet je Pflanze <modellordner>/<id>/export/<id>.glb, lod1.glb, lod2.glb und
pflanze.json, dazu _baukasten/textures/laub.png und die Rinde. Schreibt
<ziel>/landschaft/pflanzen.glb und die Texturen. Die Materialien setzt das Spiel.
"""
import json
import pathlib
import struct
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image

source, target = (pathlib.Path(p) for p in sys.argv[1:3])
ktx = sys.argv[3] if len(sys.argv) > 3 else 'ktx'
out, kit = target / 'landschaft', source / '_baukasten' / 'textures'
TYPES = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
CUTOFF = .32


def leaves(image):
    """Mipmaps mit gleicher Deckung, damit ferne Kronen nicht ausdünnen."""
    a = np.asarray(image.convert('RGBA')).astype(np.float32) / 255
    a[..., :3] **= 2.2
    half = a.shape[0] // 2
    wanted = [(a[y:y + half, x:x + half, 3] > CUTOFF).mean() for y in (0, half) for x in (0, half)]
    levels = [a]
    while levels[-1].shape[0] > 1:
        b = levels[-1]
        n = b.shape[0] // 2
        b = b.reshape(n, 2, n, 2, 4)
        weight = b[..., 3:] + 1e-3
        levels.append(np.concatenate([(b[..., :3] * weight).sum((1, 3)) / weight.sum((1, 3)), b[..., 3:].mean((1, 3))], 2))
    result = []
    for b in levels:
        b, n = b.copy(), b.shape[0] // 2
        if n >= 4:
            for q, (y, x) in enumerate((y, x) for y in (0, n) for x in (0, n)):
                tile = b[y:y + n, x:x + n, 3]
                edge = np.quantile(tile, 1 - wanted[q])
                tile *= CUTOFF / max(edge, .02)
        b[..., :3] **= 1 / 2.2
        result.append(Image.fromarray((np.clip(b, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA'))
    return result


def encode(images, name, color, wrap):
    with tempfile.TemporaryDirectory() as folder:
        files = []
        for i, image in enumerate(images):
            files.append(f'{folder}/{i}.png')
            image.save(files[-1])
        alpha = images[0].mode == 'RGBA'
        levels = ['--levels', str(len(files))] if len(files) > 1 else ['--generate-mipmap', '--mipmap-wrap', wrap]
        subprocess.run([ktx, 'create', '--format', ('R8G8B8A8_' if alpha else 'R8G8B8_') + ('SRGB' if color else 'UNORM'),
                        '--assign-tf', 'srgb' if color else 'linear', '--assign-primaries', 'bt709', *levels,
                        '--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '.5' if alpha else '1',
                        '--zstd', '18', *files, str(out / (name + '.ktx2'))], check=True)


binary, views, accessors, meshes, nodes, listing = bytearray(), [], [], [], [], {}


def write(a, kind, component, normalized=False, role=34962, bounds=False):
    a = np.ascontiguousarray(a)
    views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': a.nbytes, 'target': role, **({'byteStride': a.strides[0]} if role == 34962 else {})})
    binary.extend(a.tobytes() + b'\0' * (-a.nbytes % 4))
    accessors.append({'bufferView': len(views) - 1, 'componentType': component, 'count': len(a), 'type': kind,
                      **({'normalized': True} if normalized else {}), **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if bounds else {})})
    return len(accessors) - 1


out.mkdir(parents=True, exist_ok=True)
for info in sorted(source.glob('*/export/pflanze.json')):
    model = info.parent.parent.name
    listing[model] = json.loads(info.read_text())['dreiecke']
    for level, name in enumerate((model + '.glb', 'lod1.glb', 'lod2.glb')):
        data = (info.parent / name).read_bytes()
        size = struct.unpack('<I', data[12:16])[0]
        doc, body = json.loads(data[20:20 + size]), data[28 + size:]

        def read(index):
            accessor = doc['accessors'][index]
            view = doc['bufferViews'][accessor['bufferView']]
            width = WIDTH[accessor['type']]
            a = np.frombuffer(body, TYPES[accessor['componentType']], accessor['count'] * width, view.get('byteOffset', 0) + accessor.get('byteOffset', 0))
            return a.reshape(-1, width) if width > 1 else a

        for node in doc['nodes']:
            if 'mesh' not in node:
                continue
            p, = doc['meshes'][node['mesh']]['primitives']
            attributes = {k: read(i) for k, i in p['attributes'].items()}
            normal = attributes['NORMAL']
            packed = np.zeros((len(normal), 4), np.int8)
            packed[:, :3] = np.round(normal / np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-6) * 127)
            colour = np.full((len(normal), 4), 255, np.uint8)
            colour[:, :3] = np.round(np.clip(attributes['COLOR_0'][:, :3], 0, 1) * 255)
            index = read(p['indices'])
            meshes.append({'name': model, 'primitives': [{'attributes': {
                'POSITION': write(attributes['POSITION'], 'VEC3', 5126, bounds=True), 'NORMAL': write(packed, 'VEC3', 5120, True),
                'COLOR_0': write(colour, 'VEC4', 5121, True),
                **({'TEXCOORD_0': write(attributes['TEXCOORD_0'], 'VEC2', 5126)} if 'TEXCOORD_0' in attributes else {})},
                'indices': write(index.astype(np.uint16), 'SCALAR', 5123, role=34963)}]})
            nodes.append({'name': f'{model}/{node["name"]}', 'mesh': len(meshes) - 1})
if not listing:
    raise ValueError('Keine Pflanzenexporte gefunden')
text = json.dumps({'asset': {'version': '2.0', 'generator': 'pack-plants.py'}, 'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
                   'nodes': nodes, 'meshes': meshes, 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(binary)}],
                   'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization']}, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
(out / 'pflanzen.glb').write_bytes(b'glTF' + struct.pack('<II', 2, 28 + len(text) + len(binary)) + struct.pack('<I', len(text)) + b'JSON' + text
                                   + struct.pack('<I', len(binary)) + b'BIN\0' + binary)
(out / 'pflanzen.json').write_text(json.dumps(listing, separators=(',', ':')))
encode(leaves(Image.open(kit / 'laub.png')), 'laub', True, 'clamp')
for name, file, color, size in (('rinde-farbe', 'bark_basecolor', True, 512), ('rinde-normal', 'bark_normal', False, 512)):
    encode([Image.open(kit / '1k' / (file + '.png')).convert('RGB').resize((size, size), Image.LANCZOS)], name, color, 'wrap')
print(f'{len(listing)} Pflanzen, {(out / "pflanzen.glb").stat().st_size / 2**20:.1f} MiB')
