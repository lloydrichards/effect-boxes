import { pipe } from "effect";
import { expectTypeOf } from "vitest";
import * as Annotation from "../src/Annotation";
import * as Ansi from "../src/Ansi";
import * as Box from "../src/Box";

const children: ReadonlyArray<Box.Box<number>> = [
  Box.annotate(Box.line("a"), Annotation.createAnnotation(1)),
];
const separator = Box.annotate(
  Box.line("|"),
  Annotation.createAnnotation("separator")
);

expectTypeOf(Box.combineAll(children)).toEqualTypeOf<Box.Box<number>>();
expectTypeOf(Box.hcat(children, Box.top)).toEqualTypeOf<Box.Box<number>>();
expectTypeOf(Box.vcat(children, Box.left)).toEqualTypeOf<Box.Box<number>>();

const row = Box.hcat(Box.top);
const column = Box.vcat(Box.left);
const rowWithSeparator = Box.punctuateH(Box.top, separator);
const columnWithSeparator = Box.punctuateV(Box.left, separator);
expectTypeOf(pipe(children, row)).toEqualTypeOf<Box.Box<number>>();
expectTypeOf(pipe(children, column)).toEqualTypeOf<Box.Box<number>>();
expectTypeOf(pipe(children, rowWithSeparator)).toEqualTypeOf<
  Box.Box<number | string>
>();
expectTypeOf(pipe(children, columnWithSeparator)).toEqualTypeOf<
  Box.Box<number | string>
>();
expectTypeOf(Box.punctuateH(children, Box.top, separator)).toEqualTypeOf<
  Box.Box<number | string>
>();
expectTypeOf(Box.punctuateV(children, Box.left, separator)).toEqualTypeOf<
  Box.Box<number | string>
>();

const number = Box.annotate(Box.line("n"), Annotation.createAnnotation(1));
const string = Box.annotate(Box.line("s"), Annotation.createAnnotation("s"));
const mixed = [number, string] as const;
expectTypeOf(Box.hcat(mixed, Box.top)).toEqualTypeOf<
  Box.Box<number | string>
>();
expectTypeOf(Box.hcat<typeof mixed>(Box.top)(mixed)).toEqualTypeOf<
  Box.Box<number | string>
>();
expectTypeOf(Box.combineAll([])).toEqualTypeOf<Box.Box>();

// Adding a styled border widens the annotation type without losing the content.
const panel = <A>(self: Box.Box<A>) =>
  Box.border(self, "rounded", { annotation: Ansi.green });
expectTypeOf(panel(number)).toEqualTypeOf<Box.Box<number | Ansi.AnsiStyle>>();

const plain = Box.text("content");
const styled = pipe(
  plain,
  Box.moveRight(2),
  Box.border("rounded", { annotation: Ansi.green }),
  Box.moveDown(1)
);
expectTypeOf(styled).toEqualTypeOf<Box.Box<Ansi.AnsiStyle>>();
expectTypeOf(plain).toExtend<typeof styled>();
expectTypeOf(styled).toExtend<Box.Box<unknown>>();
expectTypeOf(Box.hAppend(plain, styled)).toEqualTypeOf<typeof styled>();
expectTypeOf(Box.vAppend(plain, styled)).toEqualTypeOf<typeof styled>();
