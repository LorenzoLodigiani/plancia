// The site: the landing (public/index.html, served as it is), the user documentation at /docs rendered
// from the repo's guide/ folder, and the changelog derived from the git history.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import { unified } from "@astrojs/markdown-remark";
import { guideLinks, guideSlug, rawMarkdown } from "./src/guide.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const guide = path.resolve(here, "../guide");

/** The guide's Markdown, raw, next to each page (/docs/schema.md), for agents. */
const rawGuide = {
  name: "plancia-raw-guide",
  hooks: {
    "astro:build:done": ({ dir }) => {
      const out = path.join(fileURLToPath(dir), "docs");
      mkdirSync(out, { recursive: true });
      for (const f of readdirSync(guide).filter((f) => f.endsWith(".md"))) {
        const slug = guideSlug(f);
        const text = readFileSync(path.join(guide, f), "utf8");
        writeFileSync(path.join(out, slug === "" ? "index.md" : `${slug}.md`), rawMarkdown(guide, path.join(guide, f), text));
      }
    },
  },
};

export default defineConfig({
  site: "https://plancia.xyz",
  trailingSlash: "ignore",
  markdown: { processor: unified({ remarkPlugins: [guideLinks(guide)] }) },
  integrations: [
    starlight({
      title: "plancia",
      description: "One shared memory for every agent on your team.",
      logo: { light: "./src/assets/mark-light.svg", dark: "./src/assets/mark-dark.svg", alt: "Plancia" },
      favicon: "/favicon.svg",
      social: [{ icon: "github", label: "GitHub", href: "https://github.com/LorenzoLodigiani/plancia" }],
      editLink: { baseUrl: "https://github.com/LorenzoLodigiani/plancia/edit/main/guide/" },
      customCss: ["./src/styles/theme.css"],
      // The landing's bar on every page: Docs, Changelog, GitHub, theme, "Set it up".
      components: { Header: "./src/components/Header.astro" },
      head: [
        { tag: "link", attrs: { rel: "preconnect", href: "https://fonts.googleapis.com" } },
        { tag: "link", attrs: { rel: "preconnect", href: "https://fonts.gstatic.com", crossorigin: "" } },
        { tag: "link", attrs: { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" } },
        // Visits, no cookies; only on the real domain, not on previews.
        { tag: "script", attrs: { defer: true, src: "https://cloud.umami.is/script.js", "data-website-id": "ebc4776c-6d16-4006-bf0f-46c3116c3562", "data-domains": "plancia.xyz,www.plancia.xyz" } },
      ],
      sidebar: [
        {
          label: "Documentation",
          // Listed by slug: autogenerate only knows src/content/docs, and the guide lives at the repo's top level.
          items: ["docs", "docs/getting-started", "docs/schema", "docs/commands", "docs/where-it-runs", "docs/self-hosting"],
        },
        {
          label: "The Claude Code plugin",
          items: ["docs/plugin", "docs/hooks", "docs/skill-setup", "docs/skill-today", "docs/skill-log", "docs/skill-close", "docs/skill-check", "docs/skill-source", "docs/skill-worktree"],
        },
        { label: "Experimental", items: ["docs/mirrors", "docs/publish"] },
        // Also in the header, which Starlight hides on small screens: here it stays reachable from the menu.
        { label: "Changelog", link: "/changelog/" },
      ],
      credits: false,
    }),
    rawGuide,
  ],
});
