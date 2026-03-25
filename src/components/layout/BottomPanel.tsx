// BottomPanel — 터미널/콘솔/빌드 탭 패널
import { useState, useEffect, useRef } from "react";
import { useStore } from "@/store";
import { generateCode } from "@/lib/codeGenerator";
import type { Language } from "@/lib/codeGenerator";

// 탭 타입 정의
type TabName = "터미널" | "콘솔" | "빌드";

// 로그 라인 타입 정의
interface LogLine {
  prefix: "FlowForge" | "INFO" | "WARN" | "ERROR" | "plain";
  text: string;
}

// 터미널 출력 라인 타입 정의
interface TerminalLine {
  type: "output" | "input" | "response";
  text: string;
}

interface BottomPanelProps {
  height: number;
}

// 탭별 활성 색상
const TAB_COLORS: Record<TabName, string> = {
  터미널: "var(--color-repository)",
  콘솔:   "var(--color-controller)",
  빌드:   "var(--color-service)",
};

// 로그 prefix별 색상
function getPrefixColor(prefix: LogLine["prefix"]): string {
  switch (prefix) {
    case "FlowForge": return "var(--color-controller)";
    case "INFO":      return "var(--color-repository)";
    case "WARN":      return "var(--color-entity)";
    case "ERROR":     return "var(--color-middleware)";
    default:          return "var(--text-secondary)";
  }
}

// 로그 라인 렌더링 컴포넌트
function LogLineItem({ line }: { line: LogLine }) {
  if (line.prefix === "plain") {
    return (
      <div style={{ color: "var(--text-secondary)", lineHeight: "1.6" }}>
        {line.text}
      </div>
    );
  }

  const label = `[${line.prefix}]`;
  return (
    <div style={{ lineHeight: "1.6" }}>
      <span
        style={{
          color: getPrefixColor(line.prefix),
          fontWeight: line.prefix === "FlowForge" ? 600 : 400,
          marginRight: "6px",
        }}
      >
        {label}
      </span>
      <span style={{ color: "var(--text-secondary)" }}>{line.text}</span>
    </div>
  );
}

// ─── 콘솔 탭 ────────────────────────────────────────────────
function ConsoleTab() {
  const nodes        = useStore((s) => s.nodes);
  const edges        = useStore((s) => s.edges);
  const projectPath  = useStore((s) => s.projectPath);
  const projectFiles = useStore((s) => s.projectFiles);

  // store 정보를 기반으로 로그 라인을 동적으로 계산
  const lines: LogLine[] = (() => {
    // 노드 타입별 카운트 집계
    const typeCounts: Record<string, number> = {};
    for (const node of nodes) {
      const t = node.data.nodeType;
      typeCounts[t] = (typeCounts[t] ?? 0) + 1;
    }

    // 타입별 요약 문자열 생성
    const typeLabel =
      Object.entries(typeCounts)
        .map(([t, c]) => {
          // 표시용 레이블: 첫 글자 대문자
          const label = t.charAt(0).toUpperCase() + t.slice(1);
          return `${label}: ${c}`;
        })
        .join(", ") || "없음";

    // 순환 의존 검출 (단순 DFS)
    const hasCycle = (() => {
      const adj: Record<string, string[]> = {};
      for (const e of edges) {
        if (!adj[e.source]) adj[e.source] = [];
        adj[e.source].push(e.target);
      }
      const visited = new Set<string>();
      const inStack = new Set<string>();

      function dfs(id: string): boolean {
        visited.add(id);
        inStack.add(id);
        for (const next of adj[id] ?? []) {
          if (!visited.has(next) && dfs(next)) return true;
          if (inStack.has(next)) return true;
        }
        inStack.delete(id);
        return false;
      }

      for (const node of nodes) {
        if (!visited.has(node.id) && dfs(node.id)) return true;
      }
      return false;
    })();

    return [
      { prefix: "FlowForge", text: "프로젝트 분석 완료" },
      { prefix: "INFO",      text: `노드: ${nodes.length}개 (${typeLabel})` },
      { prefix: "INFO",      text: `의존성 엣지: ${edges.length}개` },
      { prefix: "INFO",      text: `순환 의존: ${hasCycle ? "감지됨" : "없음"}` },
      { prefix: "INFO",      text: `프로젝트 경로: ${projectPath ?? "(없음)"}` },
      { prefix: "INFO",      text: `스캔된 파일: ${projectFiles.length}개` },
    ] as LogLine[];
  })();

  return (
    <div
      style={{
        flex: 1,
        overflowY: "auto",
        padding: "8px 12px",
        fontFamily: "monospace",
        fontSize: "11px",
        background: "var(--bg-base)",
      }}
    >
      {lines.map((line, i) => (
        <LogLineItem key={i} line={line} />
      ))}
    </div>
  );
}

