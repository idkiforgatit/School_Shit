"use client";
// Every part of the game's own look on one page. The rules behind it are in campus.css, under "cut paper".

import { RiPencilLine } from "@remixicon/react";
import { useState } from "react";
import { BigButton, Prompt } from "@/components/campus/controls";
import { FRIENDS } from "@/components/campus/people";
import { Answer, AnswerButton, DockButton, Face, HandIcon, NameTag, Quick, Slab, type Tone } from "@/components/campus/ui";
import { useFaces } from "@/components/campus/use-room";

const TONES: [Tone, string][] = [
  ["tomato", "What you do next"], ["marigold", "Yours"], ["green", "Right"], ["pink", "A קטלה"],
  ["white", "Everything else"], ["ink", "On a white poster"], ["sky", "Air hockey"], ["blue", "Paper planes"],
];
const looks = FRIENDS.map((f) => f.look);

export function Kit() {
  const faces = useFaces(looks);
  const [waves, setWaves] = useState(0);
  const [mine, setMine] = useState(1);
  const [says, setSays] = useState("");
  return (
    <main className="hud paper paper-sky flex min-h-dvh flex-col gap-12 px-6 py-12 lg:px-16">
      <h1 className="shout text-[min(30vw,16rem)]">Cut paper</h1>
      <ul className="flex flex-wrap gap-1">
        {TONES.map(([tone, job]) => (
          <li key={tone}>
            <div className={`paper paper-${tone} flex h-28 w-52 flex-col justify-between p-4`}>
              <span className="shout shout-sm">{tone}</span>
              <span className="text-headline-medium">{job}</span>
            </div>
          </li>
        ))}
      </ul>
      <section aria-label="Buttons" className="flex flex-wrap items-end gap-2">
        <Slab size="l" tone="tomato" letter="E">Take off</Slab>
        <Slab tone="ink">Not now</Slab>
        <Slab size="s">Invite</Slab>
        <Slab disabled>Wait</Slab>
        <Quick label="Wave" letter="Q" onClick={() => setWaves(waves + 1)}><HandIcon waves={waves} /></Quick>
        <BigButton label="Open" onPress={() => {}} />
        <BigButton onPress={() => {}} />
        <Prompt label="Sit down" onPress={() => {}} />
        <span className="paper paper-white flex p-2"><DockButton icon={<RiPencilLine aria-hidden />} label="Pen" tone="on" /></span>
      </section>
      <section aria-label="Answers" className="flex max-w-3xl flex-col gap-3">
        <p className="text-display-4-bold">3x + 5 = 20</p>
        <div className="grid grid-cols-3">
          {["x = 4", "x = 5", "x = 15"].map((text, i) => <Answer key={text} n={i + 1} state={mine === i ? "mine" : undefined} onClick={() => setMine(i)}>{text}</Answer>)}
        </div>
        <div className="grid grid-cols-3">
          <AnswerButton label="Right" correct onPick={() => setSays("Right, on to the next one")} />
          <AnswerButton label="Wrong" correct={false} onPick={() => setSays("Take 5 from both sides first")} />
          <Answer state="out" disabled>Crossed out</Answer>
        </div>
        <p role="status" className="min-h-7 text-title-3-medium">{says}</p>
      </section>
      <section aria-label="Faces" className="flex">
        {FRIENDS.map((f, i) => <Face key={f.name} src={faces[i]} className="size-24" />)}
        <div className="relative ms-6 w-32"><NameTag name="Maya" talking /></div>
      </section>
    </main>
  );
}
