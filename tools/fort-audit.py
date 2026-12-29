"""Check the local building exports without writing or copying game data."""
import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "local" / "recherche"
RESOURCES = ("Nahrung", "Holz", "Stein", "Gold", "Eisen")


def check(profile):
    with (ROOT / f"{profile}-Bauten.csv").open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream, delimiter=";"))
    gates = [r for r in rows if r["Kennung"].startswith("b Gate - ")]
    walls = [r for r in rows if r["Kennung"].startswith("b Wall - ")]
    towers = [r for r in rows if r["Kennung"].startswith("b Tower - ")]
    stages = {3, 4, 6, 8, 10, 13}
    if profile == "AoC":
        stages.add(15)
    for gate in gates:
        source = [r for r in walls if r["Objekt"] == gate["Zuordnungen"]]
        assert len(source) == 1, (profile, gate["Kennung"])
        assert all(int(gate[k]) == 0 for k in RESOURCES)
        assert int(gate["Zeit_roh"]) == 10000
    ordinary = {}
    for kind, entries, stone, time in [
        ("tower", towers, 175, 150000),
        ("gate", gates, 0, 10000),
        ("wall", walls, 10, 15000),
    ]:
        standard = [r for r in entries if not r["Kennung"].endswith(("Bamboo", "Palisades"))]
        expected = stages | {1} if kind == "tower" else stages
        assert sorted(int(r["Block"]) for r in standard) == sorted(expected)
        for row in standard:
            assert int(row["Zeit_roh"]) == time
            assert [int(row[k]) for k in RESOURCES] == [0, 0, stone, 0, 0]
            key = (kind, int(row["Block"]))
            ordinary[key] = (int(row["LP"]), int(row["Angriff_roh"]))
    print(profile, len(gates), "linked free gate recipes,", len(ordinary), "standard stages")
    return ordinary


if __name__ == "__main__":
    base, expansion = check("EE"), check("AoC")
    assert all(value == expansion[key] for key, value in base.items())
    print("Shared standard health and raw attacks agree. Runtime timing is unverified.")
