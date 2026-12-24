import { RiArrowGoBackLine, RiArrowGoForwardLine, RiBrushFill, RiDeleteBinLine, RiDownloadLine, RiEraserFill, RiImageLine, RiPaintFill } from "@remixicon/react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { cx } from "@/utils/cx";
import { later, t } from "../say";
import { C } from "./icons";
import { QuietButton } from "./parts";
import { useSaved } from "./saved";
import { usePicture, useWallpaper } from "./settings";

const [WIDE, HIGH] = [1200, 750]; // the shape of a wallpaper
const STEPS = 15; // how far back undo goes

const COLOURS: [name: string, colour: string][] = [
  [later("Black"), C.ink], [later("Grey"), C.stone], [later("Red"), C.berry], [later("Orange"), C.coral], [later("Yellow"), C.yellow], [later("Light green"), C.leaf],
  [later("Green"), C.green], [later("Teal"), C.teal], [later("Light blue"), C.sky], [later("Purple"), C.lilac], [later("Brown"), C.wood], [later("Skin"), C.peach],
];
const SIZES: [name: string, size: number][] = [[later("Thin"), 5], [later("Medium"), 14], [later("Thick"), 36]];
const TOOLS = [["brush", later("Brush"), RiBrushFill], ["fill", later("Fill"), RiPaintFill], ["eraser", later("Eraser"), RiEraserFill]] as const;
type Tool = (typeof TOOLS)[number][0];

const check = (stored: unknown) => (typeof stored === "string" && stored.startsWith("data:image/") ? stored : undefined);

/** Paints over everything of one colour that touches the spot. */
function flood(brush: CanvasRenderingContext2D, x: number, y: number) {
  const picture = brush.getImageData(0, 0, WIDE, HIGH);
  const pixels = new Uint32Array(picture.data.buffer);
  const dot = new OffscreenCanvas(1, 1).getContext("2d")!;
  dot.fillStyle = brush.fillStyle;
  dot.fillRect(0, 0, 1, 1);
  const [paint] = new Uint32Array(dot.getImageData(0, 0, 1, 1).data.buffer);
  const first = y * WIDE + x;
  const old = pixels[first];
  if (old === paint) return;
  // The soft edge of a line counts too, or a thin rim of the old colour stays
  const near = (a: number) => [0, 8, 16].every((shift) => Math.abs(((a >> shift) & 255) - ((old >> shift) & 255)) < 48);
  const seen = new Uint8Array(pixels.length);
  const line = [first];
  seen[first] = 1;
  for (let at = line.pop(); at !== undefined; at = line.pop()) {
    pixels[at] = paint;
    const column = at % WIDE;
    for (const next of [column ? at - 1 : -1, column < WIDE - 1 ? at + 1 : -1, at - WIDE, at + WIDE]) {
      if (next < 0 || next >= pixels.length || seen[next] || !near(pixels[next])) continue;
      seen[next] = 1;
      line.push(next);
    }
  }
  brush.putImageData(picture, 0, 0);
}

