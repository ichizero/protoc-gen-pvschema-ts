import type { Printable } from "@bufbuild/protoplugin";
import type { Literal, MessageNode, MessageRef } from "./ir.ts";

export type ResolveRef = (ref: MessageRef) => Printable;

export type Emitter = {
  importLine: string;
  /** The type expression for the input of the schema with the given name. */
  inputType(schema: string): string;
  message(node: MessageNode, resolve: ResolveRef): Printable;
};

export function literal(value: Literal): string {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  return typeof value === "bigint" ? `${value}n` : String(value);
}

export function literals(values: readonly Literal[]): string {
  return `[${values.map((value) => literal(value)).join(", ")}]`;
}

export function regExp(source: string): string {
  return `new RegExp(${JSON.stringify(source)}, "u")`;
}

export function integerPattern(unsigned: boolean): string {
  return unsigned ? "/^[0-9]+$/u" : "/^-?[0-9]+$/u";
}

export function hasCheck(checks: readonly { kind: string }[], ...kinds: string[]): boolean {
  return checks.some((check) => kinds.includes(check.kind));
}
