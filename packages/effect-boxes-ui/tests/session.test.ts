import {
  Array,
  Cause,
  Deferred,
  Effect,
  Exit,
  Fiber,
  Option,
  Predicate,
  Queue,
  Schema,
  String as Str,
} from "effect";
import { badArgument } from "effect/PlatformError";
import * as Terminal from "effect/Terminal";
import { TestTerminal } from "effect/testing";
import { UiSchema } from "effect/ui";
import { expect, it } from "vitest";
import { Boxes, BoxesHost } from "../src/index.js";
import { BoxesTest } from "../src/testing.js";
import { delayed } from "./delayed.js";

const Msg = UiSchema.TaggedEnum({ Up: {}, Resize: {}, Done: {}, Fail: {} });
const Events = UiSchema.TaggedEnum({
  Changed: {},
  Submitted: { count: Schema.Finite },
});
const submitted = (event: typeof Events.Type) =>
  Predicate.isTagged(event, "Submitted")
    ? Option.some(event.count)
    : Option.none();

const Counter = Boxes.component({
  name: "Counter",
  props: Schema.Struct({ columns: Schema.Finite }),
  model: Schema.Struct({ count: Schema.Finite, resized: Schema.Boolean }),
  message: Msg,
  events: Events,
}).make({
  init: () => ({ count: 0, resized: false }),
  onPropsChange: () => Msg.Resize(),
  update: {
    Up: ($) => $.evolve({ count: $.model.count + 1 }).emit(Events.Changed()),
    Resize: ($) => $.evolve({ resized: true }),
    Done: ($) => $.emit(Events.Submitted({ count: $.model.count })),
    Fail: () => {
      throw new Error("failed update");
    },
  },
  view: (h, model) =>
    h.column
      .on("key", ({ key }) => {
        if (key.name === "q") return Msg.Done();
        if (key.name === "x") return Msg.Fail();
        return Msg.Up();
      })
      .children(
        h.row.children(String(model.count)),
        h.row.children(String(h.props.columns) + (model.resized ? "+" : ""))
      ),
});
const session = BoxesHost.run(
  Counter,
  (size) => ({ columns: size.columns }),
  submitted
);
const size = { columns: 6, rows: 2 };
const enter = "\x1b[?1049h\x1b[?25l\x1b[?7s\x1b[?7l\x1b[2J\x1b[H";
const leave = "\x1b[?7h\x1b[?7r\x1b[?1049l\x1b[?25h";

it("resizes a live model, ignores nonterminal emits and never paints the closing commit", () =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const app = yield* BoxesTest.mount(session, size);
        const screen = Effect.map(app.nextFrame, (frame) =>
          frame
            .split(/\x1b\[\d+;1H/)
            .slice(1)
            .map((row) => row.replace("\x1b[K", "").trimEnd())
        );
        expect(yield* screen).toEqual(["0", "6"]);
        yield* app.press("up");
        expect(yield* screen).toEqual(["1", "6"]);
        yield* app.resize({ columns: 4, rows: 2 });
        expect(yield* screen).toEqual(["1", "4+"]);
        yield* app.resize({ columns: 4, rows: 1 });
        expect(yield* screen).toEqual(["1"]);
        yield* app.press("q");
        expect(yield* app.join).toBe(1);
        const output = yield* app.output;
        expect(output[0]).toBe(enter);
        expect(output).toHaveLength(6);
        expect(output.at(-1)).toBe(leave);
      })
    )
  ));

it("accepts the first result during init before starting a reader", () =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const Early = Boxes.component({
          name: "Early",
          model: Schema.Struct({}),
          message: Msg,
          events: Events,
        }).make({
          init: ($) =>
            $.set({}).emit(
              Events.Submitted({ count: 1 }),
              Events.Submitted({ count: 2 })
            ),
          update: ($) => $.model,
          view: (h) => h.row.children("done"),
        });
        const app = yield* BoxesTest.mount(
          BoxesHost.run(Early, () => ({}), submitted),
          size
        );
        expect(yield* app.join).toBe(1);
        expect(yield* app.output).toEqual([enter, leave]);
      })
    )
  ));

it.each([
  ["crash", "HostError"],
  ["eof", "QuitError"],
  ["quit", "QuitError"],
  ["stop", "interrupted"],
])("restores the terminal after %s", (action, expected) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const app = yield* BoxesTest.mount(session, size);
      yield* app.nextFrame;

      switch (action) {
        case "crash":
          yield* app.press("x");
          break;
        case "eof":
          yield* app.endInput;
          break;
        case "quit":
          yield* app.press("c", { ctrl: true });
          break;
        case "stop":
          yield* app.stop;
          break;
      }

      const exit = yield* Effect.exit(app.join);
      const reason = Exit.hasInterrupts(exit)
        ? "interrupted"
        : Option.map(Exit.findErrorOption(exit), (error) => error._tag).pipe(
            Option.getOrUndefined
          );

      expect(reason).toBe(expected);
      expect(yield* app.output).toEqual([enter, expect.any(String), leave]);
    }).pipe(Effect.scoped, Effect.timeout("2 seconds"))
  )
);

