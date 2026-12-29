#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
node --input-type=module -e 'import {prepare} from "./tools/assets/source.mjs"; await prepare()'
blender --background --factory-startup --python-exit-code 1 --python tools/assets/export.py
(
  cd tools/assets
  cargo fmt --check
  cargo clippy --locked --all-targets -- -D warnings
  cargo clippy --locked --target wasm32-unknown-unknown -- -D warnings
  cargo test --locked
  cargo build --locked --release --target wasm32-unknown-unknown
  wasm-bindgen --target web --out-dir ../../build/assets target/wasm32-unknown-unknown/release/earth_assets.wasm
)
node tools/assets/test.mjs
