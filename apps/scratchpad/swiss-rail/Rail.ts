import { Boxes, BoxesHost } from "@effect-boxes/ui";
import { Clock, Effect, Option, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { Formation, Journey, Leg, type RailData } from "./Model";
import { recorded, recordedAnchor } from "./Recorded";
import { view } from "./Views";

const Size = Schema.Struct({ width: Schema.Finite, rows: Schema.Finite });
const Model = Schema.Struct({
  anchor: Schema.Finite,
  minimum: Schema.Finite,
  draft: Schema.NullOr(Schema.Finite),
  retryAnchor: Schema.Finite,
  pin: Schema.NullOr(Journey),
  pinMinimum: Schema.Finite,
  journeys: Schema.Array(Journey),
  selected: Schema.NullOr(Schema.String),
  panel: Schema.Literals(["journeys", "coaches", "transfers"]),
  busy: Schema.Boolean,
  searched: Schema.Boolean,
  error: Schema.String,
  revision: Schema.Finite,
  preview: Schema.NullOr(Formation),
  formation: Schema.NullOr(Formation),
  loading: Schema.Boolean,
  problem: Schema.String,
  request: Schema.Finite,
});
type Model = typeof Model.Type;
const Msg = UiSchema.TaggedEnum({
  Key: { name: Schema.String },
  Results: {
    revision: Schema.Finite,
    anchor: Schema.Finite,
    minimum: Schema.Finite,
    journeys: Schema.Array(Journey),
  },
  Failed: {
    anchor: Schema.Finite,
    revision: Schema.Finite,
    error: Schema.String,
    minimum: Schema.Finite,
  },
  Coaches: {
    request: Schema.Finite,
    formation: Schema.NullOr(Formation),
    problem: Schema.String,
  },
});
const Events = UiSchema.TaggedEnum({ Quit: {} });
const choices = (model: Model) =>
  model.pin
    ? [model.pin, ...model.journeys.filter((j) => j.id !== model.pin?.id)]
    : model.journeys;
const selected = (model: Model) =>
  choices(model).find((j) => j.id === model.selected) ?? null;

const makeProgram = (data: RailData, anchor: number) => {
  const mode = data.mode;
  const Search = Command.make(
    "FindConnections",
    {
      args: {
        revision: Schema.Finite,
        minimum: Schema.Finite,
        anchor: Schema.NullOr(Schema.Finite),
      },
      mode: "switch",
    },
    ({ revision, minimum, anchor: at }) =>
      Effect.flatMap(
        at === null ? Clock.currentTimeMillis : Effect.succeed(at),
        (anchor) =>
          data.search(minimum, anchor).pipe(
            Effect.match({
              onSuccess: (journeys) =>
                Msg.Results({ revision, minimum, anchor, journeys }),
              onFailure: (error) =>
                Msg.Failed({ revision, minimum, error, anchor }),
            })
          )
      )
  );
  const Load = Command.make(
    "LoadFormation",
    { args: { request: Schema.Finite, leg: Leg }, mode: "switch" },
    ({ request, leg }) =>
      data.formation(leg).pipe(
        Effect.match({
          onSuccess: (formation) =>
            Msg.Coaches({ request, formation, problem: "" }),
          onFailure: (problem) =>
            Msg.Coaches({ request, formation: null, problem }),
        })
      )
  );
  const Rail = Boxes.component({
    name: "SwissRail",
    props: Size,
    model: Model,
    message: Msg,
    events: Events,
  }).make({
    init: ($) =>
      $.set({
        anchor,
        minimum: 6,
        retryAnchor: anchor,
        draft: null,
        pin: null,
        pinMinimum: 6,
        journeys: [],
        selected: null,
        panel: "journeys",
        busy: true,
        searched: false,
        error: "",
        revision: 0,
        formation: null,
        preview: null,
        loading: false,
        problem: "",
        request: 0,
      }).run(Search.make({ anchor, minimum: 6, revision: 0 })),
    update: {
      Results: ($, { revision, anchor, minimum, journeys }) => {
        if (revision !== $.model.revision) return $.model;
        const refresh = anchor !== $.model.anchor;
        const same =
          minimum === $.model.minimum
            ? journeys.find((j) => j.id === $.model.selected)
            : undefined;
        const pin =
          journeys.find((j) => j.id === $.model.pin?.id) ?? $.model.pin;
        const focus =
          same?.id ??
          journeys[0]?.id ??
          (refresh ? null : ($.model.pin?.id ?? null));
        const result = $.evolve({
          minimum,
          anchor,
          journeys,
          selected: focus,
          pin,
          searched: true,
          draft: null,
          busy: false,
          error: "",
        });
        return refresh
          ? result
              .evolve({
                pin: null,
                preview: null,
                formation: null,
                loading: false,
                request: $.model.request + 1,
              })
              .run(Command.interrupt(Load))
          : result;
      },
      Failed: ($, { revision, error, minimum, anchor }) =>
        revision !== $.model.revision
          ? $.model
          : $.evolve({
              busy: false,
              error,
              draft: minimum,
              retryAnchor: anchor,
            }),
      Coaches: ($, { request, formation, problem }) => {
        if (request !== $.model.request) return $.model;
        const isPin =
          $.model.panel !== "coaches" || $.model.selected === $.model.pin?.id;
        return $.evolve({
          loading: false,
          problem,
          formation,
          preview: isPin ? formation : $.model.preview,
        });
      },
      Key: ($, { name }) => {
        const m = $.model;
        if (name === "q") return $.emit(Events.Quit());
        const journey = selected(m);
        const request = m.request + 1;
        const revision = m.revision + 1;
        const leg = journey?.legs.find((l) => l.kind === "ride");
        if (name === "left" || name === "right")
          return $.evolve({ revision, busy: true }).run(
            Search.make({
              revision,
              minimum: name === "left" ? 6 : 7,
              anchor: m.anchor,
            })
          );
        if (m.busy) return m;
        if (name === "up" || name === "down") {
          const ids = choices(m).map((j) => j.id);
          return $.evolve({
            selected:
              Boxes.moveFocus(ids, m.selected ?? "", name === "up" ? -1 : 1) ??
              null,
          });
        }
        if (!journey) return m;
        if (name === "p" && journey.id !== m.pin?.id) {
          const pinned = $.evolve({
            pin: journey,
            pinMinimum: m.minimum,
            preview: null,
            problem: "",
            request,
            loading: !!leg,
          });
          return leg
            ? pinned.run(Load.make({ request, leg }))
            : pinned.run(Command.interrupt(Load));
        }
        return m;
      },
    },
    view: (h, m) =>
      h.box
        .focused(true)
        .on("key", ({ key }) => Msg.Key({ name: key.name.toLowerCase() }))
        .value(
          view({
            ...h.props,
            ...m,
            mode,
            selected: selected(m),
            formation: m.preview,
            bikes: true,
            sector: 0,
            coachClass: 2,
            legIndex: 0,
          })
        ),
  });
  return BoxesHost.run(
    Rail,
    ({ columns, rows }) => ({ width: Math.max(0, columns - 1), rows }),
    () => Option.some(undefined)
  );
};

export const runRail = (data: RailData = recorded) =>
  Effect.flatMap(Clock.currentTimeMillis, (now) =>
    makeProgram(data, data.mode === "Live" ? now : recordedAnchor)
  );
