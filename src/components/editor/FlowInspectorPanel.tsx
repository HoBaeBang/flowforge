import { useState } from "react";
import { useStore } from "@/store";
import type { MethodInfo } from "@/types";

interface FlowInspectorPanelProps {
  side: "input" | "output";
  width: number;
}

// ─── 파라미터 파싱 ────────────────────────────────────────────
interface ParsedParam {
  raw: string;
  annotations: string[];
  type: string;
  name: string;
  isComplex: boolean;
}

function parseParam(raw: string): ParsedParam {
  const tokens = raw.trim().split(/\s+/);
  const annotations: string[] = [];
  let typeIdx = 0;
  while (typeIdx < tokens.length && tokens[typeIdx].startsWith("@")) {
    annotations.push(tokens[typeIdx]);
    typeIdx++;
  }
  const remaining = tokens.slice(typeIdx);
  let type = "Object";
  let name = "";
  if (remaining.length >= 2) {
    type = remaining.slice(0, -1).join(" ");
    name = remaining[remaining.length - 1];
  } else if (remaining.length === 1) {
    type = remaining[0];
    name = type.charAt(0).toLowerCase() + type.slice(1);
  }
  const SIMPLE_TYPES = new Set([
    "Long", "Integer", "int", "long", "String", "Boolean", "boolean",
    "Double", "double", "Float", "float", "void", "Void",
  ]);
  const isComplex = !SIMPLE_TYPES.has(type.split("<")[0]);
  return { raw, annotations, type, name, isComplex };
}

// ResponseEntity<T>에서 T 추출
function extractGenericType(returnType: string): string {
  const match = returnType.match(/ResponseEntity<(.+)>/);
  return match ? match[1] : returnType;
}

