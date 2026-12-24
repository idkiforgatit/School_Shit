import { type PointerEvent, type ReactNode, useEffect, useReducer, useRef } from "react";
import { t } from "../say";
import { TouchButton } from "../ui";
import { C } from "./icons";
import { useSaved } from "./saved";

const SIZE = 15;
const SWIPE = 24; // px before a swipe counts as a turn

type Spot = readonly [x: number, y: number];
type Game = {
  state: "ready" | "playing" | "paused" | "over";
  /** Head first. */
  snake: Spot[];
  going: Spot;
  /** Turns still to make, so two quick ones both count. */
  turns: Spot[];
  food: Spot;
};
/** `chance` is 0 to 1 and picks where the next food goes. */
type Action = "start" | "pause" | { turn: Spot } | { chance: number };

const READY: Game = { state: "ready", snake: [[7, 9], [7, 10], [7, 11]], going: [0, -1], turns: [], food: [7, 4] };

export const WAYS: Record<string, Spot> = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

/** Every other square a bit darker, but not the round corners. */
const CHECKS = Array.from({ length: SIZE * SIZE }, (_, i) => i).filter((i) => i % 2).map((i) => `M${i % SIZE} ${Math.floor(i / SIZE)}h1v1h-1z`).join("");

const same = (a: Spot, b: Spot) => a[0] === b[0] && a[1] === b[1];

function play(game: Game, action: Action): Game {
  if (action === "start") return { ...(game.state === "over" ? READY : game), state: "playing" };
  if (action === "pause") return game.state === "playing" ? { ...game, state: "paused" } : game;
  if (game.state !== "playing") return game;

  if ("turn" in action) {
    const last = game.turns.at(-1) ?? game.going;
    // Only a quarter turn counts: it can't go back into itself
    const turns = last[0] !== 0 === (action.turn[0] !== 0) ? game.turns : [...game.turns, action.turn].slice(0, 2);
    return { ...game, turns };
  }

  const [going = game.going, ...turns] = game.turns;
  const head: Spot = [game.snake[0][0] + going[0], game.snake[0][1] + going[1]];
  const ate = same(head, game.food);
  const body = ate ? game.snake : game.snake.slice(0, -1);
  if (Math.min(...head) < 0 || Math.max(...head) >= SIZE || body.some((s) => same(s, head))) return { ...game, state: "over" };

  const snake = [head, ...body];
  if (!ate) return { ...game, snake, going, turns };
  const free = Array.from({ length: SIZE * SIZE }, (_, i): Spot => [i % SIZE, Math.floor(i / SIZE)]).filter((s) => !snake.some((part) => same(part, s)));
  if (!free.length) return { ...game, snake, state: "over" }; // the whole board: you can't do better
  return { ...game, snake, going, turns, food: free[Math.floor(action.chance * free.length)] };
}

export const checkBest = (stored: unknown) => (Number.isInteger(stored) && (stored as number) >= 0 ? (stored as number) : undefined);

/** The points, over the board or next to it. */
export function Scores({ score, best, children }: { score: number; best: number; children?: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 px-1 @xl:w-32 @xl:flex-col @xl:items-stretch @xl:justify-start">
      <dl className="font-display flex gap-4 text-title-3-medium text-text-primary @xl:flex-col @xl:gap-2">
        {[[t("Score"), score], [t("Best"), best]].map(([name, points]) => (
          <div key={name} className="flex gap-2">
            <dt className="text-text-secondary">{name}</dt>
            <dd className="tabular-nums">{points}</dd>
          </div>
        ))}
      </dl>
      {children}
    </div>
  );
}

