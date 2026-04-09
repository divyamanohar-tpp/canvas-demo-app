import type { BoardElement, GroupElement } from "../types/board";

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (dx === 0 && dy === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  const nx = x1 + t * dx;
  const ny = y1 + t * dy;
  return Math.hypot(px - nx, py - ny);
}

export function hitTestElement(
  worldX: number,
  worldY: number,
  el: BoardElement,
  pad = 6,
  all?: Record<string, BoardElement>
): boolean {
  switch (el.type) {
    case "stroke": {
      const pts = el.points;
      for (let i = 2; i < pts.length; i += 2) {
        const d = distToSegment(worldX, worldY, pts[i - 2], pts[i - 1], pts[i], pts[i + 1]);
        if (d <= el.strokeWidth / 2 + pad) return true;
      }
      return false;
    }
    case "rect":
    case "text":
      return (
        worldX >= el.x - pad &&
        worldY >= el.y - pad &&
        worldX <= el.x + el.width + pad &&
        worldY <= el.y + el.height + pad
      );
    case "ellipse":
      if (el.radiusX <= 0 || el.radiusY <= 0) return false;
      const nx = (worldX - el.x) / el.radiusX;
      const ny = (worldY - el.y) / el.radiusY;
      return nx * nx + ny * ny <= 1 + pad / Math.min(el.radiusX, el.radiusY);
    case "line":
    case "arrow":
      return distToSegment(worldX, worldY, el.x1, el.y1, el.x2, el.y2) <= el.strokeWidth / 2 + pad;
    case "group": {
      const g = el as GroupElement;
      if (!all) return false;
      return g.childIds.some((cid) => {
        const c = all[cid];
        return c && hitTestElement(worldX, worldY, c, pad, all);
      });
    }
    default:
      return false;
  }
}

export function bboxElement(
  el: BoardElement,
  all?: Record<string, BoardElement>
): { x: number; y: number; w: number; h: number } {
  switch (el.type) {
    case "stroke": {
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (let i = 0; i < el.points.length; i += 2) {
        minX = Math.min(minX, el.points[i]);
        minY = Math.min(minY, el.points[i + 1]);
        maxX = Math.max(maxX, el.points[i]);
        maxY = Math.max(maxY, el.points[i + 1]);
      }
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
    case "rect":
    case "text":
      return { x: el.x, y: el.y, w: el.width, h: el.height };
    case "ellipse":
      return {
        x: el.x - el.radiusX,
        y: el.y - el.radiusY,
        w: el.radiusX * 2,
        h: el.radiusY * 2,
      };
    case "line":
    case "arrow": {
      const x = Math.min(el.x1, el.x2);
      const y = Math.min(el.y1, el.y2);
      return { x, y, w: Math.abs(el.x2 - el.x1), h: Math.abs(el.y2 - el.y1) };
    }
    case "group": {
      const g = el as GroupElement;
      if (!all || !g.childIds.length) return { x: g.x, y: g.y, w: 1, h: 1 };
      let minX = Infinity,
        minY = Infinity,
        maxX = -Infinity,
        maxY = -Infinity;
      for (const cid of g.childIds) {
        const c = all[cid];
        if (!c) continue;
        const b = bboxElement(c, all);
        minX = Math.min(minX, b.x);
        minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.w);
        maxY = Math.max(maxY, b.y + b.h);
      }
      if (!Number.isFinite(minX)) return { x: g.x, y: g.y, w: 1, h: 1 };
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
    default:
      return { x: 0, y: 0, w: 0, h: 0 };
  }
}

export function rectsIntersect(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
) {
  return a.x + a.w >= b.x && a.x <= b.x + b.w && a.y + a.h >= b.y && a.y <= b.y + b.h;
}
