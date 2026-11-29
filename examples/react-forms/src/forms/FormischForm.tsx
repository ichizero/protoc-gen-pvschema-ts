import { Field, Form, getInput, setInput, useForm, validate } from "@formisch/react";
import { useEffect, useState } from "react";
import { Role } from "../gen/example/v1/user_pb";
import { CreateUserRequestValidationSchema } from "../gen/valibot/example/v1/user_pvschema";
import { isIntegerText, parseOptionalBigInt, parseOptionalInt, toList } from "../inputs";
import { type FormProps, toRequestJson } from "./shared";

/** Formisch builds the form from a Valibot schema, so it takes the generated schema as it is. */
export function FormischForm({ title, lang, labels }: FormProps) {
  const [request, setRequest] = useState<string>();
  const form = useForm({
    schema: CreateUserRequestValidationSchema,
    initialInput: { name: "", email: "", tags: [], points: 0n, contact: { case: undefined } },
  });

  const contactCase = getInput(form, { path: ["contact", "case"] });

  // The messages come from the library at validation time, so a new language needs a new validation.
  useEffect(() => {
    if (form.isSubmitted) {
      void validate(form);
    }
  }, [lang, form]);

  return (
    <Form of={form} aria-label={title} onSubmit={(output) => setRequest(toRequestJson(output))}>
      <h2>{title}</h2>

      <Field of={form} path={["name"]}>
        {(field) => (
          <>
            <label>
              {labels.name}
              <input {...field.props} value={field.input ?? ""} />
            </label>
            <p role="alert">{field.errors?.[0]}</p>
          </>
        )}
      </Field>

      <Field of={form} path={["email"]}>
        {(field) => (
          <>
            <label>
              {labels.email}
              <input {...field.props} value={field.input ?? ""} />
            </label>
            <p role="alert">{field.errors?.[0]}</p>
          </>
        )}
      </Field>

      <Field of={form} path={["age"]}>
        {(field) => (
          <>
            <label>
              {labels.age}
              <input
                inputMode="numeric"
                value={field.input ?? ""}
                onChange={(event) => {
                  if (isIntegerText(event.target.value)) {
                    field.onChange(parseOptionalInt(event.target.value));
                  }
                }}
              />
            </label>
            <p role="alert">{field.errors?.[0]}</p>
          </>
        )}
      </Field>

      <Field of={form} path={["role"]}>
        {(field) => (
          <>
            <label>
              {labels.role}
              <select
                value={field.input ?? Role.UNSPECIFIED}
                onChange={(event) => field.onChange(Number(event.target.value) as 1 | 2)}
              >
                <option value={Role.UNSPECIFIED}>{labels.roleUnset}</option>
                <option value={Role.ADMIN}>{labels.roleAdmin}</option>
                <option value={Role.MEMBER}>{labels.roleMember}</option>
              </select>
            </label>
            <p role="alert">{field.errors?.[0]}</p>
          </>
        )}
      </Field>

      <Field of={form} path={["tags"]}>
        {(field) => (
          <>
            <label>
              {labels.tags}
              <input
                value={(field.input ?? []).join(",")}
                onChange={(event) => field.onChange(toList(event.target.value))}
              />
            </label>
            <p role="alert">{field.errors?.[0]}</p>
          </>
        )}
      </Field>

      <Field of={form} path={["points"]}>
        {(field) => (
          <>
            <label>
              {labels.points}
              <input
                inputMode="numeric"
                value={String(field.input ?? "")}
                onChange={(event) => {
                  if (isIntegerText(event.target.value)) {
                    field.onChange(parseOptionalBigInt(event.target.value));
                  }
                }}
              />
            </label>
            <p role="alert">{field.errors?.[0]}</p>
          </>
        )}
      </Field>

      <Field of={form} path={["contact", "case"]}>
        {(field) => (
          <label>
            {labels.contact}
            <select
              value={field.input ?? ""}
              onChange={(event) => {
                const next = event.target.value;
                // A new case replaces the whole oneof, so the value of the old case does not stay.
                setInput(form, {
                  path: ["contact"],
                  input:
                    next === "phone" || next === "slack"
                      ? { case: next, value: "" }
                      : { case: undefined },
                });
              }}
            >
              <option value="">{labels.contactNone}</option>
              <option value="phone">{labels.contactPhone}</option>
              <option value="slack">{labels.contactSlack}</option>
            </select>
          </label>
        )}
      </Field>
      <Field of={form} path={["contact", "value"]}>
        {(field) => (
          <>
            {contactCase !== undefined && (
              <label>
                {contactCase === "phone" ? labels.phoneNumber : labels.slackId}
                <input {...field.props} value={field.input ?? ""} />
              </label>
            )}
            <p role="alert">{field.errors?.[0]}</p>
          </>
        )}
      </Field>

      <Field of={form} path={["agreed"]}>
        {(field) => (
          <>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={field.input ?? false}
                onChange={(event) => field.onChange(event.target.checked as true)}
              />
              {labels.agreed}
            </label>
            <p role="alert">{field.errors?.[0]}</p>
          </>
        )}
      </Field>

      <button type="submit">{labels.submit}</button>

      {request !== undefined && (
        <>
          <h3>CreateUserRequest</h3>
          <pre>{request}</pre>
        </>
      )}
    </Form>
  );
}
