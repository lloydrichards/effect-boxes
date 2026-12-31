import * as Box from "effect-boxes/Box";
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
import { formatTime, type Leg, minutesBetween, transfers } from "./Model.ts";

type Glyph = readonly [string, string, string, string];

const digits = new Map(
  Object.entries({
    "0": ["▄▀▀▄", "█  █", "█  █", "▀▄▄▀"],
    "1": [" ▄█ ", "  █ ", "  █ ", "▄▄█▄"],
    "2": ["▀▀▀█", "▄▄▄█", "█   ", "█▄▄▄"],
    "3": ["▀▀▀█", " ▄▄█", "   █", "▄▄▄█"],
    "4": ["█  █", "█▄▄█", "   █", "   █"],
    "5": ["█▀▀▀", "█   ", "▀▀▀█", "▄▄▄█"],
    "6": ["█▀▀▀", "█▄▄▄", "█  █", "█▄▄█"],
    "7": ["▀▀▀█", "   █", "  █ ", " █  "],
    "8": ["█▀▀█", "█▄▄█", "█  █", "█▄▄█"],
    "9": ["█▀▀█", "█▄▄█", "   █", "▄▄▄█"],
    A: ["▄▀▀▄", "█▄▄█", "█  █", "█  █"],
    B: ["█▀▀▄", "█▄▄▀", "█  █", "█▄▄▀"],
  } satisfies Record<string, Glyph>)
);

function platform(track: string): Tile {
  const glyphs = Array.from(track, (char) => digits.get(char));
  if (!track || track.length > 3 || glyphs.some((g) => !g))
    return Box.alignVert(label(track), Box.center1, 4);
  return stack(
    ...Array.from({ length: 4 }, (_, i) =>
      label(glyphs.map((g) => g?.[i]).join(" "), white, undefined, true)
    )
  );
}

function stops(leg: Leg, width: number, height: number, index: number): Tile {
  const limit = Math.max(0, height - 4);
  const offset = Math.max(
    0,
    Math.min(index - Math.floor(limit / 2), leg.via.length - limit)
  );
  return stack(
    between(
      width,
      label(`${leg.line}   ${leg.origin}`, ice),
      label(formatTime(leg.start))
    ),
    divider(width),
    ...leg.via
      .slice(offset, offset + limit)
      .map((name, i) =>
        label(
          (offset + i === index ? " › ├─ " : "   ├─ ") + name,
          offset + i === index ? yellow : white
        )
      ),
    label(
      leg.via.length
        ? `   Stop ${index + 1} of ${leg.via.length}`
        : "No intermediate stops listed",
      gray
    ),
    between(
      width,
      label(`   └─ ${leg.end}`, ice),
      label(formatTime(leg.arrive))
    )
  );
}

