# ⬡ FlowForge

> 코드와 플로우 다이어그램을 양방향으로 동기화하는 비주얼 프로그래밍 IDE

FlowForge는 Java·Kotlin 백엔드 개발자를 위한 비주얼 IDE입니다. 소스코드를 열면 자동으로 플로우 다이어그램이 생성되고, 반대로 다이어그램을 편집하면 코드가 생성됩니다.

---

## 주요 기능

- **양방향 동기화** — 코드 수정 시 플로우 자동 업데이트, 플로우 수정 시 코드 자동 생성
- **5단계 리버스 파싱** — 기존 프로젝트를 열면 자동으로 노드 그래프 생성
- **13종 노드 타입** — Controller, Service, Repository, Entity, Interface 등
- **Java/Kotlin 특화** — LSP 기반 IntelliJ급 자동완성 및 리팩토링
- **다형성 시각화** — `@Profile`, `@Conditional` 조건부 라우팅 표현
- **순환 의존 감지** — 의존성 분석기가 자동으로 순환 의존을 감지·표시
- **클래스 파일 직접 열기** — 노드에서 휠클릭(중간 버튼) 또는 Cmd/Ctrl+클릭으로 해당 소스 파일 1번 줄로 이동

---

## 기술 스택

| 역할 | 기술 |
|------|------|
| 데스크톱 프레임워크 | Tauri v2 (Rust) |
| UI 프레임워크 | React + TypeScript |
| 코드 에디터 | Monaco Editor |
| 플로우 캔버스 | React Flow (xyflow) |
| 상태 관리 | Zustand |
| 빌드 도구 | Vite |
| Java LSP | eclipse.jdt.ls |
| Kotlin LSP | kotlin-language-server |
| Java AST 파싱 | JavaParser (Rust FFI 예정) |

---

## 개발 환경 준비

### 필수 요구사항

- Node.js 18+
- Rust 1.70+ (`rustup` 으로 설치)
- macOS: Xcode Command Line Tools

```bash
# Rust 설치
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
```

### 설치 및 실행

```bash
# 의존성 설치
npm install

# 개발 서버 실행 (웹 브라우저)
npm run dev

# Tauri 데스크톱 앱 개발 모드
npm run tauri:dev

# 프로덕션 빌드
npm run tauri:build
```

### 프론트엔드만 빌드 (Tauri 없이)

```bash
npm run build
npm run preview
```

---

## 프로젝트 구조

```
flowforge/
├── src/                      # React 프론트엔드
│   ├── components/
│   │   ├── canvas/           # FlowCanvas — React Flow 캔버스 + 노드 팔레트
│   │   ├── editor/           # CodeEditor — Monaco + FlowForge 다크 테마
│   │   ├── layout/           # Topbar, Sidebar, RightPanel, BottomPanel
│   │   ├── nodes/            # FlowNode — 13종 커스텀 노드 컴포넌트
│   │   ├── parse/            # ParseProgressModal — 5단계 리버스 파싱 UI
│   │   └── ui/               # SyncToast, WelcomeScreen
│   ├── hooks/
│   │   └── useSyncEngine.ts  # 양방향 동기화 코디네이터 (800ms 디바운스)
│   ├── lib/
│   │   ├── codeGenerator.ts  # Java/Kotlin 코드 생성기
│   │   ├── nodeConverter.ts  # ParsedClass → FlowNode 변환 + 자동 레이아웃
│   │   └── tauri.ts          # Tauri API 래퍼 (파일 I/O, 다이얼로그)
│   ├── store/                # Zustand 전역 상태 (5개 슬라이스)
│   ├── styles/               # global.css — CSS 변수 디자인 토큰
│   └── types/                # FlowNodeData, NodeType, MethodInfo, ProjectFile
├── src-tauri/                # Rust/Tauri 백엔드
│   ├── src/
│   │   ├── main.rs           # 앱 진입점
│   │   ├── lib.rs            # Tauri 커맨드 (scan, parse, file_watch)
│   │   ├── parser/           # regex 기반 Java/Kotlin AST 파서
│   │   └── watcher/          # notify 크레이트 파일 변경 감시
│   └── Cargo.toml            # 의존성: tauri, regex, notify, once_cell
└── docs/                     # 설계 문서 및 UI 목업
    ├── 설계문서.md             # 한글 설계 문서 + 개발 현황
    └── *.html                # 아키텍처 다이어그램, 노드 타입, 로드맵
```

---

## 개발 로드맵

| Phase | 내용 | 상태 |
|-------|------|------|
| 1 | Foundation — Tauri v2 + Monaco + React Flow + Zustand 기본 통합 | ✅ 완료 |
| 2 | Reverse Parse — 5단계 리버스 파싱 파이프라인 (scan→AST→deps→layout) | ✅ 완료 |
| 3 | 양방향 동기화 — Rust watcher + codeGenerator + useSyncEngine | ✅ 완료 |
| 4 | 고급 UI — 파일 트리, 노드 편집, 팔레트, 언어 전환, Kotlin 파서 | ✅ 완료 |
| 5 | AI 통합 — 코드 분석, AI 채팅 UI, 빌드 패널 | 🔄 진행 중 |

---

## 라이선스

MIT
