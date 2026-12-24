import { useState } from "react";
import { cx } from "@/utils/cx";
import { spoken, t } from "../say";
import { TouchButton } from "../ui";
import { type AppProps, Scroll, useWanted } from "./parts";
import { ELEMENTS, type Kind, nameOf } from "./table";

const LOOK: Record<Kind, string> = {
  Nonmetal: "bg-chart-4/35",
  "Noble gas": "bg-chart-5/35",
  "Alkali metal": "bg-chart-3/35",
  "Alkaline earth metal": "bg-chart-8/40",
  Metalloid: "bg-chart-2/40",
  Halogen: "bg-chart-1/40",
  "Other metal": "bg-chart-neutral/60",
  "Transition metal": "bg-chart-6/25",
  Lanthanide: "bg-chart-7/30",
  Actinide: "bg-chart-9/25",
};

/** Names that mean something else too, in the Hebrew and in the English Wikipedia. */
const UNCLEAR = { he: ["B", "Ar", "Ag"], en: ["Hg"] };

export function Elements({ wanted, onOpen }: AppProps) {
  const [symbol, setSymbol] = useState("H");
  useWanted(wanted, setSymbol);
  const one = ELEMENTS.find((e) => e.symbol === symbol) ?? ELEMENTS[0];

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-3 pb-3">
        <div className={cx("grid size-20 shrink-0 place-content-center rounded-2xl text-center text-text-primary", LOOK[one.kind])}>
          <span className="text-body-regular">{one.number}</span>
          <span className="font-display text-title-1-medium">{one.symbol}</span>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display truncate text-title-2-medium text-text-primary">{nameOf(one)}</h3>
          <p className="text-body-regular text-text-secondary">{t(one.kind)}</p>
          <p className="text-body-regular text-text-secondary">{one.row > 7 ? t`Atomic mass ${one.weight}, period ${one.row - 3}` : t`Atomic mass ${one.weight}, group ${one.column}, period ${one.row}`}</p>
        </div>
        <TouchButton variant="secondary" onClick={() => onOpen("wikipedia", UNCLEAR[spoken()].includes(one.symbol) ? t`${nameOf(one)} (element)` : nameOf(one))}>
          {t("Read more")}
        </TouchButton>
      </div>
      {/* The table starts with hydrogen on the left, also in Hebrew */}
      <Scroll dir="ltr" className="px-3 pt-1 pb-3">
        <ul className="grid w-max grid-cols-[repeat(18,2.75rem)] grid-rows-[repeat(7,2.75rem)_0.75rem_repeat(2,2.75rem)] gap-1 @5xl:w-full @5xl:grid-cols-[repeat(18,minmax(0,1fr))]">
          {ELEMENTS.map((e) => (
            <li key={e.symbol} style={{ gridRow: e.row, gridColumn: e.column }}>
              <button
                type="button"
                aria-label={`${nameOf(e)}, ${t(e.kind)}`}
                aria-pressed={e === one}
                title={nameOf(e)}
                onClick={() => setSymbol(e.symbol)}
                className={cx(
                  "flex size-full cursor-pointer flex-col items-center justify-center rounded-lg text-text-primary outline-none hover:ring-2 hover:ring-border-button-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                  LOOK[e.kind],
                  e === one && "ring-2 ring-accent-600 hover:ring-accent-600",
                )}
              >
                <span className="text-caption-2-medium">{e.number}</span>
                <span className="font-display text-headline-medium">{e.symbol}</span>
              </button>
            </li>
          ))}
        </ul>
        <ul dir="auto" aria-label={t("Colours")} className="flex flex-wrap gap-x-4 gap-y-1.5 pt-4">
          {Object.entries(LOOK).map(([kind, look]) => (
            <li key={kind} className="flex items-center gap-1.5 text-body-regular text-text-secondary">
              <span className={cx("size-3.5 rounded-sm", look)} aria-hidden />
              {t(kind)}
            </li>
          ))}
        </ul>
      </Scroll>
    </div>
  );
}
