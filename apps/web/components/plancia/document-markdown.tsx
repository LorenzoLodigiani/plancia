import Link from "next/link";
import type { ComponentProps } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { rewriteLink, withWikilinks } from "@/lib/documents";
import { getText } from "@/lib/lang";

/**
 * A document of the repo, rendered read-only. Links to other indexed documents stay inside Plancia;
 * links to files that are not indexed become text; external ones open a new tab. Wikilinks (`[[Note]]`) are links too.
 */
export async function DocumentMarkdown({ ws, path, text, indexed }: { ws: string; path: string; text: string; indexed: Set<string> }) {
  const { t } = await getText();
  const components: Components = {
    a({ href = "", children, node: _n, ...rest }) {
      const l = rewriteLink(ws, path, href, indexed);
      if (l.kind === "internal") return <Link href={l.href}>{children}</Link>;
      if (l.kind === "anchor") return <a href={l.href}>{children}</a>;
      if (l.kind === "external")
        return (
          <a href={l.href} target="_blank" rel="noreferrer" {...rest}>
            {children}
          </a>
        );
      return (
        <span className="text-foreground/80 underline decoration-dotted decoration-muted-foreground/60 underline-offset-2" title={t.documents.notIndexed(l.target)}>
          {children}
        </span>
      );
    },
    table({ node: _n, ...props }: ComponentProps<"table"> & { node?: unknown }) {
      return (
        <div className="not-prose my-5 overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[32rem] border-collapse text-sm [&_td]:min-w-28 [&_th]:min-w-28 [&_td]:border-t [&_td]:px-3 [&_td]:py-2 [&_td]:align-top [&_th]:bg-muted/60 [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-medium [&_th]:text-muted-foreground [&_a]:text-primary [&_a]:underline-offset-2 hover:[&_a]:underline [&_code]:font-mono [&_code]:text-[0.8em]" {...props} />
        </div>
      );
    },
    img({ alt }) {
      // Plancia does not serve the repo's images: their alternative text is shown.
      return <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">{t.documents.image(alt ?? "")}</span>;
    },
  };

  return (
    <div
      className="prose prose-zinc max-w-none text-[0.95rem] [&>h1:first-child]:hidden [&>h1:first-child+*]:mt-0 [&>h1:first-child+*>*:first-child]:mt-0 [&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none [&_li.task-list-item]:list-none [&_li.task-list-item]:pl-0 [&_input[type=checkbox]]:mr-2 [&_input[type=checkbox]]:accent-primary prose-headings:scroll-mt-20 prose-headings:font-semibold prose-headings:tracking-tight prose-h1:text-2xl prose-h2:mt-10 prose-h2:text-xl prose-h3:text-base prose-a:font-normal prose-a:text-primary prose-a:no-underline hover:prose-a:underline prose-blockquote:border-l-primary/40 prose-blockquote:font-normal prose-blockquote:not-italic prose-blockquote:text-muted-foreground prose-code:rounded prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:font-mono prose-code:text-[0.85em] prose-code:font-normal prose-code:before:content-none prose-code:after:content-none prose-pre:bg-zinc-950 prose-pre:font-mono prose-li:my-0.5 prose-hr:my-8"
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSlug]} components={components}>
        {withWikilinks(text, path, indexed)}
      </ReactMarkdown>
    </div>
  );
}