it("finishes a pending entry before restoring on interruption", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const gate = yield* delayed;

      const app = yield* Effect.forkChild(
        session.pipe(Effect.provideService(Terminal.Terminal, gate.terminal))
      );

      yield* gate.started;
      app.interruptUnsafe();
      yield* gate.release;
      expect(Exit.hasInterrupts(yield* Fiber.await(app))).toBe(true);
      expect(yield* gate.output).toEqual([enter, leave]);
    }).pipe(Effect.timeout("2 seconds"))
  ));

it("retains both active paint and cleanup failures", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const base = yield* TestTerminal.make({ open: true });
      const paint = badArgument({ module: "Terminal", method: "paint" });
      const cleanup = badArgument({ module: "Terminal", method: "restore" });
      const terminal = {
        ...base,
        display: (text: string) =>
          text === enter
            ? base.display(text)
            : Effect.fail(text === leave ? cleanup : paint),
      };
      const exit = yield* Effect.exit(
        session.pipe(Effect.provideService(Terminal.Terminal, terminal))
      );
      const cause = Option.getOrElse(Exit.getCause(exit), () => Cause.empty);
      expect(
        Array.map(
          Array.filter(cause.reasons, Cause.isFailReason),
          (r) => r.error
        )
      ).toEqual([paint, cleanup]);
    })
  ));

it.each(["emit", "interrupt"])("surfaces a paint failure after %s", (mode) =>
  Effect.runPromise(
    Effect.gen(function* () {
      const gate = yield* delayed;
      const base = yield* TestTerminal.make({ open: true });
      const readerClosed = yield* Deferred.make<void>();
      const failure = badArgument({ module: "Terminal", method: "late paint" });
      const terminal = {
        ...base,
        readInput: base.readInput.pipe(
          Effect.tap(() =>
            Effect.addFinalizer(() => Deferred.succeed(readerClosed, undefined))
          )
        ),
        display: (text: string) =>
          Str.startsWith(text, "\x1b[1;1H")
            ? gate.terminal
                .display(text)
                .pipe(Effect.andThen(Effect.fail(failure)))
            : base.display(text),
      };
      const app = yield* Effect.forkChild(
        session.pipe(Effect.provideService(Terminal.Terminal, terminal))
      );
      yield* gate.started;
      if (mode === "emit") yield* base.inputKey("q");
      else yield* Effect.forkChild(Fiber.interrupt(app));
      yield* Deferred.await(readerClosed);
      expect(yield* base.output).toEqual([enter]);
      yield* gate.release;
      const exit = yield* Fiber.await(app);
      const cause = Option.getOrElse(Exit.getCause(exit), () => Cause.empty);
      expect(
        Array.map(
          Array.filter(cause.reasons, Cause.isFailReason),
          (r) => r.error
        )
      ).toEqual([failure]);
      expect(yield* base.output).toEqual([enter, leave]);
    })
  )
);

it.each(["join", "stop"])(
  "runs mounted finalizers before %s returns",
  (action) =>
    Effect.runPromise(
      Effect.gen(function* () {
        const ready = yield* Deferred.make<void>();

        const program = Effect.gen(function* () {
          const terminal = yield* Terminal.Terminal;

          yield* Effect.addFinalizer(() =>
            terminal.display("cleanup").pipe(Effect.orDie)
          );
          yield* Deferred.succeed(ready, undefined);

          if (action === "stop") return yield* Effect.never;
        });

        const app = yield* BoxesTest.mount(program, size);

        yield* Deferred.await(ready);
        yield* action === "stop" ? app.stop : app.join;
        expect(yield* app.output).toEqual(["cleanup"]);
      }).pipe(Effect.scoped, Effect.timeout("2 seconds"))
    )
);

it("reports mounted finalizer defects through join inside the caller's scope", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const program = Effect.addFinalizer(() => Effect.die("cleanup failed"));
      const app = yield* BoxesTest.mount(program, size);
      const exit = yield* Effect.exit(app.join);

      expect(Exit.isFailure(exit) && Cause.pretty(exit.cause)).toContain(
        "cleanup failed"
      );
    }).pipe(Effect.scoped, Effect.timeout("2 seconds"))
  ));

