import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { WhiteboardStage } from "../components/canvas/WhiteboardStage";
import { CollaboratorsBar } from "../components/CollaboratorsBar";
import { LayersPanel } from "../components/LayersPanel";
import { TextEditOverlay } from "../components/TextEditOverlay";
import { Toolbar } from "../components/Toolbar";
import { syncGroupAfterCreate, syncUngroup } from "../lib/boardSync";
import { getSocket } from "../lib/socket";
import { getLocalUser } from "../lib/user";
import { useBoardStore } from "../store/boardStore";
import type { BoardElement, LocalUser, RemoteCursor, Tool } from "../types/board";

export function BoardPage() {
  const { boardId = "" } = useParams<{ boardId: string }>();
  const [title, setTitle] = useState("Board");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [peers, setPeers] = useState<{ socketId: string; user: LocalUser }[]>([]);
  const [cursors, setCursors] = useState<Record<string, RemoteCursor>>({});
  const self = useRef(getLocalUser());
  const hydrateFromServer = useBoardStore((s) => s.hydrateFromServer);
  const setBoardMeta = useBoardStore((s) => s.setBoardMeta);
  const applyRemoteUpsert = useBoardStore((s) => s.applyRemoteUpsert);
  const applyRemoteDelete = useBoardStore((s) => s.applyRemoteDelete);
  const applyRemoteReorder = useBoardStore((s) => s.applyRemoteReorder);
  const upsertElement = useBoardStore((s) => s.upsertElement);
  const removeElements = useBoardStore((s) => s.removeElements);
  const undo = useBoardStore((s) => s.undo);
  const redo = useBoardStore((s) => s.redo);
  const setTool = useBoardStore((s) => s.setTool);
  const selectedIds = useBoardStore((s) => s.selectedIds);
  const groupSelection = useBoardStore((s) => s.groupSelection);
  const ungroupSelection = useBoardStore((s) => s.ungroupSelection);
  const boardName = useBoardStore((s) => s.boardName);

  const emitUpsert = useCallback(
    (el: BoardElement) => {
      const sock = getSocket();
      sock.emit("element:upsert", { boardId, element: el });
    },
    [boardId]
  );

  const emitDelete = useCallback(
    (elementId: string) => {
      getSocket().emit("element:delete", { boardId, elementId });
    },
    [boardId]
  );

  const onLocalUpsert = useCallback(
    (el: BoardElement) => {
      emitUpsert(el);
    },
    [emitUpsert]
  );

  const onLocalDelete = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      removeElements(ids, { history: true });
      for (const id of ids) emitDelete(id);
    },
    [removeElements, emitDelete]
  );

  useEffect(() => {
    setTitle(boardName);
  }, [boardName]);

  useEffect(() => {
    if (!boardId) return;
    let cancelled = false;
    (async () => {
      const r = await fetch(`/api/boards/${boardId}`);
      if (cancelled) return;
      if (!r.ok) {
        setLoadError(r.status === 404 ? "Board not found." : "Could not load board.");
        return;
      }
      const b = await r.json();
      hydrateFromServer({
        id: b.id,
        name: b.name,
        rev: b.rev,
        elements: b.elements || {},
        zOrder: b.zOrder || [],
      });
      setTitle(b.name);
    })();
    return () => {
      cancelled = true;
    };
  }, [boardId, hydrateFromServer]);

  useEffect(() => {
    if (!boardId) return;
    const sock = getSocket();
    sock.emit(
      "board:join",
      { boardId, user: self.current },
      (res: { board?: unknown; peers?: { socketId: string; user: LocalUser }[]; error?: string }) => {
        if (res?.error || !res?.board) return;
        const b = res.board as {
          id: string;
          name: string;
          rev: number;
          elements: Record<string, BoardElement>;
          zOrder: string[];
        };
        hydrateFromServer({
          id: b.id,
          name: b.name,
          rev: b.rev,
          elements: b.elements || {},
          zOrder: b.zOrder || [],
        });
        setPeers(res.peers || []);
      }
    );

    const onUpsert = ({ element }: { element: BoardElement }) => applyRemoteUpsert(element);
    const onDelete = ({ elementId }: { elementId: string }) => applyRemoteDelete(elementId);
    const onReorder = ({ zOrder }: { zOrder: string[] }) => applyRemoteReorder(zOrder);
    const onRemoteCursor = (p: { socketId: string; user: LocalUser; x: number; y: number }) => {
      setCursors((c) => ({
        ...c,
        [p.socketId]: { socketId: p.socketId, user: p.user, x: p.x, y: p.y },
      }));
    };
    const onJoin = (p: { socketId: string; user: LocalUser }) => {
      setPeers((prev) => [...prev.filter((x) => x.socketId !== p.socketId), p]);
    };
    const onLeave = (p: { socketId: string }) => {
      setPeers((prev) => prev.filter((x) => x.socketId !== p.socketId));
      setCursors((c) => {
        const n = { ...c };
        delete n[p.socketId];
        return n;
      });
    };
    const onMeta = ({ name, rev }: { name: string; rev?: number }) => {
      const r = rev ?? useBoardStore.getState().rev;
      setBoardMeta(boardId, name, r);
      setTitle(name);
    };

    sock.on("element:upsert", onUpsert);
    sock.on("element:delete", onDelete);
    sock.on("elements:reorder", onReorder);
    sock.on("cursor:remote", onRemoteCursor);
    sock.on("presence:join", onJoin);
    sock.on("presence:leave", onLeave);
    sock.on("board:meta", onMeta);

    return () => {
      sock.emit("board:leave", { boardId });
      sock.off("element:upsert", onUpsert);
      sock.off("element:delete", onDelete);
      sock.off("elements:reorder", onReorder);
      sock.off("cursor:remote", onRemoteCursor);
      sock.off("presence:join", onJoin);
      sock.off("presence:leave", onLeave);
      sock.off("board:meta", onMeta);
    };
  }, [boardId, applyRemoteUpsert, applyRemoteDelete, applyRemoteReorder, hydrateFromServer, setBoardMeta]);

  useEffect(() => {
    const meta = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && k === "g") {
        e.preventDefault();
        if (e.shiftKey) {
          const gid = selectedIds.find((id) => useBoardStore.getState().elements[id]?.type === "group");
          ungroupSelection();
          if (boardId && gid) syncUngroup(boardId, gid);
        } else {
          groupSelection();
          if (boardId) syncGroupAfterCreate(boardId);
        }
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        const t = e.target as HTMLElement;
        if (t.tagName === "TEXTAREA" || t.tagName === "INPUT") return;
        if (selectedIds.length) {
          e.preventDefault();
          onLocalDelete(selectedIds);
        }
      }
      if (!mod && !e.altKey) {
        const map: Record<string, Tool> = {
          v: "select",
          h: "pan",
          b: "brush",
          e: "eraser",
          r: "rect",
          o: "ellipse",
          l: "line",
          a: "arrow",
          t: "text",
        };
        if (map[k]) {
          const t = e.target as HTMLElement;
          if (t.tagName === "TEXTAREA" || t.tagName === "INPUT") return;
          e.preventDefault();
          setTool(map[k]);
        }
      }
    };
    window.addEventListener("keydown", meta);
    return () => window.removeEventListener("keydown", meta);
  }, [boardId, undo, redo, groupSelection, ungroupSelection, selectedIds, onLocalDelete, setTool]);

  const renameBoard = async () => {
    const n = prompt("Board name", title);
    if (n == null) return;
    await fetch(`/api/boards/${boardId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: n }),
    });
    setTitle(n);
    setBoardMeta(boardId, n, useBoardStore.getState().rev);
  };

  const stagePos = useBoardStore((s) => s.stagePos);
  const stageScale = useBoardStore((s) => s.stageScale);

  if (loadError) {
    return (
      <div style={{ padding: 48, textAlign: "center" }}>
        <p>{loadError}</p>
        <Link to="/" style={{ color: "var(--accent)" }}>
          Home
        </Link>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100vh", overflow: "hidden" }}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 16,
          padding: "10px 16px",
          borderBottom: "1px solid var(--border)",
          background: "var(--bg-elevated)",
        }}
      >
        <Link to="/" style={{ color: "var(--muted)", textDecoration: "none", fontSize: 14 }}>
          ← Boards
        </Link>
        <h1 style={{ flex: 1, fontSize: 18, margin: 0, fontWeight: 600 }}>{title}</h1>
        <button
          type="button"
          onClick={renameBoard}
          style={{
            padding: "8px 14px",
            borderRadius: 8,
            border: "1px solid var(--border)",
            background: "rgba(255,255,255,0.05)",
            color: "var(--text)",
            cursor: "pointer",
            fontSize: 13,
          }}
        >
          Rename
        </button>
        <span
          style={{
            fontSize: 12,
            color: "var(--muted)",
            maxWidth: 280,
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
          title={`Share this URL: ${window.location.href}`}
        >
          Share: {typeof window !== "undefined" ? window.location.href : ""}
        </span>
      </header>
      <CollaboratorsBar self={self.current} peers={peers} />
      <Toolbar />
      <div style={{ flex: 1, display: "flex", minHeight: 0, position: "relative" }}>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, position: "relative" }}>
          <WhiteboardStage
            onLocalUpsert={onLocalUpsert}
            onLocalDelete={onLocalDelete}
            onPointerWorldMove={(x, y) => {
              getSocket().emit("cursor:move", { boardId, x, y });
            }}
          />
          <RemoteCursorsLayer cursors={cursors} stagePos={stagePos} stageScale={stageScale} />
          <TextEditOverlay
            onCommit={(el) => {
              upsertElement(el, { history: true });
              emitUpsert(el);
            }}
          />
        </div>
        <LayersPanel onDelete={onLocalDelete} />
      </div>
    </div>
  );
}

function RemoteCursorsLayer({
  cursors,
  stagePos,
  stageScale,
}: {
  cursors: Record<string, RemoteCursor>;
  stagePos: { x: number; y: number };
  stageScale: number;
}) {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
        borderRadius: 8,
      }}
    >
      {Object.values(cursors).map((c) => {
        const sx = c.x * stageScale + stagePos.x;
        const sy = c.y * stageScale + stagePos.y;
        return (
          <div
            key={c.socketId}
            style={{
              position: "absolute",
              left: sx,
              top: sy,
              transform: "translate(-2px, -2px)",
              transition: "left 0.08s linear, top 0.08s linear",
            }}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.4))" }}>
              <path
                d="M3 3L10.5 17L12 12L17 10.5L3 3Z"
                fill={c.user.color}
                stroke="#fff"
                strokeWidth="1"
              />
            </svg>
            <span
              style={{
                marginLeft: 4,
                padding: "2px 8px",
                borderRadius: 6,
                fontSize: 11,
                fontWeight: 600,
                background: c.user.color,
                color: "#fff",
                whiteSpace: "nowrap",
                verticalAlign: "top",
              }}
            >
              {c.user.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}
