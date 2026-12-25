"use client";
// The lockers: what you look like, and what your friends call you. You see it on yourself in the room.

import { RiArrowGoForwardLine, RiDiceLine } from "@remixicon/react";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { Radio, RadioGroup } from "react-aria-components";
import { Switch } from "@/components/base/switch/switch";
import { cx } from "@/utils/cx";
import { Field, Scroll } from "./laptop/parts";
import { FOUND, useSaved } from "./laptop/saved";
import { cleanName, type Profile } from "./meet";
import { changed, CLOTHES, COLORED, EXTRAS, EYES, FACES, FEET, GLASSES, HAIRS, HATS, LEGS, type Look, MEMES, OUTFITS, PETS, PRINTS, SIZES, SKINS, STYLES, WEARS } from "./people";
import { later, t, tx } from "./say";
import { Katla } from "./together";
import { Face, Quick, Slab } from "./ui";
import { useCover, useFaces } from "./use-room";
import type { World } from "./world";

export type Me = Profile<Look>;
type Change = (to: (me: Me) => Me) => void;
type Part = Parameters<typeof useFaces>[1];

const TABS = [later("You"), later("Hair"), later("Head"), later("Top"), later("Legs"), later("Extra")] as const;
/** What the choices are called. */
const NAMES: Record<string, string> = {
  none: later("nothing"), plain: later("plain"),
  // Hair
  short: later("short"), spiky: later("spiky"), buzz: later("very short"), curls: later("curls"), afro: later("afro"), long: later("long"), wavy: later("wavy"), ponytail: later("ponytail"), bun: later("bun"), braids: later("braids"), headscarf: later("headscarf"),
  // Face and head
  freckles: later("freckles"), rosy: later("rosy cheeks"), plaster: later("plaster"), moustache: later("curly moustache"), whiskers: later("cat whiskers"),
  cap: later("cap"), beanie: later("beanie"), bucket: later("bucket hat"), kippah: later("kippah"), headphones: later("headphones"), crown: later("crown"),
  burger: later("heart burger"), cone: later("traffic cone"), duck: later("rubber duck"), propeller: later("propeller cap"), frog: later("frog hat"),
  bluehead: later("blue guy"), raccoon: later("round raccoon"), loaf: later("sleepy cat"), tv: later("TV head"), lights: later("traffic light"), plunger: later("plunger"),
  round: later("round"), square: later("square"), sun: later("sunglasses"), pixel: later("deal with it"), heart: later("hearts"), googly: later("googly eyes"),
  // Clothes
  tee: later("T-shirt"), hoodie: later("hoodie"), sweater: later("sweater"), jersey: later("jersey"), jacket: later("jacket"), overalls: later("overalls"),
  stripes: later("stripes"), block: later("one wide stripe"), bolt: later("lightning bolt"), smile: later("smiley"), ten: later("number ten"),
  mfc: later("MFC burger"), sixseven: later("six seven"), yalla: later("yalla"), error: later("homework not found"), penguin: later("lonely penguin"), cat: later("silly cat"), stonks: later("stonks"), michael: later("Michael's face"), blot: later("Blot"),
  aura: later("define aura"), chic: later("kinda chic"), monday: later("grr, Monday"), dog: later("chill dog"), shark: later("shark in sneakers"),
  jeans: later("jeans"), joggers: later("joggers"), shorts: later("shorts"), skirt: later("skirt"), sneakers: later("sneakers"), hightops: later("high tops"), boots: later("boots"),
  backpack: later("backpack"), scarf: later("scarf"), cape: later("cape"), chain: later("gold chain"), wings: later("paper wings"), ring: later("duck swim ring"),
  sax: later("saxophone"), chocolate: later("chocolate bar"), croissant: later("croissant bag"), bigburger: later("giant burger"),
  ginger: later("ginger cat"), tuxedo: later("tuxedo cat"), snow: later("snow cat"),
  // Colours of clothes, hair and eyes
  "#efb13c": later("yellow"), "#e2654f": later("coral"), "#b8344a": later("red"), "#ef8fa3": later("pink"), "#6a55a8": later("purple"), "#4c8fd0": later("blue"), "#33405f": later("navy"), "#2f7f86": later("teal"), "#5f9f78": later("green"), "#3f5a48": later("dark green"), "#8a5a3c": later("brown"), "#f3ead8": later("cream"), "#9aa0a8": later("grey"), "#24262e": later("black"),
  "#1f1719": later("black"), "#2a1a1c": later("very dark brown"), "#4b2a20": later("dark brown"), "#7a4a2b": later("brown"), "#b5522b": later("ginger"), "#c2703a": later("copper"), "#e6c069": later("blond"), "#d9d2c5": later("silver"), "#c8455f": later("raspberry"),
  "#5b3622": later("dark brown"), "#8a5a2b": later("light brown"), "#5d7a45": later("green"), "#3f7f94": later("blue"), "#5b6b80": later("grey"),
};
const HEIGHTS = [later("Short"), later("Medium"), later("Tall")];
const BUILDS = [later("Slim"), later("Medium"), later("Broad")];
const nameOf = (of: keyof Look, value: string | number) =>
  of === "skin" && !(value in NAMES) ? t`${SKINS.indexOf(String(value)) + 1} of ${SKINS.length - 1}, light to dark` : t(of === "tall" ? HEIGHTS[+value] : of === "wide" ? BUILDS[+value] : NAMES[value]);

