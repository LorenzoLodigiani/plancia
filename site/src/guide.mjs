// The guide is Markdown readable on GitHub as it is (D29): its links point to files (schema.md,
// ../apps/web). On the site they become pages (/docs/schema/) and links to the repo on GitHub.
import path from "node:path";

const REPO = "https://github.com/LorenzoLodigiani/plancia";

/** guide/README.md is /docs, guide/self-hosting.md is /docs/self-hosting. */
export function guideSlug(file) {
  const name = path.basename(file).replace(/\.md$/i, "");
  return name.toLowerCase() === "readme" ? "" : name.toLowerCase();
}

/** The id of a page of the guide in the docs collection, which is also its address. */
export function guideId(file) {
  const slug = guideSlug(file);
  return slug ? `docs/${slug}` : "docs";
}

/** Where a relative link written in a file of the guide leads on the site. */
export function siteUrl(guideDir, fromFile, url) {
  if (/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(url)) return url;
  const [target, hash = ""] = url.split("#");
  const abs = path.resolve(path.dirname(fromFile), target);
  const anchor = hash ? `#${hash}` : "";
  if (path.dirname(abs) === guideDir && /\.md$/i.test(abs)) {
    const slug = guideSlug(abs);
    return `/docs/${slug ? `${slug}/` : ""}${anchor}`;
  }
  const rel = path.relative(path.dirname(guideDir), abs).split(path.sep).join("/");
  if (rel.startsWith("..")) return url;
  return `${REPO}/${path.extname(rel) ? "blob" : "tree"}/main/${rel}${anchor}`;
}

/** A remark plugin: rewrites the relative links of the guide's files. */
export function guideLinks(guideDir) {
  return () => (tree, file) => {
    const from = file.path ?? file.history?.[0];
    if (!from || path.dirname(path.resolve(from)) !== guideDir) return;
    const walk = (node) => {
      if ((node.type === "link" || node.type === "definition") && typeof node.url === "string") {
        node.url = siteUrl(guideDir, path.resolve(from), node.url);
      }
      for (const child of node.children ?? []) walk(child);
    };
    walk(tree);
  };
}

/**
 * The raw Markdown of a guide page, served at /docs/<page>.md for agents: links to other pages stay
 * Markdown files next to it (README.md is index.md), links to the rest of the repo go to GitHub.
 */
export function rawMarkdown(guideDir, fromFile, text) {
  const rewrite = (url) => {
    const site = siteUrl(guideDir, fromFile, url);
    if (site === url || !site.startsWith("/docs/")) return site;
    const [target, hash = ""] = url.split("#");
    const slug = guideSlug(target);
    return `${slug || "index"}.md${hash ? `#${hash}` : ""}`;
  };
  return text
    .replace(/\]\(([^)\s]+)\)/g, (_, url) => `](${rewrite(url)})`)
    .replace(/^(\[[^\]]+\]:\s*)(\S+)/gm, (_, head, url) => `${head}${rewrite(url)}`);
}
