"""Read only private records and stream them to the native Rust audit."""
from pathlib import Path
import argparse
import struct
import subprocess
import dclimplode


def records(path, names):
    result = {}
    with path.open('rb') as archive:
        magic, version, _, length = struct.unpack('<4sIII', archive.read(16))
        if (magic, version) != (b'rass', 1) or length > 16_000_000:
            raise ValueError('unsupported archive')
        while archive.tell() < 16 + length:
            n, = struct.unpack('<I', archive.read(4))
            if not 0 < n <= 4096:
                raise ValueError('invalid entry length')
            name = archive.read(n).removesuffix(b'\0')
            start, end, size = struct.unpack('<III', archive.read(12))
            if name not in names:
                continue
            if name in result or start + size != end + 1 or not 12 <= size <= 2_000_000:
                raise ValueError('invalid or duplicate audit record')
            offset = archive.tell()
            archive.seek(start)
            tag, expected, _ = struct.unpack('<4sII', archive.read(12))
            if tag != b'PK01' or not 0 < expected <= 2_000_000:
                raise ValueError('unsupported record')
            data = dclimplode.decompressobj().decompress(archive.read(size - 12))
            if len(data) != expected:
                raise ValueError('incomplete record')
            result[name] = data
            archive.seek(offset)
        if archive.tell() != 16 + length or len(result) != len(names):
            raise ValueError('incomplete archive directory')
    return [result[name] for name in names]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('installation', type=Path)
    root = parser.parse_args().installation
    tables = [br'db\dbevents.dat', br'db\dbeffects.dat',
              br'db\dbobjects.dat', br'db\dbunitset.dat', br'db\dbtechtree.dat']
    parts = records(root / 'Empire Earth/Data/data.ssa', tables + [br'db\converteroutput.log'])
    parts += records(root / 'Empire Earth - The Art of Conquest/Data/data.ssa', tables)
    manifest = Path(__file__).resolve().parent / 'rules/Cargo.toml'
    # Compare against the same approved projection used by the CI tests.
    parts.insert(0, subprocess.check_output(['node', 'tools/catalogue.mjs'],
                                            cwd=manifest.parents[2]))
    payload = b''.join(struct.pack('<I', len(part)) + part for part in parts)
    subprocess.run(['cargo', 'run', '--quiet', '--locked', '--manifest-path', manifest,
                    '--', '--audit-gold'], input=payload, check=True)


if __name__ == '__main__':
    main()
