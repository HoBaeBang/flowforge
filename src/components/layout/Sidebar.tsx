import React, { useState } from "react";
import { useStore } from "@/store";
import { startReverseparse } from "@/components/parse/ParseProgressModal";
import { HTTP_METHOD_COLORS } from "@/types";
import { readFile, isTauri } from "@/lib/tauri";

// ─── Props ────────────────────────────────────────────────
interface SidebarProps {
  width: number;
}

// ─── 실제 디렉토리 트리 노드 타입 ────────────────────────────
interface DirTreeNode {
  name: string;
  fullPath: string;
  children: Record<string, DirTreeNode>;
  files: Array<{ name: string; path: string; extension: string }>;
}


// ─── 파일 확장자별 아이콘 ─────────────────────────────────────
function getFileIcon(name: string, ext: string): string {
  const n = name.toLowerCase();
  if (n === "pom.xml") return "⚙️";
  if (n === "dockerfile") return "🐳";
  if (n === "docker-compose.yml" || n === "docker-compose.yaml") return "🐳";
  if (n === ".gitignore" || n === ".gitattributes") return "🔒";
  if (n === "readme.md") return "📖";
  if (n === "makefile" || n === "jenkinsfile") return "🔧";
  switch (ext) {
    case "java":       return "☕";
    case "kt": case "kts": return "🔷";
    case "xml":        return "📋";
    case "yml": case "yaml": return "📋";
    case "properties": return "🔧";
    case "gradle":     return "⚙️";
    case "toml":       return "📋";
    case "json":       return "📦";
    case "md": case "mdx": return "📝";
    case "sql":        return "🗄️";
    case "ts": case "tsx": return "🔵";
    case "js": case "jsx": return "🟡";
    case "py":         return "🐍";
    case "sh": case "bash": return "⌨️";
    case "rs":         return "🦀";
    case "go":         return "🐹";
    case "env":        return "🔐";
    case "html": case "htm": return "🌐";
    case "css": case "scss": return "🎨";
    default:           return "📄";
  }
}

// ─── 실제 디렉토리 트리 빌더 ─────────────────────────────────
function buildDirectoryTree(
  files: Array<{ name: string; path: string; extension: string }>,
  projectPath: string
): DirTreeNode {
  const sep = "/";
  const base = projectPath.endsWith(sep) ? projectPath.slice(0, -1) : projectPath;
  const rootName = base.split(sep).pop() ?? base;
  const root: DirTreeNode = { name: rootName, fullPath: base, children: {}, files: [] };

  for (const file of files) {
    const relativePath = file.path.startsWith(base + sep)
      ? file.path.slice(base.length + 1)
      : file.path;
    const parts = relativePath.split(sep).filter(Boolean);
    if (parts.length === 0) continue;

    let cur = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i];
      if (!cur.children[part]) {
        const parentPath = cur.fullPath + sep + part;
        cur.children[part] = { name: part, fullPath: parentPath, children: {}, files: [] };
      }
      cur = cur.children[part];
    }
    cur.files.push({ name: parts[parts.length - 1], path: file.path, extension: file.extension });
  }
  return root;
}

// ─── 탭 정의 ─────────────────────────────────────────────
const TABS = ["파일", "구조", "의존성"] as const;
type TabType = typeof TABS[number];

