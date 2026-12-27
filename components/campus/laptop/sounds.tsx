import { RiDrizzleLine, RiFireLine, RiMusic2Line, RiMoonLine, RiPlayFill, RiSailboatLine, RiStopFill, RiWindyLine } from "@remixicon/react";
import { Slider } from "@/components/base/slider/slider";
import { cx } from "@/utils/cx";
import { later, t } from "../say";
import { TouchButton } from "../ui";
import { type Levels, play, silence, type SoundId, useIsPlaying } from "./audio";
import { type Icon, Scroll } from "./parts";
import { isRecord, useSaved } from "./saved";

const SOUNDS: { id: SoundId; name: string; icon: Icon }[] = [
  { id: "rain", name: later("Rain"), icon: RiDrizzleLine },
  { id: "waves", name: later("Waves"), icon: RiSailboatLine },
  { id: "wind", name: later("Wind"), icon: RiWindyLine },
  { id: "fire", name: later("Campfire"), icon: RiFireLine },
  { id: "hum", name: later("Low hum"), icon: RiMoonLine },
  { id: "piano", name: later("Slow piano"), icon: RiMusic2Line },
];

const NONE: Levels = {};
const check = (stored: unknown): Levels | undefined =>
  isRecord(stored) ? Object.fromEntries(SOUNDS.flatMap(({ id }) => (typeof stored[id] === "number" && stored[id] >= 0 && stored[id] <= 100 ? [[id, stored[id]]] : []))) : undefined;

export function Sounds() {
  const [levels, change] = useSaved("sounds", NONE, check);
  const on = useIsPlaying();
  const picked = SOUNDS.filter(({ id }) => levels[id]);
  const names = picked.map((s) => t(s.name).toLowerCase()).join(", ");

  const set = (id: SoundId, level: number) => {
    const next = { ...levels, [id]: level };
    change(() => next);
    if (on || level) play(next); // turning one down doesn't start the others
  };

  return (
    <div className="flex h-full flex-col">
      <Scroll className="px-3 pb-3">
        <ul className="grid grid-cols-2 gap-2 @lg:grid-cols-3">
          {SOUNDS.map(({ id, name, icon: Picture }) => {
            const level = levels[id] ?? 0;
            return (
              <li key={id} className={cx("flex h-34 flex-col rounded-3xl p-1.5", level ? "bg-button-ghost-background" : "bg-background-secondary-default")}>
                <button
                  type="button"
                  aria-pressed={!!level}
                  onClick={() => set(id, level ? 0 : 60)}
                  className={cx(
                    "font-display flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl text-headline-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                    level ? "text-button-ghost-foreground" : "text-text-primary hover:bg-background-secondary-hover",
                  )}
                >
                  <Picture className="size-7" aria-hidden />
                  {t(name)}
                </button>
                {level ? (
                  <div className="px-3 pb-1">
                    <Slider aria-label={t`${t(name)}, how loud`} thumbLabel={t`${t(name)}, how loud`} showTooltip={false} className="*:h-11" minValue={5} value={level} onChange={(to) => set(id, to)} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Scroll>
      <div className="flex items-center gap-3 border-t border-separator-border p-3">
        <p role="status" className="min-w-0 flex-1 truncate px-1 text-body-regular text-text-secondary">
          {!picked.length ? t("Tap a sound. You can mix them.") : on ? t`Playing: ${names}` : t`Stopped: ${names}`}
        </p>
        <TouchButton variant={on ? "secondary" : "primary"} disabled={!picked.length} leadingIcon={on ? RiStopFill : RiPlayFill} onClick={() => (on ? silence() : play(levels))}>
          {on ? t("Stop") : t("Play")}
        </TouchButton>
      </div>
    </div>
  );
}
