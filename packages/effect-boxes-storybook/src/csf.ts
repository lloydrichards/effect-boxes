import type {
  Meta as ReactComponentMeta,
  ReactMeta,
  ReactPreview,
  StoryObj as ReactStoryObj,
  ReactTypes,
} from "@storybook/react-vite";
import type { ComponentType, ReactElement } from "react";
import type {
  MetaInput,
  MetaTypes,
  Story,
  StoryArgs,
  TypedMetaArgKeys,
} from "storybook/internal/csf";
import type {
  Args,
  ArgsStoryFn,
  DecoratorFunction,
  ProjectAnnotations,
  StoryAnnotations,
} from "storybook/internal/types";
import type { BoxesRenderer } from "./renderer.js";
import type { TerminalOptions } from "./terminal.js";

export interface StorybookTypes extends ReactTypes {
  parameters: ReactTypes["parameters"] & { terminal?: TerminalOptions };
}

// Storybook wraps each render result in a React element before passing it to decorators.
type Render<T extends ReactTypes, A> = (
  ...args: Parameters<ArgsStoryFn<T, A>>
) => BoxesRenderer["storyResult"];
export type PreviewInput<T extends ReactTypes> = Omit<
  ProjectAnnotations<T>,
  "render"
> & { render?: Render<T, Args> };

type RawRenderer<T extends ReactTypes> = BoxesRenderer &
  Pick<T, "args" | "parameters" | "globals" | "tags" | "csf4">;

type StoryInput<T extends ReactTypes, K extends PropertyKey> = Omit<
  StoryAnnotations<T, T["args"], StoryArgs<T["args"], K>>,
  "render"
> & { render: Render<T, T["args"]> };

type RenderedStory<
  T extends ReactTypes,
  I extends { render: (...args: never[]) => BoxesRenderer["storyResult"] },
> = Story<RawRenderer<T>, I> & { Component: ComponentType<Partial<T["args"]>> };

interface BoxesMeta<T extends ReactTypes, K extends PropertyKey>
  extends Omit<ReactMeta<T, K>, "story" | "type"> {
  story: ReactMeta<T, K>["story"] & {
    <I extends StoryInput<T, K>>(input: I): RenderedStory<T, I>;
    <R extends () => BoxesRenderer["storyResult"]>(
      render: R
    ): RenderedStory<T, { render: R }>;
  };
  type<S>(): BoxesMeta<T & S, TypedMetaArgKeys<K, S>>;
}

export interface BoxesPreview<T extends ReactTypes>
  extends Omit<ReactPreview<T>, "meta" | "type"> {
  meta<
    A extends Args,
    D extends DecoratorFunction<T, A>,
    K extends PropertyKey = never,
  >(
    input: {
      component?: ComponentType<A>;
      render?: Render<T, A & T["args"]>;
    } & MetaInput<T, A, D, K>
  ): BoxesMeta<MetaTypes<T, A, D, K>, K>;
  type<S>(): BoxesPreview<T & S>;
}

type WithStoryRender<A extends { render?: (...args: never[]) => unknown }> =
  Omit<A, "render"> & {
    render?: (
      ...args: Parameters<NonNullable<A["render"]>>
    ) => BoxesRenderer["storyResult"];
  };

/** Types the default export of a CSF 3 story file. Its render function can return a Box, an Effect program or a React element. */
export type Meta<T = Args> = WithStoryRender<ReactComponentMeta<T>>;

// Let React infer args and defaults from the meta even when its render returns a program.
type ReactComponentInput<T> = T extends {
  render: (...args: infer P) => unknown;
}
  ? Omit<T, "render"> & { render: (...args: P) => ReactElement }
  : T;
/** Types a named CSF 3 story. Pass `typeof meta` to infer the arguments and defaults from its metadata. */
export type StoryObj<T = Args> = WithStoryRender<
  ReactStoryObj<ReactComponentInput<T>>
>;
