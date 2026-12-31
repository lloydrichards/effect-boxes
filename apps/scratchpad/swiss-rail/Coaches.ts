import * as Box from "effect-boxes/Box";
import {
  between,
  divider,
  gap,
  gray,
  ice,
  label,
  mint,
  navy,
  row,
  stack,
  type Tile,
  type ViewInput,
  white,
  yellow,
} from "./Layout.ts";
import { formatTime, transfers } from "./Model.ts";
import { coachNumbers, consist, train } from "./Train.ts";

const notices = {
  pending: "Coach information pending",
  none: "No coach data for this departure",
  unsupported: "Coach lookup unsupported",
  unknown: "Coach information unavailable",
  available: "No coaches listed",
};

export function coaches(input: ViewInput, width: number, height: number): Tile {
  const first = input.selected?.legs.find((l) => l.kind === "ride");
  if (!first) return label("No train on this journey");
  const wide = width >= 86,
    short = height < 14;
  const boarding = between(
    width,
    label(
      wide
        ? `Boarding at ${first.origin}`
        : `${formatTime(first.start)}   ${first.line}`,
      white,
      undefined,
      true
    ),
    label(` Platform ${first.track} `, navy, white, true)
  );
  const towards = between(
    width,
    label(
      wide
        ? `${first.line}  →  ${first.destination}`
        : `Towards ${first.destination}`,
      ice
    ),
    label(wide ? `${formatTime(first.start)} departure` : "", yellow)
  );
  const title = short
    ? boarding
    : stack(boarding, wide ? gap() : Box.nullBox, towards, gap());
  const { groups, count, total, filter, compactFilter, sectors } = train(input);
  if (!total)
    return stack(
      title,
      input.error || input.busy
        ? Box.nullBox
        : label(notices[input.formation?.status ?? "unknown"], yellow)
    );
  const summary = between(
    width,
    label(
      input.bikes ? " Bike facilities " : " All facilities ",
      navy,
      mint,
      true
    ),
    label(`${count} of ${total}${wide ? " coaches match" : ""}`, gray)
  );
  const group = groups[input.sector] ?? groups[0];
  const sector = label(
    `Sector ${group?.name ?? "–"}   `,
    yellow,
    undefined,
    true
  );
  const numbers =
    group?.matching.map((car) => label(car.number, yellow, undefined, true)) ??
    [];
  const available = width - sector.cols;
  const spaced = Box.hsep(numbers, 2, Box.top);
  const focus = row(
    sector,
    !numbers.length
      ? label("No matches", yellow)
      : spaced.cols <= available
        ? spaced
        : coachNumbers(numbers, available)
  );
  const countText = label(`${count} of ${total}`, gray);
  const caption = wide
    ? label(`Matching coaches in ${sectors || "no sectors"}`, mint)
    : countText;
  const selected =
    focus.cols + caption.cols < width
      ? between(width, focus, caption)
      : wide
        ? focus
        : stack(focus, countText);
  const note = label("Bike space depends on availability.", gray);
  const { diagram: cars, showsClasses } = consist(input, width, true);
  const list = label(sectors || "—", mint);
  const filters = label(
    Box.line(filter).cols + list.cols < width ? filter : compactFilter,
    mint,
    undefined,
    true
  );
  const matches =
    filters.cols + list.cols < width ? between(width, filters, list) : filters;
  if (short || height < cars.rows + 10)
    return stack(boarding, summary, matches, focus, note);
  if (!wide)
    return stack(
      title,
      matches,
      divider(width),
      gap(),
      cars,
      gap(),
      selected,
      gap(),
      note
    );
  const next = input.selected && transfers(input.selected)[0];
  const change = next
    ? stack(
        between(
          width,
          row(
            label(`Change at ${next.from.end}    `),
            label(
              `${formatTime(next.from.arrive)}   Platform ${next.from.arrTrack}    →    ${formatTime(next.to.start)}   Platform ${next.to.track}`,
              ice
            )
          ),
          label(`${next.minutes} min`, yellow)
        ),
        gap(),
        label(`Next service     ${next.to.line}   ${next.to.destination}`, gray)
      )
    : Box.nullBox;
  return stack(
    title,
    divider(width),
    gap(),
    summary,
    matches,
    cars,
    label("═".repeat(width), gray),
    gap(),
    selected,
    gap(),
    showsClasses ? row(label("Coach number above class. ", gray), note) : note,
    gap(),
    divider(width),
    gap(),
    change
  );
}