const KINDS = [later("Memes"), later("Classic")];
const MANY = 12; // more than this is too much to look through at once

/** Pictures of you with each of them. A long list shows the jokes or the others. */
function Pick<K extends keyof Look>({ label, of, list, look, wear, part = "face" }: { label: string; of: K; list: readonly Look[K][]; look: Look; wear: (part: Partial<Look>) => void; part?: Part }) {
  const [kind, setKind] = useState(look[of] === list[0] || MEMES.includes(look[of]) ? 0 : 1);
  const jokes = MEMES.filter((v): v is Look[K] => list.includes(v as Look[K]));
  const others = list.slice(1).filter((v) => !MEMES.includes(v));
  const split = list.length > MANY;
  const shown = [list[0], ...(split && kind ? [] : jokes), ...(split && !kind ? [] : others)];
  const pictures = useFaces(shown.map((value) => changed(look, { [of]: value })), part);
  return (
    <RadioGroup aria-label={label} orientation="horizontal" value={String(look[of])} onChange={(to) => wear({ [of]: list.find((v) => String(v) === to) })} className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Title now={nameOf(of, look[of])}>{label}</Title>
        {split ? (
          <span className="flex shrink-0">
            {KINDS.map((name, i) => <Slab key={name} size="s" aria-pressed={kind === i} tone={kind === i ? "ink" : "white"} onClick={() => setKind(i)}>{t(name)}</Slab>)}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {shown.map((value, i) => (
          <Radio
            key={String(value)}
            value={String(value)}
            aria-label={nameOf(of, value)}
            className={({ isSelected, isFocusVisible }) =>
              cx("cursor-pointer border-b-6 border-transparent pb-1 outline-none hover:border-(--ink)/30", isSelected && "border-(--tomato) hover:border-(--tomato)", isFocusVisible && "ring-2 ring-border-focus-ring")
            }
          >
            <Face src={pictures[i]} className="size-16" />
          </Radio>
        ))}
      </div>
    </RadioGroup>
  );
}

function Colors({ label, of, list = CLOTHES, look, wear }: { label: string; of: keyof Look; list?: string[]; look: Look; wear: (part: Partial<Look>) => void }) {
  return (
    <RadioGroup aria-label={label} orientation="horizontal" value={String(look[of])} onChange={(to) => wear({ [of]: to })} className="flex flex-col gap-2">
      <Title now={nameOf(of, look[of])}>{label}</Title>
      <div className="-mx-1 flex flex-wrap">
        {list.map((color) => (
          <Radio key={color} value={color} aria-label={nameOf(of, color)} className="group cursor-pointer p-1 outline-none">
            {({ isSelected, isFocusVisible }) => (
              <span
                style={{ backgroundColor: color }}
                className={cx("block h-10 w-9 border-2 border-(--ink)/20 group-hover:border-(--ink)/70", isSelected && "border-4 border-(--ink) shadow-[inset_0_0_0_3px_var(--white)]", isFocusVisible && "ring-3 ring-border-focus-ring")}
              />
            )}
          </Radio>
        ))}
      </div>
    </RadioGroup>
  );
}

/** `now` is what is on, in words: the pictures are small. */
const Title = ({ now, children }: { now?: string; children: ReactNode }) => (
  <span className="flex flex-wrap items-baseline gap-x-2 pt-1">
    <span className="shout shout-xs">{children}</span>
    <span className="text-body-medium text-text-secondary">{now}</span>
  </span>
);

const one = <V,>(list: readonly V[]) => list[Math.floor(Math.random() * list.length)];
/** Somebody new, but still you: skin, eyes and size stay. */
const surprise = (look: Look): Look => ({
  ...look,
  hair: one(HAIRS), style: one(STYLES), wear: one(WEARS), top: one(CLOTHES), print: one(PRINTS), second: one(CLOTHES), legs: one(LEGS), pants: one(CLOTHES), feet: one(FEET), shoes: one(CLOTHES),
  hat: Math.random() < 0.5 ? "none" : one(HATS), hatColor: one(CLOTHES), glasses: Math.random() < 0.6 ? "none" : one(GLASSES), extra: Math.random() < 0.5 ? "none" : one(EXTRAS), extraColor: one(CLOTHES),
});

export function Wardrobe({ world, me, change }: { world: RefObject<World | null>; me: Me; change: Change }) {
  const panel = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Top");
  const [typed, setTyped] = useState(me.name);
  const { look } = me;
  const [found] = useSaved(FOUND, false, (v) => v === true);
  const wear = (part: Partial<Look>) => change((now) => ({ ...now, look: changed(now.look, part) }));
  const all = { look, wear };

  return (
    // The outer box is what covers the picture: all of its height beside you, or the lower part of a phone
    <div ref={panel} className="pointer-events-none absolute inset-x-0 bottom-0 flex h-[56dvh] flex-col landscape:inset-y-0 landscape:start-auto landscape:h-auto landscape:w-[56%] landscape:max-w-128">
      <section aria-label={t("What you look like")} className="hud paper paper-white poster pointer-events-auto flex min-h-0 flex-1 flex-col gap-2 pt-7 landscape:ps-10 landscape:pt-0">
        <div className="flex">
          <Quick label={t("Surprise me")} letter="R" tone="marigold" onClick={() => wear(surprise(look))} className="h-15 flex-1">
            <span className="flex items-center gap-2"><RiDiceLine aria-hidden /><span className="shout shout-sm">{t("Surprise me")}</span></span>
          </Quick>
          <Quick label={t("Turn round")} letter="T" tone="sky" onClick={() => world.current?.turnRound()} className="h-15">
            <RiArrowGoForwardLine aria-hidden />
          </Quick>
        </div>
        <div role="group" aria-label={t("What to change")} className="flex flex-wrap px-3">
          {TABS.map((name) => (
            <Slab key={name} size="s" aria-pressed={tab === name} tone={tab === name ? "ink" : "white"} onClick={() => setTab(name)} className="flex-1 px-1">{t(name)}</Slab>
          ))}
        </div>
        <Scroll key={tab} className="flex flex-col gap-5 px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))] *:shrink-0">
          {tab === "You" ? (
            <>
              <Field
                label={t("Name")}
                maxLength={14}
                value={typed}
                onChange={(to) => {
                  setTyped(to);
                  const name = cleanName(to);
                  if (name) change((now) => ({ ...now, name }));
                }}
                onBlur={() => setTyped(me.name)}
                inputDir="auto"
              />
              <Colors label={t("Skin")} of="skin" list={SKINS} {...all} />
              <Pick label={t("Face")} of="face" list={FACES} {...all} />
              <Colors label={t("Eyes")} of="eyes" list={EYES} {...all} />
              <Pick label={t("Height")} of="tall" list={SIZES} part="body" {...all} />
              <Pick label={t("Build")} of="wide" list={SIZES} part="body" {...all} />
              <Switch size="lg" isSelected={!me.shy} onChange={(on) => change((now) => ({ ...now, shy: !on }))} className="min-h-11 w-full flex-row-reverse justify-between">
                <span className="flex flex-col">
                  <span className="text-title-3-semibold">{tx("{0} on me", <Katla key="k" />)}</span>
                  <span className="text-body-regular text-text-secondary">{t("Off means nobody can call one on you.")}</span>
                </span>
              </Switch>
            </>
          ) : tab === "Hair" ? (
            <>
              <Pick label={t("Style")} of="style" list={STYLES} {...all} />
              <Colors label={look.style === "headscarf" ? t("Scarf colour") : t("Colour")} of="hair" list={look.style === "headscarf" ? CLOTHES : HAIRS} {...all} />
            </>
          ) : tab === "Head" ? (
            <>
              <Pick label={t("On your head")} of="hat" list={HATS} {...all} />
              {look.hat === "none" || COLORED.includes(look.hat) ? null : <Colors label={t("Its colour")} of="hatColor" {...all} />}
              <Pick label={t("Glasses")} of="glasses" list={GLASSES} {...all} />
            </>
          ) : tab === "Top" ? (
            <>
              <Outfits look={look} wear={wear} />
              <Pick label={t("Top")} of="wear" list={WEARS} part="top" {...all} />
              <Colors label={t("Colour")} of="top" {...all} />
              <Pick label={t("Print")} of="print" list={PRINTS} part="top" {...all} />
              <Colors label={t("Second colour")} of="second" {...all} />
            </>
          ) : tab === "Legs" ? (
            <>
              <Pick label={t("Bottoms")} of="legs" list={LEGS} part="legs" {...all} />
              <Colors label={t("Colour")} of="pants" {...all} />
              <Pick label={t("Shoes")} of="feet" list={FEET} part="feet" {...all} />
              <Colors label={t("Shoe colour")} of="shoes" {...all} />
            </>
          ) : (
            <>
              {found || look.pet !== "none" ? <Pick label={t("Your cat")} of="pet" list={PETS} {...all} /> : null}
              <Pick label={t("To carry or wear")} of="extra" list={EXTRAS} part="extra" {...all} />
              {look.extra === "none" || COLORED.includes(look.extra) ? null : <Colors label={t("Its colour")} of="extraColor" {...all} />}
            </>
          )}
        </Scroll>
      </section>
    </div>
  );
}

const READY = [later("Yellow hoodie"), later("Red jacket"), later("Blue overalls"), later("Number ten"), later("MFC fan"), later("Six seven"), later("Pool party"), later("Frog"), later("Homework not found"), later("As an AI..."), later("Kinda chic"), later("Chocolate heist")];
/** The jokes first, and the newest of them before the others. */
const ORDER = [9, 10, 11, 4, 5, 6, 7, 8, 0, 1, 2, 3];

/** Ready to go, on your own body. Your own hat, glasses and bag stay, unless they were a joke or this comes with others. */
function Outfits({ look, wear }: { look: Look; wear: (part: Partial<Look>) => void }) {
  const swap = <V,>(mine: V, its: V) => (its === "none" && !MEMES.includes(mine) ? mine : its);
  const outfits = ORDER.map((i): Partial<Look> => {
    const { wear: top, top: color, print, second, legs, pants, feet, shoes, hat, glasses, extra } = OUTFITS[i];
    return { wear: top, top: color, print, second, legs, pants, feet, shoes, hat: swap(look.hat, hat), glasses: swap(look.glasses, glasses), extra: swap(look.extra, extra) };
  });
  const on = outfits.findIndex((outfit) => Object.entries(outfit).every(([key, value]) => look[key as keyof Look] === value));
  const pictures = useFaces(outfits.map((outfit) => ({ ...look, ...outfit })), "body");
  return (
    <div role="group" aria-label={t("Outfits")} className="flex flex-col gap-2">
      <Title now={on < 0 ? undefined : t(READY[ORDER[on]])}>{t("Outfits")}</Title>
      <div className="flex flex-wrap gap-2">
        {outfits.map((outfit, i) => (
          <button
            key={i}
            type="button"
            aria-label={t(READY[ORDER[i]])}
            aria-pressed={i === on}
            onClick={() => wear(outfit)}
            className={cx("cursor-pointer border-b-6 border-transparent pb-1 outline-none hover:border-(--ink)/30 focus-visible:ring-2 focus-visible:ring-border-focus-ring", i === on && "border-(--tomato) hover:border-(--tomato)")}
          >
            <Face src={pictures[i]} className="size-16" />
          </button>
        ))}
      </div>
    </div>
  );
}
