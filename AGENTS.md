<!-- Generated: 2026-03-19 | Updated: 2026-03-21 -->

# FlowForge

## Purpose
FlowForge is a visual programming IDE that provides **bidirectional synchronization between source code and flow diagrams**. Developers can write code that automatically becomes a visual node graph, or design flows visually and have working code generated.

**현재 상태: Phase 5 진행 중 (Phases 1~4 완료)**

## Key Files
| File | Description |
|------|-------------|
| `package.json` | Node.js 의존성 (React, Monaco, xyflow, Zustand) |
| `vite.config.ts` | Vite 빌드 설정 (포트 1420, @/ alias) |
| `src/types/index.ts` | 핵심 타입 (FlowNodeData, NodeType, MethodInfo, ProjectFile) |
| `src/store/index.ts` | Zustand 전역 상태 (5개 슬라이스) |
| `src/App.tsx` | 전체 레이아웃 + useSyncEngine 초기화 |
| `src-tauri/Cargo.toml` | Rust 의존성 (tauri v2, regex, notify, once_cell) |
| `src-tauri/src/lib.rs` | Tauri 커맨드 진입점 |

## Subdirectories
| Directory | Purpose |
|-----------|-------------------------------------------------------------------------|
| `src/components/` | React 컴포넌트 (canvas, editor, layout, nodes, parse, ui) |
| `src/hooks/` | useSyncEngine — 양방향 동기화 코디네이터 |
| `src/lib/` | codeGenerator, nodeConverter, tauri API 래퍼 |
| `src/styles/` | global.css — CSS 변수 디자인 토큰 |
| `src-tauri/src/parser/` | Rust Java/Kotlin AST 파서 (regex 기반) |
| `src-tauri/src/watcher/` | Rust 파일 변경 감시 (notify 크레이트) |
| `docs/` | 설계 문서, 아키텍처 다이어그램, UI 목업 |
| `.omc/` | Oh My Claude 도구 상태 파일 — 개발과 무관, 필요시에만 참조 |

## Architecture Overview

Three-layer architecture derived from the system design:

```
┌─────────────────────────── UI Layer ──────────────────────────────┐
│  Canvas Engine │ Code Editor (Monaco) │ Props Panel │ Minimap     │
└──────────────────────────────┬────────────────────────────────────┘
                               │
┌─────────────────────────── Core Engine ───────────────────────────┐
│  Flow Graph (DAG)  │  Sync Engine (↔)  │  Code Generator          │
└──────────────────────────────┬────────────────────────────────────┘
                               │
┌────────────────────── Language Intelligence ───────────────────────┐
│  AST Parser (10 langs)  │  Dep Analyzer  │  AI Classifier  │ Adapters │
└───────────────────────────────────────────────────────────────────┘
```

## For AI Agents

### Working In This Repository
- This is a **greenfield project** — check `docs/` before writing any code to align with the established architecture
- The planning document (`docs/FlowForge_기획서.docx`) is the source of truth for product requirements (Korean)
- The architecture SVG (`docs/flowforge_system_architecture.svg`) defines component boundaries
- HTML files in `docs/` are UI mockups/prototypes, not production code
- When implementing, create language-specific adapters as plugins to avoid coupling the core engine to any single language

### Key Design Decisions
- **Bidirectional sync** (code↔flow) is the central challenge — the Sync Engine must handle conflicts and partial edits gracefully
- **DAG** (Directed Acyclic Graph) is the internal representation for the Flow Graph
- **Monaco Editor** is the chosen code editor component
- **AST parsing** supports 10 languages (specific list TBD from `기획서.docx`); JavaParser confirmed for Java
- Framework adapters use a **plugin architecture**
- **Circular dependency detection** is a first-class feature of the Dep Analyzer
- **AI node classification** runs as step 4 of the reverse-parse pipeline (after AST + dep graph)
- **5-step reverse parse pipeline**: file scan → AST parse → dep graph → AI classify → layout generation

### Testing Requirements
- When source code exists: unit test AST parser per supported language
- Integration tests must cover the bidirectional sync cycle (code→flow→code round-trip)
- UI tests for canvas interactions (drag, connect, delete nodes)

### Common Patterns
- Each language adapter implements a shared `LanguageAdapter` interface
- Nodes in the flow graph map 1:1 to code constructs (functions, classes, methods)
- Edges represent data flow or call dependencies

## Dependencies

### External (Confirmed)
- **Tauri (Rust)** — 데스크톱 앱 프레임워크 (20~50MB, Electron 대비 경량/고성능)
- **React + TypeScript** — UI 프레임워크
- **Monaco Editor** — 코드 에디터 (VS Code 코어)
- **React Flow (xyflow)** — 플로우 캔버스 (MIT 라이선스, 무료)
- **eclipse.jdt.ls** — Java Language Server
- **kotlin-language-server** — Kotlin Language Server
- **JavaParser** — Java AST 파싱 라이브러리
- AST Diff 엔진 — 양방향 동기화 핵심

<!-- MANUAL: 아래 내용은 수동으로 관리되는 프로젝트 컨텍스트입니다 -->

## AI 에이전트 작업 규칙

### 언어 규칙
- 이 프로젝트의 모든 대화 및 생성 문서는 **한글**로 작성한다
- 코드, 파일명, 기술 용어는 영어 그대로 사용하되, 설명·제목·본문은 한글로 작성

### 문서 관리 규칙
- 이 프로젝트와 관련된 모든 문서는 **이 프로젝트 디렉토리 내부**에서 관리한다
- Claude 메모리에 기록하더라도 반드시 프로젝트 내부(이 파일 또는 `docs/`)에도 동일 내용을 반영한다

### 디렉토리 처리 방침
- `.idea/` — 완전히 무시 (IDE 설정 파일, 개발 내용과 무관)
- `.omc/` — 기본적으로 무시, 명시적으로 필요한 경우에만 참조

### 확정 기술 스택
| 역할 | 기술 | 선택 이유 요약 |
|------------------------|--------------------------|--------------------------------------|
| 데스크톱 프레임워크 | Tauri (Rust) | 경량(20~50MB), 고성능, Electron 대비 메모리 효율 |
| UI 프레임워크 | React + TypeScript | 생태계, 타입 안전성 |
| 코드 에디터 | Monaco Editor | VS Code 코어, IntelliSense 내장 |
| 플로우 캔버스 | React Flow (xyflow) | MIT 라이선스 무료, 커스터마이징 용이 |
| Java LSP | eclipse.jdt.ls | 공식 Java Language Server |
| Kotlin LSP | kotlin-language-server | JetBrains 공식 |
| Java AST 파싱 | JavaParser | 성숙한 오픈소스 |
| 양방향 동기화 | AST Diff 엔진 | 코드↔플로우 충돌 없는 동기화 |

→ 상세 근거: `docs/flowforge_tech_decisions.html` (8개 ADR)

### 개발 로드맵 (5 Phase, 총 11~15개월)
| Phase | 내용 |
|-------|----------------------------------------------|
| 1 | Foundation — Tauri + Monaco + React Flow 기본 통합 |
| 2 | Reverse Parse — 5단계 파이프라인 구현 |
| 3 | 양방향 동기화 — AST Diff 엔진 |
| 4 | IntelliJ급 기능 — LSP, 디버깅, 리팩토링 |
| 5 | AI 통합 — 노드 분류, 코드 생성 |

→ 상세 계획: `docs/flowforge_dev_roadmap.html`
