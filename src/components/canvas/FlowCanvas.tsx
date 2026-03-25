import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  Panel,
  type Edge,
  type Node,
  type NodeProps,
  type ReactFlowInstance,
} from "@xyflow/react";
import { useStore, type FlowNode as FlowNodeType } from "@/store";
import type { FlowNodeData, NodeType } from "@/types";
import { NODE_COLORS, NODE_TYPE_LABELS } from "@/types";
import FlowNodeComponent from "@/components/nodes/FlowNode";

// ─── LaneHeader 타입 ──────────────────────────────────────
interface LaneHeaderData {
  method: string;
  path: string;
  color: string;
  laneId?: string;
  isCollapsed?: boolean;
}

// ─── LaneHeader 컴포넌트 ──────────────────────────────────
const LaneHeaderNode = memo(({ data }: NodeProps) => {
  const d = data as unknown as LaneHeaderData;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "4px 12px",
        borderRadius: "var(--radius-badge)",
        background: `${d.color}18`,
        border: `1px solid ${d.color}44`,
        cursor: "pointer",
        userSelect: "none",
      }}
      title={d.isCollapsed ? "클릭해서 펼치기" : "클릭해서 접기"}
    >
      {/* 접기/펼치기 인디케이터 */}
      <span style={{ fontSize: "9px", color: d.color, opacity: 0.8, minWidth: "10px" }}>
        {d.isCollapsed ? "▶" : "▼"}
      </span>
      <span
        style={{
          fontSize: "10px",
          fontWeight: 700,
          color: d.color,
          padding: "1px 6px",
          borderRadius: "3px",
          background: `${d.color}22`,
          border: `0.5px solid ${d.color}66`,
        }}
      >
        {d.method}
      </span>
      <span style={{ fontSize: "12px", color: "var(--text-secondary)", fontFamily: "monospace" }}>
        {d.path}
      </span>
      {d.isCollapsed && (
        <span style={{ fontSize: "9px", color: "var(--text-muted)", marginLeft: "4px" }}>
          (접힘)
        </span>
      )}
    </div>
  );
});
LaneHeaderNode.displayName = "LaneHeaderNode";

// ─── LaneDivider 컴포넌트 (레인 사이 구분선) ─────────────────
const LaneDividerNode = memo(({ data }: NodeProps) => (
  <div
    style={{
      width: (data as unknown as { width: number }).width,
      height: 1,
      background: "var(--border)",
      opacity: 0.5,
      pointerEvents: "none",
      userSelect: "none",
    }}
  />
));
LaneDividerNode.displayName = "LaneDividerNode";

// ─── ConfigGroup 컴포넌트 (Spring Config 배경 컨테이너) ───────
const ConfigGroupNode = memo(({ data }: NodeProps) => {
  const d = data as unknown as { label: string };
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        borderRadius: "var(--radius-md)",
        border: "1.5px dashed rgba(251,191,36,0.35)",
        background: "rgba(251,191,36,0.04)",
        pointerEvents: "none",
        userSelect: "none",
        position: "relative",
      }}
    >
      <span
        style={{
          position: "absolute",
          top: 8,
          left: 12,
          fontSize: "10px",
          fontWeight: 600,
          color: "rgba(251,191,36,0.7)",
          letterSpacing: "0.05em",
          textTransform: "uppercase",
        }}
      >
        ⚙ {d.label}
      </span>
    </div>
  );
});
ConfigGroupNode.displayName = "ConfigGroupNode";

// ─── nodeTypes ────────────────────────────────────────────
const nodeTypes = {
  flowNode: FlowNodeComponent,
  laneHeader: LaneHeaderNode,
  laneDivider: LaneDividerNode,
  configGroup: ConfigGroupNode,
};

