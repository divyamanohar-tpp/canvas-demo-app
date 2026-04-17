import type { CSSProperties } from "react";
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

type BoardRow = { id: string; name: string; updatedAt?: number };
type BoardTemplate = "blank" | "flowchart" | "wireframe" | "mindmap";

export function HomePage() {
  const [boards, setBoards] = useState<BoardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("New board");
  const [template, setTemplate] = useState<BoardTemplate>("blank");
  const navigate = useNavigate();

  const refresh = useCallback(async () => {
    const r = await fetch("/api/boards");
    if (!r.ok) return;
    setBoards(await r.json());
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  const create = async () => {
    const r = await fetch("/api/boards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim() || "Untitled board", template }),
    });
    if (!r.ok) return;
    const b = await r.json();
    navigate(`/board/${b.id}`);
  };

  const rename = async (id: string, n: string) => {
    await fetch(`/api/boards/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: n }),
    });
    refresh();
  };

  const del = async (id: string) => {
    if (!confirm("Delete this board permanently?")) return;
    await fetch(`/api/boards/${id}`, { method: "DELETE" });
    refresh();
  };

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "48px 24px" }}>
      <h1 style={{ fontSize: "2rem", fontWeight: 700, margin: "0 0 8px", letterSpacing: "-0.03em" }}>
        Collab Whiteboard
      </h1>
      <p style={{ color: "var(--muted)", marginBottom: 32 }}>
        Infinite canvas, real-time sync, and crisp drawing tools — open a board and share the URL.
      </p>

      <div
        style={{
          display: "flex",
          gap: 12,
          marginBottom: 40,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Board name"
          style={{
            flex: 1,
            minWidth: 200,
            padding: "12px 14px",
            borderRadius: 10,
            border: "1px solid var(--border)",
            background: "var(--bg-elevated)",
            color: "var(--text)",
          }}
        />
        <button
          type="button"
          onClick={create}
          style={{
            padding: "12px 22px",
            borderRadius: 10,
            border: "none",
            background: "var(--accent)",
            color: "#fff",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Create board
        </button>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            color: "var(--muted)",
            fontSize: 13,
          }}
        >
          Template
          <select
            value={template}
            onChange={(e) => setTemplate(e.target.value as BoardTemplate)}
            style={{
              padding: "10px 12px",
              borderRadius: 10,
              border: "1px solid var(--border)",
              background: "var(--bg-elevated)",
              color: "var(--text)",
            }}
          >
            <option value="blank">Blank</option>
            <option value="flowchart">Flowchart</option>
            <option value="wireframe">Wireframe</option>
            <option value="mindmap">Mind map</option>
          </select>
        </label>
      </div>

      <h2 style={{ fontSize: "1rem", color: "var(--muted)", marginBottom: 16 }}>Your boards</h2>
      {loading && <p style={{ color: "var(--muted)" }}>Loading…</p>}
      {!loading && boards.length === 0 && (
        <p style={{ color: "var(--muted)" }}>No boards yet. Create one to get started.</p>
      )}
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {boards.map((b) => (
          <li
            key={b.id}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "14px 16px",
              borderRadius: 12,
              background: "var(--bg-elevated)",
              border: "1px solid var(--border)",
            }}
          >
            <Link
              to={`/board/${b.id}`}
              style={{ flex: 1, color: "var(--text)", textDecoration: "none", fontWeight: 600 }}
            >
              {b.name}
            </Link>
            <button
              type="button"
              onClick={() => {
                const n = prompt("Rename board", b.name);
                if (n != null) rename(b.id, n);
              }}
              style={linkBtn}
            >
              Rename
            </button>
            <button type="button" onClick={() => del(b.id)} style={{ ...linkBtn, color: "#fda4af" }}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const linkBtn: CSSProperties = {
  padding: "6px 10px",
  fontSize: 13,
  borderRadius: 8,
  border: "1px solid var(--border)",
  background: "transparent",
  color: "var(--muted)",
  cursor: "pointer",
};
