import type { Printable } from "@bufbuild/protoplugin";
import {
  type Emitter,
  integerPattern,
  literal,
  literals,
  regExp,
  type ResolveRef,
} from "./emitter.ts";
import type { Check, Member, Schema } from "./ir.ts";

/**
 * The output uses the functional API, which `zod` and `zod/mini` share.
 * Only the import path differs.
 */
export function zodEmitter(importPath: "zod" | "zod/mini"): Emitter {
  return {
    importLine: `import * as z from "${importPath}";`,
    inputType: (name) => `z.input<typeof ${name}>`,
    message(node, resolve) {
      if (node.members.length === 0) {
        return "z.object({})";
      }
      return [
        "z.object({\n",
        node.members.map((member) => [
          "  ",
          member.name,
          ": ",
          memberSchema(member, resolve),
          ",\n",
        ]),
        "})",
      ];
    },
  };
}

function memberSchema(member: Member, resolve: ResolveRef): Printable {
  if (member.kind === "field") {
    const value = schema(member.schema, resolve);
    return member.optional ? ["z.optional(", value, ")"] : value;
  }
  const cases: Printable[] = member.cases.map((oneofCase) => [
    "    z.object({ case: z.literal(",
    literal(oneofCase.name),
    "), value: ",
    schema(oneofCase.schema, resolve),
    " }),\n",
  ]);
  if (member.required) {
    return ['z.discriminatedUnion("case", [\n', cases, "  ])"];
  }
  cases.push("    z.object({ case: z.undefined(), value: z.optional(z.undefined()) }),\n");
  return ['z._default(z.discriminatedUnion("case", [\n', cases, "  ]), { case: undefined })"];
}

function withChecks(base: Printable, checks: Check[]): Printable {
  const calls = checks.map((item) => check(item)).filter((call) => call !== undefined);
  return calls.length === 0 ? base : [base, ".check(", calls.join(", "), ")"];
}

function schema(node: Schema, resolve: ResolveRef): Printable {
  switch (node.kind) {
    case "string":
      return withChecks("z.string()", node.checks);
    case "number":
      return withChecks(numbers[node.type], node.checks);
    case "bigint":
      return withChecks(node.type === "int64" ? "z.int64()" : "z.uint64()", node.checks);
    case "integerString":
      return withChecks(`z.string().check(z.regex(${integerPattern(node.unsigned)}))`, node.checks);
    case "boolean":
      return "z.boolean()";
    case "bytes":
      return withChecks("z.instanceof(Uint8Array)", node.checks);
    case "literals": {
      const [first] = node.values;
      const base =
        node.values.length === 1 && first !== undefined
          ? `z.literal(${literal(first)})`
          : `z.literal(${literals(node.values)})`;
      return withChecks(base, node.checks);
    }
    case "message": {
      const name = resolve(node.ref);
      return node.lazy ? ["z.lazy((): z.core.$ZodType<any> => ", name, ")"] : name;
    }
    case "wrapper":
      return ["z.object({ value: ", schema(node.value, resolve), " })"];
    case "wellKnown":
      return wellKnown[node.type];
    case "array":
      return withChecks(["z.array(", schema(node.item, resolve), ")"], node.checks);
    case "record":
      return withChecks(
        [
          node.key.kind === "literals" ? "z.partialRecord(" : "z.record(",
          schema(node.key, resolve),
          ", ",
          schema(node.value, resolve),
          ")",
        ],
        node.checks,
      );
    case "zeroOr":
      return ["z.union([z.literal(", literal(node.zero), "), ", schema(node.schema, resolve), "])"];
  }
}

const numbers = {
  int32: "z.int32()",
  uint32: "z.uint32()",
  float: "z.number()",
};

const wellKnown = {
  secondsAndNanos: "z.object({ seconds: z.bigint(), nanos: z.int32() })",
  fieldMask: "z.object({ paths: z.array(z.string()) })",
  empty: "z.object({})",
  any: "z.object({ typeUrl: z.string(), value: z.instanceof(Uint8Array) })",
  unknown: "z.any()",
};

const formats = {
  email: "z.email({ pattern: z.regexes.html5Email })",
  uuid: "z.guid()",
  uri: "z.url()",
  ipv4: "z.ipv4()",
  ipv6: "z.ipv6()",
  ulid: "z.ulid()",
};

const encodedLength = "new TextEncoder().encode(value).length";

function check(node: Check): string | undefined {
  switch (node.kind) {
    case "minLength":
    case "minCodePoints":
      return `z.minLength(${node.value})`;
    case "maxLength":
    case "maxCodePoints":
      return `z.maxLength(${node.value})`;
    case "length":
    case "codePoints":
      return `z.length(${node.value})`;
    case "minBytes":
      return `z.refine((value) => ${encodedLength} >= ${node.value})`;
    case "maxBytes":
      return `z.refine((value) => ${encodedLength} <= ${node.value})`;
    case "bytes":
      return `z.refine((value) => ${encodedLength} === ${node.value})`;
    case "pattern":
      return `z.regex(${regExp(node.source)})`;
    case "prefix":
      return `z.startsWith(${literal(node.value)})`;
    case "suffix":
      return `z.endsWith(${literal(node.value)})`;
    case "contains":
      return `z.includes(${literal(node.value)})`;
    case "notContains":
      return `z.refine((value) => !value.includes(${literal(node.value)}))`;
    case "format":
      return formats[node.format];
    case "gt":
      return `z.gt(${literal(node.value)})`;
    case "gte":
      return `z.gte(${literal(node.value)})`;
    case "lt":
      return `z.lt(${literal(node.value)})`;
    case "lte":
      return `z.lte(${literal(node.value)})`;
    case "finite":
      return undefined;
    case "notIn":
      return `z.refine((value) => !${literals(node.values)}.includes(value))`;
    case "unique":
      return "z.refine((items) => new Set(items).size === items.length)";
    case "minEntries":
      return `z.refine((value) => Object.keys(value).length >= ${node.value})`;
    case "maxEntries":
      return `z.refine((value) => Object.keys(value).length <= ${node.value})`;
  }
}
