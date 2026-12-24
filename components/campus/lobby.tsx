"use client";

import { RiArrowRightLine, RiBookOpenLine, RiCheckLine, RiGamepadLine, RiGroupLine, RiLockLine } from "@remixicon/react";
import dynamic from "next/dynamic";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/base/buttons/button";
import { DirectionProvider } from "@/components/foundations/direction/direction";
import { cx } from "@/utils/cx";
import { inviteFromHash, rooms } from "@/components/campus/rooms";
import { SchoolSky } from "@/components/campus/school-sky";

const Campus = dynamic(() => import("./campus").then((module) => module.Campus), {
  loading: () => <div role="status" className="dark hud font-display grid min-h-dvh place-items-center bg-background-primary-default text-title-2-bold text-text-primary">Opening the gate…</div>,
});

const icons = [RiGroupLine, RiBookOpenLine, RiGamepadLine];
function listenForInvites(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

export function Lobby() {
  const [playing, setPlaying] = useState<string | null>(null);
  const invite = useSyncExternalStore(listenForInvites, () => inviteFromHash(location.hash), () => null);

  function enter(id: string) {
    history.replaceState(history.state, "", "#voice=" + id);
    setPlaying(id);
  }

  return (
    <DirectionProvider locale="en">
      {playing && playing === invite ? (
        <Campus key={playing} invite={playing} onExit={() => setPlaying(null)} />
      ) : (
        <RoomPicker key={invite} invite={invite} onEnter={enter} />
      )}
    </DirectionProvider>
  );
}

function RoomPicker({ invite, onEnter }: { invite: string | null; onEnter: (id: string) => void }) {
  const [selected, select] = useState<string>(invite ?? rooms[0].id);
  const [counts, setCounts] = useState<Record<string, number> | null>();
  const privateId = invite && !rooms.some(({ id }) => id === invite) ? invite : null;

  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function refresh() {
      if (!document.hidden) {
        try {
          const result = await fetch("/api/rooms", { signal: controller.signal, cache: "no-store" });
          setCounts(result.ok ? await result.json() : null);
        } catch {
          if (!controller.signal.aborted) setCounts(null);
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

  const choices = rooms.map<{ id: string; name: string; icon: typeof RiGroupLine; detail: string }>(({ id, name }, i) => ({
    id, name, icon: icons[i],
    detail: counts ? `${counts[id]} in voice` : counts === null ? "Voice unavailable" : "Checking voice…",
  }));
  choices.push({
    id: privateId ?? "new", name: "Private room", icon: RiLockLine,
    detail: privateId ? "Invite link" : "Create an invite link",
  });

  return (
    <main className="dark hud font-display relative isolate flex min-h-dvh flex-col items-center justify-center overflow-clip bg-background-primary-default px-4 py-6 text-text-primary md:px-10">
      <SchoolSky />
      <div className="grid w-full max-w-5xl items-center gap-4 md:grid-cols-2 md:gap-10">
        <h1 className="text-center text-display-1-bold text-text-primary md:-translate-y-36 md:text-large-title-bold">
          <span className="inline-block -rotate-6 md:scale-150">Recess<span className="text-accent-400">.</span></span>
        </h1>
        <section aria-labelledby="room-title" className="flex w-full max-w-sm flex-col gap-5 justify-self-center rounded-3xl border border-border-button-default bg-background-primary-default p-5 shadow-2xl sm:p-7 md:justify-self-end">
          <h2 id="room-title" className="text-title-1-bold">Choose a room</h2>
          <div className="grid gap-2" role="group" aria-label="Rooms">
            {choices.map(({ id, name, icon, detail }) => {
              const chosen = selected === id;
              return (
                <Button key={id} variant="secondary" aria-pressed={chosen} onClick={() => select(id)}
                  leadingIcon={icon} trailingIcon={chosen ? RiCheckLine : undefined}
                  className={cx(
                    "font-display h-16 w-full justify-start gap-2 rounded-xl border px-4 text-start shadow-none [&>span]:flex-1 [&>span]:justify-start [&>svg]:size-6",
                    chosen
                      ? "border-accent-400 bg-accent-900/40 text-accent-400 hover:bg-accent-900/50"
                      : "border-transparent bg-background-secondary-default text-text-secondary hover:bg-background-secondary-hover",
                  )}>
                  <span className="flex flex-col items-start">
                    <span className="text-headline-semibold text-text-primary">{name}</span>
                    <span className="text-caption-1-medium text-text-secondary">{detail}</span>
                  </span>
                </Button>
              );
            })}
          </div>
          <div className="flex flex-col items-center gap-2.5">
            <Button trailingIcon={RiArrowRightLine} onClick={() => onEnter(selected === "new" ? crypto.randomUUID() : selected)}
              className="font-display h-12 w-full rounded-xl text-headline-semibold">
              {selected === "new" ? "Create private room" : "Enter room"}
            </Button>
            <p className="text-center text-body-2-regular text-text-secondary">Join voice inside to talk in the same area.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
