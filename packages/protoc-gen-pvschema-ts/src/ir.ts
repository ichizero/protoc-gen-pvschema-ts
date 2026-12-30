export type Literal = string | number | bigint | boolean;

export type Check =
  | { kind: "minLength" | "maxLength" | "length"; value: number }
  /** The length of a string in Unicode code points. `minLength` and the others count array items and bytes. */
  | { kind: "minCodePoints" | "maxCodePoints" | "codePoints"; value: number }
  | { kind: "minBytes" | "maxBytes" | "bytes"; value: number }
  | { kind: "pattern"; source: string }
  | { kind: "prefix" | "suffix" | "contains" | "notContains"; value: string }
  | { kind: "format"; format: Format }
  | { kind: "gt" | "gte" | "lt" | "lte"; value: number | bigint }
  | { kind: "finite" }
  | { kind: "notIn"; values: Literal[] }
  | { kind: "unique" }
  | { kind: "minEntries" | "maxEntries"; value: number };

export type Format = "email" | "uuid" | "uri" | "ipv4" | "ipv6" | "ulid";

export type WellKnown = "secondsAndNanos" | "fieldMask" | "empty" | "any" | "unknown";

export type Schema =
  | { kind: "string"; checks: Check[] }
  | { kind: "number"; type: "int32" | "uint32" | "float"; checks: Check[] }
  | { kind: "bigint"; type: "int64" | "uint64"; checks: Check[] }
  /** A 64-bit integer field with `jstype = JS_STRING`, which protobuf-es represents as a decimal string. */
  | { kind: "integerString"; unsigned: boolean; checks: Check[] }
  | { kind: "boolean" }
  | { kind: "bytes"; checks: Check[] }
  /** One of `values`. `zero` is the zero value of the field type, which `values` may not contain. */
  | { kind: "literals"; values: Literal[]; zero: Literal; checks: Check[] }
  | { kind: "message"; ref: MessageRef; lazy: boolean }
  | { kind: "wrapper"; value: Schema }
  | { kind: "wellKnown"; type: WellKnown }
  | { kind: "array"; item: Schema; checks: Check[] }
  | { kind: "record"; key: Schema; value: Schema; checks: Check[] }
  | { kind: "zeroOr"; zero: Literal; schema: Schema };

export type MessageRef = {
  /** Proto file name without the `.proto` extension. */
  file: string;
  name: string;
};

export type Member =
  | { kind: "field"; name: string; schema: Schema; optional: boolean }
  | { kind: "oneof"; name: string; cases: { name: string; schema: Schema }[]; required: boolean };

export type MessageNode = {
  name: string;
  members: Member[];
};

export type Unsupported = {
  /** Fully qualified name of the field, oneof, or message. */
  target: string;
  rule: string;
};

export type FileNode = {
  name: string;
  /** Ordered so that a message comes after the messages it references, except lazy references. */
  messages: MessageNode[];
  unsupported: Unsupported[];
};
