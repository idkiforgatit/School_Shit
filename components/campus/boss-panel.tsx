"use client";
// The Boss exam on screen (boss.ts has the rules, exam.ts the paper): everybody sees one clue of every question, so you have to talk.

import { RiHeartFill, RiHeartLine } from "@remixicon/react";
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { clueOf, CLUES, examOf, type Fight, HEARTS, LONG, READ, riddleOf, writeRiddles } from "./boss";
import { botsWith, HAMSTER } from "./calls";
import { examSpot } from "./plan";
import { own } from "./questions";
import { Ended, type Quiz, Sheet, useQuiz } from "./quiz-panel";
import { list, t } from "./say";
import { Lobby, useHost } from "./together";
import { Answer, Face, Slab, useKey } from "./ui";
import type { Together } from "./use-friends";
import { useCover, useFaces } from "./use-room";
import type { Me } from "./wardrobe";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
type Props = { world: WorldRef; together: Together; me: Me };

/** With fewer than three of you, the computer's friends hold the other clues. They read them out after this many seconds, one after the other. */
const READ_OUT = 4;
/** What was just read out comes into view: on a low screen not all clues fit. */
const show = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });
/** Faces beside an answer: more would hide what it says. */
const SHOWN = 3;

export function BossPanel({ world, together, me }: Props) {
  const quiz = useQuiz("boss", 0.5);
  const { calls: { boss }, fight, you, real, say } = together;
  const { lobby, other } = useHost(boss, together);
  const [old] = useState(() => (fight?.over ? fight.id : undefined)); // from the last time you were here
  const [ended, setEnded] = useState<number>(); // you have seen how this one ended
  const mine = fight && fight.id !== old && fight.players.includes(you) ? fight : undefined;

  const left = useEffectEvent(() => void (mine && !mine.over && say({ kind: "no", of: mine.id })));
  useEffect(() => () => left(), []);

  const challenge = () => say({ kind: "boss", text: writeRiddles(examOf(quiz.riddles, quiz.round(() => {}).next)) });
  const join = () => void (boss && say({ kind: "in", of: boss.id }));
  const go = other ? join : challenge;

  if (lobby && boss && real) return <Lobby world={world} call={boss} who={boss.joined} together={together} me={me} />;
  if (mine && ended !== mine.id) return <Fighting key={mine.id} world={world} fight={mine} together={together} me={me} onEnd={() => setEnded(mine.id)} />;
  if (mine) return <Result world={world} fight={mine} other={other} onAgain={go} />;
  return <Choose world={world} quiz={quiz} busy={lobby} alone={!real} other={other} onGo={go} />;
}

