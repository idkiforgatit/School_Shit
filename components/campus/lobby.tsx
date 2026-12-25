"use client";
// Where you come in. Everybody can meet in the first three rooms; a private one is only for who has its link.

import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { DirectionProvider } from "@/components/foundations/direction/direction";
import { Arrival } from "./hud";
import { inviteFromHash, rooms } from "./rooms";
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

const NAMES = [later("Hangout"), later("Study Club"), later("Game Club")]; // of the rooms in rooms.ts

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

  if (playing && playing === invite) return <Campus key={playing} invite={playing} onExit={() => setPlaying(null)} />;
  return (
    <DirectionProvider locale={settings.lang}>
      <RoomPicker invite={invite} onEnter={enter} />
    </DirectionProvider>
  );
}

/** One tap and you are in. The room you were sent to, or else the first one, stands out. */
function RoomPicker({ invite, onEnter }: { invite: string | null; onEnter: (id: string) => void }) {
  const [counts, setCounts] = useState<{ here: Record<string, number>; voice: Record<string, number> | null }>();
  const privateId = invite && !rooms.some(({ id }) => id === invite) ? invite : null;
  const first = invite ?? rooms[0].id;

  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function refresh() {
      if (!document.hidden) {
        try {
          const result = await fetch("/api/rooms", { signal: controller.signal, cache: "no-store" });
          setCounts(result.ok ? await result.json() : undefined);
        } catch {
          if (!controller.signal.aborted) setCounts(undefined);
        }
      }
      if (!controller.signal.aborted) timer = window.setTimeout(refresh, 10000);
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, []);

  const choices = rooms.map<{ id?: string; name: string; detail: string }>(({ id }, i) => {
    const [here, voice] = [counts?.here[id], counts?.voice?.[id]];
    return { id, name: t(NAMES[i]), detail: here ? `${t`${here} here`}${voice ? `, ${t`${voice} in voice`}` : ""}` : "" };
  });
  choices.push({ id: privateId ?? undefined, name: t("Private room"), detail: privateId ? t("You're invited") : t("Only with your link") });

  return (
    <main className="hud bg-campus relative isolate grid min-h-dvh items-center gap-x-10 gap-y-6 overflow-clip px-[max(1.5rem,5vw)] py-4 landscape:grid-cols-2 portrait:content-center">
      <SchoolSky />
      <OtherLanguage className="absolute start-[max(1.5rem,5vw)] top-[max(0.75rem,env(safe-area-inset-top))]" />
      <h1 className="shout text-(--white) text-[min(44dvh,17vw,15rem)] landscape:self-start landscape:pt-[24dvh] portrait:text-[34vw]">{t("Recess")}</h1>
      <section aria-labelledby="room-title" className="flex w-full max-w-md flex-col gap-2.5 landscape:justify-self-end">
        <h2 id="room-title" className="shout shout-sm text-(--white)">{t("Choose a room")}</h2>
        <ul className="grid gap-2">
          {choices.map(({ id, name, detail }) => (
            <li key={id ?? "new"}>
              <Slab tone={id === first ? "tomato" : "white"} onClick={() => onEnter(id ?? crypto.randomUUID())} className="h-[clamp(3.25rem,15dvh,4.5rem)] w-full [&_.shout]:w-full [&>span]:w-full">
                <span className="flex items-center justify-between gap-3">
                  {name}
                  <span className="font-sans text-body-medium normal-case">{detail}</span>
                </span>
              </Slab>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
