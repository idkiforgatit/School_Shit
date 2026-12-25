"use client";

import { type ReactNode, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { Radio, RadioGroup } from "@/components/base/radio/radio";
import { Slider } from "@/components/base/slider/slider";
import { Switch, type SwitchProps } from "@/components/base/switch/switch";
import { isRecord, SETTINGS, useSaved } from "./laptop/saved";
import { playOn, setVolume } from "./piano-sound";
import { micLevel, tryMic, tuneVoice } from "./sound-line";
import { setNature, sounds } from "./sounds";
import { Sheet } from "./quiz-panel";
import { type Lang, later, speak, t } from "./say";
import { Slab } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

type Settings = {
  /** Until you choose, it is what your browser speaks. */
  lang?: Lang;
  big: boolean;
  calm: boolean;
  /** How fast dragging looks round you, 1 being normal. */
  look: number;
  /** How loud the game is, 0 to 1, and your friends, 0 to 2. */
  volume: number;
  voices: number;
  /** Wind, birds and pipes. */
  nature: boolean;
  /** The ids of the speaker and the microphone, "" for the ones of the device. */
  speaker: string;
  mic: string;
  /** How strong your microphone is, up to 2, and whether it leaves out the noise round you. */
  strength: number;
  clean: boolean;
};
const START: Settings = { big: false, calm: false, look: 1, volume: 1, voices: 1, nature: true, speaker: "", mic: "", strength: 1, clean: true };
const check = (v: unknown): Settings | undefined => {
  if (!isRecord(v)) return;
  const number = (key: "look" | "volume" | "voices" | "strength", from: number, to: number) => (typeof v[key] === "number" && Number.isFinite(v[key]) ? Math.min(to, Math.max(from, v[key])) : START[key]);
  return {
    lang: v.lang === "he" || v.lang === "en" ? v.lang : undefined,
    big: v.big === true,
    calm: v.calm === true,
    look: number("look", 0.4, 2),
    volume: v.quiet === true ? 0 : number("volume", 0, 1), // it was only on or off before
    voices: number("voices", 0, 2),
    nature: v.nature !== false,
    speaker: typeof v.speaker === "string" ? v.speaker : "",
    mic: typeof v.mic === "string" ? v.mic : "",
    strength: number("strength", 0.2, 2),
    clean: v.clean !== false,
  };
};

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
export function useOnPage({ lang, big, calm, look, volume, voices, nature, speaker, mic, strength, clean }: ReturnType<typeof useSettings>) {
  useLayoutEffect(() => {
    const page = document.documentElement;
    page.lang = lang;
    page.dir = lang === "he" ? "rtl" : "ltr";
    page.toggleAttribute("data-big", big);
    page.toggleAttribute("data-calm", calm);
    page.dataset.look = String(look);
  }, [lang, big, calm, look]);
  useLayoutEffect(() => setVolume(volume ** 2), [volume]); // half way sounds half as loud
  useLayoutEffect(() => setNature(nature), [nature]);
  useLayoutEffect(() => tuneVoice({ mic, clean, strength, voices }), [mic, clean, strength, voices]);
  useLayoutEffect(() => void playOn(speaker), [speaker]);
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

const TABS = [later("Game"), later("Sound"), later("Microphone")];

/** `talking` is whether you are in voice, so friends hear what you try. */
export function SettingsSheet({ world, talking, onDone }: { world: RefObject<World | null>; talking: boolean; onDone: () => void }) {
  const [tab, setTab] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onDone();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [onDone]);
  return (
    <Sheet ref={panel} label={t("Settings")} title={t("Settings")} small actions={<Slab tone="tomato" onClick={onDone}>{t("Done")}</Slab>}>
      <div role="group" aria-label={t("Settings")} className="flex">
        {TABS.map((name, i) => <Slab key={name} size="s" aria-pressed={tab === i} tone={tab === i ? "ink" : "white"} onClick={() => setTab(i)} className="flex-1 px-1">{t(name)}</Slab>)}
      </div>
      {tab === 0 ? <Play /> : tab === 1 ? <Sound /> : <Mic talking={talking} />}
    </Sheet>
  );
}

function Play() {
  const { lang, big, calm, look, set } = useSettings();
  const always = useSyncExternalStore(never, still, () => false);
  return (
    <>
      <div role="group" aria-label={t("Language")} className="flex flex-wrap">
        {LANGS.map(([id, name]) => (
          <Slab key={id} lang={id} tone={lang === id ? "marigold" : "white"} aria-pressed={lang === id} onClick={() => set({ lang: id })} className="min-w-32">{name}</Slab>
        ))}
      </div>
      <Level label={t("Speed of looking around")} value={look} from={0.4} to={2} onChange={(value) => set({ look: value })} />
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
      </div>
    </>
  );
}

const canChoose = () => "setSinkId" in AudioContext.prototype;

function Sound() {
  const { volume, voices, nature, speaker, set } = useSettings();
  const [named, ask] = useDevices("audiooutput");
  const chooses = useSyncExternalStore(never, canChoose, () => false);
  return (
    <>
      <Level label={t("Game volume")} value={volume} to={1} onChange={(value) => set({ volume: value })} onChangeEnd={() => sounds.pop()} />
      <Level label={t("Friends' volume")} value={voices} to={2} onChange={(value) => set({ voices: value })} />
      <Choice isSelected={nature} onChange={(on) => set({ nature: on })}>{t("Wind and birds")}</Choice>
      {chooses ? <Devices label={t("Speaker")} show={t("Show my speakers")} list={named} value={speaker} ask={ask} onChange={(id) => set({ speaker: id })} />
        : <p className="text-body-regular text-text-secondary">{t("This browser plays on the speaker that your device uses.")}</p>}
    </>
  );
}

function Mic({ talking }: { talking: boolean }) {
  const { mic, strength, clean, set } = useSettings();
  const [named, ask, look] = useDevices("audioinput");
  const [now, setNow] = useState<"listen" | "play">();
  const [said, setSaid] = useState("");
  const trying = useRef<AbortController>(null);
  useEffect(() => () => trying.current?.abort(), []);
  const start = async () => {
    const { signal } = (trying.current = new AbortController());
    setSaid("");
    try {
      const heard = await tryMic((step) => {
        setNow(step);
        void look(); // now it may know their names
      }, signal);
      if (!heard) setSaid(t("It heard nothing. Choose another microphone or make it stronger."));
    } catch {
      setSaid(t("Your microphone is blocked. Allow it in the browser."));
    }
    setNow(undefined);
  };
  return (
    <>
      <Devices label={t("Microphone")} show={t("Show my microphones")} list={named} value={mic} ask={ask} onChange={(id) => set({ mic: id })} />
      <Level label={t("Microphone strength")} value={strength} from={0.2} to={2} onChange={(value) => set({ strength: value })} />
      <Meter />
      {talking ? <p className="text-body-regular text-text-secondary">{t("You are in voice, so your friends hear you now.")}</p> : (
        <div className="flex flex-wrap items-center gap-3">
          <Slab tone="marigold" disabled={!!now} onClick={() => void start()}>{now === "listen" ? t("Say something") : now === "play" ? t("This is you") : t("Try it")}</Slab>
          <p role="status" className="min-w-0 flex-1 basis-48 text-body-regular text-text-secondary">{said || t("Talk for four seconds, then you hear yourself.")}</p>
        </div>
      )}
      <Choice isSelected={clean} note={t("Fans, typing and other noise around you.")} onChange={(on) => set({ clean: on })}>{t("Leave out noise")}</Choice>
    </>
  );
}

/** The microphones or speakers that have a name: a browser only tells those once you let it use the microphone. `ask` asks for that. */
function useDevices(kind: MediaDeviceKind) {
  const [all, setAll] = useState<MediaDeviceInfo[]>([]);
  const look = useCallback(async () => setAll((await navigator.mediaDevices?.enumerateDevices().catch(() => [])) ?? []), []);
  useEffect(() => {
    const first = setTimeout(look);
    navigator.mediaDevices?.addEventListener("devicechange", look);
    return () => {
      clearTimeout(first);
      navigator.mediaDevices?.removeEventListener("devicechange", look);
    };
  }, [look]);
  const ask = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    await look();
    void playOn();
  };
  return [all.filter((d) => d.kind === kind && d.label && !["", "default", "communications"].includes(d.deviceId)), ask, look] as const;
}

