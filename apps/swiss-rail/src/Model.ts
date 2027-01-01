import {
  Array,
  Data,
  type Effect,
  Equivalence,
  Number,
  Option,
  Schema,
  String,
} from "effect";

export const Station = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  icon: Schema.optionalKey(Schema.String),
});

export type Station = typeof Station.Type;

export const Route = Schema.Struct({ from: Station, to: Station });

export type Route = typeof Route.Type;

export const initialRoute: Route = {
  from: { id: "8503000", name: "Zürich HB" },
  to: { id: "8507380", name: "Grindelwald" },
};

const Leg = Schema.Struct({
  walk: Schema.Boolean,
  start: Schema.Finite,
  arrive: Schema.Finite,
  origin: Schema.String,
  end: Schema.String,
  track: Schema.String,
  arrTrack: Schema.String,
  line: Schema.String,
});

export type Leg = typeof Leg.Type;

export const Journey = Schema.Struct({
  legs: Schema.NonEmptyArray(Leg),
  start: Schema.Finite,
  arrive: Schema.Finite,
});

export type Journey = typeof Journey.Type;

// A platform update should keep the same journey selected.
export const sameJourney: Equivalence.Equivalence<Journey> = Equivalence.Struct(
  {
    legs: Equivalence.Array(
      Equivalence.Struct({
        start: Equivalence.Number,
        arrive: Equivalence.Number,
        origin: Equivalence.String,
        end: Equivalence.String,
        line: Equivalence.String,
      })
    ),
  }
);

export class RailError extends Data.TaggedError("RailError")<{
  readonly reason: "Transport" | "Http" | "Timeout" | "Decode" | "InvalidData";
  readonly message: string;
  readonly cause?: unknown;
}> {}

export type RailData = {
  readonly stations: (
    query: string
  ) => Effect.Effect<ReadonlyArray<Station>, RailError>;
  readonly search: (
    route: Route
  ) => Effect.Effect<ReadonlyArray<Journey>, RailError>;
};

export const Editor = Schema.Struct({
  query: Schema.String,
  matches: Schema.Array(Station),
  index: Schema.Int,
  pending: Schema.Boolean,
  error: Schema.String,
});

export type Editor = typeof Editor.Type;

export const Model = Schema.Struct({
  // Keep the confirmed route and board intact until the user submits the draft.
  route: Route,
  draft: Schema.NullOr(Route),
  field: Schema.Literals(["from", "to", "find"]),
  editor: Schema.NullOr(Editor),
  journeys: Schema.Array(Journey),
  selected: Schema.Int,
  checked: Schema.NullOr(Schema.Finite),
  busy: Schema.Boolean,
  error: Schema.String,
  revision: Schema.Int,
  // A non-null offset opens the itinerary for the selected departure.
  offset: Schema.NullOr(Schema.Int),
});

export type Model = typeof Model.Type;

export const emptyEditor: Editor = {
  query: "",
  matches: [],
  index: 0,
  pending: false,
  error: "",
};

export const initialModel: Model = {
  route: initialRoute,
  draft: initialRoute,
  field: "find",
  editor: null,
  journeys: [],
  selected: 0,
  checked: null,
  busy: false,
  error: "",
  revision: 0,
  offset: null,
};

// The picker and its Enter shortcut must agree about which matches are valid.
export const selectedStation = ({
  draft,
  field,
  editor,
}: Model): Option.Option<Station> => {
  if (!draft || !editor || field === "find") return Option.none();

  const other = field === "from" ? draft.to : draft.from;

  return Array.get(editor.matches, editor.index).pipe(
    Option.filter((station) => station.id !== other.id)
  );
};

export const hasBoard = (model: Model): boolean =>
  model.checked !== null || model.error !== "";

export const minutesBetween = (start: number, end: number): number =>
  Number.round((end - start) / 60_000, 0);

// Remove terminal controls, line breaks and directional overrides before measuring.
export const singleLine = (text: string): string =>
  String.trim(
    String.replace(text, /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu, " ")
  );

export type Transfer = { readonly name: string; readonly minutes: number };

export const transfers = ({ legs }: Journey): ReadonlyArray<Transfer> => {
  const rides = Array.filter(legs, (leg) => !leg.walk);

  return Array.map(Array.window(rides, 2), ([from, to]) => ({
    name: from.end,
    minutes: minutesBetween(from.arrive, to.start),
  }));
};
