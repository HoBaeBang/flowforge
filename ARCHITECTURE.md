# FlowForge — 아키텍처 & 개발 현황 문서

> 최종 업데이트: 2026-03-26
> 작성 기준: 실제 소스코드 전수 분석

---

## 목차

1. [프로젝트 개요](#1-프로젝트-개요)
2. [기술 스택](#2-기술-스택)
3. [전체 아키텍처](#3-전체-아키텍처)
4. [디렉토리 구조](#4-디렉토리-구조)
5. [상태 관리 — Zustand Store](#5-상태-관리--zustand-store)
6. [핵심 기능별 설계 & Flow](#6-핵심-기능별-설계--flow)
   - [6.1 프로젝트 파싱 파이프라인](#61-프로젝트-파싱-파이프라인)
   - [6.2 양방향 동기화 엔진](#62-양방향-동기화-엔진)
   - [6.3 FlowInspector — 메서드 I/O 패널](#63-flowinspector--메서드-io-패널)
   - [6.4 FlowCanvas — 캔버스](#64-flowcanvas--캔버스)
   - [6.5 CodeEditor — Monaco 에디터](#65-codeeditor--monaco-에디터)
   - [6.6 네비게이션 — 캔버스 ↔ 코드](#66-네비게이션--캔버스--코드)
7. [노드 타입 & 색상 팔레트](#7-노드-타입--색상-팔레트)
8. [현재 구현 상태](#8-현재-구현-상태)
9. [남은 작업](#9-남은-작업)
10. [알려진 제약사항 & 한계](#10-알려진-제약사항--한계)

---

## 1. 프로젝트 개요

FlowForge는 **Spring Boot / Kotlin 백엔드 소스코드와 시각적 플로우 다이어그램을 양방향으로 동기화**하는 데스크탑 IDE입니다.

```
소스코드 ←──────── 양방향 동기화 ────────→ 플로우 다이어그램
(Monaco 에디터)      (useSyncEngine)       (@xyflow/react 캔버스)
```

**핵심 가치:**
- 코드를 보며 아키텍처를 시각적으로 이해
- 캔버스에서 노드/관계를 수정하면 코드에 반영
- 메서드 단위 I/O 실시간 인스펙션 (FlowInspector)
- API 엔드포인트 기준 Swim Lane 뷰 + 클래스 구조 뷰 전환

---

## 2. 기술 스택

| 레이어 | 기술 | 버전 |
|---|---|---|
| 데스크탑 컨테이너 | Tauri v2 (Rust) | 2.x |
| UI 프레임워크 | React + TypeScript | 18.x |
| 빌드 도구 | Vite | 5.x |
| 상태 관리 | Zustand | 5.x |
| 코드 에디터 | Monaco Editor (`@monaco-editor/react`) | - |
| 캔버스 | @xyflow/react | 12.x |
| Rust 파서 | regex, serde, tokio, walkdir, once_cell | - |
| 파일 감시 | notify 크레이트 | - |
| Tauri 플러그인 | dialog, fs, shell | - |

---

## 3. 전체 아키텍처

### 3.1 레이어 구조

```mermaid
graph TB
    subgraph Desktop["Tauri v2 Desktop App (Rust)"]
        subgraph Rust["Rust Backend"]
            Parser["parser/mod.rs\n(regex 기반 Java/Kotlin AST 파서)"]
            Watcher["watcher/mod.rs\n(notify 크레이트 파일 감시)"]
            Commands["lib.rs\n(Tauri 커맨드 핸들러)"]
        end
        subgraph React["React Frontend"]
            Store["store/index.ts\n(Zustand 전역 상태)"]
            subgraph Components["Components"]
                Topbar["Topbar.tsx\n(뷰모드/언어/프로젝트 열기)"]
                Sidebar["Sidebar.tsx\n(파일 트리)"]
                Canvas["FlowCanvas.tsx\n(캔버스 + Swim Lane)"]
                Editor["CodeEditor.tsx\n(Monaco + 커서 감지)"]
                Inspector["FlowInspectorPanel.tsx\n(메서드 I/O)"]
                RightPanel["RightPanel.tsx\n(노드 편집 CRUD)"]
                BottomPanel["BottomPanel.tsx\n(코드 분석 / 미구현)"]
            end
            subgraph Libs["Libraries"]
                SyncEngine["useSyncEngine.ts\n(양방향 동기화 오케스트레이터)"]
                NodeConverter["nodeConverter.ts\n(ParsedClass → FlowNode)"]
                CodeGen["codeGenerator.ts\n(FlowNode → Java/Kotlin 코드)"]
                LaneBuilder["flowLaneBuilder.ts\n(API Flow Lane 레이아웃)"]
            end
        end
    end

    Parser -->|parse_java_files| Commands
    Watcher -->|file-changed 이벤트| Commands
    Commands <-->|invoke / listen| SyncEngine
    SyncEngine <--> Store
    Store <--> Components
```

### 3.2 컴포넌트 트리

```mermaid
graph TD
    App["App.tsx\n(레이아웃 오케스트레이터)"]
    App --> Topbar
    App --> Sidebar
    App --> Center["중앙 영역"]
    App --> RightPanel
    Center --> Canvas["FlowCanvas\n(viewMode: flow|split)"]
    Center --> CodeArea["코드 영역\n(viewMode: code|split)"]
    CodeArea --> InspLeft["FlowInspectorPanel\nside=input\n(showFlowInspector=true 시)"]
    CodeArea --> CodeEditor["CodeEditor\n(Monaco)"]
    CodeArea --> InspRight["FlowInspectorPanel\nside=output\n(showFlowInspector=true 시)"]
    App --> BottomPanel
    App --> SyncToast
    App --> ParseProgressModal
    App --> WelcomeScreen["WelcomeScreen\n(!projectPath 시)"]
```

---

## 4. 디렉토리 구조

```
flowforge/
├── src/                          # React Frontend
│   ├── App.tsx                   # 레이아웃 + 리사이즈 핸들러
│   ├── main.tsx                  # React 엔트리포인트
│   ├── types/
│   │   └── index.ts              # 모든 공유 타입 (FlowNodeData, MethodInfo, NodeType 등)
│   ├── store/
│   │   └── index.ts              # Zustand 전역 스토어 (6개 슬라이스)
│   ├── components/
│   │   ├── layout/
│   │   │   ├── Topbar.tsx        # 상단 바 (뷰모드, 언어, 프로젝트, 다이어그램 모드)
│   │   │   ├── Sidebar.tsx       # 좌측 파일 트리
│   │   │   ├── RightPanel.tsx    # 우측 노드 편집 패널
│   │   │   └── BottomPanel.tsx   # 하단 패널 (Phase 5 — 코드 분석 / 미구현)
│   │   ├── canvas/
│   │   │   └── FlowCanvas.tsx    # @xyflow/react 캔버스 + Swim Lane + 팔레트
│   │   ├── editor/
│   │   │   ├── CodeEditor.tsx    # Monaco 에디터 + 커서 기반 메서드 감지
│   │   │   └── FlowInspectorPanel.tsx  # 메서드 INPUT/OUTPUT 사이드 패널
│   │   ├── nodes/
│   │   │   └── FlowNode.tsx      # 개별 플로우 노드 UI + 메서드 클릭 네비게이션
│   │   ├── parse/
│   │   │   └── ParseProgressModal.tsx  # 파싱 진행 5단계 모달
│   │   └── ui/
│   │       ├── SyncToast.tsx     # 동기화 상태 토스트
│   │       └── WelcomeScreen.tsx # 초기 진입 화면
│   ├── hooks/
│   │   └── useSyncEngine.ts      # 양방향 동기화 훅 (핵심)
│   ├── lib/
│   │   ├── codeGenerator.ts      # FlowNode → Java/Kotlin 소스코드 생성
│   │   ├── nodeConverter.ts      # Rust ParsedClass → FlowNode 변환
│   │   ├── flowLaneBuilder.ts    # ParseOutput → Swim Lane 레이아웃 계산
│   │   └── tauri.ts              # Tauri API 래퍼 (readFile, writeFile, isTauri)
│   └── styles/
│       └── global.css            # CSS 변수 디자인 토큰 전체 정의
│
└── src-tauri/                    # Rust Backend
    ├── src/
    │   ├── main.rs               # Tauri 앱 진입점
    │   ├── lib.rs                # Tauri 커맨드 정의 (scan_project, parse_java_files 등)
    │   ├── parser/
    │   │   └── mod.rs            # Java/Kotlin regex AST 파서 (핵심)
    │   └── watcher/
    │       └── mod.rs            # notify 기반 파일 감시
    ├── Cargo.toml
    └── tauri.conf.json
```

---

## 5. 상태 관리 — Zustand Store

`src/store/index.ts` — 단일 스토어, 6개 슬라이스로 구성

```mermaid
classDiagram
    class FlowState {
        nodes: FlowNode[]
        edges: Edge[]
        selectedNodeId: string|null
        laneNavigationRequest: {laneId, counter}|null
        onNodesChange()
        onEdgesChange()
        onConnect()
        setSelectedNode()
        setNodes()
        setEdges()
        updateNodeData()
        requestLaneNavigation()
    }
    class EditorState {
        code: string
        language: "java"|"kotlin"
        filePath: string|null
        isModified: boolean
        navigateRequest: {filePath, lineNumber, methodName?}|null
        setCode()
        setLanguage()
        setFilePath()
        setNavigateRequest()
    }
    class LayoutState {
        panel: PanelState
        setViewMode()
        setPanelSize()
        toggleLeft()
        toggleRight()
        toggleBottom()
    }
    class ProjectState {
        projectPath: string|null
        openFiles: ProjectFile[]
        projectFiles: ProjectFile[]
        parseProgress: ParseProgress
        setProjectPath()
        setParseProgress()
        setProjectFiles()
    }
    class DiagramState {
        diagramMode: "api-flow"|"structure"
        rawParseOutput: ParseOutput|null
        selectedFlowMethodName: string|null
        selectedFlowNodeId: string|null
        showFlowInspector: boolean
        setDiagramMode()
        setRawParseOutput()
        setSelectedFlowMethodName()
        setSelectedFlowNodeId()
        setShowFlowInspector()
    }
    class SyncState {
        isSyncing: boolean
        lastSyncAt: number|null
        syncDirection: "code-to-flow"|"flow-to-code"|null
        setSyncing()
    }
```

### PanelState 구조

```typescript
// src/types/index.ts
interface PanelState {
  leftWidth: number        // 기본 240px
  rightWidth: number       // 기본 280px
  bottomHeight: number     // 기본 200px
  viewMode: "flow" | "code" | "split"
  leftCollapsed: boolean
  rightCollapsed: boolean
  bottomCollapsed: boolean // 기본 true (닫힘)
}
```

---

## 6. 핵심 기능별 설계 & Flow

### 6.1 프로젝트 파싱 파이프라인

**관련 파일:** `ParseProgressModal.tsx`, `lib.rs`, `parser/mod.rs`, `nodeConverter.ts`, `flowLaneBuilder.ts`

```mermaid
sequenceDiagram
    participant User
    participant Topbar
    participant Modal as ParseProgressModal
    participant Tauri as Rust (lib.rs)
    participant Parser as parser/mod.rs
    participant Converter as nodeConverter.ts
    participant LaneBuilder as flowLaneBuilder.ts
    participant Store

    User->>Topbar: "프로젝트 열기" 클릭
    Topbar->>Modal: startReverseparse() 호출
    Modal->>Tauri: invoke("scan_project")
    Note over Tauri: Step 1: 파일 스캔<br/>.java/.kt 파일 목록 수집

    Modal->>Store: setParseProgress(step:1)
    Modal->>Tauri: invoke("parse_java_files", paths[])
    Note over Tauri,Parser: Step 2: AST 파싱<br/>regex로 클래스/메서드/어노테이션 추출

    Note over Tauri,Parser: Step 3: 의존성 분석<br/>injectedFields → DependencyEdge 생성

    Modal->>Store: setParseProgress(step:3)
    Tauri-->>Modal: ParseOutput {classes, edges, circular_deps}
    Modal->>Store: setRawParseOutput(parseOutput)

    Note over Modal,Converter: Step 4: 레이아웃 계산<br/>레이어별 x/y 좌표 배치

    Modal->>Converter: convertParseOutputToFlow(output)
    Converter-->>Modal: {nodes: FlowNode[], edges: Edge[]}

    Note over Modal,LaneBuilder: Step 5: Swim Lane 빌드<br/>API 엔드포인트별 레인 구성

    Modal->>LaneBuilder: buildApiFlowLanes(output)
    LaneBuilder-->>Modal: {laneNodes, laneEdges, structureNodes, structureEdges}

    Modal->>Store: setNodes(), setEdges(), setProjectFiles()
    Modal->>Store: setParseProgress(step:5, status:"done")
```

**Rust 파서 (`parser/mod.rs`) 처리 내용:**

| 추출 항목 | 방법 |
|---|---|
| 패키지명 | `^package\s+([\w.]+)` |
| 클래스명 | `(public\|abstract).*class\s+(\w+)` |
| 어노테이션 | `@(\w+)(\(.*?\))?` |
| 노드 타입 | 어노테이션으로 분류 (`@RestController` → controller) |
| 메서드 | `(public\|private\|protected).*\s+(\w+)\s*\(` |
| HTTP 메서드 | `@(GetMapping\|PostMapping\|...)` |
| 라인 번호 | 파싱 중 줄 카운터 유지 |
| 의존성 필드 | `@Autowired\|@Inject\|final` + 타입명 |

> ⚠️ **제약사항**: `line_number`가 `@Override` annotation 라인을 가리킬 수 있음 (메서드 signature 라인이 아닌 경우)

---

### 6.2 양방향 동기화 엔진

**관련 파일:** `useSyncEngine.ts`, `codeGenerator.ts`, `watcher/mod.rs`

```mermaid
flowchart LR
    subgraph CodeSide["코드 방향"]
        EditorChange["에디터 코드 변경\n(handleCodeChange)"]
        FileWatch["파일 시스템 변경\n(Rust notify 감시)"]
        Debounce["800ms 디바운스"]
        WriteFile["writeFile(filePath, code)"]
        ParseInvoke["invoke('parse_java_files')"]
        NodeMerge["기존 nodes에 머지\n(변경된 노드만 업데이트)"]
    end

    subgraph FlowSide["플로우 방향"]
        NodeEdit["노드 속성 수정\n(RightPanel CRUD)"]
        CodeGenerate["generateCode(node, lang)"]
        SetCode["setCode(generated)"]
        WriteBack["writeFile(filePath, generated)"]
    end

    EditorChange --> Debounce
    FileWatch --> Debounce
    Debounce --> WriteFile
    WriteFile --> ParseInvoke
    ParseInvoke --> NodeMerge

    NodeEdit --> CodeGenerate
    CodeGenerate --> SetCode
    SetCode --> WriteBack
```

**코드 생성기 (`codeGenerator.ts`) 지원 패턴:**

| 노드 타입 | 생성 내용 |
|---|---|
| controller | `@RestController` + `@RequestMapping` + HTTP 메서드 어노테이션 |
| service | `@Service` + `@Transactional` |
| repository | `@Repository` + `JpaRepository<T, ID>` extends |
| entity | `@Entity` + `@Table` + `@Id` + `@GeneratedValue` |
| interface | `interface` 선언 |
| configuration | `@Configuration` + `@Bean` 메서드 |
| Kotlin | `data class`, `fun`, `interface` 등 Kotlin 문법 |

> ⚠️ **미구현**: Flow → Code 동기화는 `RightPanel`에서 노드 편집 후 수동으로 `syncFlowToCode()` 호출이 필요하며, 자동 트리거가 연결되지 않은 경우가 있음

---

### 6.3 FlowInspector — 메서드 I/O 패널

**관련 파일:** `FlowInspectorPanel.tsx`, `CodeEditor.tsx`, `store/index.ts`

```mermaid
sequenceDiagram
    participant User
    participant Monaco as CodeEditor\n(Monaco)
    participant Store
    participant Inspector as FlowInspectorPanel\n(input/output)

    Note over User,Inspector: 전제: showFlowInspector = true

    User->>Monaco: 커서를 메서드 body 안으로 이동
    Monaco->>Monaco: onDidChangeCursorPosition 이벤트
    Monaco->>Monaco: detectMethodAtCursor(model, lineNumber)
    Note over Monaco: 현재 줄에서 위로 최대 60줄 탐색\n(public/private/protected 패턴 매칭)
    alt methodName != null
        Monaco->>Store: setSelectedFlowMethodName(methodName)
    else methodName == null (annotation/빈줄)
        Note over Monaco,Store: 이전 선택값 유지 (null 무시)
    end

    Note over Monaco: useEffect: filePath 변경 또는 코드 변경 시
    Monaco->>Monaco: 1순위: filePath로 nodes 매칭
    Monaco->>Monaco: 2순위: 코드에서 클래스명 추출 후 매칭
    Monaco->>Store: setSelectedFlowNodeId(node.id)

    Store->>Inspector: selectedFlowNodeId, selectedFlowMethodName 변경
    Inspector->>Inspector: nodes.find(n => n.id === effectiveNodeId)
    Inspector->>Inspector: methods.find(m => m.name === selectedFlowMethodName)
    Inspector-->>User: INPUT: params 표시
    Inspector-->>User: OUTPUT: returnType 표시
```

**노드 매칭 우선순위 (`CodeEditor.tsx`):**

```
1. filePath 일치 매칭
      ↓ 실패 시
2. 코드에서 클래스명 regex 추출 → node.id / node.data.label 매칭
      ↓ 실패 시
3. selectedFlowNodeId = null → "노드를 선택하세요" 표시
```

**Inspector 메서드 선택 로직 (`FlowInspectorPanel.tsx:58~63`):**

```typescript
// 선택된 메서드명 결정
const resolvedMethodName = selectedFlowMethodName ?? methods[0]?.name ?? null;
// 해당 메서드 데이터 조회
const selectedMethod = methods.find((m) => m.name === resolvedMethodName) ?? null;
```

---

### 6.4 FlowCanvas — 캔버스

**관련 파일:** `FlowCanvas.tsx`, `FlowNode.tsx`

```mermaid
stateDiagram-v2
    [*] --> DemoLoaded: nodes.length == 0\n→ DEMO_NODES 로드

    DemoLoaded --> ProjectLoaded: 프로젝트 파싱 완료\n→ setNodes(parsedNodes)

    ProjectLoaded --> ApiFlowMode: diagramMode = "api-flow"\nbuildApiFlowLanes()

    ProjectLoaded --> StructureMode: diagramMode = "structure"\nbuildApiFlowLanes().structureNodes

    ApiFlowMode --> LaneCollapsed: laneHeader 클릭\n→ 레인 접기
    LaneCollapsed --> ApiFlowMode: laneHeader 클릭\n→ 레인 펼치기

    ApiFlowMode --> NodeSelected: flowNode 클릭\n→ setSelectedNode(id)
    NodeSelected --> CodeOpened: Cmd+클릭 또는 휠클릭\n→ setNavigateRequest
```

**캔버스 노드 타입:**

| nodeType | 설명 |
|---|---|
| `flowNode` | 일반 Spring 클래스 노드 (FlowNode.tsx) |
| `laneHeader` | Swim Lane 헤더 (HTTP 메서드 + 경로, 클릭 시 접기/펼치기) |
| `laneDivider` | 레인 간 구분선 |
| `configGroup` | Spring Config 배경 컨테이너 (배경 그룹핑) |

**Swim Lane 레이아웃 (`flowLaneBuilder.ts`):**
- Controller의 `@GetMapping`, `@PostMapping` 등 HTTP 엔드포인트별로 레인 생성
- 각 레인에 요청 경로를 따라가는 Middleware → Controller → Service → Repository 노드 배치
- 동일 클래스가 여러 레인에 등장 시 `sharedCount` 배지 표시

---

### 6.5 CodeEditor — Monaco 에디터

**관련 파일:** `CodeEditor.tsx`

```mermaid
flowchart TD
    A["에디터 마운트\n(handleEditorDidMount)"] --> B["flowforge-dark 테마 정의"]
    B --> C["onDidChangeCursorPosition 등록"]

    C --> D{"커서 이동"}
    D --> E["detectMethodAtCursor(model, line)"]
    E --> F{"methodName != null?"}
    F -- yes --> G["setSelectedFlowMethodName(name)"]
    F -- no --> H["이전 값 유지 (no-op)"]

    I["코드/파일 변경\n(useEffect)"] --> J{"filePath 있음?"}
    J -- yes --> K["nodes.find(n.data.filePath === filePath)"]
    K --> L{"매칭됨?"}
    L -- yes --> M["setSelectedFlowNodeId(node.id)"]
    L -- no --> N["코드에서 class명 추출"]
    J -- no --> N
    N --> O["nodes.find(n.id === className)"]
    O --> M

    P["navigateRequest 변경\n(useEffect)"] --> Q{"다른 파일?"}
    Q -- yes --> R["readFile(targetPath)\n→ setCode + setFilePath"]
    R --> S["requestAnimationFrame(doNavigate)"]
    Q -- no --> S
    S --> T["revealLineInCenter + setPosition"]
    T --> U{"methodName 있음?"}
    U -- yes --> V["setSelectedFlowMethodName(methodName)\n(cursor 이벤트 덮어쓰기 방지)"]
```

**`detectMethodAtCursor` 알고리즘:**

```
현재 라인에서 위로 60줄 역방향 탐색
├── Java 패턴: /\b(public|protected|private)\b.*\s+(\w+)\s*\([^)]*\)/
├── Kotlin 패턴: /\bfun\s+(\w+)\s*\(/
├── skip 목록: if, for, while, switch, catch, try, class, interface, new, return
├── 첫 글자 소문자인 경우만 유효한 메서드명으로 인정
└── class/interface/enum 키워드 만나면 중단 (클래스 경계)
```

**커스텀 테마 색상 (`flowforge-dark`):**

| 토큰 | 색상 |
|---|---|
| keyword | `#ff7b72` (빨강, bold) |
| annotation | `#79c0ff` (파랑) |
| type | `#ffa657` (주황) |
| string | `#a5d6ff` (연파랑) |
| comment | `#8b949e` (회색, italic) |
| number | `#79c0ff` (파랑) |

---

### 6.6 네비게이션 — 캔버스 ↔ 코드

**관련 파일:** `FlowNode.tsx`, `CodeEditor.tsx`, `store/index.ts`

```mermaid
sequenceDiagram
    participant User
    participant FlowNode
    participant Store
    participant CodeEditor

    User->>FlowNode: 메서드 항목 클릭\n(예: updateMemberRole)
    FlowNode->>Store: setSelectedFlowMethodName("updateMemberRole")
    FlowNode->>Store: setSelectedFlowNodeId(nodeId)
    FlowNode->>Store: setNavigateRequest({filePath, lineNumber, methodName: "updateMemberRole"})

    Store->>CodeEditor: navigateRequest 변경 감지 (useEffect)

    alt 다른 파일인 경우
        CodeEditor->>CodeEditor: readFile(targetPath)
        CodeEditor->>Store: setCode(content) + setFilePath(targetPath)
        CodeEditor->>CodeEditor: requestAnimationFrame(doNavigate)
    else 동일 파일인 경우
        CodeEditor->>CodeEditor: doNavigate() 즉시 실행
    end

    CodeEditor->>CodeEditor: revealLineInCenter(lineNumber)
    CodeEditor->>CodeEditor: setPosition({lineNumber, column:1})
    Note over CodeEditor: onDidChangeCursorPosition 이벤트 발생<br/>→ detectMethodAtCursor 실행<br/>→ @Override 라인이면 이전 메서드 감지 가능
    CodeEditor->>Store: setSelectedFlowMethodName("updateMemberRole")\n[methodName으로 최종 덮어쓰기]
```

> 핵심 수정: `doNavigate()` 내에서 `methodName`이 있으면 cursor 이벤트 결과를 덮어써 `@Override` 라인 오감지 문제를 방지

---

## 7. 노드 타입 & 색상 팔레트

`src/types/index.ts` 기준

| nodeType | 색상 | Spring 역할 |
|---|---|---|
| `controller` | `#58a6ff` 파랑 | `@RestController`, `@Controller` |
| `service` | `#a371f7` 보라 | `@Service` |
| `repository` | `#3fb950` 초록 | `@Repository`, `JpaRepository` |
| `entity` | `#e3b341` 노랑 | `@Entity` |
| `middleware` | `#f78166` 빨강 | Filter, Interceptor, AOP |
| `interface` | `#38bdf8` 하늘 (점선) | `interface` |
| `abstractClass` | `#c4b5fd` 연보라 (italic) | `abstract class` |
| `configuration` | `#fbbf24` 황금 | `@Configuration` |
| `database` | `#22d3ee` 청록 | DB 연결 레이어 |
| `externalApi` | `#fb923c` 주황 | 외부 API 클라이언트 |
| `messageBroker` | `#f472b6` 핑크 | Kafka, RabbitMQ 등 |
| `cache` | `#818cf8` 인디고 | Redis, Ehcache 등 |

---

## 8. 현재 구현 상태

### ✅ 완료된 기능

| 기능 | 파일 |
|---|---|
| Tauri v2 데스크탑 앱 기반 셋업 | `src-tauri/` |
| Monaco 에디터 (flowforge-dark 테마) | `CodeEditor.tsx` |
| @xyflow/react 캔버스 (13종 노드) | `FlowCanvas.tsx`, `FlowNode.tsx` |
| Rust regex 기반 Java/Kotlin 파서 | `parser/mod.rs` |
| 5단계 역방향 파싱 파이프라인 | `ParseProgressModal.tsx`, `lib.rs` |
| Rust 파일 감시 (notify) | `watcher/mod.rs` |
| 코드 → 플로우 동기화 (800ms 디바운스) | `useSyncEngine.ts` |
| 플로우 → 코드 생성 (Java/Kotlin) | `codeGenerator.ts` |
| Swim Lane (API 엔드포인트별) | `flowLaneBuilder.ts` |
| 구조 뷰 / API 플로우 뷰 전환 | `Topbar.tsx` |
| Swim Lane 접기/펼치기 | `FlowCanvas.tsx` |
| 좌측 파일 트리 Sidebar | `Sidebar.tsx` |
| 우측 노드 편집 패널 (CRUD) | `RightPanel.tsx` |
| 노드 팔레트 (6종 추가 가능) | `FlowCanvas.tsx` |
| 노드 삭제 (Delete 키) | `FlowCanvas.tsx` |
| 언어 전환 (Java ↔ Kotlin) | `Topbar.tsx` |
| FlowInspector (메서드 I/O 패널) | `FlowInspectorPanel.tsx` |
| Inspector: 커서 기반 메서드 자동 감지 | `CodeEditor.tsx` |
| Inspector: 캔버스 메서드 클릭 → I/O 표시 | `FlowNode.tsx`, `CodeEditor.tsx` |
| Inspector: annotation 라인 오감지 수정 | `CodeEditor.tsx` |
| Inspector: 클래스명 fallback 매칭 | `CodeEditor.tsx` |
| navigateRequest에 methodName 전달 | `store/index.ts`, `FlowNode.tsx`, `CodeEditor.tsx` |
| 분할 뷰 (캔버스 + 코드 동시) | `App.tsx` |
| 리사이즈 핸들 (좌/우/하단/중앙 분할선) | `App.tsx` |
| Minimap, Controls | `FlowCanvas.tsx` |
| 동기화 토스트 | `SyncToast.tsx` |
| 웰컴 스크린 | `WelcomeScreen.tsx` |
| 파싱 진행 모달 | `ParseProgressModal.tsx` |

### ⚠️ 부분 구현 / 불안정

| 기능 | 문제 | 파일 |
|---|---|---|
| 플로우 → 코드 동기화 자동 트리거 | `syncFlowToCode()`가 `RightPanel` 저장 버튼과 연결이 불명확 | `useSyncEngine.ts`, `RightPanel.tsx` |
| detectMethodAtCursor 60줄 제한 | 메서드 body가 60줄 이상이면 signature 미감지 | `CodeEditor.tsx` |
| Rust 파서 `line_number` 정확도 | `@Override` 라인을 가리키는 경우 존재 (방어 코드로 보완) | `parser/mod.rs` |
| Swim Lane 자동 생성 완성도 | Controller 외 클래스의 레인 구성 불완전 | `flowLaneBuilder.ts` |
| Inspector 파라미터 필드 확장 | 복합 타입의 필드 목록은 `id`, `name`만 하드코딩 | `FlowInspectorPanel.tsx:240` |

### ❌ 미구현

| 기능 | 설명 |
|---|---|
| BottomPanel 코드 분석 | Phase 5 예정, 현재 빈 패널 |
| AI 어시스턴트 채팅 | Phase 5 예정 |
| 실행 취소/다시 실기 (Undo/Redo) | 캔버스 및 에디터 변경 이력 없음 |
| 노드 간 엣지 자동 생성 | 파싱된 의존성 기반 엣지는 있으나 수동 연결 후 코드 반영 없음 |
| 저장 상태 (isModified) 활용 | `isModified` 플래그 존재하나 UI에 표시되지 않음 |
| 다중 파일 탭 관리 | `openFiles` 배열 존재하나 탭 UI 미구현 |
| 검색/필터 (노드, 메서드) | 없음 |
| 테스트 코드 | 없음 |
| 에러 경계 외 에러 처리 | API 호출 실패 시 console.error만 |

---

## 9. 남은 작업

### Phase 5 — AI & 코드 분석 (진행 중)

```mermaid
gantt
    title FlowForge 개발 로드맵
    dateFormat YYYY-MM-DD
    section 완료
    Phase 1 기반 셋업          :done, p1, 2026-03-01, 5d
    Phase 2 파싱 파이프라인    :done, p2, after p1, 5d
    Phase 3 양방향 동기화      :done, p3, after p2, 5d
    Phase 4 UI 완성            :done, p4, after p3, 7d
    section 진행중
    Phase 5 AI + 분석          :active, p5, 2026-03-20, 14d
    section 예정
    Phase 6 안정화 + 출시      :p6, after p5, 14d
```

### Phase 5 세부 작업

| 우선순위 | 작업 | 관련 파일 |
|---|---|---|
| 🔴 높음 | BottomPanel 코드 분석 탭 구현 | `BottomPanel.tsx` |
| 🔴 높음 | RightPanel → syncFlowToCode 자동 연결 | `RightPanel.tsx`, `useSyncEngine.ts` |
| 🔴 높음 | Inspector 복합 타입 필드 실제 파싱 | `FlowInspectorPanel.tsx` |
| 🟡 중간 | 다중 파일 탭 UI 구현 | `openFiles` 활용 |
| 🟡 중간 | isModified 표시 (탭/타이틀바) | `EditorState` |
| 🟡 중간 | detectMethodAtCursor 60줄 제한 → 브레이스 카운팅 방식으로 개선 | `CodeEditor.tsx` |
| 🟡 중간 | Rust 파서 line_number 정확도 개선 | `parser/mod.rs` |
| 🟢 낮음 | AI 어시스턴트 채팅 UI | 신규 컴포넌트 |
| 🟢 낮음 | 노드 검색/필터 | 신규 기능 |
| 🟢 낮음 | Undo/Redo | Zustand 미들웨어 |

### Phase 6 — 안정화

- 전체 E2E 테스트
- 빌드 최적화 (번들 크기)
- 에러 처리 강화 (토스트 에러 메시지)
- macOS / Windows 배포 패키지

---

## 10. 알려진 제약사항 & 한계

### Rust 파서 한계

1. **정규식 기반** — 진짜 AST 파서가 아니므로 복잡한 generic 중첩이나 람다 표현식에서 오파싱 가능
2. **line_number 부정확** — 일부 케이스에서 `@Override` annotation 라인을 메서드 라인으로 반환 (방어코드로 보완됨)
3. **Kotlin data class** — 생성자 파라미터를 메서드로 오인 가능
4. **내부 클래스** — 중첩 클래스 파싱 미지원

### FlowInspector 한계

1. **복합 타입 필드 확장** — `id`, `name` 하드코딩, 실제 DTO 필드 파싱 미구현
2. **60줄 역방향 탐색** — 매우 긴 메서드(60줄+)에서 body 하단에서 signature 감지 불가
3. **오버로딩** — 같은 이름의 메서드가 여러 개일 경우 첫 번째만 표시

### 동기화 한계

1. **플로우 → 코드**: 생성된 코드는 **골격(skeleton)** 수준이며 기존 비즈니스 로직을 보존하지 않음
2. **코드 → 플로우**: 변경된 노드만 머지하므로 새로 추가된 파일은 풀 재파싱 필요

### 성능

1. 대형 프로젝트(500+ 클래스)에서 파싱 속도 미검증
2. Swim Lane 노드가 많을 때 캔버스 렌더링 성능 미최적화

---

*이 문서는 실제 소스코드(`src/`, `src-tauri/`) 전수 분석을 기반으로 작성되었습니다.*
