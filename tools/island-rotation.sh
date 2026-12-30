#!/usr/bin/env bash
# Keep the experimental generator in a private, disposable build directory.
# Never replace the game's module or produce saves for use outside this study.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
revision=9fd10ed6887b241358b4527f55b1164530d6b7e6
mkdir -p build
work=$(mktemp -d "$PWD/build/rotation218.XXXXXXXX")
echo "Study directory $work"
git archive "$revision" Cargo.toml Cargo.lock crates rust-toolchain.toml package.json web src \
  tools/build-kernel.mjs tools/island-bias.mjs tools/island-bias-lib.mjs |tar -x -C "$work"
cd "$work"
source_file=crates/earth-sim/src/terrain/resources.rs
test "$(grep -Fc '(rotation + seat as u32) % 4' "$source_file")" = 1
sed -i 's/(rotation + seat as u32) % 4/(rotation + 2 * seat as u32) % 4/' "$source_file"
export CARGO_TARGET_DIR="$work/target"
node tools/build-kernel.mjs
node tools/island-bias.mjs --workers "${WORKERS:-6}" --limit 36000 --out rotated.jsonl
