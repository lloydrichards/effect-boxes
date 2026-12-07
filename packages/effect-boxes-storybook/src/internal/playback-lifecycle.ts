// Each story canvas owns its test clock, including when multiple stories mount in Docs.
interface PlayRun {
  readonly context: object;
  readonly resume: Set<() => void>;
}

export const playRuns = new WeakMap<Element, PlayRun>();

/** @internal */
export function beforeEach(context: {
  canvasElement: Element;
}): undefined | (() => void) {
  if (!("playFunction" in context) || !context.playFunction) return;
  const canvas = context.canvasElement;
  const run: PlayRun = { context, resume: new Set() };
  playRuns.set(canvas, run);
  return () => {
    if (playRuns.get(canvas) === run) playRuns.delete(canvas);
  };
}

/** @internal */
export function afterEach(context: { canvasElement: Element }): void {
  const run = playRuns.get(context.canvasElement);
  if (run?.context !== context) return;
  playRuns.delete(context.canvasElement);
  for (const resume of run.resume) resume();
  run.resume.clear();
}
