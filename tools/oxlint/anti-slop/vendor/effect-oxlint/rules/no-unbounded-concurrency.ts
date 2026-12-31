import { concurrencyRule } from "../../../effect/shared/concurrency.ts";

export const noUnboundedConcurrency = concurrencyRule("unbounded");
