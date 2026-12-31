import * as Box from "effect-boxes/Box";
import {
  badge,
  between,
  gap,
  gray,
  ink,
  label,
  mint,
  navy,
  row,
  rule,
  slate,
  stack,
  type Tile,
  type ViewInput,
  white,
  yellow,
} from "./Layout.ts";
import { type Coach, formatTime } from "./Model.ts";

export function train(input: ViewInput) {
  const cars = input.formation?.coaches ?? [];
  const matches = (car: Coach) =>
    (input.coachClass === 1 ? car.first : car.second) &&
    (!input.bikes || car.bike);
  const groups = Array.from(new Set(cars.map((car) => car.sector)), (name) => {
    const coaches = cars.filter((car) => car.sector === name);
    return { name, coaches, matching: coaches.filter(matches) };
  });
  const sectors = groups
    .filter((g) => g.matching.length)
    .map((g) => g.name)
    .join(" + ");
  const count = cars.filter(matches).length;
  const cabin = input.coachClass === 1 ? "1st class" : "2nd class";
  const filter = input.bikes ? `${cabin} with bike facilities` : cabin;
  const compactFilter = input.bikes ? `${cabin} + bikes` : cabin;
  return {
    groups,
    count,
    total: cars.length,
    sectors,
    filter,
    compactFilter,
    matches,
  };
}

// Reserve space for an ellipsis so a partial number cannot point to another coach.
export function coachNumbers(cells: readonly Tile[], width: number): Tile {
  const visible: Tile[] = [];
  let remaining = width;
  for (const [index, cell] of cells.entries()) {
    const reserve = index === cells.length - 1 ? 0 : 2;
    if (cell.cols + reserve > remaining) {
      visible.push(label("…", gray));
      break;
    }
    visible.push(cell);
    remaining -= cell.cols + 1;
  }
  return Box.hsep(visible, 1, Box.top);
}

type Consist = {
  readonly diagram: Tile;
  readonly showsClasses: boolean;
};

const coachClasses = (car: Coach): string => {
  if (car.first) return car.second ? "1+2" : " 1 ";
  return car.second ? " 2 " : " – ";
};

export function consist(
  input: ViewInput,
  width: number,
  detail: boolean
): Consist {
  const { groups, matches } = train(input);
  const groupWidth = Math.floor(width / Math.max(1, groups.length));
  const horizontal =
    width >= 86 &&
    groups.every(
      (g) =>
        groupWidth >= Math.max(22, g.coaches.length * 5) &&
        g.coaches.every((car) => Box.line(car.number).cols <= 3)
    );
  const sections = groups.map(({ name, coaches, matching }, index) => {
    const focus = detail && index === input.sector;
    const color = focus ? yellow : matching.length ? mint : gray;
    const cars = coaches.map((car) => {
      const hit = matches(car),
        fg = hit ? navy : gray,
        bg = hit ? mint : slate;
      const id = Box.line(car.number);
      const number = Box.alignHoriz(id, Box.center1, Math.max(3, id.cols));
      if (!detail || !horizontal)
        return ink(
          horizontal ? Box.alignHoriz(number, Box.center1, 4) : number,
          fg,
          bg,
          true
        );
      return stack(
        label("┌───┐", hit ? mint : rule),
        ink(row(Box.line("│"), number, Box.line("│")), fg, bg, true),
        label(`│${coachClasses(car)}│`, fg, bg),
        label("└─┬─┘", hit ? mint : rule)
      );
    });
    if (!horizontal) {
      const sector = row(badge(name, focus), label(" "));
      const count = label(
        matching.length ? `${matching.length} match` : "—",
        color
      );
      const numbers = coachNumbers(cars, width - sector.cols - count.cols - 1);
      return between(width, row(sector, numbers), count);
    }
    const heading = label(
      `┌──── Sector ${name} ─────┐`,
      color,
      undefined,
      true
    );
    return stack(
      Box.alignHoriz(heading, Box.center1, groupWidth),
      Box.alignHoriz(
        Box.hsep(cars, detail ? 0 : 1, Box.top),
        Box.center1,
        groupWidth
      )
    );
  });
  return {
    diagram: horizontal ? row(...sections) : Box.vsep(sections, 1, Box.left),
    showsClasses: horizontal && detail,
  };
}

export function preview(input: ViewInput, width: number): Tile {
  const first = input.pin?.legs.find((leg) => leg.kind === "ride");
  if (!first) return Box.nullBox;
  const wide = width >= 86;
  const title = between(
    width,
    wide
      ? row(
          badge("A", false),
          label(" Pinned departure     ", gray),
          label(
            `${formatTime(first.start)}   ${first.line}  →  ${first.destination}`,
            white,
            undefined,
            true
          )
        )
      : label(`Pinned   ${first.line}`, white, undefined, true),
    label(` Platform ${first.track} `, navy, white, true)
  );
  const { count, sectors, filter } = train(input);
  if (!input.formation?.coaches.length) return title;
  const summary = between(
    width,
    label(wide ? filter : "2nd class bike sectors", mint),
    label(
      wide
        ? `${count} matching coaches  ·  Sectors ${sectors || "—"}`
        : sectors || "—",
      mint,
      undefined,
      true
    )
  );
  return wide
    ? stack(title, gap(), consist(input, width, false).diagram, gap(), summary)
    : stack(title, gap(), summary);
}
