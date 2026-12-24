"use client";

import { RiHand } from "@remixicon/react";
import { type RefObject, useEffect, useRef } from "react";
import { cx } from "@/utils/cx";
import { BASEMENT, HALL, HOUSE, PLATFORMS, wallSolids } from "./plan";
import { Face, TalkingBars } from "./ui";
import type { RoomStatus } from "./use-room";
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
  ["yard", "Yard", SHEET.x, SHEET.x + SHEET.w, SHEET.z, HOUSE.z0],
  ["lounge", "Lounge", HOUSE.x0, HALL.x0, HOUSE.z0, HOUSE.z1],
  ["hall", "", HALL.x0, HALL.x1, HOUSE.z0, HOUSE.z1],
  ["class", "Class", HALL.x1, HOUSE.x1, HOUSE.z0, HOUSE.z1],
  ["basement", "Basement", SHEET.x, SHEET.x + SHEET.w, FRONT, FRONT + DEEP],
];
const across = (x: number) => `${((x - SHEET.x) / SHEET.w) * 100}%`;
const down = (z: number) => `${((z - SHEET.z) / SHEET.h) * 100}%`;

/** The real floor plan of the school, with everybody on it. Tap a room to go there. */
export function FloorPlan({ world, area, faces }: {
  world: RefObject<World | null>;
  area: Area;
  /** The friends, in order. */
  faces: (string | undefined)[];
}) {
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
        const { x, z } = onSheet(at);
        const dot = i ? others.current[i - 1] : you.current;
        if (!dot) continue;
        dot.style.left = within(x, SHEET.x, SHEET.w);
        dot.style.top = within(z, SHEET.z, SHEET.h);
        if (!i) dot.style.rotate = `${Math.PI - at.turn}rad`;
      }
    });
  }, [world]);

  return (
    <nav aria-label="Floor plan" className="relative aspect-[30.4/37.3] w-35 overflow-hidden rounded-2xl bg-background-primary-default lg:w-52 landscape:max-lg:w-31">
      <svg viewBox={`${SHEET.x} ${SHEET.z} ${SHEET.w} ${SHEET.h}`} aria-hidden className="absolute inset-0 size-full">
        {ROOMS.map(([id, , x0, x1, z0, z1]) => (
          <rect key={id} x={x0} y={z0} width={x1 - x0} height={z1 - z0} className={area === id ? "fill-background-tertiary-hover" : "fill-background-primary-default"} />
        ))}
        {/* The basketball court */}
        <path d="M10 -14.9V-24.3H20.4V-14.9ZM13.5 -24.3V-20H16.9V-24.3M14.1 -20A1.1 1.1 0 0 0 16.3 -20" fill="none" strokeWidth={0.22} className="stroke-text-tertiary/60" />
        <path ref={furniture} className="fill-text-tertiary/45" />
        <path d={WALLS} strokeWidth={0.16} className="fill-text-primary stroke-text-primary" />
        <rect x={SHEET.x} y={FRONT} width={SHEET.w} height={DEEP} className={area === "basement" ? "fill-background-tertiary-hover" : "fill-background-tertiary-default"} />
      </svg>
      {[...faces, undefined].map((src, i) => (
        <span
          key={i}
          ref={(el) => {
            others.current[i] = el;
          }}
          className="pointer-events-none absolute -translate-1/2"
        >
          {i < faces.length ? <Face src={src} className="size-4 lg:size-5.5" /> : <span className="block size-2 rounded-full bg-text-secondary" />}
        </span>
      ))}
      {ROOMS.map(([id, name, x0, x1, z0, z1]) => (
        <button
          key={id}
          type="button"
          aria-label={id === "hall" ? "Go to the hallway" : `Go to the ${name.toLowerCase()}`}
          aria-current={area === id || undefined}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => world.current?.go(id)}
          style={{ left: across(x0), width: `${((x1 - x0) / SHEET.w) * 100}%`, top: down(z0), height: `${((z1 - z0) / SHEET.h) * 100}%` }}
          className={cx(
            "on-scene font-display absolute flex cursor-pointer items-end justify-end px-1.5 pb-0.5 text-body-2-semibold outline-none hover:bg-text-primary/10 focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset lg:px-2 lg:pb-1 lg:text-headline-semibold",
            id === "yard" && "items-start justify-start pt-0.5 lg:pt-1",
            id === "basement" && "justify-center",
          )}
        >
          {name}
        </button>
      ))}
      <span ref={you} className="pointer-events-none absolute -translate-1/2">
        <svg viewBox="0 0 20 20" className="size-4.5 fill-accent-500 stroke-background-primary-default lg:size-6" strokeWidth={2} aria-hidden>
          <path d="M10 1.5 17 17.5 10 14 3 17.5Z" strokeLinejoin="round" />
        </svg>
      </span>
    </nav>
  );
}

/** Your friends, who is talking, and who has a hand up. Tap one to run over. */
export function Friends({ friends, faces, onPick }: {
  friends: { name: string; talking: boolean; hand: boolean }[];
  /** Same order as FRIENDS. */
  faces: (string | undefined)[];
  onPick: (person: number) => void;
}) {
  return (
    <ul aria-label="Friends" className="flex flex-col items-end gap-1.5 landscape:max-lg:flex-row">
      {friends.map(({ name, talking, hand }, i) => (
        <li key={i}>
          <button
            type="button"
            aria-label={`Go to ${name}${talking ? ", talking" : ""}${hand ? ", hand up" : ""}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(i + 1)}
            className="on-scene font-display group relative flex cursor-pointer items-center gap-2.5 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            {talking ? <TalkingBars /> : null}
            <span className="hidden text-headline-semibold group-hover:underline lg:inline">{name}</span>
            <Face src={faces[i]} className={cx("size-11", talking && "outline-3 outline-accent-500")} />
            {hand ? (
              <span className="absolute -end-1 -bottom-1 rounded-full bg-accent-500 p-1 text-text-white">
                <RiHand className="size-4" aria-hidden />
              </span>
            ) : null}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Covers the screen until the building is there, then fades. */
export function Arrival({ status }: { status: RoomStatus }) {
  return (
    <div
      className={cx(
        "dark hud bg-campus pointer-events-none absolute inset-0 grid place-content-center gap-1 px-8 text-center transition-opacity duration-300",
        status === "ready" && "opacity-0",
      )}
    >
      <p className="font-display text-title-1-bold text-text-primary">Recess</p>
      <p role="status" className="text-headline-regular text-text-secondary">
        {status === "failed" ? "This device couldn't start the 3D building. Try another browser." : status === "loading" ? "Opening the gate" : ""}
      </p>
    </div>
  );
}
