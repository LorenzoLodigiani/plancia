import { GrafoVista } from "@/components/plancia/grafo-vista";
import { Intestazione, Vuoto } from "@/components/plancia/pagina";
import { etichetteDi, fonte } from "@/lib/dati";
import { costruisciGrafo } from "@/lib/grafo";

export const metadata = { title: "Grafo · Plancia" };

/** Documenti, oggetti e legami del workspace come rete. Il grafo arriva intero al browser, che filtra. */
export default async function Grafo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await fonte();
  const [documenti, oggetti, legami, etichette] = await Promise.all([f.documenti(id), f.oggetti(id), f.legami(id), etichetteDi(id)]);
  const grafo = costruisciGrafo(documenti, oggetti, legami);
  const archi = grafo.archi.filter((a) => a.tipo !== "contiene").length;

  return (
    <>
      <Intestazione
        titolo="Grafo"
        descrizione={`${grafo.nodi.length} nodi e ${archi} legami tra documenti, oggetti e ID citati. Passa sopra un nodo per vederne i vicini, clic per aprirlo.`}
      />
      {grafo.nodi.length === 0 ? (
        <Vuoto>L&apos;indice è vuoto: il grafo comparirà dopo la prima indicizzazione.</Vuoto>
      ) : (
        <GrafoVista ws={id} grafo={grafo} etichette={etichette} />
      )}
    </>
  );
}
