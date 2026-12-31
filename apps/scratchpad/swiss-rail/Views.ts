import * as Box from "effect-boxes/Box";
import { coaches } from "./Coaches.ts";
import {
  boardingLeg,
  canPin,
  choices,
  coachRetry,
  searchState,
} from "./Controls.ts";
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
import { itinerary } from "./Transfers.ts";

export type { ViewInput } from "./Layout.ts";

function shortcuts(input: ViewInput, wide: boolean): string {
  const { panel, busy, selected, formation } = input;
  if (panel === "stops")
    return (selected?.legs[input.legIndex]?.via.length ?? 0) > 1
      ? "↑↓ Stops  Esc Back  Q Quit"
      : "Esc Back  Q Quit";
  if (panel === "transfers") {
    const rides = selected?.legs.filter((leg) => leg.kind === "ride") ?? [];
    if (rides.length < 2) return "Enter Stops  Esc Back  Q Quit";
    return wide
      ? "↑↓ Ride   Enter Stops   Esc Back   Q Quit"
      : "↑↓ Ride Enter Stops Esc Back Q";
  }
  if (panel === "journeys") return journeyShortcuts(input, wide);
  if (coachRetry(input)) return "R Recheck   Esc Back   Q Quit";
  if (busy || !formation?.coaches.length) return "Esc Back   Q Quit";
  if (input.width < 36) return "B Bikes 1/2 Class ↑↓ Esc Q";
  return wide
    ? "B Bike filter    1/2 Class    ↑↓ Sector    Esc Routes    Q Quit"
    : "B Bikes 1/2 Class ↑↓ Sector Esc Q";
}

function journeyShortcuts(input: ViewInput, wide: boolean): string {
  const compact = input.width < 36;
  switch (searchState(input)) {
    case "retry":
      return compact
        ? "←→ Min R Retry Esc Cancel Q"
        : "←→ Min   R Retry   Esc Cancel   Q";
    case "busy":
      return "←→ Min   Esc Cancel   Q Quit";
    case "editing":
      return compact
        ? "←→ Min Enter Search Esc Back Q"
        : "←→ Min  Enter Search  Esc Cancel  Q";
    case "ready":
      break;
  }
  const refresh = input.mode === "Live" ? "R Refresh" : "";
  if (!input.selected) return `←→ Min   ${refresh}   Q Quit`;
  const pin = canPin(input.selected, input.pin) ? "P Pin" : "";
  const coach = boardingLeg(input.selected) ? "B Coaches" : "";
  const list = choices(input).length > 1;
  return (
    wide
      ? [
          "←→ Min. transfer",
          list ? "↑↓ Journey" : "",
          pin,
          coach,
          "Enter Transfers",
          refresh,
          "Q Quit",
        ]
      : [
          "←→ Min",
          list ? "↑↓" : "",
          pin,
          compact && coach ? "B" : coach,
          "Enter",
          refresh ? "R" : "",
          "Q",
        ]
  )
    .filter(Boolean)
    .join(wide ? "   " : " ");
}

const zoneFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Zurich",
  timeZoneName: "shortOffset",
});

const sourceLabel = (
  mode: ViewInput["mode"],
  wide: boolean,
  inner: number
): string => {
  if (mode === "Live") return mode;
  if (wide) return "Recorded 18:23–18:24 CET";
  return inner < 32 ? "Rec." : mode;
};

export function view(input: ViewInput): Tile {
  const { width, rows, anchor, mode, panel } = input;
  const wide = width >= 90,
    margin = wide ? 2 : 1,
    inner = Math.max(1, width - 2 * margin);
  const date = `${formatDate(anchor)} ${formatTime(anchor)}`;
  const zone =
    zoneFormatter.formatToParts(anchor).find((x) => x.type === "timeZoneName")
      ?.value === "GMT+2"
      ? "CEST"
      : "CET";
  const title = label(width < 35 ? " Rail " : " Swiss Rail ", white, red, true);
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
    label(sourceLabel(mode, wide, inner), gray),
    label("opentransportdata.swiss", gray)
  );
  const footer = ink(
    fit(
      row(
        label(" ".repeat(margin)),
        label(shortcuts(input, wide), white, undefined, true)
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
  const body =
    panel === "journeys"
      ? comparison(input, inner, height)
      : panel === "coaches"
        ? coaches(input, inner, height)
        : itinerary(input, inner, height);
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
