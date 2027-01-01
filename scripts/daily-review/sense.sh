#!/usr/bin/env bash
set -euo pipefail
out=${1:?Provide a directory for the measurements}
mkdir -p "$out"
git rev-parse HEAD > "$out/base"
NO_COLOR=1 bun outdated --recursive --no-cache > "$out/updates.txt" 2> "$out/registry.log"
bash "$(dirname "$0")/check.sh" "$out"
