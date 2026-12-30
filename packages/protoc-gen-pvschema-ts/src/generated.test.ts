import {
  create,
  type DescMessage,
  equals,
  fromBinary,
  type MessageInitShape,
  toBinary,
} from "@bufbuild/protobuf";
import { createValidator } from "@bufbuild/protovalidate";
import { expect, test } from "vitest";
import * as v from "valibot";
import type * as z from "zod";
import type * as zm from "zod/mini";
import { AllTypesSchema, CoverageSchema } from "../testdata/gen/es/pvschema/test/v1/coverage_pb.js";
import { EdgeSchema } from "../testdata/gen/es/pvschema/test/v1/edge_pb.js";
import {
  CollectionsSchema,
  NumbersSchema,
  StringsSchema,
} from "../testdata/gen/es/pvschema/test/v1/rules_pb.js";
import { StructureSchema, TreeSchema } from "../testdata/gen/es/pvschema/test/v1/structure_pb.js";
import * as coverageValibot from "../testdata/gen/valibot/pvschema/test/v1/coverage_pvschema.ts";
import * as edgeValibot from "../testdata/gen/valibot/pvschema/test/v1/edge_pvschema.ts";
import * as rulesValibot from "../testdata/gen/valibot/pvschema/test/v1/rules_pvschema.ts";
import * as structureValibot from "../testdata/gen/valibot/pvschema/test/v1/structure_pvschema.ts";
import * as coverageZodMini from "../testdata/gen/zod-mini/pvschema/test/v1/coverage_pvschema.ts";
import * as edgeZodMini from "../testdata/gen/zod-mini/pvschema/test/v1/edge_pvschema.ts";
import * as rulesZodMini from "../testdata/gen/zod-mini/pvschema/test/v1/rules_pvschema.ts";
import * as structureZodMini from "../testdata/gen/zod-mini/pvschema/test/v1/structure_pvschema.ts";
import * as coverageZod from "../testdata/gen/zod/pvschema/test/v1/coverage_pvschema.ts";
import * as edgeZod from "../testdata/gen/zod/pvschema/test/v1/edge_pvschema.ts";
import * as rulesZod from "../testdata/gen/zod/pvschema/test/v1/rules_pvschema.ts";
import * as structureZod from "../testdata/gen/zod/pvschema/test/v1/structure_pvschema.ts";

type Verdict = "valid" | "invalid";

type Case = {
  name: string;
  patch: Record<string, unknown>;
  expected: Verdict;
  /**
   * What protovalidate decides, when it differs from `expected`.
   * "untyped" marks a value that the protobuf types cannot hold, so protovalidate never sees it.
   */
  protovalidate?: Verdict | "untyped";
};

type Suite = {
  desc: DescMessage;
  valibot: v.GenericSchema;
  zod: z.ZodType;
  zodMini: zm.ZodMiniType;
  base: Record<string, unknown>;
  cases: Case[];
};

const valid = (name: string, patch: Record<string, unknown>): Case => ({
  name,
  patch,
  expected: "valid",
});
const invalid = (name: string, patch: Record<string, unknown>): Case => ({
  name,
  patch,
  expected: "invalid",
});
const untyped = (name: string, patch: Record<string, unknown>): Case => ({
  name,
  patch,
  expected: "invalid",
  protovalidate: "untyped",
});

const validStrings = {
  minMax: "ab",
  len: "abc",
  pattern: "ab/12",
  affixes: "pre-fix",
  email: "a@example.com",
  uuid: "123e4567-e89b-12d3-a456-426614174000",
  uri: "https://example.com/a",
  ipv4: "192.168.0.1",
  ipv6: "::1",
  in: "a",
  notIn: "c",
  const: "fixed",
  bytes: "ab",
  required: "x",
  ignoreZero: "",
  ignoreAlways: "",
  ulid: "01ARZ3NDEKTSV4RRFFQ69G5FAV",
};

const validTree = { label: "root", children: [] };

