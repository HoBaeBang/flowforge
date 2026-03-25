import { useState, useRef, useEffect, KeyboardEvent } from "react";
import { useStore } from "@/store";
import { NODE_COLORS, NODE_TYPE_LABELS } from "@/types";
import type { MethodInfo, FlowNodeData, NodeType } from "@/types";
import { generateCode } from "@/lib/codeGenerator";

interface RightPanelProps {
  width: number;
}

// ─── AI 채팅 메시지 타입 ─────────────────────────────────────
interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

// 공통 입력 필드 스타일
const inputStyle: React.CSSProperties = {
  background: "var(--bg-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius-badge)",
  color: "var(--text-primary)",
  padding: "3px 8px",
  fontSize: "11px",
  width: "100%",
  boxSizing: "border-box",
};

// 섹션 라벨 스타일
const sectionLabelStyle: React.CSSProperties = {
  fontSize: "10px",
  color: "var(--text-muted)",
  fontWeight: 600,
  textTransform: "uppercase",
  letterSpacing: "0.05em",
  marginBottom: "4px",
};

// ─── 규칙 기반 AI 응답 유틸 함수 ─────────────────────────────

// 노드 타입별 역할 설명
function getNodeDescription(nodeType: NodeType): string {
  const descriptions: Record<string, string> = {
    controller: "HTTP 요청을 받아 처리하고 응답을 반환하는 API 엔드포인트",
    service: "비즈니스 로직을 구현하고 트랜잭션을 관리하는 서비스 레이어",
    repository: "데이터베이스와 상호작용하는 데이터 액세스 레이어",
    entity: "데이터베이스 테이블과 매핑되는 영속성 도메인 객체",
    middleware: "요청/응답 파이프라인에서 공통 로직을 처리하는",
    interface: "구현 계약을 정의하는 인터페이스",
    configuration: "Spring Bean 및 애플리케이션 설정을 정의하는",
  };
  return descriptions[nodeType] ?? "비즈니스 로직을 구현하는";
}

// 노드 타입별 메서드 추가 제안
function getMethodSuggestions(nodeType: NodeType): string {
  const suggestions: Record<string, string> = {
    controller:
      "- `getAll()` — 전체 목록 조회 (GET)\n- `getById(id)` — 단건 조회 (GET)\n- `create(dto)` — 생성 (POST)\n- `update(id, dto)` — 수정 (PUT)\n- `delete(id)` — 삭제 (DELETE)",
    service:
      "- `findAll()` — 전체 조회\n- `findById(id)` — ID 조회\n- `create(dto)` — 생성 및 유효성 검사\n- `update(id, dto)` — 업데이트\n- `delete(id)` — 삭제",
    repository:
      "- `findByName(name)` — 이름으로 조회\n- `findAllByStatus(status)` — 상태별 조회\n- `existsById(id)` — 존재 여부 확인",
    entity:
      "- `onCreate()` — 생성 전처리 (@PrePersist)\n- `onUpdate()` — 업데이트 전처리 (@PreUpdate)",
  };
  return suggestions[nodeType] ?? "- 비즈니스 로직에 맞는 메서드를 추가하세요.";
}

// 노드 구조 분석 후 리팩토링 제안 생성
function getRefactoringTips(node: FlowNodeData): string {
  const tips: string[] = [];

  if ((node.methods ?? []).length > 10) {
    tips.push(
      "⚠️ 메서드가 너무 많습니다. 단일 책임 원칙에 따라 클래스를 분리하는 것을 고려하세요."
    );
  }
  if ((node.annotations ?? []).length === 0 && node.nodeType !== "interface") {
    tips.push(
      "💡 어노테이션이 없습니다. Spring 어노테이션을 추가하여 명시적으로 역할을 선언하세요."
    );
  }
  if (!node.packageName) {
    tips.push(
      "📦 패키지가 정의되지 않았습니다. 적절한 패키지로 클래스를 구조화하세요."
    );
  }
  if (tips.length === 0) {
    tips.push("✅ 구조가 양호합니다. 현재 구현을 유지하세요.");
  }

  return `**리팩토링 제안:**\n\n${tips.join("\n")}`;
}

