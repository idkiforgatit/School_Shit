"use client";
// Calling each other to something: a קטלה on somebody, a race on the old railway, the Boss exam, or a game for two (use-match.tsx).

import { type ReactNode, type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { ASK, type Call, HAMSTER, isDuo, isOpen, MOST } from "./calls";
import type { Look } from "./people";
import type { Question } from "./questions";
import { Sheet, useQuiz } from "./quiz-panel";
import { later, list, t, tx } from "./say";
import { Answer, Face, Slab, type Tone, useKey } from "./ui";
import { useCover, useFaces } from "./use-room";
import type { Mate, Together } from "./use-friends";
import type { Me } from "./wardrobe";
import type { World } from "./world";

type WorldRef = RefObject<World | null>;

/** The word itself, so that a screen reader says it right. */
export const Katla = () => <bdi lang="he">קטלה</bdi>;

/** Something to answer now, over the lower middle of the picture: clear of the stick and the buttons on a phone. */
export function Card({ label, tone, title, more, actions, mine, children }: { label: string; tone: Tone; /** You opened it yourself, so the keyboard goes into it. */ mine?: boolean; /** In big letters. */ title: ReactNode; /** Beside it. */ more?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (mine) card.current?.focus({ preventScroll: true });
  }, [mine]);
  return (
    <section
      ref={card}
      tabIndex={-1}
      aria-label={label}
      className={`card-in outline-none hud paper paper-${tone} pointer-events-auto absolute inset-x-3 bottom-4 z-10 mx-auto flex max-w-xl flex-col pointer-coarse:bottom-48 landscape:max-lg:pointer-coarse:inset-x-42 landscape:max-lg:pointer-coarse:bottom-3`}
    >
      <div className="flex flex-col gap-3 px-5 pt-5 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div role={mine ? undefined : "alert"}><h2 className="shout text-[2.5rem]">{title}</h2></div>
          {more}
        </div>
        {children}
      </div>
      {actions ? <div className="flex [&>*]:-ms-1 [&>*]:min-w-0 [&>*]:flex-1">{actions}</div> : null}
    </section>
  );
}

/** Empties while there is time. */
export function Fuse({ call, now }: { call: Call; now: () => number }) {
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      if (bar.current) bar.current.style.scale = `${Math.max(0, 1 - (now() - call.at) / ASK[call.kind])} 1`;
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, [call.at, call.kind, now]);
  return (
    <div aria-hidden className="h-2 min-w-48 shrink-0 bg-(--ink)/20">
      <span ref={bar} className="block h-full origin-left bg-(--ink) rtl:origin-right" />
    </div>
  );
}

/** True until a call is no longer open, by the server's clock. Or until another `check` says no. */
export function useOpen(call: Call | undefined, now: () => number, check = isOpen) {
  const [, look] = useState(0);
  useEffect(() => {
    if (!check(call, now())) return;
    const timer = setInterval(() => look((n) => n + 1), 300);
    return () => clearInterval(timer);
  }, [call, now, check]);
  return check(call, now());
}

