# @effect-boxes/ui

Terminal host for Effect UI. Compose Box layouts with typed keyboard handlers
and test the same program with a headless terminal.

## Install

> **Prerelease** — `@effect-boxes/ui` is not on npm yet. The setup commands
> below will work after the first release.

In a Node.js 24 project that uses ES modules, install the host, both peer
dependencies, and the Node terminal adapter.

```sh install=ui
npm install --save-exact @effect-boxes/ui effect-boxes@0.18.2 \
  effect@4.2.2 @effect/platform-node@4.2.2
```

Import `Boxes` and `BoxesHost` from `@effect-boxes/ui`.
The same package exports `BoxesTest` from `@effect-boxes/ui/testing`.
If you only run headless tests, you can omit `@effect/platform-node`.

[Build a ticket counter](https://effect-boxes.lloydrichards.dev/tutorials/ticket-counter)
to start from an empty directory. The [Effect UI guide](https://effect-boxes.lloydrichards.dev/guides/using-effect-ui)
covers keyboard focus and the Swiss Rail demo.

The API reference covers [Boxes](https://effect-boxes.lloydrichards.dev/api/boxes),
[BoxesHost](https://effect-boxes.lloydrichards.dev/api/boxeshost),
[BoxesTest](https://effect-boxes.lloydrichards.dev/api/boxestest), and
[UI types](https://effect-boxes.lloydrichards.dev/api/ui-types).

## Count with A and submit with Q

Save this component and its host program in `counter.ts`.

```ts
import { Boxes, BoxesHost } from "@effect-boxes/ui";
import { Option, Schema } from "effect";
import { UiSchema } from "effect/ui";
import * as Box from "effect-boxes/Box";

const Msg = UiSchema.TaggedEnum({ Add: {}, Finish: {}, Ignore: {} });
const Events = UiSchema.TaggedEnum({ Submitted: { count: Schema.Finite } });
const Counter = Boxes.component({
  name: "Counter",
  model: Schema.Struct({ count: Schema.Finite }),
  message: Msg,
  events: Events,
}).make({
  init: () => ({ count: 0 }),
  update: {
    Add: ($) => $.evolve({ count: $.model.count + 1 }),
    Finish: ($) => $.emit(Events.Submitted($.model)),
    Ignore: ($) => $.evolve({}),
  },
  view: (h, model) =>
    h.row
      .focused(true)
      .on("key", ({ key }) =>
        key.name === "q" ? Msg.Finish() : key.name === "a" ? Msg.Add() : Msg.Ignore()
      )
      .children("Count ", h.box.value(Box.text(String(model.count)))),
});

const program = BoxesHost.run(Counter, () => ({}), (event) =>
  Option.some(event.count)
);
```

To run the counter in your terminal, append the following lines to `counter.ts`.

```ts
import { NodeRuntime, NodeTerminal } from "@effect/platform-node";
import { Effect } from "effect";

NodeRuntime.runMain(program.pipe(Effect.provide(NodeTerminal.layer)));
```

Run `node counter.ts`. Press **A** to add one and **Q** to quit.

To test the counter without a terminal, replace the Node adapter block with
the following code. Run `node counter.ts` again. The test prints `1`.

```ts
import { BoxesTest } from "@effect-boxes/ui/testing";
import { Effect } from "effect";

const result = await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
  const app = yield* BoxesTest.mount(program, { columns: 20, rows: 2 });
  yield* app.nextFrame;
  yield* app.press("a");
  yield* app.nextFrame;
  yield* app.press("q");
  return yield* app.join;
})));
console.log(result); // 1
```

## Preserve annotations across children

Use `Boxes.typedComponent` when a group decorator needs the annotation types
of independently keyed or interactive children. It shares the terminal host
with `Boxes.component`. For static content, you can also compose a typed
`Box.hcat` first and pass the result to `h.box.value`.

This example uses the imports from the counter. The row carries both a route
and a track. The terminal cannot paint arbitrary domain objects, so the
decorator removes those annotations and applies an ANSI style. `Box.unAnnotate`
also removes any nested styles and reactive data.

```ts
import * as Annotation from "effect-boxes/Annotation";
import * as Ansi from "effect-boxes/Ansi";

const train = Box.annotate(Box.text("IC"), Annotation.createAnnotation({ route: "IC" }));
const platform = Box.annotate(Box.text("5"), Annotation.createAnnotation({ track: 5 }));
const Done = UiSchema.TaggedEnum({ Finish: {} });
const Departure = Boxes.typedComponent({
  name: "Departure",
  model: Schema.Struct({}),
  message: Done,
  events: Done,
}).make({
  init: () => ({}),
  update: { Finish: ($) => $.emit(Done.Finish()) },
  view: (h) => {
    const row = h.row.on("key", Done.Finish())
      .children(h.box.value(train), " ", h.box.value(platform));
    type Cell = Boxes.Annotations<typeof row>; // { route: string } | { track: number }
    return row.decorate((self: Box.Box<Cell>) =>
      Box.unAnnotate(self).pipe(Box.annotate(Ansi.red))
    );
  },
});
```

- Call `.children()` before applying a decorator that reads specific annotations.
  After decorating a populated group, you can chain more decorators but cannot
  append children through the typed builder. This prevents a later child from
  invalidating an earlier callback.
- Each call tracks up to three transformations precisely. Chain calls for longer
  sequences. Padding before children preserves their types. Adding annotations
  before children, passing opaque slots or using raw props can widen the result
  to `unknown`. Use `Boxes.Annotations<typeof row>` to inspect a typed builder.
- Use `Boxes.component` when you need native builder operations such as
  `View.withContent`, or need to keep chaining after `.prop()` or `.forward()`.
  Avoid narrowing typed builders with `View.isElementBuilder` to edit their
  contents. Low-level edits can add children without updating the inferred union.

## Session contract

| Boundary | Behavior |
| --- | --- |
| Runtime | ESM on Node 24 and Bun. Storybook supplies a browser terminal. No native platform package is bundled. |
| Peers | The host uses the experimental Effect UI API. Upgrade Effect and effect-boxes together with the host using the versions in the install command. |
| Screen | The session owns the alternate screen. Direct logs and concurrent prompts can corrupt it. Start another prompt after the Effect completes and send fresh input once it is ready. Keys buffered by the previous reader may be discarded. |
| Wrapping | The host disables autowrap during the session to prevent a delayed paint from scrolling after a resize. On exit it restores the saved DEC mode where supported. Other terminals return to normal wrapping. The last cell of a stale frame may change briefly before the resized frame replaces it. |
| Size | Props receive the raw terminal size. Use enumerable string keys for size-dependent props. Effect UI ignores symbol-only changes when comparing plain records. Lay out within `Math.max(0, columns - 1)` columns and `rows` rows. The writer pads and clips to this area. |
| Input | The focused node or its nearest ancestor with a key handler receives the key. Without explicit focus the host starts at the root. Multiple focused nodes fail the session. |
| Completion | Return `Option.some(result)` for a terminal event and `Option.none()` to continue. Ctrl+C and end of input fail with `Terminal.QuitError`. A root failure surfaces as `BoxesHost.HostError`. |
| Painting | One frame can be in flight and one waiting. The newest pending view replaces earlier ones. Exit waits for the current display before restoring the screen. A blocked display can delay cleanup. |
| Tests | `nextFrame` yields positioned ANSI output. `output` retains all writes including setup and teardown. A session fails on overflow after 4,096 writes or 16,777,216 UTF-16 code units. Use short, scoped sessions. |

Keep focus IDs in the model. `Boxes.moveFocus(ids, current, 1)` advances
cyclically and `Boxes.restoreFocus(ids, saved)` falls back to the first
remaining ID. Both return `undefined` for an empty list. Handle `enter` and
`return` if the platform can send either. Configure the platform's quit
predicate if Escape should dismiss a pane. Tab stays with the browser in
Storybook. This host supports keyboard input and full-screen sessions only.

Use component initialization for startup work. The host does not run element-level `.onMount` effects.

Use `h.text.value` for separate cells because Effect UI merges adjacent raw
strings. Use `h.row`, `h.column` and `h.grid` to arrange children. Apply
padding, borders, alignment or crops with `.decorate`. A flat Stack passed
to `h.stack.value` must occupy the entire root.

For a single question keep using Prompt. To migrate a multi-pane Prompt,
keep its Box rendering functions, move input handling into component
messages, and replace the custom reader with one root subscription for
shared data. See [Swiss Rail](https://github.com/lloydrichards/effect-boxes/tree/main/apps/scratchpad/swiss-rail)
for a working example with a pinned journey and cancellable requests.
