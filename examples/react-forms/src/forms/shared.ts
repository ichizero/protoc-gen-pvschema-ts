import { create, type MessageInitShape, toJsonString } from "@bufbuild/protobuf";
import { CreateUserRequestSchema } from "../gen/example/v1/user_pb";
import type { CreateUserRequestInput } from "../gen/valibot/example/v1/user_pvschema";
import type { Labels, Lang } from "../i18n";

/** What a form holds. The Valibot and the Zod schema accept the same input. */
export type FormInput = CreateUserRequestInput;

/** A validated value is the init shape of the message, so `create()` accepts it. */
export type FormOutput = MessageInitShape<typeof CreateUserRequestSchema>;

export type FormProps = {
  title: string;
  lang: Lang;
  labels: Labels;
};

export function toRequestJson(values: FormOutput): string {
  const message = create(CreateUserRequestSchema, values);
  return toJsonString(CreateUserRequestSchema, message, { prettySpaces: 2 });
}
