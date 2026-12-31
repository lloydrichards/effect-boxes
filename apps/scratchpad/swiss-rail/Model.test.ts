import { expect, it } from "vitest";
import { singleLine } from "./Model";

it("neutralizes terminal escapes and Unicode line and direction controls", () => {
  expect(singleLine(" Zürich\nHB\u001b\u009b\u2028\u202e")).toBe("Zürich HB");
});
