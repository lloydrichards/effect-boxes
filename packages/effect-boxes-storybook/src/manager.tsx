import * as React from "react";
import { Button, PopoverProvider } from "storybook/internal/components";
import {
  addons,
  types,
  useChannel,
  useParameter,
  useStorybookState,
} from "storybook/manager-api";
import {
  advanceTimeEvent,
  type PlaybackCommand,
  type PlaybackKind,
  type PlaybackTime,
  playbackCommandEvent,
  playbackParameter,
  playbackStatusEvent,
  type SizeStatus,
  sizeCommandEvent,
  sizeStatusEvent,
} from "./internal/playback-events.js";

function usePlaybackStatus(storyId: string, animation: boolean) {
  const [status, setStatus] = React.useState<{
    running: boolean;
    canStep: boolean;
    time?: PlaybackTime;
  }>();
  useChannel(
    {
      [playbackStatusEvent]: (
        target: string,
        running: boolean,
        canStep = !running,
        time?: PlaybackTime
      ) => {
        if (target === storyId)
          setStatus({ running, canStep: !running && canStep, time });
      },
    },
    [storyId]
  );
  React.useEffect(() => {
    if (animation)
      addons.getChannel().emit(playbackCommandEvent, storyId, "get-status");
  }, [storyId, animation]);

  return status;
}

function AnimationControls({
  storyId,
  status,
}: {
  storyId: string;
  status: ReturnType<typeof usePlaybackStatus>;
}) {
  const [duration, setDuration] = React.useState("500");
  const milliseconds = Number(duration);
  const validDuration =
    duration !== "" &&
    Number.isSafeInteger(milliseconds) &&
    milliseconds > 0 &&
    milliseconds <= Number.MAX_SAFE_INTEGER - (status?.time?.elapsed ?? 0);
  const send = (command: PlaybackCommand) =>
    addons.getChannel().emit(playbackCommandEvent, storyId, command);

  return (
    <div style={{ display: "grid", gap: 8 }}>
      <div style={{ display: "flex", gap: 4 }}>
        <Button
          ariaLabel={false}
          disabled={status === undefined || status.time?.advancing}
          onClick={() => send("toggle")}
        >
          {status?.time?.finished
            ? "Run again"
            : status?.running
              ? "Pause"
              : "Play"}
        </Button>
        {!status?.running && !status?.time?.finished && (
          <Button
            ariaLabel={false}
            disabled={!status?.canStep}
            onClick={() => send("step")}
          >
            Step
          </Button>
        )}
        {!status?.time?.finished && (
          <Button
            ariaLabel={false}
            disabled={status === undefined}
            onClick={() => send("reset")}
          >
            Reset
          </Button>
        )}
      </div>
      {status?.time && !status.running && (
        <>
          <span>{`Virtual time ${status.time.elapsed} ms`}</span>
          {!status.time.finished && (
            <form
              style={{ display: "flex", alignItems: "center", gap: 4 }}
              onSubmit={(event) => {
                event.preventDefault();
                if (validDuration && status.time?.canAdvance)
                  addons
                    .getChannel()
                    .emit(advanceTimeEvent, storyId, milliseconds);
              }}
            >
              <label>
                Advance by{" "}
                <input
                  type="number"
                  min="1"
                  step="1"
                  required
                  style={{ width: "7ch" }}
                  value={duration}
                  onChange={(event) => setDuration(event.currentTarget.value)}
                />{" "}
                ms
              </label>
              <Button
                ariaLabel={false}
                type="submit"
                disabled={!status.time.canAdvance || !validDuration}
              >
                Advance
              </Button>
            </form>
          )}
        </>
      )}
    </div>
  );
}

function TerminalControls({ storyId }: { storyId: string }) {
  const terminal = useParameter<{ playback?: PlaybackKind } | undefined>(
    "terminal"
  );
  const legacy = useParameter<PlaybackKind | undefined>(playbackParameter);
  const [size, setSize] = React.useState<SizeStatus>();
  const emit = useChannel(
    {
      [sizeStatusEvent]: (target: string, next?: SizeStatus) => {
        if (target === storyId) setSize(next);
      },
    },
    [storyId]
  );
  React.useEffect(() => {
    addons.getChannel().emit(sizeCommandEvent, storyId, "get-size");
  }, [storyId]);
  const kind = terminal?.playback ?? legacy ?? "prompt";
  const status = usePlaybackStatus(storyId, kind === "animation");
  const state =
    kind === "animation" && status
      ? status.time?.finished
        ? "Finished"
        : status.time?.advancing
          ? "Advancing"
          : status.running
            ? "Playing"
            : "Paused"
      : undefined;
  if (!size && !legacy) return null;

  return (
    <PopoverProvider
      ariaLabel="Terminal controls"
      placement="bottom"
      padding={12}
      popover={
        <div style={{ display: "grid", gap: 10 }}>
          {size && (
            <label>
              Terminal size{" "}
              <select
                aria-label="Terminal size"
                value={size.canvas ? "canvas" : `${size.columns}×${size.rows}`}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  const [columns, rows] = value.split("×").map(Number);
                  emit(
                    sizeCommandEvent,
                    storyId,
                    value === "canvas" ? "canvas" : { columns, rows }
                  );
                }}
              >
                <option value="canvas">Fit canvas</option>
                {Array.from(
                  new Set([
                    "32×8",
                    "80×24",
                    "120×30",
                    ...(size.canvas ? [] : [`${size.columns}×${size.rows}`]),
                  ])
                ).map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div style={{ display: "flex", gap: 4 }}>
            {kind === "animation" ? (
              <AnimationControls storyId={storyId} status={status} />
            ) : (
              <Button
                ariaLabel={false}
                onClick={() => emit(playbackCommandEvent, storyId, "restart")}
              >
                Restart prompt
              </Button>
            )}
          </div>
        </div>
      }
    >
      <Button
        ariaLabel="Terminal controls"
        ariaDescription={[
          size && `${size.columns} columns by ${size.rows} rows`,
          state,
        ]
          .filter(Boolean)
          .join(", ")}
        variant="ghost"
        size="small"
      >
        Terminal {size && `${size.columns}×${size.rows}`}
        {state && ` · ${state}`} <span aria-hidden="true">▾</span>
      </Button>
    </PopoverProvider>
  );
}

function TerminalTool() {
  const { storyId } = useStorybookState();
  return <TerminalControls key={storyId} storyId={storyId} />;
}

addons.register("effect-boxes/playback", () => {
  addons.add("effect-boxes/terminal/tool", {
    type: types.TOOL,
    title: "Terminal",
    match: ({ viewMode }) => viewMode === "story",
    render: TerminalTool,
  });
});
