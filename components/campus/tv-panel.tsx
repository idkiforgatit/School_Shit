"use client";
// The remote of the TV, and what lies over its glass: the video, the ads and the field for a link. What is on is in tv.ts.

import { RiAddLine, RiArrowDownSFill, RiArrowGoBackLine, RiArrowLeftSFill, RiArrowRightSFill, RiArrowUpSFill, RiHome5Fill, RiPauseFill, RiPlayFill, RiShieldCheckFill, RiShieldLine, RiShutDownLine, RiSubtractLine } from "@remixicon/react";
import { type RefObject, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { Input } from "@/components/base/input/input";
import { cx } from "@/utils/cx";
import { useSaved } from "./laptop/saved";
import { one, type Question, rightAnswer } from "./questions";
import { useQuiz } from "./quiz-panel";
import { spoken, t } from "./say";
import { type Key, LINK, videoIn } from "./tv";
import { charged, EVERY, meets, MOST, NEW, PITCHES, readBlocker } from "./tv-ads";
import { blot, michael, newsDuck } from "./tv-show";
import { Answer, Slab, useKey } from "./ui";
import { useCover } from "./use-room";
import type { World } from "./world";

/** YouTube without its cookies. */
const PLAYER = "https://www.youtube-nocookie.com";
type Ad = { question: Question; pitch: string };

export function TvPanel({ world }: { world: RefObject<World | null> }) {
  const [tv] = useState(() => world.current!.tv); // the same as long as the world is there, and it outlives this
  const on = useSyncExternalStore(tv.subscribe, tv.state);
  const panel = useRef<HTMLDivElement>(null);
  const glass = useRef<HTMLDivElement>(null);
  useCover(world, panel);
  const quiz = useQuiz("tv", 0.5);
  const [round] = useState(() => quiz.round(() => {}));
  const [blocker, setBlocker] = useSaved("ad-blocker", NEW, readBlocker);
  const [ad, setAd] = useState<Ad>();
  const [blocked, setBlocked] = useState<Question>();
  const [started, setStarted] = useState(""); // the video that had its first ad
  const [volume, setVolume] = useState(tv.volume);
  const { app, video, held } = on;

  useEffect(() => {
    tv.watch(true);
    if (tv.state().app === "off") tv.press("power");
    return () => tv.watch(false);
  }, [tv]);

  // What lies over the glass stays on it while the camera moves
  useEffect(
    () =>
      world.current?.onLabels(() => {
        if (!glass.current || !world.current) return;
        const [a, b] = tv.corners().map((corner) => world.current!.project(corner));
        Object.assign(glass.current.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${b.x - a.x}px`, height: `${b.y - a.y}px` });
      }),
    [world, tv],
  );

  /** An ad wants to be seen. */
  const adComes = useEffectEvent(() => {
    const question = round.next();
    const { through, blocker: left } = meets(blocker);
    setBlocker(() => left);
    setBlocked(through ? undefined : question);
    setStarted(video);
    if (through) {
      round.asked();
      setAd({ question, pitch: t(one([...PITCHES])).replace("{0}", quiz.about) });
    }
  });
  const running = Boolean(video) && !held;
  useEffect(() => {
    if (!video) return;
    const timer = setTimeout(() => adComes());
    return () => {
      clearTimeout(timer);
      setAd(undefined);
    };
  }, [video]);
  useEffect(() => {
    if (!running || ad) return;
    const timer = setInterval(() => adComes(), EVERY * 1000);
    return () => clearInterval(timer);
  }, [running, video, ad]);
  useEffect(() => {
    if (!blocked) return;
    const timer = setTimeout(() => setBlocked(undefined), 7000);
    return () => clearTimeout(timer);
  }, [blocked]);

  const press = (key: Key) => !ad && tv.press(key);
  const louder = (by: number) => setVolume(tv.louder(by));
  useKey("ArrowLeft", (down) => down && press("left"));
  useKey("ArrowRight", (down) => down && press("right"));
  useKey("ArrowUp", (down) => down && press("up"));
  useKey("ArrowDown", (down) => down && press("down"));
  useKey("Enter", (down) => down && press("ok"));
  useKey("Space", (down) => down && press("play"));
  useKey("Backspace", (down) => down && press("back"));
  useKey("KeyH", (down) => down && press("home"));
  useKey("Equal", (down) => down && louder(0.1));
  useKey("Minus", (down) => down && louder(-0.1));

  const button = (key: Key, label: string, Icon: typeof RiHome5Fill, className?: string, tone: "white" | "tomato" | "marigold" = "white") => (
    <Slab size="s" tone={tone} aria-label={label} disabled={Boolean(ad)} onClick={() => press(key)} className={cx("min-w-0 px-0", className)}>
      <Icon aria-hidden className="size-6" />
    </Slab>
  );
  return (
    <>
      <div ref={glass} className="absolute overflow-hidden [container-type:size]">
        {ad ? (
          <AdBreak
            ad={ad}
            onDone={(right) => {
              round.tried(ad.question, right);
              if (right) setBlocker(charged);
              setAd(undefined);
            }}
          />
        ) : video && started !== video ? null : video ? (
          <Video key={video} id={video} name={tv.nameOf(video)} held={held} position={tv.position} at={on.at} volume={volume} onEnd={() => tv.state().video === video && tv.press("back")} />
        ) : app === "tube" && on.item === LINK ? (
          <OwnLink onVideo={(id) => tv.play(id)} onBack={() => tv.press("up")} />
        ) : (
          // Tapping the glass works like OK on what you tap. The remote is for everybody who can't
          <div
            aria-hidden
            className="size-full cursor-pointer"
            onClick={(e) => {
              const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
              tv.tap((e.clientX - left) / width, (e.clientY - top) / height);
            }}
          />
        )}
      </div>

      <section
        ref={panel}
        aria-label={t("Remote")}
        className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center p-3 landscape:inset-y-0 landscape:start-auto landscape:w-50 landscape:flex-col landscape:justify-end"
      >
        {blocked ? (
          <p role="status" className="card-in hud paper paper-green absolute flex w-max max-w-[55vw] flex-wrap items-baseline gap-x-3 px-4 py-2 text-body-medium portrait:bottom-full landscape:end-full landscape:top-3">
            <span className="shout shout-xs basis-full">{t("Ad blocked")}</span>
            {blocked.ask}
            <b className="text-title-2-bold">{rightAnswer(blocked)}</b>
          </p>
        ) : null}
        <div className="hud paper paper-ink pointer-events-auto grid w-full max-w-sm grid-cols-6 gap-1 p-3">
          {button("power", app === "off" ? t("Turn on") : t("Turn off"), RiShutDownLine, "col-span-3", "tomato")}
          {button("home", t("Home"), RiHome5Fill, "col-span-3")}
          {button("up", t("Up"), RiArrowUpSFill, "col-span-2 col-start-3")}
          {/* These two stand where the arrow points, in every language */}
          <div dir="ltr" className="col-span-6 grid grid-cols-3 gap-1">
            {button("left", t("Left"), RiArrowLeftSFill)}
            <Slab size="s" tone="marigold" disabled={Boolean(ad)} onClick={() => press("ok")} className="min-w-0 px-0">OK</Slab>
            {button("right", t("Right"), RiArrowRightSFill)}
          </div>
          {button("down", t("Down"), RiArrowDownSFill, "col-span-2 col-start-3")}
          {button("back", t("Back"), RiArrowGoBackLine, "col-span-3")}
          {button("play", held ? t("Play") : t("Pause"), held ? RiPlayFill : RiPauseFill, "col-span-3")}
          {app === "tube" ? (
            <Slab
              size="s"
              tone={blocker.on ? "green" : "white"}
              aria-pressed={blocker.on}
              aria-label={blocker.on ? t`Ad blocker on, enough for ${blocker.charge}` : t("Ad blocker off")}
              onClick={() => setBlocker((was) => ({ ...was, on: !was.on }))}
              className="col-span-6 gap-1 px-2"
            >
              <span className="flex items-center gap-1.5">
                {blocker.on ? <RiShieldCheckFill aria-hidden className="size-5" /> : <RiShieldLine aria-hidden className="size-5" />}
                {t("Ad blocker")}
                <span aria-hidden className="grid gap-0.5">
                  {Array.from({ length: MOST }, (_, i) => <span key={i} className={cx("h-1.5 w-2.5 border border-current", MOST - i <= blocker.charge && "bg-current")} />)}
                </span>
              </span>
            </Slab>
          ) : (
            <>
              <Slab size="s" aria-label={t("Quieter")} disabled={volume <= 0} onClick={() => louder(-0.2)} className="col-span-3 min-w-0 px-0"><RiSubtractLine aria-hidden className="size-6" /></Slab>
              <Slab size="s" aria-label={t("Louder")} disabled={volume >= 1} onClick={() => louder(0.2)} className="col-span-3 min-w-0 px-0"><RiAddLine aria-hidden className="size-6" /></Slab>
            </>
          )}
        </div>
      </section>
    </>
  );
}

/** YouTube's own player, with its own buttons. Nothing of ours may lie over it. Everybody sees the same moment: `held` is where somebody stopped it, or 0. */
function Video({ id, name, held, at, position, volume, onEnd }: { id: string; name: string; held: number; /** Changes when somebody stops, starts or winds it. */ at: number; position: () => number; volume: number; onEnd: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [src] = useState(() => {
    const how = { autoplay: held ? "0" : "1", start: String(Math.floor(position())), playsinline: "1", rel: "0", enablejsapi: "1", origin: location.origin, hl: spoken() };
    return `${PLAYER}/embed/${id}?${new URLSearchParams(how)}`;
  });
  // ponytail: these are the messages YouTube's own script sends. Load that script when they need more than this, but then it runs in our page
  const ready = useRef(false);
  const post = (words: object) => ready.current && frame.current?.contentWindow?.postMessage(JSON.stringify(words), PLAYER);
  const tell = (func: string, ...args: unknown[]) => post({ event: "command", func, args });
  const first = useRef(true);
  const follow = useEffectEvent(() => {
    tell("seekTo", position(), true);
    tell(held ? "pauseVideo" : "playVideo");
  });
  useEffect(() => {
    if (first.current) first.current = false; // it starts there by itself
    else follow();
  }, [at]);
  const loud = useEffectEvent(() => tell("setVolume", Math.round(volume * 100)));
  useEffect(() => void loud(), [volume]);
  const hear = useEffectEvent(({ origin, data }: MessageEvent) => {
    // 0 is over. Also when you come much later than whoever put it on
    if (origin === PLAYER && typeof data === "string" && /"playerState":0\b/.test(data)) onEnd();
  });
  useEffect(() => {
    addEventListener("message", hear);
    return () => removeEventListener("message", hear);
  }, []);
  return (
    <iframe
      ref={frame}
      title={name}
      src={src}
      onLoad={() => {
        ready.current = true;
        post({ event: "listening" }); // from now on it says what it does
        tell("setVolume", Math.round(volume * 100));
      }}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin" // without it YouTube shows an error
      className="size-full border-0 bg-(--ink)"
    />
  );
}

/** Instead of the video, for as long as you think about it. Your friends go on watching. */
function AdBreak({ ad: { question, pitch }, onDone }: { ad: Ad; onDone: (right: boolean) => void }) {
  const [picked, setPicked] = useState<number>();
  const [left, setLeft] = useState(5);
  const right = picked !== undefined && question.options[picked].hint === undefined;
  const wrong = picked !== undefined && !right;
  useEffect(() => {
    if (!wrong || !left) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [wrong, left]);
  const pick = (i: number) => picked === undefined && question.options[i] && setPicked(i);
  const skip = () => picked !== undefined && (right || !left) && onDone(right);
  useKey("Digit1", (down) => down && pick(0));
  useKey("Digit2", (down) => down && pick(1));
  useKey("Digit3", (down) => down && pick(2));
  useKey("Digit4", (down) => down && pick(3));
  useKey("KeyE", (down) => down && skip());
  return (
    <section aria-label={t("Ad")} className="hud paper-marigold flex size-full flex-col gap-2 overflow-y-auto bg-(--paper) p-[4cqh] text-text-primary">
      <div className="flex items-start justify-between gap-3">
        <p className="shout text-[min(13cqh,4.5rem)] text-balance">{pitch}</p>
        <span className="paper paper-ink shrink-0 px-2 py-1 text-body-2-medium">{t("Ad")}</span>
      </div>
      <div className="my-auto flex items-center justify-center gap-6">
        <div className="text-center text-balance">
          <p dir="auto" className="text-display-1-bold" style={{ fontSize: question.ask.length > 34 ? "min(8cqh, 1.75rem)" : "min(15cqh, 3.5rem)", lineHeight: 1.15 }}>{question.ask}</p>
          {picked === undefined ? null : <p role="status" className="mt-1 text-title-3-medium">{right ? t("Right! That charged your ad blocker.") : question.why}</p>}
        </div>
        <Seller />
      </div>
      <div className={cx("flex gap-1.5 *:min-w-0 *:flex-1", question.options.some(({ text }) => text.length > 24) && "flex-col")}>
        {question.options.map(({ text, hint }, i) => (
          <Answer key={i} n={i + 1} aria-pressed={picked === i} state={picked === undefined ? undefined : hint === undefined ? "right" : "out"} onClick={() => pick(i)}>{text}</Answer>
        ))}
      </div>
      {picked === undefined ? null : (
        <Slab tone={right ? "tomato" : "ink"} letter="E" disabled={wrong && left > 0} onClick={skip} className="self-end">{right || !left ? t("Skip ad") : t`Skip in ${left}`}</Slab>
      )}
    </section>
  );
}

/** Somebody from TV who would like you to know this. */
function Seller() {
  const [who] = useState(() => one([michael, blot, newsDuck]));
  return (
    <canvas
      aria-hidden
      width={520}
      height={520}
      className="h-[min(36cqh,13rem)] w-auto shrink-0"
      ref={(canvas) => {
        const g = canvas?.getContext("2d");
        if (!g) return;
        g.clearRect(0, 0, 520, 520);
        who(g, 260, who === newsDuck ? 380 : 490, 1.9, { talk: 1, time: 1.1 });
      }}
    />
  );
}

/** Any video: a link, or words to look for on YouTube itself. */
function OwnLink({ onVideo, onBack }: { onVideo: (id: string) => void; onBack: () => void }) {
  const [text, setText] = useState("");
  const [looking, setLooking] = useState(false);
  const id = videoIn(text);
  return (
    <form
      className="hud paper-sky flex size-full flex-col justify-center gap-3 bg-(--paper) p-6 text-text-primary"
      onSubmit={(e) => {
        e.preventDefault();
        if (id) return onVideo(id);
        if (!text.trim()) return;
        setLooking(true);
        window.open(`https://www.youtube.com/results?${new URLSearchParams({ search_query: text.trim() })}`, "_blank", "noopener");
      }}
    >
      <label htmlFor="tv-link" className="shout shout-md">{t("Link or search")}</label>
      <Input id="tv-link" autoFocus value={text} onChange={setText} dir="auto" fieldClassName="h-12 rounded-none border-3 border-(--ink) bg-(--white)" inputClassName="text-title-3-medium" placeholder={t("Paste a YouTube link, or type what you look for")} />
      <p role="status" className="min-h-6 text-body-medium">{looking && !id ? t("YouTube is open next to this. Copy the link of a video and paste it here.") : ""}</p>
      <div className="flex gap-1.5">
        <Slab type="submit" tone="tomato" disabled={!text.trim()}>{id || !text.trim() ? t("Play for everybody") : t("Look on YouTube")}</Slab>
        <Slab onClick={onBack}>{t("Back")}</Slab>
      </div>
    </form>
  );
}
