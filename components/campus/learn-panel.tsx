"use client";
// Learning for real, on a page over the whole school: the courses made of your material, practising, your mistakes, and tests with a grade. The rules are in learn.ts.

import { RiCheckLine, RiCloseLine, RiDeleteBin6Line, RiFlagFill, RiFlagLine } from "@remixicon/react";
import { type ReactNode, type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";
import { Switch } from "@/components/base/switch/switch";
import { cx } from "@/utils/cx";
import { AddPage } from "./add-page";
import { QuietButton } from "./laptop/parts";
import {
  type Course, drawRepeat, drawTest, dueMistakes, EACH, ENOUGH, gradeOf, handIn, isRight, type Mark, MINUTES, partsOf, pointsOf, practised, type Probe, standing, type Test, today, tried, type Unit,
} from "./learn";
import type { Word } from "./meet";
import { few, shuffled } from "./questions";
import { later, ltr, spoken, t, tx } from "./say";
import type { Class, Failure, Material } from "./study";
import { Entry, type Frame, Page } from "./study-page";
import { Answer, Face, Slab, useKey } from "./ui";
import { deleteMaterial, isReady, useClasses } from "./use-classes";
import { useDue, useLearned, useTest } from "./use-learned";
import { useFaces } from "./use-room";
import type { Voice } from "./use-voice";
import type { World } from "./world";

/** The class is the one you picked: see useClasses. */
type View = { at: "home" } | { at: "add"; name: string } | { at: "course" } | { at: "unit"; /** Of the unit. */ key: string; practise?: boolean } | { at: "repeat" } | { at: "setup" } | { at: "test" } | { at: "mistakes" };
type Go = (view: View) => void;

export function LearnPanel({ world, voice, unit, say, onDone }: {
  world: RefObject<World | null>;
  voice: Voice;
  /** Starts at practising this one. */
  unit?: string;
  say: (word: Word) => void;
  onDone: () => void;
}) {
  const { place, study, made } = useClasses();
  const [wanted, go] = useState<View>(unit ? { at: "unit", key: unit, practise: true } : { at: made ? "course" : "home" });
  const [test, setTest] = useTest();
  const view: View = !place && ["course", "unit", "repeat", "setup"].includes(wanted.at) ? { at: "home" } : wanted; // somebody deleted it
  useEffect(() => {
    const here = world.current;
    here?.study(true);
    return () => here?.study(false);
  }, [world]);
  const onBack = view.at === "home" ? undefined : () => go(view.at === "unit" || view.at === "setup" ? { at: "course" } : { at: "home" });
  const escape = useEffectEvent(() => (onBack ?? onDone)());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && escape();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  const frame: Frame = { voice, onBack, onClose: onDone };
  const course = study?.course;
  const at = view.at === "unit" && course ? course.units.findIndex((u) => u.key === view.key) : -1;
  return (
    <section aria-label={t("Study")} className={cx("hud absolute inset-0 z-10 flex justify-center", view.at === "test" && test && !test.done ? "bg-(--ink)" : "bg-(--green)")}>
      {view.at === "add" ? (
        <AddPage frame={frame} name={view.name} say={say} onDone={() => go({ at: "course" })} />
      ) : view.at === "mistakes" ? (
        <Mistakes frame={frame} onDone={() => go({ at: "home" })} />
      ) : view.at === "test" && test ? (
        test.done ? <Marked frame={frame} test={test} go={go} /> : <Sitting frame={frame} test={test} change={setTest} />
      ) : view.at === "setup" && course ? (
        <Setup frame={frame} course={course} onStart={(made) => { setTest(() => made); go({ at: "test" }); }} />
      ) : view.at === "repeat" && course ? (
        <Repeat frame={frame} course={course} go={go} />
      ) : view.at === "unit" && course && at >= 0 ? (
        <UnitPage key={view.key} frame={frame} course={course} unit={at} practise={view.practise} go={go} />
      ) : place && view.at !== "home" ? (
        <CoursePage frame={frame} place={place} course={course} say={say} go={go} />
      ) : (
        <Home frame={frame} go={go} />
      )}
    </section>
  );
}

/* ---------- your classes ---------- */

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="flex max-w-2xl flex-col">
    <h3 className="text-headline-semibold text-text-secondary">{title}</h3>
    <ul className="flex flex-col">{children}</ul>
  </section>
);
const AddWords = () => tx("+ Add {0}", <bdi key="it" lang="he">חומר</bdi>);

