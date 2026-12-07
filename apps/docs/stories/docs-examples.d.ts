declare module "*&as=box" {
  import type { Box } from "effect-boxes/Box";

  const example: Box<unknown>;
  export default example;
}

declare module "*&as=text" {
  const example: string;
  export default example;
}

declare module "*&as=program" {
  import type { Effect, FileSystem, Path, Terminal } from "effect";

  const example: Effect.Effect<
    void,
    unknown,
    FileSystem.FileSystem | Path.Path | Terminal.Terminal
  >;
  export default example;
}

declare module "*&as=number-to-box" {
  import type { Box } from "effect-boxes/Box";

  const example: (value: number) => Box<unknown>;
  export default example;
}

declare module "*&as=progress-to-box" {
  import type { Box } from "effect-boxes/Box";

  const example: (value: number, total: number, width: number) => Box<unknown>;
  export default example;
}

declare module "*&as=prompt-to-program" {
  import type { Effect, Terminal } from "effect";

  const example: (args: {
    prompt: string;
  }) => Effect.Effect<void, unknown, Terminal.Terminal>;
  export default example;
}

declare module "*&as=select-program" {
  import type { Effect, FileSystem, Path, Terminal } from "effect";

  const program: (args: {
    initialFramework: string;
  }) => Effect.Effect<
    void,
    unknown,
    FileSystem.FileSystem | Path.Path | Terminal.Terminal
  >;
  export default program;
}

declare module "*&as=progress-program" {
  import type { Effect, Terminal } from "effect";

  const program: (args: {
    startingPercent: number;
  }) => Effect.Effect<void, unknown, Terminal.Terminal>;
  export default program;
}
