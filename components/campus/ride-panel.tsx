"use client";

import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { cx } from "@/utils/cx";
import { botsWith, type Call, COUNT } from "./calls";
import type { Question } from "./questions";
import { Ended, Explained, type Quiz, Sheet, type Tried, useQuiz } from "./quiz-panel";
import { inOrder, nth, readQuestions, writeQuestions } from "./race";
import { GATES } from "./rail";
import type { News } from "./ride";
import { t } from "./say";
import { Lobby, useHost } from "./together";
import { Answer, Face, Slab, useKey } from "./ui";
import type { Together } from "./use-friends";
import { useCover, useFaces } from "./use-room";
import type { Me } from "./wardrobe";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;
/** A race you ride in. `ms` is how long the computer's friends took. */
type Racing = { id: number; who: number[]; ms: Record<number, number> };
/** How the ride stands. `read` is what you got wrong and may read about now. */
type State = { quiet: boolean; race?: Racing; question?: Question; read?: { question: Question; hint: string }; asked: number; say: string; good: boolean; tried: Tried[]; /** It is over, but you still see how. */ ended?: boolean; over?: "won" | "lost" };

const SWIPE = 24; // px

/** Who rides, by id. Alone you ride against two of the computer's friends. */
const ridersOf = ({ joined }: Call, { you, real }: Together) => (joined.length > 1 ? joined : [you, ...botsWith(real).slice(0, 2).map((n) => -n)]);

/** The rail chase, alone or against your friends: what it asks, the ride, and what to look at again. */
export function RidePanel({ world, together, me }: { world: WorldRef; together: Together; me: Me }) {
  const quiz = useQuiz("rails", 0.25);
  const [state, setState] = useState<State>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { calls: { race }, say, now } = together;
  const { mine, lobby, other } = useHost(race, together);

  async function start(quiet: boolean, call?: Call) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const round = quiz.round((tried) => setState((s) => s && { ...s, tried: [...s.tried, tried] }));
    const who = call ? ridersOf(call, together) : [];
    const questions = call && (readQuestions(call.text) ?? Array.from({ length: GATES }, round.next));
    const begins = call?.begun ? call.begun.at + COUNT : 0;
    let i = 0;
    let knew = 0; // a bit for each
    const next = questions ? () => questions[i++ % questions.length] : round.next;
    const on = await world.current
      ?.ride(quiet, next, quiz.skill, (news: News) => {
        if (news.kind === "home") return setState((s) => s?.race && { ...s, race: { ...s.race, ms: { ...s.race.ms, [news.id]: news.ms } } });
        if (news.kind === "ask") round.asked();
        if (news.kind === "right" || news.kind === "wrong") round.tried(news.question, news.kind === "right");
        if (news.kind === "right" && questions) knew |= 1 << questions.indexOf(news.question);
        if (news.kind === "over") {
          if (quiet) return world.current?.stop();
          round.over(call ? world.current?.train?.place === 1 : news.won);
          if (call) say({ kind: "done", of: call.id, n: [Math.round((now() - begins) / 10), knew] });
          setTimeout(() => setState((s) => s && { ...s, over: news.won ? "won" : "lost" }), news.won ? 900 : 2600); // first you see how it ended
        }
        setState((s) => s && { ...s, ...told(news, s) });
      }, call && questions && { id: call.id, start: begins, seed: call.seed, questions, who })
      .catch(() => setFailed(true));
    if (on) setState({ quiet, race: call && { id: call.id, who, ms: {} }, asked: 0, say: quiet || call ? "" : t("Blot is behind you. Look in the mirror."), good: false, tried: [] });
    setBusy(false);
  }

  /** Calls everybody to a race. All get the same questions. */
  function challenge() {
    const round = quiz.round(() => {});
    say({ kind: "race", n: [1 + Math.floor(Math.random() * 90_000), Number(!world.current?.old)], text: writeQuestions(Array.from({ length: GATES }, round.next)) });
  }
  const join = () => {
    if (!race) return;
    say({ kind: "in", of: race.id });
    if (race.up === Boolean(world.current?.old)) world.current?.join("rails", race.up ? 0 : 1);
    else setState(undefined);
  };

  const begin = useEffectEvent(() => {
    if (!race || !mine || !race.begun || now() > race.begun.at + COUNT + 5000) return;
    void start(false, race);
  });
  const [id, begun] = [race?.id, Boolean(race?.begun)];
  useEffect(() => {
    if (!begun) return;
    const timer = setTimeout(() => begin());
    return () => clearTimeout(timer);
  }, [id, begun]);

  if (state && !state.over) return <Riding world={world} state={state} together={together} me={me} />;
  if (race && (lobby || (mine && busy))) return <Lobby world={world} call={race} who={race.begun ? ridersOf(race, together) : race.joined} together={together} me={me} />;
  if (state?.race) return <Raced world={world} state={state} race={state.race} together={together} later={quiz.later} other={other} onAgain={other ? join : challenge} />;
  if (state) return <Result world={world} state={state} later={quiz.later} onAgain={() => start(false)} />;
  return <Choose world={world} quiz={quiz} busy={busy} failed={failed} other={other} onRace={other ? join : challenge} onGo={start} />;
}

