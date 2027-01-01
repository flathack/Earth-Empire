"""Measure terrain in trusted local Gold editor quicksaves. Print aggregates only."""
import argparse
import json
import math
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


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('quicksaves', type=Path, nargs='+')
    for path in parser.parse_args().quicksaves:
        print(json.dumps(measure(path.read_bytes())))
