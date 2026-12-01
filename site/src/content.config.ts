import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { docsSchema } from "@astrojs/starlight/schema";
import { guideId } from "./guide.mjs";

// The documentation is the repo's guide/ folder, Markdown readable on GitHub as it is (D29).
export const collections = {
  docs: defineCollection({
    loader: glob({ base: "../guide", pattern: "*.md", generateId: ({ entry }) => guideId(entry) }),
    schema: docsSchema(),
  }),
};
