import { Array, Match, Number, Option, String, pipe } from "effect";
import * as Box from "effect-boxes/Box";
import {
  between,
  date,
  divider,
  fit,
  gap,
  gray,
  ice,
  ink,
  label,
  navy,
  red,
  row,
  slate,
  stack,
  strip,
  type Tile,
  time,
  white,
  yellow,
} from "./Layout";
import {
  type Editor,
  hasBoard,
  type Model,
  type Route,
  selectedStation,
} from "./Model";
import { departures, itinerary } from "./Timeline";

const matchStatus = (editor: Editor, canSelect: boolean): string => {
  if (editor.error) return editor.error;

  if (editor.pending) return "Looking up stations…";

  if (String.trim(editor.query).length < 2) return "Type at least 2 characters";
  const current = editor.matches[editor.index];

  if (!current) return "No matches · keep typing";

  return canSelect ? "Station matches" : "Same station · pick another";
};

const suggestions = (
  editor: Editor,
  canSelect: boolean,
  width: number,
  rows: number
): Tile => {
  const { matches, index, error } = editor;
  const current = matches[index];
  const status = matchStatus(editor, canSelect);
  const count = current ? `${index + 1} of ${matches.length}` : "";
  const first = Number.max(0, index - rows + 1);

  return stack(
    between(width, label(status, error ? yellow : ice), label(count, gray)),
    ...pipe(
      matches,
      Array.drop(first),
      Array.take(rows),
      Array.map((s, i) => {
        const active = i + first === index;
        const name = Box.line(`${active ? "›" : " "} ${s.name}`);
        const type = Box.line(s.icon ? ` ${s.icon}  ` : "");
        const line = between(width, name, type);

        return active ? ink(line, navy, yellow, true) : line;
      })
    )
  );
};

const form = (
  model: Model,
  draft: Route,
  width: number,
  height: number
): Tile => {
  const { editor, field } = model;
  const roomy = height >= 17 && width >= 72;
  const w = Number.min(75, width);

  const station = (key: "from" | "to") => {
    const active = field === key;
    const title = `${active ? "›" : " "} ${key === "from" ? "From  " : "To    "}`;

    const text = Box.line(
      active && editor ? editor.query + "▏" : draft[key].name
    );

    const value =
      active && editor && text.cols > w - 8
        ? Box.alignHoriz(text, Box.right, w - 8)
        : text;

    const line = between(
      w,
      row(Box.line(title), value),
      Box.line(editor ? "" : " Edit  ")
    );

    return active ? ink(line, white, slate, true) : line;
  };

  const border = height >= 10 ? divider(w) : Box.nullBox;
  const padding = roomy ? gap() : Box.nullBox;

  const fields = stack(
    border,
    padding,
    station("from"),
    height >= 9 ? label("  │", gray) : Box.nullBox,
    station("to"),
    padding,
    border
  );

  // Reserve space below the fields so opening the picker never moves them.
  const remaining = height - fields.rows;
  const pickerRows = roomy ? 8 : 7;

  const top = Number.max(
    0,
    Number.min(Math.floor((remaining - 2) / 2), remaining - pickerRows)
  );

  if (editor) {
    const current = field === "from" ? draft.from : draft.to;

    const info =
      height >= 9 ? label(`  Current  ${current.name}`, gray) : Box.nullBox;

    const rows = Number.min(5, remaining - top - info.rows - padding.rows - 1);

    const picker = suggestions(
      editor,
      Option.isSome(selectedStation(model)),
      w,
      rows
    );

    return fit(stack(gap(top), fields, info, padding, picker), w);
  }

  const active = field === "find";

  const button = ink(
    fit(Box.line(`${active ? "›" : " "} Find departures`), w),
    active ? navy : white,
    active ? yellow : strip,
    true
  );

  return stack(gap(top), fields, height >= 9 ? gap() : Box.nullBox, button);
};

