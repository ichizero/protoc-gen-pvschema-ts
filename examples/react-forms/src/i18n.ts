import "@valibot/i18n/ja";
import * as v from "valibot";
import * as z from "zod/mini";

export const langs = ["en", "ja"] as const;

export type Lang = (typeof langs)[number];

const en = {
  formLibrary: "Form library",
  language: "Language",
  name: "Name",
  email: "Email",
  age: "Age (optional)",
  role: "Role",
  roleUnset: "Select a role",
  roleAdmin: "Admin",
  roleMember: "Member",
  tags: "Tags (comma-separated, up to 3)",
  points: "Points (int64)",
  contact: "Contact (oneof)",
  contactNone: "None",
  contactPhone: "Phone",
  contactSlack: "Slack",
  phoneNumber: "Phone number",
  slackId: "Slack ID",
  agreed: "I agree to the terms",
  submit: "Submit",
};

const ja: typeof en = {
  formLibrary: "form library",
  language: "言語",
  name: "名前",
  email: "メールアドレス",
  age: "年齢 (任意)",
  role: "権限",
  roleUnset: "選択してください",
  roleAdmin: "管理者",
  roleMember: "メンバー",
  tags: "タグ (カンマ区切り、3 個まで)",
  points: "ポイント (int64)",
  contact: "連絡先 (oneof)",
  contactNone: "なし",
  contactPhone: "電話",
  contactSlack: "Slack",
  phoneNumber: "電話番号",
  slackId: "Slack ID",
  agreed: "利用規約に同意する",
  submit: "送信",
};

export type Labels = typeof en;

export const labels: Record<Lang, Labels> = { en, ja };

const zodLocales = { en: z.locales.en, ja: z.locales.ja };

// A message for one kind of issue replaces the default of the library for that language.
v.setSpecificMessage(v.rfcEmail, "Enter an email address", "en");
v.setSpecificMessage(v.rfcEmail, "メールアドレスの形式で入力してください", "ja");

/**
 * The generated schemas carry no messages. Each library supplies them, so switching the language
 * of the library switches every validation message.
 */
export function applyLang(lang: Lang): void {
  v.setGlobalConfig({ lang });
  z.config(zodLocales[lang]());
}
