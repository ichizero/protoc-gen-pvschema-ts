# react-hook-form example

A Vite and React app with the same form twice. One form validates with the generated Valibot schema, the other with the generated Zod schema.
Each form validates its values, passes them to `create()`, and shows the `CreateUserRequest` message.

![Both forms with Japanese validation messages after an invalid submit](screenshot.png)

## Run the example

Build the plugin, then start the dev server. Run both commands at the repository root.

```bash
pnpm --filter protoc-gen-pvschema-ts run build
```

```bash
pnpm --filter example-react-hook-form run dev
```

## Where to look

| File                          | What it shows                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------------- |
| `proto/example/v1/user.proto` | The message and its protovalidate rules.                                               |
| `buf.gen.yaml`                | `protoc-gen-es` and this plugin, once with `lib=valibot` and once with `lib=zod-mini`. |
| `src/gen/`                    | The generated message and schemas, committed.                                          |
| `src/UserForm.tsx`            | One form component. The resolver is a prop, so both libraries share it.                |
| `src/inputs.ts`               | Conversions from an `<input>` string to the type that protobuf-es uses.                |
| `src/messages.ts`             | Japanese messages from `@valibot/i18n` and the Zod locale, and one custom message.     |

## Notes on forms

A generated schema validates the init shape of protobuf-es, and an `<input>` holds a string. The form converts these fields with `setValueAs`.

- **`int32`.** `toOptionalInt` returns a number, or `undefined` for an empty input.
- **`int64`.** `toBigInt` returns a `bigint`.
- **`repeated string`.** `toList` splits a comma-separated input.
- **enum.** `Number` converts the `<select>` value.
- **`oneof`.** The value is `{ case, value }`. A `<select>` sets `contact.case`, and `emptyToUndefined` turns the empty option into `{ case: undefined }`. The input for `contact.value` unregisters when no case is selected.

A string that cannot convert stays a string, and the schema reports a type issue for the field.

After you change `user.proto`, regenerate `src/gen`. `buf` needs network access to `buf.build`.

```bash
pnpm --filter example-react-hook-form run generate
```