// 사용자 메시지와 선택 노드를 기반으로 규칙 기반 응답 생성
function generateAIResponse(userMessage: string, nodeData?: FlowNodeData): string {
  const msg = userMessage.toLowerCase();

  if (msg.includes("설명") || msg.includes("describe")) {
    if (!nodeData) return "노드를 선택하면 상세 분석을 제공합니다.";
    return (
      `**${nodeData.label}** 분석:\n\n` +
      `- **타입**: ${NODE_TYPE_LABELS[nodeData.nodeType]}\n` +
      `- **패키지**: ${nodeData.packageName ?? "미정의"}\n` +
      `- **어노테이션**: ${nodeData.annotations.join(", ") || "없음"}\n` +
      `- **메서드 수**: ${nodeData.methods.length}개\n\n` +
      `이 클래스는 ${getNodeDescription(nodeData.nodeType)} 역할을 합니다.`
    );
  }

  if (msg.includes("메서드") || msg.includes("method")) {
    if (!nodeData) return "노드를 선택하세요.";
    const suggestions = getMethodSuggestions(nodeData.nodeType);
    return `**${nodeData.label}**에 추가할 수 있는 메서드:\n\n${suggestions}`;
  }

  if (msg.includes("의존성") || msg.includes("depend")) {
    return "의존성 분석은 플로우 캔버스의 엣지를 확인하세요. 순환 의존이 있으면 화살표가 빨간색으로 표시됩니다.";
  }

  if (msg.includes("리팩토링") || msg.includes("refactor")) {
    if (!nodeData) return "노드를 선택하세요.";
    return getRefactoringTips(nodeData);
  }

  return "안녕하세요! 노드를 선택하고 질문하시면 코드 분석을 도와드립니다.\n\n지원하는 기능:\n- 클래스 설명 및 분석\n- 메서드 추가 제안\n- 의존성 분석\n- 리팩토링 제안";
}

