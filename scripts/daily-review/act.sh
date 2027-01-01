#!/usr/bin/env bash
# Only operate in the isolated clone created for this measurement.
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
out=${1:?Provide the absolute measurement directory}
[[ "$PWD" == "$out/checkout" && $(git rev-parse HEAD) == "$(cat "$out/base")" ]]
[[ -z $(git status --porcelain) ]] || { echo "Unexpected changes after measurement"; exit 1; }
skill="$root/.claude/skills/daily-review"
read -r mode name current update workspace < "$out/target"
sandbox=workspace-write
if [[ "$mode" == PATCH ]]; then
  git clone --quiet --depth 1 https://github.com/Effect-TS/effect-smol.git .reference/effect
  mkdir "$out/resolution"
  bun "$root/scripts/daily-review/prepare.ts" "$out/resolution" "$name" "$current" "$update"
  bun install --frozen-lockfile > "$out/prepare.log" 2>&1
  sandbox=read-only
fi
{
  printf 'effect-boxes daily review · %s\n\n' "$(cat "$out/target")"
  cat "$skill/SKILL.md" "$skill/references/response-template.md"
  printf '\nSelected target\n'
  cat "$out/target"
  printf '\nStanding feedback\n'
  cat "$root/.github/agent-memory/daily-review.md"
  if [[ "$mode" == FAIL ]]; then
    tail -100 "$out/$name.log"
  fi
} > "$out/prompt.md"
timeout 20m codex exec --json -c 'approval_policy="never"' --sandbox "$sandbox" \
  --output-last-message "$out/review.md" - < "$out/prompt.md" 2> "$out/codex.log" |
  bun "$root/scripts/daily-review/session.ts" "$out" > "$out/session.md"
rg -q '^    codex resume ' "$out/session.md" || { echo "Missing Codex session ID"; exit 1; }
case $(head -1 "$out/review.md") in
  SKIP) exit 0 ;;
  READY) ;;
  *) echo "Missing Codex verdict"; exit 1 ;;
esac

[[ $(git rev-parse HEAD) == "$(cat "$out/base")" ]]
git add -A
git diff --cached --check
git diff --cached --name-only > "$out/files"
[[ -s "$out/files" && $(wc -l < "$out/files") -le 5 ]]
if [[ "$mode" == PATCH ]]; then
  [[ $(cat "$out/files") == bun.lock ]]
else
  while IFS= read -r path; do
    case "$path" in
      apps/docs/app/content/api/*) exit 1 ;;
      packages/effect-boxes/src/*.ts|packages/effect-boxes/tests/*.ts) ;;
      apps/docs/app/*.ts|apps/docs/app/*.tsx|apps/docs/app/*.mdx|apps/scratchpad/*.ts) ;;
      *) echo "Outside maintenance scope: $path"; exit 1 ;;
    esac
  done < "$out/files"
fi
git diff --cached --numstat | awk '{lines += $1 + $2; if ($1 == "-") exit 1} END {if (lines > 150) exit 1}'
bash "$root/scripts/daily-review/check.sh" "$out/after"
if rg -q '^FAIL' "$out/after/checks"; then exit 1; fi
git diff --exit-code --quiet
[[ -z $(git ls-files --others --exclude-standard) ]]
git diff --cached --src-prefix=a/ --dst-prefix=b/ > "$out/validated.patch"
