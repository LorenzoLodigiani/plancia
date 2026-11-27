import Link from "next/link";
import { labelsOf } from "@/lib/data";
import { getText } from "@/lib/lang";
import { hrefKey } from "@/lib/paths";
import type { Group, Node } from "@/lib/view";
import { ItemId, StatusBadge } from "./status";
import { TypeIcon, typeName } from "./type-icon";
import { Empty } from "./page-shell";

/** A node of the index as a clickable row: type icon, ID, title, status. */
export function NodeRow({ ws, node, right }: { ws: string; node: Node; right?: React.ReactNode }) {
  return (
    <Link href={hrefKey(ws, node.key)} className="group flex min-w-0 items-center gap-2.5 rounded-sm px-2 py-1.5 -mx-2 hover:bg-accent">
      <TypeIcon type={node.type} size="sm" />
      <ItemId id={node.type === "id" ? null : node.id} />
      <span className="min-w-0 flex-1 truncate text-sm group-hover:text-accent-foreground">{node.title}</span>
      {node.status && <StatusBadge status={node.status} kind={node.kind} className="hidden sm:inline-flex" />}
      {right}
    </Link>
  );
}

/** Relations grouped by the type of what points (or is pointed to), with the number of occurrences. */
export async function GroupList({ ws, groups, empty }: { ws: string; groups: Group[]; empty: string }) {
  if (groups.length === 0) return <Empty>{empty}</Empty>;
  const [labels, { lang }] = await Promise.all([labelsOf(ws), getText()]);
  return (
    <div className="grid grid-cols-1 gap-5">
      {groups.map((g) => (
        <section key={g.type}>
          <h3 className="mb-1.5 flex items-center gap-2 font-mono text-[0.68rem] tracking-wider text-muted-foreground uppercase">
            {typeName(g.type, true, labels, lang)} <span className="tabular-nums">{g.entries.length}</span>
          </h3>
          <ul className="grid grid-cols-1">
            {g.entries.map(({ node, relations }) => (
              <li key={node.key}>
                <NodeRow ws={ws} node={node} right={relations.length > 1 ? <span className="shrink-0 text-xs text-muted-foreground tabular-nums">×{relations.length}</span> : null} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
