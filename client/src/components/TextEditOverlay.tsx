import { useEffect, useRef, useState } from "react";
import { useBoardStore } from "../store/boardStore";
import type { BoardElement } from "../types/board";

export function TextEditOverlay({ onCommit }: { onCommit: (el: BoardElement) => void }) {
  const [id, setId] = useState<string | null>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const elements = useBoardStore((s) => s.elements);
  const stagePos = useBoardStore((s) => s.stagePos);
  const stageScale = useBoardStore((s) => s.stageScale);

  useEffect(() => {
    const h = (e: Event) => {
      const ce = e as CustomEvent<{ id: string }>;
      setId(ce.detail?.id ?? null);
    };
    window.addEventListener("wb-edit-text", h);
    return () => window.removeEventListener("wb-edit-text", h);
  }, []);

  useEffect(() => {
    if (id) requestAnimationFrame(() => ta.current?.focus());
  }, [id]);

  const el = id ? elements[id] : null;
  if (!id || !el || el.type !== "text") return null;

  const left = el.x * stageScale + stagePos.x;
  const top = el.y * stageScale + stagePos.y;
  const w = Math.max(120, el.width * stageScale);
  const h = Math.max(36, el.height * stageScale);

  const close = (save: boolean) => {
    if (save && ta.current) {
      const next = { ...el, text: ta.current.value };
      onCommit(next);
    }
    setId(null);
  };

  return (
    <textarea
      ref={ta}
      defaultValue={el.text}
      onBlur={() => close(true)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          close(false);
        }
        e.stopPropagation();
      }}
      style={{
        position: "absolute",
        left,
        top,
        width: w,
        minHeight: h,
        padding: 8,
        fontSize: el.fontSize * stageScale,
        fontFamily: el.fontFamily,
        color: el.fill,
        background: "rgba(12,15,20,0.92)",
        border: "1px solid var(--accent)",
        borderRadius: 8,
        resize: "both",
        zIndex: 50,
        outline: "none",
        boxShadow: "var(--shadow)",
      }}
    />
  );
}
