import { Boxes, BoxesHost } from "@effect-boxes/ui";
import {
  Array,
  Clock,
  Effect,
  Match,
  Number,
  Option,
  Schema,
  String,
  type Terminal,
} from "effect";
import { Command, type Component, UiSchema } from "effect/ui";
import { live } from "./Live";
import {
  type Editor,
  emptyEditor,
  hasBoard,
  initialModel,
  Journey,
  Model,
  type RailData,
  Route,
  sameJourney,
  selectedStation,
  Station,
} from "./Model";
import { scrollLimit } from "./Timeline";
import { view } from "./Views";

export const Msg = UiSchema.TaggedEnum({
  Key: { name: Schema.String, text: Schema.String },
  Matches: { revision: Schema.Int, matches: Schema.Array(Station) },
  Results: {
    revision: Schema.Int,
    journeys: Schema.Array(Journey),
    checked: Schema.Finite,
  },
  Failed: { revision: Schema.Int, error: Schema.String },
});

const Events = UiSchema.TaggedEnum({ Quit: {} });

type Step = Component.Step<Model, typeof Msg.Type, typeof Events.Type>;

const move = (index: number, size: number, name: string) =>
  (index + size + (name === "up" ? -1 : 1)) % size;

const graphemes = new Intl.Segmenter();

const keyMessage = ({ key, input }: Terminal.UserInput) => {
  const name = key.name === "return" ? "enter" : String.toLowerCase(key.name);
  const raw = key.ctrl || key.meta ? "" : Option.getOrElse(input, () => "");

  return Msg.Key({
    name,
    text: String.replace(raw, /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu, ""),
  });
};

