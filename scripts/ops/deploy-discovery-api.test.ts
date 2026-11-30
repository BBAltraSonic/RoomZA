import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  DISCOVERY_API_DEPLOY_COMMAND,
  WORKERS_BUILDS_TARGET_VARIABLES,
  withoutWorkersBuildsTarget,
} from "./deploy-discovery-api.mjs";

describe("deploy-discovery-api", () => {
  it("should remove the Workers Builds name override and match tag", () => {
    const env = withoutWorkersBuildsTarget({
      WRANGLER_CI_OVERRIDE_NAME: "pinpoint",
      WRANGLER_CI_MATCH_TAG: "tag",
      CLOUDFLARE_API_TOKEN: "token",
    });

    for (const name of WORKERS_BUILDS_TARGET_VARIABLES) expect(name in env).toBe(false);
    expect(env.CLOUDFLARE_API_TOKEN).toBe("token");
  });

  it("should remove a variable that is set to an empty value", () => {
    expect("WRANGLER_CI_OVERRIDE_NAME" in withoutWorkersBuildsTarget({ WRANGLER_CI_OVERRIDE_NAME: "" })).toBe(false);
  });

  it("should leave the caller's environment unchanged", () => {
    const env = { WRANGLER_CI_OVERRIDE_NAME: "pinpoint" };
    withoutWorkersBuildsTarget(env);
    expect(env.WRANGLER_CI_OVERRIDE_NAME).toBe("pinpoint");
  });

  it("should deploy the discovery API config", () => {
    expect(DISCOVERY_API_DEPLOY_COMMAND).toEqual(expect.arrayContaining([
      "wrangler", "deploy", "--config", "workers/discovery-api/wrangler.jsonc",
    ]));
  });

  it("should be the step deploy:cf uses for the discovery API", () => {
    const scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts as Record<string, string>;
    expect(scripts["deploy:cf"]).toContain("node scripts/ops/deploy-discovery-api.mjs");
    expect(scripts["deploy:cf"]).not.toContain("--config workers/discovery-api/wrangler.jsonc");
  });
});