function Home({ frame, go }: { frame: Frame; go: Go }) {
  const [learned] = useLearned();
  const [test] = useTest();
  const due = useDue();
  const { on, known, classes, made, choose } = useClasses();
  const [michael] = useFaces(HIM);
  const open = (id: string, view: View = { at: "course" }) => {
    choose({ id });
    go(view);
  };
  const noteOn = ({ materials }: Class) => {
    const done = Object.entries(learned.units).filter(([key, mark]) => mark.box > 1 && materials.some((m) => key.startsWith(`${m.id}/`))).length;
    return materials.some((m) => m.state === "making") ? t("Being written") : done ? t`${done} done` : materials.some(isReady) ? t("New") : t("Didn't work");
  };
  const running = test && !test.done;
  const back = due.units.filter(({ place }) => place === due.units[0].place);
  const add = <Slab tone={classes.length || running ? "white" : "tomato"} disabled={!on} onClick={() => go({ at: "add", name: made ?? "" })}><AddWords /></Slab>;
  if (known && !classes.length && !running && !due.mistakes) {
    return (
      <Page frame={frame} title={t("Study")} actions={add}>
        <p className="max-w-prose text-title-2-medium"><Face src={michael} className="float-start me-4 size-20" />{t("Add what you have to learn: a PDF, a Word file or photos of your notebook. Claude makes a course of it, with explanations, practice and a test.")}</p>
        {on ? null : <p className="max-w-prose text-headline-regular">{t("Adding your own material isn't switched on here yet.")}</p>}
      </Page>
    );
  }
  return (
    <Page
      frame={frame}
      title={t("Study")}
      actions={
        <>
          {add}
          {running ? <Slab tone="tomato" onClick={() => go({ at: "test" })}>{t("Go on with your test")}</Slab> : null}
        </>
      }
    >
      {due.mistakes || due.units.length ? (
        <Part title={t("For today")}>
          {due.mistakes ? <Entry name={t("Your mistakes, once more")} note={due.mistakes} onPick={() => go({ at: "mistakes" })} /> : null}
          {back.length ? <Entry name={t`Repeat ${back[0].place.name}`} note={back.length} onPick={() => open(back[0].place.id, back.length > 1 ? { at: "repeat" } : { at: "unit", key: back[0].key, practise: true })} /> : null}
        </Part>
      ) : null}
      <Part title={t("Your classes")}>
        {classes.map((c) => <Entry key={c.id} name={c.name} note={noteOn(c)} onPick={() => open(c.id)} />)}
      </Part>
      {learned.grades.length ? (
        <Part title={t("Your grades")}>
          {learned.grades.slice(-3).reverse().map(({ course, name, right, of, at }) => (
            <li key={at} className="flex min-h-11 items-center gap-2">
              {test?.done && at === learned.grades.at(-1)!.at ? (
                <button type="button" onClick={() => go({ at: "test" })} className="cursor-pointer text-title-3-semibold underline outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring">{name}</button>
              ) : <span key={course} className="text-title-3-semibold">{name}</span>}
              <span className="ms-auto text-title-3-bold">{gradeOf(right, of)}</span>
              <span className="min-w-16 text-body-medium text-text-secondary">{new Date(at).toLocaleDateString(spoken(), { day: "numeric", month: "short" })}</span>
            </li>
          ))}
        </Part>
      ) : null}
    </Page>
  );
}

/* ---------- a course ---------- */

function whenBack(due: number) {
  const days = due - today();
  return days < 1 ? t("Repeat it today") : days === 1 ? t("Back tomorrow") : t`Back in ${days} days`;
}
const noteOf = (mark?: Mark) => (!mark ? "" : mark.box === 1 ? t("Not there yet") : whenBack(mark.due));

const FAILED: Record<Failure, string> = {
  long: later("Too long to read at once. Add one chapter at a time."),
  empty: later("Found nothing to learn in here."),
  refused: later("Claude didn't want to make a course of this."),
  key: later("Claude can't be reached from here: whoever runs this server has to check the API key and its credit."),
  broken: later("Something went wrong while making the course. Try again."),
};

