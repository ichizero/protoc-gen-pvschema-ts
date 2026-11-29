# Documentation site

A [Fumapress](https://press.fumadocs.dev) site, published to GitHub Pages at
https://ichizero.github.io/protoc-gen-pvschema-ts/.

The pages are the MDX files in `content/`. `content/meta.json` sets the order in the sidebar.

Run these commands at the repository root.

| Command                                 | What it does                                            |
| --------------------------------------- | ------------------------------------------------------- |
| `pnpm --filter docs-site run dev`       | Starts a local preview.                                 |
| `pnpm --filter docs-site run build`     | Writes the static site to `apps/docs-site/dist/public`. |
| `pnpm --filter docs-site run typecheck` | Checks the MDX front matter and the types.              |

The **Live example** page imports the `Demo` component of `examples/react-hook-form`, so a change to the example shows on the site.

The `docs-site` workflow builds and deploys the site on a push to `main`.
