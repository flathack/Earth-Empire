#!/usr/bin/env bash
# Run after building the WASM benchmark and starting the Docker game.
set -euo pipefail
cd "$(dirname "$0")/../.."
export GPU_ICD="${GPU_ICD:-/usr/share/vulkan/icd.d/radeon_icd.json}" NO_COMPOSITOR=1
export RIVER_PROFILE=1
unset QUICK
out="${RIVER_OUT:-build/river-radeon}"
mkdir -p "$out"
# Do not leave an old matrix available after an interrupted run.
for h in 900 720; do
  rm -f -- "$out/$h.json" "$out/$h"-{gl,gpu}-{1,2}/frames.jsonl
done
for height in 900 720; do
  prefix="$out/$height"
  for pass in 1 2; do
    for api in gl gpu; do
      run="$prefix-$api-$pass"
      RIVER_OUT="$run" RIVER_HEIGHT=$height node tools/bench/river.mjs "$api" 2>&1 | tee "$run.log"
    done
  done
  node tools/bench/river-report.mjs "$prefix" >"$prefix.json"
  node --input-type=module - "$prefix.json" <<'JS'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {hardware,runs,below30}=JSON.parse(readFileSync(process.argv[2]))
assert.match(hardware.gl.device,/AMD|Radeon/i)
assert.ok(runs.every(r=>r.gl.passes?.main.visible>0))
assert.deepEqual(below30,[])
JS
done
