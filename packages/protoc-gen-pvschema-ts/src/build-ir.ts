import {
  type DescEnum,
  type DescField,
  type DescFile,
  type DescMessage,
  type DescOneof,
  getOption,
  hasOption,
  type Message,
  ScalarType,
} from "@bufbuild/protobuf";
import { reflect } from "@bufbuild/protobuf/reflect";
import { FeatureSet_FieldPresence } from "@bufbuild/protobuf/wkt";
import {
  BoolRulesSchema,
  BytesRulesSchema,
  EnumRulesSchema,
  field as fieldRulesExtension,
  type FieldRules,
  FieldRulesSchema,
  Ignore,
  MapRulesSchema,
  message as messageRulesExtension,
  MessageRulesSchema,
  oneof as oneofRulesExtension,
  RepeatedRulesSchema,
  StringRulesSchema,
} from "@bufbuild/protovalidate/gen/buf/validate/validate_pb.js";
import type {
  Check,
  FileNode,
  Format,
  Literal,
  Member,
  MessageNode,
  MessageRef,
  Schema,
  Unsupported,
  WellKnown,
} from "./ir.ts";

type RuleCase = NonNullable<FieldRules["type"]["case"]>;

type Scalar =
  | { schema: Schema; rules: "string" | "bool" | "bytes" }
  | { schema: Schema; rules: "number"; ruleCase: RuleCase };

const numericRuleCases = {
  [ScalarType.DOUBLE]: ["double", "float"],
  [ScalarType.FLOAT]: ["float", "float"],
  [ScalarType.INT32]: ["int32", "int32"],
  [ScalarType.SINT32]: ["sint32", "int32"],
  [ScalarType.SFIXED32]: ["sfixed32", "int32"],
  [ScalarType.UINT32]: ["uint32", "uint32"],
  [ScalarType.FIXED32]: ["fixed32", "uint32"],
  [ScalarType.INT64]: ["int64", "int64"],
  [ScalarType.SINT64]: ["sint64", "int64"],
  [ScalarType.SFIXED64]: ["sfixed64", "int64"],
  [ScalarType.UINT64]: ["uint64", "uint64"],
  [ScalarType.FIXED64]: ["fixed64", "uint64"],
} as const;

const stringFormats: Record<string, Format> = {
  email: "email",
  uuid: "uuid",
  uri: "uri",
  ipv4: "ipv4",
  ipv6: "ipv6",
  ulid: "ulid",
};

const wellKnownMessages: Record<string, WellKnown> = {
  "google.protobuf.Timestamp": "secondsAndNanos",
  "google.protobuf.Duration": "secondsAndNanos",
  "google.protobuf.FieldMask": "fieldMask",
  "google.protobuf.Empty": "empty",
  "google.protobuf.Any": "any",
};

const wrapperMessages = new Set([
  "google.protobuf.DoubleValue",
  "google.protobuf.FloatValue",
  "google.protobuf.Int64Value",
  "google.protobuf.UInt64Value",
  "google.protobuf.Int32Value",
  "google.protobuf.UInt32Value",
  "google.protobuf.BoolValue",
  "google.protobuf.StringValue",
  "google.protobuf.BytesValue",
]);

const namesByFile = new WeakMap<DescFile, Map<DescMessage, string>>();

/**
 * `Foo.Bar` becomes `Foo_Bar`. A later message whose name is already taken gets a `$` suffix,
 * for example a top-level `Foo_Bar` next to a nested `Foo.Bar`.
 */
export function messageName(message: DescMessage): string {
  let names = namesByFile.get(message.file);
  if (names === undefined) {
    names = new Map();
    const taken = new Set<string>();
    const packagePrefix =
      message.file.proto.package === "" ? 0 : message.file.proto.package.length + 1;
    const assign = (messages: DescMessage[]): void => {
      for (const current of messages) {
        let name = current.typeName.slice(packagePrefix).replaceAll(".", "_");
        while (taken.has(name)) {
          name += "$";
        }
        taken.add(name);
        names?.set(current, name);
        assign(current.nestedMessages);
      }
    };
    assign(message.file.messages);
    namesByFile.set(message.file, names);
  }
  const name = names.get(message);
  if (name === undefined) {
    throw new Error(`message ${message.typeName} is not in file ${message.file.name}`);
  }
  return name;
}

