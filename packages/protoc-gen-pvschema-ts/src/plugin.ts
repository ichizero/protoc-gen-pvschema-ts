import { createEcmaScriptPlugin } from "@bufbuild/protoplugin";
import packageJson from "../package.json" with { type: "json" };
import { parseOptions } from "./options.ts";

export const plugin = createEcmaScriptPlugin({
  name: packageJson.name,
  version: `v${packageJson.version}`,
  parseOptions,
  generateTs() {},
});
