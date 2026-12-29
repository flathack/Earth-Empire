"""Check the local building exports without writing or copying game data."""
import csv
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "local" / "recherche"
RESOURCES = ("Nahrung", "Holz", "Stein", "Gold", "Eisen")


def read(name):
    with (ROOT / f"{name}.csv").open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream, delimiter=";"))


def kernel_rows(profile):
    # Read the actual browser module, not a second hand-maintained balance table.
    script = """
        import {kernel} from './web/kernel.js'
        const expansion = process.argv[1] === 'AoC'
        console.log(JSON.stringify(Array.from({length:8},(_,rank)=>
          Array.from({length:9},(_,field)=>kernel.fort_upgrade_field(expansion,rank,field)))))
    """
    return json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", script, profile], cwd=ROOT.parents[1]))


def upgrades(profile, standard, stats):
    expansion = profile == "AoC"
    epochs = [3, 4, 6, 8, 10, 13] + ([15] if expansion else [])
    prices = [50, 100, 150, 200, 250, 300, 100]
    links = {int(r["ID"]): r for r in read(f"{profile}/Techniklinks") if r["Typ"] == "7"}
    changes = read(f"{profile}/Typwechsel")
    combat = {r["Objekt"]: r for r in read(f"{profile}/Kampf")}
    chain = [r for r in read(f"{profile}-Upgrades")
             if r["Typcode"] == "7" and r["Zuordnungen"] == "b  Town Center | b  Capitol"
             and "tower" in r["Kennung"].lower()]
    assert [int(r["Block"]) for r in chain] == epochs
    actual = kernel_rows(profile)
    if not expansion:
        assert actual[7] == [0] * 9
    for rank, epoch in enumerate([1] + epochs):
        masonry = max(epoch, 3)
        hp, attack = stats["tower", epoch]
        tower = combat[standard["tower", epoch]]
        ticks = int(chain[rank-1]["Zeit_roh"]) // 500 if rank else 0
        assert actual[rank] == [
            epoch, stats["wall", masonry][0], stats["gate", masonry][0], hp,
            prices[rank-1] if rank else 0, ticks, attack,
            float(tower["Reichweite"]), float(tower["Sicht"]),
        ], (profile, rank, actual[rank])
    previous = ""
    for i, row in enumerate(chain):
        epoch = epochs[i]
        link = links[int(row["ID"])]
        assert link["Querverweise"] == previous and link["Name"] == row["Kennung"]
        previous = link["Schluessel"]
        assert [int(row[k]) for k in RESOURCES] == [0, 0, prices[i], 0, 0]
        assert int(row["Zeit_roh"]) == (10000 if epoch == 13 else 45000)
        transitions = [(r["Alt"], r["Neu"]) for r in changes if r["Ausloeser"] == link["Name"]]
        for kind in (["tower"] if i == 0 else ["tower", "wall", "gate"]):
            old = standard[kind, epochs[i-1] if i else 1]
            new = standard[kind, epoch]
            assert (old, new) in transitions, (profile, epoch, kind)
        tower = combat[standard["tower", epoch]]
        assert float(tower["Reichweite"]) == [4, 5, 5, 6, 7, 8, 9][i]
        assert float(tower["Sicht"]) == float(tower["Reichweite"]) + 1
        assert float(tower["Intervall_roh"]) == 4
    print(profile, len(chain), "linked fort upgrades, costs, transitions and tower ranges verified")


def check(profile):
    rows = read(f"{profile}-Bauten")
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
    objects = {}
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
            objects[key] = row["Objekt"]
            ordinary[key] = (int(row["LP"]), int(row["Angriff_roh"]))
    upgrades(profile, objects, ordinary)
    print(profile, len(gates), "linked free gate recipes,", len(ordinary), "standard stages")
    return ordinary


if __name__ == "__main__":
    base, expansion = check("EE"), check("AoC")
    assert all(value == expansion[key] for key, value in base.items())
    print("Shared standard health and raw attacks agree. Runtime timing is unverified.")
