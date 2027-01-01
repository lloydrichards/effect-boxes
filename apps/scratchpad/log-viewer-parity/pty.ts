/** Run on Linux or macOS after building the packages with bun apps/scratchpad/log-viewer-parity/pty.ts. */
import { BunServices } from "@effect/platform-bun";
import { Boxes, BoxesHost } from "@effect-boxes/ui";
import { Effect, Option, Schema, Terminal } from "effect";
import { Prompt } from "effect/cli";
import { UiSchema } from "effect/ui";

const Done = UiSchema.TaggedEnum({ Finish: {} });
const Screen = Boxes.component({
  name: "Handoff",
  props: Schema.Struct({ rows: Schema.Finite }),
  model: Schema.Struct({}),
  message: Done,
  events: Done,
}).make({
  init: () => ({}),
  update: { Finish: ($) => $.emit(Done.Finish()) },
  view: (h) =>
    h.row
      .on("key", Done.Finish())
      .children(h.props.rows === 4 ? "Resized" : "Ready"),
});

const handoff = Effect.gen(function* () {
  const terminal = yield* Terminal.Terminal;

  yield* BoxesHost.run(
    Screen,
    ({ rows }) => ({ rows }),
    (event) => Option.some(event)
  );
  const answer = yield* Prompt.run(Prompt.String({ message: "Next" }));

  yield* terminal.display(`Answer=${answer}`);
});

const probe = async () => {
  const decoder = new TextDecoder();
  let output = "";
  let step = 0;
  const child = Bun.spawn([process.execPath, import.meta.path, "--child"], {
    timeout: 8_000,
    killSignal: "SIGKILL",
    terminal: {
      cols: 48,
      rows: 8,
      data(terminal, bytes) {
        output += decoder.decode(bytes, { stream: true });

        if (step === 0 && output.includes("Ready")) {
          step++;
          terminal.resize(48, 4);
        } else if (step === 1 && output.includes("Resized")) {
          step++;
          terminal.write("\r");
        } else if (step === 2 && output.includes("Next")) {
          step++;
          terminal.write("fresh\r");
        }
      },
    },
  });
  const status = await child.exited;
  child.terminal?.close();

  const restored = output.indexOf("\x1b[?1049l\x1b[?25h");
  if (
    status !== 0 ||
    restored < 0 ||
    restored > output.indexOf("Next") ||
    !output.includes("Answer=fresh")
  ) {
    throw new Error(
      `Failed UI to Prompt handoff at step ${step}, exit ${status}: ${JSON.stringify(output)}`
    );
  }
};

if (process.argv.includes("--child")) {
  await Effect.runPromise(handoff.pipe(Effect.provide(BunServices.layer)));
} else {
  await probe();
}
