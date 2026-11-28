import { createEcmaScriptPlugin, type Schema } from "@bufbuild/protoplugin";
import packageJson from "../package.json" with { type: "json" };
import { buildFile } from "./build-ir.ts";
import { valibotEmitter } from "./emit-valibot.ts";
import { zodEmitter } from "./emit-zod.ts";
import type { Emitter } from "./emitter.ts";
import type { FileNode } from "./ir.ts";
import { type Lib, type Options, parseOptions } from "./options.ts";

const emitters: Record<Lib, Emitter> = {
  valibot: valibotEmitter,
  zod: zodEmitter("zod"),
  "zod-mini": zodEmitter("zod/mini"),
};

export const plugin = createEcmaScriptPlugin({
  name: packageJson.name,
  version: `v${packageJson.version}`,
  parseOptions,
  generateTs,
});

function generateTs(schema: Schema<Options>): void {
  const emitter = emitters[schema.options.lib];
  const nodes = schema.files.map((file) => ({ file, node: buildFile(file) }));
  if (schema.options.unsupported === "error") {
    failOnUnsupported(nodes.map(({ node }) => node));
  }
  for (const { file, node } of nodes) {
    if (node.messages.length === 0) {
      continue;
    }
    const generated = schema.generateFile(`${file.name}${emitter.fileSuffix}.ts`);
    generated.preamble(file);
    generated.print(emitter.importLine);
    for (const { target, rule } of node.unsupported) {
      generated.print(`// Skipped unsupported rule on ${target}: ${rule.replaceAll(/\s+/gu, " ")}`);
    }
    for (const message of node.messages) {
      generated.print();
      generated.print(
        generated.export("const", message.name + emitter.exportSuffix),
        " = ",
        emitter.message(message, (ref) => {
          const name = ref.name + emitter.exportSuffix;
          return ref.file === node.name
            ? name
            : generated.import(name, `./${ref.file}${emitter.fileSuffix}.js`);
        }),
        ";",
      );
    }
  }
}

function failOnUnsupported(nodes: FileNode[]): void {
  const lines = nodes.flatMap((node) =>
    node.unsupported.map(({ target, rule }) => `  ${target}: ${rule}`),
  );
  if (lines.length > 0) {
    throw new Error(
      `unsupported protovalidate rules:\n${lines.join("\n")}\nRemove the plugin option unsupported=error to generate schemas without these rules.`,
    );
  }
}