// ─── Swim Lane DEMO 노드 (Spring Boot 주문 시스템, 3개 레인) ──
// Node[] 사용: laneHeader 노드의 data가 FlowNodeData와 다른 구조이므로
const DEMO_NODES: Node[] = [
  // ── 레인 1: POST /api/orders (y 시작: 20) ──
  {
    id: "lane-post-orders",
    type: "laneHeader",
    position: { x: 0, y: 20 },
    data: { method: "POST", path: "/api/orders", color: "#58a6ff" },
    draggable: false,
    selectable: false,
  },
  {
    id: "lane1-jwt-filter",
    type: "flowNode",
    position: { x: 60, y: 70 },
    data: {
      label: "JwtAuthFilter",
      nodeType: "middleware",
      packageName: "com.example.auth",
      annotations: ["@Component"],
      methods: [{ name: "doFilterInternal", returnType: "void", params: ["request", "response", "chain"], annotations: [] }],
      sharedCount: 3,
      laneId: "lane-post-orders",
      highlightedMethod: "doFilterInternal",
    },
  },
  {
    id: "lane1-order-controller",
    type: "flowNode",
    position: { x: 280, y: 70 },
    data: {
      label: "OrderController",
      nodeType: "controller",
      packageName: "com.example.order",
      annotations: ["@RestController", "@RequestMapping(\"/api/orders\")"],
      methods: [
        { name: "createOrder", returnType: "ResponseEntity<OrderDto>", params: ["OrderRequest"], annotations: ["@PostMapping"], httpMethod: "POST" },
      ],
      laneId: "lane-post-orders",
      highlightedMethod: "createOrder",
    },
  },
  {
    id: "lane1-order-service",
    type: "flowNode",
    position: { x: 500, y: 70 },
    data: {
      label: "OrderService",
      nodeType: "service",
      packageName: "com.example.order",
      annotations: ["@Service", "@Transactional"],
      methods: [
        { name: "createOrder", returnType: "OrderDto", params: ["OrderRequest"], annotations: ["@Transactional"] },
      ],
      sharedCount: 2,
      laneId: "lane-post-orders",
      highlightedMethod: "createOrder",
    },
  },
  {
    id: "lane1-order-repository",
    type: "flowNode",
    position: { x: 720, y: 70 },
    data: {
      label: "OrderRepository",
      nodeType: "repository",
      packageName: "com.example.order",
      annotations: ["@Repository"],
      methods: [
        { name: "save", returnType: "Order", params: ["Order"], annotations: [] },
      ],
      sharedCount: 2,
      laneId: "lane-post-orders",
      highlightedMethod: "save",
    },
  },
  {
    id: "lane1-kafka-publisher",
    type: "flowNode",
    position: { x: 720, y: 140 },
    data: {
      label: "KafkaPublisher",
      nodeType: "messageBroker",
      packageName: "com.example.kafka",
      annotations: ["@Component"],
      methods: [
        { name: "publishOrderEvent", returnType: "void", params: ["OrderEvent"], annotations: [] },
      ],
      laneId: "lane-post-orders",
      highlightedMethod: "publishOrderEvent",
    },
  },

  // ── 레인 2 구분선 ──
  {
    id: "divider-1-2",
    type: "laneDivider",
    position: { x: 0, y: 268 },
    data: { width: 1200 },
    draggable: false,
    selectable: false,
  },

  // ── 레인 2: GET /api/orders/{id} (y 시작: 280) ──
  {
    id: "lane-get-orders",
    type: "laneHeader",
    position: { x: 0, y: 280 },
    data: { method: "GET", path: "/api/orders/{id}", color: "#3fb950" },
    draggable: false,
    selectable: false,
  },
  {
    id: "lane2-jwt-filter",
    type: "flowNode",
    position: { x: 60, y: 330 },
    data: {
      label: "JwtAuthFilter",
      nodeType: "middleware",
      packageName: "com.example.auth",
      annotations: ["@Component"],
      methods: [{ name: "doFilterInternal", returnType: "void", params: ["request", "response", "chain"], annotations: [] }],
      sharedCount: 3,
      laneId: "lane-get-orders",
      highlightedMethod: "doFilterInternal",
    },
  },
  {
    id: "lane2-order-controller",
    type: "flowNode",
    position: { x: 280, y: 330 },
    data: {
      label: "OrderController",
      nodeType: "controller",
      packageName: "com.example.order",
      annotations: ["@RestController", "@RequestMapping(\"/api/orders\")"],
      methods: [
        { name: "getOrder", returnType: "ResponseEntity<OrderDto>", params: ["Long id"], annotations: ["@GetMapping"], httpMethod: "GET" },
      ],
      laneId: "lane-get-orders",
      highlightedMethod: "getOrder",
    },
  },
  {
    id: "lane2-order-service",
    type: "flowNode",
    position: { x: 500, y: 330 },
    data: {
      label: "OrderService",
      nodeType: "service",
      packageName: "com.example.order",
      annotations: ["@Service", "@Transactional"],
      methods: [
        { name: "getOrder", returnType: "OrderDto", params: ["Long id"], annotations: [] },
      ],
      sharedCount: 2,
      laneId: "lane-get-orders",
      highlightedMethod: "getOrder",
    },
  },
  {
    id: "lane2-order-repository",
    type: "flowNode",
    position: { x: 720, y: 330 },
    data: {
      label: "OrderRepository",
      nodeType: "repository",
      packageName: "com.example.order",
      annotations: ["@Repository"],
      methods: [
        { name: "findById", returnType: "Optional<Order>", params: ["Long id"], annotations: [] },
      ],
      sharedCount: 2,
      laneId: "lane-get-orders",
      highlightedMethod: "findById",
    },
  },

  // ── 레인 3 구분선 ──
  {
    id: "divider-2-3",
    type: "laneDivider",
    position: { x: 0, y: 468 },
    data: { width: 1200 },
    draggable: false,
    selectable: false,
  },

  // ── 레인 3: DELETE /api/orders/{id} (y 시작: 480) ──
  {
    id: "lane-delete-orders",
    type: "laneHeader",
    position: { x: 0, y: 480 },
    data: { method: "DELETE", path: "/api/orders/{id}", color: "#f78166" },
    draggable: false,
    selectable: false,
  },
  {
    id: "lane3-jwt-filter",
    type: "flowNode",
    position: { x: 60, y: 530 },
    data: {
      label: "JwtAuthFilter",
      nodeType: "middleware",
      packageName: "com.example.auth",
      annotations: ["@Component"],
      methods: [{ name: "doFilterInternal", returnType: "void", params: ["request", "response", "chain"], annotations: [] }],
      sharedCount: 3,
      laneId: "lane-delete-orders",
      highlightedMethod: "doFilterInternal",
    },
  },
  {
    id: "lane3-order-controller",
    type: "flowNode",
    position: { x: 280, y: 530 },
    data: {
      label: "OrderController",
      nodeType: "controller",
      packageName: "com.example.order",
      annotations: ["@RestController", "@RequestMapping(\"/api/orders\")"],
      methods: [
        { name: "cancelOrder", returnType: "ResponseEntity<Void>", params: ["Long id"], annotations: ["@DeleteMapping"], httpMethod: "DELETE" },
      ],
      laneId: "lane-delete-orders",
      highlightedMethod: "cancelOrder",
    },
  },
  {
    id: "lane3-order-service",
    type: "flowNode",
    position: { x: 500, y: 530 },
    data: {
      label: "OrderService",
      nodeType: "service",
      packageName: "com.example.order",
      annotations: ["@Service", "@Transactional"],
      methods: [
        { name: "cancelOrder", returnType: "void", params: ["Long id"], annotations: ["@Transactional"] },
      ],
      sharedCount: 2,
      laneId: "lane-delete-orders",
      highlightedMethod: "cancelOrder",
    },
  },

  // ── Config 그룹 배경 (모든 레인 우측) ──
  {
    id: "config-group-bg",
    type: "configGroup",
    position: { x: 960, y: 20 },
    style: { width: 260, height: 200 },
    data: { label: "Spring Config" },
    draggable: false,
    selectable: false,
    zIndex: -1,
  } as Node,
  // ── SecurityConfig 노드 ──
  {
    id: "config-security",
    type: "flowNode",
    position: { x: 980, y: 60 },
    data: {
      label: "SecurityConfig",
      nodeType: "configuration",
      packageName: "com.example.config",
      annotations: ["@Configuration", "@EnableWebSecurity"],
      methods: [
        { name: "securityFilterChain", returnType: "SecurityFilterChain", params: ["HttpSecurity http"], annotations: ["@Bean"] },
      ],
    },
  },
];

