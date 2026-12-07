import * as React from "react";
import { AddonPanel, Button } from "storybook/internal/components";
import {
  addons,
  types,
  useChannel,
  useParameter,
  useStorybookState,
} from "storybook/manager-api";
import {
  type PlaybackCommand,
  type PlaybackKind,
  playbackCommandEvent,
  playbackParameter,
  playbackStatusEvent,
} from "./internal/playback-events.js";

function AnimationControls({ storyId }: { storyId: string }) {
  const [running, setRunning] = React.useState<boolean>();
  const emit = useChannel(
    {
      [playbackStatusEvent]: (target: string, running: boolean) => {
        if (target === storyId) setRunning(running);
      },
    },
    [storyId]
  );
  React.useEffect(() => {
    addons.getChannel().emit(playbackCommandEvent, storyId, "get-status");
  }, [storyId]);

  const send = (command: PlaybackCommand) =>
    emit(playbackCommandEvent, storyId, command);

  return (
    <>
      <Button
        ariaLabel={false}
        disabled={running === undefined}
        onClick={() => send("toggle")}
      >
        {running ? "Pause" : "Play"}
      </Button>
      <Button
        ariaLabel={false}
        disabled={running !== false}
        onClick={() => send("step")}
      >
        Step
      </Button>
      <Button
        ariaLabel={false}
        disabled={running === undefined}
        onClick={() => send("reset")}
      >
        Reset
      </Button>
    </>
  );
}

function PlaybackControls() {
  const { storyId } = useStorybookState();
  const kind = useParameter<PlaybackKind | undefined>(playbackParameter);

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: 12 }}>
      {kind === "animation" && (
        <AnimationControls key={storyId} storyId={storyId} />
      )}
      {kind === "prompt" && (
        <Button
          ariaLabel={false}
          onClick={() =>
            addons.getChannel().emit(playbackCommandEvent, storyId, "restart")
          }
        >
          Restart prompt
        </Button>
      )}
    </div>
  );
}

addons.register("effect-boxes/playback", () => {
  addons.add("effect-boxes/playback/panel", {
    type: types.PANEL,
    title: "Playback",
    disabled: (parameters) => !parameters?.[playbackParameter],
    render: ({ active = false }) => (
      <AddonPanel active={active}>
        <PlaybackControls />
      </AddonPanel>
    ),
  });
});
