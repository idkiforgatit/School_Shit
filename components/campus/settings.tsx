"use client";

import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { Switch, type SwitchProps } from "@/components/base/switch/switch";
import { isRecord, SETTINGS, useSaved } from "./laptop/saved";
import { hush } from "./piano-sound";
import { sounds } from "./sounds";
import { Sheet } from "./quiz-panel";
import { type Lang, speak, t } from "./say";
import { Slab } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

type Settings = {
  /** Until you choose, it is what your browser speaks. */
  lang?: Lang;
  big: boolean;
  calm: boolean;
  quiet: boolean;
};
const START: Settings = { big: false, calm: false, quiet: false };
const check = (v: unknown): Settings | undefined =>
  isRecord(v) ? { lang: v.lang === "he" || v.lang === "en" ? v.lang : undefined, big: v.big === true, calm: v.calm === true, quiet: v.quiet === true } : undefined;

const never = () => () => {};
const mine = (): Lang => (/^(he|iw)\b/.test(navigator.language) ? "he" : "en");
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How somebody wants the game. Call it before `t`: it also sets the language. */
export function useSettings() {
  const [saved, save] = useSaved(SETTINGS, START, check);
  const browser = useSyncExternalStore(never, mine, () => "en" as const);
  const lang = saved.lang ?? browser;
  speak(lang);
  return { ...saved, lang, set: (to: Partial<Settings>) => save((now) => ({ ...now, ...to })) };
}

/** Puts them on the page. */
export function useOnPage({ lang, big, calm, quiet }: ReturnType<typeof useSettings>) {
  useLayoutEffect(() => {
    const page = document.documentElement;
    page.lang = lang;
    page.dir = lang === "he" ? "rtl" : "ltr";
    page.toggleAttribute("data-big", big);
    page.toggleAttribute("data-calm", calm);
    hush(quiet);
  }, [lang, big, calm, quiet]);
  useEffect(() => {
    const tap = (e: MouseEvent) => (e.target as Element).closest?.("button, [role=button], a[href]") && sounds.tap();
    addEventListener("click", tap, true);
    return () => removeEventListener("click", tap, true);
  }, []);
}

const LANGS = [["en", "English"], ["he", "עברית"]] as const;

/** The other language, by its own name. */
export function OtherLanguage({ className }: { className?: string }) {
  const { lang, set } = useSettings();
  const [id, name] = LANGS[lang === "en" ? 1 : 0];
  return <Slab size="s" tone="ink" lang={id} onClick={() => set({ lang: id })} className={className}>{name}</Slab>;
}

export function SettingsSheet({ world, onDone }: { world: RefObject<World | null>; onDone: () => void }) {
  const { lang, big, calm, quiet, set } = useSettings();
  const always = useSyncExternalStore(never, still, () => false);
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onDone]);
  return (
    <Sheet ref={panel} label={t("Settings")} title={t("Settings")} small actions={<Slab tone="tomato" onClick={onDone}>{t("Done")}</Slab>}>
      <div role="group" aria-label={t("Language")} className="flex flex-wrap">
        {LANGS.map(([id, name]) => (
          <Slab key={id} lang={id} tone={lang === id ? "marigold" : "white"} aria-pressed={lang === id} onClick={() => set({ lang: id })} className="min-w-32">{name}</Slab>
        ))}
      </div>
      <div className="flex flex-col">
        <Choice isSelected={big} onChange={(on) => set({ big: on })}>{t("Bigger text")}</Choice>
        <Choice
          isSelected={calm || always}
          isDisabled={always}
          note={always ? t("Your device already asks for this.") : t("No shaking or bouncing. The school loads again.")}
          onChange={(on) => {
            set({ calm: on });
            location.reload(); // the 3D school reads it once, when it is built
          }}
        >
          {t("Less motion")}
        </Choice>
        <Choice isSelected={!quiet} note={t("Voice chat has its own button.")} onChange={(on) => set({ quiet: !on })}>{t("Game sounds")}</Choice>
      </div>
    </Sheet>
  );
}

function Choice({ note, children, ...props }: Omit<SwitchProps, "children"> & { note?: string; children: ReactNode }) {
  return (
    <Switch size="lg" className="min-h-14 gap-4 py-1.5" {...props}>
      <span className="block text-title-3-semibold">{children}</span>
      {note ? <span className="block text-body-regular text-text-secondary">{note}</span> : null}
    </Switch>
  );
}
