// Fails a production build when the environment is wrong (spec 017). Runs before `next build` (npm "prebuild").
// It does nothing for preview and local builds, which accept test keys and a thin environment.
// Messages name the variable and the problem, never a value.

import { isStrictEnv, problemsMessage, validateEnv } from "../src/lib/env-core.ts";

if (!isStrictEnv(process.env)) {
  console.log("check-env: not a production build (VERCEL_ENV is not production); nothing to check.");
  process.exit(0);
}

const result = validateEnv(process.env, { strict: true });
if (result.ok) {
  console.log("check-env: the production environment looks right.");
  process.exit(0);
}

console.error(problemsMessage(result.problems));
for (const problem of result.problems) console.error(`  ${problem.name}: ${problem.reason}`);
process.exit(1);
