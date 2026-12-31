import noAssertionlessTest from "./rules/ai-patterns/no-assertionless-test.ts";
import noPlaceholderImplementation from "./rules/ai-patterns/no-placeholder-implementation.ts";
import noTautologicalAssertion from "./rules/ai-patterns/no-tautological-assertion.ts";
import noTestEnvBranch from "./rules/ai-patterns/no-test-env-branch.ts";
import noSilentFallback from "./rules/reliability/no-silent-fallback.ts";
import noUndeclaredImport from "./rules/security/no-undeclared-import.ts";

export default {
  meta: { name: "ai-guard" },
  rules: {
    "no-assertionless-test": noAssertionlessTest,
    "no-placeholder-implementation": noPlaceholderImplementation,
    "no-tautological-assertion": noTautologicalAssertion,
    "no-test-env-branch": noTestEnvBranch,
    "no-silent-fallback": noSilentFallback,
    "no-undeclared-import": noUndeclaredImport,
  },
};
