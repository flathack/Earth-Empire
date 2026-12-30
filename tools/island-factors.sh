#!/usr/bin/env bash
# Keep both experimental single-factor variants in private, disposable build
# directories. Never replace the game's kernel or produce saves outside #218.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
revision=9fd10ed6887b241358b4527f55b1164530d6b7e6
mode="${1:-all}"
workers="${WORKERS:-6}"
mkdir -p build

run_variant() {
  local name="$1"
  local out="$2"
  local work
  work=$(mktemp -d "$PWD/build/factors218-${name}.XXXXXXXX")
  echo "Study directory ($name) $work"
  git archive "$revision" Cargo.toml Cargo.lock crates rust-toolchain.toml package.json web src \
    tools/build-kernel.mjs tools/island-bias.mjs tools/island-bias-lib.mjs | tar -x -C "$work"
  (
    cd "$work"
    if [ "$name" = "site-order" ]; then
      node -e '
        const fs = require("fs");
        const p = "crates/earth-sim/src/terrain/sites.rs";
        let s = fs.readFileSync(p, "utf8");
        const oldOpening = "[-6., -7.],\n            [6., -7.],\n            [-12., 0.],\n            [12., 0.],";
        const newOpening = "[6., -7.],\n            [-6., -7.],\n            [12., 0.],\n            [-12., 0.],";
        if (!s.includes(oldOpening)) throw Error("OPENING pattern missing");
        s = s.replace(oldOpening, newOpening);
        const oldDir = "DIRECTIONS[i - OPENING.len()].map(|d| 9. * d)";
        const newDir = "DIRECTIONS[DIRECTIONS.len() - 1 - (i - OPENING.len())].map(|d| 9. * d)";
        if (!s.includes(oldDir)) throw Error("DIRECTIONS pattern missing");
        s = s.replace(oldDir, newDir);
        const oldRing = "ring(i - primary, false)";
        const newRing = "ring(31 - (i - primary), false)";
        if (!s.includes(oldRing)) throw Error("camp ring pattern missing");
        s = s.replace(oldRing, newRing);
        const oldMine = "for i in 0..32 {\n                let [dx, dz] = ring(i, true);";
        const newMine = "for i in (0..32).rev() {\n                let [dx, dz] = ring(i, true);";
        if (!s.includes(oldMine)) throw Error("mining ring pattern missing");
        s = s.replace(oldMine, newMine);
        fs.writeFileSync(p, s);
      '
    elif [ "$name" = "pickup-side" ]; then
      node -e '
        const fs = require("fs");
        const p = "crates/earth-sim/src/terrain/expedition.rs";
        let s = fs.readFileSync(p, "utf8");
        const oldSide = "let side = [6., -6., 4., -4., 8., -8., 2., -2.][attempt as usize];";
        const newSide = "let side = [-6., 6., -4., 4., -8., 8., -2., 2.][attempt as usize];";
        if (!s.includes(oldSide)) throw Error("expedition side pattern missing");
        s = s.replace(oldSide, newSide);
        const oldWait = "for k in [3., -3.] {";
        const newWait = "for k in [-3., 3.] {";
        if (!s.includes(oldWait)) throw Error("expedition wait pattern missing");
        s = s.replace(oldWait, newWait);
        fs.writeFileSync(p, s);
      '
    else
      echo "Unknown variant: $name" >&2
      exit 1
    fi
    export CARGO_TARGET_DIR="$work/target"
    node tools/build-kernel.mjs
    node tools/island-bias.mjs --workers "$workers" --limit 36000 --out "$out"
  )
}

case "$mode" in
  site-order) run_variant site-order "${2:-site-order.jsonl}" ;;
  pickup-side) run_variant pickup-side "${2:-pickup-side.jsonl}" ;;
  all)
    run_variant site-order site-order.jsonl
    run_variant pickup-side pickup-side.jsonl
    ;;
  *) echo "Usage: $0 [site-order|pickup-side|all] [out.jsonl]" >&2; exit 1 ;;
esac
