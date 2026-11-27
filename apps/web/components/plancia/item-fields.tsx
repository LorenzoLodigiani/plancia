import Link from "next/link";
import { fieldKey } from "@plancia/core";
import { getText } from "@/lib/lang";
import { hrefItem } from "@/lib/paths";
import { plainTitle, splitIds } from "@/lib/work";

/** "next_step" → "Next step". */
function label(k: string): string {
  const s = k.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** A text with the known IDs turned into links to their card. */
export function TextWithIds({ ws, text, idKey }: { ws: string; text: string; idKey: Map<string, string> }) {
  return (
    <>
      {splitIds(text, new Set(idKey.keys())).map((p, i) =>
        "id" in p ? (
          <Link key={i} href={hrefItem(ws, idKey.get(p.id)!)} className="rounded bg-zinc-100 px-1 font-mono text-[0.8em] font-medium text-foreground underline decoration-zinc-300 underline-offset-2 hover:bg-zinc-200">
            {p.id}
          </Link>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** An item's fields as a label/value list; arrays as chips, IDs as links. */
export async function ItemFields({ ws, fields, title, idKey }: { ws: string; fields: Record<string, unknown>; title: string; idKey: Map<string, string> }) {
  const hidden = new Set(["id", "title", "titolo", "status", "stato"]);
  const entries = Object.entries(fields).filter(([k, v]) => {
    if (hidden.has(k) || v === null || v === undefined || v === "") return false;
    // A column that repeats the title ("Decision" in a table, for example) adds nothing.
    return !(typeof v === "string" && plainTitle(v) === plainTitle(title)) && fieldKey(k) !== "";
  });
  const { t } = await getText();
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">{t.item.noFields}</p>;

  return (
    <dl className="grid grid-cols-1 gap-3.5">
      {entries.map(([k, v]) => (
        <div key={k} className="grid min-w-0 gap-1">
          <dt className="text-xs font-medium text-muted-foreground">{label(k)}</dt>
          <dd className="min-w-0 text-sm leading-relaxed break-words">
            {Array.isArray(v) ? (
              <span className="flex flex-wrap gap-1.5">
                {v.map((x, i) => (
                  <span key={i} className="inline-flex items-center rounded-sm border px-1.5 py-px font-mono text-[0.7rem] text-foreground">
                    <TextWithIds ws={ws} text={String(x)} idKey={idKey} />
                  </span>
                ))}
              </span>
            ) : typeof v === "object" ? (
              <code className="font-mono text-xs">{JSON.stringify(v)}</code>
            ) : (
              <TextWithIds ws={ws} text={plainTitle(String(v))} idKey={idKey} />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
