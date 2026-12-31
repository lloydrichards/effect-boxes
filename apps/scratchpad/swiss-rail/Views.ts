import * as Box from "effect-boxes/Box";
import {
  between,
  fit,
  gray,
  ink,
  label,
  navy,
  red,
  row,
  stack,
  strip,
  type Tile,
  type ViewInput,
  white,
  yellow,
} from "./Layout.ts";
import { formatDate, formatTime, singleLine } from "./Model.ts";
import { comparison } from "./Timeline.ts";

export type { ViewInput } from "./Layout.ts";

function shortcuts(wide: boolean): string {
  return wide
    ? "←→ Min. transfer   ↑↓ Journey   P Pin   Q Quit"
    : "←→ Min  ↑↓ Journey  P Pin  Q Quit";
}

export function view(input: ViewInput): Tile {
  const { width, rows, anchor, mode, panel } = input;
  const wide = width >= 90,
    margin = wide ? 2 : 1,
    inner = Math.max(1, width - 2 * margin);
  const date = `${formatDate(anchor)} ${formatTime(anchor)}`;
  const zone =
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Zurich",
      timeZoneName: "shortOffset",
    })
      .formatToParts(anchor)
      .find((x) => x.type === "timeZoneName")?.value === "GMT+2"
      ? "CEST"
      : "CET";
  const title = label(" Swiss Rail ", white, red, true);
  const route = label("Zürich HB → Grindelwald", white, undefined, true);
  const header = ink(
    between(
      width,
      wide ? row(title, label("   "), route) : title,
      label(`${date} ${zone} `, gray)
    ),
    white,
    strip
  );
  const source = between(
    inner,
    label(
      wide && mode === "Recorded" ? "Recorded 18:23–18:24 CET" : mode,
      gray
    ),
    label("opentransportdata.swiss", gray)
  );
  const footer = ink(
    fit(
      row(
        label(" ".repeat(margin)),
        label(shortcuts(wide), white, undefined, true)
      ),
      width
    ),
    white,
    strip
  );
  const showRoute = !wide && rows >= 20;
  const status = input.error
    ? label(
        `${panel === "journeys" && input.journeys.length ? "Stale · " : ""}${singleLine(input.error)}`,
        yellow
      )
    : input.busy
      ? label(panel === "coaches" ? "Loading coaches…" : "Searching…", yellow)
      : Box.nullBox;
  const top = stack(
    showRoute ? stack(Box.emptyBox(1, 1), route) : Box.nullBox,
    rows >= 18 ? Box.emptyBox(1, 1) : Box.nullBox,
    fit(status, inner)
  );
  const height = Math.max(0, rows - 3 - top.rows);
  const body = comparison(input, inner, height);
  const content = stack(
    top,
    Box.align(body, Box.left, Box.top, height, inner),
    source
  );
  const frame = stack(
    header,
    Box.alignHoriz(content, Box.center1, width),
    footer
  );
  return ink(
    Box.align(frame, Box.left, Box.top, Math.max(0, rows), Math.max(0, width)),
    white,
    navy
  );
}
