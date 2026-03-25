// FlowForge 핵심 타입 정의

// ─── 노드 타입 ───────────────────────────────────────────────
export type NodeType =
  | "controller"
  | "service"
  | "repository"
  | "entity"
  | "middleware"
  | "interface"
  | "abstractClass"
  | "configuration"
  | "database"
  | "externalApi"
  | "messageBroker"
  | "cache";

// 노드 타입별 색상 팔레트
export const NODE_COLORS: Record<NodeType, string> = {
  controller:    "#58a6ff",
  service:       "#a371f7",
  repository:    "#3fb950",
  entity:        "#e3b341",
  middleware:    "#f78166",
  interface:     "#38bdf8",
  abstractClass: "#c4b5fd",
  configuration: "#fbbf24",
  database:      "#22d3ee",
  externalApi:   "#fb923c",
  messageBroker: "#f472b6",
  cache:         "#818cf8",
};

export const NODE_TYPE_LABELS: Record<NodeType, string> = {
  controller:    "Controller",
  service:       "Service",
  repository:    "Repository",
  entity:        "Entity",
  middleware:    "Middleware",
  interface:     "Interface",
  abstractClass: "Abstract",
  configuration: "Config",
  database:      "Database",
  externalApi:   "External API",
  messageBroker: "Message Broker",
  cache:         "Cache",
};

// ─── 포트(Port) 타입 ─────────────────────────────────────────
export type PortType = "input" | "output" | "error" | "async";

export const PORT_COLORS: Record<PortType, string> = {
  input:  "#58a6ff",
  output: "#3fb950",
  error:  "#f78166",
  async:  "#f778ba",
};

// ─── 엣지(Edge) 타입 ─────────────────────────────────────────
export type EdgeType =
  | "dependency"
  | "implements"
  | "extends"
  | "conditional"
  | "async"
  | "dbQuery"
  | "httpCall"
  | "cache";

// ─── 노드 데이터 구조 ─────────────────────────────────────────
export interface MethodInfo {
  name: string;
  returnType: string;
  params: string[];
  annotations: string[];
  httpMethod?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  path?: string;
  lineNumber?: number;
}

// @xyflow/react 요구사항: data 타입은 Record<string, unknown>을 확장해야 함
export interface FlowNodeData extends Record<string, unknown> {
  label: string;
  nodeType: NodeType;
  packageName?: string;
  annotations: string[];
  methods: MethodInfo[];
  filePath?: string;
  isSelected?: boolean;
  profile?: string;
  sharedCount?: number;   // 몇 개 플로우에서 공유되는지 (없으면 표시 안 함)
  laneId?: string;        // 속한 swim lane ID (API 엔드포인트 식별자)
  classPath?: string;         // 클래스 레벨 @RequestMapping 경로
  highlightedMethod?: string; // swim lane에서 강조할 메서드명
}

// ─── HTTP 메서드 색상 ─────────────────────────────────────────
export const HTTP_METHOD_COLORS = {
  GET:    "#3fb950",
  POST:   "#58a6ff",
  PUT:    "#e3b341",
  DELETE: "#f78166",
  PATCH:  "#a371f7",
} as const;

// ─── 레이아웃 패널 상태 ───────────────────────────────────────
export type ViewMode = "flow" | "code" | "split";

export interface PanelState {
  leftWidth: number;
  rightWidth: number;
  bottomHeight: number;
  viewMode: ViewMode;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  bottomCollapsed: boolean;
}

// ─── 프로젝트 파일 (스캔 결과 + 에디터 탭 상태) ─────────────
export interface ProjectFile {
  path: string;
  name: string;
  extension: string;
  size: number;
  language?: string;
  isOpen?: boolean;
  isModified?: boolean;
}

export interface ParseProgress {
  step: number;
  total: number;
  message: string;
  status: "idle" | "running" | "done" | "error";
}
