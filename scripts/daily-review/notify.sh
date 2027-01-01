#!/usr/bin/env bash
# Queue a single Desktop chat turn for an already validated local patch.
set -euo pipefail
umask 077
out=${1:?Provide the absolute run directory}
state=$(dirname "$out")
[[ -s "$state/alert-thread" ]] || exit 0
thread=$(cat "$state/alert-thread")
[[ "$thread" =~ ^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$ ]]

exec 8>"$out/alert.lock"
flock 8
[[ ! -e "$out/alert-queued" ]] || exit 0
[[ -s "$out/session.md" && -s "$out/review.md" && -s "$out/validated.patch" ]]
cmp -s "$out/validated.patch" "$state/pending/validated.patch"
cmp -s "$out/base" "$state/pending/base"
[[ $(cat "$state/pending/checks") == $'PASS docs:check\nPASS build\nPASS lint\nPASS test\nPASS type-check' ]]

title=${2:-$(cat "$out/target")}
[[ "$title" =~ ^[A-Za-z0-9@./_:+\ -]+$ ]] || title="effect-boxes"
message="Automatic effect-boxes alert. Reply only with the Markdown below. Do not use tools or change files.

**Patch ready for review** · $title

All five checks passed. [Review session]($out/session.md) · [Patch]($out/validated.patch) · [Review notes]($out/review.md)"

timeout 30s codex queue --thread "$thread" --resume --message "$message" > "$out/alert.log" 2>&1
touch "$out/alert-queued"
# The CLI can accept a message even if it cannot wake the destination chat.
if rg -qi 'warn(ing)?|failed to resume' "$out/alert.log"; then
  echo "Alert queued with a warning. Check $out/alert.log."
else
  echo "Patch alert queued in Codex Desktop."
fi
