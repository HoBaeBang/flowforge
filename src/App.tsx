import React, { useCallback, useRef, useState } from "react";
import { useStore } from "@/store";
import Topbar from "@/components/layout/Topbar";
import Sidebar from "@/components/layout/Sidebar";
import RightPanel from "@/components/layout/RightPanel";
import BottomPanel from "@/components/layout/BottomPanel";
import FlowCanvas from "@/components/canvas/FlowCanvas";
import CodeEditor from "@/components/editor/CodeEditor";
import FlowInspectorPanel from "@/components/editor/FlowInspectorPanel";
import SyncToast from "@/components/ui/SyncToast";
import WelcomeScreen from "@/components/ui/WelcomeScreen";
import ParseProgressModal from "@/components/parse/ParseProgressModal";
import { useSyncEngine } from "@/hooks/useSyncEngine";
import "@xyflow/react/dist/style.css";

// ─── Error Boundary ─────────────────────────────────────────────
// 렌더링 오류 발생 시 전체 앱이 검은 화면이 되는 현상 방지
class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[FlowForge] 렌더링 오류:", error.message);
    console.error("[FlowForge] 컴포넌트 스택:", info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "#0d1117",
            color: "#f0f6fc",
            padding: "32px",
            fontFamily: "monospace",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div style={{ fontSize: "16px", fontWeight: 700, color: "#f78166" }}>
            ⚠ 렌더링 오류가 발생했습니다
          </div>
          <pre
            style={{
              fontSize: "12px",
              color: "#ffa657",
              background: "#161b22",
              padding: "16px",
              borderRadius: "8px",
              overflow: "auto",
              maxHeight: "300px",
              border: "1px solid #30363d",
            }}
          >
            {this.state.error.message}
          </pre>
          <button
            onClick={() => this.setState({ error: null })}
            style={{
              padding: "8px 20px",
              width: "fit-content",
              background: "#238636",
              border: "1px solid #2ea043",
              borderRadius: "6px",
              color: "#fff",
              fontSize: "13px",
              cursor: "pointer",
            }}
          >
            다시 시도
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const { panel, setViewMode, projectPath, parseProgress, setPanelSize, showFlowInspector } = useStore();
  const { handleCodeChange } = useSyncEngine(); // 파일 감시 + 양방향 동기화 초기화
  const { viewMode, leftCollapsed, rightCollapsed, bottomCollapsed } = panel;

  const leftWidth = leftCollapsed ? 0 : panel.leftWidth;
  const rightWidth = rightCollapsed ? 0 : panel.rightWidth;
  const bottomHeight = bottomCollapsed ? 0 : panel.bottomHeight;

  const [centerSplit, setCenterSplit] = useState(50); // canvas width percentage in split mode
  const centerContainerRef = useRef<HTMLDivElement>(null);

  // ─── 패널 리사이즈 핸들러 ──────────────────────────────────
  const makeResizeHandler = useCallback((
    key: "leftWidth" | "rightWidth" | "bottomHeight",
    direction: "horizontal" | "vertical",
    sign: 1 | -1,
    min: number,
    max: number,
  ) => (e: React.MouseEvent) => {
    e.preventDefault();
    const startPos = direction === "horizontal" ? e.clientX : e.clientY;
    const startVal = panel[key] as number;

    const onMove = (ev: MouseEvent) => {
      const pos = direction === "horizontal" ? ev.clientX : ev.clientY;
      const delta = (pos - startPos) * sign;
      const next = Math.min(max, Math.max(min, startVal + delta));
      setPanelSize(key, next);
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [panel, setPanelSize]);

  const handleCenterResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const container = centerContainerRef.current;
    if (!container) return;
    const totalWidth = container.offsetWidth;
    const startSplit = centerSplit;

    const onMove = (ev: MouseEvent) => {
      const deltaX = ev.clientX - startX;
      const deltaPercent = (deltaX / totalWidth) * 100;
      setCenterSplit(Math.min(80, Math.max(20, startSplit + deltaPercent)));
    };
    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
    };
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
  }, [centerSplit]);

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100vw",
        height: "100vh",
        background: "var(--bg-base)",
        overflow: "hidden",
      }}
    >
      {/* 탑바 */}
      <Topbar viewMode={viewMode} onViewModeChange={setViewMode} />

      {/* 메인 영역 */}
      <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
        {/* 좌측 사이드바 */}
        {!leftCollapsed && (
          <>
            <Sidebar width={leftWidth} />
            <ResizeHandle
              cursor="col-resize"
              onMouseDown={makeResizeHandler("leftWidth", "horizontal", 1, 160, 480)}
            />
          </>
        )}

        {/* 중앙 에디터 영역 */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            overflow: "hidden",
          }}
        >
          {/* 에디터/캔버스 */}
          <div ref={centerContainerRef} style={{ display: "flex", flex: 1, overflow: "hidden" }}>
            {(viewMode === "flow" || viewMode === "split") && (
              <div
                style={{
                  flexShrink: 0,
                  width: viewMode === "split" ? `${centerSplit}%` : viewMode === "flow" ? "100%" : undefined,
                  overflow: "hidden",
                }}
              >
                <FlowCanvas />
              </div>
            )}

            {viewMode === "split" && (
              <ResizeHandle cursor="col-resize" onMouseDown={handleCenterResize} />
            )}

            {(viewMode === "code" || viewMode === "split") && (
              <div
                style={{
                  flex: 1,
                  width: viewMode === "code" ? "100%" : undefined,
                  borderLeft: viewMode === "split" ? "var(--border-width) solid var(--border)" : undefined,
                  overflow: "hidden",
                  display: "flex",
                }}
              >
                {showFlowInspector && (
                  <FlowInspectorPanel side="input" width={160} />
                )}
                <div style={{ flex: 1, overflow: "hidden" }}>
                  <CodeEditor onCodeChange={handleCodeChange} />
                </div>
                {showFlowInspector && (
                  <FlowInspectorPanel side="output" width={140} />
                )}
              </div>
            )}
          </div>

          {/* 하단 패널 */}
          {!bottomCollapsed && (
            <>
              <ResizeHandle
                cursor="row-resize"
                onMouseDown={makeResizeHandler("bottomHeight", "vertical", -1, 80, 480)}
              />
              <BottomPanel height={bottomHeight} />
            </>
          )}
        </div>

        {/* 우측 패널 */}
        {!rightCollapsed && (
          <>
            <ResizeHandle
              cursor="col-resize"
              onMouseDown={makeResizeHandler("rightWidth", "horizontal", -1, 160, 560)}
            />
            <RightPanel width={rightWidth} />
          </>
        )}
      </div>

      {/* 동기화 토스트 */}
      <SyncToast />

      {/* 리버스 파싱 진행 모달 */}
      <ParseProgressModal />

      {/* 웰컴 스크린 (프로젝트 미열림 + 파싱 idle 상태) */}
      {!projectPath && parseProgress.status === "idle" && (
        <div
          style={{
            position: "absolute",
            inset: "var(--topbar-height) 0 0 0",
            zIndex: 100,
          }}
        >
          <WelcomeScreen />
        </div>
      )}
    </div>
  );
}

// ─── 리사이즈 핸들 컴포넌트 ──────────────────────────────────────
function ResizeHandle({ onMouseDown, cursor }: {
  onMouseDown: (e: React.MouseEvent) => void;
  cursor: "col-resize" | "row-resize";
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={ref}
      onMouseDown={onMouseDown}
      onMouseEnter={() => { if (ref.current) ref.current.style.background = "var(--color-controller)"; }}
      onMouseLeave={() => { if (ref.current) ref.current.style.background = "transparent"; }}
      style={{
        flexShrink: 0,
        width: cursor === "col-resize" ? "4px" : "100%",
        height: cursor === "row-resize" ? "4px" : "100%",
        cursor,
        background: "transparent",
        transition: "background 0.15s",
        zIndex: 10,
      }}
    />
  );
}

// ─── Error Boundary로 App 감싸기 ─────────────────────────────────
export function AppWithErrorBoundary() {
  return (
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}
