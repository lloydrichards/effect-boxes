declare module "*?storybook-example=program" {
  import type { Effect, FileSystem, Path, Terminal } from "effect";

  const program: Effect.Effect<
    void,
    unknown,
    FileSystem.FileSystem | Path.Path | Terminal.Terminal
  >;
  export default program;
}

declare module "*?storybook-example=parent" {
  import type { Box } from "effect-boxes/Box";

  const parent: Box<unknown>;
  export default parent;
}
