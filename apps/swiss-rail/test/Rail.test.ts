import { BoxesTest } from "@effect-boxes/ui/testing";
import { Array, Effect, String } from "effect";
import { Story } from "effect/ui/testing";
import { expect, it } from "vitest";
import { makeLive } from "../src/Live";
import { initialRoute } from "../src/Model";
import { Lookup, Msg, Rail, runRail } from "../src/Rail";

it("chooses Lausanne as the destination", () =>
  Effect.gen(function* () {
    const story = yield* Story.make(Rail, { width: 95, rows: 28 });
    const lausanne = { id: "8501120", name: "Lausanne" };

    story
      .send(Msg.Key({ name: "up", text: "" }))
      .send(Msg.Key({ name: "enter", text: "" }))
      .send(Msg.Key({ name: "l", text: "l" }))
      .send(Msg.Key({ name: "a", text: "a" }))
      .expectExact(Lookup)
      .resolve(
        Lookup,
        Msg.Matches({ revision: story.model.revision, matches: [lausanne] })
      )
      .send(Msg.Key({ name: "enter", text: "" }));

    expect(story.model.draft?.to).toEqual(lausanne);
  }).pipe(Effect.scoped, Effect.runSync));

it("fits more departures after a resize and opens the selected trip", () =>
  Effect.gen(function* () {
    const app = yield* BoxesTest.mount(runRail(timetable), {
      columns: 96,
      rows: 21,
    });

    expect(yield* app.nextFrame).toContain("Find departures");
    yield* app.press("enter");

    const board = yield* app.nextFrame.pipe(
      Effect.repeat({ until: String.includes("Next departures") })
    );

    expect(board).toContain("Platform 33");
    expect(board).not.toContain("Platform 35");

    yield* app.resize({ columns: 96, rows: 28 });
    expect(yield* app.nextFrame).toContain("Platform 35");
    yield* app.press("enter");

    const trip = yield* app.nextFrame;
    expect(trip).toContain("Trip");
    expect(trip).toContain("Platform 31");

    yield* app.press("q");
    yield* app.join;
  }).pipe(Effect.scoped, Effect.timeout("3 seconds"), Effect.runPromise));

// Only the HTTP response is local. The planner still decodes it and runs its commands.
const timetable = makeLive(() =>
  Promise.resolve(
    Response.json({
      connections: Array.makeBy(5, (i) => ({
        sections: [
          {
            departure: {
              station: initialRoute.from,
              departureTimestamp: 1798812120 + i * 3600,
              platform: `${31 + i}`,
            },
            arrival: {
              station: initialRoute.to,
              arrivalTimestamp: 1798821600 + i * 3600,
            },
            journey: { category: "IC", number: "8" },
            walk: null,
          },
        ],
      })),
    })
  )
);
