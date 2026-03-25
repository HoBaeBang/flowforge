import type { ParseProgress } from "@/types";
import { useStore, type FlowNode } from "@/store";
import type { Edge } from "@xyflow/react";
import { scanProject, openProjectDialog, isTauri, type ProjectFile } from "@/lib/tauri";
import { invoke } from "@tauri-apps/api/core";
import type { ParseOutput } from "@/lib/nodeConverter";
import { buildApiFlowLanes } from "@/lib/flowLaneBuilder";
import type { Node } from "@xyflow/react";

type SetParseProgress = (progress: Partial<ParseProgress>) => void;
type SetProjectPath = (path: string) => void;
type SetNodes = (nodes: FlowNode[]) => void;
type SetEdges = (edges: Edge[]) => void;
type SetProjectFiles = (files: ProjectFile[]) => void;
type SetRawParseOutput = (output: ParseOutput | null) => void;

// 5단계 파이프라인 라벨
const PARSE_STEPS = [
  { label: "파일 구조 스캔",    icon: "📂" },
  { label: "AST 파싱",         icon: "🌳" },
  { label: "의존성 그래프 추출", icon: "🔗" },
  { label: "AI 노드 분류",      icon: "✦" },
  { label: "플로우 레이아웃 생성", icon: "🗺" },
];

