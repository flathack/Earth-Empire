"""Measure the repeated bright sand pattern in the two fixed Full HD views.

Run with Python 3, NumPy and Pillow, e.g.
python3 tools/sand-contrast.py build/forest-base339-7-7 build/forest-after-7-7

Each directory holds large-edge.jpg and large-coast.jpg from the same
Mediterranean camera test (size 7, seed 7). The 256 px squares below are
centred on land, away from fog, ore, trees and water. Coastal windows overlap
because the dry strip is narrow. Do not compare different camera settings,
image resolutions, JPEG qualities or graphics presets.

A 2D Hann window reduces spectral leakage. After subtracting weighted mean
luma, measure the strongest sinusoidal pattern with a projected period of
22 to 96 px, then the strongest direction at least 25 degrees away (modulo
180 degrees). This covers the two slanted families of bright rows at these
distances and avoids counting the opposite Fourier peak twice. Zero padding
samples the spectrum at half-bin steps. Amplitudes are in 8-bit luma levels.
Report medians across windows to limit the influence of isolated stones.
Lower values indicate weaker repeated bands. Check the one-pixel difference
(detail) alongside them so an effectively blurred or flat texture is evident.
This is a fixed-view comparison, not a general image-quality score.
"""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image


CENTRES = {
    "edge": [(160, 320), (430, 320), (170, 610), (460, 610), (720, 610),
             (460, 900), (720, 900), (980, 900)],
    "coast": [(1500, 130), (1650, 130), (1780, 130), (1600, 230), (1780, 190)],
}
WINDOW = np.outer(np.hanning(256), np.hanning(256))
WEIGHT = WINDOW.sum()
FY = np.fft.fftfreq(512)[:, None]
FX = np.fft.rfftfreq(512)[None, :]
FREQ = np.hypot(FX, FY)
BAND = (FREQ >= 1 / 96) & (FREQ <= 1 / 22)


def measure(luma):
    mean = (WINDOW * luma).sum() / WEIGHT
    spectrum = np.fft.rfft2((luma - mean) * WINDOW, s=(512, 512), axes=(0, 1))
    amplitude = np.where(BAND, 2 * np.abs(spectrum) / WEIGHT, 0)
    y, x = np.unravel_index(amplitude.argmax(), amplitude.shape)
    cross = np.abs(FX * FY[y, 0] - FY * FX[0, x])
    separate = cross >= np.sin(np.deg2rad(25)) * FREQ * FREQ[y, x]
    other = np.max(amplitude, where=separate, initial=0)
    detail = sum(np.abs(np.diff(luma, axis=i)).mean() for i in (0, 1)) / 2
    return [amplitude[y, x], other, detail, mean]


def report(directory, view):
    with Image.open(directory / f"large-{view}.jpg") as image:
        if image.size != (1920, 1080) or image.mode != "RGB":
            raise ValueError(f"{image.filename} must be 1920x1080 RGB")
        rgb = np.asarray(image)
    values = []
    for x, y in CENTRES[view]:
        luma = rgb[y-128:y+128, x-128:x+128] @ [0.299, 0.587, 0.114]
        values.append(measure(luma))
    return dict(zip(("peak", "second", "detail", "luma"),
                    np.median(values, axis=0).round(3).tolist()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("directories", type=Path, nargs="+")
    parser.add_argument("--check", action="store_true", help="compare baseline and candidate")
    args = parser.parse_args()
    if args.check and len(args.directories) != 2:
        parser.error("--check requires two directories")
    reports = []
    for folder in args.directories:
        reports.append({view: report(folder, view) for view in CENTRES})
        print(json.dumps({"directory": str(folder), **reports[-1]}))
    if args.check:
        for view in CENTRES:
            old, new = (entry[view] for entry in reports)
            for key, low, high in (("peak", 0, .6), ("second", 0, .6),
                                   ("detail", .8, 1.2), ("luma", .9, 1.1)):
                if not low * old[key] <= new[key] <= high * old[key]:
                    raise SystemExit(f"{view} {key} outside expected range")
