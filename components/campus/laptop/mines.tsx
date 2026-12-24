import { RiFlagFill } from "@remixicon/react";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { cx } from "@/utils/cx";
import { ltr, t } from "../say";
import { TouchButton } from "../ui";
import { count, dig, hide } from "./games";
import { useNow } from "./parts";
import { isRecord, useSaved } from "./saved";
import { clock } from "./timer";

const FIELD = { wide: 8, high: 10 };
const ALL = FIELD.wide * FIELD.high;
const LEVELS = { easy: 10, hard: 16 };
type Level = keyof typeof LEVELS;
type Best = Partial<Record<Level, number>>;

/** `hit` is the mine you dug up. */
type Game = { level: Level; mines: number[]; open: number[]; flags: number[]; since?: number; ended?: number; hit?: number };
const fresh = (level: Level): Game => ({ level, mines: [], open: [], flags: [] });

const NUMBERS = ["", "text-button-ghost-foreground", "text-chart-7-active", "text-text-error-primary", "text-chart-5-active", "text-chart-3-active", "text-chart-1-active", "text-text-primary", "text-text-secondary"];
const NONE: Best = {};
const check = (stored: unknown): Best | undefined =>
  isRecord(stored) ? Object.fromEntries(Object.keys(LEVELS).flatMap((l) => (typeof stored[l] === "number" ? [[l, stored[l]]] : []))) : undefined;

/** Digs up a square. The mines are hidden after the first dig, so that one is always safe. */
function step(game: Game, i: number): Game {
  const { level, flags, open, ended } = game;
  if (ended || flags.includes(i) || open.includes(i)) return game;
  const mines = game.mines.length ? game.mines : hide(FIELD, LEVELS[level], i, Math.random);
  const now = Date.now();
  if (mines.includes(i)) return { ...game, hit: i, ended: now };
  const opened = dig(i, FIELD, mines, open);
  return { ...game, mines, open: opened, flags: flags.filter((f) => !opened.includes(f)), since: game.since ?? now, ended: opened.length === ALL - mines.length ? now : undefined };
}

