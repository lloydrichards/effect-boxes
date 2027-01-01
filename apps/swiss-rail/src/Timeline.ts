import { Array, Match, Number, Option, String, pipe } from "effect";
import * as Box from "effect-boxes/Box";
import {
  between,
  display,
  elapsed,
  gap,
  gray,
  ice,
  ink,
  label,
  navy,
  pale,
  row,
  rule,
  slate,
  stack,
  type Tile,
  time,
  white,
  yellow,
} from "./Layout";
import {
  type Journey,
  minutesBetween,
  type Model,
  type Transfer,
  transfers,
} from "./Model";

// Map elapsed time to terminal columns. All rows on the board share this scale.
const scale = (start: number, arrival: number, width: number) => {
  const span = Number.max(60_000, arrival - start);

  return (time: number) => Number.round((width * (time - start)) / span, 0);
};

const axis = (
  start: number,
  end: number,
  width: number,
  at: (t: number) => number,
  roomy: boolean
): Tile => {
  const step = pipe(
    [5, 10, 15, 30, 60, 120, 180, 240, 360, 720],
    Array.findFirst(
      (minutes) => (minutes * 60_000 * width) / (end - start) >= 8
    ),
    Option.getOrElse(() => 1440),
    Number.multiply(60_000)
  );

  let text = "";
  const ticks = new Set<number>();

  for (let t = Math.ceil(start / step) * step; t <= end; t += step) {
    const pos = at(t);

    if (pos > width - 5 || pos < text.length) continue;
    text = String.padEnd(text, pos) + time(t);
    ticks.add(pos);
  }

  const labels = label(text, gray);

  if (!roomy) return labels;

  const marks = Array.join(
    Array.makeBy(width, (i) => (ticks.has(i) ? "┬" : "─")),
    ""
  );

  return stack(labels, label(marks, rule));
};

const bar = (journey: Journey, at: (t: number) => number): Tile => {
  let cursor = at(journey.start);
  const parts: Array<Tile> = [Box.emptyBox(1, cursor)];

  const add = (end: number, name: string, color: string) => {
    const width = end - cursor;

    if (width <= 0) return;

    const short =
      color === yellow ? String.repeat("░", width) : String.split(name, " ")[0];

    const text = Box.line(name).cols <= width ? name : short;
    parts.push(
      ink(Box.alignHoriz(Box.line(text), Box.center1, width), navy, color, true)
    );
    cursor = end;
  };

  Array.forEach(journey.legs, (leg, i) => {
    const previous = journey.legs[i - 1],
      next = journey.legs[i + 1];

    if (previous)
      add(
        at(leg.start),
        `${minutesBetween(previous.arrive, leg.start)}m`,
        yellow
      );

    // Reserve a cell for a change too short to survive rounding.
    const end =
      next && next.start > leg.arrive
        ? Number.min(at(leg.arrive), at(next.start) - 1)
        : at(leg.arrive);

    add(end, leg.line, leg.walk ? yellow : i % 2 ? pale : ice);
  });

  return row(...parts);
};

const legend = row(
  label("  ", navy, ice),
  label("  ", navy, pale),
  label(" Ride    ", gray),
  label("   ", navy, yellow),
  label(" Change or walk", gray)
);

const departureHeader = (
  trip: Journey,
  changes: ReadonlyArray<Transfer>,
  checked: number,
  active: boolean,
  width: number
): Tile => {
  const count = changes.length
    ? `${changes.length} change${changes.length === 1 ? "" : "s"}`
    : "Direct";

  const times = `${active ? "›" : " "} ${display(trip.start, checked)} → ${display(trip.arrive, checked)}`;
  const duration = elapsed(minutesBetween(trip.start, trip.arrive));

  const summary =
    times.length + duration.length + count.length + 3 <= width
      ? `${times}  ${duration}`
      : times;

  if (width < 72) return between(width, Box.line(summary), Box.line(count));

  const minutes = Array.map(changes, (change) => change.minutes);

  const shortest = Array.isReadonlyArrayNonEmpty(minutes)
    ? `Shortest change  ${Array.min(minutes, Number.Order)} min`
    : "";

  return between(
    width,
    Box.line(`${summary}     ${count}`),
    Box.line(shortest)
  );
};

const caption = (
  trip: Journey,
  changes: ReadonlyArray<Transfer>,
  width: number
): string => {
  const first = trip.legs[0];

  if (!changes.length)
    return first.walk
      ? `Walk to ${first.end}`
      : `${first.line} · Platform ${first.track}`;

  const list = (format: (change: Transfer) => string) =>
    Array.join(Array.map(changes, format), " · ");

  const stops = list(({ name, minutes }) => `${name} ${minutes}m`);

  return Box.line(stops).cols <= width
    ? stops
    : `Changes  ${list(({ minutes }) => `${minutes}m`)}`;
};

