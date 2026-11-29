# protoc-gen-pvschema-ts

A protoc plugin that generates [Valibot](https://valibot.dev/) and [Zod](https://zod.dev/) schemas from [protovalidate](https://protovalidate.com/) rules, for form validation in a frontend.

Documentation: https://ichizero.github.io/protoc-gen-pvschema-ts/

## Install

The plugin needs Node.js 24 or later.

```bash
npm install --save-dev protoc-gen-pvschema-ts
```

## Usage

Add the plugin to `buf.gen.yaml` next to `protoc-gen-es`. Set `lib` to `valibot`, `zod`, or `zod-mini`.

```yaml
version: v2
plugins:
  - local: protoc-gen-es
    out: src/gen
    opt:
      - target=ts
      - rewrite_imports=./buf/validate/*_pb.js:@bufbuild/protovalidate/gen
  - local: protoc-gen-pvschema-ts
    out: src/gen
    opt:
      - target=ts
      - lib=valibot
```

For `user.proto`, the plugin writes `user_pvschema.ts` with a schema `CreateUserRequestValidationSchema` and an input type `CreateUserRequestInput` for each message.

Read the [documentation](https://ichizero.github.io/protoc-gen-pvschema-ts/) for the options, the rule mapping, and the differences from protovalidate.

## License

[Apache License 2.0](https://github.com/ichizero/protoc-gen-pvschema-ts/blob/main/LICENSE)