const keys = (m: Model, wide: boolean): ReadonlyArray<string> =>
  Match.value(m).pipe(
    Match.when({ editor: Match.defined }, ({ editor }) => {
      if (editor.error) return ["Enter Retry   Esc Back"];

      if (!editor.matches.length) return ["Esc Back"];

      return [
        Option.isSome(selectedStation(m))
          ? "↑↓ Move   Enter Select   Esc Back"
          : "↑↓ Move   Esc Back",
      ];
    }),
    Match.when({ draft: Match.defined }, () => {
      const action = m.field === "find" ? "Find" : "Edit";
      const exit = hasBoard(m) ? "Esc Cancel   Q Quit" : "Q Quit";
      const edit = `↑↓ Move   Enter ${action}   S Swap`;

      if (wide) return [edit + "   " + exit];

      return hasBoard(m)
        ? [edit, exit]
        : [`↑↓ Move  Enter ${action}  S Swap Q Quit`];
    }),
    Match.when({ offset: Match.number }, () => ["Esc Departures   Q Quit"]),
    Match.when({ busy: true }, () => ["Esc Cancel   Q Quit"]),
    Match.when({ journeys: Array.isReadonlyArrayEmpty }, () => [
      "R Retry   C Change route   Q Quit",
    ]),
    Match.orElse(() => {
      const refresh = m.error ? "R Retry" : "R Refresh";

      return wide
        ? [`↑↓ Select   Enter Itinerary   C Change route   ${refresh}   Q Quit`]
        : [`C Change route   ${refresh}`, "↑↓ Pick   Enter Trip   Q Quit"];
    })
  );

const heading = (m: Model, width: number, wide: boolean): Tile => {
  const logo = label(wide ? " Swiss Rail " : " Rail ", white, red, true);

  if (m.draft)
    return row(logo, label(hasBoard(m) ? " Change route" : " Choose a route"));
  const stamp = wide && m.checked !== null ? date(m.checked) + "  " : "";
  const available = width - logo.cols - stamp.length - 4;

  const from = label(m.route.from.name),
    to = label(m.route.to.name);

  const split = Number.min(
    from.cols,
    Number.max(Math.floor(available / 2), available - to.cols)
  );

  return between(
    width,
    row(logo, label(" "), fit(from, split), label(" → "), to),
    label(stamp)
  );
};

const board = (m: Model, width: number, height: number): Tile => {
  const { checked, busy, error, offset } = m;
  const trip = m.journeys[m.selected];

  if (!trip || checked === null) {
    const status = busy
      ? "Fetching departures…"
      : error || "No departures found";

    return stack(label(status, error ? yellow : gray), divider(width));
  }

  const status = Match.value(m).pipe(
    Match.when({ busy: true }, () => "Refreshing"),
    Match.when({ error: "" }, () => "Scheduled"),
    Match.orElse(() => "Stale")
  );

  const content =
    offset === null
      ? departures(m, trip, width, height - 2)
      : itinerary(trip, checked, offset, width, height - 2);

  return stack(
    label(
      `${status} · Checked ${time(checked)}`,
      error && !busy ? yellow : gray
    ),
    divider(width),
    content
  );
};

export const view = (
  m: Model,
  { width, rows }: { width: number; rows: number }
): Tile => {
  if (width < 35 || rows < 8) return label("Resize to 36 × 8");
  const wide = width >= 76;
  const inner = width - (wide ? 4 : 2);
  const stripLine = (line: Tile) => ink(fit(line, width), white, strip);
  const header = stripLine(heading(m, width, wide));

  const footer = stack(
    ...Array.map(keys(m, wide), (key) => stripLine(Box.line(" " + key)))
  );

  const height = rows - header.rows - footer.rows;
  // Keep fields on the same rows when the compact form's two-line footer shrinks.
  const formHeight = !wide && hasBoard(m) ? rows - 3 : height;

  const body = m.draft
    ? form(m, m.draft, inner, formHeight)
    : fit(board(m, inner, height), inner);

  const frame = stack(
    header,
    Box.align(body, Box.center1, Box.top, height, width),
    footer
  );

  return ink(frame, white, navy);
};
