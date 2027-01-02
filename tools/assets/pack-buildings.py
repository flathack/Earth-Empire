#!/usr/bin/env python3
"""Gebäude-GLB für das Spiel packen: geteilte, verkleinerte KTX2-Texturen.

python3 tools/assets/pack-buildings.py <modellordner> <ausgabeordner> [pfad/zu/ktx]

Erwartet je Modell <modellordner>/<id>/export/<id>.glb und lod1..3.glb. Braucht
Pillow, numpy und ktx aus KTX-Software 4.4. Die Exporte bleiben unverändert.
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
# Kantenlänge je Stufe: Farbe, Normalen, Rauheit mit Metall, Verschattung.
# Bei 14 m Abstand deckt ein Bildpunkt (1080p, 42°) rund 10 mm ab, 512 Texel
# auf 2 m Kachel sind 4 mm.
SIZES = [(512, 512, 256, 512), (1024, 512, 512, 512), (512, 256, 256, 256), (256, 128, 128, 128)]
# Große Bauten bekommen feinere Atlanten, weil sich dieselbe Fläche weiter streckt.
LARGE = 'colosseum'
jobs = {}


def reduce(image, size):
    # Ganzzahliges Mitteln erhält die Kachelung ohne Naht.
    factor = max(1, image.width // size)
    return image.reduce(factor) if factor > 1 else image


def texture(image, kind, level, name, shared, scale):
    size = SIZES[level][['color', 'normal', 'surface', 'ao'].index(kind)] * scale
    # Nur Ähren haben ausgeschnittene Ränder. Alle anderen Bilder sind deckend.
    alpha = kind == 'color' and image.mode == 'RGBA' and image.getextrema()[3][0] < 255
    image = reduce(image.convert('RGBA' if alpha else 'RGB'), size)
    a = np.asarray(image).astype(np.float32)
    if kind == 'normal':
        v = a / 127.5 - 1
        a = (v / np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-4) + 1) * 127.5
    if kind == 'ao':
        a = a[..., :1].repeat(3, 2)
    if kind == 'surface' and level == 0:
        a[..., 0] = 255
    a = np.clip(a + .5, 0, 255).astype(np.uint8)
    # Gekachelte Oberflächen heißen nach dem Material, alles andere nach Inhalt.
    key = name if shared else name + '-' + hashlib.sha256(a.tobytes()).hexdigest()[:8]
    if not re.fullmatch(r'[A-Za-z0-9_.-]+', key):
        raise ValueError(f'Ungültiger Texturdateiname {key!r}')
    jobs.setdefault(key, (a, kind, shared and kind != 'ao'))
    return key


def encode(item):
    key, (a, kind, tiled) = item
    out = target / 'textures' / (key + '.ktx2')
    digest = hashlib.sha256(a.tobytes() + repr((kind, tiled)).encode()).hexdigest()
    if out.exists() and known.get(key) == digest:
        return a.shape[0] * a.shape[1] * 4 / 3, out.stat().st_size, digest
    with tempfile.NamedTemporaryFile(suffix='.png') as png:
        Image.fromarray(a).save(png.name)
        tf, fmt = ('srgb', 'R8G8B8A8_SRGB' if a.shape[2] == 4 else 'R8G8B8_SRGB') if kind == 'color' else ('linear', 'R8G8B8_UNORM')
        subprocess.run([ktx, 'create', '--format', fmt, '--assign-tf', tf, '--assign-primaries', 'bt709',
                        '--generate-mipmap', '--mipmap-wrap', 'wrap' if tiled else 'clamp',
                        '--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '.5',
                        '--zstd', '18', png.name, str(out)], check=True)
    return a.shape[0] * a.shape[1] * 4 / 3, out.stat().st_size, digest


def pack(model, level):
    file = f'lod{level}.glb' if level else model + '.glb'
    data = (source / model / 'export' / file).read_bytes()
    size = struct.unpack('<I', data[12:16])[0]
    doc, body = json.loads(data[20:20 + size]), data[28 + size:]
    views = doc['bufferViews']

    def blob(view):
        start = view.get('byteOffset', 0)
        return body[start:start + view['byteLength']]

    def picture(index):
        return Image.open(io.BytesIO(blob(views[doc['images'][doc['textures'][index]['source']]['bufferView']])))

    images, textures = [], []

    def use(slot, kind, name, shared):
        key = texture(picture(slot['index']), kind, 0 if shared and kind != 'ao' else level, name, shared, scale)
        if key not in images:
            images.append(key)
            textures.append({'sampler': 0, 'extensions': {'KHR_texture_basisu': {'source': len(images) - 1}}})
        slot['index'] = images.index(key)

    for material in doc['materials']:
        pbr = material['pbrMetallicRoughness']
        plain = material['name'].removesuffix('_team')
        prefix = f'{model}-lod{level}'
        # Korn und Startbahn behalten die gekachelte Textur in jeder Stufe, statt in den Atlas zu wandern.
        tiled = level == 0 or not plain.startswith('atlas')
        scale = 2 if plain == 'korn' or (model.startswith(LARGE) and level < 3) and not tiled else 1
        ao = material.get('occlusionTexture')
        joint = ao and not tiled and ao['index'] == pbr['metallicRoughnessTexture']['index']
        if tiled:
            use(pbr['baseColorTexture'], 'color', plain + '-color', True)
            use(material['normalTexture'], 'normal', plain + '-normal', True)
            use(pbr['metallicRoughnessTexture'], 'surface', plain + '-surface', True)
        else:
            use(pbr['baseColorTexture'], 'color', prefix + '-color', False)
            use(material['normalTexture'], 'normal', prefix + '-normal', False)
            use(pbr['metallicRoughnessTexture'], 'surface', prefix + '-surface', False)
        if joint:
            ao['index'] = pbr['metallicRoughnessTexture']['index']
        elif ao:
            use(ao, 'ao', prefix + '-ao', tiled)
    # Nur noch Geometrie im Binärteil behalten.
    pictures = {i['bufferView'] for i in doc['images']}
    remap, kept, binary = {}, [], b''
    for index, view in enumerate(views):
        if index in pictures:
            continue
        remap[index] = len(kept)
        part = blob(view)
        kept.append({**view, 'byteOffset': len(binary)})
        binary += part + b'\0' * (-len(part) % 4)
    for accessor in doc['accessors']:
        if 'bufferView' in accessor:
            accessor['bufferView'] = remap[accessor['bufferView']]
    doc.update(bufferViews=kept, buffers=[{'byteLength': len(binary)}], textures=textures,
               images=[{'uri': f'../textures/{k}.ktx2', 'mimeType': 'image/ktx2'} for k in images],
               samplers=[{'magFilter': 9729, 'minFilter': 9987}])
    for field in ('extensionsUsed', 'extensionsRequired'):
        doc[field] = sorted({*doc.get(field, []), 'KHR_texture_basisu'})
    text = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    text += b' ' * (-len(text) % 4)
    out = target / model / file
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(b'glTF' + struct.pack('<II', 2, 28 + len(text) + len(binary)) + struct.pack('<I', len(text)) + b'JSON' + text
                    + struct.pack('<I', len(binary)) + b'BIN\0' + binary)
    return out.stat().st_size


# Einheiten packt pack-units.py.
models = sorted(p.parent.parent.name for p in source.glob('*/export/lod1.glb') if not (p.parent / 'einheit.json').exists())
if not models:
    raise ValueError('Keine Gebäudeexporte gefunden')
(target / 'textures').mkdir(parents=True, exist_ok=True)
geometry = sum(pack(m, level) for m in models for level in range(4))
index = target / 'textures.json'
known = json.loads(index.read_text()) if index.exists() else {}
# ktx rechnet selbst mit mehreren Threads.
with pool.ThreadPoolExecutor(4) as workers:
    sizes = list(workers.map(encode, jobs.items()))
index.write_text(json.dumps({key: size[2] for key, size in zip(jobs, sizes)}, indent=1))
for old in (target / 'textures').glob('*.ktx2'):
    if old.stem in known and old.stem not in jobs:
        old.unlink()
print(f'{len(models)} Gebäude, {len(jobs)} Texturen. Auf der Grafikkarte {sum(a for a, _, _ in sizes) / 2**20:.0f} MiB bei 1 Byte je Bildpunkt, '
      f'auf der Platte {sum(b for _, b, _ in sizes) / 2**20:.1f} MiB Texturen und {geometry / 2**20:.1f} MiB Geometrie')
