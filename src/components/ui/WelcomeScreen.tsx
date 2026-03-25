import { useStore } from "@/store";
import { startReverseparse } from "@/components/parse/ParseProgressModal";

// 최근 프로젝트 (추후 실제 저장소와 연동)
const RECENT_PROJECTS = [
  { name: "order-service",    path: "/projects/order-service",    lang: "Java",       framework: "Spring Boot",  langColor: "#58a6ff" },
  { name: "user-api",         path: "/projects/user-api",         lang: "Kotlin",     framework: "Spring Boot",  langColor: "#a371f7" },
  { name: "payment-gateway",  path: "/projects/payment-gateway",  lang: "TypeScript", framework: "NestJS",       langColor: "#3fb950" },
];

export default function WelcomeScreen() {
  const { setParseProgress, setProjectPath, setNodes, setEdges, setProjectFiles, setRawParseOutput } = useStore();

  function handleNewCanvas() {
    // 빈 캔버스 시작 — 추후 구현
  }

  function handleOpenProject() {
    startReverseparse(setParseProgress, setProjectPath, setNodes, setEdges, setProjectFiles, setRawParseOutput);
  }

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        background: "var(--bg-base)",
        padding: "40px",
      }}
    >
      {/* 로고 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          marginBottom: "8px",
        }}
      >
        <span
          style={{
            fontSize: "48px",
            background: "var(--logo-gradient)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}
        >
          ⬡
        </span>
        <span
          style={{
            fontSize: "36px",
            fontWeight: 800,
            background: "var(--logo-gradient)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            letterSpacing: "-0.5px",
          }}
        >
          FlowForge
        </span>
      </div>

      {/* 슬로건 */}
      <p
        style={{
          color: "var(--text-secondary)",
          fontSize: "14px",
          marginBottom: "40px",
        }}
      >
        코드와 플로우 다이어그램의 양방향 동기화
      </p>

      {/* 진입 카드 3종 */}
      <div
        style={{
          display: "flex",
          gap: "16px",
          marginBottom: "40px",
          flexWrap: "wrap",
          justifyContent: "center",
        }}
      >
        {/* 카드 1: 프로젝트 열기 */}
        <EntryCard
          icon="📂"
          title="기존 프로젝트 열기"
          desc="소스코드를 열면 자동으로 플로우 생성"
          highlight
          onClick={handleOpenProject}
        />

        {/* 카드 2: 새 캔버스 */}
        <EntryCard
          icon="✦"
          title="새 빈 캔버스"
          desc="노드를 직접 설계하여 코드 생성"
          onClick={handleNewCanvas}
        />

        {/* 카드 3: 템플릿 */}
        <EntryCard
          icon="🧩"
          title="템플릿 사용"
          desc="Spring Boot, NestJS 보일러플레이트"
          onClick={() => {}}
        />
      </div>

      {/* 최근 프로젝트 */}
      <div
        style={{
          width: "100%",
          maxWidth: "520px",
        }}
      >
        <div
          style={{
            fontSize: "11px",
            fontWeight: 600,
            color: "var(--text-muted)",
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            marginBottom: "8px",
          }}
        >
          최근 프로젝트
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
          {RECENT_PROJECTS.map((proj) => (
            <div
              key={proj.path}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "8px 12px",
                background: "var(--bg-card)",
                border: "var(--border-width) solid var(--border)",
                borderRadius: "var(--radius-sm)",
                cursor: "pointer",
                transition: "background 0.15s",
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = "var(--bg-hover)")
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "var(--bg-card)")
              }
            >
              {/* 언어 배지 */}
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 700,
                  padding: "2px 6px",
                  borderRadius: "var(--radius-badge)",
                  background: `${proj.langColor}18`,
                  color: proj.langColor,
                  flexShrink: 0,
                }}
              >
                {proj.lang}
              </span>

              {/* 프로젝트 이름 */}
              <span style={{ fontSize: "12px", color: "var(--text-primary)", flex: 1 }}>
                {proj.name}
              </span>

              {/* 프레임워크 */}
              <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                {proj.framework}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── 진입 카드 컴포넌트 ─────────────────────────────────────

interface EntryCardProps {
  icon: string;
  title: string;
  desc: string;
  highlight?: boolean;
  onClick: () => void;
}

function EntryCard({ icon, title, desc, highlight, onClick }: EntryCardProps) {
  return (
    <button
      onClick={onClick}
      style={{
        width: "160px",
        padding: "20px 16px",
        background: highlight ? "rgba(88,166,255,0.06)" : "var(--bg-card)",
        border: `var(--border-width) solid ${highlight ? "var(--color-controller)" : "var(--border)"}`,
        borderRadius: "var(--radius-md)",
        cursor: "pointer",
        textAlign: "center",
        transition: "all 0.15s",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "8px",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = "var(--bg-hover)";
        (e.currentTarget as HTMLButtonElement).style.borderColor = "var(--color-controller)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = highlight
          ? "rgba(88,166,255,0.06)"
          : "var(--bg-card)";
        (e.currentTarget as HTMLButtonElement).style.borderColor = highlight
          ? "var(--color-controller)"
          : "var(--border)";
      }}
    >
      <span style={{ fontSize: "24px" }}>{icon}</span>
      <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--text-primary)" }}>
        {title}
      </span>
      <span style={{ fontSize: "11px", color: "var(--text-secondary)", lineHeight: 1.4 }}>
        {desc}
      </span>
    </button>
  );
}
