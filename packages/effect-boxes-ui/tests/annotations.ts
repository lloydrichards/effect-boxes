// Compile-only contract checks. This file is included by tsc and never executed.
import { type Mount, View } from "effect/ui";
import * as Ansi from "effect-boxes/Ansi";
import * as Box from "effect-boxes/Box";
import type { Stack } from "effect-boxes/Layout";
import { expectTypeOf } from "vitest";
import type * as Boxes from "../src/Boxes.js";
import type { Snapshot } from "../src/index.js";

type Route = { readonly route: string };
type Frame = Snapshot<Route>;

expectTypeOf<Frame["content"]>().toEqualTypeOf<Box.Box<Route> | Stack<Route>>();
expectTypeOf<Frame>().toExtend<Snapshot>();
expectTypeOf<Stack<number>>().not.toExtend<Frame["content"]>();

type Platform = { readonly track: number };
type Mixed = Route | Platform;
type Msg = "Next";
declare const h: View.WithTags<Msg, object, Boxes.TypedElements>;
declare const train: Box.Box<Route>;
declare const platform: Box.Box<Platform>;
declare const stack: Stack<Route>;
declare const hidden: View.Outlet;
declare const external: View.Child<Msg, "api">;
declare const mount: Mount.Issued<Msg, "env", unknown, never>;
declare const busy: boolean;
declare const routeOnly: (self: Box.Box<Route>) => Box.Box<Route>;

const route = h.box.value(train).key("train").focused(true);
const track = h.box.value(platform);
// Choose the value before chaining methods with a typed receiver.
const detail = h.box.value(busy ? train : platform).key("detail");
expectTypeOf<Boxes.Annotations<typeof detail>>().toEqualTypeOf<Mixed>();
const group = h.row.children(route, " ", track);
const decorated = group
  .decorate((self) => {
    expectTypeOf(self).toEqualTypeOf<Box.Box<Mixed>>();
    return Box.pad(self, 1);
  })
  .decorate(Box.annotate(Ansi.red));
const nested = h.grid
  .options({ cols: 2, colWidth: 4 })
  .children(h.column.flex(12, [1]).children(decorated), h.text.value("text"));
nested.decorate((self) => {
  expectTypeOf(self).toEqualTypeOf<Box.Box<Mixed | Ansi.AnsiStyle>>();
  return self;
});
const dynamic = h.row
  .children([route, busy && track, null, undefined])
  .children("x");
dynamic.decorate((self) => {
  expectTypeOf(self).toEqualTypeOf<Box.Box<Mixed>>();
  return self;
});
h.column.children(route).decorate(routeOnly);
h.row
  .children(route)
  .decorate(Box.pad(1), Box.annotate(Ansi.red))
  .decorate((self) => {
    expectTypeOf(self).toEqualTypeOf<Box.Box<Route | Ansi.AnsiStyle>>();
    return self;
  });
h.row.decorate(Box.pad(1), Box.border()).children(route).decorate(routeOnly);
h.row.children(route, hidden).decorate((self) => {
  expectTypeOf(self).toEqualTypeOf<Box.Box<unknown>>();
  return self;
});
// The host does not run mounts. Only the full native API accepts them.
expectTypeOf<"onMount">().not.toExtend<keyof typeof route>();
expectTypeOf<"onMount">().not.toExtend<keyof typeof group>();
declare const second: View.Child<Msg, "env">;
const req = h.row
  .children(external, route)
  .children(second)
  .decorate(Box.pad(1));
