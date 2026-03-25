// API 플로우 Swim Lane 빌더
// ParseOutput → 레인별 노드/엣지 변환 (각 API 엔드포인트 = 하나의 수평 레인)

import type { Node, Edge } from "@xyflow/react";
import type { FlowNodeData, MethodInfo, NodeType } from "@/types";
import { HTTP_METHOD_COLORS } from "@/types";
import type { ParsedClass, ParseOutput, DependencyEdge } from "./nodeConverter";

// ─── 레이아웃 상수 ────────────────────────────────────────────
const LANE_NODE_HEIGHT = 160;  // 레인 내 노드 세로 간격 (같은 컬럼 다중 시)
const NODE_Y_OFFSET = 60;      // 레인 시작 y → 첫 노드 y 오프셋
const LANE_HEADER_Y = 16;      // 레인 시작 y → 헤더 y 오프셋
const LANE_PADDING_BOTTOM = 24; // 레인 하단 여백
const CONFIG_GROUP_X = 1300;
const CONFIG_GROUP_WIDTH = 280;

// 노드 타입별 x 위치
const LANE_X_BY_TYPE: Record<string, number> = {
  middleware:    60,
  controller:    320,
  service:       580,
  repository:    840,
  database:      1100,
  externalApi:   1100,
  messageBroker: 1100,
  cache:         1100,
  undefined:     580,  // 미분류는 service 컬럼에
};

// ─── 반환 타입 ────────────────────────────────────────────────
export interface FlowLaneResult {
  laneNodes: Node[];
  laneEdges: Edge[];
  configNodes: Node[];
  structureNodes: Node[];
  structureEdges: Edge[];
}

// ─── API 엔드포인트 정보 ──────────────────────────────────────
interface ApiEndpoint {
  httpMethod: string;
  path: string;
  controllerName: string;
  methodName: string;
  laneId: string;
}

