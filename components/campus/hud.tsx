"use client";
// What is on the screen while you walk around: a menu and the way to learning. Everything else is in the menu.

import { RiCloseLine, RiHand, RiMenuLine } from "@remixicon/react";
import { type FormEvent, type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/utils/cx";
import { BASEMENT, HALL, HOUSE, PLATFORMS, wallSolids } from "./plan";
import { FULL } from "./meet";
import { MICHAEL } from "./calls";
import { Field } from "./laptop/parts";
import { later, t } from "./say";
import { OtherLanguage, useSettings } from "./settings";
import { Face, Slab, TalkingBars, VoiceBar } from "./ui";
import { useClasses } from "./use-classes";
import { useDue } from "./use-learned";
import type { Together } from "./use-friends";
import { type RoomStatus, useFaces } from "./use-room";
import type { Voice } from "./use-voice";
import type { Solid, Spot2 } from "./walk";
import type { Area, World } from "./world";

/** What the floor plan shows, in metres: the building and the yard behind it, and in front of it a strip for the basement. */
const SHEET = { x: HOUSE.x0 - 0.7, z: -25.7, w: 30.4, h: 37.3 };
const FRONT = 6.2;
const DEEP = SHEET.z + SHEET.h - FRONT;
/** Where somebody is on it. The basement and its railway are squeezed into their strip. */
const onSheet = ({ x, z }: Spot2) =>
  x < 200 ? { x, z: Math.min(z, FRONT - 0.7) } : { x: SHEET.x + ((x - BASEMENT.x0) / (PLATFORMS.basement.x1 - BASEMENT.x0)) * SHEET.w, z: FRONT + (((z < -30 ? z + 60 : z) - BASEMENT.z0) / (BASEMENT.z1 - BASEMENT.z0)) * DEEP };
const boxes = (solids: Solid[]) => solids.map((s) => `M${s.x0} ${s.z0}H${s.x1}V${s.z1}H${s.x0}Z`).join("");
const WALLS = boxes(wallSolids());
const ROOMS: [area: Area, name: string, x0: number, x1: number, z0: number, z1: number][] = [
  ["yard", later("Yard"), SHEET.x, SHEET.x + SHEET.w, SHEET.z, HOUSE.z0],
  ["lounge", later("Lounge"), HOUSE.x0, HALL.x0, HOUSE.z0, HOUSE.z1],
  ["hall", "", HALL.x0, HALL.x1, HOUSE.z0, HOUSE.z1],
  ["class", later("Class"), HALL.x1, HOUSE.x1, HOUSE.z0, HOUSE.z1],
  ["basement", later("Basement"), SHEET.x, SHEET.x + SHEET.w, FRONT, FRONT + DEEP],
];
const across = (x: number) => `${((x - SHEET.x) / SHEET.w) * 100}%`;
const down = (z: number) => `${((z - SHEET.z) / SHEET.h) * 100}%`;

/** Both buttons there are at the top. Nothing takes the space bar away from jumping. */
export function MenuButton({ real, onOpen }: { /** How many friends are here. */ real: number; onOpen: () => void }) {
  return (
    <Slab aria-label={real ? `${t("Menu")}, ${real === 1 ? t("1 friend is here") : t`${real} friends are here`}` : t("Menu")} onMouseDown={(e) => e.preventDefault()} onClick={onOpen} className="px-5">
      <span className="flex items-center gap-2"><RiMenuLine aria-hidden className="size-7" />{real || null}</span>
    </Slab>
  );
}

export function StudyButton({ onOpen }: { onOpen: () => void }) {
  const { units, mistakes } = useDue();
  const back = units.length + mistakes;
  const { classes } = useClasses();
  const states = classes.flatMap((c) => c.materials.map((m) => m.state));
  return (
    <>
      <Slab tone="tomato" aria-label={back ? `${t("Study")}, ${t`${back} to repeat`}` : undefined} onMouseDown={(e) => e.preventDefault()} onClick={onOpen} className="px-6">{back ? `${t("Study")} ${Math.min(99, back)}` : t("Study")}</Slab>
      <span role="status" className="on-scene pe-3 text-body-medium empty:hidden">{states.includes("making") ? t("Claude is writing your course") : states.length && !states.includes("ready") ? t("No course yet: Study says why") : ""}</span>
    </>
  );
}

/** The map and who is here, over the school. */
export function Menu({ world, area, together, voice, onVoice, onSettings, onRooms, onDone }: {
  world: RefObject<World | null>;
  area: Area;
  together: Together;
  voice: Voice;
  onVoice: () => void;
  onSettings: () => void;
  onRooms: () => void;
  onDone: () => void;
}) {
  const { mates, real, line } = together;
  const faces = useFaces(mates.map((m) => m.look));
  const [note, setNote] = useState("");
  const people = useRef<HTMLElement>(null);
  useEffect(() => {
    people.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onDone]);

  async function invite() {
    const url = `${location.origin}/${location.hash}`;
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) return await navigator.share({ title: "Recess", url });
      await navigator.clipboard.writeText(url);
      setNote(t("Link copied, send it to a friend"));
    } catch (error) {
      if ((error as Error).name !== "AbortError") setNote(t("Copy the link from the address bar"));
    }
  }
  const go = (to: number | Area) => {
    world.current?.go(to);
    onDone();
  };
  return (
    <div className="hud pointer-events-none absolute inset-0 z-10 flex justify-between gap-2 pt-[env(safe-area-inset-top)] ps-[env(safe-area-inset-left)] pe-[env(safe-area-inset-right)] *:pointer-events-auto portrait:flex-col-reverse portrait:justify-start">
      <FloorPlan world={world} area={area} mates={mates} faces={faces} onGo={go} />
      <section ref={people} tabIndex={-1} aria-label={t("Menu")} className="paper paper-white poster flex min-h-0 flex-1 flex-col gap-2 pt-3 pb-3 outline-none landscape:max-w-lg landscape:ps-10">
        <header className="flex items-center justify-between gap-2 ps-5 pe-2">
          <h2 className="shout shout-sm">{t("Who's here")}</h2>
          <Slab size="s" aria-label={t("Close")} onClick={onDone}><RiCloseLine aria-hidden className="size-6" /></Slab>
        </header>
        <ul aria-label={t("Friends")} className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))] gap-x-1 gap-y-2 overflow-y-auto overscroll-contain px-4 py-1">
          {mates.map(({ id, number, name, talking, hand }, i) => (
            <li key={id}>
              <button
                type="button"
                aria-label={`${t`Go to ${name}`}${talking ? t(", talking") : ""}${hand ? t(", hand up") : ""}`}
                onClick={() => go(number)}
                className="relative flex w-full cursor-pointer flex-col items-center gap-0.5 outline-none hover:brightness-105 focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <Face src={faces[i]} className="size-14" />
                <span dir="auto" className="max-w-full truncate text-body-medium">{name}</span>
                {talking || hand ? (
                  <span className="paper paper-marigold absolute top-9 grid h-5 min-w-7 place-items-center px-1.5">
                    {hand ? <RiHand className="size-4" aria-hidden /> : <TalkingBars />}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
        <p role="status" className="px-5 text-body-medium text-text-secondary empty:hidden">
          {note || (line === "full" ? t("This room is full, so you're on your own") : line === "off" ? t("No connection to your friends") : real ? "" : t`Send your friends the link. There is room for ${FULL}.`)}
        </p>
        <div className="flex flex-wrap items-center gap-1 px-4">
          <Slab tone={real ? "white" : "tomato"} onClick={invite}>{t("Invite")}</Slab>
          <Slab onClick={onSettings}>{t("Settings")}</Slab>
          <Slab onClick={onRooms}>{t("Rooms")}</Slab>
          <VoiceBar voice={voice} party={together.party} onOpen={onVoice} />
        </div>
      </section>
    </div>
  );
}

/** The real floor plan of the school, with everybody on it. Tap a room to go there. */
function FloorPlan({ world, area, mates, faces, onGo }: { world: RefObject<World | null>; area: Area; mates: Together["mates"]; /** Theirs, in the same order. */ faces: (string | undefined)[]; onGo: (to: Area) => void }) {
  const furniture = useRef<SVGPathElement>(null);
  const you = useRef<HTMLSpanElement>(null);
  const others = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    const here = world.current;
    if (!here) return;
    furniture.current?.setAttribute("d", boxes(here.plan));
    const within = (v: number, low: number, size: number) => `${Math.min(97, Math.max(3, ((v - low) / size) * 100))}%`;
    return here.onLabels(() => {
      for (const [i, at] of here.places().entries()) {
        const dot = i ? others.current[i] : you.current;
        if (!dot || !at) continue;
        const { x, z } = onSheet(at);
        dot.style.left = within(x, SHEET.x, SHEET.w);
        dot.style.top = within(z, SHEET.z, SHEET.h);
        if (!i) dot.style.rotate = `${Math.PI - at.turn}rad`;
      }
    });
  }, [world]);

  return (
    <nav aria-label={t("Floor plan")} className="card-in paper paper-white relative m-2 aspect-[30.4/37.3] h-[min(100dvh-1rem,34rem)] shrink-0 self-start portrait:h-[min(54dvh,96vw)] portrait:self-center">
      <div className="absolute inset-2">
      <svg viewBox={`${SHEET.x} ${SHEET.z} ${SHEET.w} ${SHEET.h}`} aria-hidden className="absolute inset-0 size-full">
        {ROOMS.map(([id, , x0, x1, z0, z1]) => (
          <rect key={id} x={x0} y={z0} width={x1 - x0} height={z1 - z0} className={area === id ? "fill-(--marigold)" : "fill-(--white)"} />
        ))}
        {/* The basketball court */}
        <path d="M10 -14.9V-24.3H20.4V-14.9ZM13.5 -24.3V-20H16.9V-24.3M14.1 -20A1.1 1.1 0 0 0 16.3 -20" fill="none" strokeWidth={0.22} className="stroke-(--ink)/30" />
        <path ref={furniture} className="fill-(--ink)/20" />
        <path d={WALLS} strokeWidth={0.16} className="fill-text-primary stroke-text-primary" />
        <rect x={SHEET.x} y={FRONT} width={SHEET.w} height={DEEP} className={area === "basement" ? "fill-(--marigold)" : "fill-background-secondary-default"} />
      </svg>
      {[...mates.map((m) => m.number), MICHAEL].map((number, i) => (
        <span
          key={number}
          ref={(el) => {
            others.current[number] = el;
          }}
          className="pointer-events-none absolute -translate-1/2"
        >
          {number === MICHAEL ? <span className="block size-2.5 rounded-full bg-(--ink)" /> : <Face src={faces[i]} className="size-6" />}
        </span>
      ))}
      {ROOMS.map(([id, name, x0, x1, z0, z1]) => (
        <button
          key={id}
          type="button"
          aria-label={id === "hall" ? t("Go to the hallway") : t`Go to: ${t(name)}`}
          aria-current={area === id || undefined}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onGo(id)}
          style={{ left: across(x0), width: `${((x1 - x0) / SHEET.w) * 100}%`, top: down(z0), height: `${((z1 - z0) / SHEET.h) * 100}%` }}
          className={cx(
            "absolute flex cursor-pointer items-end justify-end p-2.5 outline-none hover:bg-(--ink)/8 focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset",
            id === "yard" && "items-start justify-start",
            id === "basement" && "justify-center",
          )}
        >
          <span className="shout shout-xs">{t(name)}</span>
        </button>
      ))}
      <span ref={you} className="pointer-events-none absolute -translate-1/2">
        <svg viewBox="0 0 20 20" className="size-7 fill-(--tomato) stroke-(--white)" strokeWidth={2} aria-hidden>
          <path d="M10 1.5 17 17.5 10 14 3 17.5Z" strokeLinejoin="round" />
        </svg>
      </span>
      </div>
    </nav>
  );
}

