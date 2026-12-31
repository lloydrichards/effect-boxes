import { Boxes, BoxesHost } from "@effect-boxes/ui";
import { BoxesTest } from "@effect-boxes/ui/testing";
import { Effect, Option, Schema } from "effect";
import { UiSchema } from "effect/ui";
import * as Annotation from "effect-boxes/Annotation";
import * as Ansi from "effect-boxes/Ansi";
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
        key.name === "q"
          ? Msg.Finish()
          : key.name === "a"
            ? Msg.Add()
            : Msg.Ignore()
      )
      .children("Count ", h.box.value(Box.text(String(model.count)))),
});

const program = BoxesHost.run(
  Counter,
  () => ({}),
  (event) => Option.some(event.count)
);

await Effect.runPromise(
  Effect.gen(function* () {
    const app = yield* BoxesTest.mount(program, { columns: 20, rows: 2 });
    if (!(yield* app.nextFrame).includes("Count 0"))
      throw new Error("initial count");
    yield* app.press("a");
    if (!(yield* app.nextFrame).includes("Count 1"))
      throw new Error("increment");
    yield* app.press("q");
    const result: number = yield* app.join;
    if (result !== 1) throw new Error("submitted count");
    if (!(yield* app.output).at(-1)?.includes("\x1b[?1049l"))
      throw new Error("screen cleanup");
  }).pipe(Effect.scoped, Effect.timeout("5 seconds"))
);

const train = Box.annotate(
  Box.text("IC"),
  Annotation.createAnnotation({ route: "IC" })
);
const platform = Box.annotate(
  Box.text("5"),
  Annotation.createAnnotation({ track: 5 })
);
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
    h.row
      .on("key", Done.Finish())
      .children(h.box.value(train), " ", h.box.value(platform))
      .decorate((self) => {
        const row: Box.Box<{ route: string } | { track: number }> = self;
        return Box.unAnnotate(row).pipe(Box.annotate(Ansi.red));
      }),
});

const departure = BoxesHost.run(
  Departure,
  () => ({}),
  (event) => Option.some(event._tag)
);
await Effect.runPromise(
  Effect.gen(function* () {
    const app = yield* BoxesTest.mount(departure, { columns: 20, rows: 2 });
    if (!(yield* app.nextFrame).includes("IC 5")) throw new Error("typed row");
    yield* app.press("q");
    const result: "Finish" = yield* app.join;
    if (!Object.is(result, "Finish")) throw new Error("typed event");
  }).pipe(Effect.scoped, Effect.timeout("5 seconds"))
);