const makeRail = (data: RailData) => {
  // Switching cancels both the debounce timer and the fetch it owns.
  const Lookup = Command.make(
    "LookupStation",
    {
      args: { revision: Schema.Int, query: Schema.String },
      mode: "switch",
    },
    ({ revision, query }) =>
      Effect.sleep("300 millis").pipe(
        Effect.andThen(() => data.stations(query)),
        Effect.match({
          onSuccess: (matches) => Msg.Matches({ revision, matches }),
          onFailure: (e) => Msg.Failed({ revision, error: e.message }),
        })
      )
  );

  const Search = Command.make(
    "FindDepartures",
    {
      args: { revision: Schema.Int, route: Route },
      mode: "switch",
    },
    ({ revision, route }) =>
      data.search(route).pipe(
        Effect.matchEffect({
          onSuccess: (journeys) =>
            Effect.map(Clock.currentTimeMillis, (checked) =>
              Msg.Results({ revision, journeys, checked })
            ),
          onFailure: (e) =>
            Effect.succeed(Msg.Failed({ revision, error: e.message })),
        })
      )
  );

  const Rail = Boxes.component({
    name: "SwissRail",
    props: Schema.Struct({ width: Schema.Int, rows: Schema.Int }),
    model: Model,
    message: Msg,
    events: Events,
  }).make({
    init: ($) => $.set(initialModel),
    update: {
      Key: ($, { name, text }) => {
        const { draft, editor } = $.model;

        if (draft && editor) return edit($, draft, editor, name, text);

        if (name === "q") return $.emit(Events.Quit());

        return draft
          ? routeKey($, draft, name)
          : boardKey($, name, $.props.rows);
      },
      // A result can already be queued when its command is interrupted.
      Matches: ($, { revision, matches }) => {
        const { editor } = $.model;

        return editor && revision === $.model.revision
          ? $.evolve({ editor: { ...editor, matches, pending: false } })
          : $.model;
      },
      Failed: ($, { revision, error }) => {
        const { editor } = $.model;

        if (revision !== $.model.revision) return $.model;

        return editor
          ? $.evolve({ editor: { ...editor, pending: false, error } })
          : $.evolve({ busy: false, error });
      },
      Results: ($, { revision, journeys, checked }) => {
        const m = $.model;

        if (m.revision !== revision) return m;
        const previous = m.journeys[m.selected];

        const selected = previous
          ? Array.findFirstIndex(journeys, (trip) =>
              sameJourney(trip, previous)
            )
          : Option.none();

        return $.evolve({
          busy: false,
          checked,
          error: "",
          journeys,
          selected: Option.getOrElse(selected, () => 0),
        });
      },
    },
    view: (h, model) =>
      h.box.focused(true).on("key", keyMessage).value(view(model, h.props)),
  });

  const edit = (
    $: Step,
    draft: Route,
    editor: Editor,
    name: string,
    text: string
  ) => {
    const { field } = $.model;
    const revision = $.model.revision + 1;
    const { matches, index } = editor;

    const lookup = (query: string) => {
      const trimmed = String.trim(query);
      const pending = trimmed.length >= 2;

      return $.evolve({
        revision,
        editor: { ...emptyEditor, query, pending },
      }).run(
        pending
          ? Lookup.make({ revision, query: trimmed })
          : Command.interrupt(Lookup)
      );
    };

    return Match.value(name).pipe(
      Match.when("escape", () =>
        $.evolve({ editor: null, revision }).run(Command.interrupt(Lookup))
      ),
      Match.whenOr("up", "down", () =>
        matches.length
          ? $.evolve({
              editor: { ...editor, index: move(index, matches.length, name) },
            })
          : $.model
      ),
      Match.when("enter", () => {
        if (editor.error) return lookup(editor.query);
        const station = selectedStation($.model);

        if (Option.isNone(station)) return $.model;

        return $.evolve({
          draft: { ...draft, [field]: station.value },
          field: field === "from" ? "to" : "find",
          editor: null,
          revision,
        });
      }),
      Match.when("backspace", () => {
        const { query } = editor;
        const last = graphemes.segment(query).containing(query.length - 1);

        return lookup(String.slice(query, 0, last?.index));
      }),
      Match.orElse(() =>
        text ? lookup(String.slice(editor.query + text, 0, 100)) : $.model
      )
    );
  };

  const search = ($: Step) => {
    const { draft } = $.model;
    const route = draft ?? $.model.route;
    const revision = $.model.revision + 1;

    const next = $.evolve({
      route,
      draft: null,
      revision,
      busy: true,
    }).run(Search.make({ revision, route }));

    return draft
      ? next.evolve({ journeys: [], selected: 0, checked: null, error: "" })
      : next;
  };

  const routeKey = ($: Step, draft: Route, name: string) => {
    const { field } = $.model;

    return Match.value(name).pipe(
      Match.when("escape", () =>
        hasBoard($.model) ? $.evolve({ draft: null }) : $.model
      ),
      Match.when("s", () =>
        $.evolve({ draft: { from: draft.to, to: draft.from } })
      ),
      Match.whenOr("up", "down", () =>
        $.evolve({
          field:
            Boxes.moveFocus<Model["field"]>(
              ["from", "to", "find"],
              field,
              name === "up" ? -1 : 1
            ) ?? field,
        })
      ),
      Match.when("enter", () =>
        field === "find" ? search($) : $.evolve({ editor: emptyEditor })
      ),
      Match.orElse(() => $.model)
    );
  };

  const boardKey = ($: Step, name: string, rows: number) => {
    const { offset, journeys, selected, busy, route, revision } = $.model;

    if (offset !== null) {
      if (name === "escape") return $.evolve({ offset: null });
      const trip = journeys[selected];

      if (!trip || (name !== "up" && name !== "down")) return $.model;
      const limit = scrollLimit(trip, rows);
      const next = Number.min(offset, limit) + (name === "up" ? -1 : 1);

      return $.evolve({
        offset: Number.clamp(next, { minimum: 0, maximum: limit }),
      });
    }

    return Match.value({ name, busy }).pipe(
      Match.when({ name: "escape", busy: true }, () =>
        $.evolve({
          revision: revision + 1,
          busy: false,
          draft: hasBoard($.model) ? null : route,
          field: "find",
        }).run(Command.interrupt(Search))
      ),
      Match.when({ name: "c" }, () =>
        $.evolve({
          draft: route,
          field: "from",
          busy: false,
          revision: revision + 1,
        }).run(Command.interrupt(Search))
      ),
      Match.when({ busy: true }, () => $.model),
      Match.when({ name: "r" }, () => search($)),
      Match.when({ name: Match.is("up", "down") }, () =>
        journeys.length
          ? $.evolve({ selected: move(selected, journeys.length, name) })
          : $.model
      ),
      Match.when({ name: "enter" }, () =>
        journeys.length ? $.evolve({ offset: 0 }) : $.model
      ),
      Match.orElse(() => $.model)
    );
  };

  return { Rail, Lookup };
};

export const { Rail, Lookup } = makeRail(live);

export const runRail = (
  data?: RailData
): Effect.Effect<void, BoxesHost.RunError, Terminal.Terminal> => {
  return BoxesHost.run(
    data ? makeRail(data).Rail : Rail,
    ({ columns, rows }) => ({ width: Number.max(0, columns - 1), rows }),
    () => Option.some(undefined)
  );
};
