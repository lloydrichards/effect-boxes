import { BoxPreview } from "@effect-boxes/storybook";
import type { PlaybackCommand } from "@effect-boxes/storybook/playback";
import {
  reportPlaybackStatus,
  usePlaybackCommands,
} from "@effect-boxes/storybook/playback";
import { Effect, Fiber } from "effect";
import * as Ansi from "effect-boxes/Ansi";
import * as Box from "effect-boxes/Box";
import { type ReactElement, useEffect, useReducer } from "react";

const trackWidth = 24;
const initialPlayback = { tick: 0, running: false };

function updatePlayback(
  state: typeof initialPlayback,
  action: Extract<PlaybackCommand, "toggle" | "step" | "reset"> | "tick"
): typeof initialPlayback {
  switch (action) {
    case "toggle":
      return { ...state, running: !state.running };
    case "step":
      return state.running ? state : { ...state, tick: state.tick + 1 };
    case "reset":
      return initialPlayback;
    case "tick":
      return state.running ? { ...state, tick: state.tick + 1 } : state;
  }
}

/** Moves a block by one terminal column per tick. */
export function TickAnimation({ storyId }: { storyId?: string }): ReactElement {
  const [{ tick, running }, dispatch] = useReducer(
    updatePlayback,
    initialPlayback
  );

  usePlaybackCommands(storyId, (command) => {
    if (command === "get-status" && storyId) {
      reportPlaybackStatus(storyId, running);
    } else if (
      command === "toggle" ||
      command === "step" ||
      command === "reset"
    ) {
      dispatch(command);
    }
  });

  useEffect(() => {
    if (storyId) reportPlaybackStatus(storyId, running);
  }, [storyId, running]);

  useEffect(() => {
    if (!running) return;

    const timer = Effect.runFork(
      Effect.sleep("160 millis").pipe(
        Effect.andThen(Effect.sync(() => dispatch("tick"))),
        Effect.forever
      )
    );
    return () => {
      Effect.runFork(Fiber.interrupt(timer));
    };
  }, [running]);

  const position = tick % trackWidth;
  const track = Box.hcat(
    [
      Box.text("·".repeat(position)),
      Box.char("█").pipe(Box.annotate(Ansi.cyan)),
      Box.text("·".repeat(trackWidth - position - 1)),
    ],
    Box.top
  );
  const frame = Box.vcat([Box.text(`Tick ${tick}`), track], Box.left).pipe(
    Box.border("rounded")
  );

  return <BoxPreview box={frame} label="Animation frame" />;
}
