import { create } from "zustand";
import { type Node, type Edge, addEdge, applyNodeChanges, applyEdgeChanges, type Connection, type NodeChange, type EdgeChange } from "@xyflow/react";
import type { FlowNodeData, ViewMode, PanelState, ProjectFile, ParseProgress } from "@/types";
import type { ParseOutput } from "@/lib/nodeConverter";

export type FlowNode = Node<FlowNodeData>;

// ─── Flow 그래프 상태 ─────────────────────────────────────────
interface FlowState {
  nodes: FlowNode[];
  edges: Edge[];
  selectedNodeId: string | null;
  laneNavigationRequest: { laneId: string; counter: number } | null;
  onNodesChange: (changes: NodeChange<FlowNode>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  setSelectedNode: (id: string | null) => void;
  setNodes: (nodes: FlowNode[]) => void;
  setEdges: (edges: Edge[]) => void;
  updateNodeData: (id: string, data: Partial<FlowNodeData>) => void;
  requestLaneNavigation: (laneId: string) => void;
}

// ─── 에디터 상태 ─────────────────────────────────────────────
interface EditorState {
  code: string;
  language: string;
  filePath: string | null;
  isModified: boolean;
  navigateRequest: { filePath: string; lineNumber: number; methodName?: string; nodeId?: string } | null;
  setCode: (code: string) => void;
  setLanguage: (lang: string) => void;
  setFilePath: (path: string | null) => void;
  setNavigateRequest: (req: { filePath: string; lineNumber: number; methodName?: string; nodeId?: string } | null) => void;
}

// ─── 레이아웃 상태 ───────────────────────────────────────────
interface LayoutState {
  panel: PanelState;
  setViewMode: (mode: ViewMode) => void;
  setPanelSize: (key: keyof PanelState, value: number | boolean) => void;
  toggleLeft: () => void;
  toggleRight: () => void;
  toggleBottom: () => void;
}

// ─── 프로젝트 상태 ───────────────────────────────────────────
interface ProjectState {
  projectPath: string | null;
  openFiles: ProjectFile[];
  projectFiles: ProjectFile[];
  parseProgress: ParseProgress;
  setProjectPath: (path: string) => void;
  setParseProgress: (progress: Partial<ParseProgress>) => void;
  setProjectFiles: (files: ProjectFile[]) => void;
}

// ─── 다이어그램 모드 상태 ─────────────────────────────────────
interface DiagramState {
  diagramMode: "api-flow" | "structure";
  rawParseOutput: ParseOutput | null;
  selectedFlowMethodName: string | null;
  selectedFlowNodeId: string | null;
  showFlowInspector: boolean;
  setDiagramMode: (mode: "api-flow" | "structure") => void;
  setRawParseOutput: (output: ParseOutput | null) => void;
  setSelectedFlowMethodName: (name: string | null) => void;
  setSelectedFlowNodeId: (id: string | null) => void;
  setShowFlowInspector: (show: boolean) => void;
}

// ─── 동기화 상태 ─────────────────────────────────────────────
interface SyncState {
  isSyncing: boolean;
  lastSyncAt: number | null;
  syncDirection: "code-to-flow" | "flow-to-code" | null;
  setSyncing: (syncing: boolean, direction?: SyncState["syncDirection"]) => void;
}

// ─── 전체 스토어 ─────────────────────────────────────────────
type FlowForgeStore = FlowState & EditorState & LayoutState & ProjectState & DiagramState & SyncState;

export const useStore = create<FlowForgeStore>((set, get) => ({
  // Flow 상태
  nodes: [],
  edges: [],
  selectedNodeId: null,
  laneNavigationRequest: null,
  onNodesChange: (changes) =>
    set({ nodes: applyNodeChanges(changes, get().nodes) }),
  onEdgesChange: (changes) =>
    set({ edges: applyEdgeChanges(changes, get().edges) }),
  onConnect: (connection) =>
    set({ edges: addEdge(connection, get().edges) }),
  setSelectedNode: (id) => set({ selectedNodeId: id }),
  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),
  updateNodeData: (id, data) =>
    set((s) => ({
      nodes: s.nodes.map((n) =>
        n.id === id ? { ...n, data: { ...n.data, ...data } } : n
      ),
    })),
  requestLaneNavigation: (laneId) =>
    set((s) => ({
      laneNavigationRequest: { laneId, counter: (s.laneNavigationRequest?.counter ?? 0) + 1 },
    })),

  // 에디터 상태
  code: "// FlowForge에 오신 것을 환영합니다\n// 프로젝트를 열거나 새 플로우를 시작하세요\n",
  language: "java",
  filePath: null,
  isModified: false,
  navigateRequest: null,
  setCode: (code) => set({ code, isModified: true }),
  setLanguage: (language) => set({ language }),
  setFilePath: (filePath) => set({ filePath, isModified: false }),
  setNavigateRequest: (req) => set({ navigateRequest: req }),

  // 레이아웃 상태
  panel: {
    leftWidth: 240,
    rightWidth: 280,
    bottomHeight: 200,
    viewMode: "split",
    leftCollapsed: false,
    rightCollapsed: false,
    bottomCollapsed: true,
  },
  setViewMode: (mode) =>
    set((s) => ({ panel: { ...s.panel, viewMode: mode } })),
  setPanelSize: (key, value) =>
    set((s) => ({ panel: { ...s.panel, [key]: value } })),
  toggleLeft: () =>
    set((s) => ({ panel: { ...s.panel, leftCollapsed: !s.panel.leftCollapsed } })),
  toggleRight: () =>
    set((s) => ({ panel: { ...s.panel, rightCollapsed: !s.panel.rightCollapsed } })),
  toggleBottom: () =>
    set((s) => ({ panel: { ...s.panel, bottomCollapsed: !s.panel.bottomCollapsed } })),

  // 프로젝트 상태
  projectPath: null,
  openFiles: [],
  projectFiles: [],
  parseProgress: { step: 0, total: 5, message: "", status: "idle" },
  setProjectPath: (path) => set({ projectPath: path }),
  setParseProgress: (progress) =>
    set((s) => ({ parseProgress: { ...s.parseProgress, ...progress } })),
  setProjectFiles: (files) => set({ projectFiles: files }),

  // 다이어그램 모드
  diagramMode: "api-flow" as const,
  rawParseOutput: null,
  selectedFlowMethodName: null,
  selectedFlowNodeId: null,
  showFlowInspector: false,
  setDiagramMode: (mode) => set({ diagramMode: mode }),
  setRawParseOutput: (output) => set({ rawParseOutput: output }),
  setSelectedFlowMethodName: (name) => set({ selectedFlowMethodName: name }),
  setSelectedFlowNodeId: (id) => set({ selectedFlowNodeId: id }),
  setShowFlowInspector: (show) => set({ showFlowInspector: show }),

  // 동기화 상태
  isSyncing: false,
  lastSyncAt: null,
  syncDirection: null,
  setSyncing: (syncing, direction = null) =>
    set({ isSyncing: syncing, syncDirection: direction, lastSyncAt: syncing ? null : Date.now() }),
}));
