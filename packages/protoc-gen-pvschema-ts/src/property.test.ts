import {
  create,
  createFileRegistry,
  type DescFile,
  type DescMessage,
  type MessageInitShape,
  setExtension,
} from "@bufbuild/protobuf";
import type { Printable } from "@bufbuild/protoplugin";
import {
  FieldDescriptorProto_Label,
  FieldDescriptorProto_Type,
  FieldOptionsSchema,
  type FileDescriptorProto,
  FileDescriptorProtoSchema,
} from "@bufbuild/protobuf/wkt";
import { createValidator } from "@bufbuild/protovalidate";
import {
  field as fieldRulesExtension,
  FieldRulesSchema,
  file_buf_validate_validate,
  Ignore,
} from "@bufbuild/protovalidate/gen/buf/validate/validate_pb.js";
import * as fc from "fast-check";
import * as v from "valibot";
import { expect, test } from "vitest";
import * as z from "zod";
import { buildFile, shortestFloat } from "./build-ir.ts";
import { valibotEmitter } from "./emit-valibot.ts";
import { zodEmitter } from "./emit-zod.ts";
import type { Emitter } from "./emitter.ts";

type Rules = MessageInitShape<typeof FieldRulesSchema>;

type FieldSpec = {
  type: FieldDescriptorProto_Type;
  repeated: boolean;
  optional: boolean;
  rules: Rules;
};

/** Every file that `file` imports, before `file` itself. */
function withDependencies(file: DescFile, seen = new Set<string>()): FileDescriptorProto[] {
  if (seen.has(file.name)) {
    return [];
  }
  seen.add(file.name);
  return [
    ...file.dependencies.flatMap((dependency) => withDependencies(dependency, seen)),
    file.proto,
  ];
}

const validateFiles = withDependencies(file_buf_validate_validate);

/** A proto3 file with one message `M` that has one field `value`. */
function fileWith(spec: FieldSpec): FileDescriptorProto {
  const options = create(FieldOptionsSchema);
  setExtension(options, fieldRulesExtension, create(FieldRulesSchema, spec.rules));
  return create(FileDescriptorProtoSchema, {
    name: "pbt.proto",
    package: "pbt",
    syntax: "proto3",
    dependency: [file_buf_validate_validate.proto.name],
    messageType: [
      {
        name: "M",
        field: [
          {
            name: "value",
            number: 1,
            type: spec.type,
            label: spec.repeated
              ? FieldDescriptorProto_Label.REPEATED
              : FieldDescriptorProto_Label.OPTIONAL,
            options,
            ...(spec.optional ? { proto3Optional: true, oneofIndex: 0 } : {}),
          },
        ],
        oneofDecl: spec.optional ? [{ name: "_value" }] : [],
      },
    ],
  });
}

function describe(spec: FieldSpec): DescMessage {
  const registry = createFileRegistry(fileWith(spec), (name) =>
    validateFiles.find((file) => file.name === name),
  );
  const message = registry.getMessage("pbt.M");
  if (message === undefined) {
    throw new Error("pbt.M is missing");
  }
  return message;
}

type Accepts = (input: unknown) => boolean;

function flatten(printable: Printable): string {
  if (Array.isArray(printable)) {
    return printable.map((item) => flatten(item)).join("");
  }
  if (typeof printable !== "string") {
    throw new TypeError("an emitter printed a value that is not a string");
  }
  return printable;
}

/**
 * Builds the IR of the message and evaluates the code that each emitter writes for it.
 * Returns `undefined` when the IR reports an unsupported rule.
 */
function generate(message: DescMessage): Record<"valibot" | "zod", Accepts> | undefined {
  const file = buildFile(message.file);
  const [node] = file.messages;
  if (node === undefined || file.unsupported.length > 0) {
    return undefined;
  }
  const load = (emitter: Emitter): unknown => {
    const code = flatten(emitter.message(node, (ref) => ref.name));
    // oxlint-disable-next-line no-implied-eval, typescript/no-unsafe-call -- The test runs code that the plugin generated.
    return new Function("v", "z", `return ${code};`)(v, z);
  };
  const valibot = load(valibotEmitter) as v.GenericSchema;
  const zod = load(zodEmitter("zod")) as z.ZodType;
  return {
    valibot: (input) => v.safeParse(valibot, input).success,
    zod: (input) => zod.safeParse(input).success,
  };
}

// Set PBT_RUNS for a longer search.
const numRuns = Number(process.env["PBT_RUNS"] ?? 200);

const validator = createValidator();

/** The verdict of protovalidate, or `undefined` when it cannot compile the rules. */
function protovalidateAccepts(message: DescMessage, value: unknown): boolean | undefined {
  const input = value === undefined ? {} : { value };
  const result = validator.validate(message, create(message, input));
  return result.kind === "error" ? undefined : result.kind === "valid";
}

const ignore = fc.constantFrom(Ignore.UNSPECIFIED, Ignore.IF_ZERO_VALUE);

function optionalRecord<T>(model: { [K in keyof T]: fc.Arbitrary<T[K]> }): fc.Arbitrary<
  Partial<T>
> {
  return fc.record(model, { requiredKeys: [] }) as fc.Arbitrary<Partial<T>>;
}

// The alphabet is small, so the values hit the prefix, suffix, and contains rules often.
// The emoji is one code point and two UTF-16 code units.
const text = fc.string({ unit: fc.constantFrom("a", "b", "-", "😀"), maxLength: 6 });
const size = fc.bigInt({ min: 0n, max: 5n });

