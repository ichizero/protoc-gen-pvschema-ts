# Changesets

A change to the published plugin needs a changeset. Run this command at the repository root and commit the file that it writes.

```bash
pnpm changeset
```

## How a release happens

1. The `release` workflow collects the changesets into a pull request titled "Release". The pull request bumps the version, writes the changelog, and regenerates the committed output, because a generated file names the plugin version in its header.
2. When that pull request merges, the workflow runs `changeset publish --stage`. Changesets stages the new version on npm with `pnpm stage publish` and creates a git tag such as `protoc-gen-pvschema-ts@0.1.0`. The action pushes the tag and creates a GitHub release with the changelog of that version.
3. A maintainer approves the staged version on npm with two-factor authentication. The version is public after the approval.

```bash
npm stage list protoc-gen-pvschema-ts
```

```bash
npm stage approve <stage-id>
```

The workflow authenticates to npm with OIDC and has no token. The trusted publisher on npm allows staging only, so the workflow alone cannot make a version public.