/** `course` is there as soon as something of the class is ready. */
function CoursePage({ frame, place, course, say, go }: { frame: Frame; place: Class; course?: Course; say: (word: Word) => void; go: Go }) {
  const { only, choose } = useClasses();
  const [learned] = useLearned();
  const units = course?.units ?? [];
  const ready = place.materials.filter(isReady);
  const open = (unit: Unit) => go({ at: "unit", key: unit.key, practise: learned.units[unit.key]?.box > 1 });
  const fresh = units.find((u) => !(learned.units[u.key]?.box > 1));
  const back = fresh ? [] : units.filter((u) => learned.units[u.key].due <= today());
  const next = fresh ?? back[0];
  const chapter = (id: string | undefined, name: string) => <Slab key={id ?? ""} size="s" aria-pressed={only?.id === id} tone={only?.id === id ? "marigold" : "white"} onClick={() => choose({ id: place.id, material: id })} className="max-w-full">{name}</Slab>;
  return (
    <Page
      frame={frame}
      title={place.name}
      actions={
        course ? (
          <>
            <Slab tone={next ? "white" : "tomato"} onClick={() => go({ at: "setup" })}>{t("Test")}</Slab>
            {next ? <Slab tone="tomato" onClick={() => (back.length > 1 ? go({ at: "repeat" }) : open(next))}>{units.some((u) => learned.units[u.key]) ? t("Go on") : t("Start")}</Slab> : null}
          </>
        ) : null
      }
    >
      {place.materials.filter((m) => m.state !== "ready").map(({ id, title, state, failure, made }) => (
        <p key={id} role="status" className="max-w-prose text-title-3-medium">
          {state === "failed" ? `${title}: ${t(FAILED[failure ?? "broken"])}` : `${t("Claude is making a course of your material.")} ${made ? t`${made[0]} of ${made[1]} parts are written.` : t("It takes a few minutes, and you can play meanwhile.")}`}
        </p>
      ))}
      {ready.length > 1 ? <div role="group" aria-label={t("Which material?")} className="flex flex-wrap gap-1.5">{chapter(undefined, t("All"))}{ready.map((m) => chapter(m.id, m.title))}</div> : null}
      {course ? (
        <ol className="flex max-w-2xl flex-col">
          {units.map((unit, i) => <Entry key={unit.key} name={`${i + 1}. ${unit.title}`} done={learned.units[unit.key]?.box > 1} note={noteOf(learned.units[unit.key])} onPick={() => open(unit)} />)}
        </ol>
      ) : ready.length ? <p role="status" className="text-title-3-medium">{t("Opening the book")}</p> : null}
      <details className="max-w-2xl">
        <summary className="min-h-11 cursor-pointer content-center text-headline-medium">{t("Your material")}</summary>
        <ul className="flex flex-col">{place.materials.map((m) => <Row key={m.id} material={m} say={say} />)}</ul>
        <Slab size="s" onClick={() => go({ at: "add", name: place.name })} className="my-2"><AddWords /></Slab>
        <p className="max-w-prose text-body-regular text-text-secondary">{t("Claude, an AI, writes the course. It can get things wrong: if an answer looks off, check your book.")}</p>
      </details>
    </Page>
  );
}

function Row({ material: { id, title, state }, say }: { material: Material; say: (word: Word) => void }) {
  const [sure, setSure] = useState(false);
  return (
    <li className="flex min-h-12 items-center gap-1.5">
      <span className="min-w-0 flex-1 truncate text-headline-regular">{sure ? t("Delete it for everybody?") : title}</span>
      {sure ? (
        <>
          <Slab size="s" onClick={() => setSure(false)}>{t("Keep")}</Slab>
          <Slab size="s" tone="tomato" onClick={() => void deleteMaterial(id).then(() => say({ kind: "class" }))}>{t("Delete")}</Slab>
        </>
      ) : state === "making" ? null : <QuietButton icon={RiDeleteBin6Line} label={t`Delete ${title}`} onClick={() => setSure(true)} className="shrink-0 rounded-none text-text-primary" />}
    </li>
  );
}

/* ---------- one unit: first the idea, then an example, then you ---------- */

const HIM = ["michael" as const];

