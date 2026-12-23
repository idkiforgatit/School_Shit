"use client";

import { RiAddLine, RiDoorOpenLine, RiFlagLine, RiGraduationCapLine, RiLink } from "@remixicon/react";
import { type ReactNode, useState } from "react";
import type { ButtonProps } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { InputOtp } from "@/components/base/input-otp/input-otp";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Slider } from "@/components/base/slider/slider";
import { Switch } from "@/components/base/switch/switch";
import { OUTFITS } from "@/components/campus/people";
import { AnswerButton, Dock, DockButton, Face, HandIcon, MicButton, NameTag, TouchButton } from "@/components/campus/ui";
import { useFaces } from "@/components/campus/use-room";
import { cx } from "@/utils/cx";

const ROLES: { variant: ButtonProps["variant"]; name: string; use: string; label: string; icon: ButtonProps["leadingIcon"] }[] = [
  { variant: "primary", name: "Main", use: "The one thing to do next. Never two on a screen.", label: "Join class", icon: RiGraduationCapLine },
  { variant: "secondary", name: "Normal", use: "Everything else you can tap.", label: "Copy invite", icon: RiLink },
  { variant: "ghost", name: "Light", use: "Extra things, next to a main button.", label: "Add a friend", icon: RiAddLine },
  { variant: "danger", name: "Careful", use: "Only for things that affect someone else.", label: "Report", icon: RiFlagLine },
];

const COLORS = [
  { swatch: "bg-campus", name: "Plum", use: "The room" },
  { swatch: "bg-background-primary-default", name: "White", use: "Bars and cards" },
  { swatch: "bg-background-secondary-default", name: "Light grey", use: "Buttons in a bar" },
  { swatch: "bg-accent-600", name: "Blue", use: "The main action, and you" },
  { swatch: "bg-state-success-base", name: "Lime", use: "A right answer" },
  { swatch: "bg-background-tertiary-error", name: "Red", use: "Your mic is off" },
];