export function Snake() {
  const [game, send] = useReducer(play, READY);
  const [best, setBest] = useSaved("snake-best", 0, checkBest);
  const board = useRef<HTMLDivElement>(null);
  const swipe = useRef<Spot>(undefined);
  const score = game.snake.length - READY.snake.length;
  const { state } = game;

  useEffect(() => {
    if (state !== "playing") return;
    const timer = setInterval(() => send({ chance: Math.random() }), Math.max(80, 170 - score * 3));
    return () => clearInterval(timer);
  }, [state, score]);

  // Saved at each bite, so closing the laptop mid-game doesn't lose it
  useEffect(() => {
    if (score > best) setBest(() => score);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new score can beat the best one
  }, [score]);

  const start = () => {
    send("start");
    board.current?.focus();
  };

  // Turning gets you going too, but not right after a crash: you'd miss your score
  const turn = (way: Spot) => {
    if (state === "ready" || state === "paused") send("start");
    send({ turn: way });
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!swipe.current) return;
    const [x, y] = [e.clientX - swipe.current[0], e.clientY - swipe.current[1]];
    if (Math.max(Math.abs(x), Math.abs(y)) < SWIPE) return;
    turn(Math.abs(x) > Math.abs(y) ? [Math.sign(x), 0] : [0, Math.sign(y)]);
    swipe.current = [e.clientX, e.clientY]; // keep going: one long finger movement can turn many times
  };

  const [[headX, headY]] = game.snake;
  const [wayX, wayY] = game.going;

  return (
    <div
      ref={board}
      data-focus-first
      tabIndex={0}
      role="application"
      aria-label={t("Snake. Turn with the arrow keys or W, A, S and D. Space starts and pauses.")}
      onKeyDown={(e) => {
        const way = WAYS[e.code];
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (way) turn(way);
        else if (e.code === "Space" && e.target === e.currentTarget) {
          if (state === "playing") send("pause");
          else start();
        } else return;
        e.preventDefault();
      }}
      // Focus leaves when another window comes to the front, or the browser goes to the back
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) send("pause");
      }}
      onPointerDown={(e) => {
        swipe.current = [e.clientX, e.clientY];
      }}
      onPointerMove={onPointerMove}
      onPointerUp={() => {
        swipe.current = undefined;
      }}
      onPointerCancel={() => {
        swipe.current = undefined;
      }}
      className="flex h-full touch-none flex-col gap-2 rounded-2xl p-3 pt-0 outline-none select-none focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset @xl:flex-row"
    >
      <Scores score={score} best={best} />
      <div className="relative min-h-0 flex-1">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden className="absolute inset-0 size-full">
          <rect width={SIZE} height={SIZE} rx={0.8} fill={C.leaf} />
          <path d={CHECKS} fill={C.green} opacity={0.22} />
          <g transform={`translate(${game.food[0]} ${game.food[1]})`}>
            <circle cx={0.5} cy={0.56} r={0.36} fill={C.berry} />
            <path d="M0.5 0.3q0-0.2 0.2-0.28" fill="none" stroke={C.wood} strokeWidth={0.12} strokeLinecap="round" />
          </g>
          <polyline
            points={game.snake.map(([x, y]) => `${x + 0.5},${y + 0.5}`).join(" ")}
            fill="none"
            strokeWidth={0.78}
            strokeLinecap="round"
            strokeLinejoin="round"
            stroke={C.sea}
          />
          {[-1, 1].map((side) => (
            <circle key={side} cx={headX + 0.5 + wayX * 0.1 + wayY * side * 0.18} cy={headY + 0.5 + wayY * 0.1 + wayX * side * 0.18} r={0.12} fill={C.cream} />
          ))}
        </svg>
        {state === "playing" ? null : (
          <div className="absolute inset-0 grid place-items-center">
            <div className="card-in flex flex-col items-center gap-3 rounded-3xl bg-background-primary-default p-5 text-center shadow-xl">
              <p role="status" className="font-display text-title-2-medium text-text-primary">
                {state === "ready" ? t("Snake") : state === "paused" ? t("Paused") : score > 0 && score === best ? t`${score}, your best yet` : t`You got ${score}`}
              </p>
              <TouchButton className="min-w-32" onClick={start}>
                {state === "ready" ? t("Play") : state === "paused" ? t("Go on") : t("Play again")}
              </TouchButton>
              <p className="text-body-regular text-text-secondary">{t("Swipe, or use the arrow keys")}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