export function itinerary(
  input: ViewInput,
  width: number,
  height: number
): Tile {
  const { selected, legIndex, pin } = input;
  if (!selected) return label("No itinerary available");
  const leg = selected.legs[legIndex];
  const first = selected.legs[0];
  const last = selected.legs.at(-1);
  if (!leg || !first || !last) return label("No itinerary available");
  if (input.panel === "stops")
    return stops(leg, width, height, input.stopIndex ?? 0);
  const changes = transfers(selected).map((change) => ({
    ...change,
    walking: selected.legs
      .slice(
        selected.legs.indexOf(change.from) + 1,
        selected.legs.indexOf(change.to)
      )
      .reduce(
        (total, walk) => total + minutesBetween(walk.start, walk.arrive),
        0
      ),
  }));
  const index = changes.findIndex((c) => c.to === leg);
  const change = changes[index];
  const wide = width >= 86 && height >= 22;
  const routeWidth = wide
    ? Math.min(width - 43, Math.floor(width * 0.51))
    : width;
  const title = between(
    width,
    pin?.id === selected.id
      ? row(badge("A", false), label(" Pinned journey", white, undefined, true))
      : label("Journey", white, undefined, true),
    label(
      (wide
        ? `${formatTime(first.start)} → ${formatTime(last.arrive)}    ·    `
        : "") + elapsed(minutesBetween(first.start, last.arrive)),
      ice
    )
  );
  const station = (item: Leg, point: "depart" | "arrive", focus: boolean) => {
    const departure = point === "depart";
    const time = departure ? item.start : item.arrive;
    const name = departure ? item.origin : item.end;
    const track = departure ? item.track : item.arrTrack;
    const detail =
      item.kind === "walk"
        ? ` Walk ${duration(minutesBetween(item.start, item.arrive))}`
        : (wide ? " Platform " : " P ") + track;
    const join =
      departure && item === first
        ? "┌"
        : !departure && item === last
          ? "└"
          : "├";
    return between(
      routeWidth,
      row(
        label(formatTime(time), white, undefined, true),
        label(`${(wide ? "    " : "  ") + join}─ `, focus ? yellow : ice),
        label(name, white, undefined, true)
      ),
      label(
        item.kind === "walk" && routeWidth < 32
          ? detail.replace(" min", "m")
          : detail,
        focus ? yellow : white,
        undefined,
        true
      )
    );
  };
  const step = wide ? 7 : 6;
  const firstRide = selected.legs.indexOf(changes[0]?.from ?? leg);
  const lastRide = selected.legs.indexOf(changes.at(-1)?.to ?? leg);
  const segments = selected.legs.flatMap((item, i) => {
    if (item.kind === "walk") {
      // Walks between rides are already included in the transfer.
      if (i < firstRide) return [station(item, "depart", false)];
      if (i > lastRide) return [station(item, "arrive", false)];
      return [];
    }
    const next = changes.find((c) => c.from === item);
    const active = next !== undefined && change === next;
    const link = (s: string) =>
      label(`${(wide ? "         " : "       ") + s}  `, ice);
    const connection = next
      ? stack(
          next.walking
            ? row(link("┆"), label(`Walk ${duration(next.walking)}`, ice))
            : link("┆"),
          row(
            link("┆"),
            label(
              ` ${duration(next.minutes)} change `,
              active ? navy : gray,
              active ? yellow : undefined,
              true
            ),
            label(
              `  ${item.arrTrack} → ${next.to.track}`,
              active ? yellow : gray,
              undefined,
              true
            )
          ),
          link("┆")
        )
      : Box.nullBox;
    return [
      stack(
        station(item, "depart", item === leg),
        row(
          link("│"),
          item === leg
            ? badge(item.line, true)
            : label(` ${item.line} `, navy, ice, true),
          label(
            !wide && !change && item === leg
              ? `  ${item.via.length} ${item.via.length === 1 ? "stop" : "stops"}`
              : `  ${duration(minutesBetween(item.start, item.arrive))}`,
            gray
          )
        ),
        wide
          ? row(
              link("│"),
              label(
                item.via.length
                  ? `${item.via.length} intermediate stops`
                  : "Nonstop",
                gray
              )
            )
          : Box.nullBox,
        station(item, "arrive", active),
        connection
      ),
    ];
  });
  const path = stack(...segments);
  const room = height - (wide ? 3 : 2);
  if (!change && path.rows > room && path.rows <= height) return path;
  if (room < 9 && change)
    return stack(
      change.walking && height < 6 ? Box.nullBox : title,
      station(change.from, "arrive", true),
      label(
        `   ${duration(change.minutes)} change    ${change.from.arrTrack} → ${leg.track}`,
        yellow
      ),
      change.walking
        ? label(
            `   Walk ${duration(change.walking)} · ${duration(change.minutes - change.walking)} spare`,
            ice
          )
        : Box.nullBox,
      station(leg, "depart", true),
      row(badge(leg.line, true), label(leg.end, ice))
    );
  const offset = Math.max(
    0,
    Math.min(
      path.rows - room,
      firstRide + (index + 1) * step - Math.floor(room / 2)
    )
  );
  const route = fit(
    Box.cropHeight(path, offset, Math.max(0, room)),
    routeWidth
  );
  if (!wide || !change) return stack(title, gap(), route);
  const left = change.from;
  const column = width - routeWidth - 6;
  const details = stack(
    label(`Transfer ${index + 1} of ${changes.length}`, gray),
    gap(),
    label(leg.origin, white, undefined, true),
    gap(),
    between(
      column,
      label(`${formatTime(left.arrive)}   Arrive`, ice),
      label(`${formatTime(leg.start)}   Depart`, ice)
    ),
    gap(),
    row(
      Box.alignHoriz(platform(left.arrTrack), Box.center1, 14),
      Box.alignVert(label("────────→", yellow), Box.center1, 4),
      Box.alignHoriz(platform(leg.track), Box.center1, 14)
    ),
    gap(),
    between(
      column,
      label(`  Platform ${left.arrTrack}`, gray),
      label(`Platform ${leg.track}  `, gray)
    ),
    gap(),
    row(
      label(` ${duration(change.minutes)} `, navy, yellow, true),
      label(
        change.walking ? "  including walk" : "  to change platforms",
        yellow,
        undefined,
        true
      )
    ),
    gap(),
    divider(column),
    gap(),
    between(
      column,
      label(`${leg.line}   ${leg.destination}`, white, undefined, true),
      label(formatTime(leg.start), ice)
    ),
    label(`${leg.via.length} intermediate stops`, gray)
  );
  return stack(
    title,
    divider(width),
    gap(),
    row(
      route,
      stack(
        ...Array.from({ length: details.rows }, () => label("  │   ", rule))
      ),
      details
    )
  );
}
