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

function nextId() {
  return uuidv4();
}

function createFlowchartElements() {
  const startId = nextId();
  const stepId = nextId();
  const decisionId = nextId();
  const yesId = nextId();
  const noId = nextId();
  const endId = nextId();
  const line1 = nextId();
  const line2 = nextId();
  const line3 = nextId();
  const line4 = nextId();
  const line5 = nextId();
  const line6 = nextId();
  const line7 = nextId();
  const labelYes = nextId();
  const labelNo = nextId();

  const elements = {
    [startId]: {
      type: "ellipse",
      id: startId,
      x: 320,
      y: 120,
      radiusX: 90,
      radiusY: 36,
      rotation: 0,
      stroke: "#1e293b",
      strokeWidth: 2,
      fill: "rgba(16,185,129,0.22)",
    },
    [stepId]: {
      type: "rect",
      id: stepId,
      x: 230,
      y: 210,
      width: 180,
      height: 80,
      rotation: 0,
      stroke: "#1e293b",
      strokeWidth: 2,
      fill: "rgba(59,130,246,0.16)",
    },
    [decisionId]: {
      type: "line",
      id: decisionId,
      x1: 320,
      y1: 330,
      x2: 450,
      y2: 410,
      stroke: "#f59e0b",
      strokeWidth: 2,
    },
    [yesId]: {
      type: "rect",
      id: yesId,
      x: 470,
      y: 380,
      width: 170,
      height: 70,
      rotation: 0,
      stroke: "#1e293b",
      strokeWidth: 2,
      fill: "rgba(34,197,94,0.18)",
    },
    [noId]: {
      type: "rect",
      id: noId,
      x: 60,
      y: 380,
      width: 170,
      height: 70,
      rotation: 0,
      stroke: "#1e293b",
      strokeWidth: 2,
      fill: "rgba(244,63,94,0.16)",
    },
    [endId]: {
      type: "ellipse",
      id: endId,
      x: 320,
      y: 530,
      radiusX: 90,
      radiusY: 36,
      rotation: 0,
      stroke: "#1e293b",
      strokeWidth: 2,
      fill: "rgba(168,85,247,0.18)",
    },
    [line1]: { type: "arrow", id: line1, x1: 320, y1: 156, x2: 320, y2: 210, stroke: "#1e293b", strokeWidth: 2 },
    [line2]: { type: "arrow", id: line2, x1: 320, y1: 290, x2: 320, y2: 330, stroke: "#1e293b", strokeWidth: 2 },
    [line3]: { type: "arrow", id: line3, x1: 360, y1: 360, x2: 470, y2: 410, stroke: "#1e293b", strokeWidth: 2 },
    [line4]: { type: "arrow", id: line4, x1: 280, y1: 360, x2: 230, y2: 410, stroke: "#1e293b", strokeWidth: 2 },
    [line5]: { type: "arrow", id: line5, x1: 555, y1: 450, x2: 380, y2: 500, stroke: "#1e293b", strokeWidth: 2 },
    [line6]: { type: "arrow", id: line6, x1: 145, y1: 450, x2: 260, y2: 500, stroke: "#1e293b", strokeWidth: 2 },
    [line7]: { type: "line", id: line7, x1: 190, y1: 415, x2: 450, y2: 415, stroke: "rgba(30,41,59,0.25)", strokeWidth: 1 },
    [labelYes]: {
      type: "text",
      id: labelYes,
      x: 390,
      y: 352,
      width: 46,
      height: 24,
      rotation: 0,
      text: "Yes",
      fontSize: 16,
      fill: "#1e293b",
      fontFamily: "DM Sans, sans-serif",
    },
    [labelNo]: {
      type: "text",
      id: labelNo,
      x: 232,
      y: 352,
      width: 36,
      height: 24,
      rotation: 0,
      text: "No",
      fontSize: 16,
      fill: "#1e293b",
      fontFamily: "DM Sans, sans-serif",
    },
  };

  const textElements = [
    [nextId(), 281, 102, "Start"],
    [nextId(), 285, 238, "Collect input"],
    [nextId(), 286, 320, "Valid?"],
    [nextId(), 520, 404, "Proceed"],
    [nextId(), 110, 404, "Retry"],
    [nextId(), 286, 512, "End"],
  ];
  for (const [id, x, y, text] of textElements) {
    elements[id] = {
      type: "text",
      id,
      x,
      y,
      width: 140,
      height: 24,
      rotation: 0,
      text,
      fontSize: 16,
      fill: "#1e293b",
      fontFamily: "DM Sans, sans-serif",
    };
  }

  return elements;
}

