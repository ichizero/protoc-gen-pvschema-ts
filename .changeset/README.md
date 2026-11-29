# Changesets

A change to the published plugin needs a changeset. Run this command at the repository root and commit the file that it writes.

```bash
pnpm changeset
```

The `release` workflow collects the changesets into a pull request that bumps the version and writes the changelog. When that pull request merges, the workflow publishes the plugin to npm.
