// 파일 시스템 감시 모듈
// Java/Kotlin 파일 변경 시 프론트엔드에 이벤트 전송

use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use once_cell::sync::Lazy;
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

/// 파일 변경 이벤트 페이로드 (프론트엔드로 전송)
#[derive(Debug, Clone, serde::Serialize)]
pub struct FileChangeEvent {
    pub path: String,
    pub kind: String,      // "modified" | "created" | "deleted"
    pub extension: String,
}

/// 지원하는 언어 확장자 목록
const SUPPORTED_EXTENSIONS: &[&str] = &[
    "java", "kt", "kts", "ts", "tsx", "js", "py", "go", "rs",
];

/// 활성 파일 감시자 목록 (경로 → 감시자)
static WATCHERS: Lazy<Mutex<HashMap<String, RecommendedWatcher>>> =
    Lazy::new(|| Mutex::new(HashMap::new()));

/// 프로젝트 경로에 파일 감시자 등록
pub fn start_watching(project_path: String, app_handle: AppHandle) -> Result<(), String> {
    let mut map = WATCHERS.lock().map_err(|e| e.to_string())?;

    if map.contains_key(&project_path) {
        return Ok(()); // 이미 감시 중
    }

    let handle = app_handle.clone();

    let mut watcher = notify::recommended_watcher(move |result: Result<Event, notify::Error>| {
        match result {
            Ok(event) => {
                let kind_str = match event.kind {
                    EventKind::Modify(_) => "modified",
                    EventKind::Create(_) => "created",
                    EventKind::Remove(_) => "deleted",
                    _ => return,
                };

                for event_path in event.paths {
                    let ext = event_path
                        .extension()
                        .and_then(|e| e.to_str())
                        .unwrap_or("")
                        .to_lowercase();

                    if SUPPORTED_EXTENSIONS.contains(&ext.as_str()) {
                        let payload = FileChangeEvent {
                            path: event_path.to_string_lossy().to_string(),
                            kind: kind_str.to_string(),
                            extension: ext,
                        };

                        // 프론트엔드로 이벤트 전송
                        let _ = handle.emit("file-changed", &payload);
                    }
                }
            }
            Err(e) => eprintln!("파일 감시 오류: {}", e),
        }
    })
    .map_err(|e| format!("감시자 생성 실패: {}", e))?;

    watcher
        .watch(Path::new(&project_path), RecursiveMode::Recursive)
        .map_err(|e| format!("경로 감시 시작 실패: {}", e))?;

    map.insert(project_path, watcher);
    Ok(())
}

/// 파일 감시 중지
pub fn stop_watching(project_path: &str) -> Result<(), String> {
    let mut map = WATCHERS.lock().map_err(|e| e.to_string())?;
    map.remove(project_path);
    Ok(())
}
