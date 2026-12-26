"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { DirectionProvider } from "@/components/foundations/direction/direction";
import { cx } from "@/utils/cx";
import { isOn, MICHAEL } from "./calls";
import { Controls } from "./controls";
import { ClassSheet } from "./class-sheet";
import { Arrival, Menu, MenuButton, StudyButton } from "./hud";
import { askingBeats, lesson, ourBeats, START } from "./lesson";
import { LessonPanel } from "./lesson-panel";
import { cleanName } from "./meet";
import { MovePicker } from "./moves";
import { isHebrew } from "./questions";
import { FRIENDS, type Look, RIVAL } from "./people";
import { t } from "./say";
import { SettingsSheet, useSettings } from "./settings";
import { Invited, Picker, PileCall, useOpen } from "./together";
import { HandIcon, MicButton, NameTag, Quick, useKey, VoiceBar } from "./ui";
import { useClasses, useClassRoom } from "./use-classes";
import { FOUND, useSaved } from "./laptop/saved";
import { useFriends, useMe } from "./use-friends";
import { useFaces, useRoom } from "./use-room";
import { StopUsing, UsePanel } from "./use-panels";
import type { Friends } from "./friends";
import { useVoice } from "./use-voice";
import { Ringing, VoiceSheet } from "./voice-sheet";
import type { Kind } from "./things";
import type { Area, Ask } from "./world";
import { AskCard } from "./ask";

const LearnPanel = dynamic(() => import("./learn-panel").then((m) => m.LearnPanel), { ssr: false });
const NAMES = 7; // over people's heads at once
const loadBuilding = () => import("./world").then((m) => m.loadWorld());