const never = () => () => {};
/** An iPhone only gives the whole screen to what is on its home screen. */
const barred = () => (navigator as { standalone?: boolean }).standalone === false && !document.fullscreenEnabled;

/** Covers the screen until the building is there, and until your friends know what to call you. */
export function Arrival({ status, name, onName, onRooms }: { status: RoomStatus; name: string; onName: (name: string) => void; onRooms?: () => void }) {
  const here = useSyncExternalStore(never, () => true, () => false); // only the browser knows whether you have been here
  useSettings();
  const [typed, setTyped] = useState("");
  const asks = here && !name && status !== "failed";
  function enter(e: FormEvent) {
    e.preventDefault();
    if (status === "ready" && typed.trim()) onName(typed);
  }
  return (
    <div
      data-open={status !== "ready" ? undefined : name ? "all" : "half"}
      inert={status === "ready" && Boolean(name)}
      className={cx("arrival hud paper paper-marigold absolute inset-0 z-20 flex flex-col justify-center gap-5 px-[max(2.5rem,5vw)] portrait:justify-start portrait:pt-[8dvh]", status === "ready" && name && "pointer-events-none *:opacity-0")}
    >
      {asks ? <OtherLanguage className="absolute start-[max(2.5rem,5vw)] top-[max(0.75rem,env(safe-area-inset-top))]" /> : null}
      {onRooms ? <Slab size="s" onClick={onRooms} className="absolute end-[max(2.5rem,5vw)] top-[max(0.75rem,env(safe-area-inset-top))]">{t("Rooms")}</Slab> : null}
      <p className="shout text-[min(44dvh,17vw,18rem)] portrait:text-[min(30dvh,34vw)]">{t("Recess")}</p>
      {asks ? (
        <form onSubmit={enter} className="flex w-[min(38vw,24rem)] flex-col gap-2 portrait:w-full">
          <Field
            label={t("What do your friends call you?")}
            name="nickname"
            autoComplete="nickname"
            maxLength={14}
            value={typed}
            onChange={setTyped}
            fieldClassName="h-12 rounded-none border-3 border-(--ink) bg-(--white)"
            inputClassName="text-title-3-semibold"
            dir="auto"
          />
          <Slab type="submit" tone="ink" disabled={status !== "ready" || !typed.trim()} className="h-16">
            {status === "ready" ? t("Come in") : t("Opening the gate")}
          </Slab>
          {barred() ? <p className="text-body-medium text-balance">{t("For full screen: tap Share, then Add to Home Screen")}</p> : null}
        </form>
      ) : null}
      <p role="status" className={cx("max-w-sm text-title-3-medium", asks && "sr-only")}>
        {status === "failed" ? t("This device couldn't start the 3D building. Try another browser.") : status === "loading" ? t("Opening the gate") : ""}
      </p>
    </div>
  );
}
