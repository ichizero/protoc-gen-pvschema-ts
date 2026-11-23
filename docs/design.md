# 設計

`protoc-gen-pvschema-ts` は、`.proto` に書いた [protovalidate](https://protovalidate.com/) の rule から Valibot または Zod の schema を生成する protoc plugin です。
生成した schema は frontend の form validation で使います。CEL の rule は対象外です。

この文書は、先行事例の調査結果、試作で確かめた事実、設計判断、実装の順序をまとめます。

## 先行事例

2026-11 時点で、`buf.validate` の rule を読んで Zod や Valibot の schema を出す plugin は npm と Web 検索で見つかりませんでした。

| 事例                                                                                  | 内容                                                                           | この plugin との差                                                           |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| [`@bufbuild/protovalidate`](https://github.com/bufbuild/protovalidate-es)             | 公式の runtime validator。`createStandardSchemaInit` で Standard Schema に対応 | CEL と RE2 の runtime を bundle に含む。エラー文言は英語の固定文             |
| [`@bufbuild/protoc-gen-es`](https://github.com/bufbuild/protobuf-es) の `valid_types` | `required` を型に反映する                                                      | 型だけを変える。runtime の検証はしない                                       |
| [zodproto-ts](https://github.com/harrydehix/zodproto-ts)                              | proto の型から Zod schema を生成する protoc plugin                             | README が min、max、pattern を未対応と明記している。protovalidate を読まない |
| [`@dtkt/protoform`](https://github.com/datakit-dev/protoform-es)                      | descriptor から React の form を描画し、protovalidate で検証する               | form の UI まで持つ。schema library とは連携しない                           |
| [protoc-gen-pydantic](https://pkg.go.dev/github.com/cjermain/protoc-gen-pydantic)     | `buf.validate` の rule を Pydantic の制約に変換する                            | Python 向け。rule を言語固有の validator に写す方針は同じ                    |
| [prost-protovalidate-build](https://docs.rs/crate/prost-protovalidate-build)          | Rust 向け。CEL を含む message は build 時の生成から外す                        | CEL を生成対象から外す前例                                                   |

`@winor30/protoc-gen-ts-contract` は npm にありますが、repository が 404 で内容を確認できていません。

## 公式 validator を使わない理由

`@bufbuild/protovalidate` の Standard Schema は react-hook-form の `standardSchemaResolver` にそのまま渡せます。
それでも schema を生成する理由は 2 つあります。

1 つ目は bundle size です。同じ `CreateUserRequest` (12 field) を esbuild で bundle、minify して gzip した結果です。

| 構成                                                       | gzip 後  | protobuf-es だけの構成との差 |
| ---------------------------------------------------------- | -------- | ---------------------------- |
| protobuf-es と生成 message だけ                            | 28.8 KB  | 0                            |
| 上記に `@bufbuild/protovalidate` の `createStandardSchema` | 109.9 KB | +81.1 KB                     |
| Valibot schema だけ                                        | 2.6 KB   | +2.6 KB                      |
| `zod/mini` schema だけ                                     | 8.3 KB   | +8.3 KB                      |
| `zod` schema だけ                                          | 28.2 KB  | +28.2 KB                     |

計測条件は esbuild の `--bundle --minify --format=esm`、`gzip -9`、`@bufbuild/protovalidate` 1.3.0、`valibot` 1.5.0、`zod` 4.6.7 です。
schema は手書きの想定出力で、1 message、1 回の計測です。
`@bufbuild/protovalidate` の増分は CEL の評価器と RE2 互換の正規表現 engine が占めます。標準 rule だけを使う場合でも tree shaking では外れませんでした。

2 つ目はエラー文言です。Valibot と Zod は issue の種類ごとの文言差し替えと locale を持ちます。
生成した schema が library 標準の action だけを使えば、`@valibot/i18n` や `z.config(z.locales.ja())` がそのまま効きます。
この plugin はエラー文言の仕組みを持ちません。

## 試作で確かめたこと

試作は repository の外で行い、commit していません。

- `createEcmaScriptPlugin` の中で `getOption(field, field)` を呼ぶと、`buf.validate.field` の rule を型付きで読めます。`repeated.items` の入れ子も読めます。
- 想定出力の Valibot schema と Zod schema の出力型は、`protoc-gen-es` の `MessageInitShape<typeof CreateUserRequestSchema>` に代入できます。`tsc --strict` が通りました。
- 検証済みの値を `create(CreateUserRequestSchema, value)` に渡せます。
- enum を数値 literal の union (`v.picklist([1, 2])`) で表しても、`protoc-gen-es` の enum 型に代入できます。生成 file は `_pb.ts` を import せずに済みます。
- `zod/mini` 向けの関数形式 (`z.string().check(z.minLength(1))`) は、import を `zod` に変えるだけで型検査を通ります。Zod 用の出力は 1 種類で足ります。
- build した plugin の binary は Node 22 と Node 26 の両方で起動します。

## 設計判断

### schema が検証する形

schema は protobuf-es の init shape を検証します。proto3 JSON の形ではありません。

form の値を検証し、結果を `create(XxxSchema, value)` に渡して RPC を呼ぶ流れを想定するためです。
型の対応は `protoc-gen-es` に合わせます。

| proto                                   | 検証する値                                                  |
| --------------------------------------- | ----------------------------------------------------------- |
| `string`                                | `string`                                                    |
| `int32` などの 32 bit 整数              | 範囲内の整数の `number`                                     |
| `int64` などの 64 bit 整数              | `bigint`。`jstype = JS_STRING` の field は `string`         |
| `float`、`double`                       | `number`                                                    |
| `bool`                                  | `boolean`                                                   |
| `bytes`                                 | `Uint8Array`                                                |
| enum                                    | `number`。`defined_only` があれば定義済みの値の union       |
| message                                 | 入れ子の schema。field は省略可能                           |
| `repeated`                              | 配列                                                        |
| `map`                                   | record                                                      |
| `oneof`                                 | `{ case: "name", value }` と `{ case: undefined }` の union |
| `google.protobuf.Timestamp`、`Duration` | `{ seconds: bigint, nanos: number }`                        |
| wrapper 型 (`StringValue` など)         | 中身の型。省略可能                                          |

`optional` のない scalar field は必須の key にします。protovalidate は presence のない field に対して、値が zero でも rule を評価します。
form の一部だけを扱う場合は、利用側で `v.pick` や `.pick` を使います。

### 出力

- 1 つの `.proto` から 1 file を出します。file 名は `lib=valibot` で `xxx_valibot.ts`、`lib=zod` と `lib=zod-mini` で `xxx_zod.ts` です。
- export 名は `CreateUserRequestValibotSchema`、`CreateUserRequestZodSchema` です。`protoc-gen-es` が `CreateUserRequestSchema` を descriptor に使うため、同じ名前は使いません。
- 生成 file が import するのは `valibot` か `zod` と、他の生成 schema file だけです。runtime 用の package は作りません。
- 再帰する message は `v.lazy` と `z.lazy` で表します。

### plugin は 1 つ、library は option で選ぶ

package は `protoc-gen-pvschema-ts` の 1 つです。`lib=valibot|zod|zod-mini` で出力を選びます。`lib` は必須です。
Valibot と Zod の両方が必要な場合は、`buf.gen.yaml` に plugin を 2 回書きます。

内部は 3 段です。

```text
descriptor と buf.validate の option
  -> IR (library に依存しない schema の木)
  -> emitter (valibot、zod)
```

IR が中心の data です。emitter は IR だけを見ます。protobuf の descriptor は IR を作る段より先に渡しません。

```ts
type SchemaNode =
  | { kind: "string"; checks: StringCheck[] }
  | { kind: "number"; numeric: "int32" | "uint32" | "float" | "double"; checks: NumberCheck[] }
  | { kind: "bigint"; numeric: "int64" | "uint64"; checks: BigintCheck[] }
  | { kind: "boolean"; const?: boolean }
  | { kind: "bytes"; checks: BytesCheck[] }
  | { kind: "enum"; values: number[] | undefined; checks: EnumCheck[] }
  | { kind: "ref"; message: MessageRef }
  | { kind: "array"; item: SchemaNode; checks: ArrayCheck[] }
  | { kind: "record"; key: SchemaNode; value: SchemaNode; checks: RecordCheck[] }
  | { kind: "oneof"; cases: { name: string; value: SchemaNode }[]; required: boolean };

type FieldNode = { name: string; schema: SchemaNode; presence: "required" | "optional" };
type MessageNode = { name: string; fields: FieldNode[] };
```

`StringCheck` などの check は `{ kind: "minLength"; value: number }` のような判別 union です。
対応しない rule は IR を作る段で診断にします。emitter は未対応の check を受け取りません。

### rule の対応

library 標準の action があれば必ずそれを使います。標準の action は issue の種類を持ち、文言の差し替えと i18n が効くためです。
標準の action がない rule だけ `v.check` と `z.refine` を使います。

| rule                                          | Valibot                                                                         | Zod                                    |
| --------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------- |
| `string.min_len`、`max_len`、`len`            | `minLength`、`maxLength`、`length`                                              | `minLength`、`maxLength`、`length`     |
| `string.min_bytes`、`max_bytes`               | `minBytes`、`maxBytes`                                                          | `refine`                               |
| `string.pattern`                              | `regex`                                                                         | `regex`                                |
| `string.prefix`、`suffix`、`contains`         | `startsWith`、`endsWith`、`includes`                                            | `startsWith`、`endsWith`、`includes`   |
| `string.not_contains`                         | `excludes`                                                                      | `refine`                               |
| `string.email`、`uuid`、`uri`、`ipv4`、`ipv6` | `email`、`uuid`、`url`、`ipv4`、`ipv6`                                          | `email`、`uuid`、`url`、`ipv4`、`ipv6` |
| 数値の `gt`、`gte`、`lt`、`lte`               | `gtValue`、`minValue`、`ltValue`、`maxValue`                                    | `gt`、`gte`、`lt`、`lte`               |
| `const`、`in`、`not_in`                       | `literal`、`picklist`、`notValues`                                              | `literal`、`refine`                    |
| `float.finite`                                | `finite`                                                                        | `refine`                               |
| `enum.defined_only`                           | `picklist`                                                                      | `literal`                              |
| `repeated.min_items`、`max_items`             | `minLength`、`maxLength`                                                        | `minLength`、`maxLength`               |
| `repeated.unique`                             | `check`                                                                         | `refine`                               |
| `repeated.items`、`map.keys`、`map.values`    | 要素の schema に適用                                                            | 要素の schema に適用                   |
| `map.min_pairs`、`max_pairs`                  | `minEntries`、`maxEntries`                                                      | `refine`                               |
| `required`                                    | key を必須にする。scalar は zero 値を拒否                                       | 同じ                                   |
| `ignore`                                      | `IGNORE_ALWAYS` は rule を出さない。`IGNORE_IF_ZERO_VALUE` は zero 値を先に通す | 同じ                                   |
| `(buf.validate.oneof).required`               | `{ case: undefined }` を union から外す                                         | 同じ                                   |

この表のうち、試作で動作を確かめたのは `min_len`、`max_len`、`pattern`、`email`、`gte`、`lt`、`not_in` と `defined_only`、`max_items`、`unique`、`max_pairs` です。
残りは関数が存在することだけを確かめています。

### protovalidate との差

frontend の検証は入力の補助です。server が protovalidate で最終の検証をする前提です。
そのため、次の差を許容し、README に書きます。

- **文字数。** protovalidate の `min_len` は Unicode の code point を数えます。Valibot と Zod の `minLength` は UTF-16 の code unit を数えます。絵文字などで差が出ます。`max_len` は client が厳しくなり、`min_len` は client が緩くなります。
- **正規表現。** protovalidate は RE2 の構文です。生成 code は JavaScript の `RegExp` を使います。plugin は生成時に pattern を `new RegExp(pattern, "u")` で compile し、失敗したら診断を出します。
- **`email` や `uri` の定義。** library の実装に従います。protovalidate の定義と境界で差が出ます。

### 対応しない rule

- `cel`、`cel_expression`、message 単位の `cel`、predefined rule は対象外です。
- `Timestamp` の `gt_now`、`within` などの時刻 rule と、`Any`、`FieldMask` の rule は初期の範囲に含めません。
- `hostname`、`address`、`ip_prefix` など、両 library に標準の action がない well-known な string rule は初期の範囲に含めません。

対応しない rule を見つけた場合、plugin は既定で生成を失敗させ、field 名と rule 名を出します。
client が黙って検証を落とすと、利用者が気づけないためです。
`unsupported=skip` を指定すると、その rule を飛ばし、生成 file に comment を残します。

## repository の構成

```text
.
├── .github/workflows/ci.yml
├── docs/design.md
├── packages/
│   └── protoc-gen-pvschema-ts/   plugin 本体。npm に公開する唯一の package
├── examples/                     未作成
├── .oxlintrc.json
├── .oxfmtrc.json
├── pnpm-workspace.yaml           依存の version は catalog で 1 か所に置く
└── tsconfig.base.json
```

- **Node。** 開発と CI は Node 26 です。`.node-version` に書きます。公開する plugin の `engines` は `>=22` です。plugin を使う側の Node を 26 に縛らないためです。
- **TypeScript。** Node 26 は TypeScript を直接実行できます。source は `.ts` の拡張子で import し、`erasableSyntaxOnly` で実行可能な構文だけに絞ります。test は `node --test` で、bundler も test runner も入れません。公開用の JavaScript は `tsc` で `dist` に出します。
- **lint と format。** `oxlint` と `oxfmt` を root で 1 回ずつ実行します。

### 追加する予定の directory

```text
packages/protoc-gen-pvschema-ts/
├── src/
│   ├── plugin.ts        protoplugin の入口
│   ├── options.ts       plugin option の解析
│   ├── ir.ts            SchemaNode の型
│   ├── build-ir.ts      descriptor と rule から IR を作る
│   ├── emit-valibot.ts
│   └── emit-zod.ts
└── testdata/
    ├── proto/           rule ごとの fixture
    └── gen/             生成結果。commit する
examples/
└── react-hook-form/     Vite と React。valibot と zod の両方の form
```

## test

- **生成結果の差分。** `testdata/proto` から生成した file を `testdata/gen` に commit します。CI は再生成して `git diff --exit-code` を実行します。review で出力の変化を読めます。
- **振る舞い。** 生成した schema に値を渡し、通る値と落ちる値を表で検証します。同じ表を `@bufbuild/protovalidate` にも通し、判定が一致することを確かめます。「protovalidate との差」に書いた差は表に明記して除外します。
- **型。** 生成した schema の出力型が `MessageInitShape` に代入できることを `tsc` で検査します。

## CI

`.github/workflows/ci.yml` は 2 つの job を持ちます。

- `check` は Node 26 で format、lint、型検査、build、test を実行します。
- `plugin-runtime` は Node 26 で build した binary を Node 22 と Node 24 で起動します。

action は commit SHA で固定します。権限は `contents: read` だけです。
release の workflow は、公開する内容ができてから追加します。

## example

`examples/react-hook-form` は plugin の実装後に追加します。内容は次のとおりです。

- `buf.gen.yaml` で `protoc-gen-es` とこの plugin を並べる設定。
- `useForm({ resolver: valibotResolver(CreateUserRequestValibotSchema) })` の form。Zod 版も置きます。
- `<input type="number">` と `int32`、`int64` の `bigint`、`oneof`、`Timestamp` の変換例。form の値と init shape の差が出る場所です。
- `@valibot/i18n` と `z.config(z.locales.ja())` による日本語のエラー文言。
- 検証済みの値を `create()` に渡して Connect の client を呼ぶ例。

## 実装の順序

各 step は 1 つの PR で、単独で検証できます。

1. fixture の基盤。`testdata/proto`、`buf.yaml`、再生成の script、CI の差分検査を追加します。
2. IR と Valibot の emitter。scalar、enum、message、`repeated`、`map`、`oneof`、presence を型だけで出します。rule はまだ読みません。型の検査を通します。
3. rule の対応。string、数値、enum、`repeated`、`map`、`required`、`ignore` を追加します。振る舞いの表と protovalidate との一致検査を追加します。
4. Zod の emitter。`lib=zod` と `lib=zod-mini` を追加します。step 3 の表を再利用します。
5. well-known type と未対応 rule の診断。`unsupported=skip` を追加します。
6. `examples/react-hook-form`。
7. npm への公開と release の workflow。

## 未決の事項

- **export 名。** `CreateUserRequestValibotSchema` は長いです。`suffix` option で変えられるようにするかは、example を書いてから決めます。
- **form 向けの入力型。** `<input>` の文字列を `number` や `bigint` に変換する schema (`v.pipe(v.string(), v.transform(...))`) を plugin が出すかは未決です。初期の範囲では出しません。example で変換の手間を確かめてから判断します。
- **BSR への接続。** fixture は `buf.build/bufbuild/protovalidate` に依存します。Claude Code の cloud 環境は `buf.build` への接続を許可していないため、step 1 の前に環境の allowlist に `buf.build` を追加する必要があります。GitHub Actions では追加の設定は不要です。