/** What happened, in a few words. `was` is how it stood before. */
function told(news: News, was: State): Partial<State> {
  switch (news.kind) {
    case "ask": return { question: news.question, asked: was.asked + 1, say: "", good: false, read: undefined };
    case "right": return { question: undefined, say: news.again ? t("You knew it this time. Extra boost!") : t("Right! Boost!"), good: true };
    // In a race nobody waits for you, so you read it on the way
    case "wrong": return was.race ? { question: undefined, say: news.hint, good: false } : { question: undefined, say: "", read: news };
    case "bump": return { say: t("That track was blocked."), good: false };
    case "near": return { say: t("It's right behind you!"), good: false };
    case "caught": return { say: t("Blot held on to your cart!"), good: false };
    case "over": return { question: undefined, ended: true, say: news.won ? (was.race ? t("You're there!") : t("You got away!")) : "", good: true };
    default: return {};
  }
}

function Choose({ world, quiz, busy, failed, other, onRace, onGo }: {
  world: WorldRef; quiz: Quiz; busy: boolean; failed: boolean;
  /** Who is waiting for you to race. */
  other?: string;
  onRace: () => void; onGo: (quiet: boolean) => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useKey("KeyE", (down) => down && !busy && onRace());
  // Loads while you read
  useEffect(() => void import("./blot").then((m) => m.loadBlot()).catch(() => {}), []);
  return (
    <Sheet
      ref={panel}
      label={t("The old railway")}
      title={world.current?.old ? t("Basement") : t("Old Street")}
      tone="marigold"
      shape="tunnel"
      quiz={quiz}
      actions={
        <>
          <Slab size="l" tone="tomato" letter="E" disabled={busy} onClick={onRace} className="grow-[1.6]">{other ? t`Join ${other}` : t("Race")}</Slab>
          <Slab size="l" tone="ink" disabled={busy} onClick={() => onGo(false)} className="px-2"><span className="shout-sm block text-center whitespace-normal">{t("Escape Blot")}</span></Slab>
          <Slab size="l" disabled={busy} onClick={() => onGo(true)} className="px-2"><span className="shout-sm block text-center whitespace-normal">{t("Just ride")}</span></Slab>
        </>
      }
    >
      <p className="text-title-3-medium">
        {t("Three arches, three answers. The right one makes you faster.")}
      </p>
      <p role="status" className={cx("text-headline-medium", !failed && "sr-only")}>{failed ? t("The railway didn't load. Check your connection and try again.") : ""}</p>
    </Sheet>
  );
}

/* ---------- on the rails ---------- */

function Riding({ world, state, together, me }: { world: WorldRef; state: State; together: Together; me: Me }) {
  const { quiet, race, question, read, asked, say, good, ended } = state;
  const { you, mates, name } = together;
  const [place, setPlace] = useState(1);
  const [count, setCount] = useState(0);
  const names = useRef<(HTMLElement | null)[]>([]);
  const dots = useRef<(HTMLElement | null)[]>([]);
  const who = race?.who ?? [];
  const faces = useFaces(who.map((id) => (id === you ? me.look : (mates.find((m) => m.id === id)?.look ?? me.look))));
  const [lane, setLane] = useState(0);
  const [reading, setReading] = useState(false);
  const [steered, setSteered] = useState(false);
  const [sure, setSure] = useState<string>(); // the question you went full speed for
  const [picked, setPicked] = useState<string>(); // the question you chose a track for
  const top = useRef<HTMLDivElement>(null);
  const gap = useRef<HTMLSpanElement>(null);
  const way = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    world.current?.cover(0, 0, 0);
    return world.current?.onLabels(() => {
      const on = world.current?.train;
      if (!on) return;
      const { rail, glass } = on;
      setPlace(on.place);
      setCount(Math.ceil(on.left));
      const tags: { x: number; y: number }[] = [];
      for (const [i, dot] of dots.current.entries()) {
        const rider = on.riders.find((r) => r.id === Number(dot?.dataset.id));
        if (dot) dot.style.left = `${((rider?.far ?? rail.at) / rail.length) * 100}%`;
        const [tag, at] = [names.current[i], rider && on.name(rider)];
        if (!tag) continue;
        const spot = at && world.current!.project(at);
        tag.style.visibility = spot?.shown ? "visible" : "hidden";
        if (!spot) continue;
        let y = spot.y - 24;
        while (tags.some((t) => Math.abs(t.x - spot.x) < 72 && Math.abs(t.y - y) < 20)) y -= 20; // names never cover each other
        tags.push({ x: spot.x, y });
        tag.style.transform = `translate(calc(${spot.x}px - 50%),${y}px)`;
      }
      setLane(rail.lane); // React skips it when nothing changed
      setReading(rail.held);
      if (top.current) top.current.style.top = `${glass.top + glass.height + 8}px`;
      if (gap.current) {
        gap.current.textContent = t`${Math.max(1, Math.round(rail.gap))} m`;
        gap.current.toggleAttribute("data-near", rail.gap < 9);
      }
      if (way.current && rail.asking) way.current.style.scale = `${Math.max(0, Math.min(1, rail.asking.far / 104))} 1`;
    });
  }, [world]);

  const choose = (to: number) => {
    setSteered(true);
    if (question) setPicked(question.id + asked);
    world.current?.train?.rail.take(to);
  };
  const steer = (by: -1 | 1) => choose(Math.max(0, Math.min(2, (world.current?.train?.rail.lane ?? 1) + by)));
  const ready = question && picked === question.id + asked;
  const boost = () => {
    if (reading) return world.current?.train?.rail.leave();
    if (!question || !ready) return;
    setSure(question.id + asked);
    world.current?.train?.sure();
  };
  useKey("KeyA", (down) => down && steer(-1));
  useKey("ArrowLeft", (down) => down && steer(-1));
  useKey("KeyD", (down) => down && steer(1));
  useKey("ArrowRight", (down) => down && steer(1));
  useKey("Digit1", (down) => down && choose(0));
  useKey("Digit2", (down) => down && choose(1));
  useKey("Digit3", (down) => down && choose(2));
  useKey("KeyW", (down) => down && boost());
  useKey("ArrowUp", (down) => down && boost());
  useKey("KeyE", (down) => down && boost());
  useKey("Space", (down) => down && boost());

  // A tap goes to the side you tap, a swipe the way you swipe
  const from = useRef<{ x: number; done: boolean }>(null);

  return (
    <>
      <div
        aria-hidden
        className="absolute inset-0 touch-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          from.current = { x: e.clientX, done: false };
        }}
        onPointerMove={(e) => {
          if (!from.current || Math.abs(e.clientX - from.current.x) < SWIPE) return;
          steer(e.clientX > from.current.x ? 1 : -1);
          from.current = { x: e.clientX, done: true };
        }}
        onPointerUp={(e) => {
          if (from.current && !from.current.done) steer(e.clientX > innerWidth / 2 ? 1 : -1);
          from.current = null;
        }}
        onPointerCancel={() => {
          from.current = null;
        }}
      />

      {quiet ? null : (
        <p className={cx("hud paper pointer-events-none absolute start-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.75rem)] flex items-center gap-3 py-3 portrait:top-48 ps-6 pe-5 text-headline-semibold", race ? "paper-marigold" : "paper-ink", (ended || count > 0) && "invisible")}>
          {race ? <span className="shout shout-sm">{nth(place)}<span className="sr-only"> {t`of ${who.length}`}</span></span> : <span className="shout shout-sm flex gap-2">{t("Blot")} <span ref={gap} className="tabular-nums data-near:text-accent-500" /></span>}
          <span>{asked ? t`Question ${asked} of ${GATES}` : t`${GATES} questions`}</span>
        </p>
      )}
      {quiet ? null : (
        <div ref={top} className="hud on-scene pointer-events-none absolute inset-x-4 flex flex-col items-center gap-1 text-center">
          <p role="status" className={cx("max-w-xl text-title-2-semibold text-balance", good && "text-accent-500")}>{question || reading ? "" : say}</p>
        </div>
      )}

      {race ? (
        <>
          {who.map((id, i) =>
            id === you ? null : (
              <span key={id} dir="auto" ref={(el) => void (names.current[i] = el)} className="on-scene pointer-events-none absolute top-0 left-0 text-headline-semibold whitespace-nowrap">{name(id)}</span>
            ),
          )}
          {/* How far everybody is. Always from left to right, like the line on a map */}
          <div aria-hidden dir="ltr" className="hud pointer-events-none absolute top-3 end-4 start-44 rtl:start-4 rtl:end-44 flex h-12 items-center landscape:start-auto landscape:w-64 landscape:lg:w-80">
            <span className="h-1.5 w-full bg-(--white) outline-1 outline-(--ink)/60" />
            <span className="absolute inset-x-3">
              {who.map((id, i) => (
                <span key={id} data-id={id} ref={(el) => void (dots.current[i] = el)} className={cx("absolute -translate-x-1/2", id === you ? "bottom-1" : "top-1")}>
                  <Face src={faces[i]} className={id === you ? "size-8" : "size-6"} />
                </span>
              ))}
            </span>
          </div>
          {count > 0 ? (
            <p role="status" className="hud on-scene pointer-events-none absolute inset-x-4 top-1/3 text-center"><span className="shout shout-xl">{count < 4 ? count : t("Ready?")}</span></p>
          ) : null}
        </>
      ) : null}

      {question ? (
        <section aria-label={t("Which arch?")} className="hud pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-4xl flex-col pb-[env(safe-area-inset-bottom)] *:pointer-events-auto landscape:grid landscape:grid-cols-4">
          <div role="alert" className="paper paper-ink px-6 py-3 text-center landscape:col-span-4">
            <p className={cx("text-balance", question.ask.length > 34 ? "text-title-1-bold" : "text-display-3-bold landscape:max-lg:text-title-1-bold")}>{question.ask}</p>
            <p className="sr-only">{question.options.map(({ text }, i) => `${i + 1}: ${text}`).join(", ")}</p>
          </div>
          <div aria-hidden className="h-2 bg-(--ink) landscape:col-span-4">
            <span ref={way} className="block h-full origin-left bg-(--marigold) rtl:origin-right" />
          </div>
          {/* In the order of the tracks, also where people read from the right */}
          <div dir="ltr" role="group" aria-label={t("Your track")} className="grid grid-cols-3 landscape:col-span-3">
            {question.options.map(({ text }, i) => (
              <Answer key={question.id + i} n={i + 1} aria-pressed={lane === i} state={lane === i ? "mine" : undefined} onClick={() => choose(i)} className="min-h-17">{text}</Answer>
            ))}
          </div>
          <Slab tone="tomato" letter="W" disabled={!ready || sure === question.id + asked} onClick={boost} className="landscape:h-auto">
            {sure === question.id + asked ? t("Hold tight!") : ready ? t("Full speed") : t("Pick one")}
          </Slab>
        </section>
      ) : reading && read ? (
        <Explained question={read.question} words={read.hint} onGo={boost} />
      ) : steered || ended ? null : (
        <p className="hud on-scene pointer-events-none absolute inset-x-4 bottom-10 text-center text-title-3-semibold">
          <span className="pointer-coarse:hidden">{t("A and D change tracks")}</span>
          <span className="hidden pointer-coarse:inline">{t("Tap left or right to change tracks")}</span>
        </p>
      )}
    </>
  );
}

