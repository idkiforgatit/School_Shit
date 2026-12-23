"use client";

import { RiAddLine, RiGraduationCapLine } from "@remixicon/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Seat } from "./lounge-room";
import { FRIENDS, type RoomProps } from "./people";
import { Dock, DockButton, Face, HandIcon, MicButton, NameTag, RoomMessage } from "./ui";
import { useFaces, useRoom } from "./use-room";

const loadLounge = () => import("./lounge-room").then((m) => m.loadLounge());

// Same order as the room numbers them
const PEOPLE = ["You", ...FRIENDS.map((f) => f.name), "Ada, AI teacher"];
// The seats friends aren't using
const SEATS: Seat[] = ["Sofa, right", "Left beanbag", "Desk, right"];

const centred = ({ x, y }: { x: number; y: number }) => `translate(${x}px,${y}px) translate(-50%,-50%)`;

export function Lounge({
  look,
  muted,
  onToggleMute,
  onNextOutfit,
  onJoinClass,
}: RoomProps & { onNextOutfit: () => void; onJoinClass: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const tags = useRef<(HTMLElement | null)[]>([]);
  const seats = useRef<(HTMLElement | null)[]>([]);
  const door = useRef<HTMLButtonElement>(null);
  const { room, status } = useRoom(host, loadLounge);
  const [mySeat, setMySeat] = useState(SEATS[0]);
  const [talking, setTalking] = useState(1);
  const [waves, setWaves] = useState(0);
  const face = useFaces();

  // Layout effects, so the outfit and labels are right before they are first painted
  useLayoutEffect(() => {
    room.current?.setLook(look);
  }, [room, status, look]);

  useLayoutEffect(() => {
    const lift = PEOPLE.map(() => 0);
    room.current?.onFrame(() => {
      if (!room.current || !host.current) return;
      const width = host.current.clientWidth;
      const placed: { x: number; y: number; w: number }[] = [];
      for (const [i, tag] of tags.current.entries()) {
        if (!tag) continue;
        const head = room.current.head(i);
        const w = tag.offsetWidth;
        const x = Math.max(6, Math.min(width - w - 6, head.x - w / 2));
        const top = Math.max(6, head.y - 24);
        // Slide up over a name this one would cover
        let y = top;
        for (const o of placed)
          if (x < o.x + o.w + 4 && o.x < x + w + 4 && Math.abs(y - o.y) < 26) y = o.y - 26;
        placed.push({ x, y, w });
        lift[i] += (y - top - lift[i]) * 0.2;
        tag.style.transform = `translate(${x}px,${top + lift[i]}px)`;
      }
      for (const [i, name] of SEATS.filter((s) => s !== mySeat).entries()) {
        const button = seats.current[i];
        if (button) button.style.transform = centred(room.current.seat(name));
      }
      if (door.current) door.current.style.transform = centred(room.current.door());
    });
  }, [room, status, mySeat]);

  // Sample talking until real voice exists
  useEffect(() => {
    const wait = muted && talking === 0 ? 0 : 2000 + Math.random() * 2000;
    const timer = setTimeout(() => {
      const others = PEOPLE.map((_, i) => i).filter((i) => i !== talking && !(muted && i === 0));
      setTalking(others[Math.floor(Math.random() * others.length)]);
    }, wait);
    return () => clearTimeout(timer);
  }, [talking, muted]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={host}
        role="img"
        aria-label="The lounge, with a sofa, beanbags and a desk. Drag sideways to turn it."
        className="font-display absolute inset-0"
      />
      <header className="campus-title dark pointer-events-none absolute inset-x-0 top-0 px-4 pb-6 pt-[max(1rem,env(safe-area-inset-top))] text-text-primary">
        <h1 className="font-display text-title-1-semibold">Recess</h1>
        <p className="text-body-regular">{FRIENDS.length + 1} people in the lounge</p>
      </header>
      <RoomMessage status={status} loading="Opening the lounge" />

      {status === "ready" ? (
        <>
          {/* Keyed by position, so keyboard focus survives the seat you left replacing the one you took */}
          {SEATS.filter((s) => s !== mySeat).map((seat, i) => (
            <button
              key={i}
              ref={(el) => {
                seats.current[i] = el;
              }}
              type="button"
              aria-label={`Sit here: ${seat}`}
              onClick={() => {
                setMySeat(seat);
                room.current?.sit(seat);
              }}
              className="group absolute top-0 left-0 grid size-12 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
            >
              <span className="grid size-6 place-items-center rounded-full bg-background-primary-default text-text-primary shadow-lg transition-colors duration-150 ease-out group-hover:bg-accent-600 group-hover:text-text-white">
                <RiAddLine className="size-4" aria-hidden />
              </span>
            </button>
          ))}
          <button
            ref={door}
            type="button"
            aria-label="Join class"
            onClick={onJoinClass}
            className="absolute top-0 left-0 h-26 w-16 cursor-pointer rounded-lg outline-none hover:ring-2 hover:ring-border-focus-ring focus-visible:ring-2 focus-visible:ring-border-focus-ring md:h-38 md:w-20"
          />
          {PEOPLE.map((name, i) => (
            <NameTag
              key={name}
              ref={(el) => {
                tags.current[i] = el;
              }}
              name={name}
              you={i === 0}
              muted={i === 0 && muted}
              talking={i === talking}
            />
          ))}
        </>
      ) : null}

      <div className="absolute inset-x-0 bottom-0 mx-auto w-full max-w-md px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Dock label="Lounge controls">
          <MicButton muted={muted} talking={talking === 0} onToggle={onToggleMute} />
          <DockButton
            icon={<HandIcon waves={waves} />}
            label="Wave"
            onClick={() => {
              setWaves(waves + 1);
              room.current?.wave();
            }}
          />
          <DockButton icon={<Face src={face(look)} />} label="Outfit" onClick={onNextOutfit} />
          <DockButton icon={<RiGraduationCapLine aria-hidden />} label="Join class" tone="accent" onClick={onJoinClass} />
        </Dock>
      </div>
    </div>
  );
}