export function buildFile(file: DescFile): FileNode {
  const unsupported: Unsupported[] = [];
  const messages: MessageNode[] = [];
  const done = new Set<DescMessage>();
  const visiting = new Set<DescMessage>();

  function visit(message: DescMessage): void {
    if (done.has(message) || visiting.has(message)) {
      return;
    }
    visiting.add(message);
    const node = buildMessage(message, reference, unsupported);
    visiting.delete(message);
    done.add(message);
    messages.push(node);
    for (const nested of message.nestedMessages) {
      visit(nested);
    }
  }

  function reference(message: DescMessage): Schema {
    const ref: MessageRef = { file: message.file.name, name: messageName(message) };
    if (message.file !== file) {
      return { kind: "message", ref, lazy: false };
    }
    if (visiting.has(message)) {
      return { kind: "message", ref, lazy: true };
    }
    visit(message);
    return { kind: "message", ref, lazy: false };
  }

  for (const message of file.messages) {
    visit(message);
  }
  return { name: file.name, messages, unsupported };
}

type Reference = (message: DescMessage) => Schema;

function buildMessage(
  message: DescMessage,
  reference: Reference,
  unsupported: Unsupported[],
): MessageNode {
  if (hasOption(message, messageRulesExtension)) {
    for (const { name } of setFields(
      MessageRulesSchema,
      getOption(message, messageRulesExtension),
    )) {
      unsupported.push({ target: message.typeName, rule: `message.${name}` });
    }
  }
  const members = message.members.map((member): Member => {
    if (member.kind === "oneof") {
      return buildOneof(member, reference, unsupported);
    }
    const report = reporter(member, unsupported);
    const rules = fieldRules(member, report);
    const hasPresence = member.presence !== FeatureSet_FieldPresence.IMPLICIT;
    const required =
      rules?.required === true || member.presence === FeatureSet_FieldPresence.LEGACY_REQUIRED;
    let schema = fieldSchema(member, rules, isIgnored(member) ? ignoredMessage : reference, report);
    if (required && !hasPresence) {
      schema = rejectZero(schema);
    } else if (rules?.ignore === Ignore.IF_ZERO_VALUE && !hasPresence) {
      schema = ignoreZero(schema, report);
    }
    return { kind: "field", name: member.localName, schema, optional: hasPresence && !required };
  });
  return { name: messageName(message), members };
}

function buildOneof(oneof: DescOneof, reference: Reference, unsupported: Unsupported[]): Member {
  const required =
    hasOption(oneof, oneofRulesExtension) && getOption(oneof, oneofRulesExtension).required;
  const cases = oneof.fields.map((field) => {
    const report = reporter(field, unsupported);
    const rules = fieldRules(field, report);
    if (rules?.required === true) {
      report("required on a oneof member");
    }
    const schema = fieldSchema(field, rules, isIgnored(field) ? ignoredMessage : reference, report);
    return { name: field.localName, schema };
  });
  return { kind: "oneof", name: oneof.localName, cases, required };
}

type Report = (rule: string) => void;

function reporter(field: DescField, unsupported: Unsupported[]): Report {
  return (rule) => {
    unsupported.push({ target: `${field.parent.typeName}.${field.name}`, rule });
  };
}

function isIgnored(field: DescField): boolean {
  return (
    hasOption(field, fieldRulesExtension) &&
    getOption(field, fieldRulesExtension).ignore === Ignore.ALWAYS
  );
}

/** `IGNORE_ALWAYS` also turns off the rules inside the message, so the field accepts any value. */
const ignoredMessage: Reference = () => ({ kind: "wellKnown", type: "unknown" });

function fieldRules(field: DescField, report: Report): FieldRules | undefined {
  if (!hasOption(field, fieldRulesExtension)) {
    return undefined;
  }
  const rules = getOption(field, fieldRulesExtension);
  if (rules.ignore === Ignore.ALWAYS) {
    return undefined;
  }
  reportCel(rules, report);
  return rules;
}

function reportCel(rules: FieldRules, report: Report): void {
  if (rules.cel.length > 0) {
    report("cel");
  }
  if (rules.celExpression.length > 0) {
    report("cel_expression");
  }
}

