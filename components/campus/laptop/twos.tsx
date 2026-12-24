import { type PointerEvent, useEffect, useReducer, useRef } from "react";
import { cx } from "@/utils/cx";
import { t } from "../say";
import { TouchButton } from "../ui";
import { drop, isStuck, SIDE, slide, type Tile, type Way } from "./games";
import { checkBest, Scores, WAYS } from "./snake";
import { isRecord, useSaved } from "./saved";

type Game = { tiles: Tile[]; score: number };
type Action = { way: Way; where: number; which: number } | { fresh: [number, number] };

const begin = ([a, b]: [number, number]): Game => ({ tiles: drop(drop([], a, 0), b, 0), score: 0 });

function play(game: Game, action: Action): Game {
  if ("fresh" in action) return begin(action.fresh);
  const { tiles, points, moved } = slide(game.tiles, action.way);
  return moved ? { tiles: drop(tiles, action.where, action.which), score: game.score + points } : game;
}

const LOOK: Record<number, string> = {
  2: "bg-accent-100 text-accent-950", 4: "bg-accent-200 text-accent-950", 8: "bg-accent-300 text-accent-950", 16: "bg-accent-400 text-text-white",
  32: "bg-accent-500 text-text-white", 64: "bg-accent-600 text-text-white", 128: "bg-accent-700 text-text-white", 256: "bg-accent-800 text-text-white",
  512: "bg-accent-900 text-text-white", 1024: "bg-accent-950 text-text-white",
};
const SWIPE = 30;

const EMPTY: Game = { tiles: [], score: 0 };
const isSpot = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < SIDE;
const check = (stored: unknown): Game | undefined => {
  if (!isRecord(stored) || typeof stored.score !== "number" || !Array.isArray(stored.tiles)) return undefined;
  const good = stored.tiles.every((t) => isRecord(t) && Number.isInteger(t.id) && Number.isInteger(Math.log2(Number(t.n))) && isSpot(t.x) && isSpot(t.y));
  return good ? { score: stored.score, tiles: stored.tiles as Tile[] } : undefined;
};

export function Twos() {
  const [saved, save] = useSaved("2048", EMPTY, check);
  const [game, send] = useReducer(play, saved, (last) => (last.tiles.length ? last : begin([Math.random(), Math.random()])));
  const [best, setBest] = useSaved("2048-best", 0, checkBest);
  const start = useRef<{ x: number; y: number }>(undefined);
  const board = useRef<HTMLDivElement>(null);
  const stuck = isStuck(game.tiles);

  useEffect(() => {
    save(() => game);
    if (game.score > best) setBest(() => game.score);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a move changes what there is to save
  }, [game]);

  const push = (way: Way) => send({ way, where: Math.random(), which: Math.random() });
  const again = () => {
    send({ fresh: [Math.random(), Math.random()] });
    board.current?.focus(); // the button is about to go
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!start.current) return;
    const [x, y] = [e.clientX - start.current.x, e.clientY - start.current.y];
    if (Math.max(Math.abs(x), Math.abs(y)) < SWIPE) return;
    start.current = undefined; // one push per swipe
    push(Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)]);
  };

  return (
    <div
      ref={board}
      data-focus-first
      tabIndex={0}
      role="application"
      aria-label={t("2048. Push the tiles with the arrow keys or W, A, S and D. Two of the same become one.")}
      onKeyDown={(e) => {
        const way = WAYS[e.code];
        if (!way || e.ctrlKey || e.metaKey || e.altKey) return;
        push(way);
        e.preventDefault();
      }}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={onPointerMove}
      onPointerUp={() => {
        start.current = undefined;
      }}
      className="flex h-full touch-none flex-col gap-2 rounded-2xl p-3 pt-0 outline-none select-none focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset @xl:flex-row"
    >
      <Scores score={game.score} best={best}>
        <TouchButton variant="secondary" className="h-11" onClick={again}>
          {t("New game")}
        </TouchButton>
      </Scores>
      <div className="@container-size relative min-h-0 flex-1">
        <div className="absolute inset-0 m-auto size-[min(100cqw,100cqh)] rounded-3xl bg-background-tertiary-default p-[1.5%]">
          <div dir="ltr" className="relative size-full">
            {Array.from({ length: SIDE * SIDE }, (_, i) => (
              <div key={i} style={{ left: `${(i % SIDE) * 25}%`, top: `${Math.floor(i / SIDE) * 25}%` }} className="absolute size-1/4 p-[1.5%]">
                <div className="size-full rounded-2xl bg-background-secondary-default" />
              </div>
            ))}
            {game.tiles.toSorted((a, b) => a.id - b.id).map(({ id, n, x, y }) => (
              <div key={id} style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }} className="absolute size-1/4 p-[1.5%] transition-transform duration-100 ease-out motion-reduce:transition-none">
                <div key={n} className={cx("card-in font-display grid size-full place-items-center rounded-2xl text-display-4-medium", LOOK[n] ?? "bg-chart-8 text-accent-950", n > 999 ? "text-title-1-medium" : null)}>{n}</div>
              </div>
            ))}
          </div>
          {stuck ? (
            <div className="absolute inset-0 grid place-items-center">
              <div className="card-in flex flex-col items-center gap-3 rounded-3xl bg-background-primary-default p-5 text-center shadow-xl">
                <p role="status" className="font-display text-title-2-medium text-text-primary">
                  {game.score === best ? t`${game.score}, your best yet` : t`You got ${game.score}`}
                </p>
                <TouchButton onClick={again}>{t("Play again")}</TouchButton>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
