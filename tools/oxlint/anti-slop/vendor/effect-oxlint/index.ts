import { noAliasTestLayer } from "./rules/no-alias-test-layer.ts";
import { noDynamicImports } from "./rules/no-dynamic-imports.ts";
import { noEagerAcquire } from "./rules/no-eager-acquire.ts";
import { noLocaleCompare } from "./rules/no-locale-compare.ts";
import { noManagedRuntimeInEffect } from "./rules/no-managed-runtime-in-effect.ts";
import { noPerCallCacheConstruction } from "./rules/no-per-call-cache-construction.ts";
import { noPointFreeLog } from "./rules/no-point-free-log.ts";
import { noRunCollectOnUnboundedStream } from "./rules/no-run-collect-on-unbounded-stream.ts";
import { noSilentCatchAll } from "./rules/no-silent-catch-all.ts";
import { noUnboundedConcurrency } from "./rules/no-unbounded-concurrency.ts";
import { requireForceKillAfter } from "./rules/require-force-kill-after.ts";
import { requireSuppressionReason } from "./rules/require-suppression-reason.ts";

export default {
  meta: { name: "effect" },
  rules: {
    noAliasTestLayer: noAliasTestLayer,
    noDynamicImports: noDynamicImports,
    noEagerAcquire: noEagerAcquire,
    noLocaleCompare: noLocaleCompare,
    noManagedRuntimeInEffect: noManagedRuntimeInEffect,
    noPerCallCacheConstruction: noPerCallCacheConstruction,
    noPointFreeLog: noPointFreeLog,
    noRunCollectOnUnboundedStream: noRunCollectOnUnboundedStream,
    noSilentCatchAll: noSilentCatchAll,
    noUnboundedConcurrency: noUnboundedConcurrency,
    requireForceKillAfter: requireForceKillAfter,
    requireSuppressionReason: requireSuppressionReason,
  },
};