function Choose({ world, quiz, busy, alone, other, onGo }: { world: WorldRef; quiz: Quiz; busy: boolean; alone: boolean; /** Who is waiting for you. */ other?: string; onGo: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useKey("KeyE", (down) => down && !busy && onGo());
  useEffect(() => void import("./exam").catch(() => {}), []); // loads while you read
  return (
    <Sheet
      ref={panel}
      label={t("The Boss exam")}
      title={t("Boss exam")}
      shape="torn"
      quiz={quiz}
      actions={<Slab size="l" tone="tomato" letter="E" disabled={busy} onClick={onGo}>{other ? t`Help ${other}` : alone ? t("Fight it") : t("Call everybody")}</Slab>}
    >
      <p className="text-title-3-medium">{t("Everybody gets a different clue. Talk, then all pick the same answer.")}{alone ? ` ${t("Maya and Leo help you.")}` : ""}</p>
    </Sheet>
  );
}

const toGo = (points: number) => (points === 1 ? t("The exam has 1 point left.") : t`The exam has ${points} points left.`);

function Fighting({ world, fight, together, me, onEnd }: Props & { fight: Fight; onEnd: () => void }) {
  const { id, players, round, since, points, hearts, votes, shouts, told, over } = fight;
  const { you, name, now, say, mates, real } = together;
  const riddle = riddleOf(fight);
  const several = players.length > 1;

  // Who holds which clue
  const helpers = botsWith(real).slice(0, Math.max(0, CLUES - players.length)).map((n) => -n);
  const who = [...players, ...helpers];
  const row = who.join();
  const mine = clueOf(fight, you);
  const free = [0, 1, 2].filter((clue) => !players.some((p) => clueOf(fight, p) === clue));
  const clues = [mine, ...[0, 1, 2].filter((clue) => clue !== mine)].map((clue) => ({
    clue,
    of: clue === mine ? [you] : free.includes(clue) ? [helpers[free.indexOf(clue)] ?? HAMSTER] : players.filter((p) => clueOf(fight, p) === clue),
    after: free.includes(clue) ? READ_OUT * (1 + free.indexOf(clue)) : Infinity,
  }));
  const faces = useFaces(players.map((p) => (p === you ? me.look : (mates.find((m) => m.id === p)?.look ?? me.look))));

  /** Whole seconds since the question came, or was answered. Below zero before the first one. */
  const seconds = () => Math.floor((now() - since) / 1000);
  const [clock, setClock] = useState({ since, gone: Math.min(0, seconds()) });
  const gone = clock.since === since ? clock.gone : 0;
  const again = useRef(0);
  const look = useEffectEvent(() => {
    const at = now();
    const next = seconds();
    if (next !== clock.gone || clock.since !== since) setClock({ since, gone: next });
    if (over || at < again.current) return;
    const lost = players.find((p) => p !== you && !mates.some((m) => m.id === p));
    if (lost === undefined && at < since + (told ? READ : LONG)) return;
    again.current = at + 1500;
    say(lost === undefined ? { kind: "turn", of: id, n: [round] } : { kind: "no", of: id, n: [lost] });
  });
  useEffect(() => {
    const timer = setInterval(() => look(), 200);
    return () => clearInterval(timer);
  }, []);

  // The paper does what the rules say
  const started = gone >= 0;
  const [alive, setAlive] = useState(false);
  useEffect(() => {
    let left = false;
    world.current?.boss().then((on) => left || setAlive(on)).catch(() => {}); // without it the question stands on the screen
    return () => void (left = true);
  }, [world]);
  useEffect(() => world.current?.lineUp(row.split(",").map(Number)), [world, row]);
  const act = useEffectEvent(() => {
    const exam = world.current?.exam;
    if (!exam || !started) return;
    if (!told) return exam.ask(riddle.ask, points);
    if (told.right) exam.hit(who.map((_, i) => examSpot(i, who.length)), points);
    else exam.strike();
    if (over) return setTimeout(() => void (world.current?.exam === exam && (over === "won" ? exam.crumple() : exam.gloat())), over === "won" ? 1700 : 1300);
  });
  const answered = Boolean(told);
  useEffect(() => {
    const timer = act();
    return () => clearTimeout(timer ?? undefined);
  }, [alive, started, round, answered]);
  const finish = useEffectEvent(onEnd);
  useEffect(() => {
    if (!over) return;
    const timer = setTimeout(() => finish(), over === "won" ? 7000 : 4400);
    return () => clearTimeout(timer);
  }, [over]);

  const vote = (n: number) => void (started && !over && votes[you] !== n && Boolean(told) === (n < 0) && say({ kind: "vote", of: id, n: [round, n] }));
  const shout = () => void (several && started && !told && !shouts.includes(mine) && say({ kind: "shout", of: id, n: [round, mine] }));
  // When you count, the key is the number itself
  const counts = riddle.options.every(({ text }) => /^\d$/.test(text));
  const press = (digit: number) => {
    const n = counts ? riddle.options.findIndex(({ text }) => text === String(digit)) : digit - 1;
    if (n >= 0 && !told) vote(n);
  };
  useKey("Digit0", (down) => down && press(0));
  useKey("Digit1", (down) => down && press(1));
  useKey("Digit2", (down) => down && press(2));
  useKey("Digit3", (down) => down && press(3));
  useKey("KeyE", (down) => down && vote(-1));
  useKey("KeyF", (down) => down && shout());

  // Beside the paper on a wide screen, and below it on a phone held upright
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  const left = Math.max(0, Math.ceil(LONG / 1000 - gone));
  const picks = Object.values(votes);
  const waiting = players.filter((p) => votes[p] === undefined);
  const side = "landscape:absolute landscape:w-[calc(50vw-40dvh-0.5rem)] landscape:min-w-54 landscape:max-w-md";
  const note = "paper -mt-0.5 flex flex-col px-4 py-2 ps-5 lg:py-3";
  return (
    <div ref={panel} className="hud absolute inset-x-0 bottom-0 flex flex-col gap-2 landscape:contents">
      <section aria-label={told ? t("What was right") : t("The clues")} className={cx("relative flex max-h-[37dvh] min-h-0 flex-col landscape:start-0 landscape:top-18 landscape:max-h-[calc(100dvh-4.75rem)]", side)}>
        <div key={`${round}${answered}`} tabIndex={-1} className="flex min-h-0 flex-col overflow-y-auto outline-none *:shrink-0">
          {!started ? (
            <div className={cx(note, "paper-white gap-2")}>
              <h2 className="shout shout-sm">{t("Get ready")}</h2>
              <p className="text-headline-medium">{several ? t("Each of you gets a different clue. Tell the others what yours says.") : t("You get one clue, your friends read you theirs. Put them together.")}</p>
            </div>
          ) : told ? (
            <div role="alert" className={cx(note, "gap-2", told.right ? "paper-green" : "paper-white")}>
              <h2 className="shout shout-sm">
                {told.right ? t`Right! −${told.hit}` : told.pick !== undefined ? t("Not that one") : several ? t("You didn't agree") : t("Time's up")}
              </h2>
              {told.right ? null : <p className="text-title-3-bold">{t`It's ${own(riddle.options.find((o) => o.hint === undefined)!.text)}`}</p>}
              <p className="text-headline-regular whitespace-pre-line">{riddle.why}</p>
              {told.pick !== undefined && !told.right ? <p className="text-headline-regular">{riddle.options[told.pick].hint}</p> : null}
            </div>
          ) : (
            <>
              <p className={cx(alive ? "sr-only" : cx(note, "paper-white text-title-3-bold"))}>{riddle.ask}</p>
              <ul className="flex flex-col">
                {clues.map(({ clue, of, after }) => {
                  const own = clue === mine;
                  const known = own || shouts.includes(clue) || gone >= after;
                  return (
                    <li key={`${clue}${known}`} ref={known && !own ? show : undefined} className={cx(!own && "me-5")}>
                      <div className={cx(note, own ? "paper-marigold" : "paper-white")}>
                        <span className="text-body-medium">
                          {own ? (!several || shouts.includes(clue) ? t("Your clue") : players.some((p) => p !== you && clueOf(fight, p) === mine) ? t("Not everybody can see this") : t("Only you can see this")) : list(of.map(name))}
                        </span>
                        <span className={cx("whitespace-pre-line", "landscape:max-lg:text-headline-semibold", known ? "text-title-3-bold" : "text-title-3-regular")}>
                          {known ? riddle.clues[clue] : after < Infinity ? t("Reading it…") : t("Ask what it says")}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {several && !shouts.includes(mine) ? <Slab size="s" tone="ink" letter="F" onClick={shout} className="-mt-0.5 me-8 self-start ps-5">{t("Show mine, weaker hit")}</Slab> : null}
            </>
          )}
        </div>
      </section>

      <div className={cx("flex flex-col landscape:end-0 landscape:top-3 landscape:bottom-3", side)}>
        <div className="on-scene flex items-center justify-between gap-3 px-4 landscape:justify-end">
          <span role="img" aria-label={hearts === 1 ? t("1 life left") : t`${hearts} lives left`} className="flex gap-0.5">
            {Array.from({ length: HEARTS }, (_, i) => (i < hearts ? <RiHeartFill key={i} aria-hidden className="size-8 text-(--tomato)" /> : <RiHeartLine key={i} aria-hidden className="size-8 opacity-70" />))}
          </span>
          <span className="sr-only">{toGo(points)}</span>
          <span role="timer" className={cx("shout min-w-20 text-end text-[2.75rem]", (told || !started) && "invisible")}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>
        </div>
        {started && !over ? (
          <>
            <p role="status" className="on-scene px-4 pb-1.5 text-headline-semibold text-balance landscape:mt-auto landscape:text-end">
              {told ? "" : new Set(picks).size > 1 ? t("You don't agree yet. Talk it over.") : several && picks.length ? t`Waiting for ${list(waiting.map(name))}` : ""}
            </p>
            <div role="group" aria-label={t("Your answer")} className="grid grid-cols-3 landscape:grid-cols-1">
              {riddle.options.map(({ text, hint }, i) => {
                const voters = several && !told ? players.filter((p) => votes[p] === i) : [];
                const picked = told ? told.pick === i : votes[you] === i;
                return (
                  <Answer
                    key={`${round} ${i}`}
                    n={counts ? undefined : i + 1}
                    state={told ? (hint === undefined ? "right" : "out") : picked ? "mine" : undefined}
                    aria-pressed={picked}
                    disabled={Boolean(told)}
                    onClick={() => vote(i)}
                    className={cx("-mt-0.5 min-h-16", picked && "landscape:-ms-6", counts && "text-display-4-bold max-sm:text-display-4-bold")}
                  >
                    <span className="inline-flex items-center gap-2">
                      {text}
                      {voters.length ? (
                        <span role="img" aria-label={t`Picked by ${list(voters.map(name))}`} className="flex items-center">
                          {voters.slice(0, SHOWN).map((p) => <Face key={p} src={faces[players.indexOf(p)]} className="size-9" />)}
                          {voters.length > SHOWN ? <span className="ps-1 text-headline-semibold">+{voters.length - SHOWN}</span> : null}
                        </span>
                      ) : null}
                    </span>
                  </Answer>
                );
              })}
            </div>
            {told ? <Slab tone="tomato" letter="E" disabled={votes[you] === -1} onClick={() => vote(-1)} className="-mt-0.5 h-16">{votes[you] === -1 ? t`Waiting for ${list(waiting.map(name))}` : t("Go on")}</Slab> : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

function Result({ world, fight, other, onAgain }: { world: WorldRef; fight: Fight; other?: string; onAgain: () => void }) {
  const { over, points, hearts, riddles, log } = fight;
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  return (
    <Ended
      ref={panel}
      shape="torn"
      title={over === "won" ? t("You beat it") : t("It beat you")}
      note={over === "won" ? (hearts === HEARTS ? t("Without a scratch!") : "") : toGo(points)}
      none={t("It was over before the first answer.")}
      tried={log.map(({ riddle, right }) => ({ question: { id: String(riddle), ...riddles[riddle] }, right }))}
      later=""
      again={other ? t`Help ${other}` : t("Again")}
      onDone={() => world.current?.stop()}
      onAgain={onAgain}
    />
  );
}
