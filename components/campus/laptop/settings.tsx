import { RiImageAddLine } from "@remixicon/react";
import { useRef, useState } from "react";
import { Kbd } from "@/components/base/kbd/kbd";
import { Radio, RadioGroup } from "@/components/base/radio/radio";
import { Switch } from "@/components/base/switch/switch";
import { later, t } from "../say";
import { TouchButton } from "../ui";
import { Scroll } from "./parts";
import { clearSaved, useSaved } from "./saved";
import { Wallpaper, WALLPAPERS } from "./wallpapers";

const checkPicture = (stored: unknown) => (typeof stored === "string" && stored.startsWith("data:image/") ? stored : undefined);
/** The student's own wallpaper, or "" if there is none. */
export const usePicture = () => useSaved("picture", "", checkPicture);

const checkId = (stored: unknown) => (stored === "own" || WALLPAPERS.some((w) => w.id === stored) ? (stored as string) : undefined);
export function useWallpaper() {
  const [id, change] = useSaved("wallpaper", WALLPAPERS[0].id, checkId);
  return { id, pick: (to: string) => change(() => to) };
}

export const useDark = () => useSaved("dark", false, (stored) => (typeof stored === "boolean" ? stored : undefined));

/** Small enough to keep in the browser, big enough for a screen. */
async function shrink(file: File) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

const TIPS: [keys: string[], what: string][] = [
  [["Ctrl", "K"], later("Search everything, or type a sum")],
  [["Shift", "←"], later("On a title bar: fill half the screen. Dragging to the edge does the same")],
  [["Shift", "↑"], later("On a title bar: fill the whole screen")],
];

export function Settings() {
  const wallpaper = useWallpaper();
  const [picture, setPicture] = usePicture();
  const [dark, setDark] = useDark();
  const [step, setStep] = useState<"idle" | "asking" | "cleared">("idle");
  const [problem, setProblem] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const pickFile = async (picked?: File) => {
    if (!picked) return;
    try {
      const small = await shrink(picked);
      setPicture(() => small);
      wallpaper.pick("own");
      setProblem("");
    } catch {
      setProblem(t("That file isn't a picture this browser can open."));
    }
  };

  return (
    <div className="flex h-full flex-col">
      <Scroll className="flex flex-col gap-7 p-4 pt-1">
        <section className="flex flex-col gap-3">
          <h3 id="os-wallpaper" className="font-display text-title-3-medium text-text-primary">
            {t("Wallpaper")}
          </h3>
          <RadioGroup aria-labelledby="os-wallpaper" value={wallpaper.id} onChange={wallpaper.pick} className="grid grid-cols-2 gap-3 @md:grid-cols-3">
            {[...WALLPAPERS, ...(picture ? [{ id: "own", name: later("Your picture") }] : [])].map(({ id, name }) => (
              // The round mark sits on the picture's corner
              <Radio key={id} value={id} className="relative *:last:w-full *:aria-hidden:absolute *:aria-hidden:end-2 *:aria-hidden:top-2 *:aria-hidden:z-10">
                <span className="block aspect-[16/10] overflow-hidden rounded-2xl">
                  <Wallpaper id={id} picture={picture} />
                </span>
                <span className="block px-1 py-1.5">{t(name)}</span>
              </Radio>
            ))}
          </RadioGroup>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => {
            void pickFile(e.target.files?.[0]);
            e.target.value = ""; // so the same file can be picked again
          }} />
          <TouchButton variant="secondary" leadingIcon={RiImageAddLine} className="self-start" onClick={() => file.current?.click()}>
            {t("Use your own picture")}
          </TouchButton>
          {problem ? <p role="alert" className="text-body-regular text-text-error-primary">{problem}</p> : null}
        </section>

        <Switch size="lg" isSelected={dark} onChange={(to) => setDark(() => to)} className="min-h-11 w-full flex-row-reverse justify-between">
          <span className="font-display text-title-3-medium text-text-primary">{t("Dark mode")}</span>
        </Switch>

        <section className="flex flex-col gap-3">
          <h3 className="font-display text-title-3-medium text-text-primary">{t("Good to know")}</h3>
          <dl className="flex flex-col gap-2.5">
            {TIPS.map(([keys, what]) => (
              <div key={what} className="flex items-baseline gap-3">
                <dt className="w-24 shrink-0"><span dir="ltr" className="inline-flex gap-1">{keys.map((key) => <Kbd key={key}>{key}</Kbd>)}</span></dt>
                <dd className="text-body-regular text-text-secondary">{t(what)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="flex flex-col items-start gap-3">
          <h3 className="font-display text-title-3-medium text-text-primary">{t("Saved on this device")}</h3>
          <p className="text-body-regular text-text-secondary">{t("Everything you make here stays in this browser. It is never sent anywhere.")}</p>
          {step === "asking" ? (
            <div role="alertdialog" aria-label={t("Delete everything?")} className="flex w-full flex-col gap-3 rounded-3xl bg-background-secondary-default p-4">
              <p className="text-body-medium text-text-primary">{t("Delete all your notes, cards, homework, drawings and scores? You can't undo this.")}</p>
              <div className="flex flex-wrap gap-2">
                <TouchButton variant="secondary" autoFocus onClick={() => setStep("idle")}>
                  {t("Keep them")}
                </TouchButton>
                <TouchButton
                  variant="danger"
                  onClick={() => {
                    clearSaved();
                    setStep("cleared");
                  }}
                >
                  {t("Delete everything")}
                </TouchButton>
              </div>
            </div>
          ) : (
            <TouchButton variant="secondary" onClick={() => setStep("asking")}>
              {t("Delete everything")}
            </TouchButton>
          )}
          <p role="status" className="text-body-medium text-text-primary">
            {step === "cleared" ? t("All gone. The laptop is like new.") : ""}
          </p>
        </section>
      </Scroll>
    </div>
  );
}