function fieldSchema(
  field: DescField,
  rules: FieldRules | undefined,
  reference: Reference,
  report: Report,
): Schema {
  switch (field.fieldKind) {
    case "scalar":
      return scalarSchema(field.scalar, field.longAsString, rules, report);
    case "enum":
      return enumSchema(field.enum, rules, report);
    case "message":
      return messageSchema(field.message, field.oneof === undefined, rules, reference, report);
    case "list": {
      const { checks, items } = repeatedRules(rules, report);
      let item: Schema;
      if (field.listKind === "scalar") {
        item = scalarSchema(field.scalar, field.longAsString, items, report);
      } else if (field.listKind === "enum") {
        item = enumSchema(field.enum, items, report);
      } else {
        item = messageSchema(field.message, false, items, reference, report);
      }
      if (item.kind === "bytes" && checks.some((check) => check.kind === "unique")) {
        report("repeated.unique on bytes");
        return { kind: "array", item, checks: checks.filter((check) => check.kind !== "unique") };
      }
      return { kind: "array", item, checks };
    }
    case "map": {
      const { checks, keys, values } = mapRules(rules, report);
      const key =
        field.mapKey === ScalarType.STRING
          ? scalarSchema(ScalarType.STRING, false, keys, report)
          : unsupportedKeyRules(keys, report);
      let value: Schema;
      if (field.mapKind === "scalar") {
        value = scalarSchema(field.scalar, false, values, report);
      } else if (field.mapKind === "enum") {
        value = enumSchema(field.enum, values, report);
      } else {
        value = messageSchema(field.message, false, values, reference, report);
      }
      return { kind: "record", key, value, checks };
    }
  }
}

function unsupportedKeyRules(keys: FieldRules | undefined, report: Report): Schema {
  if (keys?.type.case !== undefined) {
    report(`map.keys.${keys.type.case} (only string keys support rules)`);
  }
  return { kind: "string", checks: [] };
}

function repeatedRules(rules: FieldRules | undefined, report: Report) {
  const checks: Check[] = [];
  if (rules?.type.case === undefined) {
    return { checks, items: undefined };
  }
  if (rules.type.case !== "repeated") {
    report(`${rules.type.case} rules on a repeated field`);
    return { checks, items: undefined };
  }
  for (const { name, value } of setFields(RepeatedRulesSchema, rules.type.value)) {
    if (name === "min_items") {
      checks.push({ kind: "minLength", value: Number(value) });
    } else if (name === "max_items") {
      checks.push({ kind: "maxLength", value: Number(value) });
    } else if (name === "unique") {
      if (value === true) {
        checks.push({ kind: "unique" });
      }
    } else if (name !== "items") {
      report(`repeated.${name}`);
    }
  }
  return { checks, items: nestedRules(rules.type.value.items, report) };
}

function mapRules(rules: FieldRules | undefined, report: Report) {
  const checks: Check[] = [];
  if (rules?.type.case === undefined) {
    return { checks, keys: undefined, values: undefined };
  }
  if (rules.type.case !== "map") {
    report(`${rules.type.case} rules on a map field`);
    return { checks, keys: undefined, values: undefined };
  }
  for (const { name, value } of setFields(MapRulesSchema, rules.type.value)) {
    if (name === "min_pairs") {
      checks.push({ kind: "minEntries", value: Number(value) });
    } else if (name === "max_pairs") {
      checks.push({ kind: "maxEntries", value: Number(value) });
    } else if (name !== "keys" && name !== "values") {
      report(`map.${name}`);
    }
  }
  return {
    checks,
    keys: nestedRules(rules.type.value.keys, report),
    values: nestedRules(rules.type.value.values, report),
  };
}

function nestedRules(rules: FieldRules | undefined, report: Report): FieldRules | undefined {
  if (rules === undefined || rules.ignore === Ignore.ALWAYS) {
    return undefined;
  }
  reportCel(rules, report);
  if (rules.required) {
    report("required on an element");
  }
  if (rules.ignore === Ignore.IF_ZERO_VALUE) {
    report("ignore = IGNORE_IF_ZERO_VALUE on an element");
  }
  return rules;
}

