import { type StandardSchemaV1, useForm } from "@tanstack/react-form";
import { useEffect, useState } from "react";
import { Role } from "../gen/example/v1/user_pb";
import { isIntegerText, parseOptionalBigInt, parseOptionalInt, toList } from "../inputs";
import { type FormInput, type FormOutput, type FormProps, toRequestJson } from "./shared";

type Props = FormProps & {
  /** TanStack Form takes any Standard Schema, so the Valibot and the Zod schema both fit. */
  schema: StandardSchemaV1<FormInput, FormOutput>;
};

// The form starts with values that the schema rejects, such as an unselected role.
const initialValues = {
  name: "",
  email: "",
  role: Role.UNSPECIFIED,
  tags: [],
  points: 0n,
  contact: { case: undefined },
  agreed: false,
} as unknown as FormInput;

export function TanStackForm({ title, lang, labels, schema }: Props) {
  const [request, setRequest] = useState<string>();
  const form = useForm({
    defaultValues: initialValues,
    validators: { onSubmit: schema },
    // TanStack Form passes the form values, not the output of the schema. Validate once more
    // to get the output, which has the default of an unset oneof.
    onSubmit: async ({ value }) => {
      const result = await schema["~standard"].validate(value);
      if (result.issues === undefined) {
        setRequest(toRequestJson(result.value));
      }
    },
  });

  // The messages come from the library at validation time, so a new language needs a new validation.
  useEffect(() => {
    if (form.state.submissionAttempts > 0) {
      void form.validate("submit");
    }
  }, [lang, form]);

  return (
    <form
      noValidate
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <h2>{title}</h2>

      <form.Field name="name">
        {(field) => (
          <>
            <label>
              {labels.name}
              <input
                value={field.state.value}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </label>
            <p role="alert">{field.state.meta.errors[0]?.message}</p>
          </>
        )}
      </form.Field>

      <form.Field name="email">
        {(field) => (
          <>
            <label>
              {labels.email}
              <input
                value={field.state.value}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </label>
            <p role="alert">{field.state.meta.errors[0]?.message}</p>
          </>
        )}
      </form.Field>

      <form.Field name="age">
        {(field) => (
          <>
            <label>
              {labels.age}
              <input
                inputMode="numeric"
                value={field.state.value ?? ""}
                onChange={(event) => {
                  if (isIntegerText(event.target.value)) {
                    field.handleChange(parseOptionalInt(event.target.value));
                  }
                }}
              />
            </label>
            <p role="alert">{field.state.meta.errors[0]?.message}</p>
          </>
        )}
      </form.Field>

      <form.Field name="role">
        {(field) => (
          <>
            <label>
              {labels.role}
              <select
                value={field.state.value}
                onChange={(event) =>
                  field.handleChange(Number(event.target.value) as FormInput["role"])
                }
              >
                <option value={Role.UNSPECIFIED}>{labels.roleUnset}</option>
                <option value={Role.ADMIN}>{labels.roleAdmin}</option>
                <option value={Role.MEMBER}>{labels.roleMember}</option>
              </select>
            </label>
            <p role="alert">{field.state.meta.errors[0]?.message}</p>
          </>
        )}
      </form.Field>

      <form.Field name="tags">
        {(field) => (
          <>
            <label>
              {labels.tags}
              <input
                value={field.state.value.join(",")}
                onChange={(event) => field.handleChange(toList(event.target.value))}
              />
            </label>
            <p role="alert">{field.state.meta.errors[0]?.message}</p>
          </>
        )}
      </form.Field>

      <form.Field name="points">
        {(field) => (
          <>
            <label>
              {labels.points}
              <input
                inputMode="numeric"
                value={String(field.state.value ?? "")}
                onChange={(event) => {
                  if (isIntegerText(event.target.value)) {
                    field.handleChange(parseOptionalBigInt(event.target.value) as bigint);
                  }
                }}
              />
            </label>
            <p role="alert">{field.state.meta.errors[0]?.message}</p>
          </>
        )}
      </form.Field>

      <form.Field name="contact.case">
        {(field) => (
          <label>
            {labels.contact}
            <select
              value={field.state.value ?? ""}
              onChange={(event) => {
                const next = event.target.value;
                // A new case replaces the whole oneof, so the value of the old case does not stay.
                form.setFieldValue(
                  "contact",
                  next === "phone" || next === "slack"
                    ? { case: next, value: "" }
                    : { case: undefined },
                );
              }}
            >
              <option value="">{labels.contactNone}</option>
              <option value="phone">{labels.contactPhone}</option>
              <option value="slack">{labels.contactSlack}</option>
            </select>
          </label>
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.values.contact?.case}>
        {(contactCase) =>
          contactCase !== undefined && (
            <form.Field name="contact.value">
              {(field) => (
                <>
                  <label>
                    {contactCase === "phone" ? labels.phoneNumber : labels.slackId}
                    <input
                      value={field.state.value ?? ""}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                  </label>
                  <p role="alert">{field.state.meta.errors[0]?.message}</p>
                </>
              )}
            </form.Field>
          )
        }
      </form.Subscribe>

      <form.Field name="agreed">
        {(field) => (
          <>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={field.state.value}
                onChange={(event) => field.handleChange(event.target.checked as true)}
              />
              {labels.agreed}
            </label>
            <p role="alert">{field.state.meta.errors[0]?.message}</p>
          </>
        )}
      </form.Field>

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
