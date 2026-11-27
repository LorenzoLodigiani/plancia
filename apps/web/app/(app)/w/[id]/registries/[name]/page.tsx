import Link from "next/link";
import { notFound } from "next/navigation";
import { Search, X } from "lucide-react";
import { FilterRow } from "@/components/plancia/work-filters";
import { Empty, PageHeader } from "@/components/plancia/page-shell";
import { StatusBadge } from "@/components/plancia/status";
import { TypeIcon, typeName } from "@/components/plancia/type-icon";
import { dataSource, latestOf, type Labels } from "@/lib/data";
import type { Lang } from "@/lib/i18n";
import { getText } from "@/lib/lang";
import { plainTitle } from "@/lib/work";
import { hrefItem } from "@/lib/paths";
import { fieldOf, filterRegistry, registriesOf, registryColumns, registryFilters, registryItems, registryLinks, type RegistryLinks } from "@/lib/registry";

type Query = Record<string, string | string[] | undefined>;

export async function generateMetadata({ params }: { params: Promise<{ id: string; name: string }> }) {
  const { id, name } = await params;
  const r = registriesOf((await latestOf(id))?.views ?? []).find((x) => x.slug === name);
  const { t } = await getText();
  return { title: `${r?.view.name ?? t.titles.registry} · Plancia` };
}

