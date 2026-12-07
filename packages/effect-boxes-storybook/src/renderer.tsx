import type { ReactRenderer } from "@storybook/react-vite";
import { Effect } from "effect";
import * as Box from "effect-boxes/Box";
import {
  type ComponentType,
  createElement,
  lazy,
  type ReactElement,
  Suspense,
} from "react";
import type {
  Canvas,
  DecoratorApplicator,
  StoryContext,
  WebRenderer,
} from "storybook/internal/types";
import { defaultDecorateStory } from "storybook/preview-api";
import { BoxPreview } from "./index.js";
import type { TerminalOptions, TerminalProgram } from "./terminal.js";

const ProgramTerminal = lazy(async () => ({
  default: (await import("./terminal.js")).ProgramTerminal,
}));

export interface BoxesRenderer extends WebRenderer {
  component: ComponentType<this["T"]>;
  storyResult: ReactElement | Box.Box<unknown> | TerminalProgram;
  mount: (ui?: ReactElement) => Promise<Canvas>;
  parameters: { terminal?: TerminalOptions };
}

function renderResult(
  result: BoxesRenderer["storyResult"],
  context: StoryContext<ReactRenderer>
): ReactElement {
  const options: TerminalOptions | undefined = context.parameters.terminal;
  if (Effect.isEffect(result)) {
    return (
      <Suspense fallback={null}>
        <ProgramTerminal
          {...options}
          label={options?.label ?? context.name}
          program={result}
          storyId={context.id}
          kind={
            options?.playback ?? context.parameters.terminalPlayback ?? "prompt"
          }
        />
      </Suspense>
    );
  }
  if (Box.isBox(result))
    return <BoxPreview box={result} label={context.name} />;
  return result;
}

/** @internal */
export const applyDecorators: DecoratorApplicator<ReactRenderer> = (
  story,
  decorators
) => {
  const decorated = defaultDecorateStory<ReactRenderer>(
    (context) => createElement(story, context),
    decorators
  );
  // React decorators and portable stories both invoke the prepared context's originalStoryFn.
  return (context) =>
    decorated({
      ...context,
      originalStoryFn: (args, next) =>
        renderResult(context.originalStoryFn(args, next), next),
    });
};
