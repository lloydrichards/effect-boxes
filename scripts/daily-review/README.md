# Daily review

Keep the monorepo checks green and reduce dependency drift one local patch at a
time. A user timer starts at 08:00 Europe/Zurich and catches up after downtime.
Each run checks out a fresh copy of GitHub main. The working branch, index and
uncommitted changes in the developer's checkout stay untouched.

1. **Measure** available workspace updates and run the five core checks from PR
   validation. Keep the full update table, including larger upgrades.
2. **Select** the first failing check, otherwise one stable patch within the
   manifest range, otherwise a concrete code, test or docs gap. Prefer isolated
   development tools over shared dependencies. Report network or setup errors
   separately. A pending patch pauses new fixes while measurements continue.
3. **Act** using the signed-in Codex CLI and the daily-review skill. Bun prepares
   a selected dependency update for inspection. Codex can decline a target.
   Save a local patch only after scope checks, frozen install, docs, build,
   lint, tests and type checking pass. There is no push or automatic merge.
4. **Review** the patch against its recorded base. New commits, generated API
   pages, registry changes and flaky checks can invalidate earlier findings.
   Keep existing PR validation as the regression gate, including the extra
   Storybook browser checks on main. Put durable feedback in
   `.github/agent-memory/daily-review.md`.

## Local setup

On Linux with a systemd user session, Git, Bun, Node, ripgrep and a signed-in
Codex CLI, run these commands from the repo root. The service uses the user's
mise shims or standard local binaries and resolves the Bun version from main.
The machine needs network access. Runs consume the signed-in account's usage.

```bash
bash scripts/daily-review/install.sh
systemctl --user list-timers effect-boxes-review.timer
systemctl --user start effect-boxes-review.service
```

The installer copies the scripts, skill and feedback to
`~/.local/share/effect-boxes-review`. Reinstall after editing them. The scheduled
code stays the same across branch switches. Pause scheduling with
`systemctl --user disable --now effect-boxes-review.timer`. For a one-time run
from source, use `bash scripts/daily-review/run.sh`.

## Desktop patch alerts

The timer queues one short Codex turn in the configured chat after a new
validated patch enters `pending/`. The alert links to that run's saved
session, patch and notes. Waiting, skipped and failed runs stay silent.
Banner delivery depends on Desktop's turn-completion and OS notification
settings.

To configure or change the destination, put the dedicated chat's UUID on one
line in `~/.local/state/effect-boxes-review/alert-thread` on the same host and
Codex account. Rename the file to disable alerts. This setting survives
reinstallation. The CLI needs `codex queue --resume` and a running Codex daemon.

If the chat doesn't receive an alert, check the run's `alert.log`. A queued
message can wait for the chat to reopen. The `alert-queued` marker prevents
duplicates. If queueing failed before that marker was written, retry with
`bash scripts/daily-review/notify.sh /absolute/path/to/run.directory` while
the same patch is still pending. The patch stays available if delivery fails.

## Open the history in Codex Desktop

Open `~/.local/state/effect-boxes-review/history.md` in the remote home-lab
project. The same file updates when a run starts, enters review or finishes.
Each entry shows Zurich time, the main commit, the selected target and links
to available check logs, reports and patches. When a patch is pending, the
timer still measures main and records why it skipped Codex.

For agent runs, open **Codex session** to see the messages, commands and exit
codes. Use the `codex resume` command at the top in a home-lab terminal to
continue the saved conversation. It starts read-only in the retained run
directory because the temporary checkout is removed. Codex keeps the full
session in the signed-in user's history. CLI sessions can be hidden from the
default Desktop chat list. This timer runs independently of Desktop Scheduled.

The run files stay private on the host and can contain commands and project
details. The runner keeps them until you remove them. Refresh the index after
archiving a patch or removing old runs with the following command.

```bash
bun scripts/daily-review/history.ts "${XDG_STATE_HOME:-$HOME/.local/state}/effect-boxes-review"
```

## Review a result

Read `~/.local/state/effect-boxes-review/latest.md` for the last measurement and
update list. With a custom `XDG_STATE_HOME`, look under that directory instead.
A successful change appears in `pending/` with its base commit, Codex review and
post-change check results. Use a clean checkout at that commit to inspect it.

```bash
state="${XDG_STATE_HOME:-$HOME/.local/state}/effect-boxes-review"
cat "$state/pending/base" "$state/pending/review.md" "$state/pending/checks"
git apply --stat "$state/pending/validated.patch"
git apply --check "$state/pending/validated.patch"
```

Apply it with `git apply "$state/pending/validated.patch"` if desired. After
accepting or declining it, free the slot with
`mv "$state/pending" "$state/reviewed-$(date +%s)"`. A declined target may
recur. Record recurring exclusions in the feedback file before reinstalling.
The existing PR workflow still handles browser tests when you submit a change.

## Run the steps independently

Use a fresh directory for each measurement. The last command invokes Codex
and stages changes only inside the disposable clone. It leaves the checkout
in place for inspection. The scheduled runner removes its own checkout on exit.

```bash
scripts="$PWD/scripts/daily-review"
out=$(mktemp -d)
git clone --depth 10 --branch main https://github.com/lloydrichards/effect-boxes.git "$out/checkout"
cd "$out/checkout"
git remote remove origin
source "$scripts/bun-path.sh"
bash "$scripts/sense.sh" "$out"
bun "$scripts/select.ts" "$out" > "$out/target"
cat "$out/target"
bash "$scripts/act.sh" "$out"
```

Only a stable in-range patch with a single candidate workspace and no additional
package metadata or dependencies in Bun's lockfile is eligible. The runner
resolves it in isolation and replaces its one lock entry. Other fixes may touch
up to five authored library source, test, docs or scratchpad files and at most
150 added and deleted lines combined. Check the controller with
`bun run --cwd packages/effect-boxes test tests/daily-review.test.ts`.