const show = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });
/** What there is to read. `shown` says how much of it, line by line. */
function Idea({ unit: { say, example }, shown }: { unit: Unit; shown: number }) {
  const [michael] = useFaces(HIM);
  const at = (i: number) => (i === shown - 1 ? show : undefined); // the newest
  const lines = Math.min(shown, say.length);
  const steps = shown - say.length - 1; // the first is only what is asked
  return (
    <>
      <div className="flex max-w-prose flex-col gap-3" aria-live="polite">
        {say.slice(0, lines).map((line, i) => <p key={line} ref={at(i)} className={cx("scroll-my-4 text-title-3-medium lg:text-title-2-medium", i < shown - 1 && "text-text-secondary")}>{i ? null : <Face src={michael} className="float-start me-3 size-14 lg:size-20" />}{line}</p>)}
      </div>
      {example && shown > say.length ? (
        <section aria-label={t("Worked example")} className="flex flex-col gap-3" aria-live="polite">
          <h3 className="shout shout-sm">{t("Worked example")}</h3>
          <p ref={at(say.length)} className="max-w-prose text-title-3-semibold whitespace-pre-line lg:text-title-2-semibold">{example.ask}</p>
          <ol className="flex flex-col">
            {example.steps.slice(0, steps).map(({ say: what, board }, i) => (
              <li key={what} ref={at(say.length + 1 + i)} className="grid grid-cols-[1.5rem_1fr] items-center gap-x-3 gap-y-1 border-t-2 border-separator-border py-2.5 sm:grid-cols-[1.5rem_1fr_minmax(10rem,38%)]">
                <span className="text-title-3-bold self-start">{i + 1}</span>
                <span className="text-headline-regular self-start">{what}</span>
                {board ? <span className="bg-(--green) px-3 py-2 text-title-3-semibold text-(--white) max-sm:col-start-2 max-sm:justify-self-start">{board}</span> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  );
}

function UnitPage({ frame, course, unit, practise, go }: { frame: Frame; course: Course; unit: number; practise?: boolean; go: Go }) {
  const { title, say, example } = course.units[unit];
  const all = say.length + (example ? 1 + example.steps.length : 0);
  const [shown, setShown] = useState(1);
  const [ready, setReady] = useState(Boolean(practise) || !say.length);
  const on = () => (shown < all ? setShown(shown + 1) : setReady(true));
  useKey("KeyE", (down) => void (down && !ready && on()));
  if (ready) return <Practise frame={frame} course={course} unit={unit} go={go} />;
  return (
    <Page
      frame={frame}
      title={title}
      actions={
        <>
          {shown < all ? <Slab onClick={() => setReady(true)}>{t("Skip")}</Slab> : null}
          <Slab tone="tomato" letter="E" onClick={on}>{shown === all ? t("Now you") : shown > say.length ? t`Show step ${shown - say.length}` : t("Go on")}</Slab>
        </>
      }
    >
      <Idea unit={course.units[unit]} shown={shown} />
    </Page>
  );
}

/* ---------- practising ---------- */

const letters = () => (spoken() === "he" ? "אבגד" : "ABCD");
/** What is asked, and the answers with their letters. The keys 1 to 4 pick one too. */
function Choices({ probe, n, beside, stateOf, disabled, onPick }: { probe: Probe; /** Its number in a test. */ n?: number; /** The answers next to the question on a phone held sideways, so what is said about them fits under it. */ beside?: boolean; stateOf: (i: number) => "mine" | "right" | "out" | undefined; disabled?: (i: number) => boolean; onPick: (i: number) => void }) {
  const pick = useEffectEvent((i: number) => void (i in probe.options && !disabled?.(i) && onPick(i)));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => void (/^[1-4]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && pick(Number(e.key) - 1));
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  const long = probe.options.some((o) => o.text.length > 34);
  return (
    <>
      <p className="max-w-prose text-title-2-semibold whitespace-pre-line lg:text-title-1-semibold">{n ? `${n}. ` : ""}{probe.ask}</p>
      <div role="group" aria-label={t("Answers")} className={cx("grid content-start gap-1", beside && "landscape:max-lg:col-start-2 landscape:max-lg:row-span-2 landscape:max-lg:row-start-1", !long && (beside ? "sm:portrait:grid-cols-2 lg:grid-cols-2" : "sm:grid-cols-2"))}>
        {probe.options.map(({ text }, i) => (
          <Answer key={i} aria-keyshortcuts={`${i + 1}`} aria-pressed={stateOf(i) === "mine"} state={stateOf(i)} disabled={disabled?.(i)} onClick={() => onPick(i)} className={cx("justify-start gap-3 text-start text-title-3-medium max-sm:text-title-3-medium", beside && "landscape:max-lg:min-h-12 landscape:max-lg:py-1")}>
            <span className="flex items-center gap-3">
              <span aria-hidden className={cx("shout grid size-8 shrink-0 place-items-center rounded-full border-2 border-current text-2xl", stateOf(i) === "mine" && "border-(--ink) bg-(--ink) text-(--white)")}>{letters()[i]}</span>
              <span>{text}</span>
            </span>
          </Answer>
        ))}
      </div>
    </>
  );
}

/** One question to learn from: a wrong answer says what went wrong and you get a second try. Only the first counts. */
function Drill({ frame, title, probe, top, unit, onTried, onGo }: { frame: Frame; title: string; probe: Probe; top: ReactNode; /** To read the idea again, but only once you tried: looking it up first teaches less. */ unit?: Unit; onTried: (right: boolean) => void; onGo: () => void }) {
  const [state, setState] = useState<{ probe: Probe; picked: number[] }>({ probe, picked: [] });
  const [peek, setPeek] = useState(false);
  const picked = state.probe === probe ? state.picked : [];
  const right = probe.options.findIndex((o) => o.hint === undefined);
  const solved = picked.includes(right);
  const over = solved || picked.length > 1;
  const hint = picked.map((i) => probe.options[i].hint).findLast(Boolean);
  const said = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (picked.length) said.current?.scrollIntoView({ block: "nearest" });
  }, [picked.length]);
  useKey("KeyE", (down) => void (down && over && !peek && onGo()));
  const hasIdea = Boolean(unit?.say.length);
  return (
    <Page
      frame={frame}
      title={title}
      top={top}
      actions={
        peek ? <Slab tone="tomato" onClick={() => setPeek(false)}>{t("Back to the question")}</Slab> : (
          <>
            {hasIdea && picked.length ? <Slab onClick={() => setPeek(true)}>{t("The idea again")}</Slab> : null}
            <Slab tone="tomato" letter="E" disabled={!over} onClick={onGo}>{t("Go on")}</Slab>
          </>
        )
      }
    >
      {peek ? <Idea unit={unit!} shown={99} /> : (
        <div className="flex flex-col gap-5 landscape:max-lg:grid landscape:max-lg:grid-cols-2 landscape:max-lg:grid-rows-[auto_1fr]">
          <Choices
            beside
            probe={probe}
            stateOf={(i) => (over && i === right ? "right" : picked.includes(i) ? "out" : undefined)}
            disabled={(i) => over || picked.includes(i)}
            onPick={(i) => {
              if (!picked.length) onTried(i === right);
              setState({ probe, picked: [...picked, i] });
            }}
          />
          <div ref={said} aria-live="assertive" className="flex max-w-prose scroll-my-4 flex-col gap-2 self-start">
            {hint && !(solved && picked.length === 1) ? <p className="text-headline-medium">{hint}</p> : null}
            {over ? (
              <>
                <p className="text-title-3-bold text-state-success-text">{picked[0] === right ? t("Right.") : solved ? t("Right, the second time.") : t`The answer: ${probe.options[right].text}`}</p>
                <p className="text-headline-regular whitespace-pre-line">{probe.why}</p>
              </>
            ) : picked.length ? <p className="text-headline-semibold">{t("Try once more.")}</p> : null}
          </div>
        </div>
      )}
    </Page>
  );
}

/** Your last five, first tries only. */
function Tries({ tries }: { tries: boolean[] }) {
  const last = tries.slice(-ENOUGH.last);
  return (
    <span role="img" aria-label={t`${last.filter(Boolean).length} of the last ${ENOUGH.last} right. You need ${ENOUGH.right}.`} className="flex gap-1 pe-2">
      {Array.from({ length: ENOUGH.last }, (_, i) => (
        <span key={i} className={cx("grid size-5 place-items-center border-2 border-(--ink)", last[i] && "border-(--green) bg-(--green) text-(--white)")}>
          {last[i] ? <RiCheckLine aria-hidden className="size-4" /> : last[i] === false ? <RiCloseLine aria-hidden className="size-4" /> : null}
        </span>
      ))}
    </span>
  );
}

function Practise({ frame, go, ...now }: { frame: Frame; course: Course; unit: number; go: Go }) {
  const [{ course, unit }] = useState(now); // a friend can add or delete something in the middle of it
  const [learned, save] = useLearned();
  const [tries, setTries] = useState<boolean[]>([]);
  const [probe, setProbe] = useState(() => course.ask(unit, 1));
  const [had, setHad] = useState([probe.id]);
  const [ended, setEnded] = useState(false);
  const here = course.units[unit];
  const passed = standing(tries) === "passed";
  const next = course.units[unit + 1];

  function on() {
    if (standing(tries) !== "going") return setEnded(true);
    const level = tries.reduce((at, right) => Math.max(1, Math.min(3, at + (right ? 0.7 : -0.7))), 1);
    let fresh = course.ask(unit, level);
    for (let i = 0; i < 12 && had.includes(fresh.id); i++) fresh = course.ask(unit, level);
    setProbe({ ...fresh }); // another object, also when it is the same one again
    setHad([...had, fresh.id]);
  }
  if (!ended) {
    return (
      <Drill
        frame={frame} title={here.title} probe={probe} unit={here} top={<Tries tries={tries} />} onGo={on}
        onTried={(right) => {
          const all = [...tries, right];
          const how = standing(all);
          setTries(all);
          save((was) => {
            const after = tried(was, probe, right, today());
            return how === "going" ? after : practised(after, here.key, how === "passed", today()); // now, and not on the next button: they may close it
          });
        }}
      />
    );
  }
  const good = tries.filter(Boolean).length;
  const again = () => {
    setTries([]);
    setEnded(false);
    setProbe({ ...course.ask(unit, 1) });
  };
  return (
    <Page
      frame={frame}
      title={here.title}
      actions={
        <>
          <Slab onClick={() => go({ at: "course" })}>{t("Done")}</Slab>
          {!passed ? <Slab tone="tomato" onClick={again}>{t("Practise again")}</Slab>
            : next ? <Slab tone="tomato" onClick={() => go({ at: "unit", key: next.key })}>{t("Next part")}</Slab>
            : <Slab tone="tomato" onClick={() => go({ at: "setup" })}>{t("Take the test")}</Slab>}
        </>
      }
    >
      <p className="shout shout-lg text-accent-500">{passed ? t("You can do it") : t("Not yet")}</p>
      <p className="max-w-prose text-title-3-medium">
        {t`You got ${good} of ${tries.length} right the first time.`} {passed ? `${whenBack(learned.units[here.key]?.due ?? today())}.` : t("Read the idea once more, or sleep on it. That helps more than going on now.")}
      </p>
      {good < tries.length ? <p className="max-w-prose text-headline-regular">{t("What you missed is in your mistakes until you got it right on two days.")}</p> : null}
    </Page>
  );
}

/** What is back in this class, all parts mixed. */
function Repeat({ frame, go, ...now }: { frame: Frame; course: Course; go: Go }) {
  const [course] = useState(now.course); // a friend can delete some of it meanwhile
  const [learned, save] = useLearned();
  const { units } = useDue();
  const [line] = useState(() => drawRepeat(course, units.map((u) => u.key)));
  const [tries, setTries] = useState<boolean[]>([]);
  const [at, setAt] = useState(0);
  const probe = line[at];
  const goodIn = (unit: number, all: boolean[]) => all.filter((right, i) => right && line[i].unit === unit).length;
  if (probe) {
    return (
      <Drill
        frame={frame} title={t`Repeat ${course.name}`} probe={probe} unit={course.units[probe.unit]} onGo={() => setAt(at + 1)}
        top={<p className="text-headline-semibold">{t`Question ${at + 1} of ${line.length}`}</p>}
        onTried={(right) => {
          const all = [...tries, right];
          setTries(all);
          const last = !line.slice(at + 1).some((p) => p.unit === probe.unit);
          save((was) => {
            const after = tried(was, probe, right, today());
            return last ? practised(after, course.units[probe.unit].key, goodIn(probe.unit, all) >= EACH.right, today()) : after;
          });
        }}
      />
    );
  }
  return (
    <Page frame={frame} title={t`Repeat ${course.name}`} actions={<Slab tone="tomato" onClick={() => go({ at: "course" })}>{t("Done")}</Slab>}>
      <p className="max-w-prose text-title-3-medium">{line.length ? t`You got ${tries.filter(Boolean).length} of ${line.length} right the first time.` : t("Nothing here")}</p>
      <ul className="flex max-w-2xl flex-col">
        {[...new Set(line.map((p) => p.unit))].map((unit) => {
          const { key, title } = course.units[unit];
          return <Entry key={key} name={title} done={goodIn(unit, tries) >= EACH.right} note={noteOf(learned.units[key])} onPick={() => go({ at: "unit", key })} />;
        })}
      </ul>
    </Page>
  );
}

function Mistakes({ frame, onDone }: { frame: Frame; onDone: () => void }) {
  const [learned, save] = useLearned();
  const [line] = useState(() => shuffled(dueMistakes(learned, today())).slice(0, 20).map((m) => ({ ...m, probe: { ...m.probe, options: shuffled(m.probe.options) } })));
  const [at, setAt] = useState(0);
  const [good, setGood] = useState(0);
  const now = line[at];
  if (now) {
    return (
      <Drill
        frame={frame} title={t("My mistakes")} probe={now.probe} onGo={() => setAt(at + 1)}
        top={<p className="text-headline-semibold">{t`Question ${at + 1} of ${line.length}`}</p>}
        onTried={(right) => {
          if (right) setGood(good + 1);
          save((was) => tried(was, now.probe, right, today()));
        }}
      />
    );
  }
  return (
    <Page frame={frame} title={t("My mistakes")} actions={<Slab tone="tomato" onClick={onDone}>{t("Done")}</Slab>}>
      <p className="shout shout-lg text-accent-500">{line.length ? t`${good} of ${line.length} right` : t("Nothing here")}</p>
      <p className="max-w-prose text-title-3-medium">{line.length ? t("What was right comes back once more tomorrow, and then it's gone. The rest stays.") : t("What you get wrong while practising, in a test or in a game waits here for you.")}</p>
    </Page>
  );
}

/* ---------- the test ---------- */

const LENGTHS = [10, 20, 30];
const startNow = (test: Test, timed: boolean): Test => ({ ...test, ends: timed ? Date.now() + test.questions.length * MINUTES * 60_000 : undefined });

function Setup({ frame, course, onStart }: { frame: Frame; course: Course; onStart: (test: Test) => void }) {
  const [many, setMany] = useState(LENGTHS[0]);
  const [timed, setTimed] = useState(true);
  const real = Math.min(many, course.count);
  return (
    <Page frame={frame} title={t`Test: ${course.name}`} actions={<Slab tone="tomato" onClick={() => onStart(startNow(drawTest(course, many), timed))}>{t("Start")}</Slab>}>
      <div role="group" aria-label={t("How many questions?")} className="flex flex-col gap-2">
        <h3 className="text-title-3-semibold">{t("How many questions?")}</h3>
        <div className="flex gap-1.5">
          {LENGTHS.map((length) => <Slab key={length} aria-pressed={many === length} tone={many === length ? "marigold" : "white"} onClick={() => setMany(length)} className="min-w-16">{length}</Slab>)}
        </div>
        {course.count < many ? <p className="text-body-regular text-text-secondary">{t`There are only ${course.count} questions about this yet.`}</p> : null}
      </div>
      <Switch size="lg" className="min-h-11 gap-4 self-start" isSelected={timed} onChange={setTimed}>{timed ? t`With a clock: ${Math.round(real * MINUTES)} minutes` : t("Without a clock")}</Switch>
      <p className="max-w-prose text-body-regular text-text-secondary">{t("Four answers each, one is right. You get your grade and the reasons when you hand it in.")}</p>
    </Page>
  );
}

/** How long is left. It hands in by itself when that is over. */
function Clock({ ends, onOut }: { ends: number; onOut: () => void }) {
  const [left, setLeft] = useState(() => ends - Date.now());
  const out = useEffectEvent(onOut);
  useEffect(() => {
    const tick = () => {
      setLeft(ends - Date.now());
      if (Date.now() >= ends) out();
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [ends]);
  const seconds = Math.max(0, Math.ceil(left / 1000));
  return <span role="timer" aria-label={t("Time left")} className={cx("shrink-0 px-2 text-title-3-semibold tabular-nums", seconds < 60 && "text-text-error-primary")}>{ltr(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`)}</span>;
}

/** While you sit it: nobody says whether you are right. */
function Sitting({ frame, test, change }: { frame: Frame; test: Test; change: (to: (now: Test | null) => Test | null) => void }) {
  const [, save] = useLearned();
  const [at, setAt] = useState(() => Math.max(0, test.picks.indexOf(null)));
  const [sure, setSure] = useState(false);
  const { questions, picks, marked } = test;
  const last = at === questions.length - 1;
  const empty = picks.filter((p) => p === null).length;
  const set = (to: Partial<Test>) => change((now) => now && { ...now, ...to });
  function finish() {
    if (test.done) return;
    save((now) => handIn(now, test, Date.now()));
    set({ done: true });
  }
  const move = (to: number) => {
    setSure(false);
    setAt(to);
  };
  const on = () => (last ? (empty || marked.length ? setSure(true) : finish()) : move(at + 1));
  useKey("KeyE", (down) => void (down && !sure && on()));
  const flagged = marked.includes(at);
  return (
    <Page
      frame={frame}
      title={test.name}
      top={test.ends ? <Clock ends={test.ends} onOut={finish} /> : null}
      actions={
        sure ? (
          <>
            <Slab tone="tomato" onClick={finish}>{t("Hand it in")}</Slab>
            <Slab onClick={() => move(empty ? picks.indexOf(null) : (marked[0] ?? 0))}>{t("Not yet")}</Slab>
          </>
        ) : (
          <>
            <Slab disabled={!at} onClick={() => move(at - 1)}>{t("Back")}</Slab>
            <Slab tone="tomato" letter="E" onClick={on}>{last ? t("Hand it in") : t("Next")}</Slab>
          </>
        )
      }
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-8">
        {/* The answer sheet: also the way to another question */}
        <div className="flex shrink-0 flex-col items-end gap-2.5 sm:order-2">
        <nav aria-label={t("Answer sheet")} className="grid w-full grid-cols-10 gap-1 sm:grid-cols-5">
          {questions.map((q, i) => (
            <button
              key={q.id}
              type="button"
              aria-current={i === at || undefined}
              aria-label={`${t`Question ${i + 1}`}, ${picks[i] === null ? t("empty") : letters()[picks[i]]}${marked.includes(i) ? `, ${t("to look at again")}` : ""}`}
              onClick={() => move(i)}
              className={cx("relative grid h-11 min-w-0 cursor-pointer place-items-center border-2 text-headline-semibold outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring sm:w-11", picks[i] === null ? "border-border-button-default" : "border-(--ink) bg-(--ink) text-(--white)", i === at && "shadow-[0_0_0_3px_var(--tomato)]")}
            >
              {i + 1}
              {marked.includes(i) ? <RiFlagFill aria-hidden className="absolute -end-1 -top-1.5 size-4.5 text-accent-500" /> : null}
            </button>
          ))}
        </nav>
        <Slab size="s" aria-pressed={flagged} trailingIcon={flagged ? RiFlagFill : RiFlagLine} onClick={() => set({ marked: flagged ? marked.filter((m) => m !== at) : [...marked, at] })} className={cx("gap-1.5", sure && "invisible")}>{t("Look again")}</Slab>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {sure ? (
            <p role="alert" className="max-w-prose text-title-2-semibold">
              {empty ? (empty === 1 ? t("One question is still empty.") : t`${empty} questions are still empty.`) : t("You wanted to look at some again.")} {t("Hand it in anyway?")}
            </p>
          ) : (
              <Choices key={at} n={at + 1} probe={questions[at]} stateOf={(i) => (picks[at] === i ? "mine" : undefined)} onPick={(i) => set({ picks: picks.map((p, q) => (q !== at ? p : p === i ? null : i)) })} />
          )}
        </div>
      </div>
    </Page>
  );
}

/** Handed in: the grade as a teacher writes it, what went how, and every question with its reason. */
function Marked({ frame, test, go }: { frame: Frame; test: Test; go: Go }) {
  const points = pointsOf(test);
  const of = test.questions.length;
  const grade = gradeOf(points, of);
  const [all, setAll] = useState(points === of);
  const due = useDue();
  const { classes, place, choose } = useClasses();
  const parts = partsOf(test);
  return (
    <Page
      frame={frame}
      title={test.name}
      actions={
        <>
          {classes.some((c) => c.id === test.about) ? (
            <Slab tone={due.mistakes ? "white" : "tomato"} onClick={() => {
              if (place?.id !== test.about) choose({ id: test.about });
              go({ at: "setup" });
            }}>{t("Another test")}</Slab>
          ) : null}
          {due.mistakes ? <Slab tone="tomato" onClick={() => go({ at: "mistakes" })}>{t("Practise my mistakes")}</Slab> : null}
        </>
      }
    >
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-10">
        <div className="flex items-center gap-5">
          <p role="img" aria-label={t`Your grade: ${grade}`} className="relative grid h-32 w-44 shrink-0 place-items-center">
            <svg viewBox="0 0 176 128" aria-hidden className="absolute inset-0 fill-none stroke-(--tomato)" strokeWidth={5} strokeLinecap="round"><path d="M112 12C60 -2 8 24 9 66C10 104 58 122 98 118C142 114 172 88 167 58C162 26 116 6 62 18" /></svg>
            <span aria-hidden className="shout text-[5.5rem] text-(--tomato)">{grade}</span>
          </p>
          <p className="text-title-3-medium">{t`${points} of ${of} right`}</p>
        </div>
        {parts.length > 1 ? (
          <ul aria-label={t("How each part went")} className="flex min-w-0 flex-1 flex-col gap-2">
            {parts.map(({ name, right, of: many }) => (
              <li key={name} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
                <span className="text-headline-medium">{name}</span>
                <span className="text-body-medium">{t`${right} of ${many} right`}</span>
                <span aria-hidden className="col-span-2 h-2 bg-background-tertiary-default"><span style={{ width: `${(100 * right) / many}%` }} className={cx("block h-full", right / many < 0.6 ? "bg-(--tomato)" : "bg-(--green)")} /></span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {points < of ? (
        <div role="group" aria-label={t("Which ones to show")} className="flex gap-1.5">
          <Slab size="s" aria-pressed={!all} tone={all ? "white" : "marigold"} onClick={() => setAll(false)}>{t("Only the wrong ones")}</Slab>
          <Slab size="s" aria-pressed={all} tone={all ? "marigold" : "white"} onClick={() => setAll(true)}>{t("All")}</Slab>
        </div>
      ) : null}
      <ol className="flex flex-col gap-5">
        {test.questions.map((q, i) => {
          const good = isRight(test, i);
          const mine = test.picks[i] === null ? undefined : q.options[test.picks[i]];
          if (good && !all) return null;
          return (
            <li key={q.id} className="flex max-w-prose flex-col gap-1.5 border-t-2 border-(--ink) pt-3">
              <p className="text-title-3-semibold whitespace-pre-line">{i + 1}. {q.ask}</p>
              {good ? null : <p className="text-headline-regular"><span className="text-text-error-primary">{mine ? <s>{mine.text}</s> : t("You left it empty.")}</span> {mine?.hint}</p>}
              <p className="flex items-center gap-1.5 text-headline-semibold text-state-success-text"><RiCheckLine aria-hidden className="size-5 shrink-0" />{few(q, 1).options[0].text}</p>
              <p className="text-headline-regular whitespace-pre-line">{q.why}</p>
            </li>
          );
        })}
      </ol>
    </Page>
  );
}