export const departures = (
  model: Model,
  trip: Journey,
  width: number,
  height: number
): Tile => {
  const { journeys, selected, checked } = model;

  // Reserve the heading, axis and legend. On wide boards the extra axis
  // line uses the space saved by putting gaps only between departures.
  const roomy = width >= 72 && height >= 15;
  const capacity = Number.max(1, Math.floor((height - 3) / (roomy ? 4 : 3)));
  const page = Math.floor(selected / capacity) * capacity;
  const offset = Number.max(0, Number.min(page, journeys.length - capacity));
  const visible = pipe(journeys, Array.drop(offset), Array.take(capacity));

  const start = Array.reduce(visible, trip.start, (start, j) =>
    Number.min(start, j.start)
  );

  const end = Array.reduce(visible, trip.arrive, (end, j) =>
    Number.max(end, j.arrive)
  );

  const at = scale(start, end, width);

  const heading = between(
    width,
    label("Next departures"),
    label(`${selected + 1} of ${journeys.length}`)
  );

  const rows = Array.map(visible, (j) => {
    const active = j === trip;
    const changes = transfers(j);

    const header = departureHeader(
      j,
      changes,
      checked ?? j.start,
      active,
      width
    );

    return stack(
      active ? ink(header, white, slate, true) : header,
      height >= 4 ? bar(j, at) : Box.nullBox,
      label(
        caption(j, changes, width),
        active ? yellow : gray,
        undefined,
        active
      )
    );
  });

  const lines = roomy ? Array.intersperse(rows, gap()) : rows;

  const board = stack(
    heading,
    height >= 5 ? axis(start, end, width, at, roomy) : Box.nullBox,
    ...lines
  );

  const first = trip.legs[0];
  const boarding = `Board at ${first.origin} · ${first.line} · Platform ${first.track}`;

  return stack(
    board,
    height > board.rows ? legend : Box.nullBox,
    width >= 72 && height > board.rows + 1 && !first.walk
      ? label(boarding, ice)
      : Box.nullBox
  );
};

// Three rows per leg, a change between legs and seven fixed screen rows.
export const scrollLimit = (trip: Journey, rows: number): number =>
  Number.max(0, 4 * trip.legs.length - 1 - (rows - 7));

export const itinerary = (
  trip: Journey,
  checked: number,
  offset: number,
  width: number,
  height: number
): Tile => {
  const at = scale(trip.start, trip.arrive, width);

  const summary = between(
    width,
    label(
      `Trip  ${display(trip.start, checked)} → ${display(trip.arrive, checked)}`
    ),
    label(elapsed(minutesBetween(trip.start, trip.arrive)))
  );

  const point = (ms: number, symbol: string, name: string, track: string) =>
    between(
      width,
      label(`${display(ms, checked)} ${symbol} ${name}`),
      label(
        track === "–" ? "" : ` ${width >= 72 ? "Platform" : "Pl."} ${track}`
      )
    );

  const lines = Array.flatMap(trip.legs, (leg, i) => {
    const stops = [
      point(leg.start, i ? "├" : "●", leg.origin, leg.track),
      label(
        `      │ ${leg.line} · ${elapsed(minutesBetween(leg.start, leg.arrive))}`,
        ice
      ),
      point(
        leg.arrive,
        i === trip.legs.length - 1 ? "●" : "┤",
        leg.end,
        leg.arrTrack
      ),
    ];

    const prev = trip.legs[i - 1];

    if (!prev) return stops;
    const minutes = minutesBetween(prev.arrive, leg.start);

    const change = Match.value({ leg, prev }).pipe(
      Match.when({ leg: { walk: true } }, () => `Walk to ${leg.end}`),
      Match.when({ prev: { walk: true } }, () => `${minutes} min after walk`),
      Match.orElse(
        () => `${minutes} min change  ${prev.arrTrack} → ${leg.track}`
      )
    );

    return Array.prepend(stops, label(`      ┆ ${change}`, yellow));
  });

  const count = height - 3;
  const first = Number.min(offset, Number.max(0, lines.length - count));

  const scroll =
    lines.length > count
      ? label(
          `↑↓ Scroll  ${first + 1}–${first + count} of ${lines.length}`,
          gray
        )
      : gap();

  return stack(
    summary,
    bar(trip, at),
    scroll,
    ...pipe(lines, Array.drop(first), Array.take(count))
  );
};
