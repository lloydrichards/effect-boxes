/**
 * [Install `@effect-boxes/ui`](/guides/using-effect-ui#install-the-terminal-host)
 *
 * `import { Boxes } from "@effect-boxes/ui"`
 *
 * The `view` function receives the terminal builders as `h`.
 * Both component factories use the same [terminal host](/api/boxeshost).
 * [Build a ticket counter](/tutorials/ticket-counter) uses the standard builders.
 * [Style a typed layout](/guides/typed-layouts) uses the typed builders.
 *
 * ## Layout builders
 *
 * ### h.row and h.column
 *
 * `h.row` places children side by side and aligns their top edges.
 * `h.column` stacks children and aligns their left edges.
 * Each call to `.children(...inputs)` appends to the existing children.
 * Arrays expand in order. The view skips `false`, `null`, and `undefined`.
 *
 * With the same two children, the direction changes the output.
 *
 * ```text
 * h.row             h.column
 * [IC 81][Track 5]  [IC 81]
 *                   [Track 5]
 * ```
 *
 * ### h.text, h.box, and h.stack
 *
 * | Builder | Input and behavior |
 * | --- | --- |
 * | `h.text.value(text)` | One text cell, even for an empty string. Effect UI joins adjacent raw strings. |
 * | `h.box.value(box)` | An existing Box with its annotations and layout. |
 * | `h.stack.value(stack)` | A flat [Stack](/api/layout) as the sole root. Nesting a Stack fails the session. |
 *
 * ### flex
 *
 * `.flex(size, factors, options?)` distributes columns in a row or lines in a column.
 * `size` and `options.gap` count whole cells and cannot be negative.
 * Each factor corresponds to one child. Zero or a missing factor keeps the child's intrinsic size.
 * Positive factors share the remaining space. Factors must be finite and nonnegative.
 *
 * ### h.grid
 *
 * `h.grid.options({ cols, colWidth, gap })` arranges children in a grid.
 * `cols` is a positive integer up to one million. `colWidth` and the optional
 * gap values are nonnegative integers.
 * A grid without options fails the session.
 *
 * ### decorate
 *
 * `.decorate(...transforms)` applies Box transforms in order after layout.
 * For example, `.decorate(Box.pad(1), Box.border())` places the padding inside the border.
 * The standard builder accepts transforms that handle `Box<unknown>`.
 *
 * The typed builder collects the union of the child annotations.
 * After `.children(...)`, the first decoration closes the group to further children.
 * Each call infers up to three successive transforms. Longer lists fall back to `unknown`.
 * Chained calls preserve the intermediate types.
 *
 * ## Keyboard input
 *
 * ### key and focused
 *
 * `.key(id)` identifies a sibling across updates. `.focused(true)` selects the keyboard target.
 * A key alone does not set focus. Two focused elements fail the session.
 *
 * ### on
 *
 * `.on("key", handler)` accepts a message or a function of `Terminal.UserInput`.
 * The focused element or its nearest ancestor with a handler receives each key.
 * Without focus, the root receives the key. The handler can return `undefined` to ignore it.
 */
import { Array as Arr, Context, Predicate } from "effect";
import type * as Pipeable from "effect/Pipeable";
import type * as Terminal from "effect/Terminal";
import { Component, type Renderer, View } from "effect/ui";
import * as Box from "effect-boxes/Box";
import type { Flex, Grid, Stack } from "effect-boxes/Layout";
import {
  Decoration,
  FlexLayout,
  GridLayout,
  Value,
} from "./internal/layout.js";

/** Identifies the terminal host required by components using this vocabulary.
 * @category models
 */
export class Host extends Context.Service<Host, Record<string, never>>()(
  "@effect-boxes/ui/Host"
) {}

type Events = { readonly key: Terminal.UserInput };
type Transform = (self: Box.Box<unknown>) => Box.Box<unknown>;

class Leaf<
  Msg,
  A extends string | Box.Box<unknown> | Stack<unknown>,
  R = never,
> extends View.ElementBuilder<Msg, R, Events> {
  declare readonly "~With"?: NativeLeaf<Msg, A, R | this["~Add"]>;

  /** Embeds a distinct text cell, a Box or, at the root only, a flat Stack.
   * @example `h.box.value(Box.text("status"))`
   * @category constructors
   */
  value(self: A): this {
    return this.prop(
      "value",
      new Value(Predicate.isString(self) ? Box.text(self) : self)
    );
  }

  /** Selects this leaf as the keyboard target while the model requests it.
   * @example `h.box.focused(true)`
   * @category combinators
   */
  focused(self: boolean): this {
    return this.prop("focused", self);
  }
}