function messageSchema(
  message: DescMessage,
  unwrap: boolean,
  rules: FieldRules | undefined,
  reference: Reference,
  report: Report,
): Schema {
  const wrapped = message.fields[0];
  if (wrapperMessages.has(message.typeName) && wrapped?.fieldKind === "scalar") {
    const value = scalarSchema(wrapped.scalar, false, rules, report);
    return unwrap ? value : { kind: "wrapper", value };
  }
  if (rules?.type.case !== undefined) {
    report(`${rules.type.case} rules`);
  }
  if (message.typeName.startsWith("google.protobuf.")) {
    return { kind: "wellKnown", type: wellKnownMessages[message.typeName] ?? "unknown" };
  }
  return reference(message);
}

function baseScalar(type: ScalarType, longAsString: boolean): Scalar {
  if (type === ScalarType.STRING) {
    return { schema: { kind: "string", checks: [] }, rules: "string" };
  }
  if (type === ScalarType.BOOL) {
    return { schema: { kind: "boolean" }, rules: "bool" };
  }
  if (type === ScalarType.BYTES) {
    return { schema: { kind: "bytes", checks: [] }, rules: "bytes" };
  }
  const [ruleCase, numeric] = numericRuleCases[type];
  if (numeric === "int64" || numeric === "uint64") {
    const schema: Schema = longAsString
      ? { kind: "integerString", unsigned: numeric === "uint64", checks: [] }
      : { kind: "bigint", type: numeric, checks: [] };
    return { schema, rules: "number", ruleCase };
  }
  return { schema: { kind: "number", type: numeric, checks: [] }, rules: "number", ruleCase };
}

function scalarSchema(
  type: ScalarType,
  longAsString: boolean,
  rules: FieldRules | undefined,
  report: Report,
): Schema {
  const scalar = baseScalar(type, longAsString);
  const typed = rules?.type;
  if (typed?.case === undefined) {
    return scalar.schema;
  }
  if (scalar.rules === "string" && typed.case === "string") {
    return stringSchema(setFields(StringRulesSchema, typed.value), report);
  }
  if (scalar.rules === "bool" && typed.case === "bool") {
    for (const { name, value } of setFields(BoolRulesSchema, typed.value)) {
      if (name === "const") {
        return { kind: "literals", values: [value as boolean], zero: false, checks: [] };
      }
      if (name !== "example") {
        report(`bool.${name}`);
      }
    }
    return scalar.schema;
  }
  if (scalar.rules === "bytes" && typed.case === "bytes") {
    const checks: Check[] = [];
    for (const { name, value } of setFields(BytesRulesSchema, typed.value)) {
      const kind = lengthRules[name];
      if (kind !== undefined) {
        checks.push({ kind, value: Number(value) });
      } else if (name !== "example") {
        report(`bytes.${name}`);
      }
    }
    return { kind: "bytes", checks };
  }
  if (scalar.rules === "number" && typed.case === scalar.ruleCase) {
    if (scalar.schema.kind === "integerString") {
      report(`${typed.case} rules on a field with jstype = JS_STRING`);
      return scalar.schema;
    }
    const { literals, checks } = numericRules(
      typed.case,
      setFields(typed.value.$typeName, typed.value),
      report,
    );
    if (literals !== undefined) {
      return {
        kind: "literals",
        values: literals,
        zero: scalar.schema.kind === "bigint" ? 0n : 0,
        checks,
      };
    }
    return scalar.schema.kind === "number" || scalar.schema.kind === "bigint"
      ? { ...scalar.schema, checks }
      : scalar.schema;
  }
  report(`${typed.case} rules on a ${ScalarType[type].toLowerCase()} field`);
  return scalar.schema;
}

const lengthRules: Record<string, "length" | "minLength" | "maxLength"> = {
  len: "length",
  min_len: "minLength",
  max_len: "maxLength",
};

const codePointRules: Record<string, "codePoints" | "minCodePoints" | "maxCodePoints"> = {
  len: "codePoints",
  min_len: "minCodePoints",
  max_len: "maxCodePoints",
};

const byteLengthRules: Record<string, "bytes" | "minBytes" | "maxBytes"> = {
  len_bytes: "bytes",
  min_bytes: "minBytes",
  max_bytes: "maxBytes",
};

