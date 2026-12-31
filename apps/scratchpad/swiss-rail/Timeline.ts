import * as Box from "effect-boxes/Box";
import { searchState } from "./Controls.ts";
import {
  badge,
  between,
  divider,
  duration,
  elapsed,
  fit,
  gap,
  gray,
  ice,
  ink,
  label,
  navy,
  row,
  rule,
  stack,
  type Tile,
  type ViewInput,
  white,
  yellow,
} from "./Layout.ts";
import {
  formatTime,
  type Journey,
  type Leg,
  minutesBetween,
  transfers,
} from "./Model.ts";
import { preview } from "./Train.ts";

const wideAt = 86;
const arrival = (journey: Journey) => journey.legs.at(-1)?.arrive ?? 0;
const departure = (journey: Journey) => journey.legs[0]?.start ?? 0;

// A single absolute scale keeps waits and rides comparable, including after midnight.
function clock(anchor: number, journeys: readonly Journey[], width: number) {
  const start = Math.min(anchor, ...journeys.map(departure));
  const end = Math.max(start + 1, ...journeys.map(arrival));
  const at = (time: number) =>
    Math.round((Math.max(1, width - 4) * (time - start)) / (end - start));
  const hour = 3_600_000;
  const step =
    hour * Math.max(1, Math.ceil((((end - start) / hour) * 7) / width));
  const ticks = Array.from(
    { length: Math.floor((end - start) / step) + 1 },
    (_, i) => start + i * step
  ).filter((t) => at(t) <= width - 5);
  const axis = Box.hcat(
    ticks.map((time, i) => {
      const next = ticks[i + 1];
      const length = (next === undefined ? width : at(next)) - at(time);
      return stack(
        fit(label(formatTime(time), gray), length),
        label(`┬${"─".repeat(length - 1)}`, rule)
      );
    }),
    Box.top
  );
  return { axis, at };
}

function waitBar(minutes: number, width: number): Tile {
  const text = `${minutes}m`;
  if (width <= text.length) return label("░".repeat(width), yellow, "#54411f");
  return ink(
    Box.alignHoriz(Box.line(text), Box.center1, width),
    navy,
    yellow,
    true
  );
}

function legBar(leg: Leg, index: number, width: number): Tile {
  if (width <= 0) return Box.nullBox;
  const name = leg.kind === "walk" ? "Walk" : leg.line;
  const title = [name, name.replaceAll(" ", "")].find(
    (text) => Box.line(text).cols <= width
  );
  return ink(
    Box.alignHoriz(Box.line(title ?? ""), Box.center1, width),
    navy,
    leg.kind === "walk" ? yellow : index % 2 ? white : ice,
    true
  );
}

function chart(journey: Journey, at: (time: number) => number): Tile {
  return row(
    Box.emptyBox(1, at(departure(journey))),
    ...journey.legs.flatMap((leg, index) => {
      const previous = journey.legs[index - 1]?.arrive ?? leg.start;
      const start = at(previous);
      const wait =
        previous < leg.start
          ? waitBar(
              minutesBetween(previous, leg.start),
              Math.max(1, at(leg.start) - start)
            )
          : Box.nullBox;
      return [wait, legBar(leg, index, at(leg.arrive) - start - wait.cols)];
    })
  );
}

function waits(journey: Journey, width: number): Tile {
  const changes = transfers(journey);
  if (!changes.length) return label("Direct", gray);
  const text = changes
    .map(({ from, minutes }) => `${from.end} ${minutes}m`)
    .join("  ·  ");
  if (Box.line(text).cols <= width) return label(text, yellow);
  return label(
    `${changes.map(({ minutes }) => `${minutes}m`).join(" · ")} transfer time`,
    yellow
  );
}

function visibleJourneys(
  { pin, selected }: ViewInput,
  other: readonly Journey[],
  height: number
) {
  if (pin) {
    const candidate = selected && selected.id !== pin.id ? selected : other[0];
    return candidate ? [pin, candidate] : [pin];
  }
  const capacity = height >= 18 ? 3 : 2;
  const index = other.findIndex((journey) => journey.id === selected?.id);
  const start = Math.max(0, index - capacity + 1);
  return other.slice(start, start + capacity);
}

function difference(
  { pin, journeys }: ViewInput,
  candidate: Journey | undefined,
  wide: boolean
): string {
  if (!pin || !candidate)
    return journeys.length > 1 ? `${journeys.length} results` : "";
  const delta = minutesBetween(arrival(pin), arrival(candidate));
  if (delta === 0) return "Same arrival";
  const span = duration(Math.abs(delta));
  return wide
    ? `Arrive ${span} ${delta > 0 ? "later" : "earlier"}`
    : `${delta > 0 ? "+" : "-"}${span}`;
}