const suites: Record<string, Suite> = {
  Strings: {
    desc: StringsSchema,
    valibot: rulesValibot.StringsValidationSchema,
    zod: rulesZod.StringsValidationSchema,
    zodMini: rulesZodMini.StringsValidationSchema,
    base: validStrings,
    cases: [
      valid("base", {}),
      invalid("min_len", { minMax: "a" }),
      invalid("max_len", { minMax: "abcdef" }),
      invalid("len", { len: "ab" }),
      invalid("pattern", { pattern: "AB/12" }),
      invalid("suffix", { affixes: "pre-fi" }),
      invalid("contains", { affixes: "prefix" }),
      invalid("not_contains", { affixes: "prex-fix" }),
      invalid("email", { email: "abc" }),
      invalid("uuid", { uuid: "x" }),
      invalid("uri", { uri: "not a uri" }),
      invalid("ipv4", { ipv4: "::1" }),
      invalid("ipv6", { ipv6: "1.2.3.4" }),
      invalid("in", { in: "c" }),
      invalid("not_in", { notIn: "a" }),
      invalid("const", { const: "other" }),
      invalid("min_bytes", { bytes: "a" }),
      invalid("max_bytes", { bytes: "あい" }),
      valid("bytes counts UTF-8 bytes", { bytes: "あ" }),
      invalid("required", { required: "" }),
      valid("ignore zero, set", { ignoreZero: "abc" }),
      invalid("ignore zero, short", { ignoreZero: "ab" }),
      valid("ignore always", { ignoreAlways: "x" }),
      valid("optional, set", { optional: "abc" }),
      invalid("optional, short", { optional: "ab" }),
      invalid("ulid", { ulid: "x" }),
      invalid("min_len counts code points", { minMax: "😀" }),
      valid("max_len counts code points", { minMax: "😀😀😀😀😀" }),
      valid("len counts code points", { len: "😀😀😀" }),
      valid("email without a top-level domain", { email: "a@localhost" }),
      valid("email with consecutive dots", { email: "a..b@example.com" }),
    ],
  },
  Numbers: {
    desc: NumbersSchema,
    valibot: rulesValibot.NumbersValidationSchema,
    zod: rulesZod.NumbersValidationSchema,
    zodMini: rulesZodMini.NumbersValidationSchema,
    base: {
      int32Range: 1,
      uint32Exclusive: 2,
      int64Range: 1n,
      uint64Plain: 0n,
      doubleRange: 0.5,
      floatPlain: 0,
      in: 1,
      notIn: 3,
      const: 7n,
      required: 1,
      plain: 0,
      mustBeTrue: true,
      bytesLen: new Uint8Array(1),
      asString: "0",
    },
    cases: [
      valid("base", {}),
      invalid("gte", { int32Range: 0 }),
      invalid("lt", { int32Range: 10 }),
      valid("below lt", { int32Range: 9 }),
      untyped("int32 fraction", { int32Range: 1.5 }),
      untyped("int32 overflow", { plain: 2 ** 31 }),
      untyped("int32 from string", { plain: "1" }),
      invalid("gt", { uint32Exclusive: 1 }),
      invalid("lte", { uint32Exclusive: 11 }),
      valid("at lte", { uint32Exclusive: 10 }),
      invalid("int64 gte", { int64Range: 0n }),
      invalid("int64 lte", { int64Range: 11n }),
      untyped("int64 from number", { int64Range: 1 }),
      untyped("uint64 negative", { uint64Plain: -1n }),
      invalid("double gt", { doubleRange: 0 }),
      invalid("double lt", { doubleRange: 1 }),
      invalid("in", { in: 3 }),
      invalid("not_in", { notIn: 1 }),
      invalid("const", { const: 8n }),
      invalid("required", { required: 0 }),
      invalid("bool const", { mustBeTrue: false }),
      invalid("bytes min_len", { bytesLen: new Uint8Array(0) }),
      invalid("bytes max_len", { bytesLen: new Uint8Array(3) }),
    ],
  },
  Collections: {
    desc: CollectionsSchema,
    valibot: rulesValibot.CollectionsValidationSchema,
    zod: rulesZod.CollectionsValidationSchema,
    zodMini: rulesZodMini.CollectionsValidationSchema,
    base: {
      tags: ["ab"],
      scores: { ab: 1 },
      defined: 1,
      definedNotZero: 1,
      open: 99,
      in: 1,
      colors: [1],
      byNumber: { 1: "a" },
      ids: [1n, 2n],
    },
    cases: [
      valid("base", {}),
      invalid("min_items", { tags: [] }),
      invalid("max_items", { tags: ["ab", "cd", "ef", "gh"] }),
      invalid("unique", { tags: ["ab", "ab"] }),
      invalid("items", { tags: ["a"] }),
      invalid("min_pairs", { scores: {} }),
      invalid("max_pairs", { scores: { ab: 1, cd: 2, ef: 3 } }),
      invalid("keys", { scores: { a: 1 } }),
      invalid("values", { scores: { ab: -1 } }),
      valid("defined_only accepts zero", { defined: 0 }),
      invalid("defined_only", { defined: 9 }),
      invalid("defined_only with not_in", { definedNotZero: 0 }),
      invalid("enum in", { in: 3 }),
      invalid("repeated enum items", { colors: [9] }),
      invalid("unique bigint", { ids: [1n, 1n] }),
    ],
  },
  Structure: {
    desc: StructureSchema,
    valibot: structureValibot.StructureValidationSchema,
    zod: structureZod.StructureValidationSchema,
    zodMini: structureZodMini.StructureValidationSchema,
    base: {
      requiredNested: { name: "a" },
      list: [],
      byName: {},
      requiredChoice: { case: "a", value: "" },
      wrappedList: [],
    },
    cases: [
      valid("base", {}),
      invalid("required message", { requiredNested: undefined }),
      invalid("required message content", { requiredNested: { name: "" } }),
      invalid("optional message content", { nested: { name: "" } }),
      invalid("imported message content", { imported: { ...validStrings, len: "" } }),
      valid("imported message", { imported: validStrings }),
      invalid("message list", { list: [{ name: "" }] }),
      invalid("message map", { byName: { key: { name: "" } } }),
      valid("oneof unset", { contact: { case: undefined } }),
      valid("oneof string", { contact: { case: "phone", value: "123" } }),
      invalid("oneof string rule", { contact: { case: "phone", value: "12" } }),
      invalid("oneof message rule", { contact: { case: "person", value: { name: "" } } }),
      invalid("oneof enum rule", { contact: { case: "color", value: 9 } }),
      untyped("oneof unknown case", { contact: { case: "fax", value: "123" } }),
      invalid("required oneof", { requiredChoice: { case: undefined } }),
      valid("required oneof, other case", { requiredChoice: { case: "b", value: 1 } }),
      valid("timestamp", { timestamp: { seconds: 1n, nanos: 0 } }),
      valid("duration", { duration: { seconds: 1n, nanos: 0 } }),
      valid("field mask", { fieldMask: { paths: ["a"] } }),
      valid("struct", { struct: { a: 1 } }),
      valid("wrapper", { wrapped: "ab" }),
      invalid("wrapper rule", { wrapped: "a" }),
      valid("wrapper list", { wrappedList: [{ value: 1 }] }),
    ],
  },
  Tree: {
    desc: TreeSchema,
    valibot: structureValibot.TreeValidationSchema,
    zod: structureZod.TreeValidationSchema,
    zodMini: structureZodMini.TreeValidationSchema,
    base: validTree,
    cases: [
      valid("base", {}),
      valid("nested", { children: [{ label: "child", children: [validTree] }] }),
      invalid("recursive child", {
        children: [{ label: "child", children: [{ label: "", children: [] }] }],
      }),
      {
        name: "mutually recursive, which protovalidate-es 1.3.0 does not descend into",
        patch: { leaf: { parent: { label: "", children: [] } } },
        expected: "invalid",
        protovalidate: "valid",
      },
    ],
  },
  Edge: {
    desc: EdgeSchema,
    valibot: edgeValibot.EdgeValidationSchema,
    zod: edgeZod.EdgeValidationSchema,
    zodMini: edgeZodMini.EdgeValidationSchema,
    base: {
      ignoredList: [],
      requiredIgnoreZero: "abc",
      keyed: {},
      constIn: "a",
      equalBounds: 5,
      requiredString: "1",
      unsignedBig: 0n,
      signedBig: 0n,
      ratio: 0.5,
      ignoreZeroList: [],
      guid: "123e4567-e89b-02d3-a456-426614174000",
    },
    cases: [
      valid("base", {}),
      valid("IGNORE_ALWAYS turns off the rules inside a message", { ignored: { name: "" } }),
      valid("IGNORE_ALWAYS turns off the rules inside listed messages", {
        ignoredList: [{ name: "" }],
      }),
      invalid("IGNORE_IF_ZERO_VALUE does nothing on an optional field", { optionalIgnoreZero: "" }),
      invalid("required wins over IGNORE_IF_ZERO_VALUE", { requiredIgnoreZero: "" }),
      invalid("required with IGNORE_IF_ZERO_VALUE keeps the rules", { requiredIgnoreZero: "ab" }),
      valid("map keys in, one key", { keyed: { a: 1 } }),
      invalid("map keys in, other key", { keyed: { c: 1 } }),
      invalid("const and in both apply", { constIn: "b" }),
      invalid("equal bounds", { equalBounds: 7 }),
      invalid("required on an int64 string", { requiredString: "0" }),
      untyped("int64 string that is not a number", { requiredString: "abc" }),
      untyped("uint64 overflow", { unsignedBig: 2n ** 64n }),
      untyped("int64 overflow", { signedBig: 2n ** 63n }),
      invalid("float below the bound", { ratio: 0.05 }),
      {
        name: "float at the bound, which protovalidate-es compares without rounding to 32 bits",
        patch: { ratio: 0.1 },
        expected: "valid",
        protovalidate: "invalid",
      },
      {
        name: "IGNORE_IF_ZERO_VALUE on a repeated field leaves its rules out",
        patch: { ignoreZeroList: ["a"] },
        expected: "valid",
        protovalidate: "invalid",
      },
      invalid("IGNORE_IF_ZERO_VALUE does nothing on a oneof member", {
        choice: { case: "text", value: "" },
      }),
      invalid("nested message with a clashing name", { nestedTwin: { nested: "" } }),
      invalid("top-level message with a clashing name", { topLevelTwin: { topLevel: "" } }),
      invalid("uuid", { guid: "x" }),
    ],
  },
  Coverage: {
    desc: CoverageSchema,
    valibot: coverageValibot.CoverageValidationSchema,
    zod: coverageZod.CoverageValidationSchema,
    zodMini: coverageZodMini.CoverageValidationSchema,
    base: {
      plainBool: false,
      exampleBool: false,
      lenBytes: "abc",
      unsignedString: "1",
      requiredBig: 1n,
      requiredBool: true,
      requiredMap: { a: "b" },
      ignoreZeroBig: 0n,
      ignoreZeroPlain: "",
      enumNotIn: 0,
      enumExample: 0,
      intExample: 0,
      floatIn: 0.5,
      bytesExample: new Uint8Array(0),
      requiredList: [new Uint8Array(1)],
      requiredBytes: new Uint8Array(1),
      requiredEnum: 1,
    },
    cases: [
      valid("base", {}),
      untyped("bool from string", { plainBool: "true" }),
      invalid("len_bytes", { lenBytes: "ab" }),
      valid("len_bytes counts UTF-8 bytes", { lenBytes: "あ" }),
      untyped("negative unsigned int64 string", { unsignedString: "-1" }),
      invalid("required int64", { requiredBig: 0n }),
      invalid("required bool", { requiredBool: false }),
      invalid("required map", { requiredMap: {} }),
      valid("int64 above the bound", { ignoreZeroBig: 6n }),
      invalid("int64 at the bound", { ignoreZeroBig: 5n }),
      valid("any value without rules", { ignoreZeroPlain: "x" }),
      invalid("enum not_in", { enumNotIn: 1 }),
      valid("enum not_in accepts an undefined number", { enumNotIn: 99 }),
      invalid("float in", { floatIn: 0.3 }),
      {
        name: "float in, which protovalidate-es compares without rounding to 32 bits",
        patch: { floatIn: 0.1 },
        expected: "valid",
        protovalidate: "invalid",
      },
      invalid("required repeated", { requiredList: [] }),
      invalid("required bytes", { requiredBytes: new Uint8Array(0) }),
      invalid("required enum", { requiredEnum: 0 }),
      invalid("required enum with defined_only", { requiredEnum: 9 }),
    ],
  },
  AllTypes: {
    desc: AllTypesSchema,
    valibot: coverageValibot.AllTypesValidationSchema,
    zod: coverageZod.AllTypesValidationSchema,
    zodMini: coverageZodMini.AllTypesValidationSchema,
    base: {
      doubleValue: 1.5,
      floatValue: 1.5,
      int32Value: 1,
      sint32Value: 1,
      sfixed32Value: 1,
      uint32Value: 1,
      fixed32Value: 1,
      int64Value: 1n,
      sint64Value: 1n,
      sfixed64Value: 1n,
      uint64Value: 1n,
      fixed64Value: 1n,
      falseOnly: false,
      notEmail: "not an email",
      enumConst: 2,
      enumMap: {},
      notUnique: ["a", "a"],
    },
    cases: [
      valid("base", {}),
      invalid("doubleValue at the bound", { doubleValue: 0 }),
      invalid("floatValue at the bound", { floatValue: 0 }),
      invalid("int32Value at the bound", { int32Value: 0 }),
      invalid("sint32Value at the bound", { sint32Value: 0 }),
      invalid("sfixed32Value at the bound", { sfixed32Value: 0 }),
      invalid("uint32Value at the bound", { uint32Value: 0 }),
      invalid("fixed32Value at the bound", { fixed32Value: 0 }),
      invalid("sint64Value at the bound", { sint64Value: 0n }),
      invalid("sfixed64Value at the bound", { sfixed64Value: 0n }),
      invalid("uint64Value at the bound", { uint64Value: 0n }),
      invalid("int64 in", { int64Value: 3n }),
      invalid("fixed64 at the bound", { fixed64Value: 10n }),
      invalid("bool const false", { falseOnly: true }),
      invalid("enum const", { enumConst: 1 }),
      invalid("enum map values", { enumMap: { key: 9 } }),
      valid("double wrapper", { doubleWrapper: 1.5 }),
      invalid("double wrapper rule", { doubleWrapper: 0 }),
      invalid("float wrapper rule", { floatWrapper: 0 }),
      invalid("int64 wrapper rule", { int64Wrapper: 0n }),
      invalid("uint64 wrapper rule", { uint64Wrapper: 0n }),
      invalid("int32 wrapper rule", { int32Wrapper: 0 }),
      invalid("uint32 wrapper rule", { uint32Wrapper: 0 }),
      invalid("bool wrapper rule", { boolWrapper: false }),
      invalid("string wrapper rule", { stringWrapper: "" }),
      invalid("bytes wrapper rule", { bytesWrapper: new Uint8Array(0) }),
      valid("empty", { empty: {} }),
      valid("any", { any: { typeUrl: "type.googleapis.com/x", value: new Uint8Array(1) } }),
      untyped("any without bytes", { any: { typeUrl: "x", value: "y" } }),
    ],
  },
};

