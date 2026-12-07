import type { ReactRenderer } from "@storybook/react-vite";
import { Effect, Equal } from "effect";
import * as Box from "effect-boxes/Box";
import {
  type ComponentType,
  createElement,
  lazy,
  type ReactElement,
  Suspense,
  useState,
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
  if (Effect.isEffect(result)) {
    return (
      <ProgramCanvas key={context.id} context={context} program={result} />
    );
  }
  if (Box.isBox(result))
    return <BoxPreview box={result} label={context.name} />;
  return result;
}

function ProgramCanvas(props: {
  context: StoryContext<ReactRenderer>;
  program: TerminalProgram;
}) {
  const [last, setLast] = useState({ props, program: props.program });
  if (last.props !== props) {
    const previous = last.props.context;
    const { viewport: before, ...previousGlobals } = previous.globals;
    const { viewport: after, ...globals } = props.context.globals;
    // The viewport addon rerenders the story factory when it changes the iframe's size.
    const viewportOnly =
      !Equal.equals(before, after) &&
      Equal.equals(previous.args, props.context.args) &&
      Equal.equals(previous.loaded, props.context.loaded) &&
      Equal.equals(previousGlobals, globals);
    setLast({ props, program: viewportOnly ? last.program : props.program });
  }
  const { context } = props;
  const options: TerminalOptions | undefined = context.parameters.terminal;
  return (
    <Suspense fallback={null}>
      <ProgramTerminal
        {...options}
        canvasElement={context.canvasElement}
        label={options?.label ?? context.name}
        program={last.program}
        storyId={context.id}
        kind={
          options?.playback ?? context.parameters.terminalPlayback ?? "prompt"
        }
      />
    </Suspense>
  );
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
