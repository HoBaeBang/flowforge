import Editor from "@monaco-editor/react";
import type { editor } from "monaco-editor";
import { useEffect, useRef } from "react";
import { useStore } from "@/store";
import { readFile, isTauri } from "@/lib/tauri";

// 커서 위치에서 메서드 이름 감지 (모듈 스코프 - 훅 사용 불가)
function detectMethodAtCursor(model: editor.ITextModel, lineNumber: number): string | null {
  const skip = new Set(['if','for','while','switch','catch','try','class','interface','new','return']);
  for (let i = lineNumber; i >= Math.max(1, lineNumber - 60); i--) {
    const line = model.getLineContent(i);
    // Java: visibility modifier 뒤 메서드 이름 + '(' 까지만 매칭
    // \([^)]*\) 대신 \( 만 매칭하여 멀티라인 파라미터도 처리
    const javaMatch = line.match(
      /\b(?:public|protected|private)\b.*?\s+(\w+)\s*\(/
    );
    // Kotlin fun 패턴
    const kotlinMatch = line.match(/\bfun\s+(\w+)\s*\(/);
    const match = javaMatch || kotlinMatch;
    if (match) {
      const name = match[1];
      if (!skip.has(name) && /^[a-z]/.test(name)) return name;
    }
    // 클래스 선언 만나면 중단
    if (/\b(?:class|interface|enum)\b/.test(line)) break;
  }
  return null;
}

// FlowForge 구문 강조 테마 정의
function defineFlowForgeTheme(monaco: typeof import("monaco-editor")) {
  monaco.editor.defineTheme("flowforge-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "keyword",     foreground: "ff7b72", fontStyle: "bold" },
      { token: "annotation",  foreground: "79c0ff" },
      { token: "type",        foreground: "ffa657" },
      { token: "string",      foreground: "a5d6ff" },
      { token: "comment",     foreground: "8b949e", fontStyle: "italic" },
      { token: "number",      foreground: "79c0ff" },
    ],
    colors: {
      "editor.background":           "#0d1117",
      "editor.foreground":           "#e6edf3",
      "editorLineNumber.foreground": "#3d444d",
      "editorLineNumber.activeForeground": "#e3b341",
      "editor.lineHighlightBackground":    "#1c2128",
      "editorCursor.foreground":     "#58a6ff",
      "editor.selectionBackground":  "#264f78",
      "editorIndentGuide.background":"#21262d",
      "editorIndentGuide.activeBackground": "#30363d",
      "editorWidget.background":     "#161b22",
      "editorWidget.border":         "#30363d",
      "editorSuggestWidget.background": "#161b22",
      "editorSuggestWidget.border":     "#30363d",
      "editorSuggestWidget.selectedBackground": "#1c2128",
    },
  });
}

// 데모 Java 코드
const DEMO_CODE = `package com.example.order;

import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;
import lombok.RequiredArgsConstructor;

/**
 * 주문 관련 REST API 컨트롤러
 * FlowForge에 의해 시각화됨
 */
@RestController
@RequestMapping("/api/orders")
@RequiredArgsConstructor
public class OrderController {

    private final OrderService orderService;

    @PostMapping
    public ResponseEntity<OrderDto> createOrder(
            @RequestBody @Valid OrderRequest request) {
        OrderDto order = orderService.createOrder(request);
        return ResponseEntity.ok(order);
    }

    @GetMapping("/{id}")
    public ResponseEntity<OrderDto> getOrder(@PathVariable Long id) {
        OrderDto order = orderService.getOrder(id);
        return ResponseEntity.ok(order);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> cancelOrder(@PathVariable Long id) {
        orderService.cancelOrder(id);
        return ResponseEntity.noContent().build();
    }
}
`;

interface CodeEditorProps {
  onCodeChange?: (code: string) => void;
}

