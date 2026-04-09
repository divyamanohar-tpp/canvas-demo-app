import express from "express";
import http from "http";
import { Server } from "socket.io";
import cors from "cors";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { v4 as uuidv4 } from "uuid";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data", "boards");

await fs.mkdir(DATA_DIR, { recursive: true });

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "20mb" }));

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true, credentials: true },
});

/** @type {Map<string, ReturnType<typeof createEmptyBoard>>} */
const boards = new Map();

function createEmptyBoard(id, name) {
  return {
    id,
    name: name || "Untitled board",
    elements: {},
    zOrder: [],
    rev: 0,
    updatedAt: Date.now(),
  };
}

function boardPath(id) {
  return path.join(DATA_DIR, `${id}.json`);
}

async function loadBoard(id) {
  try {
    const raw = await fs.readFile(boardPath(id), "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function saveBoard(board) {
  board.updatedAt = Date.now();
  await fs.writeFile(boardPath(board.id), JSON.stringify(board, null, 2), "utf8");
}

async function listBoardIds() {
  const files = await fs.readdir(DATA_DIR);
  return files.filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
}

async function ensureBoardLoaded(id) {
  if (boards.has(id)) return boards.get(id);
  const disk = await loadBoard(id);
  if (disk) {
    boards.set(id, disk);
    return disk;
  }
  return null;
}

// --- REST ---

app.get("/api/boards", async (_req, res) => {
  const ids = await listBoardIds();
  const list = [];
  for (const id of ids) {
    const b = await ensureBoardLoaded(id);
    if (b)
      list.push({
        id: b.id,
        name: b.name,
        updatedAt: b.updatedAt,
        rev: b.rev,
      });
  }
  list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  res.json(list);
});

app.post("/api/boards", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name : "Untitled board";
  const id = uuidv4();
  const board = createEmptyBoard(id, name.slice(0, 200));
  boards.set(id, board);
  await saveBoard(board);
  res.json({ id, name: board.name, updatedAt: board.updatedAt, rev: board.rev });
});

app.get("/api/boards/:id", async (req, res) => {
  const board = await ensureBoardLoaded(req.params.id);
  if (!board) return res.status(404).json({ error: "Not found" });
  res.json(board);
});

app.patch("/api/boards/:id", async (req, res) => {
  const board = await ensureBoardLoaded(req.params.id);
  if (!board) return res.status(404).json({ error: "Not found" });
  if (typeof req.body?.name === "string") {
    board.name = req.body.name.slice(0, 200);
    board.rev = (board.rev || 0) + 1;
    await saveBoard(board);
    io.to(`board:${board.id}`).emit("board:meta", { name: board.name, rev: board.rev });
  }
  res.json({ id: board.id, name: board.name, rev: board.rev });
});

app.delete("/api/boards/:id", async (req, res) => {
  const id = req.params.id;
  boards.delete(id);
  try {
    await fs.unlink(boardPath(id));
  } catch {}
  io.to(`board:${id}`).emit("board:deleted", { id });
  res.status(204).end();
});

// --- Socket.io ---

function mergeElement(board, element) {
  const prev = board.elements[element.id];
  const prevTs = prev?.serverTs ?? 0;
  const incomingTs = element.serverTs ?? 0;
  if (prev && incomingTs < prevTs) return false;
  board.elements[element.id] = element;
  if (!board.zOrder.includes(element.id)) board.zOrder.push(element.id);
  return true;
}

io.on("connection", (socket) => {
  socket.on("board:join", async ({ boardId, user }, cb) => {
    if (!boardId || typeof boardId !== "string") {
      cb?.({ error: "bad board" });
      return;
    }
    let board = await ensureBoardLoaded(boardId);
    if (!board) {
      board = createEmptyBoard(boardId, "Board");
      boards.set(boardId, board);
      await saveBoard(board);
    }
    socket.join(`board:${boardId}`);
    socket.data.boardId = boardId;
    socket.data.user = user && typeof user === "object" ? user : {};
    socket.to(`board:${boardId}`).emit("presence:join", {
      socketId: socket.id,
      user: socket.data.user,
    });
    const peers = [];
    const room = io.sockets.adapter.rooms.get(`board:${boardId}`);
    if (room) {
      for (const sid of room) {
        if (sid === socket.id) continue;
        const s = io.sockets.sockets.get(sid);
        if (s?.data?.user) peers.push({ socketId: sid, user: s.data.user });
      }
    }
    cb?.({
      board,
      peers,
    });
  });

  socket.on("board:leave", ({ boardId }) => {
    if (!boardId) return;
    socket.leave(`board:${boardId}`);
    socket.to(`board:${boardId}`).emit("presence:leave", { socketId: socket.id });
  });

  socket.on("element:upsert", async ({ boardId, element }) => {
    if (!boardId || !element?.id) return;
    const board = await ensureBoardLoaded(boardId);
    if (!board) return;
    element.serverTs = Date.now();
    const changed = mergeElement(board, element);
    if (!changed) return;
    board.rev = (board.rev || 0) + 1;
    await saveBoard(board);
    socket.to(`board:${boardId}`).emit("element:upsert", { element, rev: board.rev });
    socket.emit("element:ack", { id: element.id, rev: board.rev, serverTs: element.serverTs });
  });

  socket.on("element:delete", async ({ boardId, elementId }) => {
    if (!boardId || !elementId) return;
    const board = await ensureBoardLoaded(boardId);
    if (!board) return;
    delete board.elements[elementId];
    board.zOrder = board.zOrder.filter((id) => id !== elementId);
    board.rev = (board.rev || 0) + 1;
    await saveBoard(board);
    io.to(`board:${boardId}`).emit("element:delete", { elementId, rev: board.rev });
  });

  socket.on("elements:reorder", async ({ boardId, zOrder }) => {
    if (!boardId || !Array.isArray(zOrder)) return;
    const board = await ensureBoardLoaded(boardId);
    if (!board) return;
    const valid = zOrder.filter((id) => board.elements[id]);
    const rest = board.zOrder.filter((id) => !valid.includes(id));
    board.zOrder = [...valid, ...rest];
    board.rev = (board.rev || 0) + 1;
    await saveBoard(board);
    io.to(`board:${boardId}`).emit("elements:reorder", { zOrder: board.zOrder, rev: board.rev });
  });

  socket.on("cursor:move", ({ boardId, x, y }) => {
    if (!boardId || typeof x !== "number" || typeof y !== "number") return;
    socket.to(`board:${boardId}`).emit("cursor:remote", {
      socketId: socket.id,
      user: socket.data.user,
      x,
      y,
    });
  });

  socket.on("disconnecting", () => {
    for (const room of socket.rooms) {
      if (room.startsWith("board:")) {
        const boardId = room.slice("board:".length);
        socket.to(room).emit("presence:leave", { socketId: socket.id });
      }
    }
  });
});

// Auto-save is implicit on each mutation; periodic flush for safety
setInterval(async () => {
  for (const b of boards.values()) {
    try {
      await saveBoard(b);
    } catch (e) {
      console.error("periodic save", e);
    }
  }
}, 60_000);

const PORT = Number(process.env.PORT) || 3002;
server.listen(PORT, () => {
  console.log(`Whiteboard API + WS on http://localhost:${PORT}`);
});
