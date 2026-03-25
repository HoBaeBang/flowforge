mod parser;
mod watcher;

use serde::{Deserialize, Serialize};
use std::path::Path;
use walkdir::WalkDir;

// ─── 데이터 구조 ──────────────────────────────────────────────

#[derive(Debug, Serialize, Deserialize)]
pub struct ProjectFile {
    pub path: String,
    pub name: String,
    pub extension: String,
    pub size: u64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ScanResult {
    pub files: Vec<ProjectFile>,
    pub total_count: usize,
    pub language_counts: std::collections::HashMap<String, usize>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ParseStep {
    pub step: u32,
    pub message: String,
    pub status: String,
}

// ─── Tauri 커맨드 ─────────────────────────────────────────────

/// 프로젝트 디렉토리의 소스 파일 스캔 (리버스 파싱 1단계)
#[tauri::command]
async fn scan_project(path: String) -> Result<ScanResult, String> {
    let project_path = Path::new(&path);

    if !project_path.exists() {
        return Err(format!("경로가 존재하지 않습니다: {}", path));
    }

    // 바이너리/컴파일 산출물 확장자 — 이 확장자만 제외하고 나머지는 모두 포함
    let binary_extensions = [
        // 컴파일 산출물
        "class", "jar", "war", "ear",
        // 아카이브
        "zip", "tar", "gz", "bz2", "7z", "rar", "tgz",
        // 이미지
        "png", "jpg", "jpeg", "gif", "ico", "bmp", "webp", "tiff",
        // 문서 바이너리
        "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
        // 실행 파일 / 라이브러리
        "exe", "dll", "so", "dylib", "bin", "o", "a",
        // 미디어
        "mp3", "mp4", "avi", "mov", "mkv", "wav", "flac", "ogg",
        // 폰트
        "ttf", "woff", "woff2", "eot",
        // DB
        "db", "sqlite", "sqlite3",
    ];

    let ignore_dirs = [
        "target", "node_modules", ".git", "build", "dist",
        ".idea", ".vscode", "__pycache__", ".gradle",
    ];

    let mut files = Vec::new();
    let mut language_counts: std::collections::HashMap<String, usize> = std::collections::HashMap::new();

    for entry in WalkDir::new(project_path)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| {
            // 무시할 디렉토리 제외
            if e.file_type().is_dir() {
                let name = e.file_name().to_string_lossy();
                return !ignore_dirs.contains(&name.as_ref());
            }
            true
        })
        .filter_map(|e| e.ok())
        .filter(|e| e.file_type().is_file())
    {
        let file_path = entry.path();
        let ext = file_path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_lowercase();

        let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
        // 10MB 초과 파일 스킵
        if size > 10_000_000 { continue; }
        // 바이너리 확장자 스킵 (확장자가 없는 파일은 포함 — Dockerfile, Makefile 등)
        if !ext.is_empty() && binary_extensions.contains(&ext.as_str()) { continue; }

        let name = file_path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("")
            .to_string();

        *language_counts.entry(ext.clone()).or_insert(0) += 1;

        files.push(ProjectFile {
            path: file_path.to_string_lossy().to_string(),
            name,
            extension: ext,
            size,
        });
    }

    let total_count = files.len();
    Ok(ScanResult { files, total_count, language_counts })
}

/// 파일 내용 읽기
#[tauri::command]
async fn read_file(path: String) -> Result<String, String> {
    std::fs::read_to_string(&path)
        .map_err(|e| format!("파일 읽기 실패 ({}): {}", path, e))
}

/// 파일 내용 저장
#[tauri::command]
async fn write_file(path: String, content: String) -> Result<(), String> {
    std::fs::write(&path, content)
        .map_err(|e| format!("파일 저장 실패 ({}): {}", path, e))
}

/// 앱 버전 정보 반환
#[tauri::command]
fn get_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Java 파일 AST 파싱 (리버스 파싱 2단계)
#[tauri::command]
async fn parse_java_files(paths: Vec<String>) -> Result<serde_json::Value, String> {
    let mut classes = Vec::new();

    for path in &paths {
        match std::fs::read_to_string(path) {
            Ok(source) => {
                if let Some(parsed) = parser::parse_java_file(path, &source) {
                    classes.push(parsed);
                }
            }
            Err(e) => eprintln!("파일 읽기 실패 {}: {}", path, e),
        }
    }

    let edges = parser::build_dependency_edges(&classes);
    let circular = parser::detect_circular_deps(&edges);

    Ok(serde_json::json!({
        "classes": classes,
        "edges": edges,
        "circular_deps": circular,
        "total_classes": classes.len(),
        "total_edges": edges.len(),
    }))
}

/// 파일 감시 시작
#[tauri::command]
async fn start_file_watch(project_path: String, app_handle: tauri::AppHandle) -> Result<(), String> {
    watcher::start_watching(project_path, app_handle)
}

/// 파일 감시 중지
#[tauri::command]
async fn stop_file_watch(project_path: String) -> Result<(), String> {
    watcher::stop_watching(&project_path)
}

// ─── 앱 진입점 ───────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            scan_project,
            read_file,
            write_file,
            get_version,
            parse_java_files,
            start_file_watch,
            stop_file_watch,
        ])
        .run(tauri::generate_context!())
        .expect("FlowForge 앱 실행 중 오류 발생");
}
