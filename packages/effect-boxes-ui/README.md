# @effect-boxes/ui

Terminal host for Effect UI. Compose Box layouts with typed keyboard handlers
and test the same program with a headless terminal.

Install alongside `effect@4.2.2` and `effect-boxes@0.18.2`. The ESM package
exports `Boxes` and `BoxesHost`. Import `BoxesTest` from `@effect-boxes/ui/testing`.
Your application supplies the terminal service.

## Count with A and submit with Q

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

Provide a terminal at the application boundary. For example, with
`@effect/platform-node@4.2.2` installed, append the following lines.

```ts
import { NodeRuntime, NodeTerminal } from "@effect/platform-node";
import { Effect } from "effect";

NodeRuntime.runMain(program.pipe(Effect.provide(NodeTerminal.layer)));
```

To drive the counter without a TTY, append this block instead.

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
  view: (h) =>
    h.row.on("key", Done.Finish())
      .children(h.box.value(train), " ", h.box.value(platform))
      .decorate((self) => {
        const row: Box.Box<{ route: string } | { track: number }> = self;
        return Box.unAnnotate(row).pipe(Box.annotate(Ansi.red));
      }),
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
| Runtime | ESM on Node 24 and Bun 1.4.4. Storybook supplies a browser terminal. No native platform package is bundled. |
| Peers | Effect 4.2.2 exposes the experimental UI API. This release pins it and effect-boxes 0.18.2 to the tested versions. |
| Screen | The session owns the alternate screen. Direct logs and concurrent prompts can corrupt it. Start another prompt after the Effect completes and send fresh input once it is ready. Keys buffered by the previous reader may be discarded. |
| Wrapping | The host disables autowrap during the session to prevent a delayed paint from scrolling after a resize. On exit it restores the saved DEC mode where supported. Other terminals return to normal wrapping. The last cell of a stale frame may change briefly before the resized frame replaces it. |
| Size | Props receive the raw terminal size. Use enumerable string keys for size-dependent props. Effect UI 4.2.2 ignores symbol-only changes when comparing plain records. Lay out within `Math.max(0, columns - 1)` columns and `rows` rows. The writer pads and clips to this area. |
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