it("seeds, updates and releases size subscriptions independently", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const ready = yield* Deferred.make<Terminal.Terminal>();

      const program = Effect.gen(function* () {
        yield* Deferred.succeed(ready, yield* Terminal.Terminal);

        return yield* Effect.never;
      });

      const app = yield* BoxesTest.mount(program, size);
      const terminal = yield* Deferred.await(ready);

      const first = yield* terminal.size;
      const next = { columns: 7, rows: 3 };

      const second = yield* Effect.scoped(
        Effect.gen(function* () {
          const sizes = yield* terminal.size;

          expect(yield* Queue.poll(first)).toEqual(Option.some(size));
          expect(yield* Queue.poll(sizes)).toEqual(Option.some(size));

          yield* app.resize({ columns: 8, rows: 4 });
          yield* app.resize(next);
          expect(yield* Queue.poll(first)).toEqual(Option.some(next));
          expect(yield* Queue.poll(sizes)).toEqual(Option.some(next));

          return sizes;
        })
      );

      const latest = yield* Effect.scoped(
        Effect.flatMap(terminal.size, Queue.take)
      );

      expect(latest).toEqual(next);
      yield* app.resize(size);
      expect(Exit.hasInterrupts(yield* Effect.exit(Queue.take(second)))).toBe(
        true
      );
      expect(yield* Queue.poll(first)).toEqual(Option.some(size));
    }).pipe(Effect.scoped, Effect.timeout("2 seconds"))
  ));

it("drops the pending view before a slow reader releases the terminal", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const gate = yield* delayed;
      const base = yield* TestTerminal.make({ open: true });
      const closing = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const terminal = {
        ...base,
        readInput: base.readInput.pipe(
          Effect.tap(() =>
            Effect.addFinalizer(() =>
              Deferred.succeed(closing, undefined).pipe(
                Effect.andThen(Deferred.await(release))
              )
            )
          )
        ),
        display: (text: string) =>
          Str.startsWith(text, "\x1b[1;1H")
            ? gate.terminal.display(text)
            : base.display(text),
      };
      const app = yield* Effect.forkChild(
        session.pipe(Effect.provideService(Terminal.Terminal, terminal))
      );
      yield* gate.started;
      yield* base.inputKey("up");
      yield* base.inputKey("q");
      yield* Deferred.await(closing);
      yield* gate.release;
      yield* Effect.yieldNow;
      yield* Deferred.succeed(release, undefined);
      expect(yield* Fiber.join(app)).toBe(1);
      expect(yield* gate.output).toHaveLength(1);
      expect(yield* base.output).toEqual([enter, leave]);
    })
  ));

it("drains only host frames after completion, regardless of raw ANSI output", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const spoof = "\x1b[1;1Hunrelated";
      const displayed = yield* Deferred.make<void>();
      const program = Effect.gen(function* () {
        const terminal = yield* Terminal.Terminal;

        yield* terminal.display(spoof);
        yield* terminal.display("");
        return yield* session.pipe(
          Effect.provideService(Terminal.Terminal, {
            ...terminal,
            display: (text) =>
              text === enter || text === leave
                ? terminal.display(text)
                : terminal.display(spoof).pipe(
                    Effect.andThen(terminal.display(text)),
                    Effect.tap(() => Deferred.succeed(displayed, undefined))
                  ),
          })
        );
      });
      const app = yield* BoxesTest.mount(program, size);

      yield* Deferred.await(displayed);
      yield* app.press("q");
      expect(yield* app.join).toBe(0);

      const frame = yield* app.nextFrame;

      expect(frame).toContain("0    ");
      expect(Cause.isDone(yield* Effect.flip(app.nextFrame))).toBe(true);
      expect(yield* app.output).toEqual([
        spoof,
        "",
        enter,
        spoof,
        frame,
        leave,
      ]);
    }).pipe(Effect.scoped, Effect.timeout("2 seconds"))
  ));

it("routes Enter to the new focus after an ignored key and a resize", () =>
  Effect.runPromise(
    Effect.gen(function* () {
      const Pick = UiSchema.TaggedEnum({ Choose: { width: Schema.Finite } });
      const App = Boxes.component({
        name: "ResponsiveFocus",
        props: Schema.Struct({ width: Schema.Finite }),
        model: Schema.Boolean,
        message: Pick,
        events: Pick,
      }).make({
        init: () => false,
        update: { Choose: ($, { width }) => $.emit(Pick.Choose({ width })) },
        view: (h) =>
          h.row.children(
            ...Array.map([6, 9], (width) =>
              h.text
                .value(String(width))
                .focused(h.props.width === width)
                .on("key", ({ key }) =>
                  key.name === "enter" ? Pick.Choose({ width }) : undefined
                )
            )
          ),
      });
      const run = BoxesHost.run(
        App,
        ({ columns }) => ({ width: columns }),
        ({ width }) => Option.some(width)
      );
      const app = yield* BoxesTest.mount(run, size);
      yield* app.nextFrame;

      yield* app.press("a");
      yield* app.resize({ columns: 9, rows: 2 });
      yield* app.press("enter");

      expect(yield* app.join).toBe(9);
    }).pipe(Effect.scoped, Effect.timeout("2 seconds"))
  ));