const stringRules = optionalRecord({
  const: text,
  len: size,
  minLen: size,
  maxLen: size,
  minBytes: size,
  maxBytes: size,
  prefix: text,
  suffix: text,
  contains: text,
  notContains: text,
  in: fc.array(text, { maxLength: 3 }),
  notIn: fc.array(text, { maxLength: 3 }),
});

const int = fc.integer({ min: -5, max: 5 });
const lowerBound = fc.oneof(
  fc.constant({ case: undefined }),
  fc.record({ case: fc.constant("gt" as const), value: int }),
  fc.record({ case: fc.constant("gte" as const), value: int }),
);
const upperBound = fc.oneof(
  fc.constant({ case: undefined }),
  fc.record({ case: fc.constant("lt" as const), value: int }),
  fc.record({ case: fc.constant("lte" as const), value: int }),
);

const int32Rules = fc.record({
  greaterThan: lowerBound,
  lessThan: upperBound,
  more: optionalRecord({
    const: int,
    in: fc.array(int, { maxLength: 3 }),
    notIn: fc.array(int, { maxLength: 3 }),
  }),
});

const presence = fc.record({ optional: fc.boolean(), required: fc.boolean(), ignore });

type Case = { spec: FieldSpec; values: unknown[] };

const stringCase: fc.Arbitrary<Case> = fc
  .record({
    presence,
    rules: stringRules,
    values: fc.array(fc.option(text, { nil: undefined }), { minLength: 1 }),
  })
  .map(({ presence: { optional, required, ignore: ignored }, rules, values }) => ({
    spec: {
      type: FieldDescriptorProto_Type.STRING,
      repeated: false,
      optional,
      rules: { required, ignore: ignored, type: { case: "string", value: rules } },
    },
    values,
  }));

const int32Case: fc.Arbitrary<Case> = fc
  .record({
    presence,
    rules: int32Rules,
    values: fc.array(fc.option(fc.integer({ min: -7, max: 7 }), { nil: undefined }), {
      minLength: 1,
    }),
  })
  .map(({ presence: { optional, required, ignore: ignored }, rules, values }) => ({
    spec: {
      type: FieldDescriptorProto_Type.INT32,
      repeated: false,
      optional,
      rules: {
        required,
        ignore: ignored,
        type: {
          case: "int32",
          value: { greaterThan: rules.greaterThan, lessThan: rules.lessThan, ...rules.more },
        },
      },
    },
    values,
  }));

const repeatedCase: fc.Arbitrary<Case> = fc
  .record({
    required: fc.boolean(),
    rules: optionalRecord({ minItems: size, maxItems: size, unique: fc.boolean() }),
    items: optionalRecord({ minLen: size, maxLen: size }),
    values: fc.array(fc.array(text, { maxLength: 6 }), { minLength: 1 }),
  })
  .map(({ required, rules, items, values }) => ({
    spec: {
      type: FieldDescriptorProto_Type.STRING,
      repeated: true,
      optional: false,
      rules: {
        required,
        type: {
          case: "repeated",
          value: { ...rules, items: { type: { case: "string", value: items } } },
        },
      },
    },
    values,
  }));

const emailCase: fc.Arbitrary<Case> = fc
  .array(
    fc
      .array(fc.constantFrom("a", "1", ".", "@", "-", "'", "+", "_", " ", "é", "example.com"), {
        minLength: 1,
        maxLength: 6,
      })
      .map((parts) => parts.join("")),
    { minLength: 5 },
  )
  .map((values) => ({
    spec: {
      type: FieldDescriptorProto_Type.STRING,
      repeated: false,
      optional: false,
      rules: { type: { case: "string", value: { wellKnown: { case: "email", value: true } } } },
    },
    values: [...values, "a@localhost", "a..b@example.com", "o'neil@example.com"],
  }));

test.each([
  ["string", stringCase],
  ["email", emailCase],
  ["int32", int32Case],
  ["repeated string", repeatedCase],
])("a schema for random %s rules decides like protovalidate", (_name, arbitrary) => {
  let compared = 0;
  fc.assert(
    fc.property(arbitrary, ({ spec, values }) => {
      const message = describe(spec);
      const accepts = generate(message);
      if (accepts === undefined) {
        return;
      }
      for (const value of values) {
        // A field without presence is a required key, so only an optional field can be unset.
        if (value === undefined && !spec.optional) {
          continue;
        }
        const expected = protovalidateAccepts(message, value);
        if (expected === undefined) {
          return;
        }
        // A form passes an unset field as a missing key.
        const input = value === undefined ? {} : { value };
        expect(
          { valibot: accepts.valibot(input), zod: accepts.zod(input) },
          JSON.stringify(
            { rules: spec.rules, optional: spec.optional, value },
            (_key, item: unknown) => (typeof item === "bigint" ? Number(item) : item),
          ),
        ).toEqual({ valibot: expected, zod: expected });
        compared++;
      }
    }),
    { numRuns },
  );
  // Guards against a generator that only makes unsupported or uncompilable rules.
  expect(compared).toBeGreaterThan(numRuns);
});

test("the shortest decimal of a 32-bit float rounds back to the same float", () => {
  fc.assert(
    fc.property(fc.float({ noNaN: true, noDefaultInfinity: true }), (value) => {
      const shortest = shortestFloat(value);
      // `===` treats 0 and -0 as the same bound.
      expect(Math.fround(shortest) === value).toBe(true);
      expect(String(shortest).length).toBeLessThanOrEqual(String(value).length);
    }),
  );
});
