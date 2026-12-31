import type { Boxes } from "@effect-boxes/ui";
import type { View } from "effect/ui";
import {
  nativeGrid,
  nativeLeaf,
  nativeRow,
  typedGrid,
  typedLeaf,
  typedRow,
} from "./helpers.js";

declare const typed: View.WithTags<"Next", object, Boxes.TypedElements>;
declare const native: View.WithTags<"Next", object, Boxes.Elements>;
typedGrid(typed).children(typedRow(typed).flex(8, [1]), typedLeaf(typed));
nativeGrid(native).children(nativeRow(native).flex(8, [1]), nativeLeaf(native));