function Result({ world, state, later, onAgain }: { world: WorldRef; state: State; later: string; onAgain: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  return (
    <Ended
      ref={panel}
      tone={state.over === "won" ? "marigold" : "ink"}
      title={state.over === "won" ? t("You got away") : t("Blot got you")}
      note={state.over === "won" ? undefined : t`At question ${Math.max(1, state.asked)} of ${GATES}.`}
      none={t("It got you before the first question.")}
      tried={state.tried}
      later={later}
      onDone={() => world.current?.stop()}
      onAgain={onAgain}
    />
  );
}

/** After a race: who came when. The others may still be on their way. */
function Raced({ world, state, race, together, later, other, onAgain }: { world: WorldRef; state: State; race: Racing; together: Together; later: string; other?: string; onAgain: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  const { you, name, last } = together;
  const [off, setOff] = useState<Record<number, boolean>>({}); // who got off before the end
  const look = useEffectEvent(() => setOff(Object.fromEntries(race.who.map((id) => [id, id > 0 && id !== you && last(id)?.race !== race.id]))));
  useEffect(() => {
    const timer = setInterval(() => look(), 1000);
    return () => clearInterval(timer);
  }, []);
  const times = together.times[race.id] ?? [];
  const ms: Record<number, number> = { ...race.ms, ...Object.fromEntries(times.map(([id, time]) => [id, time * 10])) };
  const riders = inOrder(race.who.map((id) => ({ id, far: 0, ms: ms[id] })));
  const place = riders.findIndex((r) => r.id === you) + 1;
  return (
    <Ended
      ref={panel}
      tone="marigold"
      shape="tunnel"
      title={place === 1 ? t("You won") : t`You're ${nth(place)}`}
      none={t("You didn't get to a question.")}
      tried={state.tried}
      later={later}
      knew={(question) => times.filter(([id, , knew]) => id !== you && (knew >> parseInt(question.id)) & 1).map(([id]) => name(id))}
      again={other ? t`Join ${other}` : t("Again")}
      onDone={() => world.current?.stop()}
      onAgain={onAgain}
    >
      <ol aria-label={t("The race")} className="flex flex-col gap-1">
        {riders.map(({ id, ms }, i) => (
          <li key={id} className={cx("flex items-baseline gap-3 text-title-3-medium", id === you && "text-title-3-bold")}>
            <span className="w-5 tabular-nums">{ms === undefined ? "" : i + 1}</span>
            <span dir="auto" className="min-w-0 flex-1 truncate">{id === you ? t("You") : name(id)}</span>
            <span className="tabular-nums">{ms === undefined ? (off[id] ? t("got off") : t("still riding")) : `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}.${Math.floor((ms % 1000) / 100)}`}</span>
          </li>
        ))}
      </ol>
    </Ended>
  );
}
