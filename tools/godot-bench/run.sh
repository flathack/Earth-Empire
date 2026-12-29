#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
engine="${GODOT:-$HOME/.cache/earth-empire/Godot_v4.8-stable_linux.x86_64}"
if [[ ! -x "$engine" ]]; then
    engine="$(command -v godot4 || command -v godot || true)"
fi
[[ -n "$engine" ]] || { echo "GODOT als absoluten Pfad angeben." >&2; exit 1; }
exec "$engine" --path . --script run.gd --audio-driver Dummy --rendering-method gl_compatibility "$@"