export function Mines() {
  const [game, setGame] = useState(() => fresh("easy"));
  const [best, setBest] = useSaved("mines-best", NONE, check);
  const [flagging, setFlagging] = useState(false);
  const [at, setAt] = useState(0); // the square the keyboard is on
  const board = useRef<HTMLDivElement>(null);
  const { level, mines, open, flags, since, ended, hit } = game;
  const now = useNow(!!since && !ended);
  const won = !!ended && hit === undefined;
  const time = since ? (ended ?? Math.max(now, since)) - since : 0;

  useEffect(() => {
    if (won && time < (best[level] ?? Infinity)) setBest((b) => ({ ...b, [level]: time }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only once, when you win
  }, [won]);

  const flag = (i: number) => {
    if (ended || open.includes(i)) return;
    setGame({ ...game, flags: flags.includes(i) ? flags.filter((f) => f !== i) : [...flags, i] });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const move = { ArrowLeft: at % FIELD.wide ? -1 : 0, ArrowRight: (at + 1) % FIELD.wide ? 1 : 0, ArrowUp: -FIELD.wide, ArrowDown: FIELD.wide }[e.key];
    if (move !== undefined && at + move >= 0 && at + move < ALL) {
      setAt(at + move);
      board.current?.querySelectorAll("button")[at + move].focus();
    } else if (e.key.toLowerCase() === "f") flag(at);
    else if (move === undefined) return;
    e.preventDefault();
  };

  const say = (i: number) => {
    const what = open.includes(i) ? count(i, FIELD, mines) || t("empty") : ended && mines.includes(i) ? t("mine") : flags.includes(i) ? t("flag") : t("closed");
    return t`Row ${Math.floor(i / FIELD.wide) + 1}, column ${(i % FIELD.wide) + 1}, ${what}`;
  };

  return (
    <div className="flex h-full flex-col gap-2 p-3 pt-0">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <SegmentedControl aria-label={t("Level")} selectedKeys={[level]} onSelectionChange={([key]) => setGame(fresh(key as Level))}>
          <SegmentedControlItem id="easy" className="min-h-11 px-3">{t("Easy")}</SegmentedControlItem>
          <SegmentedControlItem id="hard" className="min-h-11 px-3">{t("Hard")}</SegmentedControlItem>
        </SegmentedControl>
        <p className="font-display flex items-center gap-3 text-title-3-medium text-text-primary tabular-nums">
          <span className="flex items-center gap-1">
            <RiFlagFill className="size-5 text-foreground-icon-error" aria-hidden />
            <span aria-hidden>{ltr(LEVELS[level] - flags.length)}</span>
            <span className="sr-only">{t`${LEVELS[level] - flags.length} mines left`}</span>
          </span>
          {clock(time)}
        </p>
        <SegmentedControl aria-label={t("A tap will")} selectedKeys={[flagging ? "flag" : "dig"]} onSelectionChange={([key]) => setFlagging(key === "flag")}>
          <SegmentedControlItem id="dig" className="min-h-11 px-3">{t("Dig")}</SegmentedControlItem>
          <SegmentedControlItem id="flag" className="min-h-11 px-3">{t("Flag")}</SegmentedControlItem>
        </SegmentedControl>
      </div>
      <div className="@container-size -m-1 grid min-h-0 flex-1 overflow-auto p-1">
        <div
          ref={board}
          dir="ltr" // the arrow keys count from the left
          role="group"
          aria-label={t("Mine field. Arrow keys move, Enter digs, F puts a flag.")}
          onKeyDown={onKeyDown}
          onContextMenu={(e) => e.preventDefault()}
          // Squares stay big enough for a thumb, also on a phone on its side. Then you scroll.
          className="m-auto grid w-[min(100cqw,max(23rem,80cqh-1px))] grid-cols-8 gap-0.5"
        >
          {Array.from({ length: ALL }, (_, i) => {
            const isOpen = open.includes(i);
            const mine = ended && mines.includes(i);
            const n = isOpen ? count(i, FIELD, mines) : 0;
            return (
              <button
                key={i}
                type="button"
                data-focus-first={i === at || undefined}
                tabIndex={i === at ? 0 : -1}
                aria-label={say(i)}
                onFocus={() => setAt(i)}
                onClick={() => (flagging ? flag(i) : setGame(step(game, i)))}
                onContextMenu={() => flag(i)}
                className={cx(
                  "font-display grid aspect-square place-items-center rounded-lg text-title-3-medium outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  isOpen ? "bg-background-secondary-default" : "cursor-pointer bg-button-ghost-hover hover:bg-button-ghost-active",
                  i === hit && "bg-background-tertiary-error hover:bg-background-tertiary-error",
                  NUMBERS[n],
                )}
              >
                {n || null}
                {mine && !won ? <span className="size-1/2 rounded-full bg-foreground-icon-primary" /> : !isOpen && (flags.includes(i) || mine) ? <RiFlagFill className="size-1/2 text-foreground-icon-error" aria-hidden /> : null}
              </button>
            );
          })}
        </div>
      </div>
      <div className="flex min-h-12 shrink-0 items-center justify-between gap-3">
        <p role="status" className="px-1 text-body-regular text-text-secondary">
          {won ? <span className="text-headline-medium text-text-primary">{t`You found them all in ${clock(time)}`}</span> : hit !== undefined ? <span className="text-headline-medium text-text-primary">{t("That was a mine")}</span> : best[level] ? t`Best ${clock(best[level])}` : t("A number says how many mines touch it.")}
        </p>
        {since || hit !== undefined ? (
          <TouchButton variant={ended ? "primary" : "secondary"} onClick={() => setGame(fresh(level))}>
            {t("New game")}
          </TouchButton>
        ) : null}
      </div>
    </div>
  );
}