// ─── 메서드 변환 헬퍼 ────────────────────────────────────────
function toMethodInfo(m: {
  name: string;
  return_type: string;
  params: string[];
  annotations: string[];
  http_method: string | null;
  path: string | null;
  line_number: number;
}): MethodInfo {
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

// ─── highlightedMethod 추론 ───────────────────────────────────
// 컨트롤러 엔드포인트 메서드명과 가장 관련 있는 서비스/레포지토리 메서드 추론
function guessHighlightedMethod(
  controllerMethodName: string,
  httpMethod: string,
  cls: ParsedClass
): string | undefined {
  const methods = cls.methods;
  if (methods.length === 0) return undefined;

  // 1. 메서드명 완전 일치
  const exact = methods.find((m) => m.name === controllerMethodName);
  if (exact) return exact.name;

  // 2. 부분 포함 (camelCase 분해 없이 단순 포함)
  const lower = controllerMethodName.toLowerCase();
  const partial = methods.find((m) => {
    const lm = m.name.toLowerCase();
    return lm.includes(lower) || lower.includes(lm);
  });
  if (partial) return partial.name;

  // 3. HTTP 메서드 의미 기반
  const semanticMap: Record<string, string[]> = {
    GET:    ["get", "find", "fetch", "retrieve", "list", "search", "read", "query"],
    POST:   ["create", "save", "add", "insert", "register", "post", "store"],
    PUT:    ["update", "modify", "edit", "set", "put", "replace"],
    DELETE: ["delete", "remove", "cancel", "destroy", "drop"],
    PATCH:  ["patch", "update", "modify", "partial"],
  };
  const keywords = semanticMap[httpMethod] ?? [];
  const semantic = methods.find((m) => {
    const lm = m.name.toLowerCase();
    return keywords.some((kw) => lm.includes(kw));
  });
  if (semantic) return semantic.name;

  // 4. 첫 번째 public 메서드 (fallback)
  return methods[0]?.name;
}

// ─── 메인 함수 ────────────────────────────────────────────────
export function buildApiFlowLanes(output: ParseOutput): FlowLaneResult {
  const { classes, edges } = output;

  // 1. 클래스 맵 구성 (중복 이름: 첫 번째 우선, node_type이 명확한 것 우선)
  const classMap = new Map<string, ParsedClass>();
  for (const cls of classes) {
    if (!classMap.has(cls.name)) {
      classMap.set(cls.name, cls);
    } else {
      const existing = classMap.get(cls.name)!;
      if (existing.node_type === "undefined" && cls.node_type !== "undefined") {
        classMap.set(cls.name, cls); // 더 명확한 타입으로 교체
      }
    }
  }

  // 2. 의존성 맵 구성 (from → [to])
  const depsFrom = new Map<string, string[]>();
  for (const edge of edges) {
    if (edge.edge_type === "dependency") {
      if (!depsFrom.has(edge.from)) depsFrom.set(edge.from, []);
      depsFrom.get(edge.from)!.push(edge.to);
    }
  }

  // 인터페이스 → 구현체 맵 (implements 엣지에서 추출)
  // implements 엣지: from=구현체, to=인터페이스
  const implementedBy = new Map<string, string[]>();
  for (const edge of edges) {
    if (edge.edge_type === "implements") {
      if (!implementedBy.has(edge.to)) implementedBy.set(edge.to, []);
      implementedBy.get(edge.to)!.push(edge.from);
    }
  }

  // 3. 미들웨어 / 설정 클래스 분류
  const middlewareClasses = classes
    .filter((c) => c.node_type === "middleware")
    // 실제 필터/인터셉터 어노테이션 보유 클래스 우선 정렬
    .sort((a, b) => {
      const aHasAnn = a.annotations.some((ann) =>
        ann.includes("@Component") || ann.includes("@Aspect") || ann.includes("@Bean")
      ) ? -1 : 1;
      const bHasAnn = b.annotations.some((ann) =>
        ann.includes("@Component") || ann.includes("@Aspect") || ann.includes("@Bean")
      ) ? -1 : 1;
      return aHasAnn - bHasAnn;
    })
    .slice(0, 3); // 최대 3개 제한
  const configClasses = classes.filter((c) => c.node_type === "configuration");

  // 4. API 엔드포인트 수집 (컨트롤러의 HTTP 메서드가 있는 메서드)
  const endpoints: ApiEndpoint[] = [];
  for (const cls of classes) {
    if (cls.node_type !== "controller") continue;
    for (const method of cls.methods) {
      if (!method.http_method) continue;
      const classPath = cls.class_path ?? "";
      const methodPath = method.path ?? "";
      const fullPath = methodPath
        ? `${classPath}${methodPath.startsWith("/") ? methodPath : "/" + methodPath}`
        : classPath || `/${cls.name}`;

      // laneId: URL-safe 식별자 (중복 제거를 위해 메서드 포함)
      const safeId = `${method.http_method.toLowerCase()}${fullPath
        .replace(/\//g, "-")
        .replace(/[{}]/g, "")
        .replace(/-+/g, "-")}-${method.name}`;
      endpoints.push({
        httpMethod: method.http_method,
        path: fullPath,
        controllerName: cls.name,
        methodName: method.name,
        laneId: `lane-${safeId}`,
      });
    }
  }

  // 엔드포인트가 없으면 구조 뷰만 반환
  if (endpoints.length === 0) {
    const { nodes: structureNodes, edges: structureEdges } = buildStructureView(classes, edges);
    return { laneNodes: [], laneEdges: [], configNodes: [], structureNodes, structureEdges };
  }

  // 5. 각 엔드포인트의 의존성 체인 추적 (BFS)
  interface LaneChain {
    endpoint: ApiEndpoint;
    chain: string[]; // 컨트롤러부터 시작하는 클래스명 순서
  }
  const laneChains: LaneChain[] = [];

  for (const ep of endpoints) {
    const chain: string[] = [ep.controllerName];
    const visited = new Set<string>([ep.controllerName]);
    const queue = [ep.controllerName];

    while (queue.length > 0) {
      const current = queue.shift()!;
      const deps = depsFrom.get(current) ?? [];
      for (const dep of deps) {
        if (visited.has(dep)) continue;
        const depClass = classMap.get(dep);
        if (!depClass) continue;
        if (depClass.node_type === "configuration") continue;
        if (depClass.node_type === "middleware") continue;
        visited.add(dep);
        chain.push(dep);
        queue.push(dep);

        // Rust 파서는 node_type을 "interface"로 설정하지 않음
        // (이름에 "Service" 포함 시 항상 "service"로 분류됨)
        // → implementedBy 맵으로 직접 구현체 존재 여부를 확인
        const impls = implementedBy.get(dep) ?? [];
        for (const impl of impls) {
          if (visited.has(impl)) continue;
          const implClass = classMap.get(impl);
          if (!implClass) continue;
          if (implClass.node_type === "configuration" || implClass.node_type === "middleware") continue;
          visited.add(impl);
          chain.push(impl);
          queue.push(impl); // 구현체의 downstream 의존성도 탐색
        }
      }
    }
    laneChains.push({ endpoint: ep, chain });
  }

  // 6. 클래스별 공유 횟수 계산 (sharedCount)
  const sharedCount = new Map<string, number>();
  // 미들웨어: 모든 레인에서 공유
  for (const mw of middlewareClasses) {
    sharedCount.set(mw.name, endpoints.length);
  }
  // 체인 내 클래스: 등장 횟수 카운트
  for (const { chain } of laneChains) {
    for (const name of chain) {
      sharedCount.set(name, (sharedCount.get(name) ?? 0) + 1);
    }
  }

  // 7. 레인 노드 / 엣지 생성
  const laneNodes: Node[] = [];
  const laneEdges: Edge[] = [];

  // 레인별 높이 동적 계산 (같은 컬럼에 여러 노드 있을 때)
  const laneHeights: number[] = laneChains.map(({ chain }) => {
    const order = [
      ...middlewareClasses.map((mw) => mw.name),
      ...chain,
    ];
    const seen = new Set<string>();
    const deduped = order.filter((n) => { if (seen.has(n)) return false; seen.add(n); return true; });
    // 컬럼별 최대 카운트 계산
    const colCount = new Map<number, number>();
    for (const name of deduped) {
      const cls = classMap.get(name);
      if (!cls) continue;
      const x = LANE_X_BY_TYPE[cls.node_type] ?? 580;
      colCount.set(x, (colCount.get(x) ?? 0) + 1);
    }
    const maxPerCol = Math.max(1, ...Array.from(colCount.values()));
    return NODE_Y_OFFSET + maxPerCol * LANE_NODE_HEIGHT + LANE_PADDING_BOTTOM;
  });

  let currentY = 0;

  for (let laneIdx = 0; laneIdx < laneChains.length; laneIdx++) {
    const { endpoint, chain } = laneChains[laneIdx];
    const laneY = currentY;
    const laneH = laneHeights[laneIdx];
    const color =
      HTTP_METHOD_COLORS[endpoint.httpMethod as keyof typeof HTTP_METHOD_COLORS] ?? "#888888";

    // 레인 구분선 (두 번째 레인부터)
    if (laneIdx > 0) {
      laneNodes.push({
        id: `divider-${laneIdx}`,
        type: "laneDivider",
        position: { x: 0, y: laneY - 12 },
        data: { width: 1500 },
        draggable: false,
        selectable: false,
      });
    }

    // 레인 헤더 (laneId를 data에 저장해서 접기/펼치기에 사용)
    laneNodes.push({
      id: `${endpoint.laneId}-header`,
      type: "laneHeader",
      position: { x: 0, y: laneY + LANE_HEADER_Y },
      data: { method: endpoint.httpMethod, path: endpoint.path, color, laneId: endpoint.laneId },
      draggable: false,
      selectable: false,
    });

    // 레인 순서: 미들웨어 → 컨트롤러 → 서비스 → 레포지토리 → 기타
    const laneOrder: string[] = [
      ...middlewareClasses.map((mw) => mw.name),
      ...chain,
    ];

    // 중복 제거
    const seen = new Set<string>();
    const dedupedOrder = laneOrder.filter((name) => {
      if (seen.has(name)) return false;
      seen.add(name);
      return true;
    });

    // 컬럼별 배치 카운터 (같은 x 위치에 여러 노드 → 수직 스택)
    const colUsed = new Map<number, number>();
    // 각 x 컬럼의 마지막 노드 ID 추적 (스택 내 수직 연결 + 다음 컬럼 연결에 사용)
    const colLastNodeId = new Map<number, string>();
    let prevColX: number | null = null;

    for (const className of dedupedOrder) {
      const cls = classMap.get(className);
      if (!cls) continue;

      const nodeId = `${endpoint.laneId}-${cls.name}`;
      const x = LANE_X_BY_TYPE[cls.node_type] ?? 580;
      const colIdx = colUsed.get(x) ?? 0;
      colUsed.set(x, colIdx + 1);
      const y = laneY + NODE_Y_OFFSET + colIdx * LANE_NODE_HEIGHT;

      // 강조 메서드 결정
      let highlightedMethod: string | undefined;
      if (cls.name === endpoint.controllerName) {
        highlightedMethod = endpoint.methodName;
      } else {
        highlightedMethod = guessHighlightedMethod(endpoint.methodName, endpoint.httpMethod, cls);
      }

      // 이 API 플로우에서 실제 호출되는 메서드만 표시
      // 1순위: highlightedMethod 정확히 일치하는 메서드
      // 2순위: 메서드명에 endpoint 메서드명이 부분 포함되는 것들 (오버로드 등)
      // fallback: highlightedMethod 가 없으면 첫 번째 메서드 1개
      const flowMethods = (() => {
        if (!highlightedMethod) return cls.methods.slice(0, 1);
        const exact = cls.methods.filter((m) => m.name === highlightedMethod);
        if (exact.length > 0) return exact;
        // 메서드명 부분 일치 (오버로드된 경우)
        const lower = highlightedMethod.toLowerCase();
        const partial = cls.methods.filter((m) => {
          const lm = m.name.toLowerCase();
          return lm.includes(lower) || lower.includes(lm);
        });
        return partial.length > 0 ? partial : cls.methods.slice(0, 1);
      })();
      const methods = flowMethods.map(toMethodInfo);
      const shared = sharedCount.get(cls.name) ?? 1;

      const data: FlowNodeData = {
        label: cls.name,
        nodeType: cls.node_type as NodeType,
        packageName: cls.package,
        annotations: cls.annotations,
        methods,
        filePath: cls.file_path,
        classPath: cls.class_path ?? undefined,
        laneId: endpoint.laneId,
        highlightedMethod,
        sharedCount: shared > 1 ? shared : undefined,
      };

      laneNodes.push({
        id: nodeId,
        type: "flowNode",
        position: { x, y },
        data,
      });

      if (colIdx === 0) {
        // 새 컬럼 첫 번째 노드: 이전 컬럼의 마지막 노드와 연결
        if (prevColX !== null) {
          const prevAnchor = colLastNodeId.get(prevColX);
          if (prevAnchor) {
            laneEdges.push({
              id: `${endpoint.laneId}-e-${prevAnchor}-${nodeId}`,
              source: prevAnchor,
              target: nodeId,
              type: "smoothstep",
              style: { stroke: color, strokeWidth: 1.5 },
            });
          }
        }
        prevColX = x;
      } else {
        // 같은 컬럼 스택: 바로 위 노드와 수직 연결
        const prevInCol = colLastNodeId.get(x);
        if (prevInCol) {
          laneEdges.push({
            id: `${endpoint.laneId}-e-${prevInCol}-${nodeId}`,
            source: prevInCol,
            target: nodeId,
            type: "smoothstep",
            style: { stroke: color, strokeWidth: 1.5 },
          });
        }
      }
      colLastNodeId.set(x, nodeId);
    }

    currentY += laneH;
  }

  // 8. 설정 그룹 노드
  const configNodes: Node[] = [];
  if (configClasses.length > 0) {
    const totalHeight = laneHeights.reduce((a, b) => a + b, 0);
    configNodes.push({
      id: "config-group-bg",
      type: "configGroup",
      position: { x: CONFIG_GROUP_X, y: 20 },
      style: { width: CONFIG_GROUP_WIDTH, height: Math.max(200, totalHeight - 40) },
      data: { label: "Spring Config" },
      draggable: false,
      selectable: false,
      zIndex: -1,
    } as Node);

    configClasses.forEach((cls, i) => {
      configNodes.push({
        id: `config-${cls.name}`,
        type: "flowNode",
        position: { x: CONFIG_GROUP_X + 20, y: 60 + i * 160 },
        data: {
          label: cls.name,
          nodeType: cls.node_type as NodeType,
          packageName: cls.package,
          annotations: cls.annotations,
          methods: cls.methods.slice(0, 4).map(toMethodInfo),
          filePath: cls.file_path,
          classPath: cls.class_path ?? undefined,
        },
      });
    });
  }

  // 9. 구조 뷰 노드 (모드 전환 시 사용)
  const { nodes: structureNodes, edges: structureEdges } = buildStructureView(classes, edges);

  return { laneNodes, laneEdges, configNodes, structureNodes, structureEdges };
}

// ─── 구조 뷰 (기존 클래스 다이어그램 방식) ───────────────────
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

function buildStructureView(
  classes: ParsedClass[],
  edges: DependencyEdge[]
): { nodes: Node[]; edges: Edge[] } {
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

  const layers = new Map<number, ParsedClass[]>();
  for (const cls of classes) {
    const layer = layerOrder[cls.node_type] ?? 2;
    if (!layers.has(layer)) layers.set(layer, []);
    layers.get(layer)!.push(cls);
  }

  const positions = new Map<string, { x: number; y: number }>();
  for (const [layer, nodes] of Array.from(layers.entries()).sort(([a], [b]) => a - b)) {
    nodes.forEach((node, i) => {
      positions.set(node.name, { x: 60 + layer * 280, y: 60 + i * 180 });
    });
  }

  const nodes: Node[] = classes.map((cls, i) => {
    const pos = positions.get(cls.name) ?? { x: 100 + i * 60, y: 100 + i * 40 };
    return {
      id: cls.name,
      type: "flowNode",
      position: pos,
      data: {
        label: cls.name,
        nodeType: cls.node_type as NodeType,
        packageName: cls.package,
        annotations: cls.annotations,
        methods: cls.methods.slice(0, 8).map(toMethodInfo),
        filePath: cls.file_path,
        classPath: cls.class_path ?? undefined,
      },
    };
  });

  const builtEdges: Edge[] = edges.map((dep, i) => {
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

  return { nodes, edges: builtEdges };
}