function Devices({ label, show, list, value, ask, onChange }: { label: string; show: string; list: MediaDeviceInfo[]; value: string; ask: () => Promise<void>; onChange: (id: string) => void }) {
  const [refused, setRefused] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <p className="text-title-3-semibold">{label}</p>
      {list.length ? (
        <RadioGroup aria-label={label} value={list.some((d) => d.deviceId === value) ? value : ""} onChange={onChange} className="gap-0">
          {[{ deviceId: "", label: t("Automatic") }, ...list].map((d) => (
            <Radio key={d.deviceId} value={d.deviceId} className="min-h-11 gap-3"><bdi className="text-headline-medium">{d.label}</bdi></Radio>
          ))}
        </RadioGroup>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Slab size="s" onClick={() => ask().then(() => setRefused(false), () => setRefused(true))}>{show}</Slab>
          <p role="status" className="min-w-0 flex-1 basis-48 text-body-regular text-text-secondary">{refused ? t("Your microphone is blocked. Allow it in the browser.") : t("The browser asks for your microphone first.")}</p>
        </div>
      )}
    </div>
  );
}

/** How loud your microphone hears you. */
function Meter() {
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let [frame, shown] = [0, 0];
    const draw = () => {
      shown = Math.max(micLevel(), shown * 0.92);
      if (bar.current) bar.current.style.inlineSize = `${shown * 100}%`;
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <span aria-hidden className="block h-3 w-full overflow-hidden rounded-full bg-background-tertiary-default">
      <span ref={bar} className="block h-full rounded-full bg-accent-500" />
    </span>
  );
}

function Level({ label, value, from = 0, to, onChange, onChangeEnd }: { label: string; value: number; from?: number; to: number; onChange: (value: number) => void; onChangeEnd?: () => void }) {
  return (
    <Slider
      label={<span className="-mx-2.5 flex justify-between gap-4 text-title-3-semibold">{label}<span className="tabular-nums">{Math.round(value * 100)}%</span></span>}
      thumbLabel={label}
      showTooltip={false}
      value={value}
      minValue={from}
      maxValue={to}
      step={0.05}
      formatOptions={{ style: "percent" }}
      onChange={onChange}
      onChangeEnd={onChangeEnd}
      className="gap-0 px-2.5" // room for the thumb at both ends
    />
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
