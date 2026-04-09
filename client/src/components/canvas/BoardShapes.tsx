import { Arrow, Ellipse, Group, Line, Rect, Text } from "react-konva";
import type Konva from "konva";
import type { BoardElement, GroupElement } from "../../types/board";

type RefReg = (id: string, node: Konva.Node | null) => void;

interface Props {
  zOrder: string[];
  elements: Record<string, BoardElement>;
  registerRef: RefReg;
  tool: string;
  selectedIds: string[];
  onSelectShape: (id: string, additive: boolean) => void;
  onCommit: (el: BoardElement) => void;
  /** When rendering inside a Konva Group, world offset of parent group */
  parent?: { x: number; y: number; rotation: number };
}

function worldFromLocal(
  lx: number,
  ly: number,
  parent: { x: number; y: number; rotation: number } | undefined
) {
  if (!parent) return { x: lx, y: ly };
  return { x: lx + parent.x, y: ly + parent.y };
}

export function BoardShapes({
  zOrder,
  elements,
  registerRef,
  tool,
  selectedIds,
  onSelectShape,
  onCommit,
  parent,
}: Props) {
  const canInteract = tool === "select";
  const ox = parent?.x ?? 0;
  const oy = parent?.y ?? 0;

  return (
    <>
      {zOrder.map((id) => {
        const el = elements[id];
        if (!el) return null;
        if ("groupId" in el && el.groupId && !parent) return null;

        if (el.type === "group") {
          const g = el as GroupElement;
          return (
            <Group
              key={g.id}
              id={g.id}
              name={g.id}
              x={g.x}
              y={g.y}
              rotation={g.rotation}
              ref={(node) => registerRef(g.id, node)}
              draggable={canInteract && selectedIds.includes(g.id)}
              onPointerDown={(e) => {
                if (!canInteract) return;
                e.cancelBubble = true;
                onSelectShape(g.id, e.evt.shiftKey);
              }}
              onDragEnd={(e) => {
                const n = e.target;
                const pos = n.position();
                const wx = parent ? pos.x + parent.x : pos.x;
                const wy = parent ? pos.y + parent.y : pos.y;
                onCommit({ ...g, x: wx, y: wy });
              }}
              onTransformEnd={(e) => {
                const n = e.target as Konva.Group;
                const rot = n.rotation();
                const pos = n.position();
                onCommit({
                  ...g,
                  x: pos.x,
                  y: pos.y,
                  rotation: rot,
                });
              }}
            >
              <BoardShapes
                zOrder={g.childIds}
                elements={elements}
                registerRef={registerRef}
                tool={tool}
                selectedIds={selectedIds}
                onSelectShape={onSelectShape}
                onCommit={onCommit}
                parent={{ x: g.x, y: g.y, rotation: g.rotation }}
              />
            </Group>
          );
        }

        const selected = selectedIds.includes(el.id);
        const draggable = canInteract && selected && !(el as BoardElement & { groupId?: string }).groupId;

        if (el.type === "stroke") {
          const pts = parent ? el.points.map((v, i) => (i % 2 === 0 ? v - ox : v - oy)) : el.points;
          return (
            <Line
              key={el.id}
              id={el.id}
              name={el.id}
              points={pts}
              stroke={el.stroke}
              strokeWidth={el.strokeWidth}
              lineCap="round"
              lineJoin="round"
              tension={0.35}
              perfectDrawEnabled={false}
              hitStrokeWidth={Math.max(12, el.strokeWidth)}
              ref={(node) => registerRef(el.id, node)}
              draggable={draggable}
              onPointerDown={(e) => {
                if (!canInteract) return;
                e.cancelBubble = true;
                onSelectShape(el.id, e.evt.shiftKey);
              }}
              onDragEnd={(e) => {
                const n = e.target;
                const d = n.position();
                n.position({ x: 0, y: 0 });
                const next = JSON.parse(JSON.stringify(el)) as typeof el;
                for (let i = 0; i < next.points.length; i += 2) {
                  next.points[i] += d.x;
                  next.points[i + 1] += d.y;
                }
                onCommit(next);
              }}
            />
          );
        }

        if (el.type === "rect") {
          const rx = parent ? el.x - ox : el.x;
          const ry = parent ? el.y - oy : el.y;
          return (
            <Rect
              key={el.id}
              id={el.id}
              name={el.id}
              x={rx}
              y={ry}
              width={el.width}
              height={el.height}
              rotation={el.rotation}
              stroke={el.stroke}
              strokeWidth={el.strokeWidth}
              fill={el.fill === "transparent" ? undefined : el.fill}
              ref={(node) => registerRef(el.id, node)}
              draggable={draggable}
              onPointerDown={(e) => {
                if (!canInteract) return;
                e.cancelBubble = true;
                onSelectShape(el.id, e.evt.shiftKey);
              }}
              onDragEnd={(e) => {
                const n = e.target;
                const p = n.position();
                const w = worldFromLocal(p.x, p.y, parent);
                onCommit({ ...el, x: w.x, y: w.y, rotation: n.rotation() });
              }}
              onTransformEnd={(e) => {
                const n = e.target;
                const scaleX = n.scaleX();
                const scaleY = n.scaleY();
                n.scaleX(1);
                n.scaleY(1);
                const p = n.position();
                const w = worldFromLocal(p.x, p.y, parent);
                onCommit({
                  ...el,
                  x: w.x,
                  y: w.y,
                  width: Math.max(4, n.width() * scaleX),
                  height: Math.max(4, n.height() * scaleY),
                  rotation: n.rotation(),
                });
              }}
            />
          );
        }

        if (el.type === "ellipse") {
          const cx = parent ? el.x - ox : el.x;
          const cy = parent ? el.y - oy : el.y;
          return (
            <Ellipse
              key={el.id}
              id={el.id}
              name={el.id}
              x={cx}
              y={cy}
              radiusX={el.radiusX}
              radiusY={el.radiusY}
              rotation={el.rotation}
              stroke={el.stroke}
              strokeWidth={el.strokeWidth}
              fill={el.fill === "transparent" ? undefined : el.fill}
              ref={(node) => registerRef(el.id, node)}
              draggable={draggable}
              onPointerDown={(e) => {
                if (!canInteract) return;
                e.cancelBubble = true;
                onSelectShape(el.id, e.evt.shiftKey);
              }}
              onDragEnd={(e) => {
                const n = e.target;
                const p = n.position();
                const w = worldFromLocal(p.x, p.y, parent);
                onCommit({ ...el, x: w.x, y: w.y, rotation: n.rotation() });
              }}
              onTransformEnd={(e) => {
                const n = e.target as Konva.Ellipse;
                const sx = n.scaleX();
                const sy = n.scaleY();
                n.scaleX(1);
                n.scaleY(1);
                const p = n.position();
                const w = worldFromLocal(p.x, p.y, parent);
                onCommit({
                  ...el,
                  x: w.x,
                  y: w.y,
                  radiusX: Math.max(2, n.radiusX() * sx),
                  radiusY: Math.max(2, n.radiusY() * sy),
                  rotation: n.rotation(),
                });
              }}
            />
          );
        }

        if (el.type === "line") {
          const pts = parent
            ? [el.x1 - ox, el.y1 - oy, el.x2 - ox, el.y2 - oy]
            : [el.x1, el.y1, el.x2, el.y2];
          return (
            <Line
              key={el.id}
              id={el.id}
              name={el.id}
              points={pts}
              stroke={el.stroke}
              strokeWidth={el.strokeWidth}
              lineCap="round"
              perfectDrawEnabled={false}
              hitStrokeWidth={Math.max(12, el.strokeWidth)}
              ref={(node) => registerRef(el.id, node)}
              draggable={draggable}
              onPointerDown={(e) => {
                if (!canInteract) return;
                e.cancelBubble = true;
                onSelectShape(el.id, e.evt.shiftKey);
              }}
              onDragEnd={(e) => {
                const n = e.target;
                const d = n.position();
                n.position({ x: 0, y: 0 });
                onCommit({
                  ...el,
                  x1: el.x1 + d.x,
                  y1: el.y1 + d.y,
                  x2: el.x2 + d.x,
                  y2: el.y2 + d.y,
                });
              }}
            />
          );
        }

        if (el.type === "arrow") {
          const pts = parent
            ? [el.x1 - ox, el.y1 - oy, el.x2 - ox, el.y2 - oy]
            : [el.x1, el.y1, el.x2, el.y2];
          return (
            <Arrow
              key={el.id}
              id={el.id}
              name={el.id}
              points={pts}
              stroke={el.stroke}
              strokeWidth={el.strokeWidth}
              fill={el.stroke}
              pointerLength={12}
              pointerWidth={12}
              lineCap="round"
              perfectDrawEnabled={false}
              hitStrokeWidth={Math.max(12, el.strokeWidth)}
              ref={(node) => registerRef(el.id, node)}
              draggable={draggable}
              onPointerDown={(e) => {
                if (!canInteract) return;
                e.cancelBubble = true;
                onSelectShape(el.id, e.evt.shiftKey);
              }}
              onDragEnd={(e) => {
                const n = e.target;
                const d = n.position();
                n.position({ x: 0, y: 0 });
                onCommit({
                  ...el,
                  x1: el.x1 + d.x,
                  y1: el.y1 + d.y,
                  x2: el.x2 + d.x,
                  y2: el.y2 + d.y,
                });
              }}
            />
          );
        }

        if (el.type === "text") {
          const rx = parent ? el.x - ox : el.x;
          const ry = parent ? el.y - oy : el.y;
          return (
            <Text
              key={el.id}
              id={el.id}
              name={el.id}
              x={rx}
              y={ry}
              width={el.width}
              height={el.height}
              rotation={el.rotation}
              text={el.text}
              fontSize={el.fontSize}
              fontFamily={el.fontFamily}
              fill={el.fill}
              ref={(node) => registerRef(el.id, node)}
              draggable={draggable}
              onPointerDown={(e) => {
                if (!canInteract) return;
                e.cancelBubble = true;
                onSelectShape(el.id, e.evt.shiftKey);
              }}
              onDblClick={(e) => {
                e.cancelBubble = true;
                onSelectShape(el.id, false);
                window.dispatchEvent(new CustomEvent("wb-edit-text", { detail: { id: el.id } }));
              }}
              onDragEnd={(e) => {
                const n = e.target;
                const p = n.position();
                const w = worldFromLocal(p.x, p.y, parent);
                onCommit({ ...el, x: w.x, y: w.y, rotation: n.rotation() });
              }}
              onTransformEnd={(e) => {
                const n = e.target;
                const sx = n.scaleX();
                const sy = n.scaleY();
                n.scaleX(1);
                n.scaleY(1);
                const p = n.position();
                const w = worldFromLocal(p.x, p.y, parent);
                onCommit({
                  ...el,
                  x: w.x,
                  y: w.y,
                  width: Math.max(40, n.width() * sx),
                  height: Math.max(24, n.height() * sy),
                  rotation: n.rotation(),
                });
              }}
            />
          );
        }

        return null;
      })}
    </>
  );
}
