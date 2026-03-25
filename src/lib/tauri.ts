import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type { ProjectFile } from "@/types";

export type { ProjectFile };

export interface ScanResult {
  files: ProjectFile[];
  totalCount: number;
  languageCounts: Record<string, number>;
}

// ─── 프로젝트 스캔 (리버스 파싱 1단계) ──────────────────────

export async function scanProject(projectPath: string): Promise<ScanResult> {
  const result = await invoke<{
    files: ProjectFile[];
    total_count: number;
    language_counts: Record<string, number>;
  }>("scan_project", { path: projectPath });

  return {
    files: result.files,
    totalCount: result.total_count,
    languageCounts: result.language_counts,
  };
}

// ─── 파일 I/O ────────────────────────────────────────────────

export async function readFile(path: string): Promise<string> {
  return invoke<string>("read_file", { path });
}

export async function writeFile(path: string, content: string): Promise<void> {
  return invoke<void>("write_file", { path, content });
}

// ─── 다이얼로그 ──────────────────────────────────────────────

export async function openProjectDialog(): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title: "FlowForge — 프로젝트 폴더 선택",
  });

  return selected as string | null;
}

export async function openFileDialog(filters?: { name: string; extensions: string[] }[]): Promise<string | null> {
  const selected = await open({
    multiple: false,
    filters: filters ?? [
      { name: "Java/Kotlin", extensions: ["java", "kt", "kts"] },
      { name: "모든 파일",   extensions: ["*"] },
    ],
    title: "FlowForge — 파일 선택",
  });

  return selected as string | null;
}

// ─── 앱 버전 ─────────────────────────────────────────────────

export async function getVersion(): Promise<string> {
  return invoke<string>("get_version");
}

// ─── 환경 감지 (웹/데스크톱) ─────────────────────────────────

export const isTauri = (): boolean =>
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
