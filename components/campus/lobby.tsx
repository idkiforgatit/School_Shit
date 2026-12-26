"use client";
// Where you come in. Every room is about something to learn, and you can make one for your own material. A private one is only for who has its link.

import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ScrollFade, useScrollFade } from "@/components/foundations/scroll-fade/scroll-fade";
import { DirectionProvider } from "@/components/foundations/direction/direction";
import { Arrival } from "./hud";
import { inviteFromHash, type OpenRooms, rooms } from "./rooms";
import { later, t } from "./say";
import { SchoolSky } from "./school-sky";
import { OtherLanguage, useOnPage, useSettings } from "./settings";
import { Slab } from "./ui";

const Campus = dynamic(() => import("./campus").then((module) => module.Campus), {
  ssr: false,
  loading: () => (
    <main className="bg-campus relative h-dvh overflow-hidden">
      <Arrival status="loading" name="not yet" onName={() => {}} />
    </main>
  ),
});

const AddPage = dynamic(() => import("./add-page").then((module) => module.AddPage), { ssr: false });

const NAMES = [later("Maths"), later("Science"), later("The world"), later("English")]; // of the rooms in rooms.ts

function listenForInvites(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

/** The room in the address. Everybody used to get one of their own, which is still in some addresses: that isn't an invite. */
function invited() {
  const id = inviteFromHash(location.hash);
  try {
    if (id === localStorage.getItem("recess-room")) return null;
  } catch {} // storage is blocked
  return id;
}

export function Lobby() {
  const settings = useSettings();
  useOnPage(settings);
  const [playing, setPlaying] = useState<string | null>(null);
  const invite = useSyncExternalStore(listenForInvites, invited, () => null);
  // The building loads while you pick a room. If that fails, going in tries again and says so
  useEffect(() => void Promise.all([import("./campus"), import("./world").then((m) => m.loadWorld())]).catch(() => {}), []);

  function enter(id: string) {
    history.replaceState(history.state, "", "#voice=" + id);
    setPlaying(id);
  }

  if (playing && playing === invite) return <Campus key={playing} onExit={() => setPlaying(null)} />;
  return (
    <DirectionProvider locale={settings.lang}>
      <RoomPicker invite={invite} onEnter={enter} />
    </DirectionProvider>
  );
}

/** One tap and you are in. The room you were sent to, or else the first one, stands out. */
function RoomPicker({ invite, onEnter }: { invite: string | null; onEnter: (id: string) => void }) {
  const [open, setOpen] = useState<OpenRooms>();
  const [making, setMaking] = useState(false); // a room for a topic of your own
  const fade = useScrollFade();
  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function refresh() {
      if (!document.hidden) {
        try {
          const result = await fetch("/api/rooms", { signal: controller.signal, cache: "no-store" });
          if (result.ok) setOpen(await result.json());
        } catch {} // no connection: what was there stays
      }
      if (!controller.signal.aborted) timer = window.setTimeout(refresh, 10000);
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  const choices = [...rooms.map(({ id }, i) => ({ id: id as string, name: t(NAMES[i]), ready: true })), ...(open?.topics ?? [])];
  const invitedTo = invite && !choices.some(({ id }) => id === invite) ? invite : null; // a private one, or one of the topics that are still to come: a quick tap has to end up there too
  const first = invite ?? rooms[0].id;
  const detail = ({ id, ready }: (typeof choices)[number]) => {
    const [here, voice] = [open?.here[id], open?.voice[id]];
    return here ? `${t`${here} here`}${voice ? `, ${t`${voice} in voice`}` : ""}` : ready ? "" : t("Being written");
  };
  const row = "h-[clamp(3.25rem,15dvh,4.5rem)] w-full [&_.shout]:w-full [&>span]:w-full";
  const two = (name: string, small: string) => (
    <span className="flex flex-col items-start gap-0.5">
      {name}
      <span className="font-sans text-caption-1-medium normal-case">{small}</span>
    </span>
  );

  if (making) {
    const back = () => setMaking(false);
    return (
      <main className="hud bg-campus relative isolate flex h-dvh justify-center overflow-clip">
        <SchoolSky />
        <AddPage frame={{ onBack: back, onClose: back }} taken={choices.map(({ name }) => name)} onDone={onEnter} />
      </main>
    );
  }
  return (
    <main className="hud bg-campus relative isolate grid h-dvh gap-x-10 gap-y-4 overflow-clip px-[max(1.5rem,5vw)] py-4 landscape:grid-cols-2 portrait:grid-rows-[auto_minmax(0,1fr)] portrait:pt-16">
      <SchoolSky />
      <OtherLanguage className="absolute start-[max(1.5rem,5vw)] top-[max(0.75rem,env(safe-area-inset-top))]" />
      <h1 className="shout text-(--white) text-[min(44dvh,17vw,15rem)] landscape:self-start landscape:pt-[24dvh] portrait:text-[min(34vw,18dvh)]">{t("Recess")}</h1>
      <section aria-labelledby="room-title" className="flex min-h-0 w-full max-w-md flex-col gap-2.5 landscape:justify-center landscape:justify-self-end">
        <h2 id="room-title" className="shout shout-sm text-(--white)">{t("What do you want to learn?")}</h2>
        <div className="relative flex min-h-0 flex-col">
          <ul onScroll={fade.onScroll} className="grid min-h-0 gap-2 overflow-y-auto overscroll-contain">
            {choices.map((room) => (
              <li key={room.id}>
                <Slab tone={room.id === first ? "tomato" : "white"} onClick={() => onEnter(room.id)} className={row}>
                  <span className="flex items-center justify-between gap-3">
                    <bdi className="truncate">{room.name}</bdi>
                    <span className="shrink-0 font-sans text-body-medium normal-case">{detail(room)}</span>
                  </span>
                </Slab>
              </li>
            ))}
          </ul>
          <ScrollFade progress={fade.progress} surfaceClassName="from-transparent" />
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-2">
          <Slab tone="marigold" onClick={() => setMaking(true)} className={row}>{two(t("New topic"), t("Upload your own"))}</Slab>
          <Slab tone={invitedTo ? "tomato" : "white"} onClick={() => onEnter(invitedTo ?? crypto.randomUUID())} className={row}>{two(t("Private"), invitedTo ? t("You're invited") : t("Only with your link"))}</Slab>
        </div>
      </section>
    </main>
  );
}
