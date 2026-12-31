/** @internal */
import { Array as Arr, Result } from "effect";
import * as Box from "effect-boxes/Box";
import { Flex, Grid } from "effect-boxes/Layout";
import type { Content } from "../Types.js";

type Cell = Box.Box<unknown>;
type Transform = (self: Cell) => Cell;

// Renderer.Host receives unknown properties. Only these wrappers may supply
// content, layout settings or transformations through that boundary.
export class Value {
  constructor(readonly content: Content) {}
}

export class Decoration {
  constructor(readonly transforms: ReadonlyArray<Transform>) {}

  apply(self: Cell): Cell {
    return Arr.reduce(this.transforms, self, (box, transform) =>
      transform(box)
    );
  }
}

export class FlexLayout {
  constructor(
    readonly size: number,
    readonly factors: ReadonlyArray<number>,
    readonly options: Flex.Options | undefined
  ) {}
}

export class GridLayout {
  constructor(readonly options: Grid.Options) {}
}

const isDimension = (size: number): boolean =>
  Number.isSafeInteger(size) && size >= 0;

/** @internal */
export const arrange = (
  cells: ReadonlyArray<Cell>,
  tag: "row" | "column" | "grid",
  layout: FlexLayout | GridLayout | undefined
): Result.Result<Cell, Error> => {
  if (tag === "grid") {
    if (!(layout instanceof GridLayout))
      return Result.fail(new Error("Missing grid options"));

    const { cols, colWidth, gap } = layout.options;
    // Grid.make pads the last row to cols, even when the viewport is tiny.
    if (
      !isDimension(cols) ||
      cols === 0 ||
      cols > 1_000_000 ||
      !isDimension(colWidth) ||
      (gap && Arr.some(gap, (value) => !isDimension(value)))
    ) {
      return Result.fail(new RangeError("Invalid Grid dimensions"));
    }
    return Result.succeed(Grid.make(cells, layout.options));
  }

  if (!layout)
    return Result.succeed(
      tag === "row" ? Box.hcat(cells, Box.top) : Box.vcat(cells, Box.left)
    );

  if (!(layout instanceof FlexLayout))
    return Result.fail(new Error("Invalid line layout"));

  const { size, factors, options } = layout;
  if (
    !isDimension(size) ||
    !isDimension(options?.gap ?? 0) ||
    Arr.some(factors, (factor) => !Number.isFinite(factor) || factor < 0)
  ) {
    return Result.fail(
      new RangeError("Invalid Flex dimensions or growth factors")
    );
  }

  // Core divides each growth factor by their sum. Rescale only if that sum overflows.
  const total = Arr.reduce(
    cells,
    0,
    (sum, _, index) => sum + (factors[index] ?? 0)
  );
  const scale = Number.isFinite(total) ? 1 : Number.MAX_VALUE;
  const children = Arr.map(cells, (box, index) => {
    const factor = factors[index] ?? 0;
    if (factor === 0) return Flex.fixed(box);
    // Positive factors must remain eligible for a leftover cell after rescaling.
    return Flex.grow(box, Math.max(Number.MIN_VALUE, factor / scale));
  });
  const line = tag === "row" ? Flex.row : Flex.col;
  return Result.succeed(line(children, size, options));
};
