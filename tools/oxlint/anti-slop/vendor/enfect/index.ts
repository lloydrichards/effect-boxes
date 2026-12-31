import avoidExpectInIf from "./rules/avoid-expect-in-if.ts";
import avoidMutableState from "./rules/avoid-mutable-state.ts";
import avoidOptionGetorthrow from "./rules/avoid-option-getorthrow.ts";
import effectPromiseVsTrypromise from "./rules/effect-promise-vs-trypromise.ts";
import effectRunInBody from "./rules/effect-run-in-body.ts";
import noCauseInHttpResponse from "./rules/no-cause-in-http-response.ts";
import noEffectIgnoreThenAs from "./rules/no-effect-ignore-then-as.ts";
import preferDurationConstructors from "./rules/prefer-duration-constructors.ts";
import preferOptionOverNull from "./rules/prefer-option-over-null.ts";
import preferRedactedConfig from "./rules/prefer-redacted-config.ts";
import yieldInForLoop from "./rules/yield-in-for-loop.ts";

export default {
  meta: { name: "enfect" },
  rules: {
    "avoid-expect-in-if": avoidExpectInIf,
    "avoid-mutable-state": avoidMutableState,
    "avoid-option-getorthrow": avoidOptionGetorthrow,
    "effect-promise-vs-trypromise": effectPromiseVsTrypromise,
    "effect-run-in-body": effectRunInBody,
    "no-cause-in-http-response": noCauseInHttpResponse,
    "no-effect-ignore-then-as": noEffectIgnoreThenAs,
    "prefer-duration-constructors": preferDurationConstructors,
    "prefer-option-over-null": preferOptionOverNull,
    "prefer-redacted-config": preferRedactedConfig,
    "yield-in-for-loop": yieldInForLoop,
  },
};
