"use client";
// Who you talk with: whoever is near you, or a group of your own.

import { useEffect } from "react";
import { t, tx } from "./say";
import { Card } from "./together";
import { Face, Slab, useKey } from "./ui";
import type { Together } from "./use-friends";
import { useFaces } from "./use-room";
import type { Voice } from "./use-voice";

export function VoiceSheet({ voice, together, onDone }: { voice: Voice; together: Together; onDone: () => void }) {
  const { party, say, ringing } = together;
  const friends = together.mates.filter((m) => m.id > 0);
  const faces = useFaces(friends.map((m) => m.look));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onDone]);
  return (
    <Card
      mine
      label={t("Voice")}
      tone="white"
      title={party.length ? t("Your group") : t("Nearby")}
      more={<Slab size="s" onClick={onDone}>{t("Close")}</Slab>}
      actions={
        <>
          {party.length ? <Slab onClick={() => say({ kind: "quit" })}>{t("Leave group")}</Slab> : null}
          <Slab tone="ink" onClick={() => { voice.leave(); onDone(); }}>{t("Leave voice")}</Slab>
        </>
      }
    >
      <p className="text-title-3-medium">
        {party.length ? t("Only your group hears you, wherever you are.") : friends.length ? t("You hear whoever is close. Invite friends to talk in a group.") : t("Nobody is here yet. Invite friends from the menu.")}
      </p>
      <ul aria-label={t("Friends")} className="flex max-h-[34dvh] flex-col gap-2 overflow-y-auto overscroll-contain empty:hidden">
        {friends.map(({ id, name }, i) => {
          const [here, hushed] = [party.includes(id), voice.hushed.includes(id)];
          return (
            <li key={id} className="flex items-center gap-2">
              <Face src={faces[i]} className="size-11 shrink-0" />
              <span dir="auto" className="min-w-0 flex-1 truncate text-headline-semibold">{name}</span>
              <Slab size="s" aria-pressed={hushed} aria-label={hushed ? t`Hear ${name} again` : t`Mute ${name}`} onClick={() => voice.hush(id)}>{hushed ? t("Unmute") : t("Mute")}</Slab>
              <Slab size="s" tone={here ? "green" : "marigold"} disabled={here || ringing.includes(id)} aria-label={here ? undefined : t`Invite ${name} to your group`} onClick={() => together.ring(id)} className="min-w-24">
                {here ? t("In group") : ringing.includes(id) ? t("Asked") : t("Invite")}
              </Slab>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Somebody wants you in their group. */
export function Ringing({ voice, together }: { voice: Voice; together: Together }) {
  const { rung, answer, name } = together;
  const yes = () => {
    answer(true);
    void voice.join(); // your tap also lets the browser ask for the microphone
  };
  useKey("KeyJ", (down) => down && rung && yes());
  useKey("KeyN", (down) => down && rung && answer(false));
  if (!rung) return null;
  return (
    <Card
      label={t("A voice group")}
      tone="green"
      title={tx("{0} wants to talk", <bdi key="who">{name(rung.by)}</bdi>)}
      actions={
        <>
          <Slab tone="tomato" letter="J" onClick={yes} className="h-16 grow-2">{t("Join group")}</Slab>
          <Slab tone="ink" letter="N" onClick={() => answer(false)} className="h-16">{t("Not now")}</Slab>
        </>
      }
    >
      <p className="text-title-3-medium">{t("Only who is in the group can hear it.")}</p>
    </Card>
  );
}
