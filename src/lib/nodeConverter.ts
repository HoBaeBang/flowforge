// 파서 출력 → React Flow 노드/엣지 변환기
// Rust 백엔드의 parse_java_files 커맨드 결과를 React Flow 형식으로 변환

import type { Edge } from "@xyflow/react";
import type { FlowNodeData, NodeType, MethodInfo } from "@/types";
import type { FlowNode } from "@/store";

// ─── Rust 파서 출력 타입 ─────────────────────────────────────

export interface ParsedMethod {
  name: string;
  return_type: string;
  params: string[];
  annotations: string[];
  http_method: string | null;
  path: string | null;
  visibility: string;
  line_number: number;  // 0이면 미확인
}

export interface InjectedField {
  field_type: string;
  field_name: string;
  annotation: string;
}

export interface ParsedClass {
  name: string;
  package: string;
  annotations: string[];
  node_type: string;
  methods: ParsedMethod[];
  injected_fields: InjectedField[];
  interfaces: string[];
  superclass: string | null;
  file_path: string;
  class_path: string | null;
}

export interface DependencyEdge {
  from: string;
  to: string;
  edge_type: string;
  label: string | null;
}

export interface ParseOutput {
  classes: ParsedClass[];
  edges: DependencyEdge[];
  circular_deps: [string, string][];
  total_classes: number;
  total_edges: number;
}

// ─── 엣지 타입별 스타일 ──────────────────────────────────────

const EDGE_STYLES: Record<string, { stroke: string; strokeDasharray?: string }> = {
  dependency:  { stroke: "#58a6ff" },
  implements:  { stroke: "#38bdf8", strokeDasharray: "4 2" },
  extends:     { stroke: "#c4b5fd" },
  conditional: { stroke: "#e3b341", strokeDasharray: "4 2" },
  async:       { stroke: "#f472b6", strokeDasharray: "4 2" },
  dbQuery:     { stroke: "#22d3ee" },
  httpCall:    { stroke: "#fb923c", strokeDasharray: "4 2" },
  cache:       { stroke: "#818cf8", strokeDasharray: "4 2" },
};

// ─── 자동 레이아웃 계산 ──────────────────────────────────────

function calculateLayout(
  classes: ParsedClass[],
  _edges: DependencyEdge[]
): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();

  // 노드 타입별 레이어 순서
  const layerOrder: Record<string, number> = {
    middleware:    0,
    controller:    1,
    service:       2,
    repository:    3,
    database:      4,
    entity:        3,
    interface:     2,
    configuration: 0,
    messageBroker: 4,
    cache:         4,
    externalApi:   4,
    abstractClass: 1,
  };

  // 레이어별로 클래스 그룹화
  const layers: Map<number, ParsedClass[]> = new Map();
  for (const cls of classes) {
    const layer = layerOrder[cls.node_type] ?? 2;
    if (!layers.has(layer)) layers.set(layer, []);
    layers.get(layer)!.push(cls);
  }

  const X_SPACING = 280;
  const Y_SPACING = 180;
  const X_OFFSET = 60;
  const Y_OFFSET = 60;

  for (const [layer, nodes] of Array.from(layers.entries()).sort(([a], [b]) => a - b)) {
    nodes.forEach((node, i) => {
      positions.set(node.name, {
        x: X_OFFSET + layer * X_SPACING,
        y: Y_OFFSET + i * Y_SPACING,
      });
    });
  }

  return positions;
}

// ─── 메서드 변환 ─────────────────────────────────────────────

function convertMethod(m: ParsedMethod): MethodInfo {
  return {
    name: m.name,
    returnType: m.return_type,
    params: m.params,
    annotations: m.annotations,
    httpMethod: m.http_method as MethodInfo["httpMethod"] | undefined,
    path: m.path ?? undefined,
    lineNumber: m.line_number || undefined,
  };
}

// ─── 메인 변환 함수 ──────────────────────────────────────────

export function convertParseOutputToFlow(output: ParseOutput): {
  nodes: FlowNode[];
  edges: Edge[];
  circularDeps: [string, string][];
} {
  const positions = calculateLayout(output.classes, output.edges);

  // 노드 변환
  const nodes: FlowNode[] = output.classes.map((cls, i) => {
    const pos = positions.get(cls.name) ?? { x: 100 + i * 60, y: 100 + i * 40 };

    const data: FlowNodeData = {
      label: cls.name,
      nodeType: cls.node_type as NodeType,
      packageName: cls.package,
      annotations: cls.annotations,
      methods: cls.methods.slice(0, 8).map(convertMethod),
      filePath: cls.file_path,
      classPath: cls.class_path ?? undefined,
    };

    return {
      id: cls.name,
      type: "flowNode",
      position: pos,
      data,
    };
  });

  // 엣지 변환
  const edges: Edge[] = output.edges.map((dep, i) => {
    const style = EDGE_STYLES[dep.edge_type] ?? { stroke: "#30363d" };

    return {
      id: `e-${dep.from}-${dep.to}-${i}`,
      source: dep.from,
      target: dep.to,
      type: "smoothstep",
      style: { ...style, strokeWidth: 1.5 },
      label: dep.label ?? undefined,
      labelStyle: dep.label
        ? { fill: style.stroke, fontSize: 10, fontFamily: "monospace" }
        : undefined,
      animated: dep.edge_type === "async",
    };
  });

  return {
    nodes,
    edges,
    circularDeps: output.circular_deps,
  };
}
