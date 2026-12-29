#!/usr/bin/env bash
# Linux, Wayland. Set AMD_PCI and AMD_DRM to the local integrated GPU.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p output
for run in a b; do
  for gpu in nvidia amd; do
    for engine in chromium firefox godot; do
      (
        export BENCH_LABEL="rust-$run" BENCH_GPU="$gpu" NO_COMPOSITOR=1
        export GPU_ICD="${NVIDIA_ICD:-/usr/share/vulkan/icd.d/nvidia_icd.json}"
        if [ "$gpu" = amd ]; then
          export GPU_ICD="${AMD_ICD:-/usr/share/vulkan/icd.d/radeon_icd.json}"
          if [ "$engine" != chromium ]; then
            export DRI_PRIME="${AMD_PCI:-pci-0000_16_00_0}" MOZ_DRM_DEVICE="${AMD_DRM:-/dev/dri/renderD129}"
            export __EGL_VENDOR_LIBRARY_FILENAMES=/usr/share/glvnd/egl_vendor.d/50_mesa.json
            export __GLX_VENDOR_LIBRARY_NAME=mesa
          fi
        fi
        export VK_DRIVER_FILES="$GPU_ICD"
        if [ "$engine" = godot ]; then
          stem="output/rust-$run-godot-$gpu"
          BENCH_PNG="$PWD/$stem.png" bash ../godot-bench/run.sh --display-driver wayland >"$stem.log"
          grep '^{' "$stem.log" >"$stem.json"
        else
          # Each engine is launched separately. Keep negative capability probes
          # in the report, never substitute WebGL for an unavailable WebGPU run.
          export BENCH_BROWSER="$engine"
          node run.js hardware wgpu-gl,three-gl,babylon-gl
          node run.js hardware wgpu-gpu,three-gpu,babylon-gpu || {
            if [ "$engine" != firefox ]; then exit 1; fi
            for renderer in wgpu three babylon; do
              stem="output/rust-$run-firefox-hardware-$(basename "$GPU_ICD" .json)-$renderer-gpu"
              if [ -f "$stem.error.json" ]; then
                grep -q 'No WebGPU adapter' "$stem.error.json" || exit 1
              else
                test -f "$stem.json"
              fi
            done
          }
        fi
      )
    done
  done
done
