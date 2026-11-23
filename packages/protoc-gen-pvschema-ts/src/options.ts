export const libs = ["valibot", "zod", "zod-mini"] as const;

export type Lib = (typeof libs)[number];

export type Options = {
  readonly lib: Lib;
};

export function parseOptions(raw: readonly { key: string; value: string }[]): Options {
  let lib: Lib | undefined;
  for (const { key, value } of raw) {
    if (key !== "lib") {
      throw new Error(`unknown option "${key}=${value}"`);
    }
    lib = libs.find((candidate) => candidate === value);
    if (lib === undefined) {
      throw new Error(`invalid option "${key}=${value}": expected one of ${libs.join(", ")}`);
    }
  }
  if (lib === undefined) {
    throw new Error(`missing option "lib": expected one of ${libs.join(", ")}`);
  }
  return { lib };
}
