import type { Node, Project } from "@/gen/skift/v1/skift_pb";

// The console's working shape for a gate node: skift.v1.Node carries the
// ask (title, body), the hold, and its own parent_id, but not the parent's
// title or the project's slug, and nothing about who filed it — a screen
// rendering the inbox needs all of that at once. A real read composes this
// from skift's GetNode (twice, for the node and its parent) and GetProject.
export interface GateBundle {
  node: Node;
  project: Project;
  // The node's parent, when it has one (Node.parent_id names it but carries
  // no title). Fetched and attached separately.
  parent?: Node;
  // Who filed it: not a skift fact. mill's Run.worker_ref, for whichever
  // Run has Run.gate_node_id === node.id; an agent's own gate (skift#7)
  // has no such run and no filer. A real console derives this by joining
  // mill's Status against skift's node, same as the inbox's own join.
  filedBy?: string;
}
