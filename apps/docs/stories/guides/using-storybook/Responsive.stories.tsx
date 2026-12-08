import { terminalFor } from "@effect-boxes/storybook/test";
import { Effect, Queue, Terminal } from "effect";
import * as Box from "effect-boxes/Box";
import preview from "../../../.storybook/preview";

const dashboard = Effect.gen(function* () {
  const terminal = yield* Terminal.Terminal;
  const changes = yield* terminal.size;
  const jobs = [Box.text("Build: passed"), Box.text("Tests: running")];
  while (true) {
    const { columns, rows } = yield* Queue.take(changes);
    const layout =
      columns >= 60 ? Box.hsep(jobs, 2, Box.top) : Box.vcat(jobs, Box.left);
    const lines = [
      `${columns} × ${rows}`,
      ...Box.renderPlainSync(layout).split("\n"),
    ];
    yield* terminal.display(
      `\x1b[2J\x1b[H${lines.slice(0, rows).join("\r\n")}`
    );
  }
});

const meta = preview.meta({
  title: "Guides/Building with Storybook/Responsive terminal",
});

export const JobStatus = meta.story({
  render: () => dashboard,
  parameters: {
    layout: "centered",
    terminal: {
      label: "Job status",
      rows: 24,
      instructions:
        "Choose a mobile viewport or resize the canvas. Below 60 columns, the jobs stack.",
    },
  },
  play: async (context) => {
    const terminal = await terminalFor(context);
    await terminal.resize({ columns: 80, rows: 12 });
    await terminal.expectRows(["80 × 12", "Build: passed  Tests: running"]);
    await terminal.resize({ columns: 32, rows: 6 });
    await terminal.expectRows(["32 × 6", "Build: passed", "Tests: running"]);
    await terminal.resize("canvas");
  },
});
