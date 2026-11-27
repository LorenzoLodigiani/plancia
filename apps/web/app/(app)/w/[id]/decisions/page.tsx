import Link from "next/link";
import type { Item } from "@plancia/core";
import { CircleDot, History, Quote, Scale } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DecisionRow } from "@/components/plancia/decision-row";
import { Empty, Figure, PageHeader } from "@/components/plancia/page-shell";
import { field, isOpen, roleOf } from "@/lib/conventions";
import { dataSource, rolesOf } from "@/lib/data";
import { plainTitle, supersessions, withoutIdPrefix } from "@/lib/work";
import { hrefItem } from "@/lib/paths";
import { countCitations } from "@/lib/view";

export const metadata = { title: "Decisions · Plancia" };

const isoDate = (o: Item) => {
  const v = field(o.fields, "date", "data");
  return typeof v === "string" ? (/\d{4}-\d{2}-\d{2}/.exec(v)?.[0] ?? "") : "";
};

/** The most recent first: by date if there is one, otherwise the file order reversed. */
function newestFirst(a: Item, b: Item): number {
  return isoDate(b).localeCompare(isoDate(a)) || b.line - a.line;
}

export default async function Decisions({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const src = await dataSource();
  const [items, relations, roles] = await Promise.all([src.items(id), src.relations(id), rolesOf(id)]);

  const decisions = items.filter((o) => roleOf(o.type, roles) === "decision");
  const byKey = new Map(items.map((o) => [o.key, o]));
  const citations = countCitations(relations);
  const { supersededBy, supersedes } = supersessions(relations);

  const superseded = decisions.filter((d) => supersededBy.has(d.key)).sort(newestFirst);
  const current = decisions.filter((d) => !supersededBy.has(d.key));
  const open = current.filter((d) => isOpen(d));
  const taken = current.filter((d) => !isOpen(d)).sort(newestFirst);
  // The open ones in file order: it usually is the order of urgency.
  open.sort((a, b) => a.line - b.line);

  const mostCited = [...current].sort((a, b) => (citations.get(b.key) ?? 0) - (citations.get(a.key) ?? 0))[0];

  const row = (d: Item) => (
    <DecisionRow
      key={d.key}
      ws={id}
      decision={d}
      citations={citations.get(d.key) ?? 0}
      supersededBy={supersededBy.has(d.key) ? byKey.get(supersededBy.get(d.key)!) : undefined}
      supersedes={(supersedes.get(d.key) ?? []).map((k) => byKey.get(k)).filter((x): x is Item => Boolean(x))}
    />
  );

  if (decisions.length === 0) {
    return (
      <>
        <PageHeader title="Decisions" />
        <Empty>This project&apos;s schema has no &quot;decision&quot; type (or one with <code>role: decision</code>), or the register is empty.</Empty>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Decisions" description="Open and taken, with how many sources cite them: the more a decision is cited, the more there is to review if it changes." />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <Figure label="To decide" value={open.length} icon={CircleDot} tone="amber" note={open.length === 1 ? "open decision" : "open decisions"} />
        <Figure label="Taken" value={taken.length} icon={Scale} tone="green" note={superseded.length ? `${superseded.length} superseded by more recent decisions` : "none superseded"} />
        {mostCited && (
          <Link href={hrefItem(id, mostCited.key)} className="col-span-2 min-w-0 rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:col-span-1">
            <Figure
              label="Most cited"
              value={mostCited.id ?? `${citations.get(mostCited.key) ?? 0}×`}
              icon={Quote}
              highlight
              note={
                <span className="line-clamp-1">
                  {citations.get(mostCited.key) ?? 0} sources · {withoutIdPrefix(plainTitle(mostCited.title), mostCited.id)}
                </span>
              }
            />
          </Link>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Open</CardTitle>
          <CardDescription>In the order of the register.</CardDescription>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {open.length ? <ul className="grid grid-cols-1 divide-y divide-border/60">{open.map(row)}</ul> : <Empty>No open decisions.</Empty>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Taken</CardTitle>
          <CardDescription>The most recent first.</CardDescription>
        </CardHeader>
        <CardContent className="px-2 sm:px-3">
          {taken.length ? <ul className="grid grid-cols-1 divide-y divide-border/60">{taken.map(row)}</ul> : <Empty>No decisions taken.</Empty>}
        </CardContent>
      </Card>

      {superseded.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="size-4 text-muted-foreground" aria-hidden /> Superseded
            </CardTitle>
            <CardDescription>Earlier versions of decisions that were reopened or changed. They stay for the history.</CardDescription>
          </CardHeader>
          <CardContent className="px-2 sm:px-3">
            <ul className="grid grid-cols-1 divide-y divide-border/60">{superseded.map(row)}</ul>
          </CardContent>
        </Card>
      )}
    </>
  );
}
