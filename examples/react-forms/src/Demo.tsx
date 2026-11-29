"use client";

import { valibotResolver } from "@hookform/resolvers/valibot";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import "./demo.css";
import { FormischForm } from "./forms/FormischForm";
import { ReactHookForm } from "./forms/ReactHookForm";
import { TanStackForm } from "./forms/TanStackForm";
import { CreateUserRequestValibotSchema } from "./gen/example/v1/user_valibot";
import { CreateUserRequestZodSchema } from "./gen/example/v1/user_zod";
import { applyLang, labels, type Lang, langs } from "./i18n";

const libraries = ["react-hook-form", "TanStack Form", "Formisch"] as const;

type Library = (typeof libraries)[number];

const valibotResolverForForm = valibotResolver(CreateUserRequestValibotSchema);
const zodResolverForForm = zodResolver(CreateUserRequestZodSchema);

const defaultLang: Lang = "en";
applyLang(defaultLang);

export function Demo() {
  const [lang, setLang] = useState<Lang>(defaultLang);
  const [library, setLibrary] = useState<Library>("react-hook-form");
  const text = labels[lang];
  const shared = { lang, labels: text };

  // Switch the libraries before the render, so the forms validate again in the new language.
  const changeLang = (next: Lang) => {
    applyLang(next);
    setLang(next);
  };

  return (
    <div className="pvschema-demo" lang={lang}>
      <div className="controls">
        <label>
          {text.formLibrary}
          <select value={library} onChange={(event) => setLibrary(event.target.value as Library)}>
            {libraries.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label>
          {text.language}
          <select value={lang} onChange={(event) => changeLang(event.target.value as Lang)}>
            {langs.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="forms" key={library}>
        {library === "react-hook-form" && (
          <>
            <ReactHookForm title="Valibot" {...shared} resolver={valibotResolverForForm} />
            <ReactHookForm title="Zod" {...shared} resolver={zodResolverForForm} />
          </>
        )}
        {library === "TanStack Form" && (
          <>
            <TanStackForm title="Valibot" {...shared} schema={CreateUserRequestValibotSchema} />
            <TanStackForm title="Zod" {...shared} schema={CreateUserRequestZodSchema} />
          </>
        )}
        {library === "Formisch" && <FormischForm title="Valibot" {...shared} />}
      </div>
    </div>
  );
}
