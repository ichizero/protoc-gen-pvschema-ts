import { create } from "@bufbuild/protobuf";
import { CodeGeneratorRequestSchema } from "@bufbuild/protobuf/wkt";
import { expect, test } from "vitest";
import { plugin } from "./plugin.ts";

function run(parameter: string) {
  return plugin.run(create(CodeGeneratorRequestSchema, { parameter }));
}

test("accepts each supported lib", () => {
  for (const lib of ["valibot", "zod", "zod-mini"]) {
    expect(run(`target=ts,lib=${lib}`).error).toBe("");
  }
});

test("rejects a missing lib", () => {
  expect(() => run("target=ts")).toThrow(/lib/u);
});

test("rejects an unknown lib", () => {
  expect(() => run("target=ts,lib=yup")).toThrow(/expected one of valibot, zod, zod-mini/u);
});

test("rejects an unknown option", () => {
  expect(() => run("target=ts,lib=zod,foo=bar")).toThrow(/foo=bar/u);
});

test("accepts each value of unsupported", () => {
  for (const mode of ["skip", "error"]) {
    expect(run(`target=ts,lib=zod,unsupported=${mode}`).error).toBe("");
  }
});

test("rejects an unknown value of unsupported", () => {
  expect(() => run("target=ts,lib=zod,unsupported=warn")).toThrow(
    'invalid option "unsupported=warn": expected one of skip, error',
  );
});

test("names the missing and the unknown option", () => {
  expect(() => run("target=ts")).toThrow(
    'missing option "lib": expected one of valibot, zod, zod-mini',
  );
  expect(() => run("target=ts,lib=zod,foo=bar")).toThrow('unknown option "foo=bar"');
});
