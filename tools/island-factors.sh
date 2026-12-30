#!/usr/bin/env bash
# Keep experimental variants in private, disposable build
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
    export VARIANT="$name"
    if [[ "$mode" == check-211* ]]; then
      node "$root/tools/island-211-trace.mjs" "$mode"
    fi
    if [[ "$name" =~ ^(site-order|barracks-order|mine-order)$ ]]; then
      node -e '
        const fs = require("fs");
        const p = "crates/earth-sim/src/terrain/sites.rs";
        let s = fs.readFileSync(p, "utf8");
        const oldOpening = "[-6., -7.],\n            [6., -7.],\n            [-12., 0.],\n            [12., 0.],";
        const newOpening = "[6., -7.],\n            [-6., -7.],\n            [12., 0.],\n            [-12., 0.],";
        if (!s.includes(oldOpening)) throw Error("OPENING pattern missing");
        if (process.env.VARIANT !== "mine-order") s = s.replace(oldOpening, newOpening);
        const oldDir = "DIRECTIONS[i - OPENING.len()].map(|d| 9. * d)";
        const newDir = "DIRECTIONS[DIRECTIONS.len() - 1 - (i - OPENING.len())].map(|d| 9. * d)";
        if (!s.includes(oldDir)) throw Error("DIRECTIONS pattern missing");
        if (process.env.VARIANT !== "mine-order") s = s.replace(oldDir, newDir);
        const oldRing = "ring(i - primary, false)";
        const newRing = "ring(31 - (i - primary), false)";
        if (!s.includes(oldRing)) throw Error("camp ring pattern missing");
        if (process.env.VARIANT !== "mine-order") s = s.replace(oldRing, newRing);
        const oldMine = "for i in 0..32 {\n                let [dx, dz] = ring(i, true);";
        const newMine = "for i in (0..32).rev() {\n                let [dx, dz] = ring(i, true);";
        if (!s.includes(oldMine)) throw Error("mining ring pattern missing");
        if (process.env.VARIANT !== "barracks-order") s = s.replace(oldMine, newMine);
        if (process.env.VARIANT === "barracks-order") {
          // The stable calls the same siteFor helper. Keep its original Rust search.
          const original = fs.readFileSync(p, "utf8");
          const start = original.indexOf("impl Camp {");
          const end = original.indexOf("\n}", start);
          if (start < 0 || end < 0) throw Error("Camp implementation missing");
          s += "\n" + original.slice(start, end + 2).replace("fn sites(", "fn stable_sites(");
          fs.appendFileSync("crates/earth-sim/src/planning.rs",
            "\n#[unsafe(no_mangle)] pub extern \"C\" fn stable_sites() -> u32 { decide(Camp::stable_sites) }\n");
          const edit = (file, before, after) => {
            const code = fs.readFileSync(file, "utf8");
            if (code.split(before).length !== 2) throw Error("Expected one " + before);
            fs.writeFileSync(file, code.replace(before, after));
          };
          edit("src/bot-sites.js", "reserved,dock){", "reserved,dock,search=kernel.camp_sites){");
          edit("src/bot-sites.js", "decide(kernel.camp_sites,", "decide(search,");
          edit("src/bot.js", "siteFor(town,view)", "siteFor(town,view,null,null,kernel.stable_sites)");
        }
        fs.writeFileSync(p, s);
      '
    elif [[ "$name" =~ ^(pickup-side|wait-order)$ ]]; then
      node -e '
        const fs = require("fs");
        const p = "crates/earth-sim/src/terrain/expedition.rs";
        let s = fs.readFileSync(p, "utf8");
        const oldSide = "let side = [6., -6., 4., -4., 8., -8., 2., -2.][attempt as usize];";
        const newSide = "let side = [-6., 6., -4., 4., -8., 8., -2., 2.][attempt as usize];";
        if (!s.includes(oldSide)) throw Error("expedition side pattern missing");
        if (process.env.VARIANT !== "wait-order") s = s.replace(oldSide, newSide);
        const oldWait = "for k in [3., -3.] {";
        const newWait = "for k in [-3., 3.] {";
        if (!s.includes(oldWait)) throw Error("expedition wait pattern missing");
        s = s.replace(oldWait, newWait);
        fs.writeFileSync(p, s);
      '
    elif [ "$name" != "baseline" ]; then
      echo "Unknown variant: $name" >&2
      exit 1
    fi
    export CARGO_TARGET_DIR="$work/target"
    node tools/build-kernel.mjs
    if [[ "$mode" == check-211* ]]; then
      node tools/island-bias.mjs --seeds 211 --workers 1 --limit 36000 --out "$out"
    else
      node tools/island-bias.mjs --workers "$workers" --limit 36000 --out "$out"
    fi
  )
}

case "$mode" in
  check-211|check-211-builder)
    root="$PWD"
    revision=b2aa41e046f6c9c773f048efed06d9b9c9a63cd7
    suffix=${mode#check-211}
    for variant in baseline barracks-order site-order; do
      run_variant "$variant" "$root/build/island-211-$variant$suffix.jsonl"
    done
    ;;
  site-order|pickup-side|wait-order|barracks-order|mine-order) run_variant "$mode" "${2:-$mode.jsonl}" ;;
  all)
    run_variant site-order site-order.jsonl
    run_variant pickup-side pickup-side.jsonl
    for variant in wait-order barracks-order mine-order; do run_variant "$variant" "$variant.jsonl"; done
    ;;
  *) echo "Usage: $0 [site-order|pickup-side|wait-order|barracks-order|mine-order|check-211|check-211-builder|all] [out.jsonl]" >&2; exit 1 ;;
esac
