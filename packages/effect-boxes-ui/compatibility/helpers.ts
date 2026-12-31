import type { Boxes } from "@effect-boxes/ui";
import type { View } from "effect/ui";
import * as Box from "effect-boxes/Box";

type Typed = View.WithTags<"Next", object, Boxes.TypedElements>;
type Native = View.WithTags<"Next", object, Boxes.Elements>;

// Library authors export helpers without spelling the inferred builder types.
export const typedLeaf = (h: Typed) => h.box.value(Box.text("IC"));
export const typedRow = (h: Typed) => h.row.children(typedLeaf(h));
export const typedGrid = (h: Typed) =>
  h.grid.options({ cols: 1, colWidth: 4 }).children(typedRow(h));
export const nativeLeaf = (h: Native) => h.text.value("IC");
export const nativeRow = (h: Native) => h.row.children(nativeLeaf(h));
export const nativeGrid = (h: Native) =>
  h.grid.options({ cols: 1, colWidth: 4 }).children(nativeRow(h));
