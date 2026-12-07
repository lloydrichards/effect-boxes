import * as React from "react";
import {
  Button,
  PopoverProvider,
  Separator,
} from "storybook/internal/components";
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

function usePlaybackStatus(storyId: string) {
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
    addons.getChannel().emit(playbackCommandEvent, storyId, "get-status");
  }, [storyId]);

  return status;
}

function VirtualTime({
  storyId,
  time,
  running,
}: {
  storyId: string;
  time: PlaybackTime;
  running: boolean;
}) {
  const [duration, setDuration] = React.useState("500");
  const milliseconds = Number(duration);
  const validDuration =
    Number.isSafeInteger(milliseconds) &&
    milliseconds > 0 &&
    milliseconds <= Number.MAX_SAFE_INTEGER - time.elapsed;
  return (
    <PopoverProvider
      ariaLabel="Virtual time controls"
      placement="bottom"
      padding={12}
      popover={
        <div style={{ display: "grid", gap: 8 }}>
          {running ? (
            <span>Pause playback to advance time.</span>
          ) : (
            <span>Virtual time {time.elapsed} ms</span>
          )}
          <form
            style={{ display: "flex", alignItems: "center", gap: 4 }}
            onSubmit={(event) => {
              event.preventDefault();
              if (time.canAdvance && validDuration)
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
              disabled={!time.canAdvance || !validDuration}
            >
              Advance
            </Button>
          </form>
        </div>
      }
    >
      <Button ariaLabel="Virtual time controls" variant="ghost" size="small">
        Time <span aria-hidden="true">▾</span>
      </Button>
    </PopoverProvider>
  );
}

function AnimationControls({ storyId }: { storyId: string }) {
  const status = usePlaybackStatus(storyId);
  const time = status?.time;
  const send = (command: PlaybackCommand) =>
    addons.getChannel().emit(playbackCommandEvent, storyId, command);
  const state = time?.finished
    ? "Finished"
    : time?.advancing
      ? "Advancing"
      : status?.running
        ? "Playing"
        : "Paused";
  return (
    <fieldset
      aria-label="Animation playback"
      style={{
        display: "inline-flex",
        alignItems: "center",
        margin: 0,
        padding: 0,
        border: 0,
        gap: 2,
        whiteSpace: "nowrap",
      }}
    >
      <span role="status" style={{ marginInline: 4 }}>
        {status && state}
      </span>
      <Button
        variant="ghost"
        size="small"
        ariaLabel={false}
        disabled={!status || time?.advancing}
        onClick={() => send("toggle")}
      >
        {time?.finished ? "Run again" : status?.running ? "Pause" : "Play"}
      </Button>
      <Button
        variant="ghost"
        size="small"
        ariaLabel={false}
        disabled={!status?.canStep}
        onClick={() => send("step")}
      >
        Step
      </Button>
      <Button
        variant="ghost"
        size="small"
        ariaLabel={false}
        disabled={!status}
        onClick={() => send("reset")}
      >
        Reset
      </Button>
      {time && (
        <VirtualTime storyId={storyId} time={time} running={status.running} />
      )}
    </fieldset>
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
  if (!size && !legacy) return null;

  return (
    <>
      {kind === "animation" && (
        <>
          <AnimationControls storyId={storyId} />
          {size && <Separator />}
        </>
      )}
      {(size || kind === "prompt") && (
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
                    value={
                      size.canvas ? "canvas" : `${size.columns}×${size.rows}`
                    }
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
                        ...(size.canvas
                          ? []
                          : [`${size.columns}×${size.rows}`]),
                      ])
                    ).map((preset) => (
                      <option key={preset} value={preset}>
                        {preset}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {kind === "prompt" && (
                <Button
                  ariaLabel={false}
                  onClick={() => emit(playbackCommandEvent, storyId, "restart")}
                >
                  Restart prompt
                </Button>
              )}
            </div>
          }
        >
          <Button
            ariaLabel="Terminal controls"
            ariaDescription={
              size && `${size.columns} columns by ${size.rows} rows`
            }
            variant="ghost"
            size="small"
          >
            Terminal {size && `${size.columns}×${size.rows}`}{" "}
            <span aria-hidden="true">▾</span>
          </Button>
        </PopoverProvider>
      )}
    </>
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