const validator = createValidator();

const verdict = (success: boolean): Verdict => (success ? "valid" : "invalid");

for (const [message, suite] of Object.entries(suites)) {
  for (const { name, patch, expected, protovalidate = expected } of suite.cases) {
    const value = { ...suite.base, ...patch };

    test(`${message}: ${name}`, () => {
      expect(verdict(v.safeParse(suite.valibot, value).success), "valibot").toBe(expected);
      expect(verdict(suite.zod.safeParse(value).success), "zod").toBe(expected);
      expect(verdict(suite.zodMini.safeParse(value).success), "zod/mini").toBe(expected);
      if (protovalidate !== "untyped") {
        const result = validator.validate(suite.desc, create(suite.desc, value));
        expect(verdict(result.kind === "valid"), "protovalidate").toBe(protovalidate);
      }
    });
  }
}

// A richer value than `base` for the round trips: every kind of field is set.
const filled: Record<string, Record<string, unknown>> = {
  Strings: { optional: "abc", ignoreZero: "abc" },
  Numbers: { uint64Plain: 2n ** 64n - 1n, floatPlain: 1.5, asString: "-9223372036854775808" },
  Collections: { byNumber: { 1: "a", 2: "b" }, colors: [1, 2, 3] },
  Structure: {
    nested: { name: "nested" },
    imported: validStrings,
    list: [{ name: "a" }, { name: "b" }],
    byName: { key: { name: "c" } },
    contact: { case: "person", value: { name: "d" } },
    requiredChoice: { case: "b", value: 1 },
    timestamp: { seconds: 1n, nanos: 2 },
    duration: { seconds: 3n, nanos: 4 },
    fieldMask: { paths: ["a", "b"] },
    wrapped: "ab",
    wrappedList: [{ value: 1 }],
  },
  Tree: { children: [{ label: "child", children: [validTree] }], leaf: { parent: validTree } },
  Edge: { ignored: { name: "" }, keyed: { a: 1 }, choice: { case: "text", value: "abc" } },
  Coverage: { plainBool: true, unsignedString: "18446744073709551615", ignoreZeroBig: 6n },
  AllTypes: {
    enumMap: { key: 1 },
    doubleWrapper: 1.5,
    floatWrapper: 1.5,
    int64Wrapper: 1n,
    uint64Wrapper: 1n,
    int32Wrapper: 1,
    uint32Wrapper: 1,
    boolWrapper: true,
    stringWrapper: "a",
    bytesWrapper: new Uint8Array(1),
    empty: {},
    any: { typeUrl: "type.googleapis.com/x", value: new Uint8Array(1) },
  },
};

