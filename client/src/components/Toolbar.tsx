import type { CSSProperties } from "react";
import { useParams } from "react-router-dom";
import { useBoardStore } from "../store/boardStore";
import { syncGroupAfterCreate, syncUngroup } from "../lib/boardSync";
import type { Tool } from "../types/board";

const tools: { id: Tool; label: string; shortcut?: string }[] = [
  { id: "select", label: "Select", shortcut: "V" },
  { id: "pan", label: "Pan", shortcut: "H" },
  { id: "brush", label: "Draw", shortcut: "B" },
  { id: "eraser", label: "Eraser", shortcut: "E" },
  { id: "rect", label: "Rect", shortcut: "R" },
  { id: "ellipse", label: "Ellipse", shortcut: "O" },
  { id: "line", label: "Line", shortcut: "L" },
  { id: "arrow", label: "Arrow", shortcut: "A" },
  { id: "text", label: "Text", shortcut: "T" },
];

export function Toolbar() {
  const { boardId = "" } = useParams<{ boardId: string }>();
  const tool = useBoardStore((s) => s.tool);
  const setTool = useBoardStore((s) => s.setTool);
  const brushColor = useBoardStore((s) => s.brushColor);
  const setBrushColor = useBoardStore((s) => s.setBrushColor);
  const brushSize = useBoardStore((s) => s.brushSize);
  const setBrushSize = useBoardStore((s) => s.setBrushSize);
  const fillColor = useBoardStore((s) => s.fillColor);
  const setFillColor = useBoardStore((s) => s.setFillColor);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const past = useBoardStore((s) => s.past.length);
  const future = useBoardStore((s) => s.future.length);
  const resetView = useBoardStore((s) => s.resetView);
  const groupSelection = useBoardStore((s) => s.groupSelection);
  const ungroupSelection = useBoardStore((s) => s.ungroupSelection);
  const selectedIds = useBoardStore((s) => s.selectedIds);
  const elements = useBoardStore((s) => s.elements);
  const canUngroup = selectedIds.some((id) => elements[id]?.type === "group");

  return (
    <div
      className="toolbar"
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        background: "var(--bg-elevated)",
        borderBottom: "1px solid var(--border)",
      }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {tools.map((t) => (
          <button
            key={t.id}
            type="button"
            title={`${t.label}${t.shortcut ? ` (${t.shortcut})` : ""}`}
            onClick={() => setTool(t.id)}
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              border: "1px solid " + (tool === t.id ? "var(--accent)" : "transparent"),
              background: tool === t.id ? "var(--accent-soft)" : "rgba(255,255,255,0.04)",
              color: "var(--text)",
              fontWeight: tool === t.id ? 600 : 500,
              fontSize: 13,
              transition: "background 0.15s, border-color 0.15s",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        style={{
          width: 1,
          height: 28,
          background: "var(--border)",
          margin: "0 4px",
        }}
      />

      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--muted)" }}>
        Stroke
        <input
          type="color"
          value={brushColor.startsWith("#") && brushColor.length >= 7 ? brushColor : "#1e293b"}
          onChange={(e) => setBrushColor(e.target.value)}
          style={{ width: 36, height: 32, border: "none", borderRadius: 6, cursor: "pointer" }}
        />
      </label>

      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--muted)" }}>
        Fill
        <select
          value={fillColor}
          onChange={(e) => setFillColor(e.target.value)}
          style={{
            padding: "6px 10px",
            borderRadius: 8,
            border: "1px solid var(--border)",
            background: "var(--bg)",
            color: "var(--text)",
          }}
        >
          <option value="transparent">None</option>
          <option value="rgba(59,130,246,0.25)">Blue tint</option>
          <option value="rgba(244,63,94,0.2)">Rose tint</option>
          <option value="rgba(34,197,94,0.2)">Green tint</option>
          <option value="#fef3c7">Cream</option>
          <option value="#1e293b">Slate</option>
        </select>
      </label>

      <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--muted)" }}>
        Size
        <input
          type="range"
          min={1}
          max={48}
          value={brushSize}
          onChange={(e) => setBrushSize(Number(e.target.value))}
        />
        <span style={{ fontVariantNumeric: "tabular-nums", minWidth: 22 }}>{brushSize}</span>
      </label>

      <div style={{ display: "flex", gap: 6 }}>
        <button
          type="button"
          onClick={() => undo()}
          disabled={!past}
          style={btnStyle(!past)}
          title="Undo (⌘Z)"
        >
          Undo
        </button>
        <button
          type="button"
          onClick={() => redo()}
          disabled={!future}
          style={btnStyle(!future)}
          title="Redo (⌘⇧Z)"
        >
          Redo
        </button>
        <button type="button" onClick={() => resetView()} style={btnStyle(false)} title="Reset zoom">
          Reset view
        </button>
        <button
          type="button"
          onClick={() => {
            groupSelection();
            if (boardId) syncGroupAfterCreate(boardId);
          }}
          disabled={selectedIds.length < 2}
          style={btnStyle(selectedIds.length < 2)}
          title="Group (⌘G)"
        >
          Group
        </button>
        <button
          type="button"
          onClick={() => {
            const gid = selectedIds.find((id) => elements[id]?.type === "group");
            ungroupSelection();
            if (boardId && gid) syncUngroup(boardId, gid);
          }}
          disabled={!canUngroup}
          style={btnStyle(!canUngroup)}
          title="Ungroup (⌘⇧G)"
        >
          Ungroup
        </button>
      </div>
    </div>
  );
}

function btnStyle(disabled: boolean): CSSProperties {
  return {
    padding: "8px 12px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: disabled ? "transparent" : "rgba(255,255,255,0.06)",
    color: disabled ? "var(--muted)" : "var(--text)",
    opacity: disabled ? 0.45 : 1,
    cursor: disabled ? "not-allowed" : "pointer",
    fontSize: 13,
    fontWeight: 500,
    transition: "background 0.15s",
  };
}