const DEMO_EDGES = [
  // 레인 1
  { id: "e1-1", source: "lane1-jwt-filter",       target: "lane1-order-controller", type: "smoothstep", style: { stroke: "#f78166", strokeWidth: 1.5 } },
  { id: "e1-2", source: "lane1-order-controller", target: "lane1-order-service",    type: "smoothstep", style: { stroke: "#58a6ff", strokeWidth: 1.5 } },
  { id: "e1-3", source: "lane1-order-service",    target: "lane1-order-repository", type: "smoothstep", style: { stroke: "#a371f7", strokeWidth: 1.5 } },
  { id: "e1-4", source: "lane1-order-service",    target: "lane1-kafka-publisher",  type: "smoothstep", style: { stroke: "#f472b6", strokeWidth: 1.5, strokeDasharray: "4 2" }, label: "async", labelStyle: { fill: "#f472b6", fontSize: 10 } },
  // 레인 2
  { id: "e2-1", source: "lane2-jwt-filter",       target: "lane2-order-controller", type: "smoothstep", style: { stroke: "#f78166", strokeWidth: 1.5 } },
  { id: "e2-2", source: "lane2-order-controller", target: "lane2-order-service",    type: "smoothstep", style: { stroke: "#58a6ff", strokeWidth: 1.5 } },
  { id: "e2-3", source: "lane2-order-service",    target: "lane2-order-repository", type: "smoothstep", style: { stroke: "#a371f7", strokeWidth: 1.5 } },
  // 레인 3
  { id: "e3-1", source: "lane3-jwt-filter",       target: "lane3-order-controller", type: "smoothstep", style: { stroke: "#f78166", strokeWidth: 1.5 } },
  { id: "e3-2", source: "lane3-order-controller", target: "lane3-order-service",    type: "smoothstep", style: { stroke: "#58a6ff", strokeWidth: 1.5 } },
];