/** Who to call a קטלה on. */
export function Picker({ together, world, onDone }: { together: Together; world: WorldRef; onDone: () => void }) {
  const { mates, say } = together;
  const faces = useFaces([...mates.map((m) => m.look), "michael"]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onDone]);
  return (
    <Card mine label={t("Who gets jumped on?")} tone="pink" title={tx("{0} on who?", <Katla key="k" />)} more={<Slab size="s" onClick={onDone}>{t("Never mind")}</Slab>}>
      <ul className="grid max-h-[52dvh] grid-cols-[repeat(auto-fill,minmax(3.8rem,1fr))] gap-x-1 gap-y-2 overflow-y-auto overscroll-contain">
        {[...mates, { id: HAMSTER, name: t("Michael"), shy: false, busy: false }].map(({ id, name, shy, busy }, i) => (
          <li key={id}>
            <button
              type="button"
              disabled={shy || busy}
              onClick={() => {
                say({ kind: "pile", n: [id] });
                if (id === HAMSTER) world.current?.hurry(id); // Michael stays with the board, and you may be downstairs
                onDone();
              }}
              className="flex w-full cursor-pointer flex-col items-center gap-1 outline-none hover:brightness-105 focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Face src={faces[i]} className="size-15" />
              <span className="max-w-full truncate text-headline-semibold" dir="auto">{name}</span>
              {shy || busy ? <span className="text-body-2-regular text-text-secondary">{shy ? t("Not up for it") : t("Busy")}</span> : null}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

const some = (n: number) => (n === 1 ? t("1 kid") : t`${n} kids`);

/** A call for a קטלה: join in, or get away when it is on you. Then what came of it. */
export function PileCall({ together, world, me }: { together: Together; world: WorldRef; me: Look }) {
  const { calls: { pile }, you, name, now } = together;
  const open = useOpen(pile, now);
  const [after, setAfter] = useState<Call>(); // it has just happened
  const old = useEffectEvent((at: number) => now() - at > 5000); // you did something else meanwhile
  useEffect(() => {
    if ((!pile?.begun && !pile?.off) || old(pile.begun?.at ?? pile.at + ASK.pile)) return;
    const [on, away] = [setTimeout(() => setAfter(pile), pile.off ? 0 : 2900), setTimeout(() => setAfter(undefined), pile.off ? 2600 : 8500)];
    return () => {
      clearTimeout(on);
      clearTimeout(away);
    };
  }, [pile]);

  if (after && after.id === pile?.id) {
    const { begun, on, off } = after;
    const n = after.joined.length;
    if (off && ![after.by, ...after.joined].includes(you)) return null;
    const who = <bdi key="who">{name(on)}</bdi>;
    return (
      <p role="status" className="card-in hud on-scene pointer-events-none absolute inset-x-4 bottom-24 text-center text-balance landscape:max-lg:bottom-6 portrait:pointer-coarse:bottom-48">
        <span className="shout shout-md">
        {off ? tx("{0} isn't up for it", who)
          : begun?.out ? (on === you ? t("You slipped away!") : tx("{0} slipped away!", who))
          : on === you ? tx("{0} on you!", some(n)) : tx("{0} on {1}!", some(n), who)}
        </span>
      </p>
    );
  }
  if (!open || !pile) return null;
  if (pile.on === you) return <OnYou key={pile.id} call={pile} together={together} />;
  return <Asked call={pile} together={together} world={world} me={me} />;
}

function Asked({ call, together, world, me }: { call: Call; together: Together; world: WorldRef; me: Look }) {
  const { you, name, now, say, mates } = together;
  const joined = call.joined.includes(you);
  const faces = useFaces(call.joined.map((id) => (id === you ? me : (mates.find((m) => m.id === id)?.look ?? me))));
  const join = () => {
    say({ kind: "in", of: call.id });
    world.current?.hurry(call.on);
  };
  const no = () => say({ kind: "no", of: call.id });
  useKey("KeyJ", (down) => down && !joined && join());
  useKey("KeyN", (down) => down && !joined && no());
  if (call.not.includes(you)) return null;
  return (
    <Card
      label={t("A קטלה")}
      tone="pink"
      title={tx("{0} on {1}!", <Katla key="k" />, <bdi key="who">{name(call.on)}</bdi>)}
      more={
        <span className="flex shrink-0" role="img" aria-label={t`${some(call.joined.length)} in`}>
          {faces.slice(0, 6).map((src, i) => <Face key={call.joined[i]} src={src} className="-ms-1 size-11" />)}
        </span>
      }
      actions={joined ? null : (
        <>
          <Slab tone="tomato" letter="J" onClick={join} className="h-16 grow-2">{t("Jump in")}</Slab>
          <Slab letter="N" onClick={no} className="h-16">{t("Not now")}</Slab>
        </>
      )}
    >
      <Fuse call={call} now={now} />
      {joined ? (
        <p className="text-title-3-medium">{call.by === you ? t("Waiting for the others. Get close, you jump by yourself.") : t("You're in. Get close, you jump by yourself.")}</p>
      ) : (
        <p className="text-title-3-medium">{tx("{0} wants everybody on top.", <bdi key="who">{name(call.by)}</bdi>)}</p>
      )}
    </Card>
  );
}

/** They are coming for you. Who knows the answer gets away. */
function OnYou({ call, together }: { call: Call; together: Together }) {
  const { now, say, tried } = together;
  const quiz = useQuiz("pile", 0.5);
  const [question] = useState<Question>(() => quiz.round(() => {}).next());
  const [picked, setPicked] = useState<number>();
  const pick = (i: number) => {
    if (picked !== undefined || !question.options[i]) return;
    const right = question.options[i].hint === undefined;
    setPicked(i);
    quiz.round(() => {}).tried(question, right);
    tried(right);
  };
  useKey("Digit1", (down) => down && pick(0));
  useKey("Digit2", (down) => down && pick(1));
  useKey("Digit3", (down) => down && pick(2));
  const right = picked !== undefined && question.options[picked].hint === undefined;
  return (
    <Card
      label={t("A קטלה on you")}
      tone="pink"
      title={tx("{0} on you!", <Katla key="k" />)}
      more={<Slab size="s" onClick={() => say({ kind: "no", of: call.id })}>{t("Not now")}</Slab>}
      actions={question.options.map(({ text, hint }, i) => (
        <Answer key={i} n={i + 1} aria-pressed={picked === i} state={picked === undefined ? undefined : hint === undefined ? "right" : "out"} onClick={() => pick(i)}>{text}</Answer>
      ))}
    >
      <p role="status" className="text-title-3-medium">{picked === undefined ? t("Get this right and you slip away.") : right ? t("Right! Watch them land on the floor.") : question.why}</p>
      <Fuse call={call} now={now} />
      <p className={question.ask.length > 34 ? "text-title-2-bold text-balance" : "text-display-4-bold text-balance"}>{question.ask}</p>
    </Card>
  );
}

/** What the card says when somebody calls you. */
const CARDS = {
  race: { label: later("A race"), title: later("{0} wants to race"), about: later("On the old railway, under the school."), yes: later("Race"), tone: "marigold" },
  boss: { label: later("The Boss exam"), title: later("{0} needs you"), about: later("Against the Boss exam, in class."), yes: later("Help"), tone: "white" },
  planes: { label: later("A plane fight"), title: later("{0} wants a plane fight"), about: later("You against them. The right balloon gives you paper balls."), yes: later("Let's play"), tone: "blue" },
  hockey: { label: later("Air hockey"), title: later("{0} wants to play air hockey"), about: later("You against them, and a question after every goal."), yes: later("Let's play"), tone: "sky" },
} as const;

/** Somebody wants you to come: to a race, the Boss exam, or a game for two. */
export function Invited({ together, world }: { together: Together; world: WorldRef }) {
  const { calls: { race, boss, planes, hockey }, you, name, now, say } = together;
  const open = [useOpen(race, now) && race, useOpen(boss, now) && boss, useOpen(planes, now) && planes, useOpen(hockey, now) && hockey];
  const call = open.find((c) => c && c.by !== you && !c.joined.includes(you) && !c.not.includes(you) && c.joined.length < MOST[c.kind]) || undefined;
  const join = () => {
    if (!call) return;
    say({ kind: "in", of: call.id });
    if (call.kind === "race") world.current?.join("rails", call.up ? 0 : 1);
    else if (call.kind !== "pile") world.current?.join(call.kind);
  };
  const no = () => void (call && say({ kind: "no", of: call.id }));
  useKey("KeyJ", (down) => down && join());
  useKey("KeyN", (down) => down && no());
  if (!call || call.kind === "pile") return null;
  const { label, title, about, yes, tone } = CARDS[call.kind];
  return (
    <Card
      label={t(label)}
      tone={tone}
      title={tx(title, <bdi key="who">{name(call.by)}</bdi>)}
      actions={
        <>
          <Slab tone="tomato" letter="J" onClick={join} className="h-16 grow-2">{t(yes)}</Slab>
          <Slab tone="ink" letter="N" onClick={no} className="h-16">{t("Not now")}</Slab>
        </>
      }
    >
      <p className="text-title-3-medium">{t(about)}</p>
      <Fuse call={call} now={now} />
    </Card>
  );
}

/** Who may still come. Also who is busy: they may stand at the same platform, or look at how the last one ended. */
const undecided = (call: Call, mates: Mate[]) => mates.filter((m) => !call.joined.includes(m.id) && !call.not.includes(m.id));

/** For what you call each other to in a panel. Who called it starts it: when everybody has answered, or the time is up. Who leaves the panel before that is out. */
export function useHost(call: Call | undefined, { you, now, say, mates, name }: Together) {
  const mine = Boolean(call && !call.off && call.joined.includes(you));
  const open = useOpen(call, now);
  const lobby = open && mine;
  const all = useEffectEvent(() => {
    if (!call || call.by !== you || !isOpen(call, now())) return;
    const waits = call.joined.length < MOST[call.kind] && undecided(call, mates).length;
    if (!waits || now() > call.at + ASK[call.kind]) say({ kind: "go", of: call.id });
  });
  useEffect(() => {
    const timer = setInterval(() => all(), 400);
    return () => clearInterval(timer);
  }, []);
  const left = useEffectEvent(() => void (lobby && say({ kind: "no", of: call!.id })));
  useEffect(() => () => left(), []);
  /** Who waits for you to join. */
  const other = call && !mine && open && call.joined.length < MOST[call.kind] ? name(call.by) : undefined;
  const [old] = useState(call?.id); // from before you came here
  /** Nobody came. */
  const note = call?.off && call.by === you && call.id !== old && !call.not.includes(you) ? t("Nobody could play just now.") : "";
  return { mine, lobby, other, note };
}

/** Gives a friend the link to this room, and what to say about it. */
export function useInvite() {
  const [note, setNote] = useState("");
  async function invite() {
    const url = `${location.origin}/${location.hash}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ title: "Studyland", url });
      await navigator.clipboard.writeText(url);
      setNote(t("Link copied, send it to a friend"));
    } catch (error) {
      if ((error as Error).name !== "AbortError") setNote(t("Copy the link from the address bar"));
    }
  }
  return { invite, note };
}

/** While friends make up their mind. */
export function Lobby({ world, call, who, together, me }: { world: WorldRef; call: Call; who: number[]; together: Together; me: Me }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  const { you, mates, name, say, now } = together;
  const host = call.by === you;
  const duo = isDuo(call); // starts by itself as soon as somebody comes
  const { tone } = CARDS[call.kind === "pile" ? "race" : call.kind];
  const ready = Boolean(call.begun);
  const faces = useFaces(who.map((id) => (id === you ? me.look : (mates.find((m) => m.id === id)?.look ?? me.look))));
  const thinking = undecided(call, mates).map((m) => m.name);
  useKey("KeyE", (down) => void (down && host && !duo && !ready && say({ kind: "go", of: call.id })));
  return (
    <Sheet
      ref={panel}
      label={duo ? t("Before the game") : call.kind === "race" ? t("Before the race") : t("Before the exam")}
      title={ready ? t("Hold on") : t("Who's in?")}
      tone={tone}
      shape={call.kind === "race" ? "tunnel" : call.kind === "planes" ? "wing" : call.kind === "hockey" ? "rink" : "torn"}
      actions={
        <>
          {host && !duo ? <Slab size="l" tone="tomato" letter="E" disabled={ready} onClick={() => say({ kind: "go", of: call.id })} className="grow-2">{t("Start")}</Slab> : null}
          <Slab size="l" tone="ink" disabled={ready} onClick={() => say({ kind: "no", of: call.id })}>{t("Leave")}</Slab>
        </>
      }
    >
      <ul aria-label={t("Who is in")} className="flex flex-wrap gap-x-1 gap-y-2">
        {who.map((id, i) => (
          <li key={id} className="flex w-18 flex-col items-center gap-1">
            <Face src={faces[i]} className="size-16" />
            <span dir="auto" className="max-w-full truncate text-headline-semibold">{id === you ? t("You") : name(id)}</span>
          </li>
        ))}
      </ul>
      {ready ? null : <Fuse call={call} now={now} />}
      <p role="status" className="text-title-3-medium">{ready ? t("It starts in a moment.") : !host ? t`Waiting for ${name(call.by)} to start.` : thinking.length ? (thinking.length > 1 ? t`${list(thinking)} haven't answered yet.` : t`${thinking[0]} hasn't answered yet.`) : t("Everybody has answered.")}</p>
    </Sheet>
  );
}