// ─── 마크다운 간이 렌더러 ─────────────────────────────────────
// **text** → <strong>, 줄 앞 - → 리스트 스타일로 변환 (외부 라이브러리 없이 구현)
function renderMarkdown(text: string): React.ReactNode[] {
  return text.split("\n").map((line, idx) => {
    // 불릿 리스트 처리
    const isBullet = line.startsWith("- ");
    const content = isBullet ? line.slice(2) : line;

    // **bold** 파싱
    const parts = content.split(/(\*\*[^*]+\*\*)/g).map((part, pIdx) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={pIdx}>{part.slice(2, -2)}</strong>;
      }
      // 백틱 인라인 코드 파싱
      const codeParts = part.split(/(`[^`]+`)/g).map((cp, cpIdx) => {
        if (cp.startsWith("`") && cp.endsWith("`")) {
          return (
            <code
              key={cpIdx}
              style={{
                background: "var(--bg-card)",
                borderRadius: "3px",
                padding: "0 3px",
                fontFamily: "monospace",
                fontSize: "10px",
              }}
            >
              {cp.slice(1, -1)}
            </code>
          );
        }
        return cp;
      });
      return <span key={pIdx}>{codeParts}</span>;
    });

    return (
      <div
        key={idx}
        style={{
          display: "flex",
          alignItems: "flex-start",
          gap: isBullet ? "4px" : 0,
          marginBottom: "2px",
        }}
      >
        {isBullet && (
          <span style={{ color: "var(--text-muted)", flexShrink: 0 }}>•</span>
        )}
        <span>{parts}</span>
      </div>
    );
  });
}

// ─── AI 탭 초기 환영 메시지 ───────────────────────────────────
const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "안녕하세요! FlowForge AI 어시스턴트입니다.\n\n노드를 선택하고 질문하시면 코드 분석을 도와드립니다.\n\n지원하는 기능:\n- 클래스 설명 및 분석\n- 메서드 추가 제안\n- 의존성 분석\n- 리팩토링 제안",
  timestamp: Date.now(),
};

// 선택 노드가 있을 때 표시되는 빠른 질문 프리셋
const PRESET_QUESTIONS = [
  "이 클래스 설명해줘",
  "메서드 추가 제안",
  "의존성 분석",
  "리팩토링 제안",
];

export default function RightPanel({ width }: RightPanelProps) {
  const { nodes, edges, selectedNodeId, updateNodeData, language, setCode } = useStore();
  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const data = selectedNode?.data;
  // Rust 파서에서 null로 반환될 수 있으므로 방어적 처리
  const safeAnnotations = (data?.annotations ?? []) as string[];
  const safeMethods = (data?.methods ?? []) as MethodInfo[];

  // 탭 상태: "props" | "ai"
  const [activeTab, setActiveTab] = useState<"props" | "ai">("props");

  // 새 어노테이션 입력 상태
  const [newAnnotation, setNewAnnotation] = useState("");

  // 새 메서드 입력 상태
  const [newMethodName, setNewMethodName] = useState("");
  const [newMethodReturnType, setNewMethodReturnType] = useState("void");

  // 아코디언 확장 메서드 인덱스
  const [expandedMethodIdx, setExpandedMethodIdx] = useState<number | null>(null);

  // ─── AI 채팅 상태 ─────────────────────────────────────────
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [isThinking, setIsThinking] = useState(false);

  // 메시지 스크롤 맨 아래 참조
  const messagesEndRef = useRef<HTMLDivElement>(null) as React.RefObject<HTMLDivElement>;

  // 메시지가 추가될 때마다 스크롤 맨 아래로 이동
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isThinking]);

  // 노드 선택 시 컨텍스트 메시지 자동 추가 (AI 탭 활성화 상태에서만)
  const prevNodeIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (activeTab !== "ai") return;
    if (!selectedNodeId || selectedNodeId === prevNodeIdRef.current) return;
    prevNodeIdRef.current = selectedNodeId;

    if (!data) return;
    const contextMsg: ChatMessage = {
      id: `ctx-${Date.now()}`,
      role: "assistant",
      content: `**${data.label}** 노드가 선택되었습니다.\n\n- **타입**: ${NODE_TYPE_LABELS[data.nodeType]}\n- **패키지**: ${data.packageName ?? "미정의"}\n- **메서드 수**: ${safeMethods.length}개\n\n무엇이 궁금하신가요?`,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, contextMsg]);
  }, [selectedNodeId, activeTab, data]);

  // ─── 메시지 전송 핸들러 ───────────────────────────────────
  const handleSend = (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || isThinking) return;

    // 사용자 메시지 추가
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsThinking(true);

    // 500ms 딜레이로 AI 응답 시뮬레이션
    setTimeout(() => {
      const response = generateAIResponse(content, data);
      const assistantMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: "assistant",
        content: response,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      setIsThinking(false);
    }, 500);
  };

  // Enter 전송 / Shift+Enter 줄바꿈
  const handleInputKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (!selectedNodeId || !data) {
    // 노드가 선택되지 않은 경우
    return (
      <div
        style={{
          width,
          flexShrink: 0,
          background: "var(--bg-card)",
          borderLeft: "var(--border-width) solid var(--border)",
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
          }}
        >
          {(["props", "ai"] as const).map((tab) => {
            const label = tab === "props" ? "속성" : "AI 어시스턴트";
            const isActive = activeTab === tab;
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
                    ? "1.5px solid var(--color-service)"
                    : "1.5px solid transparent",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* 노드 미선택 안내 또는 AI 채팅 */}
        {activeTab === "props" ? (
          <div style={{ flex: 1, overflowY: "auto", padding: "12px" }}>
            <div
              style={{
                color: "var(--text-muted)",
                fontSize: "11px",
                textAlign: "center",
                marginTop: "24px",
              }}
            >
              노드를 선택하면
              <br />
              속성이 표시됩니다
            </div>
          </div>
        ) : (
          renderAiTabContent(
            messages,
            isThinking,
            input,
            setInput,
            handleSend,
            handleInputKeyDown,
            messagesEndRef,
            undefined,
          )
        )}
      </div>
    );
  }

  // ─── 어노테이션 편집 핸들러 ───────────────────────────────────

  // 어노테이션 삭제
  const handleRemoveAnnotation = (target: string) => {
    updateNodeData(selectedNodeId, {
      annotations: safeAnnotations.filter((a) => a !== target),
    });
  };

  // 새 어노테이션 추가
  const handleAddAnnotation = () => {
    const trimmed = newAnnotation.trim();
    if (!trimmed) return;
    updateNodeData(selectedNodeId, {
      annotations: [...safeAnnotations, trimmed],
    });
    setNewAnnotation("");
  };

  // 어노테이션 입력창 Enter 처리
  const handleAnnotationKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") handleAddAnnotation();
  };

  // ─── 메서드 편집 핸들러 ──────────────────────────────────────

  // 메서드 삭제
  const handleRemoveMethod = (idx: number) => {
    const updated = safeMethods.filter((_, i) => i !== idx);
    updateNodeData(selectedNodeId, { methods: updated });
    if (expandedMethodIdx === idx) setExpandedMethodIdx(null);
  };

  // 메서드 필드 인라인 업데이트
  const handleUpdateMethod = (idx: number, patch: Partial<MethodInfo>) => {
    const updated = safeMethods.map((m, i) =>
      i === idx ? { ...m, ...patch } : m
    );
    updateNodeData(selectedNodeId, { methods: updated });
  };

  // 새 메서드 추가
  const handleAddMethod = () => {
    const name = newMethodName.trim();
    if (!name) return;
    const newMethod: MethodInfo = {
      name,
      returnType: newMethodReturnType.trim() || "void",
      params: [],
      annotations: [],
      httpMethod: undefined,
      path: undefined,
    };
    updateNodeData(selectedNodeId, {
      methods: [...safeMethods, newMethod],
    });
    setNewMethodName("");
    setNewMethodReturnType("void");
  };

  // ─── 코드 재생성 핸들러 ──────────────────────────────────────
  const handleGenerateCode = () => {
    const result = generateCode(data, language as "java" | "kotlin", edges, nodes);
    setCode(result);
  };

  // ─── 속성 탭 렌더링 ──────────────────────────────────────────
  const renderPropsTab = () => (
    <>
      {/* 노드 타입 배지 */}
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
          padding: "2px 8px",
          borderRadius: "var(--radius-badge)",
          background: `${NODE_COLORS[data.nodeType]}18`,
          border: `var(--border-width) solid ${NODE_COLORS[data.nodeType]}`,
          color: NODE_COLORS[data.nodeType],
          fontSize: "11px",
          fontWeight: 600,
          marginBottom: "8px",
        }}
      >
        {NODE_TYPE_LABELS[data.nodeType]}
      </div>

      {/* 클래스 이름 편집 */}
      <div style={{ marginBottom: "12px" }}>
        <div style={sectionLabelStyle}>클래스 이름</div>
        <input
          style={{
            ...inputStyle,
            fontSize: "13px",
            fontWeight: 600,
            background: "var(--bg-elevated)",
          }}
          value={data.label}
          onChange={(e) =>
            updateNodeData(selectedNodeId, { label: e.target.value })
          }
        />
      </div>

      {/* 패키지 이름 편집 */}
      <div style={{ marginBottom: "12px" }}>
        <div style={sectionLabelStyle}>패키지</div>
        <input
          style={{ ...inputStyle, fontFamily: "monospace" }}
          value={data.packageName ?? ""}
          placeholder="com.example.package"
          onChange={(e) =>
            updateNodeData(selectedNodeId, { packageName: e.target.value })
          }
        />
      </div>

      {/* 어노테이션 편집 */}
      <div style={{ marginBottom: "12px" }}>
        <div style={sectionLabelStyle}>어노테이션</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px", marginBottom: "6px" }}>
          {safeAnnotations.map((ann) => (
            <span
              key={ann}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "2px",
                padding: "2px 6px",
                borderRadius: "var(--radius-badge)",
                background: "rgba(121, 192, 255, 0.1)",
                color: "#79c0ff",
                fontFamily: "monospace",
                fontSize: "11px",
              }}
            >
              {ann}
              <button
                onClick={() => handleRemoveAnnotation(ann)}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "var(--text-muted)",
                  cursor: "pointer",
                  fontSize: "10px",
                  lineHeight: 1,
                  padding: "0 2px",
                  borderRadius: "var(--radius-badge)",
                }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        {/* 새 어노테이션 입력 */}
        <div style={{ display: "flex", gap: "4px" }}>
          <input
            style={{ ...inputStyle, flex: 1 }}
            value={newAnnotation}
            placeholder="@Annotation"
            onChange={(e) => setNewAnnotation(e.target.value)}
            onKeyDown={handleAnnotationKeyDown}
          />
          <button
            onClick={handleAddAnnotation}
            style={{
              border: "1px solid var(--border)",
              background: "var(--bg-elevated)",
              color: "var(--text-primary)",
              cursor: "pointer",
              fontSize: "12px",
              borderRadius: "var(--radius-badge)",
              padding: "2px 8px",
            }}
          >
            +
          </button>
        </div>
      </div>

      {/* 메서드 관리 */}
      <div style={{ marginBottom: "12px" }}>
        <div style={sectionLabelStyle}>메서드 ({safeMethods.length})</div>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginBottom: "6px" }}>
          {safeMethods.map((method, i) => {
            const isExpanded = expandedMethodIdx === i;
            return (
              <div
                key={i}
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-badge)",
                  background: "var(--bg-elevated)",
                  overflow: "hidden",
                }}
              >
                {/* 메서드 헤더 행 */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    padding: "6px 8px",
                    cursor: "pointer",
                  }}
                  onClick={() =>
                    setExpandedMethodIdx(isExpanded ? null : i)
                  }
                >
                  {method.httpMethod && (
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: 700,
                        color: `var(--http-${method.httpMethod.toLowerCase()})`,
                        marginRight: "4px",
                        fontFamily: "monospace",
                      }}
                    >
                      {method.httpMethod}
                    </span>
                  )}
                  <span
                    style={{
                      flex: 1,
                      fontSize: "11px",
                      color: "var(--syntax-function)",
                      fontFamily: "monospace",
                    }}
                  >
                    {method.name}()
                  </span>
                  {/* 삭제 버튼 */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemoveMethod(i);
                    }}
                    style={{
                      border: "none",
                      background: "transparent",
                      color: "var(--text-muted)",
                      cursor: "pointer",
                      fontSize: "10px",
                      borderRadius: "var(--radius-badge)",
                      padding: "0 4px",
                    }}
                  >
                    ×
                  </button>
                </div>

                {/* 아코디언 상세 편집 */}
                {isExpanded && (
                  <div
                    style={{
                      padding: "6px 8px 8px",
                      borderTop: "1px solid var(--border)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "6px",
                    }}
                  >
                    {/* 반환 타입 */}
                    <div>
                      <div style={{ ...sectionLabelStyle, marginBottom: "2px" }}>반환 타입</div>
                      <input
                        style={{ ...inputStyle, fontFamily: "monospace" }}
                        value={method.returnType}
                        onChange={(e) =>
                          handleUpdateMethod(i, { returnType: e.target.value })
                        }
                      />
                    </div>

                    {/* 파라미터 (쉼표 구분 문자열) */}
                    <div>
                      <div style={{ ...sectionLabelStyle, marginBottom: "2px" }}>파라미터 (쉼표 구분)</div>
                      <input
                        style={{ ...inputStyle, fontFamily: "monospace" }}
                        value={method.params.join(", ")}
                        placeholder="String name, int id"
                        onChange={(e) =>
                          handleUpdateMethod(i, {
                            params: e.target.value
                              .split(",")
                              .map((p) => p.trim())
                              .filter(Boolean),
                          })
                        }
                      />
                    </div>

                    {/* HTTP 메서드 select */}
                    <div>
                      <div style={{ ...sectionLabelStyle, marginBottom: "2px" }}>HTTP 메서드</div>
                      <select
                        style={{
                          ...inputStyle,
                          appearance: "none",
                        }}
                        value={method.httpMethod ?? ""}
                        onChange={(e) =>
                          handleUpdateMethod(i, {
                            httpMethod: (e.target.value as MethodInfo["httpMethod"]) || undefined,
                          })
                        }
                      >
                        <option value="">없음</option>
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                        <option value="PUT">PUT</option>
                        <option value="DELETE">DELETE</option>
                        <option value="PATCH">PATCH</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 새 메서드 추가 섹션 */}
        <div style={{ display: "flex", gap: "4px" }}>
          <input
            style={{ ...inputStyle, flex: 2 }}
            value={newMethodName}
            placeholder="메서드명"
            onChange={(e) => setNewMethodName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAddMethod();
            }}
          />
          <input
            style={{ ...inputStyle, flex: 1, fontFamily: "monospace" }}
            value={newMethodReturnType}
            placeholder="void"
            onChange={(e) => setNewMethodReturnType(e.target.value)}
          />
          <button
            onClick={handleAddMethod}
            style={{
              border: "1px solid var(--border)",
              background: "var(--bg-elevated)",
              color: "var(--text-primary)",
              cursor: "pointer",
              fontSize: "10px",
              borderRadius: "var(--radius-badge)",
              padding: "2px 8px",
              whiteSpace: "nowrap",
            }}
          >
            추가
          </button>
        </div>
      </div>

      {/* 코드 재생성 버튼 */}
      <button
        onClick={handleGenerateCode}
        style={{
          width: "100%",
          padding: "7px",
          background: "var(--color-service, #58a6ff)",
          color: "#fff",
          border: "none",
          borderRadius: "var(--radius-badge)",
          fontSize: "12px",
          fontWeight: 600,
          cursor: "pointer",
          marginTop: "4px",
        }}
      >
        ↻ 코드 재생성
      </button>
    </>
  );


  return (
    <div
      style={{
        width,
        flexShrink: 0,
        background: "var(--bg-card)",
        borderLeft: "var(--border-width) solid var(--border)",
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
        }}
      >
        {(["props", "ai"] as const).map((tab) => {
          const label = tab === "props" ? "속성" : "AI 어시스턴트";
          const isActive = activeTab === tab;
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
                  ? "1.5px solid var(--color-service)"
                  : "1.5px solid transparent",
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* 탭 내용 */}
      {activeTab === "props" ? (
        <div style={{ flex: 1, overflowY: "auto", padding: "12px" }}>
          {renderPropsTab()}
        </div>
      ) : (
        renderAiTabContent(
          messages,
          isThinking,
          input,
          setInput,
          handleSend,
          handleInputKeyDown,
          messagesEndRef,
          data,
        )
      )}
    </div>
  );
}

// ─── AI 탭 채팅 UI 렌더러 ─────────────────────────────────────
// 노드 선택 여부와 무관하게 동일한 채팅 UI를 재사용
function renderAiTabContent(
  messages: ChatMessage[],
  isThinking: boolean,
  input: string,
  setInput: (v: string) => void,
  handleSend: (text?: string) => void,
  handleInputKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void,
  messagesEndRef: React.RefObject<HTMLDivElement>,
  nodeData?: FlowNodeData,
) {
  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        minHeight: 0,
      }}
    >
      {/* 메시지 목록 스크롤 영역 */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "10px 10px 6px",
          display: "flex",
          flexDirection: "column",
          gap: "8px",
        }}
      >
        {messages.map((msg) => (
          <div
            key={msg.id}
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: msg.role === "user" ? "flex-end" : "flex-start",
            }}
          >
            <div
              style={
                msg.role === "user"
                  ? {
                      background: "var(--color-controller, #58a6ff)",
                      color: "#fff",
                      borderRadius: "8px 8px 0 8px",
                      padding: "8px 12px",
                      fontSize: "11px",
                      alignSelf: "flex-end",
                      maxWidth: "85%",
                      lineHeight: 1.5,
                    }
                  : {
                      background: "var(--bg-elevated)",
                      border: "1px solid var(--border)",
                      color: "var(--text-primary)",
                      borderRadius: "8px 8px 8px 0",
                      padding: "8px 12px",
                      fontSize: "11px",
                      alignSelf: "flex-start",
                      maxWidth: "90%",
                      lineHeight: 1.5,
                    }
              }
            >
              {msg.role === "assistant"
                ? renderMarkdown(msg.content)
                : msg.content}
            </div>
          </div>
        ))}

        {/* AI 응답 대기 중 애니메이션 */}
        {isThinking && (
          <div style={{ display: "flex", alignItems: "flex-start" }}>
            <div
              style={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--border)",
                borderRadius: "8px 8px 8px 0",
                padding: "8px 12px",
                fontSize: "11px",
                color: "var(--text-muted)",
              }}
            >
              <ThinkingDots />
            </div>
          </div>
        )}

        {/* 스크롤 앵커 */}
        <div ref={messagesEndRef} />
      </div>

      {/* 선택 노드가 있을 때 프리셋 질문 버튼 */}
      {nodeData && (
        <div
          style={{
            padding: "4px 10px",
            display: "flex",
            flexWrap: "wrap",
            gap: "4px",
            borderTop: "1px solid var(--border)",
          }}
        >
          {PRESET_QUESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => handleSend(q)}
              style={{
                background: "var(--bg-elevated)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-badge)",
                color: "var(--text-secondary)",
                fontSize: "10px",
                padding: "2px 7px",
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* 하단 입력창 */}
      <div
        style={{
          display: "flex",
          gap: "6px",
          padding: "8px 10px",
          borderTop: "1px solid var(--border)",
          alignItems: "flex-end",
        }}
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleInputKeyDown}
          placeholder="메시지를 입력하세요... (Enter 전송)"
          rows={2}
          style={{
            flex: 1,
            background: "var(--bg-elevated)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-badge)",
            color: "var(--text-primary)",
            fontSize: "11px",
            padding: "6px 8px",
            resize: "none",
            outline: "none",
            fontFamily: "inherit",
            lineHeight: 1.4,
          }}
        />
        <button
          onClick={() => handleSend()}
          disabled={!input.trim()}
          style={{
            width: "28px",
            height: "28px",
            background: input.trim()
              ? "var(--color-service, #a371f7)"
              : "var(--bg-elevated)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-badge)",
            color: input.trim() ? "#fff" : "var(--text-muted)",
            cursor: input.trim() ? "pointer" : "default",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "14px",
            flexShrink: 0,
            transition: "background 0.15s",
          }}
        >
          ↑
        </button>
      </div>
    </div>
  );
}


// ─── 사고 중 점 애니메이션 컴포넌트 ──────────────────────────
function ThinkingDots() {
  const [dotCount, setDotCount] = useState(1);

  useEffect(() => {
    const timer = setInterval(() => {
      setDotCount((prev) => (prev % 3) + 1);
    }, 400);
    return () => clearInterval(timer);
  }, []);

  return <span>[{"·".repeat(dotCount)}{"　".repeat(3 - dotCount)}]</span>;
}
