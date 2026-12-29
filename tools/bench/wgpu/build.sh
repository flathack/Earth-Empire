#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
cargo build --locked --release --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir ../output/wasm target/wasm32-unknown-unknown/release/earth_bench.wasm
