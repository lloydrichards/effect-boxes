/**
 * Core rule builder for Effect-first oxlint rules.
 *
 * `Rule.define` is the primary entry point. It produces a standard
 * `CreateRule` that oxlint can consume, while letting rule authors
 * write fully effectful create generators and visitor handlers.
 *
 * @since 0.1.0
 */
import type { CreateRule, ESTree, RuleDocs, RuleMeta } from "@oxlint/plugins";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as P from "effect/Predicate";
import * as Schema from "effect/Schema";

import { pipe } from "effect/Function";

import * as AST from "./AST.ts";
import { make as makeDiagnostic } from "./Diagnostic.ts";
import { fromOxlintContext, RuleContext } from "./RuleContext.ts";
import type { EffectVisitor } from "./Visitor.ts";
import { toOxlintVisitor } from "./Visitor.ts";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Configuration object for `Rule.define`.
 *
 * @since 0.1.0
 */
export interface RuleConfig<Options = undefined> {
  /** Rule name (used for tracing spans). */
  readonly name: string;
  /** Oxlint rule metadata. */
  readonly meta: RuleMeta;
  /**
   * Optional Schema for rule options.
   *
   * When provided, the first element of the raw JSON options array
   * is decoded at `create` time against this schema.
   */
  readonly options?: Schema.Decoder<Options> | undefined;
  /**
   * The create generator.
   *
   * Receives decoded options and returns an `EffectVisitor`.
   * Runs inside an Effect context where `RuleContext` is available.
   *
   * May `yield* Ref.make(...)` for state, `yield* RuleContext` for
   * context access, and return a visitor built with `Visitor.*` helpers.
   */
  readonly create: (options: Options) => Effect.gen.Return<EffectVisitor, never, RuleContext>;
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------

/**
 * Define an Effect-first oxlint lint rule.
 *
 * The `create` generator runs once per file via `Effect.runSync`.
 * Each visitor handler is also executed via `Effect.runSync` per node.
 * `Ref`-based state created in `create` persists across handler calls
 * via closure.
 *
 * `Effect.runSync` is used here at the runtime boundary — the bridge
 * between oxlint's synchronous plugin API and our Effect world.
 *
 * @since 0.1.0
 */
export const define = <Options = undefined>(config: RuleConfig<Options>): CreateRule => ({
  meta: config.meta,
  create(oxlintContext) {
    const ruleCtx = fromOxlintContext(oxlintContext);

    // Runtime boundary: execute effects with RuleContext provided.
    // This is the FFI bridge between oxlint's sync API and Effect.
    const run = <A>(effect: Effect.Effect<A, never, RuleContext>): A =>
      Effect.runSync(Effect.provideService(effect, RuleContext, ruleCtx));

    // Decode options from the raw JSON array.
    // When no schema is configured, `Options` defaults to `undefined`.
    const decodeOptions = (): Options => {
      const schema = config.options;
      if (schema === undefined) return undefined as Options;
      return Schema.decodeUnknownSync(schema)(oxlintContext.options[0]);
    };
    const options = run(Effect.sync(decodeOptions));

    // Run the create generator to set up Refs and get the visitor map.
    // TypedEffectVisitor → EffectVisitor: the typed keys provide
    // narrowed nodes to callers, but at runtime all handlers receive
    // the same ESTree.Node values. The variance mismatch is safe
    // because oxlint guarantees the node type matches the key.
    const effectVisitor = run(Effect.gen(() => config.create(options))) as EffectVisitor;

    // Wrap each handler: Effect<void> → plain () => void
    return toOxlintVisitor(effectVisitor, run);
  },
});

// ---------------------------------------------------------------------------
// Metadata helper
// ---------------------------------------------------------------------------

/**
 * Which Effect version a rule applies to.
 *
 * Stored on `meta.docs.effectVersion` so preset authors can filter rules
 * per project. Default `both`, meaning the rule is version-agnostic.
 *
 * @since 0.2.0
 */
export type EffectVersion = "v3" | "v4" | "both";

/**
 * Build `RuleMeta` with sensible defaults.
 *
 * @since 0.1.0
 */
export const meta = (opts: {
  readonly type: "problem" | "suggestion" | "layout";
  readonly description: string;
  readonly fixable?: "code" | "whitespace" | undefined;
  readonly hasSuggestions?: boolean | undefined;
  readonly messages?: Record<string, string> | undefined;
  readonly docs?: RuleDocs | undefined;
  readonly effectVersion?: EffectVersion | undefined;
  /** JSON schema for the rule options. Oxlint rejects options on rules without one. */
  readonly schema?: RuleMeta["schema"] | undefined;
  /** Options oxlint merges underneath the user's configuration. */
  readonly defaultOptions?: RuleMeta["defaultOptions"] | undefined;
  /**
   * Options the recommended preset passes to this rule.
   *
   * Stored on `meta.docs.recommendedOptions`. The preset generator emits
   * `["error", recommendedOptions]` instead of a bare `"error"` entry, so
   * the rule's default threshold and the published preset stay in sync.
   */
  readonly recommendedOptions?: Record<string, unknown> | undefined;
}): RuleMeta => ({
  type: opts.type,
  ...(opts.fixable !== undefined ? { fixable: opts.fixable } : {}),
  ...(opts.hasSuggestions !== undefined ? { hasSuggestions: opts.hasSuggestions } : {}),
  ...(opts.messages !== undefined ? { messages: opts.messages } : {}),
  ...(opts.schema !== undefined ? { schema: opts.schema } : {}),
  ...(opts.defaultOptions !== undefined ? { defaultOptions: opts.defaultOptions } : {}),
  docs: {
    description: opts.description,
    effectVersion: opts.effectVersion ?? "both",
    ...(opts.recommendedOptions !== undefined
      ? { recommendedOptions: opts.recommendedOptions }
      : {}),
    ...opts.docs,
  },
});

// ---------------------------------------------------------------------------
// Convenience rule factories (common patterns)
// ---------------------------------------------------------------------------

/**
 * Create a rule that bans `obj.prop` member expression access.
 *
 * Replaces the common `memberExprRule` utility pattern.
 *
 * @since 0.1.0
 */
export const banMember = (
  obj: string,
  prop: string | ReadonlyArray<string>,
  opts: {
    readonly message: string;
    readonly meta?:
      | { readonly type?: "problem" | "suggestion"; readonly effectVersion?: EffectVersion }
      | undefined;
  },
): CreateRule =>
  define({
    name: `ban-${obj}-${P.isString(prop) ? prop : Arr.join(prop, "-")}`,
    meta: meta({
      type: opts.meta?.type ?? "suggestion",
      description: opts.message,
      effectVersion: opts.meta?.effectVersion,
    }),
    create: function* () {
      const ctx = yield* RuleContext;
      return {
        MemberExpression: (node: ESTree.Node) =>
          pipe(
            AST.narrow(node, "MemberExpression"),
            Option.flatMap(AST.matchMember(obj, prop)),
            Option.match({
              onNone: () => Effect.void,
              onSome: (matched) =>
                ctx.report(
                  makeDiagnostic({
                    node: matched,
                    message: opts.message,
                  }),
                ),
            }),
          ),
      };
    },
  });
