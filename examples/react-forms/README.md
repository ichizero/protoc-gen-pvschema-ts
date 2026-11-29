# Form library example

A Vite and React app that validates one form with the generated schemas in three form libraries.

| Form library    | Schemas         | How the schema connects                                     |
| --------------- | --------------- | ----------------------------------------------------------- |
| react-hook-form | Valibot and Zod | `valibotResolver` and `zodResolver`                         |
| TanStack Form   | Valibot and Zod | `validators: { onSubmit: schema }`, through Standard Schema |
| Formisch        | Valibot         | `useForm({ schema })`                                       |

Each form validates its values, passes them to `create()`, and shows the `CreateUserRequest` message.

![The Valibot form and the Zod form after an invalid submit, with a message under each field](screenshot.png)

## Run the example

Build the plugin, then start the dev server. Run both commands at the repository root.

```bash
pnpm --filter protoc-gen-pvschema-ts run build
```

```bash
pnpm --filter example-react-forms run dev
```

## Where to look

| File                          | What it shows                                                                                                                    |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `proto/example/v1/user.proto` | The message and its protovalidate rules.                                                                                         |
| `buf.gen.yaml`                | `protoc-gen-es` and this plugin, once with `lib=valibot` and once with `lib=zod-mini`, each in its own directory.                |
| `src/gen/`                    | The generated message and schemas, committed.                                                                                    |
| `src/Demo.tsx`                | The form library select, the language select, and the forms. The documentation site imports this component for its live example. |
| `src/forms/`                  | One file for each form library.                                                                                                  |
| `src/inputs.ts`               | Conversions from an `<input>` string to the type that protobuf-es uses.                                                          |
| `src/i18n.ts`                 | The labels in English and Japanese, and `applyLang`, which switches the language of both libraries.                              |

## Notes on forms

A generated schema validates the init shape of protobuf-es, and an `<input>` holds a string. The react-hook-form version converts these fields with `setValueAs`. The TanStack Form and Formisch versions hold the typed value and convert in the change handler.

- **`int32`.** `toOptionalInt` returns a number, or `undefined` for an empty input.
- **`int64`.** `toBigInt` returns a `bigint`.
- **`repeated string`.** `toList` splits a comma-separated input.
- **enum.** `Number` converts the `<select>` value.
- **`oneof`.** The value is `{ case, value }`. A `<select>` sets `contact.case`, and `emptyToUndefined` turns the empty option into `{ case: undefined }`. The input for `contact.value` unregisters when no case is selected.

A string that cannot convert stays a string, and the schema reports a type issue for the field.

## Languages

The page starts in English, and the **Language** select switches to Japanese.

The generated schemas carry no messages. Valibot and Zod produce them when they validate, so `applyLang` only sets the language of each library: `v.setGlobalConfig({ lang })` with `@valibot/i18n/ja` loaded, and `z.config(z.locales.ja())`.
A form that already shows errors validates again after the switch, so its messages change too.

The example keeps its 19 labels in a typed object and uses no i18n library. In an application that has one, call the two library settings from its language-change hook.

After you change `user.proto`, regenerate `src/gen`. `buf` needs network access to `buf.build`.

```bash
pnpm --filter example-react-forms run generate
```
