import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty } from "@/components/plancia/page-shell";
import { ItemId, StatusBadge } from "@/components/plancia/status";
import type { StatusKind } from "@/lib/conventions";
import type { Workspace } from "@/lib/data";
import { dict, type Lang } from "@/lib/i18n";
import { previewActive } from "@/lib/preview";
import { githubStore, serviceClient } from "@/lib/supabase-service";
import { daysAgo } from "@/lib/view";
import { askGitHub, waiting, type Checks, type RepoAnswer, type WaitingEntry } from "@/lib/waiting";

const SHOWN = 12;
const KIND: Record<Checks, StatusKind> = { passed: "done", failed: "blocked", running: "inProgress", none: "todo" };

/** What waits for a yes on GitHub: the merge stays there, this card only takes you to it. */
export async function Waiting({ workspaces, admin, lang }: { workspaces: Workspace[]; admin: boolean; lang: Lang }) {
  // The local preview has no network and no keys.
  if (previewActive()) return null;
  let answers: RepoAnswer[];
  try {
    const app = await githubStore(serviceClient()).app();
    if (!app) return null;
    answers = await askGitHub(app, workspaces);
  } catch (e) {
    console.error(`waiting: ${e instanceof Error ? e.message : e}`);
    return null;
  }
  return <WaitingCard answers={answers} admin={admin} lang={lang} />;
}

export function WaitingCard({ answers, admin, lang }: { answers: RepoAnswer[]; admin: boolean; lang: Lang }) {
  const w = dict(lang).waiting;
  const entries = waiting(answers);
  const names = (list: RepoAnswer[]) => list.map((a) => a.ws.name).join(", ");
  const noPermission = answers.filter((a) => a.state === "permission");
  const silent = answers.filter((a) => a.state === null);
  // Nothing to say to who cannot fix it.
  if (!entries.length && !admin && noPermission.length + silent.length === answers.length) return null;
  return (
    <Card className="min-w-0 content-start">
      <CardHeader>
        <CardTitle>{w.title}</CardTitle>
        <CardDescription>{w.note}</CardDescription>
      </CardHeader>
      <CardContent>
        {entries.length ? (
          <ul className="grid grid-cols-1">{entries.slice(0, SHOWN).map((e) => <Row key={e.kind === "branch" ? `${e.ws.id}|branch` : e.pull.url} e={e} lang={lang} />)}</ul>
        ) : (
          noPermission.length + silent.length < answers.length && <Empty>{w.nothing}</Empty>
        )}
        {entries.length > SHOWN && <p className="mt-3 text-xs text-muted-foreground">{w.more(entries.length - SHOWN)}</p>}
        {admin && noPermission.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{w.permission(names(noPermission))}</p>}
        {silent.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{w.silent(names(silent))}</p>}
      </CardContent>
    </Card>
  );
}

function Row({ e, lang }: { e: WaitingEntry; lang: Lang }) {
  const w = dict(lang).waiting;
  const pull = e.kind === "pull" ? e.pull : null;
  const checks: Checks = pull?.checks ?? "failed";
  return (
    <li>
      <a href={pull?.url ?? (e.kind === "branch" ? e.url : "#")} target="_blank" rel="noreferrer" className="-mx-2 flex min-w-0 items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent/60">
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1.5">
            {pull && <ItemId id={`#${pull.number}`} />}
            <span className="truncate text-sm">{pull ? pull.title : w.redBranch(e.ws.branch)}</span>
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {e.ws.name}
            {pull && ` · ${w.into(pull.base)} · ${daysAgo(new Date(pull.createdAt), new Date(), lang)}`}
          </span>
        </span>
        <StatusBadge status={w.checks[checks]} kind={KIND[checks]} />
      </a>
    </li>
  );
}
