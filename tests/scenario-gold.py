"""Private scenario audit tests with synthetic terrain, no game installation."""
from pathlib import Path
import runpy
import struct
import unittest

import dclimplode

measure = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'tools/audit-scenario-gold.py'))['measure']


def sample(version=231, width=60, height=15, elevation=-1.25):
    terrain = bytearray(96416)
    struct.pack_into('<III', terrain, 0, width, height, 17)
    struct.pack_into('<fB', terrain, len(terrain)-21, elevation, 43)
    encoder = dclimplode.compressobj()
    compressed = encoder.compress(bytes(terrain)) + encoder.flush()
    block = struct.pack('<4sII', b'PK01', len(terrain), 0) + compressed
    return struct.pack('<IIIII', len(block)+16, 0, version, 4, len(block)) + block


class ScenarioTest(unittest.TestCase):
    def test_quicksave_with_stale_tail(self):
        for version, profile in [(231, 'EE'), (250, 'AoC')]:
            self.assertEqual(measure(sample(version) + sample()), dict(
                profile=profile, width=60, height=15, minimum=-1.25,
                maximum=0, negative=1, samples=2026))

    def test_invalid_quicksaves(self):
        for data in [b'', sample()[:-1], sample(999), sample(width=15),
                     sample(elevation=float('nan')), sample().replace(b'PK01', b'none')]:
            with self.assertRaises(ValueError):
                measure(data)


if __name__ == '__main__':
    unittest.main()
