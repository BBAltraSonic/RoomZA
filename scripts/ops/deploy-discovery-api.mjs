import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

/**
 * Variables Workers Builds sets for the Worker it is connected to ("pinpoint").
 * With them, `wrangler deploy` renames any Worker to that name and checks its
 * tag, so the discovery API would be uploaded as "pinpoint" and then replaced
 * by the app, leaving "roomza-discovery-api" on old code. Wrangler only checks
 * that they exist, so they must be removed, not set to an empty value.
 */
export const WORKERS_BUILDS_TARGET_VARIABLES = [
  "WRANGLER_CI_OVERRIDE_NAME",
  "WRANGLER_CI_MATCH_TAG",
];

/**
 * Copy an environment without the Workers Builds target variables.
 * @param {Record<string, string | undefined>} env
 */
export function withoutWorkersBuildsTarget(env) {
  const copy = { ...env };
  for (const name of WORKERS_BUILDS_TARGET_VARIABLES) delete copy[name];
  return copy;
}

export const DISCOVERY_API_DEPLOY_COMMAND = [
  "node",
  "scripts/ops/with-cloudflare-network.mjs",
  "wrangler",
  "deploy",
  "--config",
  "workers/discovery-api/wrangler.jsonc",
  "--keep-vars",
];

function runCli() {
  const [command, ...args] = DISCOVERY_API_DEPLOY_COMMAND;
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: withoutWorkersBuildsTarget(process.env),
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

const invokedDirectly =
  process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);

if (invokedDirectly || import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runCli();
}
