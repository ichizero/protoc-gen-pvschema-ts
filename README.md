# protoc-gen-pvschema-ts

A protoc plugin that generates [Valibot](https://valibot.dev/) and [Zod](https://zod.dev/) schemas from [protovalidate](https://protovalidate.com/) rules.

Documentation: https://ichizero.github.io/protoc-gen-pvschema-ts/

The generated schemas validate the init shape of [protobuf-es](https://github.com/bufbuild/protobuf-es), so you can pass a validated value to `create()`.
The schemas use the standard actions of each library, so the message customization and the locales of Valibot and Zod apply.
The plugin does not support CEL rules.

## Usage

The plugin needs Node.js 24 or later. The Valibot output needs Valibot 1.5 or later.

```bash
npm install --save-dev protoc-gen-pvschema-ts
```

Add the plugin to `buf.gen.yaml` next to `protoc-gen-es`. Set `lib` to `valibot`, `zod`, or `zod-mini`.

```yaml
version: v2
plugins:
  - local: protoc-gen-es
    out: src/gen
    opt:
      - target=ts
      # The generated messages import the buf.validate descriptor from @bufbuild/protovalidate.
      - rewrite_imports=./buf/validate/*_pb.js:@bufbuild/protovalidate/gen
  - local: protoc-gen-pvschema-ts
    out: src/gen
    opt:
      - target=ts
      - lib=valibot
```

For this message:

```proto
message CreateUserRequest {
  string name = 1 [(buf.validate.field).string = {min_len: 1, max_len: 50}];
  string email = 2 [(buf.validate.field).string.email = true];
  optional int32 age = 3 [(buf.validate.field).int32 = {gte: 0, lt: 150}];
}
```

the plugin writes `user_pvschema.ts`. With `lib=valibot`:

```ts
import * as v from "valibot";

export const CreateUserRequestValidationSchema = v.object({
  name: v.pipe(v.string(), v.minLength(1), v.maxCodePoints(50)),
  email: v.pipe(v.string(), v.rfcEmail()),
  age: v.optional(v.pipe(v.number(), v.integer(), v.ltValue(150), v.minValue(0))),
});

/** The value that a form holds before validation. */
export type CreateUserRequestInput = v.InferInput<typeof CreateUserRequestValidationSchema>;
```

With `lib=zod` or `lib=zod-mini`:

```ts
import * as z from "zod";

export const CreateUserRequestValidationSchema = z.object({
  name: z.string().check(z.minLength(1), z.maxLength(50)),
  email: z.string().check(z.email({ pattern: z.regexes.html5Email })),
  age: z.optional(z.int32().check(z.lt(150), z.gte(0))),
});

/** The value that a form holds before validation. */
export type CreateUserRequestInput = z.input<typeof CreateUserRequestValidationSchema>;
```

The names do not depend on the library, and they differ from the names that `protoc-gen-es` exports. To generate schemas for two libraries, give each one its own `out` directory.

### Options

| Option        | Values                       | Default  | Description                                                                  |
| ------------- | ---------------------------- | -------- | ---------------------------------------------------------------------------- |
| `lib`         | `valibot`, `zod`, `zod-mini` | required | The schema library to generate for.                                          |
| `unsupported` | `skip`, `error`              | `skip`   | What to do with a rule that the plugin cannot translate, such as a CEL rule. |

With `unsupported=skip`, the plugin leaves the rule out and writes a comment at the top of the generated file.
With `unsupported=error`, generation fails and lists each unsupported rule.

To validate CEL rules in the browser, use [`@bufbuild/protovalidate`](https://github.com/bufbuild/protovalidate-es).

The plugin also accepts the standard options of protobuf-es plugins, such as `target` and `import_extension`.

### Differences from protovalidate

Validate on the server with protovalidate as well. The generated schemas differ from protovalidate in these cases.

- `string.pattern` uses the JavaScript `RegExp` with the `u` flag, not RE2. A pattern that JavaScript cannot compile is an unsupported rule.
- `uri` and the other formats except `email` follow the implementation of the library. For example, `uri` accepts spaces and non-ASCII characters, which protovalidate rejects.
- Valibot and Zod reject `NaN` for every `float` and `double` field. Zod also rejects `Infinity`.
- A `float` value that comes from a message is rounded to 32 bits, so 0.1 arrives as 0.10000000149011612. The generated schemas compare it with the decimal `0.1` and can decide differently at a bound, for example reject it for `lte: 0.1`. This affects an edit form that starts from a received message. `double` is not affected.
- The plugin checks each pattern with the Node.js version that runs it. A pattern with newer syntax, such as `(?i:...)`, fails to load in a browser that lacks it.

[examples/react-forms](examples/react-forms) uses the generated schemas with react-hook-form, TanStack Form, and Formisch, and shows the input conversions for `int64`, `oneof`, and `repeated` fields.

Read [docs/design.md](docs/design.md) for the type mapping, the rule mapping, and the design decisions.

## Development

You need Node.js 26 and pnpm 12. The root `package.json` declares both versions in `devEngines`.
With [mise](https://mise.jdx.dev/), install them with this command:

```bash
mise install
```

Then install the dependencies and run all checks:

```bash
pnpm install
```

```bash
pnpm run check
```

`pnpm run check` runs the format check, the build, the linter, the type check, and the tests.

The property tests run 200 cases for each property. Set `PBT_RUNS` for a longer search.

```bash
PBT_RUNS=5000 pnpm --filter protoc-gen-pvschema-ts run test
```

Mutation testing takes about 8 minutes and needs a clean working tree.

```bash
pnpm --filter protoc-gen-pvschema-ts run mutation
```

A change to the published plugin needs a changeset.

```bash
pnpm changeset
```

After you change the plugin output, regenerate the committed fixtures. `buf` needs network access to `buf.build`.

```bash
pnpm run generate
```

## License

[Apache License 2.0](LICENSE)