const REASONS = [
  {
    found: "Teenagers dislike things that feel childish, garish or busy.",
    so: "The controls stay calm. The fun is in the room, the characters and how icons move.",
    source: "Nielsen Norman Group, 100 teenagers",
    href: "https://www.nngroup.com/articles/usability-of-websites-for-teenagers/",
  },
  {
    found: "When buttons don't look like buttons, people spend 22% longer on the page.",
    so: "Every button has a fill or an edge, so you never have to guess.",
    source: "Nielsen Norman Group, 71 adults",
    href: "https://www.nngroup.com/articles/flat-ui-less-attention-cause-uncertainty/",
  },
  {
    found: "A bigger, bolder Send button was spotted four times faster.",
    so: "Each bar has one blue button, and it is wider than the rest.",
    source: "Google, about its own design system",
    href: "https://design.google/library/expressive-material-design-google-research",
  },
  {
    found: "A button feels worse when you see it react later than about a tenth of a second.",
    so: "The press starts the moment you touch it.",
    source: "Kaaresoja and others, touchscreen experiment",
    href: "https://doi.org/10.1145/2611387",
  },
  {
    found: "Bright, strong colours make people more alert.",
    so: "Each strong colour has one job, so it means something when you see it.",
    source: "Wilms and Oberfeld, 62 people",
    href: "https://pubmed.ncbi.nlm.nih.gov/28612080/",
  },
  {
    found: "People form an opinion of a page within 50 milliseconds, and prefer simple, familiar ones.",
    so: "Normal shapes in normal places.",
    source: "Google and the University of Basel",
    href: "https://research.google/blog/users-love-simple-and-familiar-designs-why-websites-need-to-make-a-great-first-impression/",
  },
];

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-title-1-semibold">{title}</h2>
        {note ? <p className="max-w-prose text-headline-regular text-text-secondary">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** Every control in the app, made from the same components the rooms use. */
export function Kit() {
  const face = useFaces();
  const [muted, setMuted] = useState(false);
  const [waves, setWaves] = useState(0);
  const [outfit, setOutfit] = useState(0);
  const [hand, setHand] = useState(false);
  const [line, setLine] = useState("What should we do first?");
  const [round, setRound] = useState(0);
  const mic = <MicButton voice={{ muted, talking: true, status: "connected", busy: false, toggle: async () => setMuted(!muted) }} />;

  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-14 overflow-x-clip px-4 py-10 text-text-primary">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-title-1-bold">Buttons and fonts</h1>
        <p className="text-headline-regular text-text-secondary">Everything here works. Tap it.</p>
      </header>

      <Section title="The two bars" note="Mute, wave and raise your hand. Each icon does what its button does.">
        <div className="-mx-4 grid justify-items-center gap-6 bg-campus px-3 py-8 sm:mx-0 sm:rounded-3xl sm:px-6 md:grid-cols-2">
          <Dock label="Lounge controls">
            {mic}
            <DockButton icon={<HandIcon waves={waves} />} label="Wave" onClick={() => setWaves(waves + 1)} />
            <DockButton
              icon={<Face src={face(OUTFITS[outfit])} />}
              label="Outfit"
              onClick={() => setOutfit((outfit + 1) % OUTFITS.length)}
            />
            <DockButton icon={<RiGraduationCapLine aria-hidden />} label="Join class" tone="accent" />
          </Dock>
          <Dock label="Class controls">
            {mic}
            <DockButton
              icon={<HandIcon up={hand} />}
              label={hand ? "Hand up" : "Raise hand"}
              tone={hand ? "on" : "accent"}
              aria-pressed={hand}
              onClick={() => setHand(!hand)}
            />
            <DockButton icon={<RiDoorOpenLine aria-hidden />} label="Leave" />
          </Dock>
          <div className="flex flex-wrap justify-center gap-2 md:col-span-2">
            <NameTag className="static" name="You" talking muted={muted} />
            <NameTag className="static" name="Maya" talking />
            <NameTag className="static" name="Leo" />
            <NameTag className="static" name="Noa" muted />
          </div>
        </div>
      </Section>

      <Section title="Buttons">
        <ul className="flex flex-col divide-y divide-separator-border">
          {ROLES.map(({ variant, name, use, label, icon }) => (
            <li key={name} className="flex flex-col gap-3 py-5 first:pt-0 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="font-display text-title-3-semibold">{name}</h3>
                <p className="text-body-regular text-text-secondary">{use}</p>
              </div>
              <div className="flex gap-2">
                <TouchButton variant={variant} leadingIcon={icon}>
                  {label}
                </TouchButton>
                <TouchButton variant={variant} iconOnly leadingIcon={icon} aria-label={label} />
                <TouchButton variant={variant} disabled>
                  Off
                </TouchButton>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="Answers"
        note="A right answer turns lime. A wrong one just fades and Michael gives a hint. No red, no buzzer."
      >
        <div className="flex max-w-md flex-col gap-4 rounded-3xl border border-border-button-default p-4">
          <p aria-live="polite" className="min-h-13 text-title-3-medium">
            {line}
          </p>
          <div key={round} className="grid grid-cols-2 gap-2">
            <AnswerButton
              label="Subtract 5"
              correct
              onPick={() => {
                setLine("Yes. Take 5 away from both sides.");
                setRound(round + 1);
              }}
            />
            <AnswerButton
              label="Divide by 3"
              correct={false}
              onPick={() => setLine("That can work, but it gives messy fractions. What undoes the + 5?")}
            />
          </div>
        </div>
      </Section>

      <Section title="Typing and choosing" note="For joining, the focus timer and settings. Those screens come later.">
        <div className="grid gap-x-12 gap-y-8 md:grid-cols-2">
          <Input
            label="Your name"
            placeholder="What friends call you"
            fieldClassName="h-12 rounded-2xl border border-border-button-default bg-background-primary-default px-3 shadow-xs"
            inputClassName="text-headline-regular"
          />
          <div className="flex flex-col gap-1">
            <p className="text-body-medium">Invite code</p>
            <InputOtp aria-label="Invite code" groupEvery={3} />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-body-medium">Focus time</p>
            <SegmentedControl
              aria-label="Focus time"
              defaultSelectedKeys={["25"]}
              className="w-full rounded-2xl [&>span]:rounded-xl"
            >
              {["15", "25", "45"].map((minutes) => (
                <SegmentedControlItem
                  key={minutes}
                  id={minutes}
                  className="font-display h-11 flex-1 rounded-xl text-headline-medium"
                >
                  {minutes} min
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
          <div className="flex flex-col gap-2">
            <Slider label="Room sound" thumbLabel="Room sound" defaultValue={60} showTooltip={false} />
            <Switch size="lg" defaultSelected className="min-h-12 w-full flex-row-reverse justify-between">
              Show captions
            </Switch>
          </div>
        </div>
      </Section>

      <Section title="Fonts" note="Two fonts, one job each. If you tap it, it's Gabarito. If you read it, it's Inter.">
        <div className="grid gap-10 md:grid-cols-2">
          <div className="font-display flex flex-col gap-4">
            <p className="text-title-1-bold">Gabarito</p>
            <p className="text-title-1-semibold">Lounge</p>
            <p className="text-title-2-semibold">Math class</p>
            <p className="text-title-2-semibold tabular-nums">3x + 5 = 20 and 25:00</p>
            <p className="text-headline-medium">Raise hand, Join class, Copy invite</p>
            <p className="text-body-2-medium">Maya, Leo, Noa, Mute, Wave</p>
          </div>
          <div className="flex flex-col gap-4">
            <p className="text-title-1-bold">Inter</p>
            <p className="text-title-3-medium">What should we do first? Raise your hand if you know.</p>
            <p className="text-headline-regular">
              3x means 3 times x. To get x by itself, do the opposite of times 3 on both sides.
            </p>
            <p className="text-body-regular text-text-secondary">Voice comes later, so tap an answer for now.</p>
          </div>
        </div>
      </Section>

      <Section title="Colours">
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {COLORS.map(({ swatch, name, use }) => (
            <li key={name} className="flex items-center gap-3">
              <span className={cx("size-12 shrink-0 rounded-2xl border border-border-button-default", swatch)} />
              <span>
                <span className="font-display block text-headline-medium">{name}</span>
                <span className="block text-body-regular text-text-secondary">{use}</span>
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        title="Why it looks like this"
        note="None of these studies tested an app like ours with teenagers, so your friends are the real test."
      >
        <ol className="grid gap-x-12 gap-y-8 md:grid-cols-2">
          {REASONS.map(({ found, so, source, href }) => (
            <li key={href} className="flex flex-col gap-1">
              <h3 className="text-headline-semibold">{found}</h3>
              <p className="text-headline-regular">{so}</p>
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="self-start rounded-md py-1 text-body-regular text-text-secondary underline underline-offset-4 outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                {source}
              </a>
            </li>
          ))}
        </ol>
      </Section>
    </main>
  );
}
