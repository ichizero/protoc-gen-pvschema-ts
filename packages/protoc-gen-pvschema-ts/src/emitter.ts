import type { Printable } from "@bufbuild/protoplugin";
import type { Literal, MessageNode, MessageRef } from "./ir.ts";

export type ResolveRef = (ref: MessageRef) => Printable;

export type Emitter = {
  /** Appended to the proto file name, for example `_valibot`. */
  fileSuffix: string;
  /** Appended to the message name, for example `ValibotSchema`. */
  exportSuffix: string;
  importLine: string;
  message(node: MessageNode, resolve: ResolveRef): Printable;
};

export function literal(value: Literal): string {
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  return typeof value === "bigint" ? `${value}n` : String(value);
}

export function literals(values: readonly Literal[]): string {
  return `[${values.map(literal).join(", ")}]`;
}

export function regExp(source: string): string {
  return `new RegExp(${JSON.stringify(source)}, "u")`;
}

export function integerPattern(unsigned: boolean): string {
  return unsigned ? "/^[0-9]+$/" : "/^-?[0-9]+$/";
}

export function hasCheck(checks: readonly { kind: string }[], ...kinds: string[]): boolean {
  return checks.some((check) => kinds.includes(check.kind));
}