const affixRules: Record<string, "prefix" | "suffix" | "contains" | "notContains"> = {
  prefix: "prefix",
  suffix: "suffix",
  contains: "contains",
  not_contains: "notContains",
};

function stringSchema(rules: SetField[], report: Report): Schema {
  const checks: Check[] = [];
  let literals: Literal[] | undefined;
  for (const { name, value } of rules) {
    const length = codePointRules[name];
    const byteLength = byteLengthRules[name];
    const affix = affixRules[name];
    const format = stringFormats[name];
    if (length !== undefined) {
      checks.push({ kind: length, value: Number(value) });
    } else if (byteLength !== undefined) {
      checks.push({ kind: byteLength, value: Number(value) });
    } else if (affix !== undefined) {
      checks.push({ kind: affix, value: value as string });
    } else if (format !== undefined) {
      if (value === true) {
        checks.push({ kind: "format", format });
      }
    } else if (name === "pattern") {
      const source = value as string;
      const error = regExpError(source);
      if (error === undefined) {
        checks.push({ kind: "pattern", source });
      } else {
        report(`string.pattern (not a valid JavaScript regular expression: ${error})`);
      }
    } else if (name === "const") {
      literals = intersect(literals, [value as string]);
    } else if (name === "in") {
      literals = intersect(literals, value as string[]);
    } else if (name === "not_in") {
      checks.push({ kind: "notIn", values: value as string[] });
    } else if (name !== "example" && name !== "strict" && value !== false) {
      report(`string.${name}`);
    }
  }
  return literals === undefined
    ? { kind: "string", checks }
    : { kind: "literals", values: literals, zero: "", checks };
}

