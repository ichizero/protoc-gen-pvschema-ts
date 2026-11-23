import assert from "node:assert/strict";
import { test } from "node:test";
import { create } from "@bufbuild/protobuf";
import { CodeGeneratorRequestSchema } from "@bufbuild/protobuf/wkt";
import { plugin } from "./plugin.ts";

function run(parameter: string) {
  return plugin.run(create(CodeGeneratorRequestSchema, { parameter }));
}

test("accepts each supported lib", () => {
  for (const lib of ["valibot", "zod", "zod-mini"]) {
    assert.equal(run(`target=ts,lib=${lib}`).error, "");
  }
});

test("rejects a missing lib", () => {
  assert.throws(() => run("target=ts"), /lib/);
});

test("rejects an unknown lib", () => {
  assert.throws(() => run("target=ts,lib=yup"), /expected one of valibot, zod, zod-mini/);
});

test("rejects an unknown option", () => {
  assert.throws(() => run("target=ts,lib=zod,foo=bar"), /foo=bar/);
});
