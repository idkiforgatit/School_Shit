"use client";

import {
  RiArrowGoBackLine,
  RiArrowGoForwardLine,
  RiArrowRightUpLine,
  RiBallPenLine,
  RiCheckboxBlankLine,
  RiCircleLine,
  RiCursorLine,
  RiDeleteBinLine,
  RiEraserLine,
  RiFileCopyLine,
  RiMarkPenLine,
  RiPencilLine,
  RiShapesLine,
  RiStickyNoteLine,
  RiSubtractLine,
  RiText,
  RiTriangleLine,
} from "@remixicon/react";
import { type ComponentProps, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { cx } from "@/utils/cx";
import { later, t } from "../say";
import { atBottom, Dock, DockButton, Slab, TouchButton } from "../ui";
import { useCover } from "../use-room";
import type { World } from "../world";
import type { Action, BoardState, Tool } from "./board";
import { INKS, isWritten, type Kind, LEADING, MARKS, SHAPES, SIZES } from "./items";

type Icon = typeof RiText;
const TOOLS: [tool: Tool | "shape", label: string, icon: Icon][] = [
  ["move", later("Move"), RiCursorLine],
  ["pen", later("Pen"), RiBallPenLine],
  ["marker", later("Highlight"), RiMarkPenLine],
  ["rub", later("Rub out"), RiEraserLine],
  ["arrow", later("Arrow"), RiArrowRightUpLine],
  ["shape", later("Shape"), RiShapesLine],
  ["text", later("Text"), RiText],
  ["note", later("Note"), RiStickyNoteLine],
];
const SHAPE_LOOKS: Record<(typeof SHAPES)[number], [label: string, icon: Icon]> = {
  line: [later("Line"), RiSubtractLine],
  box: [later("Box"), RiCheckboxBlankLine],
  oval: [later("Circle"), RiCircleLine],
  triangle: [later("Triangle"), RiTriangleLine],
};
const HOW: Partial<Record<Tool, string>> = {
  move: later("Tap something to change it"),
  marker: later("Tap a text, or drag"),
  text: later("Tap where to write"),
  note: later("Tap where to stick it"),
};
const SIZE_NAMES = [later("thin"), later("normal"), later("thick"), later("extra thick")];
const COLOURS: Record<keyof typeof INKS | keyof typeof MARKS, string> = { Black: later("Black"), Blue: later("Blue"), Red: later("Red"), Green: later("Green"), Purple: later("Purple"), Yellow: later("Yellow"), Pink: later("Pink"), Orange: later("Orange") };
const isShape = (tool: Tool): tool is (typeof SHAPES)[number] => (SHAPES as readonly string[]).includes(tool);

/** You draw on the board in the room itself; this passes on the pointer, and has the tools. */
export function BoardPanel({ world }: { world: RefObject<World | null> }) {
  const [state, setState] = useState<BoardState>();
  const [shape, setShape] = useState<(typeof SHAPES)[number]>("box");
  const panel = useRef<HTMLDivElement>(null);
  const writing = useRef<HTMLTextAreaElement>(null);
  const from = useRef({ x: 0, y: 0 });
  useCover(world, panel);
  const board = () => world.current?.board;

  useEffect(() => world.current?.board.watch(setState), [world]);

  // The textarea lies exactly on the words of the board, also while the camera moves
  const typing = state?.typing;
  useLayoutEffect(() => {
    if (!typing) return;
    const lay = () => {
      const box = writing.current;
      const lines = world.current?.board.lines(typing);
      if (!box || !lines) return;
      const note = typing.kind === "note";
      box.style.fontSize = `${lines.font}px`;
      box.style.width = `${note ? lines.room : Math.min(lines.room, Math.max(lines.w + lines.font * 0.6, lines.font * 5))}px`;
      box.style.height = `${note ? lines.h : lines.lines.length * lines.font * LEADING}px`;
      box.style.transform = `translate(${lines.left}px,${lines.top}px) scale(${lines.scale})`;
    };
    lay();
    return world.current?.onLabels(lay);
  }, [world, typing]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement) return; // it has its own undo
      const undo = (e.ctrlKey || e.metaKey) && !e.altKey;
      const action: Action | undefined =
        undo && e.code === "KeyZ" ? (e.shiftKey ? "redo" : "undo") : undo && e.code === "KeyY" ? "redo" : e.key === "Delete" || e.key === "Backspace" ? "remove" : undefined;
      if (!action) return;
      e.preventDefault();
      world.current?.board.do(action);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [world]);

  const tool = state?.tool ?? "pen";
  const picked = state?.picked;
  const target = typing ?? picked;
  const kind: Tool = target?.kind ?? tool;
  const lit = kind === "marker" || kind === "note";
  const color = target?.ink ?? (lit ? state?.mark : state?.ink);
  const size = target?.size ?? state?.size ?? 1;
  /** Does what may open the textarea, and puts you in it. At once, because a phone only shows its keyboard during the tap itself. */
  function type(open: () => void) {
    flushSync(open);
    writing.current?.focus();
  }
  const end = (e: { pointerId: number }) => board()?.up(e.pointerId);

  return (
    <>
      <div
        role="img"
        aria-label={t("Whiteboard. Draw with a finger, a pen or the mouse. Two fingers or the wheel zoom.")}
        className={cx("absolute inset-0 touch-none", tool === "move" ? "cursor-default" : tool === "text" ? "cursor-text" : "cursor-crosshair")}
        onPointerDown={(e) => {
          if (e.button) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          if (e.isPrimary) from.current = { x: e.clientX, y: e.clientY };
          board()?.down(e.pointerId, e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          // A fast finger moves several times between two frames
          const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
          for (const { clientX, clientY } of all.length ? all : [e]) board()?.drag(e.pointerId, clientX, clientY, e.shiftKey);
        }}
        onLostPointerCapture={end}
        onClick={(e) => {
          if (Math.hypot(e.clientX - from.current.x, e.clientY - from.current.y) > 8) return;
          type(() => board()?.tap(e.clientX, e.clientY));
        }}
        onWheel={(e) => board()?.wheel(e.clientX, e.clientY, e.deltaY)}
      />

      {/* A bare textarea, because it has to look like nothing: only its letters show, on the board */}
      <textarea
        ref={writing}
        dir={typing?.text ? "auto" : undefined}
        aria-label={typing?.kind === "note" ? t("Sticky note") : t("Text on the board")}
        placeholder={t("Type here")}
        maxLength={2000}
        value={typing?.text ?? ""}
        onChange={(e) => board()?.write(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") board()?.finish();
        }}
        className={cx(
          "font-display absolute top-0 left-0 origin-top-left resize-none overflow-hidden border-0 bg-transparent p-0 font-semibold outline-3 outline-offset-10 outline-dashed placeholder:text-current placeholder:opacity-50",
          !typing && "invisible size-0",
        )}
        style={{ lineHeight: LEADING, color: typing?.kind === "note" ? INKS.Black : typing?.ink, outlineColor: typing?.kind === "note" ? "transparent" : INKS.Blue }}
      />

      {/* Pressing a tool must not take the keyboard away from what you are typing */}
      <div ref={panel} className={cx(atBottom, "hud px-0 pb-0")} onMouseDown={(e) => e.preventDefault()}>
        <div className="paper paper-white relative flex w-full max-w-md flex-col gap-1.5 px-3 pt-2.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:max-w-5xl lg:flex-row landscape:max-w-5xl landscape:flex-row">
          {target ? (
            <Extras label={t("What you picked")}>
              {target.kind === "text" ? (
                <DockButton icon={<RiMarkPenLine aria-hidden />} label={t("Highlight")} tone={target.mark ? "on" : "default"} aria-pressed={Boolean(target.mark)} onClick={() => board()?.do("highlight")} className="px-3" />
              ) : null}
              {!typing && isWritten(target) ? (
                <DockButton
                  icon={<RiPencilLine aria-hidden />}
                  label={t("Edit")}
                  onClick={() => type(() => board()?.do("edit"))}
                  className="px-3"
                />
              ) : null}
              {typing ? null : <DockButton icon={<RiFileCopyLine aria-hidden />} label={t("Copy")} onClick={() => board()?.do("copy")} className="px-3" />}
              <DockButton icon={<RiDeleteBinLine aria-hidden />} label={t("Delete")} onClick={() => board()?.do("remove")} className="px-3" />
            </Extras>
          ) : isShape(tool) ? (
            <Extras label={t("Shapes")}>
              {SHAPES.map((name) => {
                const [label, Picture] = SHAPE_LOOKS[name];
                return (
                  <DockButton
                    key={name}
                    icon={<Picture aria-hidden />}
                    label={t(label)}
                    tone={tool === name ? "on" : "default"}
                    aria-pressed={tool === name}
                    onClick={() => {
                      setShape(name);
                      board()?.choose({ tool: name });
                    }}
                    className="grow px-3"
                  />
                );
              })}
            </Extras>
          ) : null}

          <div role="group" aria-label={t("Colour and size")} className="flex items-center justify-between gap-1.5 lg:order-2 landscape:order-2">
            {tool === "rub" && !target ? (
              <Slab size="s" tone="tomato" disabled={state?.empty} onClick={() => board()?.do("clear")}>{t("Clear all")}</Slab>
            ) : tool === "move" && !target ? (
              <p className="px-2 text-body-regular text-text-secondary">{t(HOW.move!)}</p>
            ) : (
              <div className="flex items-center gap-1">
                {Object.entries(lit ? MARKS : INKS).map(([name, ink]) => (
                  <button
                    key={name}
                    type="button"
                    aria-label={t(COLOURS[name as keyof typeof COLOURS])}
                    title={t(COLOURS[name as keyof typeof COLOURS])}
                    aria-pressed={color === ink}
                    onClick={() => board()?.choose({ ink })}
                    className="grid h-11 w-10 cursor-pointer place-items-center outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                  >
                    <span
                      style={{ backgroundColor: ink }}
                      className={cx("h-8 w-7 border border-(--ink)/30", color === ink && "ring-3 ring-(--ink) ring-offset-2 ring-offset-(--white)")}
                    />
                  </button>
                ))}
                <button
                  type="button"
                  aria-label={t`Size: ${t(SIZE_NAMES[size])}`}
                  title={t("Size")}
                  onClick={() => board()?.choose({ size: (size + 1) % SIZES })}
                  className="grid h-11 w-10 cursor-pointer place-items-center outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <SizeMark kind={kind} size={size} />
                </button>
              </div>
            )}
            <div className="flex gap-1">
              <TouchButton variant="secondary" iconOnly aria-label={t("Undo")} title={t("Undo")} leadingIcon={RiArrowGoBackLine} disabled={!state?.canUndo} onClick={() => board()?.do("undo")} className="h-11 w-10 rounded-none border-0 bg-transparent shadow-none disabled:bg-transparent rtl:[&_svg]:-scale-x-100" />
              <TouchButton variant="secondary" iconOnly aria-label={t("Redo")} title={t("Redo")} leadingIcon={RiArrowGoForwardLine} disabled={!state?.canRedo} onClick={() => board()?.do("redo")} className="h-11 w-10 rounded-none border-0 bg-transparent shadow-none disabled:bg-transparent rtl:[&_svg]:-scale-x-100" />
            </div>
          </div>

          <div role="toolbar" aria-label={t("Tools")} className="flex flex-1 gap-1.5 max-sm:gap-1">
            {TOOLS.map(([name, label, Picture]) => {
              const on = name === "shape" ? isShape(tool) : tool === name;
              return (
                <DockButton
                  key={name}
                  icon={<Picture aria-hidden />}
                  label={<span className="max-lg:sr-only">{t(label)}</span>}
                  title={t(HOW[name as Kind] ?? label)}
                  tone={on ? "on" : "default"}
                  aria-pressed={on}
                  onClick={() => board()?.choose({ tool: name === "shape" ? shape : name })}
                  className="min-w-0 grow px-0 max-lg:min-h-11"
                />
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

/** A small bar over the tools, for the moment. It floats, so the board doesn't jump when it comes. */
function Extras({ label, children }: Pick<ComponentProps<typeof Dock>, "label" | "children">) {
  return (
    <div className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2">
      <Dock label={label}>{children}</Dock>
    </div>
  );
}

function SizeMark({ kind, size }: { kind: Tool; size: number }) {
  if (kind === "text") return <RiText aria-hidden style={{ width: 14 + size * 4, height: 14 + size * 4 }} />;
  if (kind === "note") return <RiStickyNoteLine aria-hidden style={{ width: 14 + size * 4, height: 14 + size * 4 }} />;
  return <span aria-hidden className="w-6 -rotate-45 rounded-full bg-text-primary" style={{ height: [3, 6, 10, 16][size] }} />;
}
