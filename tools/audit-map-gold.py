"""Summarise numeric map parameters from a local Gold installation, without running RMVs."""
import argparse
import json
import re
from collections import defaultdict
from pathlib import Path

PROFILES = {"EE": "Empire Earth", "AoC": "Empire Earth - The Art of Conquest"}
LANDSCAPES = ("Continental", "Mediterranean", "Highlands", "Plains", "Large Islands",
              "Small Islands", "Tournament Islands")
SIZES = ("Tiny", "Small", "Medium", "Large", "Huge", "Gigantic")
SCALARS = ("MinIntElevation", "MaxIntElevation", "ElevationScale", "PercentLand",
           "WaterBorder", "PlayerPercentFlat", "PlayerLandClumps")
RESOURCES = ("Berry", "Gold", "Steel", "Stone", "Fish")
NUMBER = r"-?(?:\d+(?:\.\d*)?|\.\d+)"
BLOCK = re.compile(r"^\s*#(?:if|elif)\s+Is(\d+)Players\b", re.M | re.I)
DEFINE = re.compile(r"^\s*#define\s*\(\s*k(\w+)\s*,\s*(.+?)\s*\)\s*$", re.M | re.I)


def require(ok, message):
    if not ok:
        raise ValueError(message)


def numbers(value, field):
    if re.fullmatch(NUMBER, value):
        return [float(value)]
    interval = re.fullmatch(rf"Between\(\s*({NUMBER})\s*,\s*({NUMBER})\s*\)", value, re.I)
    require(interval, f"Unexpected expression for {field}")
    return list(map(float, interval.groups()))


def bindings(top):
    result = {}
    for key in SCALARS:
        fields = re.findall(rf"^\s*{key}\s+(\S+)\s*$", top, re.M | re.I)
        require(len(fields) == 1, f"Expected one binding for {key}")
        result[key] = fields[0]
    for resource in RESOURCES:
        fields = re.findall(rf"^\s*ResourcePerPlayer\s*\(\s*{resource}\s*,\s*(\w+)\s*\)",
                            top, re.M | re.I)
        if not fields and resource == "Fish" and result["PercentLand"] == "1.0":
            # Inland main scripts omit the fish setting entirely.
            continue
        require(len(fields) == 1, f"Unexpected resource binding for {resource}")
        result[resource] = fields[0]
    return result


def profile(directory):
    sources = {}
    records = {}

    def read(name):
        raw = (directory / (name + ".rmv")).read_bytes()
        sources[name] = raw
        return re.sub(r"//[^\n]*", "", raw.decode("latin1").replace("\r", ""))

    climate = read("Common/Map Climate")
    chances = re.findall(r"^\s*#(?:if|elif)\s+PERCENT\((\d+)\)", climate, re.M | re.I)
    zones = re.findall(r"^\s*#define\s*\(k(\w+)Map\s*,\s*1\)", climate, re.M | re.I)
    require(len(chances) == 2 and zones == ["Grass", "Winter", "Desert"],
            "Unexpected climate branches")
    for kind in LANDSCAPES:
        top = read(kind)
        includes = [s.replace("\\", "/") for s in re.findall(r'^\s*#include\s+"([^"]+)"', top, re.M)]
        require("Common/Map Climate" in includes, f"{kind} has no climate include")
        fields = bindings(top)
        for size in SIZES:
            path = f"{kind}/{kind} {size}"
            require(path in includes, f"Missing include {path}")
            parts = BLOCK.split(read(path))
            require([int(i) for i in parts[1::2] if 2 <= int(i) <= 8] == list(range(2, 9)),
                    f"Unexpected player branches for {path}")
            for seat, section in zip(parts[1::2], parts[2::2]):
                if not 2 <= int(seat) <= 8:
                    continue
                # Preserve all conditional alternatives as bounds. This is not a script interpreter.
                values = defaultdict(list)
                for name, value in DEFINE.findall(parts[0] + "\n" + section):
                    values["k" + name].append(value)
                row = {}
                for key, binding in fields.items():
                    choices = values[binding] if binding.startswith("k") else [binding]
                    require(choices, f"{path}, {seat} seats, no {key} value")
                    samples = [v for expr in choices for v in numbers(expr, key)]
                    row[key] = [min(samples), max(samples)]
                records[kind, size, int(seat)] = row
    summary = {}
    for kind in LANDSCAPES:
        rows = [r for (land, _, _), r in records.items() if land == kind]
        summary[kind] = {k: [min(r[k][0] for r in rows), max(r[k][1] for r in rows)]
                         for k in rows[0]}
    borders = {}
    for size in SIZES:
        values = [v for seat in range(2, 9)
                  for v in records["Tournament Islands", size, seat]["WaterBorder"]]
        borders[size] = [min(values), max(values)]
    return sources, records, {
        "cases": len(records),
        "climateChecksPercent": list(map(int, chances)),
        "ranges": summary,
        "tournamentWaterBorder": borders,
        "unequalMetalCases": sum(row["Gold"] != row["Steel"] for row in records.values()),
    }


def audit(root):
    report = {}
    readings = {}
    for label, folder in PROFILES.items():
        raw, cases, report[label] = profile(root / folder / "Data" / "Random Map Scripts")
        readings[label] = raw, cases
    files, first = readings["EE"]
    other, second = readings["AoC"]
    report["filesCompared"] = len(files)
    report["differentFiles"] = [name for name in files if files[name] != other[name]]
    report["differentBounds"] = [
        {"landscape": key[0], "size": key[1], "seats": key[2], "field": field,
         "EE": first[key].get(field), "AoC": second[key].get(field)}
        for key in first for field in sorted(first[key].keys() | second[key].keys())
        if first[key].get(field) != second[key].get(field)
    ]
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("installation", type=Path, help="Local folder containing both game profiles")
    args = parser.parse_args()
    try:
        print(json.dumps(audit(args.installation), indent=2))
    except (OSError, ValueError) as error:
        parser.error(str(error))
