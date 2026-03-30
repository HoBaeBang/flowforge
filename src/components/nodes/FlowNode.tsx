import { memo } from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { NODE_COLORS, NODE_TYPE_LABELS, HTTP_METHOD_COLORS, type FlowNodeData } from "@/types";
import { useStore } from "@/store";

type FlowNodeType = Node<FlowNodeData>;

function FlowNode({ id, data: rawData }: NodeProps<FlowNodeType>) {
  const data = rawData as FlowNodeData;
  // 셀렉터 사용: laneNavigationRequest 등 무관한 스토어 변경 시 재렌더링 방지
  const selectedNodeId = useStore((s) => s.selectedNodeId);
  const panel = useStore((s) => s.panel);
  const setPanelSize = useStore((s) => s.setPanelSize);
  const setNavigateRequest = useStore((s) => s.setNavigateRequest);
  const setSelectedFlowMethodName = useStore((s) => s.setSelectedFlowMethodName);
  const setSelectedFlowNodeId = useStore((s) => s.setSelectedFlowNodeId);
  const isSelected = selectedNodeId === id;

  // Rust 파서가 null을 반환할 수 있으므로 방어적 처리
  const annotations = data.annotations ?? [];
  const methods = data.methods ?? [];

  // 더블클릭 시 RightPanel 열기 (속성 편집 패널)
  const handleDoubleClick = () => {
    if (panel.rightCollapsed) {
      setPanelSize("rightCollapsed", false);
    }
  };
  const color = NODE_COLORS[data.nodeType];
  const label = NODE_TYPE_LABELS[data.nodeType];
  const isDashed = data.nodeType === "interface";

  return (
    <div
      onDoubleClick={handleDoubleClick}
      onMouseDown={(e) => {
        if (e.button === 1 && data.filePath) {
          e.preventDefault();
          e.stopPropagation();
          setNavigateRequest({ filePath: data.filePath as string, lineNumber: 1 });
        }
      }}
      style={{
        background: "var(--bg-card)",
        border: `${isDashed ? "1.5px dashed" : "var(--border-width) solid"} ${isSelected ? color : "var(--border)"}`,
        borderRadius: "var(--radius-node)",
        minWidth: "180px",
        maxWidth: "240px",
        boxShadow: isSelected
          ? `0 0 0 2px ${color}40, 0 4px 16px rgba(0,0,0,0.4)`
          : "0 2px 8px rgba(0,0,0,0.3)",
        transition: "box-shadow 0.15s, border-color 0.15s",
        fontFamily: "-apple-system, system-ui, sans-serif",
      }}
    >
      {/* 입력 포트 */}
      <Handle
        type="target"
        position={Position.Left}
        style={{
          background: "var(--port-input)",
          border: "none",
          width: 8,
          height: 8,
        }}
      />

      {/* 노드 헤더 */}
      <div
        title={data.filePath ? `Cmd+클릭 또는 휠클릭으로 파일 열기` : undefined}
        onClick={(e) => {
          if ((e.metaKey || e.ctrlKey) && data.filePath) {
            e.stopPropagation();
            setNavigateRequest({ filePath: data.filePath as string, lineNumber: 1 });
          }
        }}
        style={{
          padding: "6px 10px",
          borderBottom: "var(--border-width) solid var(--border)",
          display: "flex",
          alignItems: "center",
          gap: "6px",
          cursor: data.filePath ? "pointer" : undefined,
        }}
      >
        {/* 타입 색상 도트 */}
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: color,
            flexShrink: 0,
          }}
        />

        {/* 노드 이름 */}
        <span
          style={{
            fontSize: "12px",
            fontWeight: 600,
            color: "var(--text-primary)",
            flex: 1,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            fontStyle: data.nodeType === "abstractClass" ? "italic" : "normal",
          }}
        >
          {data.label}
        </span>

        {/* 타입 배지 */}
        <span
          style={{
            fontSize: "9px",
            fontWeight: 600,
            padding: "1px 5px",
            borderRadius: "var(--radius-badge)",
            background: `${color}18`,
            color,
            flexShrink: 0,
          }}
        >
          {label}
        </span>

        {/* 공유 배지 */}
        {(data.sharedCount ?? 0) > 1 && (
          <span
            style={{
              fontSize: "9px",
              fontWeight: 700,
              padding: "1px 5px",
              borderRadius: "var(--radius-badge)",
              background: "rgba(227, 179, 65, 0.15)",
              color: "#e3b341",
              border: "0.5px solid rgba(227, 179, 65, 0.4)",
              flexShrink: 0,
            }}
          >
            ×{data.sharedCount}
          </span>
        )}
      </div>

      {/* 어노테이션 */}
      {annotations.length > 0 && (
        <div
          style={{
            padding: "4px 10px",
            borderBottom: "var(--border-width) solid var(--border)",
            display: "flex",
            flexWrap: "wrap",
            gap: "2px",
          }}
        >
          {annotations.slice(0, 2).map((ann) => (
            <span
              key={ann}
              style={{
                fontSize: "9px",
                color: "#79c0ff",
                fontFamily: "monospace",
                background: "rgba(121, 192, 255, 0.08)",
                padding: "0 4px",
                borderRadius: "2px",
              }}
            >
              {ann}
            </span>
          ))}
        </div>
      )}

      {/* 메서드 목록 */}
      <div style={{ padding: "4px 0" }}>
        {methods.slice(0, 4).map((method, i) => {
          const isHighlighted = (data.highlightedMethod as string | undefined) === method.name;
          return (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              padding: "2px 10px",
              cursor: "pointer",
              background: isHighlighted ? `${color}15` : "transparent",
              borderLeft: isHighlighted ? `2px solid ${color}66` : "2px solid transparent",
            }}
            onClick={(e) => {
              e.stopPropagation();
              setSelectedFlowMethodName(method.name);
              setSelectedFlowNodeId(id);
              const filePath = data.filePath as string | undefined;
              const lineNumber = method.lineNumber;
              if (filePath && lineNumber) {
                setNavigateRequest({ filePath, lineNumber, methodName: method.name, nodeId: id });
              }
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.background = isHighlighted ? `${color}15` : "var(--bg-hover)")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.background = isHighlighted ? `${color}15` : "transparent")
            }
          >
            {/* HTTP 메서드 배지 */}
            {method.httpMethod && (
              <span
                style={{
                  fontSize: "8px",
                  fontWeight: 700,
                  color: HTTP_METHOD_COLORS[method.httpMethod],
                  width: "28px",
                  flexShrink: 0,
                }}
              >
                {method.httpMethod}
              </span>
            )}

            {/* 메서드 이름 */}
            <span
              style={{
                fontSize: "11px",
                color: "var(--syntax-function)",
                fontFamily: "monospace",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {method.name}
            </span>

            {/* 반환 타입 */}
            <span
              style={{
                fontSize: "9px",
                color: "var(--text-muted)",
                fontFamily: "monospace",
                marginLeft: "auto",
                flexShrink: 0,
              }}
            >
              {(method.returnType ?? "").replace(/^.*<(.+)>$/, "$1").slice(0, 12)}
            </span>
          </div>
          );
        })}

        {/* 메서드 더 있을 때 */}
        {methods.length > 4 && (
          <div
            style={{
              padding: "2px 10px",
              fontSize: "10px",
              color: "var(--text-muted)",
            }}
          >
            +{methods.length - 4}개 더...
          </div>
        )}
      </div>

      {/* 출력 포트 */}
      <Handle
        type="source"
        position={Position.Right}
        style={{
          background: "var(--port-output)",
          border: "none",
          width: 8,
          height: 8,
        }}
      />

      {/* 예외 포트 (하단) */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="error"
        style={{
          background: "var(--port-error)",
          border: "none",
          width: 6,
          height: 6,
          bottom: -4,
        }}
      />
    </div>
  );
}

export default memo(FlowNode);
