import type { LocalUser } from "../types/board";

export function CollaboratorsBar({
  self,
  peers,
}: {
  self: LocalUser;
  peers: { socketId: string; user: LocalUser }[];
}) {
  const all = [{ socketId: "me", user: self }, ...peers];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "8px 14px",
        borderBottom: "1px solid var(--border)",
        background: "rgba(0,0,0,0.2)",
      }}
    >
      <span style={{ fontSize: 12, color: "var(--muted)", marginRight: 4 }}>Here</span>
      <div style={{ display: "flex" }}>
        {all.map((p, i) => (
          <div
            key={p.socketId}
            title={p.user.name}
            style={{
              width: 32,
              height: 32,
              borderRadius: "50%",
              background: p.user.color,
              color: "#fff",
              display: "grid",
              placeItems: "center",
              fontSize: 12,
              fontWeight: 700,
              border: "2px solid var(--bg-elevated)",
              marginLeft: i ? -8 : 0,
              boxShadow: "var(--shadow)",
              transition: "transform 0.2s ease",
            }}
          >
            {p.user.name.slice(0, 1).toUpperCase()}
          </div>
        ))}
      </div>
      <span style={{ fontSize: 12, color: "var(--muted)" }}>
        {all.length} online
      </span>
    </div>
  );
}
