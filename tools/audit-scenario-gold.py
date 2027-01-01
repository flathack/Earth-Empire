"""Measure terrain in trusted local Gold editor quicksaves. Print aggregates only."""
import argparse
import json
import math
import re
from pathlib import Path
import struct

import dclimplode

PROFILES = {231: 'EE', 250: 'AoC'}


def measure(data):
    # Rewriting a smaller quicksave leaves stale bytes at the end of the file.
    if len(data) < 4:
        raise ValueError('missing scenario length')
    end = 4 + struct.unpack_from('<I', data)[0]
    if end > len(data):
        raise ValueError('truncated scenario')
    start = data.find(b'PK01', 4, end)
    if start < 20 or start + 12 > end:
        raise ValueError('missing terrain')
    version, kind, size = struct.unpack_from('<III', data, start - 12)
    length = struct.unpack_from('<I', data, start + 4)[0]
    if version not in PROFILES or kind != 4 or size < 12 or start + size > end:
        raise ValueError('unsupported scenario block')
    if not 41 <= length <= 16_000_000:
        raise ValueError('unsupported terrain length')
    terrain = dclimplode.decompressobj().decompress(data[start + 12:start + size])
    if len(terrain) != length:
        raise ValueError('incomplete terrain')
    width, height, layers = struct.unpack_from('<III', terrain)
    if not width or not height or layers != 17 or length != 102*width*height + 61*(width+height) + 41:
        raise ValueError('unrecognised terrain layout')

    # Candidate elevation samples, not a land or construction mask.
    count = 2*width*height + 3*(width+height) + 1
    samples = struct.iter_unpack('<fB', memoryview(terrain)[-16-5*count:-16])
    values = [value for value, _ in samples]
    if not all(map(math.isfinite, values)):
        raise ValueError('invalid elevation sample')
    return dict(profile=PROFILES[version], width=width, height=height,
                minimum=round(min(values), 4), maximum=round(max(values), 4),
                negative=sum(v < 0 for v in values), samples=count)


def capitals(data):
    """Only intact, full-health Capitols from new editor scenarios."""
    end = 4 + struct.unpack_from('<I', data)[0]
    start = data.find(b'PK01', 4, end)
    version = struct.unpack_from('<I', data, start-12)[0]
    marker = struct.pack('<II', version, 5)
    chunks = list(re.finditer(re.escape(marker) + b'....PK01', data[:end], re.DOTALL))
    if len(chunks) != 1:
        raise ValueError('expected one player block')
    pos = chunks[0].end() - 4
    size, _, length = struct.unpack_from('<III', data, pos-4)
    if not 12 <= size <= end-pos or not 1 <= length <= 16_000_000:
        raise ValueError('invalid player block')
    records = dclimplode.decompressobj().decompress(data[pos+12:pos+size])
    if len(records) != length:
        raise ValueError('truncated player block')
    return centres(records)


def centres(records):
    # A match for object 41 alone also occurs in the technology tables.
    header = struct.pack('<IIBB', 1, 41, 1, 1)
    result = []
    for match in re.finditer(re.escape(header), records):
        pos = match.start() + 4
        if pos + 198 > len(records):
            continue
        x, z = struct.unpack_from('<ii', records, pos+6)
        owner = records[pos+17]
        if (1 <= owner <= 8 and
                struct.unpack_from('<I', records, pos+194)[0] == 5000 and
                struct.unpack_from('<f', records, pos+77)[0] == x+1 and
                struct.unpack_from('<f', records, pos+93)[0] == z+1):
            result.append((owner, x+1, z+1))
    return sorted(result)


def spacing(data):
    result = measure(data)
    points = capitals(data)
    if [p[0] for p in points] != [1, 2]:
        raise ValueError('expected one Capitol per side on a two-player map')
    distance = math.dist(points[0][1:], points[1][1:])
    result['capital_pitches'] = round(distance/2, 2)
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--spacing', action='store_true', help='two-player Plains starts only')
    parser.add_argument('quicksaves', type=Path, nargs='+')
    args = parser.parse_args()
    for path in args.quicksaves:
        print(json.dumps((spacing if args.spacing else measure)(path.read_bytes())))
