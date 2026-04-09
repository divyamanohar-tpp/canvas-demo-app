import { getSocket } from "./socket";
import type { BoardElement } from "../types/board";
import { useBoardStore } from "../store/boardStore";

export function emitElementUpsert(boardId: string, el: BoardElement) {
  getSocket().emit("element:upsert", { boardId, element: el });
}

export function emitElementDelete(boardId: string, elementId: string) {
  getSocket().emit("element:delete", { boardId, elementId });
}

export function emitReorder(boardId: string, zOrder: string[]) {
  getSocket().emit("elements:reorder", { boardId, zOrder });
}

/** After groupSelection(), push group + updated children to collaborators. */
export function syncGroupAfterCreate(boardId: string) {
  const s = useBoardStore.getState();
  const gid = s.selectedIds[0];
  const g = s.elements[gid];
  if (g?.type !== "group") return;
  emitElementUpsert(boardId, g);
  for (const cid of g.childIds) {
    const c = s.elements[cid];
    if (c) emitElementUpsert(boardId, c);
  }
}

export function syncUngroup(boardId: string, formerGroupId: string) {
  const s = useBoardStore.getState();
  emitElementDelete(boardId, formerGroupId);
  for (const id of s.selectedIds) {
    const c = s.elements[id];
    if (c) emitElementUpsert(boardId, c);
  }
}

export function syncZOrder(boardId: string) {
  emitReorder(boardId, useBoardStore.getState().zOrder);
}
