// Tauri 데스크톱 앱 진입점
// 프로덕션 빌드에서 콘솔 창을 숨김 (Windows)
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    flowforge_lib::run();
}