// ─── Sidebar 컴포넌트 ─────────────────────────────────────────
export default function Sidebar({ width }: SidebarProps) {
  // 현재 활성 탭 상태
  const [activeTab, setActiveTab] = useState<TabType>("파일");
  // 검색 입력 상태
  const [searchQuery, setSearchQuery] = useState("");
  // 상단 뷰 전환 상태 (파일 탭에서만 사용)
  const [sidebarView, setSidebarView] = useState<"file" | "api">("file");
  // 펼쳐진 패키지 상태 (기본값: 모두 접힘 — 클릭 시 펼쳐짐)
  const [expandedPackages, setExpandedPackages] = useState<Set<string>>(new Set());
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);

  // store에서 필요한 상태 가져오기
  const {
    nodes,
    projectFiles,
    projectPath,
    parseProgress,
    selectedNodeId,
    setSelectedNode,
    setParseProgress,
    setProjectPath,
    setNodes,
    setEdges,
    setProjectFiles,
    setRawParseOutput,
    diagramMode,
    requestLaneNavigation,
    setCode,
    setFilePath,
    setViewMode,
    panel,
  } = useStore();

  // ─── 프로젝트 열기 핸들러 ──────────────────────────────────
  const handleOpenProject = () => {
    startReverseparse(
      setParseProgress,
      setProjectPath,
      setNodes,
      setEdges,
      setProjectFiles,
      setRawParseOutput
    );
  };

  // ─── 파일 클릭 핸들러 ──────────────────────────────────────
  const handleFileClick = async (filePath: string, _ext: string) => {
    setSelectedFilePath(filePath);
    if (!isTauri()) return;
    try {
      const content = await readFile(filePath);
      setCode(content);
      setFilePath(filePath);
      // flow 전용 모드라면 split으로 전환해 코드 에디터가 보이도록
      if (panel.viewMode === "flow") {
        setViewMode("split");
      }
    } catch (e) {
      console.warn("[FlowForge] 파일 읽기 실패:", e);
    }
  };

  // ─── API 뷰 렌더링 ────────────────────────────────────────
  const renderApiView = () => {
    // API 플로우 모드: laneHeader 노드에서 엔드포인트 수집
    if (diagramMode === "api-flow") {
      const query = searchQuery.toLowerCase();
      const laneHeaders = nodes
        .filter((n) => n.type === "laneHeader")
        .filter((n) => {
          if (!query) return true;
          const d = n.data as unknown as { method: string; path: string };
          return d.method.toLowerCase().includes(query) || d.path.toLowerCase().includes(query);
        });
      if (laneHeaders.length === 0) {
        return (
          <div style={{ padding: "24px 8px", textAlign: "center", color: "var(--text-muted)", fontSize: "11px" }}>
            API 엔드포인트가 없습니다
          </div>
        );
      }
      return (
        <>
          {laneHeaders.map((node) => {
            const d = node.data as unknown as { method: string; path: string; color: string };
            const color = HTTP_METHOD_COLORS[d.method as keyof typeof HTTP_METHOD_COLORS] ?? d.color ?? "var(--text-muted)";
            const isSelected = node.id === selectedNodeId;
            return (
              <div
                key={node.id}
                onClick={() => {
                  setSelectedNode(node.id);
                  const d = node.data as unknown as { laneId?: string };
                  const laneId = d.laneId ?? (node.id.endsWith("-header") ? node.id.slice(0, -7) : node.id);
                  requestLaneNavigation(laneId);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "5px 8px",
                  cursor: "pointer",
                  background: isSelected ? `${color}15` : "transparent",
                  borderLeft: isSelected ? `2px solid ${color}` : "2px solid transparent",
                }}
                onMouseEnter={(e) => { if (!isSelected) e.currentTarget.style.background = "var(--bg-hover)"; }}
                onMouseLeave={(e) => { if (!isSelected) e.currentTarget.style.background = "transparent"; }}
              >
                <span
                  style={{
                    color,
                    fontSize: "10px",
                    fontWeight: 700,
                    minWidth: "45px",
                    flexShrink: 0,
                  }}
                >
                  {d.method}
                </span>
                <span
                  style={{
                    color: "var(--text-secondary)",
                    fontSize: "11px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontFamily: "monospace",
                  }}
                >
                  {d.path}
                </span>
              </div>
            );
          })}
        </>
      );
    }

    // 구조 모드: 컨트롤러 노드에서 httpMethod 메서드 스캔
    const query = searchQuery.toLowerCase();
    const endpoints: Array<{ nodeId: string; httpMethod: string; path: string }> = [];
    for (const node of nodes) {
      const methods = node.data.methods;
      if (Array.isArray(methods)) {
        for (const method of methods) {
          if (method.httpMethod) {
            const classPath = (node.data.classPath as string | undefined) ?? "";
            const methodPath = (method.path as string | undefined) ?? "";
            const fullPath = methodPath
              ? `${classPath}${methodPath.startsWith("/") ? methodPath : "/" + methodPath}`
              : classPath || `/${node.data.label}`;
            if (!query || (method.httpMethod as string).toLowerCase().includes(query) || fullPath.toLowerCase().includes(query)) {
              endpoints.push({ nodeId: node.id, httpMethod: method.httpMethod as string, path: fullPath });
            }
          }
        }
      }
    }

    if (endpoints.length === 0) {
      return (
        <div style={{ padding: "24px 8px", textAlign: "center", color: "var(--text-muted)", fontSize: "11px" }}>
          Controller 노드가 없습니다
        </div>
      );
    }

    return (
      <>
        {endpoints.map((ep, idx) => {
          const color = HTTP_METHOD_COLORS[ep.httpMethod as keyof typeof HTTP_METHOD_COLORS] ?? "var(--text-muted)";
          return (
            <div
              key={`${ep.nodeId}-${idx}`}
              onClick={() => setSelectedNode(ep.nodeId)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                padding: "4px 8px",
                cursor: "pointer",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "var(--bg-hover)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
            >
              <span style={{ color, fontSize: "10px", fontWeight: 700, minWidth: "45px", flexShrink: 0 }}>
                {ep.httpMethod}
              </span>
              <span style={{ color: "var(--text-secondary)", fontSize: "11px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {ep.path}
              </span>
            </div>
          );
        })}
      </>
    );
  };

  // ─── 실제 디렉토리 트리 렌더링 ───────────────────────────
  const renderDirectoryTree = () => {
    if (projectFiles.length === 0 || !projectPath) {
      return (
        <div style={{ padding: "24px 8px", textAlign: "center", color: "var(--text-muted)", fontSize: "11px" }}>
          {nodes.length > 0 ? "파일 목록을 불러오는 중..." : "노드가 없습니다"}
        </div>
      );
    }

    const allFiles = projectFiles.map((f) => ({ name: f.name, path: f.path, extension: f.extension }));
    const filtered = searchQuery
      ? allFiles.filter((f) => f.name.toLowerCase().includes(searchQuery.toLowerCase()))
      : allFiles;

    if (filtered.length === 0) {
      return (
        <div style={{ padding: "24px 8px", textAlign: "center", color: "var(--text-muted)", fontSize: "11px" }}>
          검색 결과가 없습니다
        </div>
      );
    }

    const tree = buildDirectoryTree(filtered, projectPath);

    const renderDirNode = (node: DirTreeNode, depth: number): React.ReactNode => {
      const isRoot = depth === 0;
      const childKeys = Object.keys(node.children).sort();
      const isCollapsed = !expandedPackages.has(node.fullPath);

      return (
        <div key={node.fullPath}>
          {/* 디렉토리 행 (루트도 표시) */}
          <div
            onClick={() => {
              const next = new Set(expandedPackages);
              if (next.has(node.fullPath)) next.delete(node.fullPath);
              else next.add(node.fullPath);
              setExpandedPackages(next);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              padding: `4px 8px 2px ${8 + depth * 12}px`,
              color: isRoot ? "var(--text-secondary)" : "var(--text-muted)",
              fontSize: isRoot ? "11px" : "10px",
              fontWeight: 600,
              cursor: "pointer",
              userSelect: "none" as const,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = "var(--text-primary)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = isRoot ? "var(--text-secondary)" : "var(--text-muted)"; }}
          >
            <span style={{ fontSize: "8px", minWidth: "10px", opacity: 0.7 }}>
              {isCollapsed ? "▶" : "▼"}
            </span>
            <span>📁</span>
            <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {node.name}
            </span>
            {(childKeys.length + node.files.length) > 0 && (
              <span style={{ opacity: 0.4, flexShrink: 0, fontSize: "10px" }}>
                {childKeys.length + node.files.length}
              </span>
            )}
          </div>

          {!isCollapsed && (
            <>
              {childKeys.map((key) => renderDirNode(node.children[key], depth + 1))}
              {node.files.map((file) => (
                <div
                  key={file.path}
                  onClick={() => handleFileClick(file.path, file.extension)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                    padding: `3px 8px 3px ${8 + (depth + 1) * 12}px`,
                    color: selectedFilePath === file.path ? "var(--text-primary)" : "var(--text-secondary)",
                    fontSize: "11px",
                    cursor: "pointer",
                    borderRadius: "4px",
                    margin: "0 4px",
                    background: selectedFilePath === file.path ? "var(--bg-hover)" : "transparent",
                  }}
                  onMouseEnter={(e) => { if (selectedFilePath !== file.path) e.currentTarget.style.background = "var(--bg-hover)"; }}
                  onMouseLeave={(e) => { if (selectedFilePath !== file.path) e.currentTarget.style.background = "transparent"; }}
                >
                  <span style={{ fontSize: "10px" }}>{getFileIcon(file.name, file.extension)}</span>
                  <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {file.name}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      );
    };

    return (
      <>
        <div style={{ padding: "4px 8px", color: "var(--text-muted)", fontSize: "10px" }}>
          {filtered.length}개 파일
        </div>
        {renderDirNode(tree, 0)}
      </>
    );
  };

  // ─── 파일 탭 콘텐츠 렌더링 ────────────────────────────────
  const renderFileContent = () => {
    if (sidebarView === "api") {
      return renderApiView();
    }

    // sidebarView === "file": 실제 디렉토리 트리
    if (projectPath && projectFiles.length > 0) {
      return renderDirectoryTree();
    }

    // 프로젝트 경로도 없으면 안내 메시지 표시
    if (!projectPath) {
      return (
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px 12px",
            gap: "8px",
            color: "var(--text-muted)",
            textAlign: "center",
          }}
        >
          <span style={{ fontSize: "24px" }}>📂</span>
          <div style={{ fontSize: "11px", lineHeight: 1.6 }}>
            프로젝트를 열어주세요
          </div>
          <div style={{ fontSize: "10px", opacity: 0.7 }}>
            하단 버튼을 클릭하거나<br />Java/Kotlin 프로젝트 폴더를 선택하세요
          </div>
        </div>
      );
    }

    // projectPath는 있지만 파일 스캔이 진행 중인 경우
    if (parseProgress.status === "running") {
      return (
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px 12px",
            gap: "8px",
            color: "var(--text-muted)",
            textAlign: "center",
          }}
        >
          <span style={{ fontSize: "20px" }}>⟳</span>
          <div style={{ fontSize: "11px" }}>파일 스캔 중...</div>
        </div>
      );
    }

    return (
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 12px",
          gap: "8px",
          color: "var(--text-muted)",
          textAlign: "center",
        }}
      >
        <span style={{ fontSize: "24px" }}>📁</span>
        <div style={{ fontSize: "11px", lineHeight: 1.6 }}>프로젝트를 다시 열어주세요</div>
        <div style={{ fontSize: "10px", opacity: 0.7 }}>파일 목록을 불러오지 못했습니다</div>
      </div>
    );
  };

  // ─── 탭별 콘텐츠 분기 ────────────────────────────────────
  const renderTabContent = () => {
    if (activeTab === "구조" || activeTab === "의존성") {
      return (
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px 12px",
            gap: "8px",
            color: "var(--text-muted)",
            textAlign: "center",
          }}
        >
          <span style={{ fontSize: "20px" }}>🚧</span>
          <div style={{ fontSize: "11px" }}>개발 중</div>
          <div style={{ fontSize: "10px", opacity: 0.7 }}>
            곧 제공될 예정입니다
          </div>
        </div>
      );
    }

    // "파일" 탭
    return (
      <>
        {/* 상단 뷰 전환 버튼 (파일 / API) */}
        <div
          style={{
            display: "flex",
            gap: "4px",
            padding: "6px 8px",
            borderBottom: "var(--border-width) solid var(--border)",
          }}
        >
          {(["file", "api"] as const).map((view) => {
            const isActive = sidebarView === view;
            const label = view === "file" ? "📁 파일" : "⚡ API";
            return (
              <button
                key={view}
                onClick={() => setSidebarView(view)}
                style={{
                  padding: "3px 10px",
                  border: isActive
                    ? "var(--border-width) solid var(--border)"
                    : "var(--border-width) solid transparent",
                  borderRadius: "var(--radius-badge)",
                  background: isActive ? "var(--bg-elevated)" : "transparent",
                  color: isActive ? "var(--text-primary)" : "var(--text-muted)",
                  fontSize: "11px",
                  fontWeight: isActive ? 600 : 400,
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* 검색 입력창 (항상 표시, placeholder는 뷰에 따라 변경) */}
        <div style={{ padding: "6px 8px", borderBottom: "var(--border-width) solid var(--border)" }}>
          <input
            type="text"
            placeholder={sidebarView === "file" ? "파일 검색..." : "API 검색 (method, path)..."}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: "100%",
              padding: "4px 8px",
              background: "var(--bg-elevated)",
              border: "var(--border-width) solid var(--border)",
              borderRadius: "var(--radius-badge)",
              color: "var(--text-primary)",
              fontSize: "11px",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
        </div>

        {/* 파일 트리 / API 목록 영역 */}
        <div style={{ flex: 1, overflowY: "auto", padding: "4px 0" }}>
          {renderFileContent()}
        </div>
      </>
    );
  };

  return (
    <div
      style={{
        width,
        flexShrink: 0,
        background: "var(--bg-card)",
        borderRight: "var(--border-width) solid var(--border)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* 탭 헤더 */}
      <div
        style={{
          display: "flex",
          borderBottom: "var(--border-width) solid var(--border)",
          padding: "0 4px",
          gap: "2px",
        }}
      >
        {TABS.map((tab) => {
          const isActive = tab === activeTab;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: "6px 10px",
                border: "none",
                background: "transparent",
                color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                fontSize: "11px",
                fontWeight: isActive ? 600 : 400,
                cursor: "pointer",
                borderBottom: isActive
                  ? "1.5px solid var(--color-controller)"
                  : "1.5px solid transparent",
              }}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* 탭 콘텐츠 */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
        {renderTabContent()}
      </div>

      {/* 하단 — 프로젝트 열기 버튼 */}
      <div
        style={{
          padding: "8px",
          borderTop: "var(--border-width) solid var(--border)",
        }}
      >
        <button
          onClick={handleOpenProject}
          style={{
            width: "100%",
            padding: "6px 0",
            background: "var(--bg-elevated)",
            border: "var(--border-width) solid var(--border)",
            borderRadius: "var(--radius-badge)",
            color: "var(--text-secondary)",
            fontSize: "11px",
            cursor: "pointer",
          }}
        >
          📂 프로젝트 열기
        </button>
      </div>
    </div>
  );
}
