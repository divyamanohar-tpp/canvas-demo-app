import { useParams } from "react-router-dom";
import { syncZOrder } from "../lib/boardSync";
import { useBoardStore } from "../store/boardStore";
import type { BoardElement } from "../types/board";

function labelFor(el: BoardElement | undefined): string {
  if (!el) return "?";
  switch (el.type) {
    case "stroke":
      return "Stroke";
    case "rect":
      return "Rectangle";
    case "ellipse":
      return "Ellipse";
    case "line":
      return "Line";
    case "arrow":
      return "Arrow";
    case "text":
      return el.text.slice(0, 24) || "Text";
    case "group":
      return `Group (${el.childIds.length})`;
    default:
      return "Element";
  }
}

export function LayersPanel({ onDelete }: { onDelete: (ids: string[]) => void }) {
  const { boardId = "" } = useParams<{ boardId: string }>();
  const zOrder = useBoardStore((s) => s.zOrder);
  const elements = useBoardStore((s) => s.elements);
  const selectedIds = useBoardStore((s) => s.selectedIds);
  const setSelection = useBoardStore((s) => s.setSelection);
  const bringForward = useBoardStore((s) => s.bringForward);
  const sendBackward = useBoardStore((s) => s.sendBackward);

  const topFirst = [...zOrder].reverse();

  return (
    <aside
      style={{
        width: 260,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        borderLeft: "1px solid var(--border)",
        background: "var(--bg-elevated)",
        maxHeight: "100%",
      }}
    >
      <div
        style={{
          padding: "12px 14px",
          fontWeight: 600,
          fontSize: 13,
          letterSpacing: "0.02em",
          color: "var(--muted)",
          textTransform: "uppercase",
          borderBottom: "1px solid var(--border)",
        }}
      >
        Layers
      </div>
      <ul
        style={{
          listStyle: "none",
          margin: 0,
          padding: 8,
          overflow: "auto",
          flex: 1,
          display: "flex",
          flexDirection: "column",
          gap: 4,
        }}
      >
        {topFirst.length === 0 && (
          <li style={{ padding: 12, color: "var(--muted)", fontSize: 13 }}>Nothing on the canvas yet.</li>
        )}
        {topFirst.map((id) => {
          const el = elements[id];
          if (!el) return null;
          if ("groupId" in el && el.groupId) return null;
          const sel = selectedIds.includes(id);
          return (
            <li key={id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => setSelection([id])}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelection([id]);
                  }
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 10px",
                  borderRadius: 8,
                  cursor: "pointer",
                  background: sel ? "var(--accent-soft)" : "rgba(255,255,255,0.03)",
                  border: "1px solid " + (sel ? "rgba(59,130,246,0.4)" : "transparent"),
                  transition: "background 0.15s, border-color 0.15s",
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 2,
                    background:
                      el.type === "stroke"
                        ? (el as BoardElement & { stroke: string }).stroke
                        : el.type === "text"
                          ? (el as BoardElement & { fill: string }).fill
                          : "var(--accent)",
                    flexShrink: 0,
                  }}
                />
                <span style={{ flex: 1, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis" }}>
                  {labelFor(el)}
                </span>
                <button
                  type="button"
                  title="Delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete([id]);
                  }}
                  style={{
                    padding: "4px 8px",
                    fontSize: 12,
                    borderRadius: 6,
                    border: "none",
                    background: "rgba(244,63,94,0.15)",
                    color: "#fda4af",
                    cursor: "pointer",
                  }}
                >
                  ×
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      <div style={{ padding: 10, borderTop: "1px solid var(--border)", display: "flex", gap: 8 }}>
        <button
          type="button"
          onClick={() => {
            if (selectedIds.length !== 1) return;
            bringForward(selectedIds[0]);
            if (boardId) syncZOrder(boardId);
          }}
          disabled={selectedIds.length !== 1}
          style={miniBtn(selectedIds.length !== 1)}
        >
          ↑ Forward
        </button>
        <button
          type="button"
          onClick={() => {
            if (selectedIds.length !== 1) return;
            sendBackward(selectedIds[0]);
            if (boardId) syncZOrder(boardId);
          }}
          disabled={selectedIds.length !== 1}
          style={miniBtn(selectedIds.length !== 1)}
        >
          ↓ Back
        </button>
      </div>
    </aside>
  );
}

function miniBtn(disabled: boolean) {
  return {
    flex: 1,
    padding: "8px",
    fontSize: 12,
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: disabled ? "transparent" : "rgba(255,255,255,0.05)",
    color: disabled ? "var(--muted)" : "var(--text)",
    cursor: disabled ? "not-allowed" as const : "pointer" as const,
    opacity: disabled ? 0.5 : 1,
  };
}