class Group<Msg, R = never> extends View.ContainerBuilder<Msg, R, Events> {
  declare readonly "~With"?: Group<Msg, R | this["~Add"]>;

  /** Selects this container as the keyboard target while the model requests it.
   * @example `h.column.focused(true)`
   * @category combinators
   */
  focused(self: boolean): this {
    return this.prop("focused", self);
  }

  /** Applies core Box transformations in order after arranging the children.
   * @example `h.row.decorate(Box.pad(1), Box.border()).children("title")`
   * @category transformations
   */
  decorate(...transforms: ReadonlyArray<Transform>): this {
    const previous = this.elementProps.decoration;
    const chain =
      previous instanceof Decoration
        ? Arr.appendAll(previous.transforms, transforms)
        : transforms;
    return this.prop("decoration", new Decoration(chain));
  }
}

class Line<Msg, R = never> extends Group<Msg, R> {
  declare readonly "~With"?: NativeLine<Msg, R | this["~Add"]>;

  /** Distributes columns or rows among children. Zero or missing factors keep intrinsic sizes.
   * Sizes and gaps count whole cells. Growth factors must be finite and nonnegative.
   * @example `h.row.flex(20, [0, 1]).children(h.text.value("id"), "title")`
   * @category combinators
   */
  flex(
    size: number,
    factors: ReadonlyArray<number>,
    options?: Flex.Options
  ): this {
    return this.prop("layout", new FlexLayout(size, factors, options));
  }
}

class GridBuilder<Msg, R = never> extends Group<Msg, R> {
  declare readonly "~With"?: NativeGrid<Msg, R | this["~Add"]>;

  /** Sets the columns, cell width and spacing for the core grid layout.
   * Choose 1 to 1,000,000 columns. Widths and gaps count whole cells.
   * @example `h.grid.options({ cols: 2, colWidth: 5 }).children(h.text.value("A"), "B")`
   * @category combinators
   */
  options(self: Grid.Options): this {
    return this.prop("layout", new GridLayout(self));
  }
}

// Track annotations along the typed chain. Low-level View operations can
// replace content without updating the builder type, so expose only BuilderRef.
declare const annotation: unique symbol;
/**
 * Collects the possible annotations of a terminal builder or its children.
 * Opaque nodes contribute `unknown`. Plain text and absent children contribute `never`.
 * @example
 * ```typescript
 * import type { Boxes } from "@effect-boxes/ui"
 * import type { View } from "effect/ui"
 * declare const h: View.WithTags<never, object, Boxes.TypedElements>
 * type Plain = Boxes.Annotations<typeof h.text> // never
 * ```
 * @category models
 */
export type Annotations<T> = T extends
  | string
  | false
  | null
  | undefined
  | View.Text
  ? never
  : T extends ReadonlyArray<infer Item>
    ? Annotations<Item>
    : T extends { readonly [annotation]: infer A }
      ? A
      : unknown;

type NativeBuilder = View.ElementBuilder<never>;

interface Cell<Msg, R, A> extends View.BuilderRef<Msg, R>, Pipeable.Pipeable {
  readonly [annotation]: A;
  key(this: this, key: string): this;
  focused(this: this, self: boolean): this;
  on(
    this: this,
    event: "key",
    handler: View.Handler<Msg, Terminal.UserInput>,
    options?: View.EventOptions
  ): this;
  attr(this: this, name: string, value: string | undefined): this;
  attrs(
    this: this,
    attributes: Readonly<Record<string, string | undefined>>
  ): this;
  ref(this: this, ref: Renderer.Ref<unknown>): this;
  // Escapes to general Effect UI can change the content.
  forward<R2>(
    this: this,
    place: (
      node: View.BuilderRef<Msg, R>
    ) => View.Element<Msg, R2> | View.BuilderRef<Msg, R2>
  ): View.BuilderRef<Msg, R | R2>;
  prop(
    this: this,
    ...args: Parameters<NativeBuilder["prop"]>
  ): View.BuilderRef<Msg, R>;
  props(
    this: this,
    ...args: Parameters<NativeBuilder["props"]>
  ): View.BuilderRef<Msg, R>;
}

