import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "..");

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap(name => {
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [full] : [];
  });
}

/** Lines people can read: skip comments, where the old name does no harm. */
function readableLines(file: string) {
  return readFileSync(file, "utf8").split("\n")
    .map((line, index) => ({ line, number: index + 1 }))
    .filter(({ line }) => !/^\s*(\/\/|\/?\*)/.test(line));
}

describe("brand name", () => {
  it("is Pinpoint everywhere people read it, never Pinpoints", () => {
    const offenders = sourceFiles(SRC).flatMap(file => readableLines(file)
      .filter(({ line }) => /\bPinpoints\b/.test(line))
      .map(({ number }) => `${path.relative(SRC, file)}:${number}`));
    expect(offenders).toEqual([]);
  });

  it("leaves the brand to the root title template", () => {
    const offenders = sourceFiles(path.join(SRC, "app")).flatMap(file => readableLines(file)
      .filter(({ line }) => /title:.*[|—]\s*Pinpoints?\b/.test(line))
      .map(({ number }) => `${path.relative(SRC, file)}:${number}`));
    expect(offenders).toEqual([]);
  });
});
