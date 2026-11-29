"use client";

import { valibotResolver } from "@hookform/resolvers/valibot";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { CreateUserRequestValibotSchema } from "./gen/example/v1/user_valibot";
import { CreateUserRequestZodSchema } from "./gen/example/v1/user_zod";
import "./demo.css";
import { applyLang, labels, type Lang, langs } from "./i18n";
import { UserForm } from "./UserForm";

const valibot = valibotResolver(CreateUserRequestValibotSchema);
const zod = zodResolver(CreateUserRequestZodSchema);

const defaultLang: Lang = "en";
applyLang(defaultLang);

export function Demo() {
  const [lang, setLang] = useState<Lang>(defaultLang);
  const text = labels[lang];

  // Switch the libraries before the render, so the forms validate again in the new language.
  const changeLang = (next: Lang) => {
    applyLang(next);
    setLang(next);
  };

  return (
    <div className="pvschema-demo" lang={lang}>
      <label className="language">
        {text.language}
        <select value={lang} onChange={(event) => changeLang(event.target.value as Lang)}>
          {langs.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <div className="forms">
        <UserForm title="Valibot" lang={lang} labels={text} resolver={valibot} />
        <UserForm title="Zod" lang={lang} labels={text} resolver={zod} />
      </div>
    </div>
  );
}