// ─── 새 노드 추가 시 기본 데이터 ──────────────────────────
const NODE_DEFAULTS: Record<string, Partial<FlowNodeData>> = {
  controller:    { annotations: ["@RestController", "@RequestMapping(\"/api\")"], methods: [{ name: "getAll", returnType: "ResponseEntity<List<?>>", params: [], annotations: ["@GetMapping"], httpMethod: "GET" }] },
  service:       { annotations: ["@Service"],                                     methods: [{ name: "findAll", returnType: "List<?>", params: [], annotations: [] }] },
  repository:    { annotations: ["@Repository"],                                  methods: [{ name: "findById", returnType: "Optional<?>", params: ["Long id"], annotations: [] }] },
  entity:        { annotations: ["@Entity", "@Table(name = \"table_name\")"],     methods: [] },
  interface:     { annotations: [],                                                methods: [{ name: "execute", returnType: "void", params: [], annotations: [] }] },
  configuration: { annotations: ["@Configuration"],                               methods: [{ name: "bean", returnType: "Object", params: [], annotations: ["@Bean"] }] },
};

// ─── 새 노드 팔레트 아이템 ────────────────────────────────
const PALETTE_ITEMS: { type: NodeType; label: string }[] = [
  { type: "controller",    label: "Controller" },
  { type: "service",       label: "Service" },
  { type: "repository",    label: "Repository" },
  { type: "entity",        label: "Entity" },
  { type: "interface",     label: "Interface" },
  { type: "configuration", label: "Config" },
];

