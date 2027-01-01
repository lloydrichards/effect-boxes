#!/usr/bin/env bash
# Run from the root of a disposable checkout. Build regenerates API pages.
set -euo pipefail
out=${1:?Provide a directory for check results}
mkdir -p "$out"
: > "$out/checks"
bun install --frozen-lockfile > "$out/install.log" 2>&1
for check in docs:check build lint test type-check; do
  if bun run "$check" > "$out/$check.log" 2>&1; then
    echo "PASS $check"
  else
    echo "FAIL $check"
  fi | tee -a "$out/checks"
done
