import type { ViewMode } from "@/types";
import { useStore, type FlowNode } from "@/store";
import { startReverseparse } from "@/components/parse/ParseProgressModal";
import { buildApiFlowLanes } from "@/lib/flowLaneBuilder";
import type { Node } from "@xyflow/react";

interface TopbarProps {
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

export default function Topbar({ viewMode, onViewModeChange }: TopbarProps) {
  const {
    isSyncing, toggleLeft, toggleRight, toggleBottom, panel,
    language, setLanguage,
    setParseProgress, setProjectPath, setNodes, setEdges, setProjectFiles,
    projectPath,
    diagramMode, setDiagramMode, rawParseOutput, setRawParseOutput,
    showFlowInspector, setShowFlowInspector,
  } = useStore();

  // 언어 전환 시 에디터 언어 설정 변경
  const handleLanguageToggle = () => {
    setLanguage(language === "java" ? "kotlin" : "java");
  };

  // 프로젝트 열기
  const handleOpenProject = () => {
    startReverseparse(setParseProgress, setProjectPath, setNodes, setEdges, setProjectFiles, setRawParseOutput);
  };

  // 다이어그램 모드 전환
  const handleDiagramModeChange = (mode: "api-flow" | "structure") => {
    if (!rawParseOutput || mode === diagramMode) return;
    setDiagramMode(mode);
    const result = buildApiFlowLanes(rawParseOutput);
    if (mode === "api-flow") {
      const allNodes: Node[] = [...result.laneNodes, ...result.configNodes];
      setNodes(allNodes as FlowNode[]);
      setEdges(result.laneEdges);
    } else {
      setNodes(result.structureNodes as FlowNode[]);
      setEdges(result.structureEdges);
    }
  };

  return (
    <div
      style={{
        height: "var(--topbar-height)",
        background: "var(--bg-card)",
        borderBottom: "var(--border-width) solid var(--border)",
        display: "flex",
        alignItems: "center",
        padding: "0 8px",
        gap: "8px",
        flexShrink: 0,
        userSelect: "none",
      }}
    >
      {/* 로고 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "6px",
          marginRight: "8px",
        }}
      >
        <span
          style={{
            fontSize: "16px",
            background: "var(--logo-gradient)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            fontWeight: 700,
          }}
        >
          ⬡
        </span>
        <span
          style={{
            fontSize: "13px",
            fontWeight: 600,
            background: "var(--logo-gradient)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}
        >
          FlowForge
        </span>
      </div>

      {/* 사이드바 토글 */}
      <button
        className="icon-btn"
        onClick={toggleLeft}
        title={panel.leftCollapsed ? "사이드바 열기" : "사이드바 닫기"}
        style={{ color: panel.leftCollapsed ? "var(--text-muted)" : "var(--text-secondary)" }}
      >
        ☰
      </button>

      {/* 프로젝트 열기 버튼 */}
      <button
        onClick={handleOpenProject}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "4px",
          padding: "3px 10px",
          background: "var(--bg-elevated)",
          border: "var(--border-width) solid var(--border)",
          borderRadius: "var(--radius-badge)",
          color: projectPath ? "var(--text-primary)" : "var(--text-secondary)",
          fontSize: "11px",
          cursor: "pointer",
          maxWidth: "160px",
          overflow: "hidden",
        }}
        title={projectPath ?? "프로젝트 열기"}
      >
        <span>📂</span>
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {projectPath
            ? projectPath.split("/").pop()
            : "프로젝트 열기"}
        </span>
      </button>

