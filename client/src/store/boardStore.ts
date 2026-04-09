import { create } from "zustand";
import type { BoardElement, Tool } from "../types/board";
import { v4 as uuidv4 } from "uuid";

export interface BoardState {
  boardId: string | null;
  boardName: string;
  rev: number;
  elements: Record<string, BoardElement>;
  zOrder: string[];
  tool: Tool;
  brushColor: string;
  brushSize: number;
  fillColor: string;
  selectedIds: string[];
  /** Stage transform in screen space (Konva layer) */
  stagePos: { x: number; y: number };
  stageScale: number;
}

interface HistorySnap {
  elements: Record<string, BoardElement>;
  zOrder: string[];
}

interface BoardStore extends BoardState {
  past: HistorySnap[];
  future: HistorySnap[];
  setBoardMeta: (id: string | null, name: string, rev: number) => void;
  hydrateFromServer: (payload: {
    id: string;
    name: string;
    rev: number;
    elements: Record<string, BoardElement>;
    zOrder: string[];
  }) => void;
  setTool: (t: Tool) => void;
  setBrushColor: (c: string) => void;
  setBrushSize: (n: number) => void;
  setFillColor: (c: string) => void;
  setStage: (pos: { x: number; y: number }, scale: number) => void;
  setSelection: (ids: string[]) => void;
  toggleSelection: (id: string, additive: boolean) => void;
  /** Local edit + should emit */
  upsertElement: (el: BoardElement, opts?: { history?: boolean }) => void;
  removeElements: (ids: string[], opts?: { history?: boolean }) => void;
  applyRemoteUpsert: (el: BoardElement) => void;
  applyRemoteDelete: (id: string) => void;
  applyRemoteReorder: (zOrder: string[]) => void;
  setZOrder: (zOrder: string[], opts?: { history?: boolean }) => void;
  bringForward: (id: string) => void;
  sendBackward: (id: string) => void;
  groupSelection: () => void;
  ungroupSelection: () => void;
  undo: () => void;
  redo: () => void;
  resetView: () => void;
  clearBoard: () => void;
}

const MAX_HISTORY = 50;

function cloneState(elements: Record<string, BoardElement>, zOrder: string[]): HistorySnap {
  return {
    elements: JSON.parse(JSON.stringify(elements)),
    zOrder: [...zOrder],
  };
}

function rootZOrder(zOrder: string[], elements: Record<string, BoardElement>): string[] {
  return zOrder.filter((id) => {
    const el = elements[id];
    return el && !("groupId" in el && (el as BoardElement & { groupId?: string }).groupId);
  });
}

