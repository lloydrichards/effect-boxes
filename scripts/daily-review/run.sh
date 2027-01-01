#!/usr/bin/env bash
# Run a single daily review. All writable working files belong to this run.
set -euo pipefail
umask 077
scripts=$(cd "$(dirname "$0")" && pwd)
state="${XDG_STATE_HOME:-$HOME/.local/state}/effect-boxes-review"
mkdir -p "$state"
exec 9>"$state/lock"
flock -n 9 || exit 0
out=$(mktemp -d "$state/run.XXXXXXXX")
report="$state/latest.md"
status="Running checks"

update_history() {
  echo "$status" > "$out/status"
  bun "$scripts/history.ts" "$state"
}

finish() {
  result=$?
  cd "$state"
  if (( result != 0 )); then
    status="Failed"
    echo "Review incomplete. Inspect the service journal and $out." >> "$report"
  fi
  rm -rf -- "$out/checkout"
  cp "$report" "$out/report.md"
  update_history
}
trap finish EXIT

TZ=Europe/Zurich date -Iseconds > "$out/started"
echo "# effect-boxes review · $(cat "$out/started")" > "$report"
printf '\n[Run history](<%s/history.md>)\n\n' "$state" >> "$report"
echo "Logs in $out" >> "$report"
update_history
git clone --quiet --single-branch --branch main --depth 10 \
  https://github.com/lloydrichards/effect-boxes.git "$out/checkout"
cd "$out/checkout"
git remote remove origin
source "$scripts/bun-path.sh"
bash "$scripts/sense.sh" "$out"
bun "$scripts/select.ts" "$out" > "$out/target"
{
  printf '\nBase commit %s\n\n' "$(cat "$out/base")"
  sed 's/^/- /' "$out/checks"
  printf '\nSelected target is `%s`.\n\n' "$(cat "$out/target")"
  printf 'All workspace updates, including larger upgrades, are in [updates.txt](%s/updates.txt).\n\n' "$out"
} >> "$report"

if [[ -e "$state/pending" ]]; then
  status="Waiting for review"
  echo "Pending review in $state/pending. No new patch prepared." >> "$report"
  exit 0
fi

status="Preparing review"
update_history
bash "$scripts/act.sh" "$out"
printf '[Codex session](<%s/session.md>)\n\n' "$out" >> "$report"
cat "$out/review.md" >> "$report"
if [[ -s "$out/validated.patch" ]]; then
  mkdir "$out/pending"
  cp "$out"/{base,review.md,session.md,validated.patch} "$out/pending/"
  cp "$out/after/checks" "$out/pending/"
  mv -T "$out/pending" "$state/pending"
  printf '\n\nAll five checks passed after the change. [Review patch](%s/pending/validated.patch)\n' "$state" >> "$report"
  status="Patch ready"
  if ! bash "$scripts/notify.sh" "$out" >> "$report"; then
    echo "Patch saved, but the Desktop alert failed. Inspect $out/alert.log and the service journal." >> "$report"
  fi
else
  status="Skipped by Codex"
fi
