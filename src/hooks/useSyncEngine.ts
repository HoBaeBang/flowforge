// 양방향 동기화 엔진 훅
// 코드 ↔ 플로우 동기화를 조율하는 핵심 훅

import { useEffect, useRef, useCallback } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { useStore } from "@/store";
import { generateCode } from "@/lib/codeGenerator";
import { convertParseOutputToFlow, type ParseOutput } from "@/lib/nodeConverter";
import { writeFile, readFile, isTauri } from "@/lib/tauri";
import type { FlowNodeData } from "@/types";

// 디바운스 딜레이 (ms)
const SYNC_DEBOUNCE = 800;

export function useSyncEngine() {
  const {
    nodes, edges,
    setNodes,
    setCode,
    language,
    filePath,
    selectedNodeId,
    setSyncing,
    isSyncing,
    projectPath,
  } = useStore();

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unlisten = useRef<(() => void) | null>(null);

  // ─── 코드 → 플로우 동기화 ─────────────────────────────────

  const syncCodeToFlow = useCallback(async (changedFilePath: string) => {
    if (isSyncing || !isTauri()) return;

    setSyncing(true, "code-to-flow");

    try {
      const result = await invoke<ParseOutput>("parse_java_files", {
        paths: [changedFilePath],
      });

      if (result.classes.length > 0) {
        const { nodes: newNodes } = convertParseOutputToFlow(result);

        // 기존 노드와 머지 (변경된 노드만 업데이트)
        setNodes(nodes.map((existing) => {
          const updated = newNodes.find((n) => n.id === existing.id);
          return updated ?? existing;
        }));
      }
    } catch (err) {
      console.error("코드 → 플로우 동기화 오류:", err);
    } finally {
      setSyncing(false);
    }
  }, [isSyncing, nodes, setSyncing, setNodes]);

  // ─── 플로우 → 코드 동기화 ─────────────────────────────────

  const syncFlowToCode = useCallback(async (nodeId: string) => {
    const node = nodes.find((n) => n.id === nodeId);
    if (!node || !filePath || isSyncing) return;

    setSyncing(true, "flow-to-code");

    try {
      const lang = language as "java" | "kotlin";
      const generatedCode = generateCode(node.data as FlowNodeData, lang, edges, nodes);
      setCode(generatedCode);

      if (isTauri() && filePath) {
        await writeFile(filePath, generatedCode);
      }
    } catch (err) {
      console.error("플로우 → 코드 동기화 오류:", err);
    } finally {
      setSyncing(false);
    }
  }, [nodes, filePath, isSyncing, language, edges, setSyncing, setCode]);

  // ─── 에디터 코드 변경 시 디바운스 동기화 ───────────────────

  const handleCodeChange = useCallback((newCode: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      if (!filePath || !isTauri()) return;

      // 임시 파일에 저장 후 파싱
      try {
        await writeFile(filePath, newCode);
        await syncCodeToFlow(filePath);
      } catch (err) {
        console.error("코드 변경 동기화 오류:", err);
      }
    }, SYNC_DEBOUNCE);
  }, [filePath, syncCodeToFlow]);

  // ─── 파일 시스템 이벤트 수신 ──────────────────────────────

  useEffect(() => {
    if (!isTauri() || !projectPath) return;

    // Rust 파일 감시 시작
    invoke("start_file_watch", { projectPath }).catch(console.error);

    // 파일 변경 이벤트 리스너
    const setup = async () => {
      unlisten.current = await listen<{ path: string; kind: string }>(
        "file-changed",
        (event) => {
          const { path, kind } = event.payload;
          if (kind === "modified" || kind === "created") {
            // 디바운스로 동기화
            if (debounceRef.current) clearTimeout(debounceRef.current);
            debounceRef.current = setTimeout(() => {
              syncCodeToFlow(path);
            }, SYNC_DEBOUNCE);
          }
        }
      );
    };

    setup().catch(console.error);

    return () => {
      unlisten.current?.();
      invoke("stop_file_watch", { projectPath }).catch(console.error);
    };
  }, [projectPath, syncCodeToFlow]);

  // ─── 노드 선택 시 코드 동기화 ─────────────────────────────

  useEffect(() => {
    if (!selectedNodeId) return;

    const node = nodes.find((n) => n.id === selectedNodeId);
    if (!node) return;

    const data = node.data as FlowNodeData;

    // filePath가 있으면 원본 파일 내용 표시, 없으면 코드 생성기로 골격 생성
    if (data.filePath && isTauri()) {
      readFile(data.filePath)
        .then((content) => setCode(content))
        .catch(() => {
          // 파일 읽기 실패 시 생성 코드로 폴백
          const lang = language as "java" | "kotlin";
          setCode(generateCode(data, lang, edges, nodes));
        });
    } else {
      const lang = language as "java" | "kotlin";
      setCode(generateCode(data, lang, edges, nodes));
    }
  }, [selectedNodeId]); // selectedNodeId가 변경될 때만 실행

  return {
    handleCodeChange,
    syncFlowToCode,
    syncCodeToFlow,
  };
}