export const useBoardStore = create<BoardStore>((set, get) => ({
  boardId: null,
  boardName: "",
  rev: 0,
  elements: {},
  zOrder: [],
  tool: "select",
  brushColor: "#1e293b",
  brushSize: 4,
  fillColor: "transparent",
  selectedIds: [],
  stagePos: { x: 0, y: 0 },
  stageScale: 1,
  past: [],
  future: [],

  setBoardMeta: (boardId, boardName, rev) => set({ boardId, boardName, rev }),

  hydrateFromServer: (payload) =>
    set({
      boardId: payload.id,
      boardName: payload.name,
      rev: payload.rev,
      elements: payload.elements || {},
      zOrder: payload.zOrder || [],
      past: [],
      future: [],
      selectedIds: [],
    }),

  setTool: (tool) => set({ tool }),
  setBrushColor: (brushColor) => set({ brushColor }),
  setBrushSize: (brushSize) => set({ brushSize }),
  setFillColor: (fillColor) => set({ fillColor }),
  setStage: (stagePos, stageScale) => set({ stagePos, stageScale }),
  setSelection: (selectedIds) => set({ selectedIds }),

  toggleSelection: (id, additive) =>
    set((s) => {
      if (additive) {
        const has = s.selectedIds.includes(id);
        return {
          selectedIds: has ? s.selectedIds.filter((x) => x !== id) : [...s.selectedIds, id],
        };
      }
      return { selectedIds: [id] };
    }),

  upsertElement: (el, opts) =>
    set((s) => {
      const history = opts?.history !== false;
      let past = s.past;
      if (history) {
        past = [...s.past, cloneState(s.elements, s.zOrder)].slice(-MAX_HISTORY);
      }
      const next = { ...s.elements, [el.id]: el };
      let z = s.zOrder;
      if (!z.includes(el.id)) z = [...z, el.id];
      return {
        elements: next,
        zOrder: z,
        past,
        future: history ? [] : s.future,
      };
    }),

  removeElements: (ids, opts) =>
    set((s) => {
      const history = opts?.history !== false;
      let past = s.past;
      if (history) past = [...s.past, cloneState(s.elements, s.zOrder)].slice(-MAX_HISTORY);
      const idSet = new Set<string>();
      for (const id of ids) {
        idSet.add(id);
        const el = s.elements[id];
        if (el?.type === "group" && "childIds" in el) {
          for (const c of (el as import("../types/board").GroupElement).childIds) idSet.add(c);
        }
      }
      const nextEls = { ...s.elements };
      for (const id of idSet) delete nextEls[id];
      let z = s.zOrder.filter((x) => !idSet.has(x));
      for (const el of Object.values(nextEls)) {
        if (el.type === "group" && "childIds" in el) {
          (el as import("../types/board").GroupElement).childIds = (
            el as import("../types/board").GroupElement
          ).childIds.filter((c) => !idSet.has(c));
        }
      }
      return {
        elements: nextEls,
        zOrder: z,
        selectedIds: s.selectedIds.filter((x) => !idSet.has(x)),
        past,
        future: history ? [] : s.future,
      };
    }),

  applyRemoteUpsert: (el) =>
    set((s) => {
      const prev = s.elements[el.id];
      const prevTs = prev?.serverTs ?? 0;
      const inc = el.serverTs ?? 0;
      if (prev && inc < prevTs) return s;
      const next = { ...s.elements, [el.id]: el };
      let z = s.zOrder;
      if (!z.includes(el.id)) z = [...z, el.id];
      return { elements: next, zOrder: z, rev: s.rev };
    }),

  applyRemoteDelete: (elementId) =>
    set((s) => {
      if (!s.elements[elementId]) return s;
      const nextEls = { ...s.elements };
      delete nextEls[elementId];
      return {
        elements: nextEls,
        zOrder: s.zOrder.filter((x) => x !== elementId),
        selectedIds: s.selectedIds.filter((x) => x !== elementId),
      };
    }),

  applyRemoteReorder: (zOrder) => set({ zOrder }),

  setZOrder: (zOrder, opts) =>
    set((s) => {
      const history = opts?.history !== false;
      let past = s.past;
      if (history) past = [...s.past, cloneState(s.elements, s.zOrder)].slice(-MAX_HISTORY);
      return { zOrder, past, future: history ? [] : s.future };
    }),

  bringForward: (id) => {
    const { zOrder, elements } = get();
    const roots = rootZOrder(zOrder, elements);
    const idx = roots.indexOf(id);
    if (idx < 0 || idx >= roots.length - 1) return;
    const nextRoots = [...roots];
    [nextRoots[idx], nextRoots[idx + 1]] = [nextRoots[idx + 1], nextRoots[idx]];
    const rest = zOrder.filter((x) => !nextRoots.includes(x));
    get().setZOrder([...nextRoots, ...rest]);
  },

  sendBackward: (id) => {
    const { zOrder, elements } = get();
    const roots = rootZOrder(zOrder, elements);
    const idx = roots.indexOf(id);
    if (idx <= 0) return;
    const nextRoots = [...roots];
    [nextRoots[idx], nextRoots[idx - 1]] = [nextRoots[idx - 1], nextRoots[idx]];
    const rest = zOrder.filter((x) => !nextRoots.includes(x));
    get().setZOrder([...nextRoots, ...rest]);
  },

  groupSelection: () => {
    const { selectedIds, elements, zOrder } = get();
    if (selectedIds.length < 2) return;
    const valid = selectedIds.filter((id) => elements[id] && !(elements[id] as BoardElement & { groupId?: string }).groupId);
    if (valid.length < 2) return;

    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    const bump = (x: number, y: number, w: number, h: number) => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    };
    for (const id of valid) {
      const el = elements[id];
      if (!el) continue;
      if (el.type === "stroke") {
        const pts = el.points;
        for (let i = 0; i < pts.length; i += 2) bump(pts[i], pts[i + 1], 0, 0);
      } else if (el.type === "rect" || el.type === "text") {
        bump(el.x, el.y, el.width, el.height);
      } else if (el.type === "ellipse") {
        bump(el.x - el.radiusX, el.y - el.radiusY, el.radiusX * 2, el.radiusY * 2);
      } else if (el.type === "line" || el.type === "arrow") {
        bump(Math.min(el.x1, el.x2), Math.min(el.y1, el.y2), Math.abs(el.x2 - el.x1), Math.abs(el.y2 - el.y1));
      } else if (el.type === "group") {
        bump(el.x, el.y, 1, 1);
      }
    }
    if (!Number.isFinite(minX)) return;

    const gid = uuidv4();
    const past = [...get().past, cloneState(get().elements, get().zOrder)].slice(-MAX_HISTORY);
    const nextEls = { ...elements };
    const ordered = valid.slice().sort((a, b) => zOrder.indexOf(a) - zOrder.indexOf(b));
    for (const id of ordered) {
      const e = nextEls[id];
      if (e) (e as BoardElement & { groupId?: string }).groupId = gid;
    }
    nextEls[gid] = {
      type: "group",
      id: gid,
      x: minX,
      y: minY,
      rotation: 0,
      childIds: ordered,
    };
    const newZ = zOrder.filter((x) => !valid.includes(x));
    const insertAt = Math.max(
      ...valid.map((id) => zOrder.indexOf(id)),
      0
    );
    newZ.splice(insertAt, 0, gid);
    set({
      elements: nextEls,
      zOrder: newZ,
      selectedIds: [gid],
      past,
      future: [],
    });
  },

  ungroupSelection: () => {
    const { selectedIds, elements, zOrder } = get();
    const gid = selectedIds.find((id) => elements[id]?.type === "group");
    if (!gid) return;
    const g = elements[gid] as import("../types/board").GroupElement;
    const past = [...get().past, cloneState(get().elements, get().zOrder)].slice(-MAX_HISTORY);
    const nextEls = { ...elements };
    delete nextEls[gid];
    for (const cid of g.childIds) {
      const c = nextEls[cid];
      if (c) delete (c as BoardElement & { groupId?: string }).groupId;
    }
    const zi = zOrder.indexOf(gid);
    let newZ = zOrder.filter((id) => id !== gid);
    const insert = g.childIds.slice();
    if (zi >= 0) newZ.splice(zi, 0, ...insert);
    else newZ = [...insert, ...newZ];
    set({
      elements: nextEls,
      zOrder: newZ,
      selectedIds: g.childIds,
      past,
      future: [],
    });
  },

  undo: () =>
    set((s) => {
      if (!s.past.length) return s;
      const prev = s.past[s.past.length - 1];
      const newPast = s.past.slice(0, -1);
      const future = [cloneState(s.elements, s.zOrder), ...s.future].slice(0, MAX_HISTORY);
      return {
        elements: prev.elements,
        zOrder: prev.zOrder,
        past: newPast,
        future,
        selectedIds: [],
      };
    }),

  redo: () =>
    set((s) => {
      if (!s.future.length) return s;
      const next = s.future[0];
      const newFuture = s.future.slice(1);
      const past = [...s.past, cloneState(s.elements, s.zOrder)].slice(-MAX_HISTORY);
      return {
        elements: next.elements,
        zOrder: next.zOrder,
        past,
        future: newFuture,
        selectedIds: [],
      };
    }),

  resetView: () => set({ stagePos: { x: 0, y: 0 }, stageScale: 1 }),

  clearBoard: () =>
    set((s) => {
      const past = [...s.past, cloneState(s.elements, s.zOrder)].slice(-MAX_HISTORY);
      return { elements: {}, zOrder: [], selectedIds: [], past, future: [] };
    }),
}));
