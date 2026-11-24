import Link from "next/link";
import type { Commit } from "@plancia/core";
import type { DocumentSummary } from "@/lib/data";
import { hrefDocument } from "@/lib/paths";
import { TIME_ZONE } from "@/lib/view";
import { Empty } from "./page-shell";

/** When, briefly: "14:32" today, "yesterday 18:40", otherwise "11 Nov". */
function when(date: Date, now: Date): string {
  const day = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: TIME_ZONE });
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE });
  if (day(date) === day(now)) return time;
  if (day(date) === day(new Date(now.getTime() - 86_400_000))) return `yesterday ${time}`;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: TIME_ZONE });
}

/** Commits as a sequence: time, author, message, documents touched (the indexed ones, as links). */
export function ChangeList({ ws, commits, documents }: { ws: string; commits: Commit[]; documents: DocumentSummary[] }) {
  if (commits.length === 0) return <Empty>No commits in the last 30 days, or the index has not received them yet.</Empty>;
  const byPath = new Map(documents.map((d) => [d.path, d]));
  const now = new Date();
  return (
    <ol className="grid grid-cols-1">
      {commits.map((c) => {
        const touched = c.files.map((f) => byPath.get(f)).filter((d): d is DocumentSummary => Boolean(d));
        const others = c.files.length - touched.length;
        return (
          <li key={c.sha} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 border-b py-2.5 last:border-b-0">
            <span className="pt-0.5 font-mono text-[0.7rem] text-muted-foreground tabular-nums">{when(new Date(c.date), now)}</span>
            <div className="grid min-w-0 grid-cols-1 gap-1">
              <p className="text-sm">
                <span className="font-medium">{c.author}</span>
                <span className="text-muted-foreground"> · </span>
                <span className="break-words">{c.message}</span>
              </p>
              {(touched.length > 0 || others > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {touched.slice(0, 4).map((d) => (
                    <Link key={d.path} href={hrefDocument(ws, d.path)} className="max-w-56 truncate rounded-sm border px-1.5 py-px font-mono text-[0.68rem] text-muted-foreground hover:border-primary/40 hover:text-primary" title={d.path}>
                      {d.path}
                    </Link>
                  ))}
                  {touched.length > 4 && <span className="font-mono text-[0.68rem] text-muted-foreground">+{touched.length - 4}</span>}
                  {others > 0 && <span className="font-mono text-[0.68rem] text-muted-foreground">{others} {others === 1 ? "file outside the index" : "files outside the index"}</span>}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** How many files touched per area: "business 8 · product 3". */
export function byArea(commits: Commit[], documents: DocumentSummary[]): [string, number][] {
  const area = new Map(documents.map((d) => [d.path, d.area ?? "other"]));
  const count = new Map<string, number>();
  for (const c of commits) for (const f of new Set(c.files)) if (area.has(f)) count.set(area.get(f)!, (count.get(area.get(f)!) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]);
}