expectTypeOf<View.Requirements<typeof req>>().toEqualTypeOf<"api" | "env">();
const typedStack = h.stack.value(stack);
expectTypeOf<Boxes.Annotations<typeof typedStack>>().toEqualTypeOf<Route>();
// @ts-expect-error -- A route-only transform cannot handle platform annotations.
group.decorate(routeOnly);
// @ts-expect-error -- Future children could carry other annotations.
h.row.decorate(routeOnly);
// @ts-expect-error -- Decoration after children closes the group.
h.row.children(route).decorate(routeOnly).children(track);
// @ts-expect-error -- The slot may contain arbitrary annotations.
h.row.children(route, hidden).decorate(routeOnly);
// @ts-expect-error -- Changing a raw property makes the annotation opaque.
h.row.children(route.prop("value", {})).decorate(routeOnly);
// @ts-expect-error -- Forwarding may replace a leaf.
h.row.children(route.forward(() => track)).decorate(routeOnly);
// @ts-expect-error -- Event keys remain checked.
group.on("click", "Next");
// Grid and line settings remain distinct after content and decoration.
expectTypeOf<"flex">().not.toExtend<keyof typeof h.grid>();
expectTypeOf<"options">().not.toExtend<keyof typeof group>();
const grid = h.grid
  .children(route)
  .decorate(routeOnly)
  .options({ cols: 1, colWidth: 5 });
expectTypeOf<Boxes.Annotations<typeof grid>>().toEqualTypeOf<Route>();
expectTypeOf<"flex">().not.toExtend<keyof typeof grid>();
const appendable = h.row.children(route);
const narrowed = appendable.decorate(routeOnly);
// @ts-expect-error -- A typed callback cannot be rebound to another group.
narrowed.decorate.call(h.row.children(track), routeOnly);
h.row.children(route.key.call(h.box.value(train), "train")).decorate(routeOnly);
// @ts-expect-error -- Rebinding a leaf would disguise a platform as a route.
route.key.call(track, "train");
// @ts-expect-error -- Setting a value requires a compatible input builder.
route.value.call(track, train);
// @ts-expect-error -- Changing focus must not reopen a decorated group.
appendable.focused.call(narrowed, true);
// @ts-expect-error -- Layout settings must preserve the receiver's annotations.
appendable.flex.call(h.row.children(track), 8, [1]);
// @ts-expect-error -- Grid settings must preserve the receiver's annotations.
grid.options.call(h.grid.children(track), { cols: 1, colWidth: 5 });
// @ts-expect-error -- A key cannot erase the services required by children.
h.row.children(hidden).key.call(h.row.children(external), "lost");
expectTypeOf(narrowed).not.toExtend<typeof appendable>();
// @ts-expect-error -- A second operation also sees the mixed union.
group.decorate(Box.pad(1), routeOnly);
// @ts-expect-error -- A new ANSI annotation makes a route-only callback unsafe.
h.row.children(route).decorate(Box.annotate(Ansi.red)).decorate(routeOnly);

const opaque = h.row.decorate(Box.annotate(Ansi.red)).children(route);
expectTypeOf<Boxes.Annotations<typeof opaque>>().toEqualTypeOf<unknown>();
const clean = group.decorate(Box.unAnnotate);
expectTypeOf<Boxes.Annotations<typeof clean>>().toEqualTypeOf<never>();
const text = h.row.children("IC", false, undefined, h.text.value("5"));
expectTypeOf<Boxes.Annotations<typeof text>>().toEqualTypeOf<never>();
const extended = h.column.children(route).children(track);
expectTypeOf<Boxes.Annotations<typeof extended>>().toEqualTypeOf<Mixed>();

// Standard builders keep the complete Effect UI API, including late children.
declare const native: View.WithTags<Msg, object, Boxes.Elements>;
const mounted = native.row.onMount(mount).children(external);
expectTypeOf<View.Requirements<typeof mounted>>().toEqualTypeOf<
  "api" | "env"
>();
const line = native.row.children(native.box.value(train));
line.decorate(Box.pad(1)).children("later");
native.row.prop("custom", 4).children(line);
native.row.forward((node) => native.column.children(node)).children(line);
View.build(line, []);
View.withContent(line, ["IC"]);
// @ts-expect-error -- Raw appends would bypass the typed decoration boundary.
View.withContent(narrowed, [track]);
