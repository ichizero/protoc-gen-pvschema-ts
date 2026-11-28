export const libs = ["valibot", "zod", "zod-mini"] as const;

export type Lib = (typeof libs)[number];

export const unsupportedModes = ["error", "skip"] as const;

export type UnsupportedMode = (typeof unsupportedModes)[number];

export type Options = {
  readonly lib: Lib;
  readonly unsupported: UnsupportedMode;
};

function oneOf<const T extends string>(key: string, value: string, allowed: readonly T[]): T {
  const found = allowed.find((candidate) => candidate === value);
  if (found === undefined) {
    throw new Error(`invalid option "${key}=${value}": expected one of ${allowed.join(", ")}`);
  }
  return found;
}

export function parseOptions(raw: readonly { key: string; value: string }[]): Options {
  let lib: Lib | undefined;
  let unsupported: UnsupportedMode = "error";
  for (const { key, value } of raw) {
    if (key === "lib") {
      lib = oneOf(key, value, libs);
    } else if (key === "unsupported") {
      unsupported = oneOf(key, value, unsupportedModes);
    } else {
      throw new Error(`unknown option "${key}=${value}"`);
    }
  }
  if (lib === undefined) {
    throw new Error(`missing option "lib": expected one of ${libs.join(", ")}`);
  }
  return { lib, unsupported };
}
