import React, { useCallback, useEffect, useRef, useState } from "react";
import { Arrow, Ellipse, Layer, Line, Rect, Stage, Transformer } from "react-konva";
import type Konva from "konva";
import { v4 as uuidv4 } from "uuid";
import { useBoardStore } from "../../store/boardStore";
import type { BoardElement, StrokeElement } from "../../types/board";
import { BoardShapes } from "./BoardShapes";
import { bboxElement, hitTestElement, rectsIntersect } from "../../lib/geometry";

interface Props {
  onLocalUpsert: (el: BoardElement) => void;
  onLocalDelete: (ids: string[]) => void;
  onPointerWorldMove?: (x: number, y: number) => void;
}

function screenToBoard(layer: Konva.Layer, sx: number, sy: number) {
  const lx = layer.x();
  const ly = layer.y();
  const sc = layer.scaleX();
  return { x: (sx - lx) / sc, y: (sy - ly) / sc };
}

export function WhiteboardStage({
  onLocalUpsert,
  onLocalDelete,
  onPointerWorldMove,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const layerRef = useRef<Konva.Layer>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const nodeRefs = useRef<Record<string, Konva.Node | null>>({});
  const spaceDown = useRef(false);
  const panning = useRef<{ sx: number; sy: number; lx: number; ly: number } | null>(null);
  const rafStroke = useRef<number | null>(null);
  const lastCursorEmit = useRef(0);
  const [liveStrokePoints, setLiveStrokePoints] = useState<number[] | null>(null);
  const liveStrokeStyle = useRef({ stroke: "#000", width: 4 });

  const [size, setSize] = useState({ w: 800, h: 600 });

  const tool = useBoardStore((s) => s.tool);
  const stagePos = useBoardStore((s) => s.stagePos);
  const stageScale = useBoardStore((s) => s.stageScale);
  const setStage = useBoardStore((s) => s.setStage);
  const elements = useBoardStore((s) => s.elements);
  const zOrder = useBoardStore((s) => s.zOrder);
  const brushColor = useBoardStore((s) => s.brushColor);
  const brushSize = useBoardStore((s) => s.brushSize);
  const fillColor = useBoardStore((s) => s.fillColor);
  const selectedIds = useBoardStore((s) => s.selectedIds);
  const setSelection = useBoardStore((s) => s.setSelection);
  const toggleSelection = useBoardStore((s) => s.toggleSelection);
  const upsertElement = useBoardStore((s) => s.upsertElement);

  const [draft, setDraft] = useState<
    | null
    | { kind: "rect" | "ellipse"; x: number; y: number; w: number; h: number }
    | { kind: "line" | "arrow"; x1: number; y1: number; x2: number; y2: number }
  >(null);

  const [marquee, setMarquee] = useState<null | { x: number; y: number; w: number; h: number }>(null);
  const marqueeStart = useRef<{ x: number; y: number } | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const marqueeRef = useRef(marquee);
  marqueeRef.current = marquee;

  const strokeDraw = useRef<{
    id: string;
    points: number[];
    stroke: string;
    strokeWidth: number;
  } | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(320, r.width), h: Math.max(240, r.height) });
    });
    ro.observe(el);
    const r = el.getBoundingClientRect();
    setSize({ w: Math.max(320, r.width), h: Math.max(240, r.height) });
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const tr = trRef.current;
    const layer = layerRef.current;
    if (!tr || !layer) return;
    if (tool !== "select") {
      tr.nodes([]);
      layer.batchDraw();
      return;
    }
    const nodes = selectedIds
      .map((id) => nodeRefs.current[id])
      .filter((n): n is Konva.Node => !!n);
    const filtered = nodes.filter((n) => {
      const id = n.id();
      const el = elements[id];
      if (!el) return false;
      if (el.type === "line" || el.type === "arrow") return false;
      return true;
    });
    tr.nodes(filtered.length ? filtered : nodes);
    tr.getLayer()?.batchDraw();
  }, [selectedIds, elements, tool, zOrder]);

  const registerRef = useCallback((id: string, node: Konva.Node | null) => {
    nodeRefs.current[id] = node;
  }, []);

  const getBoardPoint = useCallback((): { x: number; y: number } | null => {
    const stage = stageRef.current;
    const layer = layerRef.current;
    if (!stage || !layer) return null;
    const p = stage.getPointerPosition();
    if (!p) return null;
    return screenToBoard(layer, p.x, p.y);
  }, []);

  const handleWheel = useCallback(
    (e: Konva.KonvaEventObject<WheelEvent>) => {
      e.evt.preventDefault();
      const stage = stageRef.current;
      const layer = layerRef.current;
      if (!stage || !layer) return;
      const scaleBy = 1.08;
      const old = layer.scaleX();
      const p = stage.getPointerPosition();
      if (!p) return;
      const mouse = screenToBoard(layer, p.x, p.y);
      const next = e.evt.deltaY > 0 ? old / scaleBy : old * scaleBy;
      const clamped = Math.min(4, Math.max(0.08, next));
      layer.scale({ x: clamped, y: clamped });
      const newPos = {
        x: p.x - mouse.x * clamped,
        y: p.y - mouse.y * clamped,
      };
      layer.position(newPos);
      setStage(newPos, clamped);
    },
    [setStage]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceDown.current = e.type === "keydown";
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    };
  }, []);

  const commitChange = useCallback(
    (el: BoardElement) => {
      upsertElement(el, { history: true });
      onLocalUpsert(el);
    },
    [upsertElement, onLocalUpsert]
  );

  const onSelectShape = useCallback(
    (id: string, additive: boolean) => {
      toggleSelection(id, additive);
    },
    [toggleSelection]
  );

  const finishStroke = useCallback(() => {
    const s = strokeDraw.current;
    strokeDraw.current = null;
    setLiveStrokePoints(null);
    if (rafStroke.current) cancelAnimationFrame(rafStroke.current);
    rafStroke.current = null;
    if (!s || s.points.length < 4) return;
    const el: StrokeElement = {
      type: "stroke",
      id: s.id,
      points: s.points,
      stroke: s.stroke,
      strokeWidth: s.strokeWidth,
    };
    upsertElement(el, { history: true });
    onLocalUpsert(el);
  }, [upsertElement, onLocalUpsert]);

  const pointerDownBoard = useCallback(
    (boardX: number, boardY: number, e: Konva.KonvaEventObject<PointerEvent>) => {
      if (e.evt.button === 1 || (spaceDown.current && e.evt.button === 0) || tool === "pan") {
        const layer = layerRef.current;
        if (!layer) return;
        panning.current = {
          sx: e.evt.clientX,
          sy: e.evt.clientY,
          lx: layer.x(),
          ly: layer.y(),
        };
        return;
      }

      if (tool === "brush") {
        const id = uuidv4();
        liveStrokeStyle.current = { stroke: brushColor, width: brushSize };
        strokeDraw.current = {
          id,
          points: [boardX, boardY],
          stroke: brushColor,
          strokeWidth: brushSize,
        };
        setLiveStrokePoints([boardX, boardY]);
        return;
      }

      if (tool === "eraser") {
        const hits = [...zOrder].reverse().filter((id) => {
          const el = elements[id];
          return el && hitTestElement(boardX, boardY, el, 6, elements);
        });
        if (hits.length) onLocalDelete(hits);
        return;
      }

      if (tool === "rect" || tool === "ellipse") {
        setDraft({ kind: tool, x: boardX, y: boardY, w: 0, h: 0 });
        return;
      }

      if (tool === "line" || tool === "arrow") {
        setDraft({ kind: tool, x1: boardX, y1: boardY, x2: boardX, y2: boardY });
        return;
      }

      if (tool === "text") {
        const id = uuidv4();
        const el: BoardElement = {
          type: "text",
          id,
          x: boardX,
          y: boardY,
          width: 220,
          height: 48,
          rotation: 0,
          text: "Double-click to edit",
          fontSize: 20,
          fill: brushColor,
          fontFamily: "DM Sans, sans-serif",
        };
        upsertElement(el, { history: true });
        onLocalUpsert(el);
        setSelection([id]);
        return;
      }

      if (tool === "select") {
        const hit = [...zOrder].reverse().find((id) => {
          const el = elements[id];
          if (!el) return false;
          if ("groupId" in el && el.groupId) return false;
          return hitTestElement(boardX, boardY, el, 6, elements);
        });
        if (!hit) {
          if (!e.evt.shiftKey) setSelection([]);
          marqueeStart.current = { x: boardX, y: boardY };
          const startBox = { x: boardX, y: boardY, w: 0, h: 0 };
          marqueeRef.current = startBox;
          setMarquee(startBox);
        }
      }
    },
    [
      tool,
      zOrder,
      elements,
      brushColor,
      brushSize,
      onLocalDelete,
      upsertElement,
      onLocalUpsert,
      setSelection,
    ]
  );

  const pointerMoveBoard = useCallback(
    (boardX: number, boardY: number, e: Konva.KonvaEventObject<PointerEvent>) => {
      if (onPointerWorldMove) {
        const now = performance.now();
        if (now - lastCursorEmit.current > 45) {
          lastCursorEmit.current = now;
          onPointerWorldMove(boardX, boardY);
        }
      }
      if (panning.current) {
        const layer = layerRef.current;
        if (!layer) return;
        const { sx, sy, lx, ly } = panning.current;
        const dx = e.evt.clientX - sx;
        const dy = e.evt.clientY - sy;
        const np = { x: lx + dx, y: ly + dy };
        layer.position(np);
        setStage(np, layer.scaleX());
        return;
      }

      if (tool === "brush" && strokeDraw.current) {
        const s = strokeDraw.current;
        s.points.push(boardX, boardY);
        if (rafStroke.current == null) {
          rafStroke.current = requestAnimationFrame(() => {
            rafStroke.current = null;
            const cur = strokeDraw.current;
            if (cur) setLiveStrokePoints([...cur.points]);
          });
        }
        return;
      }

      if (tool === "eraser" && e.evt.buttons === 1) {
        const hits = [...zOrder].reverse().filter((id) => {
          const el = elements[id];
          return el && hitTestElement(boardX, boardY, el, 6, elements);
        });
        if (hits.length) onLocalDelete(hits);
        return;
      }

      if (draft && (draft.kind === "rect" || draft.kind === "ellipse")) {
        setDraft({
          ...draft,
          w: boardX - draft.x,
          h: boardY - draft.y,
        });
        return;
      }

      if (draft && (draft.kind === "line" || draft.kind === "arrow")) {
        setDraft({ ...draft, x2: boardX, y2: boardY });
        return;
      }

      if (marqueeStart.current) {
        const sx = marqueeStart.current.x;
        const sy = marqueeStart.current.y;
        const box = {
          x: Math.min(sx, boardX),
          y: Math.min(sy, boardY),
          w: Math.abs(boardX - sx),
          h: Math.abs(boardY - sy),
        };
        marqueeRef.current = box;
        setMarquee(box);
      }
    },
    [tool, draft, marquee, zOrder, elements, onLocalDelete, setStage, onPointerWorldMove]
  );

  const pointerUpBoard = useCallback(
    (_boardX: number, _boardY: number) => {
      panning.current = null;

      if (strokeDraw.current) {
        finishStroke();
        setDraft(null);
        return;
      }

      const dNow = draftRef.current;
      if (dNow?.kind === "rect" || dNow?.kind === "ellipse") {
        const d = dNow;
        const x = d.w < 0 ? d.x + d.w : d.x;
        const y = d.h < 0 ? d.y + d.h : d.y;
        const w = Math.abs(d.w);
        const h = Math.abs(d.h);
        setDraft(null);
        if (w < 4 || h < 4) return;
        const id = uuidv4();
        const stroke = brushColor;
        const strokeWidth = Math.max(1, brushSize);
        const fill = fillColor === "transparent" ? "transparent" : fillColor;
        if (d.kind === "rect") {
          const el: BoardElement = {
            type: "rect",
            id,
            x,
            y,
            width: w,
            height: h,
            rotation: 0,
            stroke,
            strokeWidth,
            fill,
          };
          upsertElement(el, { history: true });
          onLocalUpsert(el);
        } else {
          const el: BoardElement = {
            type: "ellipse",
            id,
            x: x + w / 2,
            y: y + h / 2,
            radiusX: w / 2,
            radiusY: h / 2,
            rotation: 0,
            stroke,
            strokeWidth,
            fill,
          };
          upsertElement(el, { history: true });
          onLocalUpsert(el);
        }
        return;
      }

      if (dNow?.kind === "line" || dNow?.kind === "arrow") {
        const d = dNow;
        setDraft(null);
        const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
        if (len < 4) return;
        const id = uuidv4();
        const stroke = brushColor;
        const strokeWidth = Math.max(1, brushSize);
        if (d.kind === "line") {
          const el: BoardElement = {
            type: "line",
            id,
            x1: d.x1,
            y1: d.y1,
            x2: d.x2,
            y2: d.y2,
            stroke,
            strokeWidth,
          };
          upsertElement(el, { history: true });
          onLocalUpsert(el);
        } else {
          const el: BoardElement = {
            type: "arrow",
            id,
            x1: d.x1,
            y1: d.y1,
            x2: d.x2,
            y2: d.y2,
            stroke,
            strokeWidth,
          };
          upsertElement(el, { history: true });
          onLocalUpsert(el);
        }
        return;
      }

      if (marqueeStart.current && marqueeRef.current) {
        marqueeStart.current = null;
        const m = marqueeRef.current;
        setMarquee(null);
        if (m.w < 4 && m.h < 4) return;
        const box = { x: m.x, y: m.y, w: m.w, h: m.h };
        const picked = zOrder.filter((id) => {
          const el = elements[id];
          if (!el || ("groupId" in el && el.groupId)) return false;
          return rectsIntersect(box, bboxElement(el, elements));
        });
        if (picked.length) setSelection(picked);
      }
    },
    [zOrder, elements, brushColor, brushSize, fillColor, upsertElement, onLocalUpsert, setSelection, finishStroke]
  );

  const gridLines = useCallback(() => {
    const lines: React.ReactElement[] = [];
    const step = 48;
    const n = 120;
    for (let i = -n; i <= n; i++) {
      const o = i * step;
      lines.push(
        <Line
          key={`h${i}`}
          points={[-n * step, o, n * step, o]}
          stroke="rgba(255,255,255,0.04)"
          strokeWidth={1}
          listening={false}
          perfectDrawEnabled={false}
        />
      );
      lines.push(
        <Line
          key={`v${i}`}
          points={[o, -n * step, o, n * step]}
          stroke="rgba(255,255,255,0.04)"
          strokeWidth={1}
          listening={false}
          perfectDrawEnabled={false}
        />
      );
    }
    return lines;
  }, []);

  return (
    <div
      ref={wrapRef}
      style={{
        flex: 1,
        minHeight: 0,
        position: "relative",
        borderRadius: 8,
        overflow: "hidden",
        border: "1px solid rgba(255,255,255,0.08)",
      }}
    >
      <Stage
        ref={stageRef}
        width={size.w}
        height={size.h}
        onWheel={handleWheel}
        onPointerDown={(e) => {
          const p = getBoardPoint();
          if (p) pointerDownBoard(p.x, p.y, e);
        }}
        onPointerMove={(e) => {
          const p = getBoardPoint();
          if (p) pointerMoveBoard(p.x, p.y, e);
        }}
        onPointerUp={() => {
          const p = getBoardPoint();
          if (p) pointerUpBoard(p.x, p.y);
        }}
        onPointerLeave={() => {
          const p = getBoardPoint();
          if (p) pointerUpBoard(p.x, p.y);
          panning.current = null;
        }}
        style={{ cursor: tool === "pan" || spaceDown.current ? "grab" : undefined }}
      >
        <Layer
          ref={layerRef}
          name="content-layer"
          x={stagePos.x}
          y={stagePos.y}
          scaleX={stageScale}
          scaleY={stageScale}
          listening={true}
        >
          {gridLines()}
          <BoardShapes
            zOrder={zOrder}
            elements={elements}
            registerRef={registerRef}
            tool={tool}
            selectedIds={selectedIds}
            onSelectShape={onSelectShape}
            onCommit={commitChange}
          />
          {liveStrokePoints && liveStrokePoints.length >= 4 && (
            <Line
              points={liveStrokePoints}
              stroke={liveStrokeStyle.current.stroke}
              strokeWidth={liveStrokeStyle.current.width}
              lineCap="round"
              lineJoin="round"
              tension={0.35}
              listening={false}
              perfectDrawEnabled={false}
            />
          )}
          {draft?.kind === "rect" && (
            <Rect
              x={draft.w < 0 ? draft.x + draft.w : draft.x}
              y={draft.h < 0 ? draft.y + draft.h : draft.y}
              width={Math.abs(draft.w)}
              height={Math.abs(draft.h)}
              stroke={brushColor}
              strokeWidth={Math.max(1, brushSize)}
              dash={[6, 6]}
              fill="transparent"
              listening={false}
            />
          )}
          {draft?.kind === "ellipse" && (
            <Ellipse
              x={draft.x + draft.w / 2}
              y={draft.y + draft.h / 2}
              radiusX={Math.abs(draft.w) / 2}
              radiusY={Math.abs(draft.h) / 2}
              stroke={brushColor}
              strokeWidth={Math.max(1, brushSize)}
              dash={[6, 6]}
              fill="transparent"
              listening={false}
            />
          )}
          {draft?.kind === "line" && (
            <Line
              points={[draft.x1, draft.y1, draft.x2, draft.y2]}
              stroke={brushColor}
              strokeWidth={Math.max(1, brushSize)}
              dash={[6, 6]}
              lineCap="round"
              listening={false}
            />
          )}
          {draft?.kind === "arrow" && (
            <Arrow
              points={[draft.x1, draft.y1, draft.x2, draft.y2]}
              stroke={brushColor}
              strokeWidth={Math.max(1, brushSize)}
              dash={[6, 6]}
              lineCap="round"
              fill={brushColor}
              pointerLength={12}
              pointerWidth={12}
              listening={false}
            />
          )}
          {marquee && (
            <Rect
              x={marquee.x}
              y={marquee.y}
              width={marquee.w}
              height={marquee.h}
              stroke="rgba(59,130,246,0.9)"
              strokeWidth={1}
              fill="rgba(59,130,246,0.08)"
              listening={false}
            />
          )}
          <Transformer
            ref={trRef}
            rotateEnabled={true}
            borderStroke="#3b82f6"
            anchorStroke="#3b82f6"
            anchorFill="#0c0f14"
            anchorSize={10}
            boundBoxFunc={(oldBox, newBox) => {
              if (newBox.width < 6 || newBox.height < 6) return oldBox;
              return newBox;
            }}
          />
        </Layer>
      </Stage>
    </div>
  );
}
