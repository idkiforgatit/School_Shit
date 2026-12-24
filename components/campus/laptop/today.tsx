import { RiArrowRightSLine, RiPauseFill, RiPlayFill } from "@remixicon/react";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { cx } from "@/utils/cx";
import { spoken, t } from "../say";
import { TouchButton } from "../ui";
import { count, useDecks } from "./decks";
import { groupOf } from "./days";
import { dueWords, useHomework } from "./homework";
import { AppIcon } from "./icons";
import { dayOf, isDue } from "./leitner";
import { type AppProps, Own } from "./parts";
import { countdown, useFocusTimer } from "./timer";

const row = "flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-2xl px-2 text-start outline-none hover:bg-background-secondary-default focus-visible:ring-2 focus-visible:ring-border-focus-ring rtl:[&>svg:last-child]:-scale-x-100";

/** What's next, on the desktop. */
export function Today({ onOpen, className }: Pick<AppProps, "onOpen"> & { className?: string }) {
  const { todo, tick } = useHomework();
  const [decks] = useDecks();
  const { ends, leftNow, minutes, begin, change } = useFocusTimer();
  const now = new Date();
  const today = dayOf(now);
  const cards = decks.reduce((sum, deck) => sum + deck.cards.filter((c) => isDue(c, today)).length, 0);

  return (
    <section aria-label={t("Today")} className={cx("flex flex-col gap-1 rounded-3xl bg-background-primary-default p-3 shadow-xl", className)}>
      <h2 className="font-display px-2 pt-1 pb-1.5 text-title-2-medium text-text-primary">{now.toLocaleDateString(spoken(), { weekday: "long", day: "numeric", month: "long" })}</h2>
      {todo.length ? (
        <ul>
          {todo.slice(0, 3).map((task) => (
            <li key={task.id} className="flex min-h-11 items-center gap-1 rounded-2xl pe-2">
              <Checkbox aria-label={t`Done: ${task.text}`} isSelected={false} onChange={() => tick(task.id, true)} className="size-11 shrink-0 justify-center" />
              <Own className="min-w-0 flex-1 text-headline-regular text-text-primary">{task.text}</Own>
              <span className={cx("shrink-0 text-body-medium", groupOf(task.due, today) === "Late" ? "text-text-error-primary" : "text-text-secondary")}>{dueWords(task.due, today)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <button type="button" className={row} onClick={() => onOpen("homework")}>
        <AppIcon id="homework" />
        <span className="min-w-0 flex-1 truncate text-headline-regular text-text-primary">{todo.length > 3 ? t`${todo.length - 3} more to do` : todo.length ? t("All homework") : t("No homework written down")}</span>
        <RiArrowRightSLine className="size-5 shrink-0 text-foreground-icon-tertiary" aria-hidden />
      </button>
      <button type="button" className={row} onClick={() => onOpen("cards")}>
        <AppIcon id="cards" />
        <span className="min-w-0 flex-1 truncate text-headline-regular text-text-primary">{cards ? t`${count(cards)} to study` : t("Cards done for today")}</span>
        <RiArrowRightSLine className="size-5 shrink-0 text-foreground-icon-tertiary" aria-hidden />
      </button>
      <TouchButton
        variant="ghost"
        leadingIcon={ends ? RiPauseFill : RiPlayFill}
        className="mt-1.5 tabular-nums"
        onClick={() => {
          if (ends) change((old) => ({ ...old, left: Math.max(0, ends - Date.now()), ends: undefined }));
          else if (leftNow && leftNow < minutes * 60_000) change((old) => ({ ...old, ends: Date.now() + old.left }));
          else begin(25);
        }}
      >
        {ends ? t`Pause at ${countdown(leftNow)}` : leftNow && leftNow < minutes * 60_000 ? t`Go on, ${countdown(leftNow)} left` : t("Focus for 25 minutes")}
      </TouchButton>
    </section>
  );
}
