import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { create, fromBinary } from "@bufbuild/protobuf";
import { CodeGeneratorRequestSchema, FileDescriptorSetSchema } from "@bufbuild/protobuf/wkt";
import { expect, test } from "vitest";
import { plugin } from "./plugin.ts";

const testdata = join(import.meta.dirname, "../testdata");

/** Compiles one module of `testdata` with buf, with every imported file included. */
function compile(module: string) {
  const result = spawnSync("buf", ["build", module, "--as-file-descriptor-set", "-o", "-"], {
    cwd: testdata,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`buf build failed: ${result.stderr.toString()}`);
  }
  return fromBinary(FileDescriptorSetSchema, result.stdout).file;
}

const modules = { proto: compile("proto"), unsupported: compile("unsupported") };

/** Runs the plugin in this process, as `buf generate` runs it for the committed output. */
function generate(module: keyof typeof modules, parameter: string) {
  const protoFile = modules[module];
  const response = plugin.run(
    create(CodeGeneratorRequestSchema, {
      fileToGenerate: protoFile
        .map((file) => file.name)
        .filter((name) => !name.startsWith("buf/") && !name.startsWith("google/")),
      parameter,
      protoFile,
    }),
  );
  return response.file.map((file) => ({ name: file.name, content: file.content }));
}

// Each row matches one plugin entry of testdata/buf.gen.yaml or testdata/buf.gen.unsupported.yaml.
test.each([
  ["proto", "valibot", "gen/valibot"],
  ["proto", "zod", "gen/zod"],
  ["proto", "zod-mini", "gen/zod-mini"],
  ["unsupported", "valibot", "gen/unsupported"],
] as const)("the %s fixtures with lib=%s match the committed output", (module, lib, directory) => {
  const files = generate(module, `target=ts,lib=${lib},import_extension=ts`);

  // A file without a message has no output, so the plugin writes exactly the committed files.
  const committed = readdirSync(join(testdata, directory), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".ts"))
    .toSorted();
  expect(files.map((file) => file.name).toSorted()).toEqual(committed);
  for (const { name, content } of files) {
    expect(content, name).toBe(readFileSync(join(testdata, directory, name), "utf8"));
  }
});

test("unsupported=error lists each unsupported rule and no supported rule", () => {
  let message = "";
  try {
    generate("unsupported", "target=ts,lib=valibot,unsupported=error");
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }

  expect(message).toMatch(/^unsupported protovalidate rules:\n {2}pvschema\./u);
  expect(message).toMatch(
    /\nRemove the plugin option unsupported=error to generate schemas without these rules\.$/u,
  );
  // The skip mode writes the same rules as comments, with white space collapsed.
  const committed = readFileSync(
    join(testdata, "gen/unsupported/pvschema/test/v1/unsupported_pvschema.ts"),
    "utf8",
  );
  const skipped = [...committed.matchAll(/^\/\/ Skipped unsupported rule on (.+)$/gmu)].map(
    ([, rule]) => rule,
  );
  expect(skipped.length).toBeGreaterThan(0);
  // Each rule starts on a line with two spaces. The last line is the hint.
  const lines = message
    .slice(0, message.lastIndexOf("\n"))
    .split("\n  ")
    .map((line) => line.replaceAll(/\s+/gu, " ").trim());
  for (const rule of skipped) {
    expect(lines).toContain(rule);
  }
  expect(message).not.toContain("Unsupported.supported");
});
