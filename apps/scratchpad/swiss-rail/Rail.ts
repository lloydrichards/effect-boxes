import { Boxes, BoxesHost } from "@effect-boxes/ui";
import { Array, Clock, Effect, Option, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import {
  boardingLeg,
  canPin,
  choices,
  coachRetry,
  searchState,
} from "./Controls";
import { Detail } from "./Detail";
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
type Step = Component.Step<Model, typeof Msg.Type, typeof Events.Type>;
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
                Msg.Failed({ revision, minimum, error: error.message, anchor }),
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
            Msg.Coaches({ request, formation: null, problem: problem.message }),
        })
      )
  );

  function loadCoaches($: Step, leg: Leg) {
    const request = $.model.request + 1;
    return $.evolve({
      panel: "coaches",
      loading: true,
      problem: "",
      formation: null,
      request,
    }).run(Load.make({ request, leg }));
  }

  function detailKey($: Step, name: string) {
    const m = $.model;
    if (name === "escape") {
      const exit = $.evolve({ panel: "journeys" });
      return m.panel === "coaches"
        ? exit
            .evolve({ loading: false, problem: "", request: m.request + 1 })
            .run(Command.interrupt(Load))
        : exit;
    }
    if (name !== "r" || m.panel !== "coaches") return m;
    const leg = coachRetry({
      selected: selected(m),
      mode,
      busy: m.loading,
      error: m.problem,
      formation: m.formation,
    });
    return leg ? loadCoaches($, leg) : m;
  }

  function pinJourney($: Step, journey: Journey, leg: Leg | undefined) {
    const m = $.model;
    const request = m.request + 1;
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

  function journeyKey($: Step, name: string) {
    const m = $.model;
    if (name === "up" || name === "down") {
      const ids = choices(m).map((j) => j.id);
      return $.evolve({
        selected:
          Boxes.moveFocus(ids, m.selected ?? "", name === "up" ? -1 : 1) ??
          null,
      });
    }
    const journey = selected(m);
    if (!journey) return m;
    if (name === "enter") return $.evolve({ panel: "transfers" });
    const leg = boardingLeg(journey);
    if (name === "p" && canPin(journey, m.pin))
      return pinJourney($, journey, leg);
    if (name !== "b" || !leg) return m;
    if (m.pin?.id === journey.id && (m.loading || m.preview))
      return $.evolve({ panel: "coaches", formation: m.preview, problem: "" });
    return loadCoaches($, leg);
  }

  function search($: Step, minimum: number, at: number | null) {
    const revision = $.model.revision + 1;
    return $.evolve({ revision, busy: true, error: "", draft: minimum }).run(
      Search.make({ revision, minimum, anchor: at })
    );
  }

  function changeMinimum($: Step, name: "left" | "right") {
    const m = $.model;
    if (mode === "Recorded")
      return search($, name === "left" ? 6 : 7, m.anchor);
    const draft = Math.max(
      0,
      Math.min(60, (m.draft ?? m.minimum) + (name === "left" ? -1 : 1))
    );
    return $.evolve({
      draft,
      error: "",
      busy: false,
      revision: m.revision + 1,
    }).run(Command.interrupt(Search));
  }

  function searchKey($: Step, name: string) {
    const m = $.model;
    if (name === "escape")
      return $.evolve({
        busy: false,
        error: m.searched ? "" : "Search cancelled",
        draft: null,
        revision: m.revision + 1,
      }).run(Command.interrupt(Search));
    if (name === "left" || name === "right") return changeMinimum($, name);
    const minimum = m.draft ?? m.minimum;
    switch (searchState(m)) {
      case "retry":
        return name === "r" ? search($, minimum, m.retryAnchor) : m;
      case "busy":
        return m;
      case "editing":
        return name === "enter" ? search($, minimum, m.anchor) : m;
      case "ready":
        break;
    }
    return name === "r" && mode === "Live"
      ? search($, minimum, null)
      : journeyKey($, name);
  }

  const Rail = Boxes.component({
    name: "SwissRail",
    props: Size,
    model: Model,
    message: Msg,
    events: Events,
    children: ({ props, model }) => {
      const journey = selected(model);
      return {
        detail:
          model.panel !== "journeys" &&
          journey !== null &&
          Component.child(Detail, {
            props: {
              ...props,
              selected: journey,
              pin: model.pin,
              mode,
              anchor: model.anchor,
              panel: model.panel,
              formation: model.formation,
              busy: model.panel === "coaches" && model.loading,
              error: model.panel === "coaches" ? model.problem : "",
            },
            onEmit: ({ name }) => Msg.Key({ name }),
          }),
      };
    },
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
      Results: ($, { revision, anchor, minimum, journeys: results }) => {
        if (revision !== $.model.revision) return $.model;
        // Keyboard focus, pins and the timeline all use the same journey ID.
        const journeys = Array.dedupeWith(results, (a, b) => a.id === b.id);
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
        if (name === "q") return $.emit(Events.Quit());
        if ($.model.panel !== "journeys") return detailKey($, name);
        return searchKey($, name === "return" ? "enter" : name);
      },
    },
    view: (h, m) =>
      m.panel !== "journeys"
        ? h.column.children(h.children.detail())
        : h.box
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