/** The whole app: the building fills the screen, and everything else floats over it. */
export function Campus({ onExit }: { onExit: () => void }) {
  const settings = useSettings();
  const host = useRef<HTMLDivElement>(null);
  const tags = useRef<(HTMLElement | null)[]>([]);
  const { room: world, status } = useRoom(host, loadBuilding);
  const [me, change] = useMe();
  const [found, setFound] = useSaved(FOUND, false, (v) => v === true); // the secret cat
  const [area, setArea] = useState<Area>("yard");
  const net = useRef<Friends>(null);
  const voice = useVoice(net, world);
  const inside = status === "ready" && Boolean(me.name);
  const here = useFriends(world, inside, me, voice, net);
  const [inLesson, setInLesson] = useState(false);
  const [using, setUsing] = useState<Kind>();
  const [progress, send] = useReducer(lesson, START); // kept here, so standing up doesn't lose it
  useClassRoom(inside);
  const { known, classes, place, study, made, subject } = useClasses();
  const [learning, setLearning] = useState<{ unit?: string }>(); // the study page
  const [arrived, setArrived] = useState(false); // you said what you came to learn
  if (!arrived && known && (made || subject || !classes.length)) setArrived(true); // the room says it, or there was nothing to pick from, and a class that is made later doesn't ask
  const [turn, setTurn] = useState(0); // which lesson of the class
  const lessons = study?.lessons.length ? study.lessons : undefined;
  const asks = subject && subject.topic.id !== "subject:Maths" ? subject.topic : undefined; // our own lesson is maths
  // eslint-disable-next-line react-hooks/exhaustive-deps -- other questions every time, in the language of now
  const asked = useMemo(() => asks && askingBeats(asks), [asks, turn, settings.lang]);
  const beats = lessons ? lessons[turn % lessons.length].beats : (asked ?? ourBeats());
  /** What this lesson is about, to practise. A lesson of your own class can be about more than one part. */
  const about = lessons && lessons.length === study?.course.units.length ? study.course.units[turn % lessons.length].key : undefined;
  useEffect(() => send({ learn: beats }), [beats]);
  const [waves, setWaves] = useState(0);
  const [heaped, setHeaped] = useState(false);
  const [picking, setPicking] = useState(false);
  const [moving, setMoving] = useState(false); // choosing a move
  const moved = useCallback(() => setMoving(false), []);
  const wave = () => {
    setMoving(false);
    setWaves(waves + 1);
    world.current?.wave();
  };
  const picked = useCallback(() => setPicking(false), []);
  const [open, setOpen] = useState<"menu" | "settings">();
  const [talking, setTalking] = useState(false); // choosing who to talk with
  const talk = () => {
    setOpen(undefined);
    setPicking(false);
    setMoving(false);
    setTalking(true);
  };
  if (talking && voice.status === "left") setTalking(false);
  const close = useCallback(() => setOpen(undefined), []);
  const [ask, setAsk] = useState<Ask>(); // something in the room asks you
  const free = inside && !learning && !using && !heaped && !inLesson;
  // One that takes the place of the buttons
  const sheet = !free ? undefined : !arrived && classes.length ? "classes" : open;
  const call = () => {
    if (piling) return;
    setMoving(false);
    setPicking(!picking);
  };
  const piling = useOpen(here.calls.pile, here.now, isOn); // one at a time
  if (piling && picking) setPicking(false); // or you wouldn't see that it is on you
  if (piling && moving) setMoving(false);
  useKey(free && !sheet ? "KeyK" : "", (down) => down && call());
  // In class the computer's friends raise a hand now and then
  const mates = here.mates.map((m) => (inLesson && m.id < 0 && progress.friend === FRIENDS[-m.id - 1].name ? { ...m, hand: true } : m));
  const together = { ...here, mates };
  const [face, rival] = useFaces([me.look, FRIENDS[RIVAL].look]);
  const tagged = [...mates, { number: MICHAEL, name: t("Michael, AI teacher"), muted: false, talking: false }];

  // Who doesn't fit in the room doesn't listen in either
  const full = here.line === "full";
  // The screen of a phone stays on while you talk or watch. A browser lets go of it when you look at something else
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    const keep = async () => {
      if (document.hidden || (lock && !lock.released)) return;
      lock = await navigator.wakeLock?.request("screen").catch(() => undefined); // not with an almost empty battery
      if (gone) void lock?.release();
    };
    let gone = false;
    void keep();
    document.addEventListener("visibilitychange", keep);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", keep);
      void lock?.release();
    };
  }, []);
  const hush = useEffectEvent(() => voice.leave());
  useEffect(() => {
    if (full) hush();
  }, [full]);

  useEffect(() => {
    world.current?.on({ area: setArea, lesson: setInLesson, use: setUsing, heap: setHeaped, ask: setAsk });
  }, [world, status]);
  const coat = useRef<Look["pet"]>("ginger"); // ponytail: of the cat you took off, until you load the page again
  const wearCat = (pet: Look["pet"]) => {
    if (me.look.pet !== "none") coat.current = me.look.pet;
    change((now) => ({ ...now, look: { ...now.look, pet } }));
  };
  const adopt = useEffectEvent(() => {
    setFound(() => true);
    wearCat("ginger");
  });
  useEffect(() => {
    world.current?.secret.know(found);
    world.current?.on({ cat: () => adopt() });
  }, [world, status, found]);

  // What everybody walking past the class sees on its board
  const heading = place?.name ?? asks?.name;
  useEffect(() => {
    if (!inLesson) world.current?.setBoard(heading ? [isHebrew(heading) ? "היום:" : "Today:", heading] : [t("Today:"), t("find x")]);
    world.current?.board.say();
  }, [world, status, heading, inLesson, settings.lang]);

  // The news on TV and the books on the shelves are about what you learn
  const topic = study?.topic ?? subject?.topic;
  useEffect(() => {
    world.current?.tv.teach(topic);
    world.current?.pokes.teach(topic);
  }, [world, status, topic]);

  // Layout effects, so the outfit and labels are right before they are first painted
  useLayoutEffect(() => {
    world.current?.setLook(me.look);
  }, [world, status, me.look]);

  useLayoutEffect(() => {
    const lift: number[] = [];
    return world.current?.onLabels(() => {
      if (!world.current || !host.current) return;
      const width = host.current.clientWidth;
      const wide = tags.current.map((tag) => tag?.offsetWidth ?? 0); // all before the first one moves, or the browser lays out the page for each
      const placed: { x: number; y: number; w: number }[] = [];
      const heads = tags.current.map((tag, i) => (tag ? world.current!.head(i) : undefined));
      // In a crowd only the ones next to you, or you'd see nothing but names
      const near = heads.flatMap((head) => (head?.shown ? [head.far] : [])).sort((a, b) => a - b)[NAMES - 1] ?? Infinity;
      for (const [i, tag] of tags.current.entries()) {
        const head = heads[i];
        if (!tag || !head) continue;
        const shown = head.shown && head.far <= near;
        tag.style.visibility = shown ? "visible" : "hidden";
        if (!shown) continue;
        const w = wide[i];
        const x = Math.max(6, Math.min(width - w - 6, head.x - w / 2));
        const top = Math.max(6, head.y - 24);
        // Slide up over a name this one would cover
        let y = top;
        for (const o of placed)
          if (x < o.x + o.w + 4 && o.x < x + w + 4 && Math.abs(y - o.y) < 26) y = o.y - 26;
        placed.push({ x, y, w });
        lift[i] = (lift[i] ?? 0) * 0.8 + (y - top) * 0.2;
        tag.style.transform = `translate(${x}px,${top + lift[i]}px)`;
      }
    });
  }, [world, status]);

  return (
    <DirectionProvider locale={settings.lang}>
    <main className="bg-campus relative h-dvh overflow-hidden">
      <div
        ref={host}
        role="img"
        inert={Boolean(learning)}
        aria-label={t("A school building with a lounge, a classroom, a yard and a basement with an underground railway. Walk with W, A, S and D or the arrow keys. Space jumps, and E does what the button near you says. Drag to look round.")}
        className="font-display absolute inset-0"
      />

      {inside && learning && !using && !heaped ? (
        <LearnPanel world={world} voice={voice} unit={learning.unit} say={here.say} onDone={() => setLearning(undefined)} />
      ) : inside ? (
        <>
          {sheet ? null : tagged.map(({ number, name, muted, talking }) => (
            <NameTag
              key={number}
              ref={(el) => {
                tags.current[number] = el;
              }}
              name={name}
              muted={muted}
              talking={talking}
            />
          ))}
          {using ? (
            <UsePanel kind={using} world={world} me={me} change={change} faces={[face, rival]} together={together} />
          ) : sheet === "classes" ? (
            <ClassSheet world={world} onDone={() => setArrived(true)} />
          ) : sheet === "menu" ? (
            <Menu world={world} area={area} together={together} voice={voice} onVoice={talk} onSettings={() => setOpen("settings")} onRooms={onExit} onDone={close} />
          ) : sheet ? (
            <SettingsSheet world={world} talking={voice.status !== "left"} onDone={close} />
          ) : (
            <Controls world={world} lesson={inLesson} heaped={heaped}>
              <Quick
                label={t("Moves")}
                letter="Q"
                aria-expanded={moving}
                onClick={() => {
                  if (heaped || moving) return wave();
                  setPicking(false);
                  setMoving(true);
                }}
              >
                <HandIcon waves={waves} />
              </Quick>
              <MicButton voice={voice} />
            </Controls>
          )}

          <header className={cx("hud pointer-events-none absolute inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] flex items-start justify-between gap-3 *:pointer-events-auto", inLesson && !using && "landscape:pe-[min(28rem,max(42%,21rem))]")}>
            <h1 className="sr-only">{t("Recess")}</h1>
            {using ? (
              <StopUsing world={world} voice={voice} />
            ) : inLesson ? (
              <VoiceBar voice={voice} />
            ) : free && !sheet ? (
              <>
                <MenuButton real={here.real} onOpen={() => setOpen("menu")} />
                <div className="flex flex-col items-end gap-1">
                  <StudyButton onOpen={() => setLearning({})} />
                  <VoiceBar voice={voice} party={here.party} onOpen={talk} />
                </div>
              </>
            ) : null}
          </header>

          {!using && inLesson ? (
            <LessonPanel world={world} voice={voice} real={here.real} state={progress} title={place?.name} send={send} onNext={(lessons ? lessons.length > 1 : asked) ? () => setTurn(turn + 1) : undefined} onLearn={() => setLearning({ unit: about })} onLeave={() => world.current?.go("lounge")} onExam={() => world.current?.use("boss")} />
          ) : null}

          {using || inLesson || sheet ? null : moving ? (
            <MovePicker world={world} look={me.look} onCat={found || me.look.pet !== "none" ? () => wearCat(me.look.pet === "none" ? coat.current : "none") : undefined} onWave={wave} onKatla={piling ? undefined : call} onDone={moved} />
          ) : ask ? (
            <AskCard ask={ask} onDone={() => setAsk(undefined)} />
          ) : talking ? (
            <VoiceSheet voice={voice} together={together} onDone={() => setTalking(false)} />
          ) : picking ? (
            <Picker together={together} world={world} onDone={picked} />
          ) : (
            <>
              <PileCall together={together} world={world} me={me.look} />
              {piling ? null : here.rung ? <Ringing voice={voice} together={together} /> : <Invited together={together} world={world} />}
            </>
          )}
        </>
      ) : null}
      <Arrival status={status} name={me.name} onRooms={onExit} onName={(name) => change((now) => ({ ...now, name: cleanName(name) }))} />
    </main>
    </DirectionProvider>
  );
}
