# protoc-gen-pvschema-ts

A protoc plugin that generates [Valibot](https://valibot.dev/) and [Zod](https://zod.dev/) schemas from [protovalidate](https://protovalidate.com/) rules.

The plugin does not generate schemas yet. This repository contains the workspace setup and the design.
Read [docs/design.md](docs/design.md) for the motivation, the design decisions, and the implementation order.

## Development

You need Node.js 26 and pnpm.

```bash
pnpm install
```

```bash
pnpm run check
```

`pnpm run check` runs the format check, the linter, the type check, the build, and the tests.

## License

[Apache License 2.0](LICENSE)