// ─── 빌드 탭 ────────────────────────────────────────────────
function BuildTab() {
  const nodes    = useStore((s) => s.nodes);
  const edges    = useStore((s) => s.edges);
  const language = useStore((s) => s.language) as Language;

  // 각 노드에 대해 코드 생성 후 줄 수 계산
  const buildLines: LogLine[] = nodes.map((node) => {
    const code      = generateCode(node.data, language, edges, nodes);
    const lineCount = code.split("\n").length;
    const ext       = language === "kotlin" ? "kt" : "java";
    const fileName  = `${node.data.label}.${ext}`;
    return {
      prefix: "plain" as const,
      text:   `[빌드] ${fileName} → 생성 완료 (${lineCount}줄)`,
    };
  });

  const summaryLine: LogLine =
    nodes.length === 0
      ? { prefix: "WARN", text: "생성할 노드가 없습니다." }
      : { prefix: "FlowForge", text: `총 ${nodes.length}개 파일 생성 완료` };

  return (
    <div
      style={{
        flex: 1,
        overflowY: "auto",
        padding: "8px 12px",
        fontFamily: "monospace",
        fontSize: "11px",
        background: "var(--bg-base)",
      }}
    >
      <LogLineItem line={summaryLine} />
      {buildLines.map((line, i) => (
        <LogLineItem key={i} line={line} />
      ))}
    </div>
  );
}

// ─── 터미널 탭 ──────────────────────────────────────────────
function TerminalTab() {
  const [input, setInput]       = useState("");
  const [history, setHistory]   = useState<TerminalLine[]>([
    { type: "output", text: "FlowForge 터미널 (데모 모드)" },
    { type: "output", text: "타우리 앱 실행 시 실제 터미널 연동 예정" },
    { type: "output", text: '명령어를 입력하면 "명령 실행 불가" 안내가 표시됩니다.' },
  ]);
  const bottomRef = useRef<HTMLDivElement>(null);

  // 새 줄 추가 시 자동 스크롤
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;

    const cmd = input.trim();
    setHistory((prev) => [
      ...prev,
      { type: "input",    text: `$ ${cmd}` },
      { type: "response", text: "명령 실행 불가: 데스크탑 앱에서 실행하세요" },
    ]);
    setInput("");
  }

  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-base)",
        overflow: "hidden",
      }}
    >
      {/* 출력 영역 */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "8px 12px",
          fontFamily: "monospace",
          fontSize: "11px",
        }}
      >
        {history.map((line, i) => (
          <div
            key={i}
            style={{
              lineHeight: "1.6",
              color:
                line.type === "input"
                  ? "var(--color-repository)"
                  : line.type === "response"
                  ? "var(--color-entity)"
                  : "var(--text-secondary)",
            }}
          >
            {line.text}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* 프롬프트 입력창 */}
      <form
        onSubmit={handleSubmit}
        style={{
          display: "flex",
          alignItems: "center",
          borderTop: "var(--border-width) solid var(--border)",
          padding: "4px 12px",
          flexShrink: 0,
          gap: "6px",
        }}
      >
        <span
          style={{
            fontFamily: "monospace",
            fontSize: "11px",
            color: "var(--color-repository)",
            userSelect: "none",
          }}
        >
          $
        </span>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="명령어 입력..."
          style={{
            flex: 1,
            background: "transparent",
            border: "none",
            outline: "none",
            fontFamily: "monospace",
            fontSize: "11px",
            color: "var(--text-primary)",
          }}
        />
      </form>
    </div>
  );
}

// ─── BottomPanel 메인 컴포넌트 ──────────────────────────────
export default function BottomPanel({ height }: BottomPanelProps) {
  // 기본 탭은 "콘솔"
  const [activeTab, setActiveTab] = useState<TabName>("콘솔");

  const TABS: TabName[] = ["터미널", "콘솔", "빌드"];

  return (
    <div
      style={{
        height,
        flexShrink: 0,
        background: "var(--bg-base)",
        borderTop: "var(--border-width) solid var(--border)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      {/* 탭 헤더 */}
      <div
        style={{
          display: "flex",
          background: "var(--bg-card)",
          borderBottom: "var(--border-width) solid var(--border)",
          padding: "0 8px",
          gap: "4px",
          flexShrink: 0,
        }}
      >
        {TABS.map((tab) => {
          const isActive = tab === activeTab;
          return (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: "5px 10px",
                border: "none",
                background: "transparent",
                color: isActive ? "var(--text-primary)" : "var(--text-secondary)",
                fontSize: "11px",
                fontWeight: isActive ? 600 : 400,
                cursor: "pointer",
                borderBottom: isActive
                  ? `1.5px solid ${TAB_COLORS[tab]}`
                  : "1.5px solid transparent",
              }}
            >
              {tab}
            </button>
          );
        })}
      </div>

      {/* 탭 콘텐츠 */}
      {activeTab === "콘솔"   && <ConsoleTab />}
      {activeTab === "빌드"   && <BuildTab />}
      {activeTab === "터미널" && <TerminalTab />}
    </div>
  );
}