for (const [message, suite] of Object.entries(suites)) {
  const value = { ...suite.base, ...filled[message] };
  const parsers: [string, (input: unknown) => unknown][] = [
    ["valibot", (input) => v.parse(suite.valibot, input)],
    ["zod", (input) => suite.zod.parse(input)],
    ["zod/mini", (input) => suite.zodMini.parse(input)],
  ];

  for (const [lib, parse] of parsers) {
    test(`${message}: form values become a message that survives the wire (${lib})`, () => {
      const sent = create(suite.desc, parse(value) as MessageInitShape<typeof suite.desc>);
      const received = fromBinary(suite.desc, toBinary(suite.desc, sent));
      expect(equals(suite.desc, sent, received)).toBe(true);
      expect(
        equals(suite.desc, sent, create(suite.desc, value)),
        "the schema changed the values",
      ).toBe(true);
    });

    test(`${message}: a received message is valid form input (${lib})`, () => {
      const received = fromBinary(suite.desc, toBinary(suite.desc, create(suite.desc, value)));
      const formValues = parse(received);
      expect(formValues).not.toHaveProperty("$typeName");
      const sentAgain = create(suite.desc, formValues as MessageInitShape<typeof suite.desc>);
      expect(equals(suite.desc, sentAgain, received)).toBe(true);
    });
  }
}