function createWireframeElements() {
  const elements = {};
  const addRect = (x, y, width, height, fill) => {
    const id = nextId();
    elements[id] = {
      type: "rect",
      id,
      x,
      y,
      width,
      height,
      rotation: 0,
      stroke: "#64748b",
      strokeWidth: 1,
      fill,
    };
  };
  const frameId = nextId();
  elements[frameId] = {
    type: "rect",
    id: frameId,
    x: 70,
    y: 60,
    width: 820,
    height: 540,
    rotation: 0,
    stroke: "#334155",
    strokeWidth: 2,
    fill: "rgba(148,163,184,0.06)",
  };
  addRect(90, 82, 780, 52, "rgba(148,163,184,0.08)");
  addRect(90, 152, 180, 428, "rgba(148,163,184,0.05)");
  addRect(290, 152, 580, 120, "rgba(148,163,184,0.08)");
  addRect(290, 292, 280, 130, "rgba(148,163,184,0.06)");
  addRect(590, 292, 280, 130, "rgba(148,163,184,0.06)");
  addRect(290, 442, 580, 138, "rgba(148,163,184,0.05)");

  const labels = [
    [140, 98, "Header"],
    [140, 180, "Sidebar"],
    [520, 195, "Hero / Content"],
    [390, 344, "Card A"],
    [690, 344, "Card B"],
    [520, 496, "Footer / CTA"],
  ];
  for (const [x, y, text] of labels) {
    const id = nextId();
    elements[id] = {
      type: "text",
      id,
      x,
      y,
      width: 160,
      height: 24,
      rotation: 0,
      text,
      fontSize: 16,
      fill: "#334155",
      fontFamily: "DM Sans, sans-serif",
    };
  }
  return elements;
}

function createMindMapElements() {
  const elements = {};
  const center = nextId();
  const n1 = nextId();
  const n2 = nextId();
  const n3 = nextId();
  const n4 = nextId();
  const n5 = nextId();
  const n6 = nextId();
  const n7 = nextId();
  const n8 = nextId();

  elements[center] = {
    type: "ellipse",
    id: center,
    x: 460,
    y: 320,
    radiusX: 110,
    radiusY: 48,
    rotation: 0,
    stroke: "#1e293b",
    strokeWidth: 2,
    fill: "rgba(59,130,246,0.2)",
  };

  const leaves = [
    [n1, 240, 170, "Goals", "rgba(16,185,129,0.18)"],
    [n2, 460, 130, "Ideas", "rgba(244,63,94,0.18)"],
    [n3, 680, 170, "Research", "rgba(245,158,11,0.18)"],
    [n4, 760, 320, "Risks", "rgba(168,85,247,0.18)"],
    [n5, 680, 470, "Timeline", "rgba(14,165,233,0.18)"],
    [n6, 460, 520, "Owners", "rgba(34,197,94,0.18)"],
    [n7, 240, 470, "Resources", "rgba(251,113,133,0.16)"],
    [n8, 160, 320, "Next Steps", "rgba(148,163,184,0.2)"],
  ];

  for (const [id, x, y, _label, fill] of leaves) {
    elements[id] = {
      type: "ellipse",
      id,
      x,
      y,
      radiusX: 90,
      radiusY: 36,
      rotation: 0,
      stroke: "#1e293b",
      strokeWidth: 2,
      fill,
    };
    const edgeId = nextId();
    elements[edgeId] = {
      type: "line",
      id: edgeId,
      x1: 460,
      y1: 320,
      x2: x,
      y2: y,
      stroke: "rgba(30,41,59,0.45)",
      strokeWidth: 2,
    };
  }

  const labels = [
    [center, 405, 308, "Project Vision"],
    [n1, 205, 158, "Goals"],
    [n2, 427, 118, "Ideas"],
    [n3, 632, 158, "Research"],
    [n4, 724, 308, "Risks"],
    [n5, 628, 458, "Timeline"],
    [n6, 422, 508, "Owners"],
    [n7, 190, 458, "Resources"],
    [n8, 102, 308, "Next Steps"],
  ];
  for (const [, x, y, text] of labels) {
    const id = nextId();
    elements[id] = {
      type: "text",
      id,
      x,
      y,
      width: 180,
      height: 26,
      rotation: 0,
      text,
      fontSize: 16,
      fill: "#1e293b",
      fontFamily: "DM Sans, sans-serif",
    };
  }

  return elements;
}

function createTemplateElements(template) {
  if (template === "flowchart") return createFlowchartElements();
  if (template === "wireframe") return createWireframeElements();
  if (template === "mindmap") return createMindMapElements();
  return {};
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
  const template = typeof req.body?.template === "string" ? req.body.template : "blank";
  const id = uuidv4();
  const board = createEmptyBoard(id, name.slice(0, 200));
  if (template !== "blank") {
    board.elements = createTemplateElements(template);
    board.zOrder = Object.keys(board.elements);
  }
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
