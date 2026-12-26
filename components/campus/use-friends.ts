"use client";

import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { ASK, botsWith, type Call, type Calls, COUNT, HAMSTER, hear, isOpen, numberOf } from "./calls";
import { begin, type Fight, hearFight, readRiddles } from "./boss";
import { createFriends, DOING, type Friend, type Friends, type Line } from "./friends";
import { isRecord, ME, useSaved } from "./laptop/saved";
import { cleanName, type Profile, ROOM, type Said, type Word } from "./meet";
import { FRIENDS, type Look, OUTFITS, readLook } from "./people";
import { t } from "./say";
import { refreshClasses } from "./use-classes";
import type { World } from "./world";

const checkMe = (v: unknown) => (isRecord(v) ? { name: cleanName(v.name), look: readLook(v.look), shy: v.shy === true } : undefined);
/** Your name and what you look like, kept on this device. */
export const useMe = () => useSaved<Profile<Look>>(ME, { name: "", look: OUTFITS[0], shy: false }, checkMe);

/** Somebody you can see: a real friend, or one the computer plays. `number` is theirs in the building. */
export type Mate = { id: number; number: number; name: string; look: Look; shy: boolean; busy: boolean; talking: boolean; muted: boolean; hand: boolean; /** The voice group they talk in. */ group: number };
export type Together = ReturnType<typeof useFriends>;

const RING = 30_000; // ms that you can answer an invitation to a voice group
const DODGE = 0.3; // how often one of the computer's friends gets away
const LONELY = [100, 260]; // seconds until one of them calls a קטלה, when nobody else is here: the first time, and after that

