import { GraphView } from "@/components/plancia/graph-view";
import { Empty, PageHeader } from "@/components/plancia/page-shell";
import { dataSource, labelsOf } from "@/lib/data";
import { buildGraph } from "@/lib/graph";
import { getText, titled } from "@/lib/lang";

export const generateMetadata = () => titled((t) => t.titles.graph);

/** Documents, items and relations of the workspace as a network. The whole graph goes to the browser, which filters. */
export default async function GraphPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const src = await dataSource();
  const { t } = await getText();
  const [documents, items, relations, labels] = await Promise.all([src.documents(id), src.items(id), src.relations(id), labelsOf(id)]);
  const graph = buildGraph(documents, items, relations);
  const edges = graph.edges.filter((e) => e.kind !== "contains").length;

  return (
    <>
      <PageHeader
        title={t.titles.graph}
        description={t.graph.description(graph.nodes.length, edges)}
      />
      {graph.nodes.length === 0 ? (
        <Empty>{t.graph.empty}</Empty>
      ) : (
        <GraphView ws={id} graph={graph} labels={labels} />
      )}
    </>
  );
}
