import tailwindcss from "@tailwindcss/vite";
import { fumadocsMdx } from "fumadocs-mdx/vite";
import press from "fumapress/vite";
import { defineConfig } from "vite";

const isProd = process.env.NODE_ENV === "production";

export default defineConfig({
  // Project Pages: https://ichizero.github.io/protoc-gen-pvschema-ts/
  plugins: [
    press({
      basePath: isProd ? "/protoc-gen-pvschema-ts/" : "/",
    }),
    fumadocsMdx(),
    tailwindcss(),
  ],
});
