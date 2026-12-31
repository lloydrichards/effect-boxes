// Effect Boxes historical comparison. Timetable and formation data from
// https://opentransportdata.swiss/ via https://transport.opendata.ch/docs.html.
// Captured 29 Dec 2026 at 18:23–18:24 CET. /v1/connections from Zürich HB to
// Grindelwald, date=2026-12-29, time=18:30, limit=3, minTransferTime=6 and 7.
// /v1/formation for the first trip and service day, Zürich HB boarding only.
// These selected scheduled times and equipment describe that snapshot only.
import { Effect } from "effect";
import {
  boardingKey,
  type Coach,
  journey,
  type Leg,
  type RailData,
  RailError,
} from "./Model.ts";

const day = "2026-12-29";
const at = (time: string): number => Date.parse(`${day}T${time}:00+01:00`);
export const recordedAnchor = at("18:30");

const ride = (
  start: string,
  arrive: string,
  details: Omit<Leg, "kind" | "start" | "arrive" | "tripDate">
): Leg => ({
  ...details,
  kind: "ride",
  start: at(start),
  arrive: at(arrive),
  tripDate: day,
});

const zurichBern = ride("18:32", "19:28", {
  origin: "Zürich HB",
  end: "Bern",
  track: "32",
  arrTrack: "6",
  line: "IC 1",
  destination: "Genève-Aéroport",
  via: [],
  tripId: ".ojp-91-1-D.1.TA.610.j27",
  stopId: "8503000",
});
const bernInterlaken = ride("19:34", "20:28", {
  origin: "Bern",
  end: "Interlaken Ost",
  track: "7",
  arrTrack: "5",
  line: "IC 61",
  destination: "Interlaken Ost",
  via: ["Thun", "Spiez", "Interlaken West"],
  tripId: ".ojp-91-61-A.1.TA.49.j27",
  stopId: "8507000",
});
const earlyRegional = ride("20:34", "21:10", {
  origin: "Interlaken Ost",
  end: "Grindelwald",
  track: "2B",
  arrTrack: "2",
  line: "R 61",
  destination: "Grindelwald",
  via: [
    "Matten b. Interlaken",
    "Wilderswil",
    "Zweilütschinen",
    "Lütschental",
    "Burglauenen",
    "Schwendi bei Grindelwald",
    "Grindelwald Terminal",
  ],
  tripId: ".ojp-91-61.1.TA.38.j27",
  stopId: "8507492",
});
const lateRegional = ride("22:05", "22:40", {
  ...earlyRegional,
  tripId: ".ojp-91-61.1.TA.21.j27",
});
const zurichInterlaken = ride("19:02", "20:59", {
  origin: "Zürich HB",
  end: "Interlaken Ost",
  track: "31",
  arrTrack: "5",
  line: "IC 81",
  destination: "Interlaken Ost",
  via: ["Bern", ...bernInterlaken.via],
  tripId: ".ojp-91-81-A.1.TA.86.j27",
  stopId: "8503000",
});

const bernSpiez = ride("20:34", "21:03", {
  origin: "Bern",
  end: "Spiez",
  track: "7",
  arrTrack: "3",
  line: "IC 6",
  destination: "Brig",
  via: ["Thun"],
  tripId: ".ojp-91-6-H.1.TA.339.j27",
  stopId: "8507000",
});
const bus = ride("21:10", "21:40", {
  origin: "Spiez, Bahnhof",
  end: "Interlaken Ost, Bahnhof",
  track: "B",
  arrTrack: "A",
  line: "B 60",
  destination: "Interlaken Ost, Bahnhof",
  via: [
    "Spiez, Kapellenstrasse",
    "Spiez, Bürgstrasse",
    "Faulensee, Oberdorf",
    "Faulensee, Dorf",
    "Faulensee, Am See",
    "Faulensee, Angernstrasse",
    "Faulensee, Möve",
    "Leissigen, West",
    "Leissigen, Bahnhof",
    "Leissigen, Schulhaus",
    "Därligen, Tracht",
    "Därligen, Dorf",
    "Därligen, Bahnhof",
    "Interlaken West, Rugenpark",
    "Interlaken West, Bahnhof",
    "Interlaken, Zentralplatz",
    "Interlaken, Sonnenhof",
    "Interlaken, Zentrum Artos",
    "Interlaken, Gymnasium",
  ],
  tripId: ".ojp-96-940.1.TA.88.j27",
  stopId: "8576333",
});

const walk = (from: Leg, to: Leg, stopId: string, arrive: string): Leg => ({
  kind: "walk",
  start: from.arrive,
  arrive: at(arrive),
  origin: from.end,
  end: to.origin,
  track: from.arrTrack,
  arrTrack: to.track,
  line: "",
  destination: "",
  via: [],
  tripId: "",
  tripDate: "",
  stopId,
});

const oneChange = journey([zurichInterlaken, lateRegional]);
const six = [
  journey([zurichBern, bernInterlaken, earlyRegional]),
  oneChange,
  journey([
    ride("19:32", "20:28", {
      ...zurichBern,
      destination: "Lausanne",
      tripId: ".ojp-91-1-D.1.TA.583.j27",
    }),
    bernSpiez,
    walk(bernSpiez, bus, "8507483", "21:09"),
    bus,
    walk(bus, lateRegional, "8576376", "21:46"),
    lateRegional,
  ]),
];
const seven = [
  oneChange,
  journey([
    ride("19:06", "20:24", {
      origin: "Zürich HB",
      end: "Bern",
      track: "14",
      arrTrack: "12",
      line: "IR 16",
      destination: "Bern",
      via: ["Baden", "Brugg AG", "Aarau", "Olten"],
      tripId: ".ojp-91-16-B.1.TA.540.j27",
      stopId: "8503000",
    }),
    bernSpiez,
    walk(bernSpiez, bus, "8507483", "21:10"),
    bus,
    walk(bus, lateRegional, "8576376", "21:47"),
    lateRegional,
  ]),
];

// Front first at Zürich. Class and bicycle facilities say nothing about free space.
const sectors: readonly [string, number[]][] = [
  ["D", [18, 17, 16, 15]],
  ["C", [14, 13, 12, 11]],
  ["B", [8, 7, 6, 5]],
  ["A", [4, 3, 2, 1]],
];
const coaches: readonly Coach[] = sectors.flatMap(([sector, numbers]) =>
  numbers.map((number) => {
    const first = [13, 12, 11, 3, 2, 1].includes(number);
    return {
      number: String(number),
      sector,
      first,
      second: !first,
      bike: ![14, 8, 5, 4].includes(number),
    };
  })
);

export const recorded: RailData = {
  mode: "Recorded",
  search: (minimum, anchor) =>
    anchor === recordedAnchor && (minimum === 6 || minimum === 7)
      ? Effect.succeed(minimum === 6 ? six : seven)
      : Effect.fail(
          new RailError({
            reason: "InvalidData",
            message: "No recorded search for this time or minimum",
          })
        ),
  formation: (leg) =>
    Effect.succeed(
      boardingKey(leg) === boardingKey(zurichBern)
        ? { status: "available", coaches }
        : { status: "none", coaches: [] }
    ),
};
