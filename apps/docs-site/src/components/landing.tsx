import { Link } from "fumadocs-core/link";
import { ArrowRightIcon, FeatherIcon, LanguagesIcon, ShieldCheckIcon } from "lucide-react";

const features = [
  {
    title: "Small in the browser",
    description:
      "A generated Valibot schema added 2.6 KB after gzip in our measurement. The protovalidate runtime added 81 KB.",
    href: "/introduction",
    icon: FeatherIcon,
  },
  {
    title: "Messages from your schema library",
    description:
      "The schemas use the standard actions of Valibot and Zod, so their locales and message overrides apply.",
    href: "/messages",
    icon: LanguagesIcon,
  },
  {
    title: "Checked against protovalidate",
    description:
      "The tests run the same values through the generated schemas and through protovalidate, and record each difference.",
    href: "/differences",
    icon: ShieldCheckIcon,
  },
] as const;

const pages = [
  {
    title: "Getting started",
    description: "Add the plugin to buf.gen.yaml and generate a schema.",
    href: "/getting-started",
  },
  {
    title: "Rule mapping",
    description: "Which protovalidate rule becomes which Valibot or Zod check.",
    href: "/rule-mapping",
  },
  {
    title: "react-hook-form",
    description: "Use a generated schema as a resolver, and convert the input values.",
    href: "/react-hook-form",
  },
  {
    title: "Differences from protovalidate",
    description: "The cases where a generated schema and protovalidate disagree.",
    href: "/differences",
  },
] as const;

export function LandingPage() {
  return (
    <div className="flex flex-col gap-16 px-4 pb-16 pt-6 md:gap-24 md:pt-10">
      <section className="flex flex-col items-center text-center">
        <h1 className="max-w-4xl text-4xl font-semibold tracking-tight text-fd-foreground sm:text-5xl">
          Valibot and Zod schemas from protovalidate rules
        </h1>
        <p className="mt-6 max-w-2xl text-base text-fd-muted-foreground sm:text-lg">
          protoc-gen-pvschema-ts is a protoc plugin. It reads the buf.validate rules in your .proto
          files and generates schemas for form validation in a frontend.
        </p>
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
          <Link
            href="/getting-started"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-fd-primary px-6 py-3 text-sm font-medium text-fd-primary-foreground transition-opacity hover:opacity-90"
          >
            Getting started
            <ArrowRightIcon className="size-4" />
          </Link>
          <Link
            href="/introduction"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-fd-border bg-fd-secondary px-6 py-3 text-sm font-medium text-fd-secondary-foreground transition-colors hover:bg-fd-accent"
          >
            Introduction
          </Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {features.map((feature) => (
          <Link
            key={feature.title}
            href={feature.href}
            className="rounded-2xl border bg-fd-card p-6 shadow-sm transition-colors hover:bg-fd-accent"
          >
            <feature.icon className="mb-4 size-5 text-fd-primary" />
            <h2 className="mb-2 text-base font-semibold tracking-tight">{feature.title}</h2>
            <p className="text-sm text-fd-muted-foreground">{feature.description}</p>
          </Link>
        ))}
      </section>

      <section>
        <h2 className="mb-6 text-2xl font-semibold tracking-tight">Documentation</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {pages.map((page) => (
            <Link
              key={page.title}
              href={page.href}
              className="rounded-2xl border bg-fd-card px-5 py-4 transition-colors hover:bg-fd-accent"
            >
              <h3 className="font-semibold tracking-tight">{page.title}</h3>
              <p className="mt-1 text-sm text-fd-muted-foreground">{page.description}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
