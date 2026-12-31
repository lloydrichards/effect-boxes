import { Boxes } from "@effect-boxes/ui";
import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Formation, Journey } from "./Model";
import { view } from "./Views";

const Keys = UiSchema.TaggedEnum({ Key: { name: Schema.String } });

const firstChange = (route: Journey): number => {
  const first = route.legs.findIndex((leg) => leg.kind === "ride");
  const next = route.legs.findIndex(
    (leg, i) => leg.kind === "ride" && i > first
  );
  return next < 0 ? Math.max(0, first) : next;
};

// Keep keyboard focus and the transfer cursor in the detail child while its
// parent owns the request. A new size only changes presentation props.
export const Detail = Boxes.component({
  name: "JourneyDetail",
  props: Schema.Struct({
    width: Schema.Finite,
    rows: Schema.Finite,
    mode: Schema.Literals(["Live", "Recorded"]),
    anchor: Schema.Finite,
    selected: Journey,
    pin: Schema.NullOr(Journey),
    panel: Schema.Literals(["coaches", "transfers"]),
    formation: Schema.NullOr(Formation),
    error: Schema.String,
    busy: Schema.Boolean,
  }),
  model: Schema.Struct({
    bikes: Schema.Boolean,
    coachClass: Schema.Finite,
    sector: Schema.Finite,
    legIndex: Schema.Finite,
    stops: Schema.Boolean,
    stopIndex: Schema.Finite,
  }),
  message: Keys,
  events: Keys,
}).make({
  init: ({ props }) => ({
    bikes: true,
    coachClass: 2,
    sector: 0,
    legIndex: firstChange(props.selected),
    stops: false,
    stopIndex: 0,
  }),
  update: {
    Key: ($, { name }) => {
      const { panel, selected, formation } = $.props;
      const { sector, bikes, legIndex, stops } = $.model;
      if (name === "escape" && stops) return $.evolve({ stops: false });
      const delta = name === "up" ? -1 : name === "down" ? 1 : 0;
      if (stops && delta) {
        const last = (selected.legs[legIndex]?.via.length ?? 0) - 1;
        return $.evolve({
          stopIndex: Math.max(0, Math.min(last, $.model.stopIndex + delta)),
        });
      }
      if (panel === "coaches") {
        if (
          !formation?.coaches.length &&
          name !== "escape" &&
          name !== "q" &&
          name !== "r"
        )
          return $.model;
        if (name === "b") return $.evolve({ bikes: !bikes });
        if (name === "1" || name === "2")
          return $.evolve({ coachClass: Number(name) });
        if (delta) {
          const count = new Set(formation?.coaches.map((c) => c.sector)).size;
          return count
            ? $.evolve({ sector: (sector + delta + count) % count })
            : $.model;
        }
      } else if (!stops) {
        if (name === "enter" || name === "return")
          return $.evolve({ stops: true, stopIndex: 0 });
        if (delta) {
          const positions = selected.legs.flatMap((leg, i) =>
            leg.kind === "ride" ? [String(i)] : []
          );
          const target = Boxes.moveFocus(positions, String(legIndex), delta);
          return target === undefined
            ? $.model
            : $.evolve({ legIndex: Number(target) });
        }
      }
      return $.emit(Keys.Key({ name }));
    },
  },
  view: (h, model) =>
    h.box
      .focused(true)
      .on("key", ({ key }) => Keys.Key({ name: key.name.toLowerCase() }))
      .value(
        view({
          ...h.props,
          ...model,
          panel: model.stops ? "stops" : h.props.panel,
          minimum: 0,
          draft: null,
          pinMinimum: 0,
          journeys: [],
        })
      ),
});
