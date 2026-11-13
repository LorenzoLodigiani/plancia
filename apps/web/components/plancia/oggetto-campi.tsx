import Link from "next/link";
import { chiaveCampo } from "@plancia/core";
import { hrefOggetto } from "@/lib/percorsi";
import { segmentaId, testoPiano } from "@/lib/lavoro";

/** "prossimo_passo" → "Prossimo passo". */
function etichetta(k: string): string {
  const s = k.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Un testo con gli ID noti resi link alla loro scheda. */
export function TestoConId({ ws, testo, idChiave }: { ws: string; testo: string; idChiave: Map<string, string> }) {
  return (
    <>
      {segmentaId(testo, new Set(idChiave.keys())).map((p, i) =>
        "id" in p ? (
          <Link key={i} href={hrefOggetto(ws, idChiave.get(p.id)!)} className="rounded bg-zinc-100 px-1 font-mono text-[0.8em] font-medium text-foreground underline decoration-zinc-300 underline-offset-2 hover:bg-zinc-200">
            {p.id}
          </Link>
        ) : (
          <span key={i}>{p.testo}</span>
        ),
      )}
    </>
  );
}

/** I campi di un oggetto come lista etichetta/valore; gli array come chip, gli ID come link. */
export function CampiOggetto({
  ws,
  campi,
  titolo,
  idChiave,
}: {
  ws: string;
  campi: Record<string, unknown>;
  titolo: string;
  idChiave: Map<string, string>;
}) {
  const nascosti = new Set(["id", "titolo", "title", "stato"]);
  const voci = Object.entries(campi).filter(([k, v]) => {
    if (nascosti.has(k) || v === null || v === undefined || v === "") return false;
    // Una colonna che ripete il titolo (per esempio "Decisione" in una tabella) non aggiunge niente.
    return !(typeof v === "string" && testoPiano(v) === testoPiano(titolo)) && chiaveCampo(k) !== "";
  });
  if (voci.length === 0) return <p className="text-sm text-muted-foreground">Nessun altro campo.</p>;

  return (
    <dl className="grid grid-cols-1 gap-3.5">
      {voci.map(([k, v]) => (
        <div key={k} className="grid min-w-0 gap-1">
          <dt className="text-xs font-medium text-muted-foreground">{etichetta(k)}</dt>
          <dd className="min-w-0 text-sm leading-relaxed break-words">
            {Array.isArray(v) ? (
              <span className="flex flex-wrap gap-1.5">
                {v.map((x, i) => (
                  <span key={i} className="inline-flex items-center rounded-sm border px-1.5 py-px font-mono text-[0.7rem] text-foreground">
                    <TestoConId ws={ws} testo={String(x)} idChiave={idChiave} />
                  </span>
                ))}
              </span>
            ) : typeof v === "object" ? (
              <code className="font-mono text-xs">{JSON.stringify(v)}</code>
            ) : (
              <TestoConId ws={ws} testo={testoPiano(String(v))} idChiave={idChiave} />
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
