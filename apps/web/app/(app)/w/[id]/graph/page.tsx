import { GraphView } from "@/components/plancia/graph-view";
import { Empty, PageHeader } from "@/components/plancia/page-shell";
import { dataSource, labelsOf } from "@/lib/data";
import { buildGraph } from "@/lib/graph";

export const metadata = { title: "Graph · Plancia" };

/** Documents, items and relations of the workspace as a network. The whole graph goes to the browser, which filters. */
export default async function GraphPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const src = await dataSource();
  const [documents, items, relations, labels] = await Promise.all([src.documents(id), src.items(id), src.relations(id), labelsOf(id)]);
  const graph = buildGraph(documents, items, relations);
  const edges = graph.edges.filter((e) => e.kind !== "contains").length;

  return (
    <>
      <PageHeader
        title="Graph"
        description={`${graph.nodes.length} nodes and ${edges} relations between documents, items and cited IDs. Hover a node to see its neighbours, click to open it.`}
      />
      {graph.nodes.length === 0 ? (
        <Empty>The index is empty: the graph will appear after the first indexing run.</Empty>
      ) : (
        <GraphView ws={id} graph={graph} labels={labels} />
      )}
    </>
  );
}
