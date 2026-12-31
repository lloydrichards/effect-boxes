import { Data, type Effect, Schema } from "effect";

export const Leg = Schema.Struct({
  kind: Schema.Literals(["ride", "walk"]),
  start: Schema.Finite,
  arrive: Schema.Finite,
  origin: Schema.String,
  end: Schema.String,
  track: Schema.String,
  arrTrack: Schema.String,
  line: Schema.String,
  destination: Schema.String,
  via: Schema.Array(Schema.String),
  tripId: Schema.String,
  tripDate: Schema.String,
  stopId: Schema.String,
});
export type Leg = typeof Leg.Type;

export const Journey = Schema.Struct({
  id: Schema.String,
  legs: Schema.Array(Leg),
});
export type Journey = typeof Journey.Type;

export const Coach = Schema.Struct({
  number: Schema.String,
  sector: Schema.String,
  first: Schema.Boolean,
  second: Schema.Boolean,
  bike: Schema.Boolean,
});
export type Coach = typeof Coach.Type;

export const Formation = Schema.Struct({
  status: Schema.Literals([
    "available",
    "pending",
    "none",
    "unsupported",
    "unknown",
  ]),
  coaches: Schema.Array(Coach),
});
export type Formation = typeof Formation.Type;

export class RailError extends Data.TaggedError("RailError")<{
  readonly reason: "Transport" | "Http" | "Timeout" | "Decode" | "InvalidData";
  readonly message: string;
  readonly cause?: unknown;
}> {}

export interface RailData {
  readonly mode: "Recorded" | "Live";
  readonly search: (
    minimum: number,
    anchor: number
  ) => Effect.Effect<readonly Journey[], RailError>;
  readonly formation: (leg: Leg) => Effect.Effect<Formation, RailError>;
}

const timeZone = "Europe/Zurich";
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const calendar = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  year: "numeric",
  month: "short",
  day: "numeric",
});
export const formatTime = (ms: number): string => clock.format(ms);
export const formatDate = (ms: number): string => calendar.format(ms);
export const minutesBetween = (start: number, end: number): number =>
  (end - start) / 60_000;

// Remove terminal controls, line breaks and directional overrides before measuring.
export const singleLine = (text: string): string =>
  text.replace(/[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu, " ").trim();

// Keep a pin stable across result reordering, platform changes and coach updates.
export const journey = (legs: readonly Leg[]): Journey => ({
  id: JSON.stringify(
    legs.map((leg) => [
      leg.kind,
      leg.tripDate,
      leg.tripId || leg.line,
      leg.stopId || leg.origin,
      leg.end,
      leg.start,
      leg.arrive,
    ])
  ),
  legs,
});

export const boardingKey = (leg: Leg): string =>
  JSON.stringify([leg.tripId, leg.tripDate, leg.stopId]);

interface Transfer {
  readonly from: Leg;
  readonly to: Leg;
  readonly minutes: number;
}

// Walking between stops consumes part of the transfer. It isn't another train change.
export const transfers = (self: Journey): readonly Transfer[] => {
  const rides = self.legs.filter((leg) => leg.kind === "ride");
  return rides.flatMap((from, index) => {
    const to = rides[index + 1];
    return to
      ? [{ from, to, minutes: minutesBetween(from.arrive, to.start) }]
      : [];
  });
};