export default function FlowCanvas() {
  const {
    nodes, edges,
    onNodesChange, onEdgesChange, onConnect,
    setSelectedNode, setNodes, setEdges, selectedNodeId,
    laneNavigationRequest,
  } = useStore();

  const [showPalette, setShowPalette] = useState(false);
  const [rfInstance, setRfInstance] = useState<ReactFlowInstance | null>(null);
  const [collapsedLanes, setCollapsedLanes] = useState<Set<string>>(new Set());

  // 항상 최신 nodes를 참조하는 ref — stale closure 방지용
  const nodesRef = React.useRef(nodes);
  nodesRef.current = nodes;

  // onInit을 useCallback으로 안정화 — 매 렌더마다 새 함수 생성 방지
  const handleInit = useCallback((instance: ReactFlowInstance<FlowNodeType, Edge>) => {
    setRfInstance(instance as unknown as ReactFlowInstance);
    requestAnimationFrame(() => instance.fitView({ padding: 0.2 }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 접힌 레인의 노드 숨김 + laneHeader에 isCollapsed 주입
  // hidden을 항상 명시적으로 설정해 스토어에 stale hidden:true가 남아도 올바르게 복원
  const displayNodes = useMemo(() => {
    return nodes.map((n) => {
      if (n.type === "laneHeader") {
        const d = n.data as unknown as LaneHeaderData;
        const lid = d.laneId ?? (n.id.endsWith("-header") ? n.id.slice(0, -7) : n.id);
        const isCollapsed = collapsedLanes.has(lid);
        return { ...n, data: { ...n.data, isCollapsed } };
      }
      const laneId = (n.data as FlowNodeData)?.laneId as string | undefined;
      if (laneId) {
        return { ...n, hidden: collapsedLanes.has(laneId) };
      }
      return n;
    });
  }, [nodes, collapsedLanes]);

  // 초기 데모 노드 로드
  useEffect(() => {
    if (nodes.length === 0) {
      setNodes(DEMO_NODES as FlowNodeType[]);
      setEdges(DEMO_EDGES);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Delete 키로 선택된 노드 삭제
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === "Delete" || e.key === "Backspace") && selectedNodeId) {
        // 입력 필드에 포커스가 있으면 무시
        const target = e.target as HTMLElement;
        if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;

        // 삭제 방지 타입 목록
        const NON_DELETABLE_TYPES = ["laneHeader", "laneDivider", "configGroup"];
        const node = nodes.find((n) => n.id === selectedNodeId);
        if (node?.type && NON_DELETABLE_TYPES.includes(node.type)) return;

        setNodes(nodes.filter((n) => n.id !== selectedNodeId));
        setEdges(edges.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId));
        setSelectedNode(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedNodeId, nodes, edges, setNodes, setEdges, setSelectedNode]);

  // laneNavigationRequest 변경 시 → 해당 레인으로 이동 + 자동 펼치기
  useEffect(() => {
    if (!rfInstance || !laneNavigationRequest) return;
    const { laneId } = laneNavigationRequest;

    // 1. 접혀 있으면 펼치기
    setCollapsedLanes((prev) => {
      if (!prev.has(laneId)) return prev;
      const next = new Set(prev);
      next.delete(laneId);
      return next;
    });

    // 2. 딜레이 후 setCenter (nodesRef.current으로 stale closure 방지)
    setTimeout(() => {
      try {
        const currentNodes = nodesRef.current;
        const laneNodes = currentNodes.filter((n) => {
          if (n.type === "laneHeader") {
            const d = n.data as unknown as LaneHeaderData;
            const lid = d.laneId ?? (n.id.endsWith("-header") ? n.id.slice(0, -7) : n.id);
            return lid === laneId;
          }
          return (n.data as FlowNodeData)?.laneId === laneId;
        });

        if (laneNodes.length === 0) return;

        const xs = laneNodes.map((n) => n.position.x);
        const ys = laneNodes.map((n) => n.position.y);
        const minX = Math.min(...xs);
        const minY = Math.min(...ys);
        const maxX = Math.max(...xs) + 240;
        const maxY = Math.max(...ys) + 180;

        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;
        const laneWidth = maxX - minX;
        const zoom = Math.min(1.2, Math.max(0.4, 900 / laneWidth));
        rfInstance.setCenter(centerX, centerY, { zoom, duration: 300 });
      } catch (e) {
        console.warn("[FlowForge] laneNavigation setCenter 오류:", e);
      }
    }, 150);
  }, [laneNavigationRequest, rfInstance]);

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      if (node.type === "laneHeader") {
        // laneHeader 클릭 → 접기/펼치기
        const d = node.data as unknown as LaneHeaderData;
        const laneId = d.laneId ?? (node.id.endsWith("-header") ? node.id.slice(0, -7) : node.id);

        // 현재 접혀있는지 확인
        const wasCollapsed = collapsedLanes.has(laneId);

        setCollapsedLanes((prev) => {
          const next = new Set(prev);
          if (next.has(laneId)) next.delete(laneId);
          else next.add(laneId);
          return next;
        });

        // 펼치는 경우: 해당 레인으로 이동
        if (wasCollapsed && rfInstance) {
          setTimeout(() => {
            try {
              const laneNodes = nodesRef.current.filter((n) => {
                if (n.type === "laneHeader") {
                  const nd = n.data as unknown as LaneHeaderData;
                  const lid = nd.laneId ?? (n.id.endsWith("-header") ? n.id.slice(0, -7) : n.id);
                  return lid === laneId;
                }
                return (n.data as FlowNodeData)?.laneId === laneId;
              });
              if (laneNodes.length === 0) return;
              const xs = laneNodes.map((n) => n.position.x);
              const ys = laneNodes.map((n) => n.position.y);
              const minX = Math.min(...xs);
              const minY = Math.min(...ys);
              const maxX = Math.max(...xs) + 240;
              const maxY = Math.max(...ys) + 180;
              const centerX = (minX + maxX) / 2;
              const centerY = (minY + maxY) / 2;
              const laneWidth = maxX - minX;
              const zoom = Math.min(1.2, Math.max(0.4, 900 / laneWidth));
              rfInstance.setCenter(centerX, centerY, { zoom, duration: 300 });
            } catch (e) {
              console.warn("[FlowForge] setCenter 오류:", e);
            }
          }, 150);
        }

        // 접는 경우: 남은 보이는 노드들에 맞게 viewport 재조정
        // fitView() 는 width/height 미측정 노드 포함 시 NaN viewport를 유발하므로
        // 명시적으로 visible 노드 bounds를 직접 계산한 뒤 fitBounds 로 적용한다.
        if (!wasCollapsed && rfInstance) {
          setTimeout(() => {
            try {
              const newCollapsed = new Set(collapsedLanes);
              newCollapsed.add(laneId);

              const visibleNodes = nodesRef.current.filter((n) => {
                const nLaneId = (n.data as FlowNodeData)?.laneId as string | undefined;
                if (!nLaneId) return true;
                return !newCollapsed.has(nLaneId);
              });

              // width / height 가 확정된 노드만 bounds 계산에 사용 (NaN 제외)
              const measured = visibleNodes.filter(
                (n) =>
                  typeof n.width === "number" && !isNaN(n.width) &&
                  typeof n.height === "number" && !isNaN(n.height)
              );

              if (measured.length === 0) return;

              const xs = measured.flatMap((n) => [n.position.x, n.position.x + (n.width ?? 0)]);
              const ys = measured.flatMap((n) => [n.position.y, n.position.y + (n.height ?? 0)]);
              const minX = Math.min(...xs);
              const minY = Math.min(...ys);
              const w = Math.max(...xs) - minX;
              const h = Math.max(...ys) - minY;

              // 유효한 bounds인 경우에만 fitBounds 호출
              if (w > 0 && h > 0 && isFinite(minX) && isFinite(minY)) {
                rfInstance.fitBounds(
                  { x: minX, y: minY, width: w, height: h },
                  { duration: 300, padding: 0.15 }
                );
              }
            } catch (e) {
              console.warn("[FlowForge] fitBounds 오류:", e);
            }
          }, 80);
        }

        setSelectedNode(node.id);
        return;
      }
      setSelectedNode(node.id);
    },
    [collapsedLanes, rfInstance, setSelectedNode]
  );

  const onPaneClick = useCallback(() => {
    setSelectedNode(null);
    setShowPalette(false);
  }, [setSelectedNode]);

  // 새 노드 추가
  const addNode = useCallback((nodeType: NodeType) => {
    const id = `${nodeType}-${Date.now()}`;
    const label = `New${NODE_TYPE_LABELS[nodeType] ?? nodeType}`;
    const defaults = NODE_DEFAULTS[nodeType] ?? { annotations: [], methods: [] };

    const newNode: FlowNodeType = {
      id,
      type: "flowNode",
      position: {
        x: 200 + Math.random() * 300,
        y: 100 + Math.random() * 200,
      },
      data: {
        label,
        nodeType,
        packageName: "com.example",
        annotations: defaults.annotations ?? [],
        methods: defaults.methods ?? [],
      },
    };

    setNodes([...nodes, newNode]);
    setSelectedNode(id);
    setShowPalette(false);
  }, [nodes, setNodes, setSelectedNode]);

  return (
    <div style={{ width: "100%", height: "100%" }}>
      <ReactFlow
        nodes={displayNodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={(changes) => onNodesChange(changes as Parameters<typeof onNodesChange>[0])}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        onInit={handleInit}
        defaultEdgeOptions={{
          type: "smoothstep",
          style: { stroke: "#30363d", strokeWidth: 1.5 },
        }}
        style={{ background: "var(--bg-base)" }}
      >
        {/* 점선 그리드 배경 */}
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="#30363d"
        />

        {/* 컨트롤 버튼 */}
        <Controls />

        {/* 미니맵 */}
        <MiniMap
          nodeColor={(node) => {
            const data = node.data as unknown as FlowNodeData;
            return data?.nodeType ? NODE_COLORS[data.nodeType] : "#30363d";
          }}
          style={{ background: "var(--bg-card)" }}
          zoomable
          pannable
        />

        {/* 노드 추가 팔레트 */}
        <Panel position="top-right">
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "6px" }}>
            {/* 팔레트 토글 버튼 */}
            <button
              onClick={() => setShowPalette((v) => !v)}
              style={{
                padding: "5px 10px",
                background: showPalette ? "var(--color-controller)" : "var(--bg-card)",
                border: "var(--border-width) solid var(--border)",
                borderRadius: "var(--radius-badge)",
                color: showPalette ? "#fff" : "var(--text-secondary)",
                fontSize: "11px",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "4px",
                boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
              }}
            >
              <span style={{ fontSize: "14px" }}>+</span>
              <span>노드 추가</span>
            </button>

            {/* 팔레트 드롭다운 */}
            {showPalette && (
              <div
                style={{
                  background: "var(--bg-card)",
                  border: "var(--border-width) solid var(--border)",
                  borderRadius: "var(--radius-md)",
                  boxShadow: "0 4px 16px rgba(0,0,0,0.4)",
                  overflow: "hidden",
                }}
              >
                {PALETTE_ITEMS.map(({ type, label }) => (
                  <button
                    key={type}
                    onClick={() => addNode(type)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "7px 14px",
                      width: "100%",
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      textAlign: "left",
                      borderBottom: "var(--border-width) solid var(--border)",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "var(--bg-hover)")}
                    onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: NODE_COLORS[type],
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        fontSize: "11px",
                        color: NODE_COLORS[type],
                        fontWeight: 500,
                      }}
                    >
                      {label}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* 선택된 노드가 있을 때 삭제 힌트 */}
            {selectedNodeId && (
              <div
                style={{
                  padding: "3px 8px",
                  background: "rgba(247, 129, 102, 0.1)",
                  border: "var(--border-width) solid rgba(247, 129, 102, 0.3)",
                  borderRadius: "var(--radius-badge)",
                  fontSize: "10px",
                  color: "var(--color-middleware)",
                }}
              >
                Del 키로 삭제
              </div>
            )}
          </div>
        </Panel>
      </ReactFlow>
    </div>
  );
}
