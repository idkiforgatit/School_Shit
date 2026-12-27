"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/utils/cx";
import { Arrival } from "./hud";
import { Lobby } from "./lobby";

const never = () => () => {};
const isPhone = () => matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;

/** The game. On a phone it always lies on its side and fills the screen. */
export function Sideways() {
  const phone = useSyncExternalStore<boolean | undefined>(never, isPhone, () => undefined); // the server can't tell
  if (phone) return <Frame />;
  if (phone === false) return <Lobby />;
  return (
    <main className="bg-campus relative h-dvh overflow-hidden">
      <Arrival status="loading" name="" onName={() => {}} />
    </main>
  );
}

/** Android goes to full screen and turns by itself, at the first tap. An iPhone allows neither, so there the game is turned while the phone is upright. */
async function fill() {
  if (document.fullscreenElement || !document.fullscreenEnabled) return;
  try {
    await document.documentElement.requestFullscreen({ navigationUI: "hide" });
    await (screen.orientation as ScreenOrientation & { lock(to: string): Promise<void> }).lock("landscape");
  } catch {} // then it stays as it is
}

/** The game in a frame, because all in it (touches, sizes, `landscape:`) goes by the frame, whichever way that is turned. */
function Frame() {
  const frame = useRef<HTMLIFrameElement>(null);
  const [src] = useState(() => `/play${location.hash}`);
  const [typing, setTyping] = useState(false); // the keyboard is upright, so then the game is too

  useEffect(() => {
    const follow = () => {
      const game = frame.current?.contentWindow;
      if (game && location.hash) game.location.hash = location.hash; // somebody opened another invite here
    };
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);

  function listen() {
    const game = frame.current?.contentWindow;
    if (!game) return;
    const isTyping = () => Boolean(game.document.activeElement?.matches("input:not([type=checkbox], [type=radio], [type=range]), textarea, [contenteditable=true]"));
    // A moment later, or the tap that closes the keyboard would land beside its button
    const look = () => setTimeout(() => setTyping(isTyping()), 80);
    game.addEventListener("focusin", look);
    game.addEventListener("focusout", look);
    game.addEventListener("click", () => {
      history.replaceState(null, "", `/${game.location.hash}`); // the room, for when the page loads again
      if (!isTyping()) void fill();
    });
  }

  return (
    <main className="bg-campus fixed inset-0">
      {/* Clear of the camera and the round corners */}
      <div className="absolute inset-x-[max(env(safe-area-inset-left),env(safe-area-inset-right))] top-[env(safe-area-inset-top)] bottom-0 [container-type:size] portrait:bottom-[env(safe-area-inset-bottom)]">
        <iframe
          ref={frame}
          src={src}
          title="Studyland"
          allow="microphone; autoplay; fullscreen; screen-wake-lock; clipboard-write; web-share"
          onLoad={listen}
          className={cx("absolute top-1/2 left-1/2 h-[100cqh] w-[100cqw] -translate-1/2", !typing && "portrait:h-[100cqw] portrait:w-[100cqh] portrait:rotate-90")}
        />
      </div>
    </main>
  );
}
