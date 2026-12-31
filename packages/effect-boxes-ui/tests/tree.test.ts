import { Effect, Option, Schema, type Scope } from "effect";
import type * as Terminal from "effect/Terminal";
import { Renderer as UI, UiSchema } from "effect/ui";
import * as Box from "effect-boxes/Box";
import { Layer, Stack } from "effect-boxes/Layout";
import * as Renderer from "effect-boxes/Renderer";
import { describe, expect, it } from "vitest";
import * as Boxes from "../src/Boxes.js";
import { makeTree } from "../src/internal/tree.js";
import type { Content } from "../src/Types.js";

const key = (name: string): Terminal.UserInput => ({
  input: Option.none(),
  key: { name, ctrl: false, shift: false, meta: false },
});

const messages = UiSchema.TaggedEnum({ Set: { phase: Schema.Finite } });
const define = Boxes.component({
  name: "List",
  model: Schema.Struct({ phase: Schema.Finite }),
  message: messages,
});

const List = define.make({
  init: () => ({ phase: 0 }),
  update: { Set: ($, { phase }) => $.evolve({ phase }) },
  view: (h, { phase }) => {
    const a = h.row
      .key("a")
      .focused(phase < 2)
      .on("key", (input) =>
        input.key.name === "a" ? messages.Set({ phase: phase + 1 }) : undefined
      )
      .children("A", String(phase));
    const b = h.row
      .key("b")
      .on("key", messages.Set({ phase: 3 }))
      .children(h.box.value(Box.text("界")).focused(phase === 2));
    const rows = [[a, b], [b, a], [b]];
    return h.column
      .on("key", messages.Set({ phase: 4 }))
      .children(rows[phase] ?? [a]);
  },
});

const capture = () => {
  const frames: Array<Content> = [];
  const failures: Array<unknown> = [];
  const tree = makeTree(
    (content) => frames.push(content),
    (error) => failures.push(error)
  );
  const run = <A, E>(
    self: Effect.Effect<A, E, UI.Renderer | Boxes.Host | Scope.Scope>
  ) =>
    Effect.runPromise(
      self.pipe(
        Effect.scoped,
        Effect.provide(UI.layer(tree.host)),
        Effect.provideService(Boxes.Host, {})
      )
    );
  const lines = () =>
    Effect.runPromise(
      Effect.forEach(frames, (frame) =>
        Renderer.frame(frame, { preserveWhitespace: true }).pipe(
          Effect.map((result) => result.lines)
        )
      ).pipe(Effect.provide(Renderer.PlainRendererLive))
    );
  return { ...tree, frames, failures, run, lines };
};

describe("Boxes tree", () => {
  it("moves keyed nodes, replaces handlers, and dispatches once to the nearest current handler", async () => {
    const tree = capture();
    await tree.run(
      Effect.gen(function* () {
        const root = yield* UI.mount(List, {}, tree.container);
        tree.key(key("x"));
        yield* Effect.yieldNow;
        expect(root.model()?.phase).toBe(0);
        tree.key(key("a"));
        yield* Effect.yieldNow;
        tree.key(key("a"));
        yield* Effect.yieldNow;
        tree.key(key("b"));
        yield* Effect.yieldNow;
        tree.key(key("r"));
        yield* Effect.yieldNow;
        expect(root.model()?.phase).toBe(4);
      })
    );
    tree.key(key("r"));
    expect(tree.failures).toEqual([]);
    expect(await tree.lines()).toEqual([
      ["A0", "界"],
      ["界", "A1"],
      ["界"],
      ["A3"],
      ["A4"],
    ]);
  });

  it("shares space on both axes when finite flex factors overflow their sum", async () => {
    const factors = [Number.MAX_VALUE, Number.MAX_VALUE];
    const Layout = define.make({
      init: () => ({ phase: 0 }),
      update: { Set: ($) => $.evolve({ phase: 1 }) },
      view: (h) =>
        h.column.children(
          h.row.flex(8, factors).children(h.text.value("A"), h.text.value("B")),
          h.column
            .flex(4, factors)
            .children(h.text.value("C"), h.text.value("D")),
          h.row
            .flex(5, [1e-20, ...factors])
            .children(h.text.value("E"), h.text.value("F"), h.text.value("G"))
        ),
    });
    const tree = capture();
    await tree.run(UI.mount(Layout, {}, tree.container));
    expect(tree.failures).toEqual([]);
    expect(await tree.lines()).toEqual([
      ["A   B   ", "C       ", "        ", "D       ", "        ", "EF G    "],
    ]);
  });

  it("passes a flat Stack to Renderer and rejects nesting it under a column", async () => {
    const layers = Stack.make(
      [Layer.make(Box.text("ABC")), Layer.make(Box.text(" x"), { x: 1 })],
      { width: 3, height: 1 }
    );
    const StackView = define.make({
      init: () => ({ phase: 0 }),
      update: { Set: ($) => $.evolve({ phase: 1 }) },
      view: (h, { phase }) =>
        phase === 0
          ? h.stack.value(layers).on("key", messages.Set({ phase: 1 }))
          : h.column.children(h.stack.value(layers)),
    });
    const tree = capture();
    await tree.run(
      Effect.gen(function* () {
        yield* UI.mount(StackView, {}, tree.container);
        tree.key(key("a"));
        yield* Effect.yieldNow;
      })
    );
    expect(tree.failures).toEqual([new Error("A Stack must be the sole root")]);
    expect(await tree.lines()).toEqual([["A x"]]);
  });

  it("rejects two focused elements before offering a frame", async () => {
    const Duplicate = define.make({
      init: () => ({ phase: 0 }),
      update: { Set: ($) => $.evolve({ phase: 1 }) },
      view: (h) =>
        h.column.focused(true).children(h.row.focused(true).children("x")),
    });
    const tree = capture();
    await tree.run(UI.mount(Duplicate, {}, tree.container));
    expect(tree.failures).toEqual([new Error("Multiple keyboard targets")]);
    expect(tree.frames).toHaveLength(0);
  });
});
