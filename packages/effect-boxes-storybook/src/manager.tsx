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
  const [status, setStatus] = React.useState<{
    running: boolean;
    canStep: boolean;
  }>();
  const emit = useChannel(
    {
      [playbackStatusEvent]: (
        target: string,
        running: boolean,
        canStep = !running
      ) => {
        if (target === storyId)
          setStatus({ running, canStep: !running && canStep });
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
        disabled={status === undefined}
        onClick={() => send("toggle")}
      >
        {status?.running ? "Pause" : "Play"}
      </Button>
      <Button
        ariaLabel={false}
        disabled={!status?.canStep}
        onClick={() => send("step")}
      >
        Step
      </Button>
      <Button
        ariaLabel={false}
        disabled={status === undefined}
        onClick={() => send("reset")}
      >
        Reset
      </Button>
    </>
  );
}

function PlaybackControls() {
  const { storyId } = useStorybookState();
  const terminal = useParameter<{ playback?: PlaybackKind } | undefined>(
    "terminal"
  );
  const legacy = useParameter<PlaybackKind | undefined>(playbackParameter);
  const kind = terminal ? (terminal.playback ?? "prompt") : legacy;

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
    disabled: (parameters) =>
      !parameters?.terminal && !parameters?.[playbackParameter],
    render: ({ active = false }) => (
      <AddonPanel active={active}>
        <PlaybackControls />
      </AddonPanel>
    ),
  });
});