/** @ignore */
export interface InputCell<Msg, Input, A = never> extends Cell<Msg, never, A> {
  value<T extends Input>(
    this: this,
    self: T
  ): InputCell<
    Msg,
    Input,
    T extends Box.Box<infer B> | Stack<infer B> ? B : never
  >;
}

type Change<A, B> = (self: Box.Box<A>) => Box.Box<B>;
type Preserve = <A>(self: Box.Box<A>) => Box.Box<A>;
type Phase = "open" | "populated" | "closed";

/** @ignore */
export interface LineOptions {
  flex(
    this: this,
    size: number,
    factors: ReadonlyArray<number>,
    options?: Flex.Options
  ): this;
}

/** @ignore */
export interface GridOptions {
  options(this: this, self: Grid.Options): this;
}

/** @ignore */
export type Container<
  Msg,
  Options,
  R = never,
  A = never,
  P extends Phase = "open",
> = GroupCell<Msg, Options, R, A, P> & Options;

interface GroupCell<Msg, Options, R, A, P extends Phase>
  extends Cell<Msg, R, A> {
  children<const C extends ReadonlyArray<View.Input<Msg, unknown>>>(
    this: P extends "closed" ? never : this,
    ...inputs: C
  ): Container<
    Msg,
    Options,
    R | View.Requirements<C[number]>,
    A | Annotations<C[number]>,
    "populated"
  >;
  /** After children, the first decoration closes the group to additional children.
   * Chain calls to retain intermediate types beyond three transforms.
   */
  readonly decorate: P extends "open"
    ? OpenDecoration<this, Msg, Options, R, A>
    : DecorationChain<this, Msg, Options, R, A>;
}

interface OpenDecoration<Self, Msg, Options, R, A> {
  (this: Self, ...ops: ReadonlyArray<Preserve>): Container<Msg, Options, R, A>;
  (
    this: Self,
    ...ops: ReadonlyArray<Transform>
  ): Container<Msg, Options, R, unknown>;
}

interface DecorationChain<Self, Msg, Options, R, A> {
  <B>(this: Self, op: Change<A, B>): Container<Msg, Options, R, B, "closed">;
  <B, C>(
    this: Self,
    first: Change<A, B>,
    second: Change<B, C>
  ): Container<Msg, Options, R, C, "closed">;
  <B, C, D>(
    this: Self,
    first: Change<A, B>,
    second: Change<B, C>,
    third: Change<C, D>
  ): Container<Msg, Options, R, D, "closed">;
  (
    this: Self,
    ...ops: ReadonlyArray<Transform>
  ): Container<Msg, Options, R, unknown, "closed">;
}

interface TypedTags<Msg> {
  readonly row: Container<Msg, LineOptions>;
  readonly column: Container<Msg, LineOptions>;
  readonly grid: Container<Msg, GridOptions>;
  readonly text: InputCell<Msg, string>;
  readonly box: InputCell<Msg, Box.Box<unknown>>;
  readonly stack: InputCell<Msg, Stack<unknown>>;
}

/** Tracks annotations on the opt-in terminal builders and their children.
 * @category models
 */
export interface TypedElements extends View.Elements {
  readonly Host: Host;
  readonly Tags: TypedTags<this["Msg"]>;
}

// Keep native constructors private while giving declaration emit names for inferred helpers.
/** @ignore */
export type NativeLeaf<
  Msg,
  Input extends string | Box.Box<unknown> | Stack<unknown>,
  R = never,
> = Leaf<Msg, Input, R>;

/** @ignore */
export type NativeLine<Msg, R = never> = Line<Msg, R>;

/** @ignore */
export type NativeGrid<Msg, R = never> = GridBuilder<Msg, R>;

type Tags<Msg> = {
  readonly row: NativeLine<Msg>;
  readonly column: NativeLine<Msg>;
  readonly grid: NativeGrid<Msg>;
  readonly text: NativeLeaf<Msg, string>;
  readonly box: NativeLeaf<Msg, Box.Box<unknown>>;
  readonly stack: NativeLeaf<Msg, Stack<unknown>>;
};

const makeTags = <Msg>(): Tags<Msg> =>
  ({
    row: new Line<Msg>("row"),
    column: new Line<Msg>("column"),
    grid: new GridBuilder<Msg>("grid"),
    text: new Leaf<Msg, string>("text"),
    box: new Leaf<Msg, Box.Box<unknown>>("box"),
    stack: new Leaf<Msg, Stack<unknown>>("stack"),
  }) satisfies Record<keyof TypedTags<Msg>, View.BuilderRef<Msg>>;

