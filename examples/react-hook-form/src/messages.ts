import "@valibot/i18n/ja";
import * as v from "valibot";
import * as z from "zod/mini";

// The generated schemas carry no messages. Each library supplies them, so its own locale applies.
v.setGlobalConfig({ lang: "ja" });
z.config(z.locales.ja());

// A message for one kind of issue replaces the locale default.
v.setSpecificMessage(v.email, "メールアドレスの形式で入力してください", "ja");
