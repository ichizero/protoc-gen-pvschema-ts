import { HomeLayout } from "fumadocs-ui/layouts/home";
import { createPress } from "fumapress";
import { docs } from "./.source/server";
import { LandingPage } from "./src/components/landing";

const app = createPress({ docs: docs.toFumadocsSource() }, { mode: "force-static" });

export default app.config({
  site: {
    name: "protoc-gen-pvschema-ts",
    baseUrl: import.meta.env.DEV
      ? "http://localhost:3000"
      : "https://ichizero.github.io/protoc-gen-pvschema-ts",
    git: {
      user: "ichizero",
      repo: "protoc-gen-pvschema-ts",
      branch: "main",
    },
  },
  ui: {
    layoutProps: {
      nav: {
        title: "protoc-gen-pvschema-ts",
      },
      githubUrl: "https://github.com/ichizero/protoc-gen-pvschema-ts",
      links: [
        {
          text: "Docs",
          url: "/introduction",
          on: "nav",
        },
      ],
    },
    renderPage(props) {
      if (props.type === "docs" && props.slugs.length === 0) {
        const { nav, githubUrl, links, themeSwitch, searchToggle, slots } = props.layoutProps;

        return (
          <HomeLayout
            nav={nav}
            githubUrl={githubUrl}
            links={links}
            themeSwitch={themeSwitch}
            searchToggle={searchToggle}
            slots={slots}
          >
            <div data-landing="">
              <LandingPage />
            </div>
          </HomeLayout>
        );
      }

      return props.renderDefault({ layout: "glass" });
    },
  },
});
