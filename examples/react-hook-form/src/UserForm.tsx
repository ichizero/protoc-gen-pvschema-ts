import { create, type MessageInitShape, toJsonString } from "@bufbuild/protobuf";
import { useState } from "react";
import { type Resolver, useForm } from "react-hook-form";
import type * as v from "valibot";
import { CreateUserRequestSchema, Role } from "./gen/example/v1/user_pb";
import type { CreateUserRequestValibotSchema } from "./gen/example/v1/user_valibot";
import { emptyToUndefined, toBigInt, toList, toOptionalInt } from "./inputs";

export type FormInput = v.InferInput<typeof CreateUserRequestValibotSchema>;

/** A validated value is the init shape of the message, so `create()` accepts it. */
export type FormOutput = MessageInitShape<typeof CreateUserRequestSchema>;

type Props = {
  title: string;
  resolver: Resolver<FormInput, unknown, FormOutput>;
};

export function UserForm({ title, resolver }: Props) {
  const [request, setRequest] = useState<string>();
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver,
    defaultValues: { name: "", email: "", tags: [], points: 0n, contact: { case: undefined } },
  });
  const contactCase = watch("contact.case");

  const onSubmit = handleSubmit((values) => {
    const message = create(CreateUserRequestSchema, values);
    setRequest(toJsonString(CreateUserRequestSchema, message, { prettySpaces: 2 }));
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-label={title}>
      <h2>{title}</h2>

      <label>
        名前
        <input {...register("name")} />
      </label>
      <p role="alert">{errors.name?.message}</p>

      <label>
        メールアドレス
        <input {...register("email")} />
      </label>
      <p role="alert">{errors.email?.message}</p>

      <label>
        年齢 (任意)
        <input inputMode="numeric" {...register("age", { setValueAs: toOptionalInt })} />
      </label>
      <p role="alert">{errors.age?.message}</p>

      <label>
        権限
        <select {...register("role", { setValueAs: Number })}>
          <option value={Role.UNSPECIFIED}>選択してください</option>
          <option value={Role.ADMIN}>管理者</option>
          <option value={Role.MEMBER}>メンバー</option>
        </select>
      </label>
      <p role="alert">{errors.role?.message}</p>

      <label>
        タグ (カンマ区切り、3 個まで)
        <input {...register("tags", { setValueAs: toList })} />
      </label>
      <p role="alert">{errors.tags?.message ?? errors.tags?.find?.((error) => error)?.message}</p>

      <label>
        ポイント (int64)
        <input inputMode="numeric" {...register("points", { setValueAs: toBigInt })} />
      </label>
      <p role="alert">{errors.points?.message}</p>

      <label>
        連絡先 (oneof)
        <select {...register("contact.case", { setValueAs: emptyToUndefined })}>
          <option value="">なし</option>
          <option value="phone">電話</option>
          <option value="slack">Slack</option>
        </select>
      </label>
      {contactCase !== undefined && (
        <label>
          {contactCase === "phone" ? "電話番号" : "Slack ID"}
          <input {...register("contact.value", { shouldUnregister: true })} />
        </label>
      )}
      <p role="alert">{errors.contact?.value?.message ?? errors.contact?.message}</p>

      <label className="checkbox">
        <input type="checkbox" {...register("agreed")} />
        利用規約に同意する
      </label>
      <p role="alert">{errors.agreed?.message}</p>

      <button type="submit">送信</button>

      {request !== undefined && (
        <>
          <h3>CreateUserRequest</h3>
          <pre>{request}</pre>
        </>
      )}
    </form>
  );
}
