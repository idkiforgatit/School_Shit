"use client";

import { RiHome5Line, RiSearchLine, RiShutDownLine, RiVolumeUpLine } from "@remixicon/react";
import { type ComponentType, memo, type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/utils/cx";
import { later, spoken, t } from "../say";
import { TouchButton } from "../ui";
import { silence, useIsPlaying } from "./audio";
import { Calculator } from "./calculator";
import { Cards } from "./cards";
import { Elements } from "./elements";
import { Graphs } from "./graphs";
import { Homework } from "./homework";
import { AppIcon, type AppId } from "./icons";
import { Mines } from "./mines";
import { Notes } from "./notes";
import { Paint } from "./paint";
import { type AppProps, type Area, QuietButton, useSize } from "./parts";
import { useSaveRefused } from "./saved";
import { Search } from "./search";
import { Settings, useDark, usePicture, useWallpaper } from "./settings";
import { Snake } from "./snake";
import { Sounds } from "./sounds";
import { Bell, countdown, Timer, useFocusTimer } from "./timer";
import { Today } from "./today";
import { Twos } from "./twos";
import { Wallpaper } from "./wallpapers";
import { Wikipedia } from "./wikipedia";
import { Window } from "./window";

/** `about` is for the search. Both go through `t` when they are shown. Pages are `memo`, so moving a window doesn't draw what's in it again. */
type App = { id: AppId; name: string; about: string; size: Area; Page: ComponentType<AppProps> };

const APPS: App[] = [
  { id: "notes", name: later("Notes"), about: later("Write things down"), size: { w: 720, h: 500 }, Page: memo(Notes) },
  { id: "homework", name: later("Homework"), about: later("What's due and when"), size: { w: 560, h: 560 }, Page: memo(Homework) },
  { id: "cards", name: later("Cards"), about: later("Flashcards for a test"), size: { w: 600, h: 580 }, Page: memo(Cards) },
  { id: "timer", name: later("Timer"), about: later("Focus, breaks, stopwatch"), size: { w: 380, h: 520 }, Page: memo(Timer) },
  { id: "calculator", name: later("Calculator"), about: later("Sums and maths"), size: { w: 380, h: 600 }, Page: memo(Calculator) },
  { id: "graphs", name: later("Graphs"), about: later("Draw a maths function"), size: { w: 860, h: 560 }, Page: memo(Graphs) },
  { id: "elements", name: later("Elements"), about: later("Periodic table, chemistry"), size: { w: 920, h: 700 }, Page: memo(Elements) },
  { id: "wikipedia", name: later("Wikipedia"), about: later("Look things up"), size: { w: 860, h: 620 }, Page: memo(Wikipedia) },
  { id: "paint", name: later("Paint"), about: later("Draw a picture"), size: { w: 860, h: 660 }, Page: memo(Paint) },
  { id: "sounds", name: later("Sounds"), about: later("Rain and piano to study by"), size: { w: 560, h: 440 }, Page: memo(Sounds) },
  { id: "2048", name: "2048", about: later("Number puzzle game"), size: { w: 440, h: 540 }, Page: memo(Twos) },
  { id: "mines", name: later("Mines"), about: later("Find the mines game"), size: { w: 440, h: 660 }, Page: memo(Mines) },
  { id: "snake", name: later("Snake"), about: later("Eat and grow game"), size: { w: 440, h: 560 }, Page: memo(Snake) },
  { id: "settings", name: later("Settings"), about: later("Wallpaper, dark mode"), size: { w: 560, h: 640 }, Page: memo(Settings) },
];

type Open = { id: AppId; z: number; hidden: boolean; big: boolean; wanted?: { what: string } };

const frontOf = (open: Open[]) => open.filter((o) => !o.hidden).toSorted((a, b) => b.z - a.z)[0]?.id;

function Clock() {
  const time = useSyncExternalStore(
    (tick) => {
      const timer = setInterval(tick, 1000);
      return () => clearInterval(timer);
    },
    () => new Date().toLocaleTimeString(spoken() === "he" ? "he" : [], { hour: "numeric", minute: "2-digit" }),
    () => "",
  );
  return <time dir="ltr" className="font-display px-2 text-headline-medium whitespace-nowrap text-text-primary tabular-nums">{time}</time>;
}

const chip = "font-display flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-2.5 text-headline-medium text-text-primary tabular-nums outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring";

/** What still runs while its window is closed. */
function Running({ onOpen }: Pick<AppProps, "onOpen">) {
  const { ends, leftNow } = useFocusTimer();
  const playing = useIsPlaying();
  return (
    <>
      {playing ? (
        <button type="button" className={chip} aria-label={t("Sounds are playing")} title={t("Sounds")} onClick={() => onOpen("sounds")}>
          <RiVolumeUpLine className="size-5 text-foreground-icon-secondary" aria-hidden />
        </button>
      ) : null}
      {ends ? (
        <button type="button" className={chip} aria-label={t("Timer")} title={t("Timer")} onClick={() => onOpen("timer")}>
          <AppIcon id="timer" className="size-6" />
          {countdown(leftNow)}
        </button>
      ) : null}
    </>
  );
}

/** Fills its parent. */
export function Laptop({ onClose }: { onClose: () => void }): ReactNode {
  const root = useRef<HTMLElement>(null);
  const desk = useRef<HTMLDivElement>(null);
  const screen = useSize(root);
  const area = useSize(desk);
  // Windows need room: small screens, and phones on their side, show one app at a time
  const narrow = screen.w < 640;
  const phone = narrow || screen.h < 480;
  const [open, setOpen] = useState<Open[]>([]); // in the order they were opened. Moving an iframe in the page would reload it
  const [searching, setSearching] = useState(false);
  const wallpaper = useWallpaper();
  const [picture] = usePicture();
  const [dark] = useDark();
  const refused = useSaveRefused();

  const front = frontOf(open);
  const frontApp = APPS.find((app) => app.id === front);

  const show = useCallback((id: AppId, what?: string) => {
    setOpen((now) => {
      const old = now.find((o) => o.id === id);
      if (id === frontOf(now) && !what) return now;
      const z = 1 + Math.max(0, ...now.map((o) => o.z));
      const next: Open = { big: false, ...old, id, z, hidden: false, ...(what ? { wanted: { what } } : {}) };
      return old ? now.map((o) => (o === old ? next : o)) : [...now, next];
    });
  }, []);
  const change = (id: AppId, to: Partial<Open>) => setOpen((now) => now.map((o) => (o.id === id ? { ...o, ...to } : o)));
  const hide = (id: AppId) => {
    root.current?.focus(); // or the keyboard stays behind in a hidden window
    change(id, { hidden: true });
  };

  // When the thing you were on disappears, a browser hands the keyboard to the page, and with it to the game
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const keep = () => {
      if (document.activeElement === document.body) el.focus({ preventScroll: true });
    };
    keep();
    const watch = new MutationObserver(keep);
    watch.observe(el, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      silence();
    };
  }, []);

  const search = <QuietButton icon={RiSearchLine} label={t("Search (Ctrl+K)")} onClick={() => setSearching(true)} />;
  const shutDown = <QuietButton icon={RiShutDownLine} label={t("Shut down")} onClick={onClose} />;

  return (
    <section
      ref={root}
      aria-label={t("Laptop")}
      tabIndex={-1}
      // The game listens on the window. What you type here is not for the game.
      onKeyDown={(e) => {
        e.stopPropagation();
        if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "k") return;
        e.preventDefault();
        setSearching((now) => !now);
      }}
      onKeyUp={(e) => e.stopPropagation()}
      className={cx(
        "recess-os relative isolate flex size-full flex-col overflow-hidden bg-(--os-plum) outline-none",
        dark && "dark scheme-dark",
        phone && "pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]",
      )}
    >
      <Wallpaper id={wallpaper.id} picture={picture} className="absolute inset-0 -z-10" />

      <header className={cx("@container z-10 flex shrink-0 items-center gap-1 bg-background-primary-default p-1.5", phone ? "border-b border-separator-border" : "m-2 rounded-3xl shadow-xl")}>
        {phone && frontApp ? (
          <>
            <TouchButton variant="ghost" leadingIcon={RiHome5Line} className="h-11" onClick={() => {
              root.current?.focus();
              setOpen(open.map((o) => ({ ...o, hidden: true })));
            }}>
              {t("Home")}
            </TouchButton>
            <h2 className="font-display min-w-0 flex-1 truncate px-2 text-title-3-medium text-text-primary">{t(frontApp.name)}</h2>
            <Running onOpen={show} />
          </>
        ) : (
          <>
            {phone ? null : search}
            <nav aria-label={t("Open apps")} className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
              {phone || !open.length ? <span className="font-display flex h-11 items-center px-2 text-title-3-medium text-text-primary">Studyland OS</span> : null}
              {phone ? null : open.map(({ id }) => {
                const name = t(APPS.find((a) => a.id === id)!.name);
                return (
                  <button
                    key={id}
                    type="button"
                    title={name}
                    aria-pressed={id === front}
                    onClick={() => (id === front ? hide(id) : show(id))}
                    className={cx(
                      "font-display flex h-11 min-w-11 shrink-0 cursor-pointer items-center gap-2 rounded-2xl px-2 text-headline-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset",
                      id === front ? "bg-button-ghost-background text-button-ghost-foreground" : "text-text-primary hover:bg-background-secondary-default",
                    )}
                  >
                    <AppIcon id={id} />
                    {/* Many names don't fit */}
                    <span className={open.length > 5 ? "sr-only" : "sr-only pe-1 @5xl:not-sr-only"}>{name}</span>
                  </button>
                );
              })}
            </nav>
            {phone ? search : null}
            <Running onOpen={show} />
            <Clock />
            {shutDown}
          </>
        )}
      </header>

      <div ref={desk} className={cx("relative isolate min-h-0 flex-1", !phone && "mx-2 mb-2")}>
        <div hidden={phone && !!frontApp} className={cx("h-full", phone && "overflow-y-auto p-3", !narrow && "flex items-start justify-between gap-4")}>
          {phone ? <Today onOpen={show} className={narrow ? "mx-auto max-w-md" : "w-80 shrink-0"} /> : null}
          <ul aria-label={t("Apps")} className={phone ? cx("grid grid-cols-[repeat(auto-fit,6.5rem)] justify-center gap-1", narrow ? "pt-4" : "flex-1") : "flex h-full flex-col flex-wrap content-start gap-1 p-1"}>
            {APPS.map((app) => (
              <li key={app.id}>
                <button
                  type="button"
                  onClick={() => show(app.id)}
                  className="group flex w-26 cursor-pointer flex-col items-center gap-1.5 rounded-2xl px-1 py-2 outline-none focus-visible:ring-2 focus-visible:ring-text-white"
                >
                  <AppIcon id={app.id} className="size-15 transition-transform duration-150 ease-out group-hover:-translate-y-0.5 motion-reduce:transition-none" />
                  <span className="os-label font-display text-body-medium text-text-white">{t(app.name)}</span>
                </button>
              </li>
            ))}
          </ul>
          {!phone && area.w > 880 ? <Today onOpen={show} className="w-80 shrink-0" /> : null}
        </div>

        {open.map(({ id, z, hidden, big, wanted }, nth) => {
          const { name, size, Page } = APPS.find((a) => a.id === id)!;
          return (
            <Window
              key={id}
              id={id}
              name={t(name)}
              size={size}
              nth={nth}
              area={area}
              z={z}
              front={id === front}
              hidden={hidden || (phone && id !== front)}
              big={big}
              full={phone}
              onFront={() => show(id)}
              onHide={() => hide(id)}
              onBig={() => change(id, { big: !big })}
              onClose={() => {
                root.current?.focus();
                setOpen((now) => now.filter((o) => o.id !== id));
              }}
            >
              <Page wanted={wanted} onOpen={show} lang={spoken()} />
            </Window>
          );
        })}
      </div>

      {refused ? (
        <p role="alert" className="z-10 shrink-0 bg-background-tertiary-error px-4 py-2.5 text-center text-body-medium text-text-error-primary">
          {t("This browser won't save your work. It may be full, or in private mode. Copy what you want to keep.")}
        </p>
      ) : null}

      <Bell />
      <Search apps={APPS} isOpen={searching} onOpenChange={setSearching} onOpen={show} />

      <div aria-hidden className="os-start font-display pointer-events-none absolute inset-0 z-30 grid place-content-center text-display-4-medium text-text-white">
        Studyland OS
      </div>
    </section>
  );
}
