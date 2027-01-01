import { useMemo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  type Node,
  type Edge,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "@dagrejs/dagre";

export interface JourneyNodeInput {
  id: string;
  actor: string;
  action: string;
  kind?: string;
  requirement?: string;
  pause?: boolean;
}

export interface JourneyEdgeInput {
  source: string;
  target: string;
  label?: string;
  kind?: string;
}

const NODE_W = 240;
const NODE_H = 78;

function layoutGraph(
  rawNodes: JourneyNodeInput[],
  rawEdges: JourneyEdgeInput[],
  activeId: string,
  excludedSet: Set<string>,
): { nodes: Node[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "LR", nodesep: 42, ranksep: 68 });

  const visibleNodes = rawNodes.filter(
    (n) => !n.requirement || !excludedSet.has(n.requirement),
  );
  const visibleIds = new Set(visibleNodes.map((n) => n.id));
  const visibleEdges = rawEdges.filter(
    (e) => visibleIds.has(e.source) && visibleIds.has(e.target),
  );

  for (const n of visibleNodes) {
    g.setNode(n.id, { width: NODE_W, height: NODE_H });
  }
  for (const e of visibleEdges) {
    g.setEdge(e.source, e.target);
  }
  dagre.layout(g);

  const nodes: Node[] = visibleNodes.map((n) => {
    const pos = g.node(n.id) ?? { x: 0, y: 0 };
    const isActive = n.id === activeId;
    const isHypo = n.kind === "hypothetical";
    const isPaused = Boolean(n.pause) || n.kind === "blocked";
    return {
      id: n.id,
      position: { x: pos.x - NODE_W / 2, y: pos.y - NODE_H / 2 },
      data: {
        label: (
          <div style={{ textAlign: "left", lineHeight: 1.3 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                opacity: isActive ? 0.85 : 0.7,
                marginBottom: 3,
              }}
            >
              {isHypo ? "What-if" : isPaused ? "Decision pause" : n.actor || "Step"}
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 600 }}>{n.action}</div>
          </div>
        ),
      },
      style: {
        width: NODE_W,
        minHeight: NODE_H,
        borderRadius: 14,
        padding: "10px 14px",
        background: isActive ? "#361d19" : isHypo ? "#fff5ea" : "#ffffff",
        color: isActive ? "#fff8f1" : "#361d19",
        border: isActive
          ? "2px solid #361d19"
          : isHypo
            ? "2px dashed #913d25"
            : isPaused
              ? "2px solid #913d25"
              : "1px solid #361d1938",
        boxShadow: isActive
          ? "0 10px 24px rgba(54,29,25,0.22)"
          : "0 4px 12px rgba(54,29,25,0.08)",
        cursor: "pointer",
      },
    };
  });

  const edges: Edge[] = visibleEdges.map((e, i) => {
    const isHypo = e.kind === "what-if";
    return {
      id: `${e.source}-${e.target}-${i}`,
      source: e.source,
      target: e.target,
      label: e.label || undefined,
      animated: isHypo,
      style: {
        stroke: isHypo ? "#913d25" : "#361d1988",
        strokeWidth: isHypo ? 2 : 1.75,
        strokeDasharray: isHypo ? "6 4" : undefined,
      },
      labelStyle: { fontSize: 11, fontWeight: 600, fill: "#5b382f" },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: isHypo ? "#913d25" : "#361d19",
      },
    };
  });

  return { nodes, edges };
}

export function JourneyMap({
  rawNodes,
  rawEdges,
  activeId,
  excluded,
  onSelectNode,
}: {
  rawNodes: JourneyNodeInput[];
  rawEdges: JourneyEdgeInput[];
  activeId: string;
  excluded: string[];
  onSelectNode: (id: string) => void;
}) {
  const { nodes, edges } = useMemo(
    () => layoutGraph(rawNodes, rawEdges, activeId, new Set(excluded)),
    [rawNodes, rawEdges, activeId, excluded],
  );

  if (!nodes.length) return null;

  return (
    <div
      aria-label="Interactive product journey map"
      style={{
        width: "100%",
        height: 460,
        borderRadius: 18,
        border: "1px solid var(--line)",
        background: "#fffdf9",
        overflow: "hidden",
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        onNodeClick={(_, node) => onSelectNode(node.id)}
        nodesDraggable={false}
        nodesConnectable={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#e8d6c7" gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