/** Connects you to everybody who has the same link, once you are `ready`. */
export function useFriends(world: RefObject<World | null>, ready: boolean, me: Profile<Look>, voice: { status: string; talking: boolean; muted: boolean }, netRef: RefObject<Friends | null>) {
  const [line, setLine] = useState<Line>("joining");
  const [guests, setGuests] = useState<Friend[]>([]);
  const [doing, setDoing] = useState<Record<number, number>>({});
  const [calls, setCalls] = useState<Calls>({});
  const [times, setTimes] = useState<Record<number, [id: number, ms: number, /** Which questions they knew, a bit each. */ knew: number][]>>({}); // by race
  const [fight, setFight] = useState<Fight>(); // the last Boss exam, also one without you
  const [you, setYou] = useState(0);
  const [group, setGroup] = useState(0); // the one you talk in
  const [rung, setRung] = useState<{ by: number; group: number }>(); // somebody wants you in theirs
  const [ringing, setRinging] = useState<number[]>([]); // who you have asked
  const [visit, setVisit] = useState(0); // counts invites you followed
  const latest = useRef({ me, calls: {} as Calls, fight: undefined as Fight | undefined, guests: [] as Friend[], tried: undefined as boolean | undefined, owned: 0, dodge: false });
  useEffect(() => {
    latest.current.me = me;
  });

  const say = useCallback((word: Word) => netRef.current?.say(word), [netRef]);

  useEffect(() => {
    if (!ready) return;
    const room = new URLSearchParams(location.hash.slice(1)).get("voice") ?? ""; // lobby.tsx has put it there
    const here = latest.current;
    const friends = createFriends(ROOM.test(room) ? room : crypto.randomUUID(), here.me, {
      line: setLine,
      board: (news) => world.current?.board.hear(news),
      guests(next) {
        setGuests((here.guests = next));
        setYou(friends.you);
        setGroup(friends.group);
        setRung((was) => was && (was.group === friends.group || !next.some((g) => g.group === was.group) ? undefined : was));
        setRinging((was) => was.filter((id) => next.some((g) => g.id === id && (!g.group || g.group !== friends.group))));
        world.current?.shared.welcome(next.map((g) => g.id), friends.you);
      },
      said(said: Said) {
        if (said.kind === "class") return void refreshClasses();
        if (said.kind === "ring") {
          const ring = { by: said.by, group: said.n?.[1] ?? 0 };
          if (said.n?.[0] !== friends.you || !ring.group || ring.group === friends.group || friends.now() - said.at > RING) return;
          setRung(ring);
          return void setTimeout(() => setRung((was) => (was === ring ? undefined : was)), RING);
        }
        if (said.kind === "act") return world.current?.hear(said);
        if (said.kind === "set") return world.current?.shared.hear(said);
        if (said.kind === "done") return setTimes((all) => ({ ...all, [said.of!]: [...(all[said.of!] ?? []).filter(([id]) => id !== said.by), [said.by, said.n?.[0] ?? 0, said.n?.[1] ?? 0]] }));
        if (here.fight) setFight((here.fight = hearFight(here.fight, said)));
        const before = here.calls;
        const now = (here.calls = hear(before, said));
        if (now === before) return;
        setCalls(now);
        setYou(friends.you);
        if (said.kind === "pile") Object.assign(here, { tried: undefined, dodge: Math.random() < DODGE });
        if (now.boss?.begun && !before.boss?.begun) {
          const riddles = readRiddles(now.boss.text);
          const fighting = here.fight && !here.fight.over && here.fight.players.includes(friends.you); // others may begin one of their own meanwhile
          if (riddles && !fighting) setFight((here.fight = begin(now.boss.id, now.boss.joined, riddles, now.boss.begun.at + COUNT)));
        }
        if (now.pile?.begun && !before.pile?.begun && friends.now() - now.pile.begun.at < 5000) world.current?.pile(now.pile, jumpers(now.pile, here.guests.length));
      },
    });
    netRef.current = friends;
    world.current?.meet(friends);

    // What others are up to, for the names over their heads, and whether it is time to jump
    const looking = setInterval(() => {
      setDoing((was) => {
        const next = Object.fromEntries(here.guests.map((g) => [g.id, friends.last(g.id)?.doing ?? 0]));
        return JSON.stringify(next) === JSON.stringify(was) ? was : next;
      });
      const { pile } = here.calls;
      if (!pile || here.owned === pile.id || !isOpen(pile, friends.now())) return;
      const onYou = pile.on === friends.you;
      if (!onYou && !(pile.on < 0 && (pile.by === friends.you || pile.by < 0))) return;
      const busy = (friends.mine.doing & DOING.busy) !== 0;
      if (onYou && (here.me.shy || busy)) {
        here.owned = pile.id;
        return say({ kind: "no", of: pile.id });
      }
      const waited = friends.now() - pile.at;
      const all = here.guests.every((g) => [...pile.joined, ...pile.not, pile.on].includes(g.id) || (friends.last(g.id)?.doing ?? 0) & DOING.busy);
      const settled = onYou ? here.tried !== undefined : true;
      if (waited < ASK.pile && !(all && settled && waited > 4200)) return;
      const spot = world.current?.clearing(pile.on);
      if (!spot) return;
      here.owned = pile.id;
      say({ kind: "spot", of: pile.id, n: [spot.x, spot.z, Number(onYou ? here.tried === true : here.dodge)] });
    }, 200);

    // Nobody here but the computer's friends: now and then they start one
    let lonely = performance.now() + LONELY[0] * 1000;
    const bored = setInterval(() => {
      if (performance.now() < lonely || here.guests.length || here.me.shy || friends.mine.doing & DOING.busy || document.hidden) return;
      lonely = performance.now() + LONELY[1] * 1000;
      const [by, on] = [-1, -2, -3].toSorted(() => Math.random() - 0.5);
      friends.say({ kind: "pile", n: [[friends.you, on, HAMSTER][Math.floor(Math.random() * 3)], by] });
    }, 1000);

    const leave = () => friends.leave();
    const again = () => setVisit((n) => n + 1);
    addEventListener("pagehide", leave);
    addEventListener("pageshow", back);
    addEventListener("hashchange", again);
    function back(e: PageTransitionEvent) {
      if (e.persisted) again();
    }
    return () => {
      clearInterval(looking);
      clearInterval(bored);
      removeEventListener("pagehide", leave);
      removeEventListener("pageshow", back);
      removeEventListener("hashchange", again);
      friends.leave();
      netRef.current = null;
      here.calls = {};
      here.fight = undefined;
      here.guests = [];
    };
  }, [world, ready, visit, say, netRef]);

  useEffect(() => netRef.current?.introduce(me), [me, netRef]);
  const on = voice.status === "connected" || voice.status === "connecting";
  useEffect(() => world.current?.setVoice({ on, talking: voice.talking, muted: on && voice.muted }), [world, ready, on, voice.talking, voice.muted]);

  /** Invites somebody to talk in your group, which starts with that. */
  function ring(id: number) {
    say({ kind: "ring", n: [id] });
    setRinging((was) => [...was, id]);
    setTimeout(() => setRinging((was) => was.filter((o) => o !== id)), RING);
  }
  function answer(yes: boolean) {
    if (rung && yes) say({ kind: "join", of: rung.group });
    setRung(undefined);
  }

  const mates: Mate[] = [
    ...guests.map((g) => {
      const is = (flag: number) => Boolean((doing[g.id] ?? 0) & flag);
      return { ...g, number: numberOf(g.id, you), busy: is(DOING.busy), talking: is(DOING.talking), muted: is(DOING.muted), hand: is(DOING.hand) };
    }),
    ...botsWith(guests.length).map((n) => ({ ...FRIENDS[n - 1], name: t(FRIENDS[n - 1].name), id: -n, number: n, shy: false, busy: false, talking: false, muted: false, hand: false, group: 0 })),
  ];
  return {
    line, you, mates, calls, fight, times, say, ring, ringing, rung, answer,
    /** Who else is in your voice group. */
    party: group ? guests.filter((g) => g.group === group).map((g) => g.id) : [],
    /** How many of them are real. */
    real: guests.length,
    name: (id: number) => (id === you ? t("you") : id === HAMSTER ? t("Michael") : (mates.find((m) => m.id === id)?.name ?? (id < 0 ? t(FRIENDS[-id - 1].name) : t("Somebody")))),
    now: () => netRef.current?.now() ?? 0,
    last: (id: number) => netRef.current?.last(id),
    /** Your one try at getting away from a קטלה. */
    tried: (right: boolean) => void (latest.current.tried = right),
  };
}

/** Who jumps, in this order. The computer's friends are always up for it. */
export const jumpers = ({ joined, on }: Call, guests: number) => [...joined, ...botsWith(guests).map((n) => -n).filter((id) => id !== on && !joined.includes(id))];
