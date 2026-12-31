// Timetable and formation data from opentransportdata.swiss via
// https://transport.opendata.ch/docs.html. This CLI adapter uses scheduled times.
import { Effect, Result, Schema } from "effect";
import {
  boardingKey,
  Formation,
  formatTime,
  type Journey,
  journey,
  type Leg,
  type RailData,
  RailError,
  singleLine,
  transfers,
} from "./Model.ts";

const text = Schema.optionalKey(Schema.NullOr(Schema.String));
const cancellation = {
  cancelled: Schema.optionalKey(Schema.Boolean),
  partiallyCancelled: Schema.optionalKey(Schema.Boolean),
};
const station = Schema.Struct({ name: Schema.String, id: text });
const origin = { id: "8503000", name: "Zürich HB" };
const destination = { id: "8507380", name: "Grindelwald" };
const sameStation = (
  a: typeof station.Type,
  b: typeof station.Type
): boolean =>
  a.id && b.id ? a.id === b.id : singleLine(a.name) === singleLine(b.name);
const stop = { station, platform: text, ...cancellation };
const seconds = Schema.Int.check(
  Schema.isBetween({ minimum: 0, maximum: 8_640_000_000_000 })
);
const trip = Schema.Struct({
  id: Schema.String,
  date: Schema.String.check(Schema.isPattern(/^\d{4}-\d\d-\d\d$/)),
});
const section = Schema.Struct({
  ...cancellation,
  departure: Schema.Struct({ ...stop, departureTimestamp: seconds }),
  arrival: Schema.Struct({ ...stop, arrivalTimestamp: seconds }),
  walk: Schema.NullOr(Schema.Struct({ duration: Schema.Finite })),
  journey: Schema.NullOr(
    Schema.Struct({
      ...cancellation,
      category: text,
      number: text,
      to: text,
      trip: Schema.optionalKey(Schema.NullOr(trip)),
      passList: Schema.Array(Schema.Struct(stop)),
    })
  ),
});
const decodeConnections = Schema.decodeUnknownEffect(
  Schema.Struct({
    connections: Schema.Array(
      Schema.Struct({
        ...cancellation,
        sections: Schema.NonEmptyArray(section),
      })
    ),
  })
);

const coach = Schema.Struct({
  number: text,
  sector: text,
  classes: Schema.Array(Schema.Int),
  offers: Schema.Array(Schema.String),
  closed: Schema.optionalKey(Schema.Boolean),
});
const formationStop = Schema.Struct({
  station: Schema.Struct({ id: text }),
  coaches: Schema.Array(coach),
});
const decodeFormation = Schema.decodeUnknownEffect(
  Schema.Struct({
    status: Formation.fields.status,
    trip: Schema.optionalKey(Schema.NullOr(trip)),
    stops: Schema.optionalKey(Schema.NullOr(Schema.Array(formationStop))),
  })
);

const cancelled = (item: {
  readonly cancelled?: boolean;
  readonly partiallyCancelled?: boolean;
}): boolean => !!(item.cancelled || item.partiallyCancelled);

const legOf = ({
  departure,
  arrival,
  journey: ride,
}: typeof section.Type): Leg => ({
  kind: ride ? "ride" : "walk",
  start: departure.departureTimestamp * 1000,
  arrive: arrival.arrivalTimestamp * 1000,
  origin: singleLine(departure.station.name),
  end: singleLine(arrival.station.name),
  track: singleLine(departure.platform ?? "") || "–",
  arrTrack: singleLine(arrival.platform ?? "") || "–",
  line: singleLine([ride?.category, ride?.number].filter(Boolean).join(" ")),
  destination: singleLine(ride?.to ?? ""),
  via: ride?.passList.slice(1, -1).map((s) => singleLine(s.station.name)) ?? [],
  tripId: singleLine(ride?.trip?.id ?? ""),
  tripDate: ride?.trip?.date ?? "",
  stopId: singleLine(departure.station.id ?? ""),
});

// Only strip the first and last stops once both endpoints are accounted for.
const validStops = ({
  departure,
  arrival,
  journey,
}: typeof section.Type): boolean => {
  if (!journey) return true;
  const { passList } = journey;
  const first = passList[0];
  const last = passList.at(-1);
  return (
    passList.length >= 2 &&
    !!first &&
    !!last &&
    sameStation(first.station, departure.station) &&
    sameStation(last.station, arrival.station) &&
    passList.every((stop) => singleLine(stop.station.name) !== "")
  );
};

const invalid = (message: string, cause?: unknown): RailError =>
  new RailError({ reason: "InvalidData", message, cause });