/** "next_step" → "Next step". */
const label = (k: string) => {
  const s = k.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const cell = (v: unknown) => (v === undefined || v === null ? "" : plainTitle(Array.isArray(v) ? v.join(", ") : String(v)));

export default async function Registry({ params, searchParams }: { params: Promise<{ id: string; name: string }>; searchParams: Promise<Query> }) {
  const { id, name } = await params;
  const query = await searchParams;
  const { t: text, lang } = await getText();
  const t = text.registry;
  const src = await dataSource();
  const [latest, items, relations] = await Promise.all([latestOf(id), src.items(id), src.relations(id)]);
  const registries = registriesOf(latest?.views ?? []);
  const registry = registries.find((r) => r.slug === name);
  if (!registry) notFound();
  const { view } = registry;
  const labels = latest?.labels ?? {};

  const all = registryItems(view, items);
  const columns = registryColumns(view, all);
  const filters = registryFilters(view, all);
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || null;
  const q = one(query.q);
  const chosen: Record<string, string> = {};
  for (const fl of filters) {
    const v = one(query[`f_${fl.field}`]);
    if (v && fl.values.some((x) => x.value === v.toLowerCase())) chosen[fl.field] = v.toLowerCase();
  }
  const visible = filterRegistry(all, q, chosen);

  // The links with the items of every registry (people ↔ companies), the rest counted.
  const registryTypes = new Set(registries.flatMap((r) => r.view.of));
  const byKey = new Map(items.map((o) => [o.key, o]));
  const registryKeys = new Set(items.filter((o) => registryTypes.has(o.type)).map((o) => o.key));
  const links = registryLinks(
    visible.map((o) => o.key),
    relations,
    registryKeys,
  );

  const base = `/w/${id}/registries/${name}`;
  const href = (change: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const state: Record<string, string | null> = { q, ...Object.fromEntries(Object.entries(chosen).map(([k, v]) => [`f_${k}`, v])), ...change };
    for (const [k, v] of Object.entries(state)) if (v) p.set(k, v);
    const s = p.toString();
    return `${base}${s ? `?${s}` : ""}`;
  };
  const types = [...new Set(all.map((o) => o.type))];
  const showType = types.length > 1;
  const filtered = q !== null || Object.keys(chosen).length > 0;

  return (
    <>
      <PageHeader
        title={view.name}
        description={t.description(filtered ? t.ofTotal(visible.length, all.length) : String(all.length), types.map((x) => typeName(x, true, labels, lang).toLowerCase()).join(", "))}
      />

      <div className="grid min-w-0 grid-cols-1 gap-2.5 rounded-xl bg-card p-3 ring-1 ring-foreground/8 sm:p-4">
        <form action={base} className="flex min-w-0 items-center gap-2" role="search">
          {Object.entries(chosen).map(([k, v]) => (
            <input key={k} type="hidden" name={`f_${k}`} value={v} />
          ))}
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              name="q"
              defaultValue={q ?? ""}
              placeholder={t.placeholder(view.name.toLowerCase())}
              aria-label={t.searchIn(view.name)}
              className="h-9 w-full rounded-md border bg-background pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
            />
          </div>
          {filtered && (
            <Link href={base} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md px-2.5 text-xs text-muted-foreground ring-1 ring-border ring-inset hover:bg-accent hover:text-foreground">
              <X className="size-3.5" aria-hidden /> {t.clear}
            </Link>
          )}
        </form>
        {filters.map((fl) => (
          <FilterRow
            key={fl.field}
            label={label(fl.field)}
            options={[
              { name: text.app.all, href: href({ [`f_${fl.field}`]: null }), active: !chosen[fl.field] },
              ...fl.values.map((v) => ({ name: v.name, href: href({ [`f_${fl.field}`]: v.value }), active: chosen[fl.field] === v.value, count: v.count })),
            ]}
          />
        ))}
      </div>

      {visible.length === 0 ? (
        <Empty>{all.length === 0 ? t.empty : t.noResults}</Empty>
      ) : (
        <>
          {/* From tablet up: a table. */}
          <div className="hidden overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/8 md:block">
            <table className="w-full min-w-[48rem] text-sm">
              <thead>
                <tr className="border-b text-left font-mono text-[0.65rem] tracking-wider text-muted-foreground uppercase">
                  <th className="px-4 py-2.5 font-medium">{t.name}</th>
                  {columns.map((c) => (
                    <th key={c} className="px-3 py-2.5 font-medium">
                      {label(c)}
                    </th>
                  ))}
                  <th className="px-4 py-2.5 font-medium">{t.linked}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((o) => (
                  <tr key={o.key} className="border-b align-top last:border-0 hover:bg-muted/40">
                    <td className="max-w-[16rem] px-4 py-3">
                      <Link href={hrefItem(id, o.key)} className="font-medium underline-offset-4 hover:underline">
                        {plainTitle(o.title)}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={o.status} kind={o.kind} />
                        {showType && <span className="font-mono text-[0.65rem] text-muted-foreground uppercase">{typeName(o.type, false, labels, lang)}</span>}
                        {(o.elsewhere?.length ?? 0) > 0 && (
                          <span className="font-mono text-[0.65rem] text-muted-foreground" title={o.elsewhere!.map((a) => a.path).join(", ")}>
                            +{t.registries(o.elsewhere!.length)}
                          </span>
                        )}
                      </div>
                    </td>
                    {columns.map((k) => (
                      <td key={k} className="max-w-[16rem] px-3 py-3 text-muted-foreground">
                        <span className="line-clamp-3">{cell(fieldOf(o, k)) || "—"}</span>
                      </td>
                    ))}
                    <td className="px-4 py-3">
                      <Linked ws={id} c={links.get(o.key)} byKey={byKey} labels={labels} lang={lang} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Phone: cards. */}
          <ul className="grid grid-cols-1 gap-2.5 md:hidden">
            {visible.map((o) => (
              <li key={o.key} className="grid min-w-0 grid-cols-1 gap-2 rounded-xl bg-card p-3.5 ring-1 ring-foreground/8">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <Link href={hrefItem(id, o.key)} className="min-w-0 font-medium underline-offset-4 hover:underline">
                    {plainTitle(o.title)}
                  </Link>
                  <StatusBadge status={o.status} kind={o.kind} />
                </div>
                <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-xs">
                  {columns
                    .filter((k) => cell(fieldOf(o, k)))
                    .map((k) => (
                      <div key={k} className="contents">
                        <dt className="text-muted-foreground">{label(k)}</dt>
                        <dd className="line-clamp-2">{cell(fieldOf(o, k))}</dd>
                      </div>
                    ))}
                </dl>
                <Linked ws={id} c={links.get(o.key)} byKey={byKey} labels={labels} lang={lang} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function Linked({
  ws,
  c,
  byKey,
  labels,
  lang,
}: {
  ws: string;
  c: RegistryLinks | undefined;
  byKey: Map<string, { title: string; type: string }>;
  labels: Labels;
  lang: Lang;
}) {
  if (!c || (c.registries.length === 0 && c.others.length === 0)) return <span className="text-xs text-muted-foreground">—</span>;
  const shown = c.registries.slice(0, 3);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      {shown.map((k) => {
        const o = byKey.get(k);
        if (!o) return null;
        return (
          <Link key={k} href={hrefItem(ws, k)} className="inline-flex max-w-[12rem] items-center gap-1 rounded-sm border bg-background py-0.5 pr-1.5 pl-0.5 text-xs hover:bg-accent">
            <TypeIcon type={o.type} size="sm" className="size-4 [&_svg]:size-2.5" />
            <span className="truncate">{plainTitle(o.title)}</span>
          </Link>
        );
      })}
      {c.registries.length > shown.length && <span className="text-xs text-muted-foreground">+{c.registries.length - shown.length}</span>}
      {c.others.length > 0 && (
        <span className="w-full text-xs text-muted-foreground">
          {c.others.map((a) => `${a.count} ${typeName(a.type, a.count > 1, labels, lang).toLowerCase()}`).join(" · ")}
        </span>
      )}
    </div>
  );
}
