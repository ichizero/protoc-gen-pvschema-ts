import { create, type MessageInitShape, toJsonString } from "@bufbuild/protobuf";
import { useEffect, useState } from "react";
import { type Resolver, useForm } from "react-hook-form";
import type * as v from "valibot";
import { CreateUserRequestSchema, Role } from "./gen/example/v1/user_pb";
import type { CreateUserRequestValibotSchema } from "./gen/example/v1/user_valibot";
import type { Labels, Lang } from "./i18n";
import { emptyToUndefined, toBigInt, toList, toOptionalInt } from "./inputs";

export type FormInput = v.InferInput<typeof CreateUserRequestValibotSchema>;

/** A validated value is the init shape of the message, so `create()` accepts it. */
export type FormOutput = MessageInitShape<typeof CreateUserRequestSchema>;

type Props = {
  title: string;
  lang: Lang;
  labels: Labels;
  resolver: Resolver<FormInput, unknown, FormOutput>;
};

export function UserForm({ title, lang, labels, resolver }: Props) {
  const [request, setRequest] = useState<string>();
  const {
    register,
    handleSubmit,
    watch,
    trigger,
    formState: { errors, isSubmitted },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver,
    defaultValues: { name: "", email: "", tags: [], points: 0n, contact: { case: undefined } },
  });
  const contactCase = watch("contact.case");

  // The messages come from the library at validation time, so a new language needs a new validation.
  useEffect(() => {
    if (isSubmitted) {
      void trigger();
    }
  }, [lang, isSubmitted, trigger]);

  const onSubmit = handleSubmit((values) => {
    const message = create(CreateUserRequestSchema, values);
    setRequest(toJsonString(CreateUserRequestSchema, message, { prettySpaces: 2 }));
  });

  return (
    <form onSubmit={onSubmit} noValidate aria-label={title}>
      <h2>{title}</h2>

      <label>
        {labels.name}
        <input {...register("name")} />
      </label>
      <p role="alert">{errors.name?.message}</p>

      <label>
        {labels.email}
        <input {...register("email")} />
      </label>
      <p role="alert">{errors.email?.message}</p>

      <label>
        {labels.age}
        <input inputMode="numeric" {...register("age", { setValueAs: toOptionalInt })} />
      </label>
      <p role="alert">{errors.age?.message}</p>

      <label>
        {labels.role}
        <select {...register("role", { setValueAs: Number })}>
          <option value={Role.UNSPECIFIED}>{labels.roleUnset}</option>
          <option value={Role.ADMIN}>{labels.roleAdmin}</option>
          <option value={Role.MEMBER}>{labels.roleMember}</option>
        </select>
      </label>
      <p role="alert">{errors.role?.message}</p>

      <label>
        {labels.tags}
        <input {...register("tags", { setValueAs: toList })} />
      </label>
      <p role="alert">{errors.tags?.message ?? errors.tags?.find?.((error) => error)?.message}</p>

      <label>
        {labels.points}
        <input inputMode="numeric" {...register("points", { setValueAs: toBigInt })} />
      </label>
      <p role="alert">{errors.points?.message}</p>

      <label>
        {labels.contact}
        <select {...register("contact.case", { setValueAs: emptyToUndefined })}>
          <option value="">{labels.contactNone}</option>
          <option value="phone">{labels.contactPhone}</option>
          <option value="slack">{labels.contactSlack}</option>
        </select>
      </label>
      {contactCase !== undefined && (
        <label>
          {contactCase === "phone" ? labels.phoneNumber : labels.slackId}
          <input {...register("contact.value", { shouldUnregister: true })} />
        </label>
      )}
      <p role="alert">{errors.contact?.value?.message ?? errors.contact?.message}</p>

      <label className="checkbox">
        <input type="checkbox" {...register("agreed")} />
        {labels.agreed}
      </label>
      <p role="alert">{errors.agreed?.message}</p>

      <button type="submit">{labels.submit}</button>

      {request !== undefined && (
        <>
          <h3>CreateUserRequest</h3>
          <pre>{request}</pre>
        </>
      )}
    </form>
  );
}