const connections = Effect.fnUntraced(function* (
  body: unknown,
  minimum: number,
  anchor: number
) {
  const { connections } = yield* decodeConnections(body).pipe(
    Effect.mapError((cause) => invalid("Invalid timetable response", cause))
  );
  const journeys: Journey[] = [];
  for (const connection of connections) {
    // Dropping just a cancelled section would present a disconnected route.
    if (
      cancelled(connection) ||
      connection.sections.some(
        (s) =>
          cancelled(s) ||
          cancelled(s.departure) ||
          cancelled(s.arrival) ||
          (s.journey &&
            (cancelled(s.journey) || s.journey.passList.some(cancelled)))
      )
    )
      continue;
    if (
      connection.sections.some((s) => Boolean(s.journey) === Boolean(s.walk))
    ) {
      return yield* invalid("Invalid ride or walk");
    }
    const { sections } = connection;
    const last = sections.at(-1);
    if (
      !last ||
      !sameStation(sections[0].departure.station, origin) ||
      !sameStation(last.arrival.station, destination) ||
      !sections.some((s) => s.journey) ||
      sections.some((s, i) => {
        const next = sections[i + 1];
        return next && !sameStation(s.arrival.station, next.departure.station);
      })
    ) {
      return yield* invalid("Invalid timetable route");
    }
    if (!sections.every(validStops))
      return yield* invalid("Invalid ride stops");
    const legs = sections.map(legOf);
    if (
      legs.some(
        (leg, i) =>
          !leg.origin ||
          !leg.end ||
          leg.start > leg.arrive ||
          leg.start < (legs[i - 1]?.arrive ?? 0)
      )
    ) {
      return yield* invalid("Invalid timetable stops or times");
    }
    // Requests are precise to the minute. A service may leave after midnight.
    if (!legs[0] || legs[0].start < Math.floor(anchor / 60000) * 60000)
      return yield* invalid("Outdated timetable");
    const result = journey(legs);
    if (transfers(result).every((t) => t.minutes >= minimum))
      journeys.push(result);
  }
  return journeys;
});

const formationAt = Effect.fnUntraced(function* (body: unknown, leg: Leg) {
  const { status, stops, trip } = yield* decodeFormation(body).pipe(
    Effect.mapError((cause) => invalid("Invalid formation response", cause))
  );
  if (status !== "available") return Formation.make({ status, coaches: [] });
  if (trip?.id !== leg.tripId || trip.date !== leg.tripDate || !stops) {
    return yield* invalid("Formation does not match this trip");
  }
  const boarding = stops.find((s) => s.station.id === leg.stopId);
  const coaches =
    boarding?.coaches
      .filter((c) => !c.closed)
      .map((c) => ({
        number: singleLine(c.number ?? "") || "–",
        sector: singleLine(c.sector ?? "") || "–",
        first: c.classes.includes(1),
        second: c.classes.includes(2),
        bike: c.offers.includes("bicycle"),
      })) ?? [];
  return Formation.make({ status: coaches.length ? status : "none", coaches });
});

type Request = (
  url: URL,
  options: { signal: AbortSignal }
) => Promise<Response>;
const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich" });

// Cache successful searches for this comparison only. Leave failures and
// pending formations retryable. Interrupting the effect also aborts body reads.
export const makeLive = (request: Request = fetch): RailData => {
  const searches = new Map<number, readonly Journey[]>();
  const formations = new Map<string, Formation>();
  let currentAnchor: number | undefined;
  const get = (path: string, params: Record<string, string>) =>
    Effect.tryPromise({
      try: async (signal) => {
        const url = new URL(`https://transport.opendata.ch/v1/${path}`);
        url.search = new URLSearchParams(params).toString();
        const response = await request(url, { signal });

        if (!response.ok) {
          const status = `Transport API HTTP ${response.status}`;

          try {
            await response.body?.cancel();
          } catch (cause) {
            return Result.fail(
              new RailError({
                reason: "Http",
                message: `${status} (body cancellation failed)`,
                cause,
              })
            );
          }

          return Result.fail(
            new RailError({ reason: "Http", message: status })
          );
        }

        try {
          return Result.succeed<unknown>(await response.json());
        } catch (cause) {
          return Result.fail(
            new RailError({
              reason: "Decode",
              message: "Unreadable API response",
              cause,
            })
          );
        }
      },
      catch: (cause) =>
        new RailError({
          reason: "Transport",
          message: "Transport API unavailable",
          cause,
        }),
    }).pipe(
      Effect.flatMap(Effect.fromResult),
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
    mode: "Live",
    search: Effect.fnUntraced(function* (minimum, anchor) {
      if (currentAnchor !== anchor) {
        currentAnchor = anchor;
        searches.clear();
        formations.clear();
      }
      const cached = searches.get(minimum);
      if (cached) return cached;
      const body = yield* get("connections", {
        from: origin.name,
        to: destination.name,
        date: date.format(anchor),
        time: formatTime(anchor),
        minTransferTime: String(minimum),
        limit: "3",
      });
      const results = yield* connections(body, minimum, anchor);
      if (currentAnchor === anchor) searches.set(minimum, results);
      return results;
    }),
    formation: Effect.fnUntraced(function* (leg) {
      if (leg.kind === "walk")
        return Formation.make({ status: "unsupported", coaches: [] });
      if (!leg.tripId || !leg.tripDate || !leg.stopId)
        return Formation.make({ status: "unknown", coaches: [] });
      const key = boardingKey(leg);
      const cached = formations.get(key);
      if (cached) return cached;
      const anchor = currentAnchor;
      const body = yield* get("formation", {
        id: leg.tripId,
        date: leg.tripDate,
      });
      const result = yield* formationAt(body, leg);
      if (result.status === "available" && currentAnchor === anchor)
        formations.set(key, result);
      return result;
    }),
  };
};
