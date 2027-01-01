#!/usr/bin/env bash
# Install a snapshot so switching branches cannot replace the scheduled code.
set -euo pipefail
cd "$(dirname "$0")/../.."
app="$HOME/.local/share/effect-boxes-review"
units="$HOME/.config/systemd/user"
mkdir -p "$app"/{scripts/daily-review,.github/agent-memory,.claude/skills/daily-review/references} "$units"
cp scripts/daily-review/{act,bun-path,check,notify,run,sense}.sh scripts/daily-review/{history,prepare,select,session}.ts "$app/scripts/daily-review/"
cp .claude/skills/daily-review/SKILL.md "$app/.claude/skills/daily-review/"
cp .claude/skills/daily-review/references/response-template.md "$app/.claude/skills/daily-review/references/"
cp .github/agent-memory/daily-review.md "$app/.github/agent-memory/"
cp scripts/daily-review/effect-boxes-review.{service,timer} "$units/"
systemctl --user daemon-reload
systemctl --user enable --now effect-boxes-review.timer
systemctl --user list-timers effect-boxes-review.timer
