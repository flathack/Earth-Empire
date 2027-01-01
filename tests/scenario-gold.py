"""Private scenario audit tests with synthetic terrain, no game installation."""
from pathlib import Path
import runpy
import struct
import unittest

import dclimplode

audit = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'tools/audit-scenario-gold.py'))
measure, spacing = audit['measure'], audit['spacing']


def sample(version=231, width=60, height=15, elevation=-1.25):
    terrain = bytearray(96416)
    struct.pack_into('<III', terrain, 0, width, height, 17)
    struct.pack_into('<fB', terrain, len(terrain)-21, elevation, 43)
    encoder = dclimplode.compressobj()
    compressed = encoder.compress(bytes(terrain)) + encoder.flush()
    block = struct.pack('<4sII', b'PK01', len(terrain), 0) + compressed
    return struct.pack('<IIIII', len(block)+16, 0, version, 4, len(block)) + block


def capital(owner, x, z, hp=5000):
    record = bytearray(202)
    struct.pack_into('<IIBBii', record, 0, 1, 41, 1, 1, x-1, z-1)
    record[21] = owner
    struct.pack_into('<f', record, 81, x)
    struct.pack_into('<f', record, 97, z)
    struct.pack_into('<I', record, 198, hp)
    return bytes(record)


def duel(records, version=231):
    encoder = dclimplode.compressobj()
    compressed = encoder.compress(records) + encoder.flush()
    block = struct.pack('<4sII', b'PK01', len(records), 0) + compressed
    data = sample(version)[4:] + struct.pack('<III', version, 5, len(block)) + block
    return struct.pack('<I', len(data)) + data


class ScenarioTest(unittest.TestCase):
    def test_quicksave_with_stale_tail(self):
        for version, profile in [(231, 'EE'), (250, 'AoC')]:
            self.assertEqual(measure(sample(version) + sample()), dict(
                profile=profile, width=60, height=15, minimum=-1.25,
                maximum=0, negative=1, samples=2026))

    def test_capitals(self):
        pair = capital(2, 9, 12) + capital(1, 3, 4)
        for version in [231, 250]:
            data = duel(pair + capital(1, 5, 6, hp=10), version)
            self.assertEqual(spacing(data)['capital_pitches'], 5)
        for data in [sample(), duel(pair + pair), duel(capital(1, 1, 1)*2),
                     duel(pair[:-1]), duel(pair)[:-1]]:
            with self.assertRaises(ValueError):
                spacing(data)

    def test_invalid_quicksaves(self):
        for data in [b'', sample()[:-1], sample(999), sample(width=15),
                     sample(elevation=float('nan')), sample().replace(b'PK01', b'none')]:
            with self.assertRaises(ValueError):
                measure(data)


if __name__ == '__main__':
    unittest.main()
