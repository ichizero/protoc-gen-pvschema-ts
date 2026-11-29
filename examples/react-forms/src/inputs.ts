// An <input> holds a string. These functions turn it into the type that protobuf-es uses for the field.

// For react-hook-form: pass one to `register(name, { setValueAs })`. A string that cannot convert
// stays as it is, and the schema then reports a type issue for the field.

export function toOptionalInt(value: string): number | string | undefined {
  if (value === "") {
    return undefined;
  }
  return /^-?[0-9]+$/u.test(value) ? Number(value) : value;
}

export function toBigInt(value: string | bigint): bigint | string {
  if (typeof value === "bigint") {
    return value;
  }
  return /^-?[0-9]+$/u.test(value) ? BigInt(value) : value;
}

export function toList(value: string | string[]): string[] {
  if (Array.isArray(value)) {
    return value;
  }
  return value === "" ? [] : value.split(",").map((item) => item.trim());
}

export function emptyToUndefined(value: string | undefined): string | undefined {
  return value === "" ? undefined : value;
}

// For a controlled input, as in TanStack Form and Formisch: the form holds the typed value, so
// the change handler keeps the previous value when the text is not an integer.

export function isIntegerText(text: string): boolean {
  return /^-?[0-9]*$/u.test(text);
}

export function parseOptionalInt(text: string): number | undefined {
  return /^-?[0-9]+$/u.test(text) ? Number(text) : undefined;
}

export function parseOptionalBigInt(text: string): bigint | undefined {
  return /^-?[0-9]+$/u.test(text) ? BigInt(text) : undefined;
}