export default function ParseProgressModal() {
  const { parseProgress, setParseProgress } = useStore();

  if (parseProgress.status === "idle") return null;

  const isRunning = parseProgress.status === "running";
  const isDone    = parseProgress.status === "done";
  const isError   = parseProgress.status === "error";

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}
    >
      <div
        style={{
          background: "var(--bg-card)",
          border: "var(--border-width) solid var(--border)",
          borderRadius: "var(--radius-lg)",
          padding: "32px",
          width: "480px",
          boxShadow: "0 16px 48px rgba(0,0,0,0.6)",
        }}
      >
        {/* 헤더 */}
        <div style={{ marginBottom: "24px" }}>
          <div
            style={{
              fontSize: "15px",
              fontWeight: 700,
              color: "var(--text-primary)",
              marginBottom: "4px",
            }}
          >
            {isDone ? "✅ 파싱 완료" : isError ? "❌ 파싱 오류" : "⟳ 프로젝트 분석 중..."}
          </div>
          <div style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
            {parseProgress.message}
          </div>
        </div>

        {/* 진행 바 */}
        <div
          style={{
            height: "4px",
            background: "var(--bg-elevated)",
            borderRadius: "2px",
            marginBottom: "20px",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              height: "100%",
              width: `${(parseProgress.step / parseProgress.total) * 100}%`,
              background: isError
                ? "var(--color-middleware)"
                : "linear-gradient(90deg, var(--color-controller), var(--color-service))",
              borderRadius: "2px",
              transition: "width 0.4s ease",
            }}
          />
        </div>

        {/* 단계 목록 */}
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {PARSE_STEPS.map((step, i) => {
            const stepNum = i + 1;
            const isCompleted = parseProgress.step > stepNum;
            const isCurrent   = parseProgress.step === stepNum && isRunning;
            const isPending   = parseProgress.step < stepNum;

            return (
              <div
                key={step.label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "8px 12px",
                  background: isCurrent ? "var(--bg-hover)" : "transparent",
                  borderRadius: "var(--radius-sm)",
                  border: isCurrent
                    ? "var(--border-width) solid var(--color-controller)"
                    : "var(--border-width) solid transparent",
                  transition: "all 0.2s",
                }}
              >
                {/* 상태 아이콘 */}
                <span style={{ fontSize: "14px", width: "20px", textAlign: "center" }}>
                  {isCompleted ? "✅" : isCurrent ? "⟳" : step.icon}
                </span>

                {/* 단계 번호 */}
                <span
                  style={{
                    fontSize: "10px",
                    color: "var(--text-muted)",
                    width: "16px",
                    flexShrink: 0,
                  }}
                >
                  {stepNum}.
                </span>

                {/* 단계 이름 */}
                <span
                  style={{
                    fontSize: "12px",
                    color: isCompleted
                      ? "var(--color-repository)"
                      : isCurrent
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                    fontWeight: isCurrent ? 600 : 400,
                    flex: 1,
                  }}
                >
                  {step.label}
                </span>

                {/* 상태 텍스트 */}
                {isCurrent && (
                  <span
                    className="sync-indicator"
                    style={{ fontSize: "10px", color: "var(--color-controller)" }}
                  >
                    진행 중
                  </span>
                )}
                {isCompleted && (
                  <span style={{ fontSize: "10px", color: "var(--color-repository)" }}>
                    완료
                  </span>
                )}
                {isPending && (
                  <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                    대기
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* 완료/오류 시 버튼 */}
        {(isDone || isError) && (
          <div style={{ marginTop: "20px", display: "flex", justifyContent: "flex-end" }}>
            <button
              onClick={() => setParseProgress({ status: "idle", step: 0 })}
              style={{
                padding: "6px 16px",
                background: isDone ? "#238636" : "var(--bg-elevated)",
                border: "var(--border-width) solid var(--border)",
                borderRadius: "var(--radius-badge)",
                color: "var(--text-primary)",
                fontSize: "12px",
                cursor: "pointer",
              }}
            >
              {isDone ? "플로우 보기" : "닫기"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// 리버스 파싱 트리거 함수 (외부에서 호출)
export async function startReverseparse(
  setParseProgress: SetParseProgress,
  setProjectPath: SetProjectPath,
  setNodes?: SetNodes,
  setEdges?: SetEdges,
  setProjectFiles?: SetProjectFiles,
  setRawParseOutput?: SetRawParseOutput
) {
  const projectPath = await openProjectDialog();
  if (!projectPath) return;

  setParseProgress({ status: "running", step: 1, message: "파일 구조 스캔 중..." });

  try {
    // 1단계: 파일 구조 스캔
    const scanResult = await scanProject(projectPath);

    // 스캔 성공 후에만 projectPath 설정 — 실패 시 store에 null 유지
    setProjectPath(projectPath);

    // 스캔된 전체 파일 목록을 store에 저장
    if (setProjectFiles) {
      setProjectFiles(scanResult.files);
    }

    const javaFiles = scanResult.files
      .filter((f) => f.extension === "java" || f.extension === "kt")
      .map((f) => f.path);

    setParseProgress({
      step: 2,
      message: `AST 파싱 중... (${scanResult.totalCount}개 파일, Java/Kotlin: ${javaFiles.length}개)`,
    });
    await delay(200);

    // 2~3단계: AST 파싱 + 의존성 그래프 (Tauri 환경에서만 실행)
    let parseOutput: ParseOutput | null = null;
    if (isTauri() && javaFiles.length > 0) {
      parseOutput = await invoke<ParseOutput>("parse_java_files", { paths: javaFiles });
    }

    setParseProgress({ step: 3, message: "의존성 그래프 추출 중..." });
    await delay(300);

    // 4단계: 노드 분류
    setParseProgress({
      step: 4,
      message: parseOutput
        ? `AI 노드 분류 중... (${parseOutput.total_classes}개 클래스 감지)`
        : "AI 노드 분류 중...",
    });
    await delay(400);

    // 5단계: 레이아웃 생성
    setParseProgress({ step: 5, message: "플로우 레이아웃 생성 중..." });

    if (parseOutput && setNodes && setEdges) {
      const result = buildApiFlowLanes(parseOutput);
      const allNodes: Node[] = [...result.laneNodes, ...result.configNodes];
      setNodes(allNodes as FlowNode[]);
      setEdges(result.laneEdges);
      if (setRawParseOutput) {
        setRawParseOutput(parseOutput);
      }
    }

    await delay(300);
    setParseProgress({
      step: 5,
      status: "done",
      message: parseOutput
        ? `파싱 완료! ${parseOutput.total_classes}개 노드, ${parseOutput.total_edges}개 연결`
        : "파싱이 완료되었습니다!",
    });
  } catch (err) {
    setParseProgress({
      status: "error",
      message: `오류 발생: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