export default function CodeEditor({ onCodeChange }: CodeEditorProps) {
  const { code, language, setCode, setFilePath, filePath, navigateRequest, setNavigateRequest, setSelectedFlowMethodName, nodes, setSelectedFlowNodeId } = useStore();
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  // code를 ref로 유지: selectedFlowNodeId 동기화 useEffect의 deps에서 code를 제거하기 위함
  const codeRef = useRef(code);
  codeRef.current = code;

  function handleEditorDidMount(editorInstance: editor.IStandaloneCodeEditor, monaco: typeof import("monaco-editor")) {
    editorRef.current = editorInstance;
    defineFlowForgeTheme(monaco);
    monaco.editor.setTheme("flowforge-dark");

    editorInstance.onDidChangeCursorPosition((e) => {
      const model = editorInstance.getModel();
      if (!model) return;
      const methodName = detectMethodAtCursor(model, e.position.lineNumber);
      if (methodName !== null) {
        setSelectedFlowMethodName(methodName);
      }
    });
  }

  // 현재 열린 파일에 해당하는 FlowNode를 찾아 selectedFlowNodeId 동기화
  // filePath 변경 시에만 재매핑 — code를 deps에서 제거해 FlowNode 클릭으로
  // 설정된 selectedFlowNodeId가 code 변경(파일 로드)에 의해 덮어쓰이는 레이스 컨디션 방지
  useEffect(() => {
    if (!nodes.length) return;

    if (filePath) {
      const byPath = nodes.find(
        (n) => typeof n.data.filePath === "string" && n.data.filePath === filePath
      );
      if (byPath) { setSelectedFlowNodeId(byPath.id); return; }
    }

    // filePath 매칭 실패 시: 현재 코드(ref)에서 클래스 이름 추출 후 매칭
    const classMatch = codeRef.current.match(/\b(?:public\s+)?(?:class|interface|enum)\s+(\w+)/);
    if (classMatch) {
      const className = classMatch[1];
      const byName = nodes.find(
        (n) => n.id === className || String(n.data.label) === className
      );
      setSelectedFlowNodeId(byName?.id ?? null);
      return;
    }

    setSelectedFlowNodeId(null);
  }, [filePath, nodes, setSelectedFlowNodeId]); // code 제거 — codeRef로 접근

  useEffect(() => {
    if (!navigateRequest || !editorRef.current) return;

    const { filePath: targetPath, lineNumber, methodName, nodeId } = navigateRequest;
    setNavigateRequest(null);

    const doNavigate = () => {
      const ed = editorRef.current;
      if (!ed) return;
      ed.revealLineInCenter(lineNumber);
      ed.setPosition({ lineNumber, column: 1 });
      ed.focus();
      // cursor 이벤트 / code 변경 useEffect가 잘못된 값으로 덮어쓸 수 있으므로
      // navigateRequest에서 전달된 값으로 최종 확정
      if (nodeId) setSelectedFlowNodeId(nodeId);
      if (methodName) setSelectedFlowMethodName(methodName);
    };

    // 동일 파일이면 바로 이동
    if (!targetPath || targetPath === filePath) {
      doNavigate();
      return;
    }

    // 다른 파일이면 먼저 로드 후 이동
    if (isTauri()) {
      readFile(targetPath)
        .then((content) => {
          setCode(content);
          setFilePath(targetPath);
          // Monaco가 새 내용을 렌더링한 뒤 이동
          requestAnimationFrame(() => doNavigate());
        })
        .catch(() => doNavigate());
    } else {
      doNavigate();
    }
  }, [navigateRequest, setNavigateRequest, filePath, setCode, setFilePath]);

  function handleChange(value: string | undefined) {
    if (value === undefined) return;
    setCode(value);
    // useSyncEngine의 handleCodeChange로 디바운스 동기화 처리
    onCodeChange?.(value);
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const text = e.dataTransfer.getData("text/plain");
    if (!text || !editorRef.current) return;
    const editor = editorRef.current;
    const pos = editor.getPosition();
    if (!pos) return;
    editor.executeEdits("", [{
      range: { startLineNumber: pos.lineNumber, startColumn: pos.column, endLineNumber: pos.lineNumber, endColumn: pos.column },
      text,
    }]);
  };

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "var(--bg-base)",
      }}
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
    >
      <Editor
        height="100%"
        language={language}
        value={code || DEMO_CODE}
        theme="flowforge-dark"
        onMount={handleEditorDidMount}
        onChange={handleChange}
        options={{
          fontSize: 13,
          fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Menlo, monospace",
          fontLigatures: true,
          lineHeight: 1.6,
          minimap: { enabled: true, scale: 1 },
          scrollBeyondLastLine: false,
          renderLineHighlight: "all",
          cursorBlinking: "smooth",
          smoothScrolling: true,
          cursorSmoothCaretAnimation: "on",
          formatOnPaste: true,
          formatOnType: false,
          bracketPairColorization: { enabled: true },
          guides: { bracketPairs: true, indentation: true },
          padding: { top: 12, bottom: 12 },
          suggest: {
            showClasses: true,
            showMethods: true,
            showFields: true,
          },
          quickSuggestions: {
            other: true,
            comments: false,
            strings: false,
          },
        }}
      />
    </div>
  );
}