/** Types the terminal builders and their keyboard payloads for a component.
 * @category models
 */
export interface Elements extends View.Elements {
  readonly Host: Host;
  readonly Tags: Tags<this["Msg"]>;
}

const vocabulary = {
  name: "boxes",
  tags: makeTags(),
} satisfies View.Vocabulary<Elements>;

/**
 * Defines an Effect UI component with native terminal builders.
 * The terminal host ignores element `.onMount(...)` handlers.
 * A component can start a command in `init` with `$.set(model).run(command)`.
 * @example
 * ```typescript
 * import { Boxes } from "@effect-boxes/ui"
 * import { Schema } from "effect"
 * import { UiSchema } from "effect/ui"
 * import * as Box from "effect-boxes/Box"
 * const Msg = UiSchema.TaggedEnum({ Toggle: {} })
 * const Switch = Boxes.component({
 *   name: "Switch", model: Schema.Struct({ on: Schema.Boolean }), message: Msg
 * }).make({
 *   init: () => ({ on: false }),
 *   update: { Toggle: ($) => $.evolve({ on: !$.model.on }) },
 *   view: (h, model) => h.row.on("key", Msg.Toggle())
 *     .children("Power ", h.box.value(Box.text(model.on ? "on" : "off")))
 * })
 * ```
 * @category constructors
 */
export const component: Component.Define<Elements> =
  Component.withElements<Elements>(vocabulary);

/**
 * Defines a component whose decorators receive the known child annotation types.
 * Typed builders omit `.onMount` because the terminal does not run element mounts.
 * Slots and other opaque children contribute `unknown`. Annotation changes before
 * children can also widen the result to `unknown`. Low-level edits through
 * `View.isElementBuilder` and `View.withContent` bypass these checks.
 * The terminal accepts ANSI styles and reactive annotations. It rejects
 * arbitrary application data at paint time.
 *
 * @example
 * ```typescript
 * import { Boxes } from "@effect-boxes/ui"
 * import { Schema } from "effect"
 * import { UiSchema } from "effect/ui"
 * import * as Ansi from "effect-boxes/Ansi"
 * import * as Box from "effect-boxes/Box"
 * const Msg = UiSchema.TaggedEnum({ Show: {} })
 * const Service = Boxes.typedComponent({
 *   name: "Service", model: Schema.Struct({}), message: Msg
 * }).make({
 *   init: () => ({}),
 *   update: { Show: ($) => $.set({}) },
 *   view: (h) => h.row.children("IC ", h.box.value(Box.text("81")))
 *     .decorate(Box.pad(1), Box.annotate(Ansi.red))
 * })
 * ```
 * @category constructors
 */
export const typedComponent: Component.Define<TypedElements> =
  Component.withElements<TypedElements>(vocabulary);

const focusIndex = (
  ids: ReadonlyArray<string>,
  current: string | undefined
): number => (current === undefined ? -1 : ids.indexOf(current));

/**
 * Restores a saved focus ID if still present, otherwise chooses the first available ID.
 * Returns undefined for an empty list.
 * @example
 * ```typescript
 * import { Boxes } from "@effect-boxes/ui"
 * const active = Boxes.restoreFocus(["list", "trace"], "filter") // "list"
 * ```
 * @category utilities
 */
export const restoreFocus = <A extends string>(
  self: ReadonlyArray<A>,
  current: string | undefined
): A | undefined => {
  const index = focusIndex(self, current);
  return self[index] ?? self[0];
};

/**
 * Moves focus cyclically among available IDs. From a missing ID, starts at
 * the first or last item in the direction of travel. Empty lists have no target.
 * @example
 * ```typescript
 * import { Boxes } from "@effect-boxes/ui"
 * const active = Boxes.moveFocus(["list", "trace"], "trace", 1) // "list"
 * ```
 * @category utilities
 */
export const moveFocus = <A extends string>(
  self: ReadonlyArray<A>,
  current: string | undefined,
  direction: 1 | -1
): A | undefined => {
  if (self.length === 0) return undefined;
  const index = focusIndex(self, current);
  if (index < 0) return direction === 1 ? self[0] : self.at(-1);
  return self[(index + direction + self.length) % self.length];
};