export function Paint() {
  const [saved, change] = useSaved("paint", "", check);
  const wallpaper = useWallpaper();
  const [, setPicture] = usePicture();
  const [tool, setTool] = useState<Tool>("brush");
  const [colour, setColour] = useState(COLOURS[0][1]);
  const [size, setSize] = useState(SIZES[1][1]);
  const [past, setPast] = useState<{ back: ImageData[]; forward: ImageData[] }>({ back: [], forward: [] });
  const [said, setSaid] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number }>(undefined);

  /** Ready to draw in the colour you picked. A canvas doesn't know our colour names, so the page looks them up. */
  const brushFor = (name: string) => {
    const el = canvas.current!;
    const brush = el.getContext("2d", { willReadFrequently: true })!;
    const real = getComputedStyle(el).getPropertyValue(name.slice(4, -1));
    brush.fillStyle = real;
    brush.strokeStyle = real;
    brush.lineWidth = size;
    brush.lineCap = "round";
    brush.lineJoin = "round";
    return brush;
  };
  const PAPER = "var(--color-white)";
  const snap = () => brushFor(PAPER).getImageData(0, 0, WIDE, HIGH);
  const keep = () => change(() => canvas.current!.toDataURL("image/webp", 0.92));

  // Once: puts back what you made last time
  useEffect(() => {
    brushFor(PAPER).fillRect(0, 0, WIDE, HIGH);
    if (!saved) return;
    const old = new Image();
    old.onload = () => canvas.current?.getContext("2d")?.drawImage(old, 0, 0);
    old.src = saved;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- later changes come from this canvas itself
  }, []);

  const remember = () => {
    const now = snap();
    setPast(({ back }) => ({ back: [...back, now].slice(-STEPS), forward: [] }));
    setSaid("");
  };
  const step = (from: "back" | "forward", to: "back" | "forward") => {
    const picture = past[from].at(-1);
    if (!picture) return;
    const now = snap();
    setPast({ ...past, [from]: past[from].slice(0, -1), [to]: [...past[to], now] });
    brushFor(PAPER).putImageData(picture, 0, 0);
    setSaid("");
    keep();
  };

  const spot = (e: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - box.left) / box.width) * WIDE, y: ((e.clientY - box.top) / box.height) * HIGH };
  };
  const drawTo = (e: { clientX: number; clientY: number }) => {
    const brush = brushFor(tool === "eraser" ? PAPER : colour);
    const to = spot(e);
    brush.beginPath();
    brush.moveTo(last.current!.x, last.current!.y);
    brush.lineTo(to.x, to.y);
    brush.stroke();
    last.current = to;
  };
  const onPointerDown = (e: PointerEvent) => {
    if (e.button || last.current) return; // one finger at a time
    remember();
    const { x, y } = spot(e);
    if (tool === "fill") {
      flood(brushFor(colour), Math.floor(x), Math.floor(y));
      keep();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = { x, y };
    drawTo(e); // a tap makes a dot
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!last.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const all = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const one of all.length ? all : [e.nativeEvent]) drawTo(one); // a fast hand gives many points per frame
  };

  return (
    <div
      data-focus-first
      tabIndex={-1} // so that Ctrl+Z works after a stroke
      className="flex h-full flex-col gap-2 p-3 pt-0 outline-none"
      onKeyDown={(e) => {
        if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
        e.preventDefault();
        if (e.shiftKey) step("forward", "back");
        else step("back", "forward");
      }}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1">
        <SegmentedControl aria-label={t("Tool")} selectedKeys={[tool]} onSelectionChange={([key]) => setTool(key as Tool)}>
          {TOOLS.map(([id, name, Picture]) => (
            <SegmentedControlItem key={id} id={id} aria-label={t(name)} className="min-h-11 min-w-11 justify-center">
              <Picture className="size-5" aria-hidden />
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <div role="group" aria-label={t("Size")} className={cx("flex", tool === "fill" && "invisible")}>
          {SIZES.map(([name, n], i) => (
            <button key={n} type="button" aria-label={t(name)} aria-pressed={n === size} title={t(name)} onClick={() => setSize(n)} className={cx("grid size-11 cursor-pointer place-items-center rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring", n === size ? "bg-button-ghost-background" : "hover:bg-background-secondary-default")}>
              <span className={cx("rounded-full bg-foreground-icon-primary", ["size-1.5", "size-3", "size-5"][i])} />
            </button>
          ))}
        </div>
        <div className="ms-auto flex">
          <QuietButton icon={RiArrowGoBackLine} label={t("Undo")} className="rtl:[&_svg]:-scale-x-100" disabled={!past.back.length} onClick={() => step("back", "forward")} />
          <QuietButton icon={RiArrowGoForwardLine} label={t("Redo")} className="rtl:[&_svg]:-scale-x-100" disabled={!past.forward.length} onClick={() => step("forward", "back")} />
          <QuietButton
            icon={RiDeleteBinLine}
            label={t("Start over")}
            onClick={() => {
              remember();
              brushFor(PAPER).fillRect(0, 0, WIDE, HIGH);
              keep();
            }}
          />
          <QuietButton
            icon={RiDownloadLine}
            label={t("Save as a picture")}
            onClick={() => {
              const link = document.createElement("a");
              link.download = `${t("my drawing")}.png`;
              link.href = canvas.current!.toDataURL("image/png");
              link.click();
            }}
          />
          <QuietButton
            icon={RiImageLine}
            label={t("Use as wallpaper")}
            onClick={() => {
              setPicture(() => canvas.current!.toDataURL("image/webp", 0.92));
              wallpaper.pick("own");
              setSaid(t("It's your wallpaper now"));
            }}
          />
        </div>
      </div>
      <div className="relative min-h-0 flex-1 rounded-2xl bg-background-tertiary-default">
        <canvas
          ref={canvas}
          width={WIDE}
          height={HIGH}
          role="img"
          aria-label={t("Your drawing")}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onLostPointerCapture={() => {
            last.current = undefined;
            keep();
          }}
          className="absolute inset-0 m-auto max-h-full max-w-full cursor-crosshair touch-none rounded-2xl"
        />
        <p role="status" className={cx("font-display absolute inset-x-0 bottom-3 mx-auto w-max rounded-full bg-background-primary-default px-4 py-2 text-body-medium text-text-primary shadow-sm", !said && "sr-only")}>
          {said}
        </p>
      </div>
      <div role="group" aria-label={t("Colour")} className="grid shrink-0 grid-cols-6 justify-items-center @lg:flex @lg:justify-between">
        {COLOURS.map(([name, look]) => (
          <button key={name} type="button" aria-label={t(name)} aria-pressed={look === colour} title={t(name)} onClick={() => {
            setColour(look);
            if (tool === "eraser") setTool("brush");
          }} className="grid size-11 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            <span style={{ background: look }} className={cx("size-8 rounded-full", look === colour && "ring-2 ring-accent-600 ring-offset-2 ring-offset-background-primary-default")} />
          </button>
        ))}
      </div>
    </div>
  );
}
