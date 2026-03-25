import { useEffect, useState } from "react";
import { useStore } from "@/store";

export default function SyncToast() {
  const { isSyncing, syncDirection, lastSyncAt } = useStore();
  // 완료 알림을 잠깐 표시하기 위한 상태
  const [showDone, setShowDone] = useState(false);

  // 동기화 완료 시 1.5초간 완료 메시지 표시
  useEffect(() => {
    if (!isSyncing && lastSyncAt) {
      setShowDone(true);
      const timer = setTimeout(() => setShowDone(false), 1500);
      return () => clearTimeout(timer);
    }
  }, [isSyncing, lastSyncAt]);

  if (!isSyncing && !showDone) return null;

  const isDone = !isSyncing && showDone;

  const message = isDone
    ? "✓ 동기화 완료"
    : syncDirection === "code-to-flow"
      ? "⟳ 코드 변경 감지 — 플로우 업데이트 중..."
      : "⟳ 플로우 변경 감지 — 코드 생성 중...";

  const borderColor = isDone ? "var(--color-repository)" : "var(--color-controller)";
  const textColor   = isDone ? "var(--color-repository)" : "var(--color-controller)";

  return (
    <div
      style={{
        position: "fixed",
        bottom: "16px",
        left: "50%",
        transform: "translateX(-50%)",
        background: "var(--bg-elevated)",
        border: `var(--border-width) solid ${borderColor}`,
        borderRadius: "var(--radius-badge)",
        padding: "6px 14px",
        fontSize: "11px",
        color: textColor,
        display: "flex",
        alignItems: "center",
        gap: "6px",
        boxShadow: "0 4px 16px rgba(0,0,0,0.4)",
        zIndex: 9999,
        animation: "fadeIn 0.2s ease",
        pointerEvents: "none",
        transition: "all 0.2s ease",
      }}
    >
      {!isDone && <span className="sync-indicator">●</span>}
      {message}
    </div>
  );
}