function routeLine(
  { pin, selected, minimum, pinMinimum }: ViewInput,
  journey: Journey,
  number: number,
  width: number
): Tile {
  const wide = width >= wideAt;
  const pinned = journey.id === pin?.id;
  const active = journey.id === selected?.id;
  const start = departure(journey),
    end = arrival(journey),
    changes = transfers(journey).length;
  const travelTime = elapsed(minutesBetween(start, end));
  const name = pinned ? "Pinned" : `Result ${number}`;
  const title = row(
    badge(pinned ? "A" : pin ? "B" : String(number), active),
    fit(label(` ${name}`, active ? yellow : gray, undefined, true), 11),
    label(`${formatTime(start)} → ${formatTime(end)}`, white, undefined, true)
  );
  if (!wide && title.cols + travelTime.length >= width) return title;
  return between(
    width,
    wide
      ? row(
          title,
          label(
            `     ${travelTime}   ·   ${changes} change${changes === 1 ? "" : "s"}`,
            gray
          )
        )
      : title,
    label(
      wide ? `${pinned ? pinMinimum : minimum} min minimum` : travelTime,
      active ? yellow : gray
    )
  );
}

function summary(input: ViewInput): string {
  const { pin, minimum, journeys } = input;
  if (searchState(input) !== "ready" || !input.selected) return "";
  if (!pin) return "P pins the selected journey for comparison.";
  const rejected = transfers(pin).filter((t) => t.minutes < minimum);
  if (!rejected.length)
    return journeys.some((j) => j.id !== pin.id)
      ? "↑↓ selects a journey, including A."
      : "";
  if (rejected.length === 2 && rejected[0]?.minutes === rejected[1]?.minutes)
    return `Both ${rejected[0]?.minutes} min transfers fall below your ${minimum} min minimum.`;
  return `${rejected.map((t) => `${t.minutes} min`).join(" and ")} below your ${minimum} min minimum`;
}

function withSummary(
  input: ViewInput,
  main: Tile,
  width: number,
  height: number
): Tile {
  const { pin } = input;
  const wide = width >= wideAt;
  const note = summary(input);
  if (!pin && !note) return main;
  const details = pin
    ? preview(input, width)
    : label(wide ? note : "P pins the selected journey.", gray);
  const section = stack(
    main,
    divider(width),
    main.rows + details.rows + 2 <= height ? gap() : Box.nullBox,
    details
  );
  return pin && note && wide && height >= section.rows + 3
    ? stack(section, gap(), divider(width), label(note, gray))
    : section;
}

export function comparison(
  input: ViewInput,
  width: number,
  height: number
): Tile {
  const { pin, journeys, minimum, draft } = input;
  const wide = width >= wideAt;
  const roomy = height >= 17;
  const other = journeys.filter((journey) => journey.id !== pin?.id);
  const visible = visibleJourneys(input, other, height);
  const empty = !journeys.length && searchState(input) === "ready";
  const delta = label(
    difference(input, visible[1], wide),
    yellow,
    undefined,
    true
  );
  const value = label(` ‹ ${draft ?? minimum} min › `, navy, yellow, true);
  const prompt = draft === null ? "Min. transfer  " : "Draft minimum  ";
  const short = draft === null ? "Min " : "Draft ";
  const caption =
    prompt.length + value.cols + delta.cols < width ? prompt : short;
  const settings = between(width, row(label(caption), value), delta);
  if (!visible.length)
    return stack(
      settings,
      gap(),
      empty ? label("No journeys found", gray) : Box.nullBox
    );
  const { axis, at } = clock(input.anchor, visible, width);
  const routes = visible.map((journey, index) => {
    const number = other.findIndex((j) => j.id === journey.id) + 1;
    return stack(
      routeLine(input, journey, number, width),
      height >= 11 ? chart(journey, at) : Box.nullBox,
      waits(journey, width),
      roomy
        ? gap(index === 0 && !wide && visible.length < 3 ? 2 : 1)
        : Box.nullBox
    );
  });
  const main = stack(
    settings,
    roomy ? gap() : Box.nullBox,
    height >= 13 ? axis : Box.nullBox,
    roomy && wide ? gap() : Box.nullBox,
    ...routes
  );
  if (empty)
    return stack(main, label("No journeys found · A stays pinned", yellow));
  return roomy ? withSummary(input, main, width, height) : main;
}
