"use client";

import { useState } from "react";
import { Classroom } from "./classroom";
import { Lounge } from "./lounge";
import { OUTFITS } from "./people";

/** The whole place: which room you are in, and what you carry between rooms. */
export function Campus() {
  const [inClass, setInClass] = useState(false);
  const [outfit, setOutfit] = useState(0);
  const [muted, setMuted] = useState(false);
  const shared = {
    look: OUTFITS[outfit],
    muted,
    onToggleMute: () => setMuted((m) => !m),
  };

  return (
    <main className="h-dvh overflow-hidden bg-campus">
      {inClass ? (
        <Classroom {...shared} onLeave={() => setInClass(false)} />
      ) : (
        <Lounge
          {...shared}
          onNextOutfit={() => setOutfit((o) => (o + 1) % OUTFITS.length)}
          onJoinClass={() => setInClass(true)}
        />
      )}
    </main>
  );
}