      {/* 다이어그램 모드 토글 */}
      {rawParseOutput && (
        <div
          style={{
            display: "flex",
            background: "var(--bg-elevated)",
            border: "var(--border-width) solid var(--border)",
            borderRadius: "var(--radius-badge)",
            padding: "2px",
            gap: "2px",
          }}
        >
          {(["api-flow", "structure"] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => handleDiagramModeChange(mode)}
              style={{
                padding: "2px 10px",
                borderRadius: "3px",
                border: "none",
                cursor: "pointer",
                fontSize: "11px",
                fontWeight: 500,
                background: diagramMode === mode ? "var(--bg-hover)" : "transparent",
                color: diagramMode === mode ? "var(--color-controller)" : "var(--text-secondary)",
                transition: "all 0.15s",
              }}
            >
              {mode === "api-flow" ? "⚡ API 플로우" : "🗺 구조"}
            </button>
          ))}
        </div>
      )}

      <div style={{ flex: 1 }} />

      {/* Flow Inspector 토글 */}
      {(viewMode === "code" || viewMode === "split") && (
        <button
          onClick={() => setShowFlowInspector(!showFlowInspector)}
          title="Flow Inspector 토글"
          style={{
            padding: "4px 8px",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-badge)",
            background: showFlowInspector ? "var(--color-service)" + "22" : "transparent",
            color: showFlowInspector ? "var(--color-service)" : "var(--text-muted)",
            fontSize: "10px",
            cursor: "pointer",
            fontWeight: showFlowInspector ? 600 : 400,
          }}
        >
          ⚡ Flow
        </button>
      )}

      {/* 뷰 모드 토글 */}
      <div
        style={{
          display: "flex",
          background: "var(--bg-elevated)",
          border: "var(--border-width) solid var(--border)",
          borderRadius: "var(--radius-badge)",
          padding: "2px",
          gap: "2px",
        }}
      >
        {(["flow", "split", "code"] as ViewMode[]).map((mode) => (
          <button
            key={mode}
            onClick={() => onViewModeChange(mode)}
            style={{
              padding: "2px 10px",
              borderRadius: "3px",
              border: "none",
              cursor: "pointer",
              fontSize: "11px",
              fontWeight: 500,
              background: viewMode === mode ? "var(--bg-hover)" : "transparent",
              color: viewMode === mode ? "var(--text-primary)" : "var(--text-secondary)",
              transition: "all 0.15s",
            }}
          >
            {mode === "flow" ? "플로우" : mode === "split" ? "분할" : "코드"}
          </button>
        ))}
      </div>

      <div style={{ flex: 1 }} />

      {/* 동기화 상태 */}
      {isSyncing && (
        <span
          className="sync-indicator"
          style={{
            fontSize: "11px",
            color: "var(--color-repository)",
            display: "flex",
            alignItems: "center",
            gap: "4px",
          }}
        >
          <span>⟳</span>
          <span>동기화 중...</span>
        </span>
      )}

      {/* 언어 전환 토글 */}
      <button
        onClick={handleLanguageToggle}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "4px",
          padding: "3px 10px",
          background: language === "kotlin" ? "rgba(163, 113, 247, 0.1)" : "rgba(88, 166, 255, 0.1)",
          border: `var(--border-width) solid ${language === "kotlin" ? "var(--color-service)" : "var(--color-controller)"}`,
          borderRadius: "var(--radius-badge)",
          color: language === "kotlin" ? "var(--color-service)" : "var(--color-controller)",
          fontSize: "11px",
          fontWeight: 600,
          cursor: "pointer",
          fontFamily: "monospace",
        }}
        title={`언어 전환 (현재: ${language === "java" ? "Java" : "Kotlin"})`}
      >
        {language === "java" ? "☕ Java" : "🎯 Kotlin"}
      </button>

      {/* 우측 패널 토글 */}
      <button
        className="icon-btn"
        onClick={toggleRight}
        title={panel.rightCollapsed ? "속성 패널 열기" : "속성 패널 닫기"}
      >
        ⊞
      </button>

      {/* 하단 패널 토글 */}
      <button
        className="icon-btn"
        onClick={toggleBottom}
        title={panel.bottomCollapsed ? "터미널 열기" : "터미널 닫기"}
      >
        ⊟
      </button>
    </div>
  );
}
