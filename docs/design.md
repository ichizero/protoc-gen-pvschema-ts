# Design

`protoc-gen-pvschema-ts` is a protoc plugin. It reads [protovalidate](https://protovalidate.com/) rules from `.proto` files and generates Valibot or Zod schemas.
The generated schemas are for form validation in a frontend. CEL rules are out of scope.

This document records the motivation, the prototype results, the design decisions, and the implementation status.

## Motivation

`@bufbuild/protovalidate` has a Standard Schema adapter, and you can pass it to the `standardSchemaResolver` of react-hook-form.
This plugin generates schemas instead, for two reasons.

The first reason is bundle size. The table shows the same `CreateUserRequest` message with 12 fields, bundled and minified with esbuild, then compressed with gzip.

| Setup                                                              | Size after gzip | Increase over protobuf-es only |
| ------------------------------------------------------------------ | --------------- | ------------------------------ |
| protobuf-es and the generated message                              | 28.8 KB         | 0                              |
| The above plus `createStandardSchema` of `@bufbuild/protovalidate` | 109.9 KB        | +81.1 KB                       |
| Valibot schema only                                                | 2.6 KB          | +2.6 KB                        |
| `zod/mini` schema only                                             | 8.3 KB          | +8.3 KB                        |
| `zod` schema only                                                  | 28.2 KB         | +28.2 KB                       |

The measurement used esbuild with `--bundle --minify --format=esm`, `gzip -9`, `@bufbuild/protovalidate` 1.3.0, `valibot` 1.5.0, and `zod` 4.6.7.
The schemas were hand-written to match the planned output. The measurement covers one message and one run.
The CEL evaluator and the RE2-compatible regex engine account for the increase of `@bufbuild/protovalidate`. Tree shaking did not remove them, even though the message uses only standard rules.

The second reason is error messages. Valibot and Zod let you replace the message of each issue type, and both have locales.
When a generated schema uses only the standard actions of the library, `@valibot/i18n` and `z.config(z.locales.ja())` work without extra code.
This plugin has no error message mechanism of its own.

## Prototype results

The prototype lived outside the repository and is not committed.

- Inside `createEcmaScriptPlugin`, `getOption(field, field)` returns the typed `buf.validate.field` rules. Nested rules such as `repeated.items` are readable too.
- The output types of the planned Valibot and Zod schemas are assignable to `MessageInitShape<typeof CreateUserRequestSchema>` from `protoc-gen-es`. `tsc --strict` passes.
- A validated value can be passed to `create(CreateUserRequestSchema, value)`.
- An enum expressed as a union of number literals (`v.picklist([1, 2])`) is assignable to the enum type from `protoc-gen-es`. A generated file does not need to import `_pb.ts`.
- The functional form for `zod/mini` (`z.string().check(z.minLength(1))`) passes the type check when the import changes to `zod`. One Zod output format is enough.

## Design decisions

### The shape a schema validates

A schema validates the init shape of protobuf-es. It does not validate the proto3 JSON shape.

The expected flow is to validate the form values, pass the result to `create(XxxSchema, value)`, and call the RPC.
The type mapping follows `protoc-gen-es`.

| proto                                   | Validated value                                                                                      |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `string`                                | `string`                                                                                             |
| `int32` and other 32-bit integers       | integer `number` within the range                                                                    |
| `int64` and other 64-bit integers       | `bigint`, or `string` for a field with `jstype = JS_STRING`                                          |
| `float`, `double`                       | `number`                                                                                             |
| `bool`                                  | `boolean`                                                                                            |
| `bytes`                                 | `Uint8Array`                                                                                         |
| enum                                    | `number`, or a union of the defined values with `defined_only`                                       |
| message                                 | nested schema, and the field is optional                                                             |
| `repeated`                              | array                                                                                                |
| `map`                                   | record                                                                                               |
| `oneof`                                 | union of `{ case: "name", value }` and `{ case: undefined }`                                         |
| `google.protobuf.Timestamp`, `Duration` | `{ seconds: bigint, nanos: number }`                                                                 |
| wrapper types such as `StringValue`     | the wrapped type, and the field is optional. Inside `repeated`, `map`, and `oneof` it is `{ value }` |

A scalar field without `optional` is a required key. protovalidate evaluates the rules of a field without presence even when the value is zero.
To validate only part of a message, use `v.pick` or `.pick` in the application.

### Output

- The plugin writes one file per `.proto` file, named `xxx_pvschema.ts`. The name does not depend on the library, because an application uses one schema library.
- A message has two exports: the schema `CreateUserRequestValidationSchema` and the input type `CreateUserRequestInput`. `protoc-gen-es` uses `CreateUserRequest` and `CreateUserRequestSchema`, so the plugin avoids both.
- A generated file imports only `valibot` or `zod`, and other generated schema files. There is no runtime package.
- A reference that closes a cycle between messages uses `v.lazy` and `z.lazy`.
- A `oneof` without `required` defaults to `{ case: undefined }`, so the output always has the key.

### One plugin, with the library as an option

There is one package, `protoc-gen-pvschema-ts`. The `lib=valibot|zod|zod-mini` option selects the output. `lib` is required.
To generate both Valibot and Zod schemas, list the plugin twice in `buf.gen.yaml`.

The plugin has three stages.

```text
descriptors and buf.validate options
  -> IR (a schema tree that does not depend on a library)
  -> emitter (valibot, zod)
```

The IR is the central data structure. An emitter reads only the IR. Protobuf descriptors do not go past the stage that builds the IR.

`src/ir.ts` defines the IR. A `Schema` node is a discriminated union of the value kinds, such as `string`, `number`, `literals`, `message`, `array`, and `record`. A node carries a list of `Check` values, for example `{ kind: "minLength"; value: number }`.
The stage that builds the IR collects each unsupported rule in `FileNode.unsupported`. An emitter never receives an unsupported check.

### Rule mapping

The plugin uses a standard action of the library whenever one exists. A standard action has an issue type, so message replacement and i18n work.
The plugin uses `v.check` and `z.refine` only for a rule that has no standard action.

| Rule                                          | Valibot                                                                                                                                                | Zod                                                           |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `string.min_len`, `max_len`, `len`            | `minCodePoints`, `maxCodePoints`, `codePoints`                                                                                                         | `minLength`, `maxLength`, `length`                            |
| `string.min_bytes`, `max_bytes`               | `minBytes`, `maxBytes`                                                                                                                                 | `refine`                                                      |
| `string.pattern`                              | `regex`                                                                                                                                                | `regex`                                                       |
| `string.prefix`, `suffix`, `contains`         | `startsWith`, `endsWith`, `includes`                                                                                                                   | `startsWith`, `endsWith`, `includes`                          |
| `string.not_contains`                         | `excludes`                                                                                                                                             | `refine`                                                      |
| `string.email`, `uuid`, `uri`, `ipv4`, `ipv6` | `rfcEmail`, `uuid`, `url`, `ipv4`, `ipv6`                                                                                                              | `email`, `uuid`, `url`, `ipv4`, `ipv6`                        |
| numeric `gt`, `gte`, `lt`, `lte`              | `gtValue`, `minValue`, `ltValue`, `maxValue`                                                                                                           | `gt`, `gte`, `lt`, `lte`                                      |
| `const`, `in`, `not_in`                       | `literal`, `picklist`, `notValues`                                                                                                                     | `literal`, `refine`                                           |
| `float.finite`                                | `finite`                                                                                                                                               | nothing, because `z.number()` already rejects infinite values |
| `enum.defined_only`                           | `picklist`                                                                                                                                             | `literal`                                                     |
| `repeated.min_items`, `max_items`             | `minLength`, `maxLength`                                                                                                                               | `minLength`, `maxLength`                                      |
| `repeated.unique`                             | `check`                                                                                                                                                | `refine`                                                      |
| `repeated.items`, `map.keys`, `map.values`    | applied to the element schema                                                                                                                          | applied to the element schema                                 |
| `map.min_pairs`, `max_pairs`                  | `minEntries`, `maxEntries`                                                                                                                             | `refine`                                                      |
| `required`                                    | the key is required, and a scalar rejects the zero value                                                                                               | same                                                          |
| `ignore`                                      | `IGNORE_ALWAYS` emits no rules, and a message field accepts any value. `IGNORE_IF_ZERO_VALUE` accepts the zero value first on a field without presence | same                                                          |
| `(buf.validate.oneof).required`               | `{ case: undefined }` is removed from the union                                                                                                        | same                                                          |

The prototype ran these rules: `min_len`, `max_len`, `pattern`, `email`, `gte`, `lt`, `not_in` with `defined_only`, `max_items`, `unique`, and `max_pairs`.
For the other rows, the prototype confirmed only that the functions exist.

### Differences from protovalidate

Frontend validation helps the user while they type. The server runs protovalidate and makes the final decision.
For that reason, the plugin accepts the following differences, and the README documents them.

- **Regular expressions.** protovalidate uses RE2 syntax. The generated code uses the JavaScript `RegExp`. During generation, the plugin compiles each pattern with `new RegExp(pattern, "u")` and reports a diagnostic on failure. The check uses the Node.js version that runs the plugin, so a pattern with newer syntax, such as `(?i:...)`, passes on Node 26 and fails to load in a browser that lacks it.
- **`NaN` and infinite numbers.** Valibot and Zod reject `NaN` for every `float` and `double` field. `z.number()` also rejects `Infinity`, so the `finite` rule adds nothing in Zod. protovalidate accepts both values unless a rule excludes them.
- **`float` bounds.** A `float` rule value is a 32-bit float, so `gte: 0.1` reads back as 0.10000000149011612. The plugin emits the shortest decimal that rounds to the same 32-bit float, here `0.1`, so the value the user types passes as it does on the server. A value that comes from a message is already rounded to 32 bits, for example 0.10000000149011612. At the bound, the schema decides differently from protovalidate: it rejects that value for `lte`, `in`, and `const` of `0.1`, and accepts it for `gt` and `not_in`. Some decimals round down, such as 0.7, and the same happens there with `gte` and `lt`. The schemas also accept a finite value outside the 32-bit range, such as `1e40`, which protobuf-es cannot encode. The plugin accepts this difference to keep the generated bounds and error messages readable.
- **`IGNORE_IF_ZERO_VALUE` on `bytes`, `repeated`, and `map` fields.** The plugin leaves out the rules of the field and reports the rule as unsupported.
- **64-bit integers with `jstype = JS_STRING`.** The schema checks that the string is a decimal integer. It does not check the 64-bit range or numeric rules.
- **Mutually recursive messages.** `@bufbuild/protovalidate` 1.3.0 does not validate a message that it reaches again through another message, for example `Tree.leaf.parent`. The generated schemas validate it.
- **`isolatedDeclarations`.** A generated file exports `const` schemas whose types TypeScript infers, as every Valibot and Zod schema does. A project with `isolatedDeclarations` must leave the generated directory out of that option.
- **Definitions of `uri` and the other formats.** The generated code follows the implementation of the library. Edge cases differ from the protovalidate definitions. `email` is the exception: both libraries ship the HTML5 pattern that protovalidate uses.

### Unsupported rules

- `cel`, `cel_expression`, message-level `cel`, and predefined rules are out of scope.
- The first version excludes the time rules of `Timestamp`, such as `gt_now` and `within`, and the rules of `Any` and `FieldMask`.
- The first version excludes well-known string rules that have no standard action in both libraries, such as `hostname`, `address`, and `ip_prefix`.

When the plugin finds an unsupported rule, it leaves the rule out and writes a comment at the top of the generated file.
The plugin covers the rules that map to a schema library. An application that needs CEL in the browser uses `@bufbuild/protovalidate`.
With `unsupported=error`, generation fails, and the error names each field and rule.

## Repository layout

```text
.
├── .github/workflows/ci.yml
├── docs/design.md
├── packages/
│   └── protoc-gen-pvschema-ts/   the plugin, and the only package published to npm
├── apps/
│   └── docs-site/                the documentation site, built with Fumapress
├── examples/
│   └── react-forms/              one form in three form libraries
├── .oxlintrc.json
├── .oxfmtrc.json
├── mise.toml                     makes mise read the tool versions from package.json
├── pnpm-workspace.yaml           the catalog holds dependency versions in one place
└── tsconfig.base.json
```

- **Node and pnpm.** Development and CI use Node 26. `devEngines` in the root `package.json` declares the Node and pnpm versions, and `mise.toml` tells mise to read them. The published plugin declares `engines` as `>=24`. The published files are plain JavaScript, and CI runs on Node 26 only.
- **TypeScript.** Node 26 runs TypeScript directly. Source files import with the `.ts` extension, and `erasableSyntaxOnly` limits the syntax to what Node can run. Tests use Vitest, and the property tests use fast-check. `tsc` writes the published JavaScript to `dist`.
- **Lint and format.** `oxlint` and `oxfmt` each run once at the root. `oxlint` runs with type information and the `pedantic` category. `.oxlintrc.json` turns off the rules that only set a style.
- **Compiler options.** `tsconfig.base.json` turns on the strict options beyond `strict`, such as `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and `noPropertyAccessFromIndexSignature`. The plugin build also uses `isolatedDeclarations`. A generated schema file cannot use it, because the type of a schema is inferred.

### Package layout

```text
packages/protoc-gen-pvschema-ts/
├── src/
│   ├── main.ts          runs the plugin
│   ├── plugin.ts        protoplugin entry point, writes the files
│   ├── options.ts       plugin option parsing
│   ├── ir.ts            IR types
│   ├── build-ir.ts      builds the IR from descriptors and rules
│   ├── emitter.ts       emitter interface and shared helpers
│   ├── emit-valibot.ts
│   └── emit-zod.ts
└── testdata/
    ├── proto/           fixtures with supported rules
    ├── unsupported/     a fixture with unsupported rules
    └── gen/             generated output, committed
```

## Tests

The tests run with Vitest.

- **Generated output.** The files generated from `testdata/proto` are committed to `testdata/gen`. A test compiles the fixtures with buf, runs the plugin in the test process, and compares each file with the committed one. CI also regenerates the files and runs `git diff --exit-code`. A reviewer can read each change in the output.
- **Behavior.** A table of accepted and rejected values runs against the generated schemas. The same table runs against `@bufbuild/protovalidate`, and the verdicts must match. The table marks the cases listed in "Differences from protovalidate".
- **Round trips.** For each fixture message, validated form values make a message that survives the wire encoding, and a decoded message is valid form input.
- **Properties.** fast-check builds a message with random string, int32, or repeated rules in memory, evaluates the code that each emitter writes, and compares the verdict with `@bufbuild/protovalidate` for random values. A case counts only when the plugin supports every rule and protovalidate can compile them. Set `PBT_RUNS` for a longer search.
- **Types.** `tsc` checks that the output type of each generated schema is assignable to `MessageInitShape`.

The plugin has no state, so the tests have no state machine model. protovalidate is the model: the behavior table and the properties both check the plugin against it.

### Mutation testing

`pnpm --filter protoc-gen-pvschema-ts run mutation` runs [fallow](https://fallow.tools/) on the plugin source. It changes the code in small ways and reports each change that no test detects. A run takes about 8 minutes, so CI does not run it.

The score was 94% on 1,391 mutants when the tests in this section were written: 1,282 killed, 86 survived, and 20 in lines that no test runs. The remaining ones are mostly guards for input that the protobuf compiler does not produce.

## CI

- `ci.yml` runs the format check, the linter, the build, the regeneration check, the type check, and the tests on Node 26.
- `docs-site.yml` builds the documentation site and deploys it to GitHub Pages on a push to `main`.
- `release.yml` runs [Changesets](https://github.com/changesets/changesets). It keeps a pull request that bumps the version and writes the changelog. When that pull request merges, it stages the new version on npm with `changeset publish --stage`, pushes a git tag, and creates a GitHub release. A maintainer then approves the staged version on npm with two-factor authentication. The workflow authenticates with OIDC, and its trusted publisher allows staging only.

Actions are pinned to commit SHAs, and Renovate updates them. A workflow has only the permissions that it needs.

## Example

`examples/react-forms` is a Vite and React app. It validates one form with the generated schemas in react-hook-form, TanStack Form, and Formisch.
The example shows the conversions from an `<input>` string for `int32`, `int64`, `repeated`, enum, and `oneof` fields, a language switch between English and Japanese for the labels and the messages of both libraries, and the `create()` call with the validated value.
The documentation site imports the `Demo` component of the example for its live example page.

## Implementation status

The plugin generates Valibot, Zod, and `zod/mini` schemas for the rules in "Rule mapping", and reports unsupported rules.
Publishing to npm and the release workflow remain.

## Open questions

- **Input types for forms.** It is undecided whether the plugin emits schemas that convert an `<input>` string to `number` or `bigint` (`v.pipe(v.string(), v.transform(...))`). The plugin does not emit them. The example converts with `setValueAs` in about 30 lines.
- **Recursive messages.** A reference that closes a cycle uses `v.lazy` or `z.lazy` with an `any` output type, so the type of that field is not checked.
