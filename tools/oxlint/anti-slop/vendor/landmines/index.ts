import { noFixedSleep } from "./rules/no-fixed-sleep.ts";
import { noFlakeMasking } from "./rules/no-flake-masking.ts";
import { noUnsignaledPoll } from "./rules/no-unsignaled-poll.ts";
import { strictMsw } from "./rules/strict-msw.ts";

export default {
  meta: { name: "landmines" },
  rules: {
    "no-fixed-sleep": noFixedSleep,
    "no-flake-masking": noFlakeMasking,
    "no-unsignaled-poll": noUnsignaledPoll,
    "strict-msw": strictMsw,
  },
};
