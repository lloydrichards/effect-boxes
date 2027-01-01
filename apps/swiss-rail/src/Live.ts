// Scheduled times and station IDs from https://transport.opendata.ch/docs.html
import { Array, Effect, Number, Option, Schema, pipe } from "effect";
import {
  type Journey,
  type Leg,
  type RailData,
  RailError,
  type Route,
  sameJourney,
  singleLine,
  type Station,
} from "./Model";

const text = Schema.optionalKey(Schema.NullOr(Schema.String));
const station = Schema.Struct({ name: Schema.String, id: text, icon: text });

const cancellation = {
  cancelled: Schema.optionalKey(Schema.Boolean),
  partiallyCancelled: Schema.optionalKey(Schema.Boolean),
};

const stop = { station, platform: text, ...cancellation };

const seconds = Schema.Int.check(
  Schema.isBetween({ minimum: 0, maximum: 8_640_000_000_000 })
);

const section = Schema.Struct({
  ...cancellation,
  departure: Schema.Struct({ ...stop, departureTimestamp: seconds }),
  arrival: Schema.Struct({ ...stop, arrivalTimestamp: seconds }),
  walk: Schema.NullOr(Schema.Struct({})),
  journey: Schema.NullOr(
    Schema.Struct({
      ...cancellation,
      category: text,
      number: text,
      passList: Schema.optionalKey(Schema.Array(Schema.Struct(cancellation))),
    })
  ),
});

const decodeStations = Schema.decodeUnknownEffect(
  Schema.Struct({ stations: Schema.Array(station) })
);

const timetable = Schema.Struct({ connections: Schema.Array(Schema.Unknown) });
const decodeConnections = Schema.decodeUnknownEffect(timetable);

const decodeConnection = Schema.decodeUnknownOption(
  Schema.Struct({ ...cancellation, sections: Schema.NonEmptyArray(section) })
);

const invalid = (cause: unknown) =>
  new RailError({
    reason: "InvalidData",
    message: "Invalid timetable response",
    cause,
  });

const cancelled = (item: {
  readonly cancelled?: boolean;
  readonly partiallyCancelled?: boolean;
}): boolean => !!(item.cancelled || item.partiallyCancelled);

const legOf = ({ departure, arrival, journey }: typeof section.Type): Leg => {
  return {
    walk: !journey,
    start: departure.departureTimestamp * 1000,
    arrive: arrival.arrivalTimestamp * 1000,
    origin: singleLine(departure.station.name),
    end: singleLine(arrival.station.name),
    track: singleLine(departure.platform ?? "") || "–",
    arrTrack: singleLine(arrival.platform ?? "") || "–",
    line: journey
      ? singleLine(`${journey.category ?? ""} ${journey.number ?? ""}`) ||
        "Ride"
      : "Walk",
  };
};

const same = (a: typeof station.Type, b: typeof station.Type) =>
  a.id && b.id ? a.id === b.id : singleLine(a.name) === singleLine(b.name);

const cancelledSection = (s: typeof section.Type): boolean => {
  return (
    cancelled(s) ||
    cancelled(s.departure) ||
    cancelled(s.arrival) ||
    !!(
      s.journey &&
      (cancelled(s.journey) || Array.some(s.journey.passList ?? [], cancelled))
    )
  );
};

const validRoute = (
  sections: ReadonlyArray<typeof section.Type>,
  route: Route
): boolean => {
  let previous: typeof station.Type = route.from;
  let arrival = 0;

  for (const { departure, arrival: stop, journey, walk } of sections) {
    if (
      !same(previous, departure.station) ||
      Boolean(journey) === Boolean(walk)
    )
      return false;

    if (!singleLine(departure.station.name) || !singleLine(stop.station.name))
      return false;

    if (
      departure.departureTimestamp < arrival ||
      stop.arrivalTimestamp < departure.departureTimestamp
    )
      return false;
    previous = stop.station;
    arrival = stop.arrivalTimestamp;
  }

  return same(previous, route.to);
};

const connections = Effect.fnUntraced(function* (
  result: typeof timetable.Type,
  route: Route
) {
  const journeys: Array<Journey> = [];
  let malformed = false;

  // Validate each departure separately so a bad row cannot hide usable trips.
  for (const raw of result.connections) {
    const connection = decodeConnection(raw);

    if (Option.isNone(connection)) {
      malformed = true;
      continue;
    }

    const { sections } = connection.value;

    if (
      cancelled(connection.value) ||
      Option.isSome(Array.findFirst(sections, cancelledSection))
    )
      continue;

    if (!validRoute(sections, route)) {
      malformed = true;
      continue;
    }

    const legs = Array.map(sections, legOf);

    journeys.push({
      legs,
      start: legs[0].start,
      arrive: Array.lastNonEmpty(legs).arrive,
    });
  }

  if (malformed && !journeys.length)
    return yield* invalid("Invalid route or times");

  return pipe(
    journeys,
    Array.dedupeWith(sameJourney),
    Array.sortWith((journey) => journey.start, Number.Order)
  );
});

type Request = (
  url: URL,
  options: { signal: AbortSignal }
) => Promise<Response>;

export const makeLive = (request: Request = fetch): RailData => {
  const get = Effect.fn("SwissRail.get")(
    function* (path: string, params: Record<string, string>) {
      const signal = yield* Effect.abortSignal;
      const url = new URL(`https://transport.opendata.ch/v1/${path}`);
      url.search = new URLSearchParams(params).toString();

      const response = yield* Effect.tryPromise({
        try: () => request(url, { signal }),
        catch: (cause) =>
          new RailError({
            reason: "Transport",
            message: "Transport API unavailable",
            cause,
          }),
      });

      if (!response.ok) {
        return yield* new RailError({
          reason: "Http",
          message: `Transport API HTTP ${response.status}`,
        });
      }

      return yield* Effect.tryPromise({
        try: () => response.json(),
        catch: (cause) =>
          new RailError({
            reason: "Decode",
            message: "Unreadable API response",
            cause,
          }),
      });
    },
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: "15 seconds",
      orElse: () =>
        Effect.fail(
          new RailError({
            reason: "Timeout",
            message: "Transport API timed out",
          })
        ),
    })
  );

  return {
    stations: Effect.fnUntraced(function* (query) {
      const body = yield* get("locations", { type: "station", query });

      const { stations } = yield* decodeStations(body).pipe(
        Effect.mapError(
          (cause) =>
            new RailError({
              reason: "InvalidData",
              message: "Invalid station response",
              cause,
            })
        )
      );

      return pipe(
        stations,
        Array.map(
          (station): Station => ({
            id: singleLine(station.id ?? ""),
            name: singleLine(station.name),
            icon: singleLine(station.icon ?? ""),
          })
        ),
        Array.filter((station) => station.id !== "" && station.name !== ""),
        Array.dedupeWith((a, b) => a.id === b.id)
      );
    }),
    search: Effect.fnUntraced(function* (route) {
      const body = yield* get("connections", {
        from: route.from.id,
        to: route.to.id,
        // Fetch one full page so resizing never needs a new request.
        limit: "16",
      });

      const result = yield* decodeConnections(body).pipe(
        Effect.mapError(invalid)
      );

      return yield* connections(result, route);
    }),
  };
};

export const live: RailData = makeLive();