function regExpError(source: string): string | undefined {
  try {
    // oxlint-disable-next-line no-new -- The constructor throws on a pattern that it cannot compile.
    new RegExp(source, "u");
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/**
 * A `float` rule value is stored as a 32-bit float, so `0.1` reads back as 0.10000000149011612.
 * The shortest decimal that rounds to the same 32-bit float is what the proto author wrote.
 */
export function shortestFloat(value: number): number {
  for (let precision = 1; precision <= 9; precision++) {
    const candidate = Number(value.toPrecision(precision));
    if (Math.fround(candidate) === value) {
      return candidate;
    }
  }
  return value;
}

function numericRules(ruleCase: string, rawRules: SetField[], report: Report) {
  const rules =
    ruleCase === "float"
      ? rawRules.map(({ name, value }) => ({
          name,
          value:
            typeof value === "number"
              ? shortestFloat(value)
              : Array.isArray(value)
                ? value.map((item: number) => shortestFloat(item))
                : value,
        }))
      : rawRules;
  const checks: Check[] = [];
  let literals: Literal[] | undefined;
  let lower: number | bigint | undefined;
  let upper: number | bigint | undefined;
  for (const { name, value } of rules) {
    if (name === "gt" || name === "gte") {
      lower = value as number | bigint;
      checks.push({ kind: name, value: lower });
    } else if (name === "lt" || name === "lte") {
      upper = value as number | bigint;
      checks.push({ kind: name, value: upper });
    } else if (name === "const") {
      literals = intersect(literals, [value as number | bigint]);
    } else if (name === "in") {
      literals = intersect(literals, value as (number | bigint)[]);
    } else if (name === "not_in") {
      checks.push({ kind: "notIn", values: value as (number | bigint)[] });
    } else if (name === "finite") {
      if (value === true) {
        checks.push({ kind: "finite" });
      }
    } else if (name !== "example") {
      report(`${ruleCase}.${name}`);
    }
  }
  if (lower !== undefined && upper !== undefined && upper < lower) {
    report(`${ruleCase} exclusive range (the upper bound is not above the lower bound)`);
    return {
      literals,
      checks: checks.filter((check) => !["gt", "gte", "lt", "lte"].includes(check.kind)),
    };
  }
  return { literals, checks };
}

function enumSchema(desc: DescEnum, rules: FieldRules | undefined, report: Report): Schema {
  const open: Schema = { kind: "number", type: "int32", checks: [] };
  const typed = rules?.type;
  if (typed?.case === undefined) {
    return open;
  }
  if (typed.case !== "enum") {
    report(`${typed.case} rules on an enum field`);
    return open;
  }
  let literals: number[] | undefined;
  let notIn: number[] = [];
  for (const { name, value } of setFields(EnumRulesSchema, typed.value)) {
    if (name === "const") {
      literals = intersect(literals, [value as number]);
    } else if (name === "in") {
      literals = intersect(literals, value as number[]);
    } else if (name === "defined_only") {
      if (value === true) {
        literals = intersect(literals, [
          ...new Set(desc.values.map((enumValue) => enumValue.number)),
        ]);
      }
    } else if (name === "not_in") {
      notIn = value as number[];
    } else if (name !== "example") {
      report(`enum.${name}`);
    }
  }
  if (literals !== undefined) {
    return {
      kind: "literals",
      zero: 0,
      values: literals.filter((literal) => !notIn.includes(literal)),
      checks: [],
    };
  }
  return notIn.length === 0 ? open : { ...open, checks: [{ kind: "notIn", values: notIn }] };
}

function intersect<T extends Literal>(current: T[] | undefined, values: T[]): T[] {
  return current === undefined ? values : current.filter((value) => values.includes(value));
}

function zeroOf(schema: Schema): Literal | undefined {
  switch (schema.kind) {
    case "string":
      return "";
    case "number":
      return 0;
    case "bigint":
      return 0n;
    case "integerString":
      return "0";
    case "boolean":
      return false;
    case "literals":
      return schema.zero;
    default:
      return undefined;
  }
}

function hasRules(schema: Schema): boolean {
  return schema.kind === "literals" || ("checks" in schema && schema.checks.length > 0);
}

function ignoreZero(schema: Schema, report: Report): Schema {
  if (!hasRules(schema)) {
    return schema;
  }
  const zero = zeroOf(schema);
  if (zero === undefined) {
    report(
      "ignore = IGNORE_IF_ZERO_VALUE on a bytes, repeated, or map field (its rules are left out)",
    );
    return "checks" in schema ? { ...schema, checks: [] } : schema;
  }
  return { kind: "zeroOr", zero, schema };
}

function rejectZero(schema: Schema): Schema {
  switch (schema.kind) {
    case "string":
    case "bytes":
    case "array":
      return { ...schema, checks: [{ kind: "minLength", value: 1 }, ...schema.checks] };
    case "number":
      return { ...schema, checks: [...schema.checks, { kind: "notIn", values: [0] }] };
    case "bigint":
      return { ...schema, checks: [...schema.checks, { kind: "notIn", values: [0n] }] };
    case "integerString":
      return { ...schema, checks: [...schema.checks, { kind: "notIn", values: ["0"] }] };
    case "boolean":
      return { kind: "literals", values: [true], zero: false, checks: [] };
    case "literals": {
      const zero = zeroOf(schema);
      return { ...schema, values: schema.values.filter((value) => value !== zero) };
    }
    case "record":
      return { ...schema, checks: [{ kind: "minEntries", value: 1 }, ...schema.checks] };
    default:
      return schema;
  }
}

type SetField = { name: string; value: unknown };

type RulesDesc = Parameters<typeof reflect>[0];

function setFields(desc: RulesDesc | string, message: Message): SetField[] {
  const schema = typeof desc === "string" ? rulesByTypeName(desc) : desc;
  const reflected = reflect(schema, message);
  const fields: SetField[] = [];
  for (const field of schema.fields) {
    if (!reflected.isSet(field)) {
      continue;
    }
    const value: unknown = reflected.get(field);
    fields.push({
      name: field.name,
      value: field.fieldKind === "list" ? [...(value as Iterable<unknown>)] : value,
    });
  }
  if ((message.$unknown ?? []).length > 0) {
    fields.push({ name: "(predefined rule)", value: true });
  }
  return fields;
}

function rulesByTypeName(typeName: string): RulesDesc {
  const field = FieldRulesSchema.fields.find(
    (candidate) => candidate.message?.typeName === typeName,
  );
  if (field?.message === undefined) {
    throw new Error(`unknown rules message ${typeName}`);
  }
  return field.message;
}
