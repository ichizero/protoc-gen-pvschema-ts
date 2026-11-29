import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

const testdata = join(import.meta.dirname, "../testdata");

test("unsupported=error fails the generation and lists each rule", () => {
  const out = mkdtempSync(join(tmpdir(), "pvschema-"));
  const template = {
    version: "v2",
    inputs: [{ directory: "unsupported" }],
    plugins: [
      { local: ["node", "../src/main.ts"], out, opt: ["lib=valibot", "unsupported=error"] },
    ],
  };
  const result = spawnSync("buf", ["generate", "--template", JSON.stringify(template)], {
    cwd: testdata,
    encoding: "utf8",
  });
  rmSync(out, { recursive: true });

  expect(result.status).not.toBe(0);
  for (const line of [
    "pvschema.test.v1.Unsupported: message.cel",
    "pvschema.test.v1.Unsupported.name: cel",
    "pvschema.test.v1.Unsupported.host: string.hostname",
    "pvschema.test.v1.Unsupported.at: timestamp rules",
    "pvschema.test.v1.Unsupported.re2_only: string.pattern",
    "pvschema.test.v1.Unsupported.outside: int32 exclusive range",
    "pvschema.test.v1.Unsupported.multiline_pattern: string.pattern",
    "pvschema.test.v1.Unsupported.unique_bytes: repeated.unique on bytes",
  ]) {
    expect(result.stderr).toContain(line);
  }
  expect(result.stderr).not.toContain("Unsupported.supported");
});