test("issue paths point at the failing field", () => {
  const value = {
    ...suites["Structure"]?.base,
    list: [{ name: "a" }, { name: "" }],
    contact: { case: "phone", value: "12" },
  };
  const valibot = v.safeParse(structureValibot.StructureValidationSchema, value);
  expect(valibot.issues?.map((issue) => v.getDotPath(issue))).toEqual([
    "list.1.name",
    "contact.value",
  ]);
  const zod = structureZod.StructureValidationSchema.safeParse(value);
  expect(zod.error?.issues.map((issue) => issue.path.join("."))).toEqual([
    "list.1.name",
    "contact.value",
  ]);
});

test("a validated value creates a message", () => {
  const parsed = v.parse(rulesValibot.StringsValidationSchema, validStrings);
  expect(create(StringsSchema, parsed).minMax).toBe("ab");
});

type Assignable<Output, Init> = [Output] extends [Init] ? true : false;

/** Each generated schema outputs a value that `create()` accepts. A `false` entry fails the type check. */
export type OutputsAreInitShapes = [
  Assignable<
    v.InferOutput<typeof rulesValibot.StringsValidationSchema>,
    MessageInitShape<typeof StringsSchema>
  >,
  Assignable<
    v.InferOutput<typeof rulesValibot.NumbersValidationSchema>,
    MessageInitShape<typeof NumbersSchema>
  >,
  Assignable<
    v.InferOutput<typeof rulesValibot.CollectionsValidationSchema>,
    MessageInitShape<typeof CollectionsSchema>
  >,
  Assignable<
    v.InferOutput<typeof structureValibot.StructureValidationSchema>,
    MessageInitShape<typeof StructureSchema>
  >,
  Assignable<
    v.InferOutput<typeof structureValibot.TreeValidationSchema>,
    MessageInitShape<typeof TreeSchema>
  >,
  Assignable<
    z.infer<typeof rulesZod.StringsValidationSchema>,
    MessageInitShape<typeof StringsSchema>
  >,
  Assignable<
    z.infer<typeof rulesZod.NumbersValidationSchema>,
    MessageInitShape<typeof NumbersSchema>
  >,
  Assignable<
    z.infer<typeof rulesZod.CollectionsValidationSchema>,
    MessageInitShape<typeof CollectionsSchema>
  >,
  Assignable<
    z.infer<typeof structureZod.StructureValidationSchema>,
    MessageInitShape<typeof StructureSchema>
  >,
  Assignable<
    z.infer<typeof structureZod.TreeValidationSchema>,
    MessageInitShape<typeof TreeSchema>
  >,
  Assignable<
    zm.infer<typeof rulesZodMini.StringsValidationSchema>,
    MessageInitShape<typeof StringsSchema>
  >,
  Assignable<
    zm.infer<typeof rulesZodMini.NumbersValidationSchema>,
    MessageInitShape<typeof NumbersSchema>
  >,
  Assignable<
    zm.infer<typeof rulesZodMini.CollectionsValidationSchema>,
    MessageInitShape<typeof CollectionsSchema>
  >,
  Assignable<
    zm.infer<typeof structureZodMini.StructureValidationSchema>,
    MessageInitShape<typeof StructureSchema>
  >,
  Assignable<
    zm.infer<typeof structureZodMini.TreeValidationSchema>,
    MessageInitShape<typeof TreeSchema>
  >,
  Assignable<
    v.InferOutput<typeof edgeValibot.EdgeValidationSchema>,
    MessageInitShape<typeof EdgeSchema>
  >,
  Assignable<z.infer<typeof edgeZod.EdgeValidationSchema>, MessageInitShape<typeof EdgeSchema>>,
  Assignable<
    zm.infer<typeof edgeZodMini.EdgeValidationSchema>,
    MessageInitShape<typeof EdgeSchema>
  >,
  Assignable<
    v.InferOutput<typeof coverageValibot.AllTypesValidationSchema>,
    MessageInitShape<typeof AllTypesSchema>
  >,
  Assignable<
    z.infer<typeof coverageZod.AllTypesValidationSchema>,
    MessageInitShape<typeof AllTypesSchema>
  >,
  Assignable<
    v.InferOutput<typeof coverageValibot.CoverageValidationSchema>,
    MessageInitShape<typeof CoverageSchema>
  >,
  Assignable<
    z.infer<typeof coverageZod.CoverageValidationSchema>,
    MessageInitShape<typeof CoverageSchema>
  >,
] extends true[]
  ? true
  : never;

export const outputsAreInitShapes: OutputsAreInitShapes = true;

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/** Each generated `Input` type is the input type of its schema. A `false` entry fails the type check. */
export type InputTypesMatch = [
  Same<rulesValibot.StringsInput, v.InferInput<typeof rulesValibot.StringsValidationSchema>>,
  Same<rulesZod.StringsInput, z.input<typeof rulesZod.StringsValidationSchema>>,
  Same<rulesZodMini.StringsInput, zm.input<typeof rulesZodMini.StringsValidationSchema>>,
] extends true[]
  ? true
  : never;

export const inputTypesMatch: InputTypesMatch = true;
