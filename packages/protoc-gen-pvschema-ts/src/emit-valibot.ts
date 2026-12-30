import type { Printable } from "@bufbuild/protoplugin";
import {
  type Emitter,
  hasCheck,
  integerPattern,
  literal,
  literals,
  regExp,
  type ResolveRef,
} from "./emitter.ts";
import type { Check, Member, Schema } from "./ir.ts";

export const valibotEmitter: Emitter = {
  importLine: 'import * as v from "valibot";',
  inputType: (name) => `v.InferInput<typeof ${name}>`,
  message(node, resolve) {
    return object(
      node.members.map((member) => [member.name, memberSchema(member, resolve)]),
      "",
    );
  },
};

function object(entries: [string, Printable][], indent: string): Printable {
  if (entries.length === 0) {
    return "v.object({})";
  }
  return [
    "v.object({\n",
    entries.map(([name, value]) => [indent, "  ", name, ": ", value, ",\n"]),
    indent,
    "})",
  ];
}

function memberSchema(member: Member, resolve: ResolveRef): Printable {
  if (member.kind === "field") {
    const value = schema(member.schema, resolve);
    return member.optional ? ["v.optional(", value, ")"] : value;
  }
  const cases: Printable[] = member.cases.map((oneofCase) => [
    "    v.object({ case: v.literal(",
    literal(oneofCase.name),
    "), value: ",
    schema(oneofCase.schema, resolve),
    " }),\n",
  ]);
  if (member.required) {
    return ['v.variant("case", [\n', cases, "  ])"];
  }
  cases.push("    v.object({ case: v.undefined(), value: v.optional(v.undefined()) }),\n");
  return ['v.optional(v.variant("case", [\n', cases, "  ]), { case: undefined })"];
}

function pipe(base: Printable, actions: string[]): Printable {
  return actions.length === 0 ? base : ["v.pipe(", base, actions.map((call) => `, ${call}`), ")"];
}

function schema(node: Schema, resolve: ResolveRef): Printable {
  switch (node.kind) {
    case "string":
      return pipe("v.string()", node.checks.map(action));
    case "number": {
      const actions = node.checks.map(action);
      if (node.type === "float") {
        return pipe("v.number()", actions);
      }
      const [min, max] = node.type === "int32" ? [-2147483648, 2147483647] : [0, 4294967295];
      const bounds = [
        ...(hasCheck(node.checks, "gt", "gte") ? [] : [`v.minValue(${min})`]),
        ...(hasCheck(node.checks, "lt", "lte") ? [] : [`v.maxValue(${max})`]),
      ];
      return pipe("v.number()", ["v.integer()", ...bounds, ...actions]);
    }
    case "bigint": {
      const [min, max] =
        node.type === "int64"
          ? ["-9223372036854775808n", "9223372036854775807n"]
          : ["0n", "18446744073709551615n"];
      const bounds = [
        ...(hasCheck(node.checks, "gt", "gte") ? [] : [`v.minValue(${min})`]),
        ...(hasCheck(node.checks, "lt", "lte") ? [] : [`v.maxValue(${max})`]),
      ];
      return pipe("v.bigint()", [...bounds, ...node.checks.map(action)]);
    }
    case "integerString":
      return pipe("v.string()", [
        `v.regex(${integerPattern(node.unsigned)})`,
        ...node.checks.map(action),
      ]);
    case "boolean":
      return "v.boolean()";
    case "bytes":
      return pipe("v.instance(Uint8Array)", node.checks.map(action));
    case "literals": {
      const [first] = node.values;
      const base =
        node.values.length === 1 && first !== undefined
          ? `v.literal(${literal(first)})`
          : `v.picklist(${literals(node.values)})`;
      return pipe(base, node.checks.map(action));
    }
    case "message": {
      const name = resolve(node.ref);
      return node.lazy ? ["v.lazy((): v.GenericSchema<any> => ", name, ")"] : name;
    }
    case "wrapper":
      return ["v.object({ value: ", schema(node.value, resolve), " })"];
    case "wellKnown":
      return wellKnown[node.type];
    case "array":
      return pipe(["v.array(", schema(node.item, resolve), ")"], node.checks.map(action));
    case "record":
      return pipe(
        ["v.record(", schema(node.key, resolve), ", ", schema(node.value, resolve), ")"],
        node.checks.map(action),
      );
    case "zeroOr":
      return ["v.union([v.literal(", literal(node.zero), "), ", schema(node.schema, resolve), "])"];
  }
}

const wellKnown = {
  secondsAndNanos: "v.object({ seconds: v.bigint(), nanos: v.pipe(v.number(), v.integer()) })",
  fieldMask: "v.object({ paths: v.array(v.string()) })",
  empty: "v.object({})",
  any: "v.object({ typeUrl: v.string(), value: v.instance(Uint8Array) })",
  unknown: "v.any()",
};

const formats = {
  email: "v.rfcEmail()",
  uuid: "v.uuid()",
  uri: "v.url()",
  ipv4: "v.ipv4()",
  ipv6: "v.ipv6()",
  ulid: "v.ulid()",
};

function action(check: Check): string {
  switch (check.kind) {
    case "minLength":
      return `v.minLength(${check.value})`;
    case "maxLength":
      return `v.maxLength(${check.value})`;
    case "length":
      return `v.length(${check.value})`;
    case "minCodePoints":
      // One code point is one or two UTF-16 code units, so the common "not empty" rule needs no other action.
      return check.value <= 1 ? `v.minLength(${check.value})` : `v.minCodePoints(${check.value})`;
    case "maxCodePoints":
      return `v.maxCodePoints(${check.value})`;
    case "codePoints":
      return `v.codePoints(${check.value})`;
    case "minBytes":
      return `v.minBytes(${check.value})`;
    case "maxBytes":
      return `v.maxBytes(${check.value})`;
    case "bytes":
      return `v.bytes(${check.value})`;
    case "pattern":
      return `v.regex(${regExp(check.source)})`;
    case "prefix":
      return `v.startsWith(${literal(check.value)})`;
    case "suffix":
      return `v.endsWith(${literal(check.value)})`;
    case "contains":
      return `v.includes(${literal(check.value)})`;
    case "notContains":
      return `v.excludes(${literal(check.value)})`;
    case "format":
      return formats[check.format];
    case "gt":
      return `v.gtValue(${literal(check.value)})`;
    case "gte":
      return `v.minValue(${literal(check.value)})`;
    case "lt":
      return `v.ltValue(${literal(check.value)})`;
    case "lte":
      return `v.maxValue(${literal(check.value)})`;
    case "finite":
      return "v.finite()";
    case "notIn":
      return `v.notValues(${literals(check.values)})`;
    case "unique":
      return "v.check((items) => new Set(items).size === items.length)";
    case "minEntries":
      return `v.minEntries(${check.value})`;
    case "maxEntries":
      return `v.maxEntries(${check.value})`;
  }
}
