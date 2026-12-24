"use client";

import { RiArrowRightUpLine, RiEraserLine, RiFlagLine, RiPencilLine, RiText } from "@remixicon/react";
import { type ReactNode, useState } from "react";
import type { ButtonProps } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { InputOtp } from "@/components/base/input-otp/input-otp";
import { SegmentedControl, SegmentedControlItem } from "@/components/base/segmented-control/segmented-control";
import { Slider } from "@/components/base/slider/slider";
import { Switch } from "@/components/base/switch/switch";
import { BigButton, Prompt } from "@/components/campus/controls";
import { FRIENDS, OUTFITS } from "@/components/campus/people";
import { AnswerButton, Dock, DockButton, Face, HandIcon, MicButton, NameTag, RoundButton, TouchButton } from "@/components/campus/ui";
import { useFaces } from "@/components/campus/use-room";
import { cx } from "@/utils/cx";

const ROLES: { variant: ButtonProps["variant"]; name: string; use: string; label: string; icon?: ButtonProps["leadingIcon"] }[] = [
  { variant: "primary", name: "Now", use: "The one thing to do next. Never two on a screen.", label: "Back to lounge" },
  { variant: "secondary", name: "Normal", use: "Everything else you can tap.", label: "Start again" },
  { variant: "danger", name: "Careful", use: "Only for things that affect someone else.", label: "Report", icon: RiFlagLine },
];

const TOOLS = [
  { label: "Pen", icon: RiPencilLine },
  { label: "Eraser", icon: RiEraserLine },
  { label: "Arrow", icon: RiArrowRightUpLine },
  { label: "Text", icon: RiText },
];

const COLORS = [
  { swatch: "bg-background-primary-default", name: "Plum", use: "Everything you can tap" },
  { swatch: "bg-text-primary", name: "Chalk", use: "Words and icons" },
  { swatch: "bg-accent-500", name: "Yellow", use: "You can do this now, and you" },
  { swatch: "bg-state-success-base", name: "Lime", use: "A right answer" },
  { swatch: "bg-background-tertiary-error", name: "Red", use: "Your mic is off" },
];

const REASONS = [
  {
    found: "Teenagers dislike things that feel childish, garish or busy.",
    so: "The controls stay calm. The fun is in the world and the characters.",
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
    so: "There is one yellow button at a time, and it is the biggest.",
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

/** Every control in the app, made from the same components the world uses. */
export function Kit() {
  const face = useFaces();
  const [muted, setMuted] = useState(false);
  const [waves, setWaves] = useState(0);
  const [outfit, setOutfit] = useState(0);
  const [tool, setTool] = useState("Pen");
  const [ball, setBall] = useState(false);
  const [line, setLine] = useState("What should we do first?");
  const [round, setRound] = useState(0);
  const grab = (down: boolean) => down && setBall(!ball);

  return (
    <main className="dark hud min-h-dvh bg-campus text-text-primary">
      <div className="mx-auto flex max-w-4xl flex-col gap-16 overflow-x-clip px-4 py-10">
        <header className="flex flex-col gap-1">
          <h1 className="font-display text-title-1-bold">Buttons and fonts</h1>
          <p className="text-headline-regular text-text-secondary">Everything here works. Tap it.</p>
        </header>

        <Section
          title="In the world"
          note="The world is the screen, so there are no bars. What you can do shows up at the thing itself. On a phone the big button does it, on a computer the E key."
        >
          <div className="font-display flex flex-wrap items-center gap-x-10 gap-y-6">
            <BigButton label={ball ? "Throw" : "Pick up"} onPress={grab} />
            <BigButton onPress={() => {}} />
            <div className="flex gap-3">
              <RoundButton label="Wave" letter="Q" onClick={() => setWaves(waves + 1)}>
                <HandIcon waves={waves} />
              </RoundButton>
              <MicButton voice={{ muted, talking: true, status: "connected", busy: false, toggle: async () => setMuted(!muted) }} />
            </div>
            <Prompt label={ball ? "Throw" : "Pick up"} onPress={grab} />
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <NameTag className="static" name="You" talking muted={muted} />
            <NameTag className="static" name="Maya" talking />
            <NameTag className="static" name="Leo" />
            <NameTag className="static" name="Noa" muted />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {FRIENDS.map((friend) => (
              <Face key={friend.name} src={face(friend.look)} className="size-11" />
            ))}
            <TouchButton variant="secondary" onClick={() => setOutfit((outfit + 1) % OUTFITS.length)} className="ps-2">
              <span className="flex items-center gap-2">
                <Face src={face(OUTFITS[outfit])} className="size-8" />
                Change outfit
              </span>
            </TouchButton>
          </div>
        </Section>

        <Section title="Buttons" note="For panels, like the end of a lesson.">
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
                  <TouchButton variant={variant} disabled>
                    Off
                  </TouchButton>
                </div>
              </li>
            ))}
          </ul>
        </Section>

        <Section title="Tools" note="The whiteboard needs many buttons at once, so there they share a bar.">
          <Dock label="Whiteboard tools">
            {TOOLS.map(({ label, icon: Icon }) => (
              <DockButton
                key={label}
                icon={<Icon aria-hidden />}
                label={label}
                tone={tool === label ? "on" : "default"}
                aria-pressed={tool === label}
                onClick={() => setTool(label)}
              />
            ))}
          </Dock>
        </Section>

        <Section title="Answers" note="A right answer turns lime. A wrong one just fades and Michael gives a hint. No red, no buzzer.">
          <div className="flex max-w-md flex-col gap-4 rounded-3xl bg-background-primary-default p-5">
            <div>
              <p className="font-display text-headline-semibold text-accent-500">Michael</p>
              <p aria-live="polite" className="min-h-13 text-title-3-medium">
                {line}
              </p>
            </div>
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
              <p className="text-title-2-semibold tabular-nums">3x + 5 = 20 and 25:00</p>
              <p className="text-title-3-semibold">Raise hand, Pick up, Jump</p>
              <p className="text-headline-semibold">Maya, Leo, Noa</p>
            </div>
            <div className="flex flex-col gap-4">
              <p className="text-title-1-bold">Inter</p>
              <p className="text-title-3-medium">What should we do first? Raise your hand if you know.</p>
              <p className="text-headline-regular">
                3x means 3 times x. To get x by itself, do the opposite of times 3 on both sides.
              </p>
              <p className="text-body-regular text-text-secondary">Tap an answer for Michael. Only your friends hear your voice.</p>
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
      </div>
    </main>
  );
}
