"use client";

import { useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { Controls } from "./controls";
import { Arrival, FloorPlan, Friends } from "./hud";
import { lesson, START } from "./lesson";
import { LessonPanel } from "./lesson-panel";
import { FRIENDS, OUTFITS, RIVAL } from "./people";
import { HandIcon, MicButton, NameTag, RoundButton, VoiceBar } from "./ui";
import { useFaces, useRoom } from "./use-room";
import { StopUsing, UsePanel } from "./use-panels";
import { useVoice } from "./use-voice";
import { RiArrowLeftLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { roomName } from "./rooms";
import type { Kind } from "./things";
import type { Area } from "./world";

const loadBuilding = () => import("./world").then((m) => m.loadWorld());

/** The whole app: the building fills the screen, and everything else floats over it. */
export function Campus({ invite, onExit }: { invite: string; onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const tags = useRef<(HTMLElement | null)[]>([]);
  const { room: world, status } = useRoom(host, loadBuilding);
  const face = useFaces();
  const [area, setArea] = useState<Area>("yard");
  const voice = useVoice(status === "ready" ? area : null, invite);
  const [inLesson, setInLesson] = useState(false);
  const [using, setUsing] = useState<Kind>();
  const [progress, send] = useReducer(lesson, START); // kept here, so standing up doesn't lose it
  const [outfit, setOutfit] = useState(0);
  const [waves, setWaves] = useState(0);
  const look = OUTFITS[outfit];
  const friendFaces = FRIENDS.map((f) => face(f.look));
  // The first people in voice take the seats of the sample friends
  const friends = FRIENDS.map(({ name }, i) => ({
    name: voice.peers[i]?.name ?? name,
    muted: voice.peers[i]?.muted ?? false,
    talking: voice.peers[i]?.talking ?? false,
    hand: inLesson && !voice.peers[i] && progress.friend === name,
  }));
  const tagged = [...friends, { name: "Michael, AI teacher", muted: false, talking: false }]; // the world counts you as 0, so these start at 1

  useEffect(() => {
    world.current?.on({ area: setArea, lesson: setInLesson, use: setUsing });
  }, [world, status]);

  // Layout effects, so the outfit and labels are right before they are first painted
  useLayoutEffect(() => {
    world.current?.setLook(look);
  }, [world, status, look]);

  useLayoutEffect(() => {
    const lift = Array.from({ length: FRIENDS.length + 2 }, () => 0);
    return world.current?.onLabels(() => {
      if (!world.current || !host.current) return;
      const width = host.current.clientWidth;
      const placed: { x: number; y: number; w: number }[] = [];
      for (const [i, tag] of tags.current.entries()) {
        if (!tag) continue;
        const head = world.current.head(i);
        tag.style.visibility = head.shown ? "visible" : "hidden";
        if (!head.shown) continue;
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
    });
  }, [world, status]);

  return (
    <main className="bg-campus relative h-dvh overflow-hidden">
      <div
        ref={host}
        role="img"
        aria-label="A school building with a lounge, a classroom, a yard and a basement with an underground railway. Walk with W, A, S and D or the arrow keys. Space jumps, and E does what the button near you says. Drag to look round."
        className="font-display absolute inset-0"
      />

      {status === "ready" ? (
        <>
          {tagged.map(({ name, muted, talking }, i) => (
            <NameTag
              key={i}
              ref={(el) => {
                tags.current[i + 1] = el;
              }}
              name={name}
              muted={muted}
              talking={talking}
            />
          ))}
          {using ? (
            <UsePanel kind={using} world={world} outfits={{ faces: OUTFITS.map(face), worn: outfit, wear: setOutfit, pair: [face(look), friendFaces[RIVAL]] }} />
          ) : (
            <Controls world={world} lesson={inLesson}>
              <RoundButton
                label="Wave"
                letter="Q"
                onClick={() => {
                  setWaves(waves + 1);
                  world.current?.wave();
                }}
              >
                <HandIcon waves={waves} />
              </RoundButton>
              <MicButton voice={voice} />
            </Controls>
          )}

          <header className="dark hud pointer-events-none absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] flex items-start justify-between gap-3 *:pointer-events-auto lg:inset-x-4 lg:top-4">
            <h1 className="sr-only">Recess</h1>
            {using ? (
              <StopUsing world={world} voice={voice} />
            ) : inLesson ? (
              <VoiceBar voice={voice} />
            ) : (
              <FloorPlan world={world} area={area} faces={friendFaces} />
            )}
            <div className="flex flex-col items-end gap-2.5">
              {using && using !== "board" && using !== "piano" && using !== "lockers" ? null : <Friends friends={friends} faces={friendFaces} onPick={(person) => world.current?.go(person)} />}
              {using || inLesson ? null : <VoiceBar voice={voice} />}
              {using ? null : (
                <Button variant="secondary" size="small" leadingIcon={RiArrowLeftLine} onClick={onExit}
                  aria-label={`Back to rooms from ${roomName(invite)}`}
                  className="font-display rounded-full border-0 bg-background-primary-default">
                  Rooms · {roomName(invite)}
                </Button>
              )}
            </div>
          </header>

          {using ? null : inLesson ? (
            <LessonPanel world={world} voice={voice} state={progress} send={send} onLeave={() => world.current?.go("lounge")} onFly={() => world.current?.use("planes")} />
          ) : null}
        </>
      ) : null}
      <Arrival status={status} />
      {status !== "ready" ? (
        <div className="dark hud absolute start-4 top-4">
          <Button variant="secondary" leadingIcon={RiArrowLeftLine} onClick={onExit}>Rooms</Button>
        </div>
      ) : null}
    </main>
  );
}