export default function FlowInspectorPanel({ side, width }: FlowInspectorPanelProps) {
  const { nodes, selectedNodeId, selectedFlowNodeId, selectedFlowMethodName, code } = useStore();
  const effectiveNodeId = selectedFlowNodeId ?? selectedNodeId;
  const selectedNode = nodes.find((n) => n.id === effectiveNodeId);
  const data = selectedNode?.data;
  const methods = (data?.methods ?? []) as MethodInfo[];

  const resolvedMethodName = selectedFlowMethodName ?? methods[0]?.name ?? null;
  const selectedMethod = methods.find((m) => m.name === resolvedMethodName) ?? null;

  const inputs = selectedMethod?.params ?? [];
  const output = selectedMethod?.returnType ?? "void";
  const displayOutput = extractGenericType(output);

  const parsedInputs = inputs.map((p) => parseParam(p));

  const [expandedParams, setExpandedParams] = useState<Set<number>>(new Set());

  const toggleParam = (idx: number) => {
    setExpandedParams((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  // 코드가 있는지만 확인 (사용하지 않으면 lint 오류)
  void code;

  if (side === "input") {
    return (
      <div
        style={{
          width,
          flexShrink: 0,
          background: "var(--bg-card)",
          borderRight: "var(--border-width) solid var(--border)",
          overflowY: "auto",
          padding: "8px 6px",
          display: "flex",
          flexDirection: "column",
          gap: "3px",
        }}
      >
        {/* 헤더 */}
        <div
          style={{
            fontSize: "9px",
            color: "var(--text-muted)",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            marginBottom: "4px",
            flexShrink: 0,
          }}
        >
          INPUT
        </div>

        {!data ? (
          <div style={{ fontSize: "10px", color: "var(--text-muted)", fontStyle: "italic" }}>
            노드를 선택하세요
          </div>
        ) : parsedInputs.length === 0 ? (
          <div style={{ fontSize: "10px", color: "var(--text-muted)", fontStyle: "italic" }}>
            No input
          </div>
        ) : (
          parsedInputs.map((p, i) => (
            <div key={i}>
              {/* 파라미터 행 */}
              <div
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", p.name)}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                  padding: "3px 4px",
                  background: "var(--bg-elevated)",
                  borderRadius: "3px",
                  cursor: "grab",
                  userSelect: "none",
                }}
              >
                {/* 어노테이션 배지들 */}
                {p.annotations.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "2px" }}>
                    {p.annotations.map((ann, ai) => (
                      <span
                        key={ai}
                        style={{
                          fontSize: "8px",
                          padding: "0 3px",
                          borderRadius: "2px",
                          background: "rgba(121,192,255,0.15)",
                          color: "#79c0ff",
                          fontFamily: "monospace",
                        }}
                      >
                        {ann}
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ display: "flex", alignItems: "center", gap: "3px" }}>
                  {/* 타입 */}
                  <span
                    style={{
                      fontSize: "9px",
                      color: "#ffa657",
                      fontFamily: "monospace",
                      flexShrink: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {p.type}
                  </span>

                  {/* 변수명 */}
                  <span
                    style={{
                      fontSize: "9px",
                      color: "var(--text-primary)",
                      fontFamily: "monospace",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      flex: 1,
                    }}
                  >
                    {p.name}
                  </span>

                  {/* 복합 타입 펼치기 버튼 */}
                  {p.isComplex && (
                    <button
                      onClick={() => toggleParam(i)}
                      style={{
                        border: "none",
                        background: "transparent",
                        color: "var(--text-muted)",
                        cursor: "pointer",
                        fontSize: "8px",
                        padding: "0 2px",
                        flexShrink: 0,
                        lineHeight: 1,
                      }}
                    >
                      {expandedParams.has(i) ? "▼" : "▶"}
                    </button>
                  )}
                </div>
              </div>

              {/* 펼쳤을 때 드래그 가능한 항목들 */}
              {p.isComplex && expandedParams.has(i) && (
                <div style={{ marginLeft: "10px", display: "flex", flexDirection: "column", gap: "1px", marginTop: "2px" }}>
                  {/* 객체 전체 */}
                  <div
                    draggable
                    onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData("text/plain", p.name); }}
                    style={{
                      padding: "2px 6px",
                      background: "var(--bg-elevated)",
                      borderRadius: "2px",
                      fontSize: "9px",
                      fontFamily: "monospace",
                      color: "var(--text-secondary)",
                      cursor: "grab",
                      userSelect: "none",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      borderLeft: "2px solid var(--border)",
                    }}
                  >
                    <span style={{ color: "#ffa657", fontSize: "8px" }}>{p.type}</span>
                    <span style={{ color: "var(--text-primary)" }}>{p.name}</span>
                  </div>
                  {/* 일반 필드 접근 패턴들 */}
                  {["id", "name"].map((field) => (
                    <div
                      key={field}
                      draggable
                      onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.setData("text/plain", `${p.name}.${field}`); }}
                      style={{
                        padding: "2px 6px",
                        background: "var(--bg-base)",
                        borderRadius: "2px",
                        fontSize: "9px",
                        fontFamily: "monospace",
                        color: "var(--text-muted)",
                        cursor: "grab",
                        userSelect: "none",
                        display: "flex",
                        alignItems: "center",
                        borderLeft: "2px solid rgba(121,192,255,0.2)",
                        marginLeft: "4px",
                      }}
                    >
                      <span style={{ color: "#79c0ff", marginRight: "4px" }}>.</span>
                      <span>{field}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  // side === "output"
  return (
    <div
      style={{
        width,
        flexShrink: 0,
        background: "var(--bg-card)",
        borderLeft: "var(--border-width) solid var(--border)",
        overflowY: "auto",
        padding: "8px 6px",
        display: "flex",
        flexDirection: "column",
        gap: "4px",
      }}
    >
      {/* 헤더 */}
      <div
        style={{
          fontSize: "9px",
          color: "var(--text-muted)",
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          marginBottom: "4px",
          flexShrink: 0,
        }}
      >
        OUTPUT
      </div>

      {!data ? (
        <div style={{ fontSize: "10px", color: "var(--text-muted)", fontStyle: "italic" }}>
          노드를 선택하세요
        </div>
      ) : (
        <>
          {/* ResponseEntity 감싸기 여부 표시 */}
          {output !== displayOutput && (
            <div
              style={{
                fontSize: "8px",
                color: "var(--text-muted)",
                fontFamily: "monospace",
                marginBottom: "2px",
              }}
            >
              ResponseEntity
            </div>
          )}
          <div
            style={{
              padding: "3px 6px",
              background: "rgba(63,185,80,0.1)",
              borderRadius: "3px",
              fontSize: "10px",
              color: "var(--color-repository)",
              fontFamily: "monospace",
              wordBreak: "break-all",
            }}
          >
            {displayOutput}
          </div>
        </>
      )}
    </div>
  );
}
