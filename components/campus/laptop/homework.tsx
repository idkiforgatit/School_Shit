import { RiAddLine, RiDeleteBinLine } from "@remixicon/react";
import { type FormEvent, useState } from "react";
import { Checkbox } from "@/components/base/checkbox/checkbox";
import { TextareaBase } from "@/components/base/textarea/textarea";
import { cx } from "@/utils/cx";
import { later, spoken, t } from "../say";
import { TouchButton } from "../ui";
import { dateOn, dayIn, GROUPS, groupOf } from "./days";
import { dayOf } from "./leitner";
import { Field, QuietButton, Scroll, UndoBar } from "./parts";
import { isRecord, newId, useSaved } from "./saved";

/** `due` is a date like "2026-12-24", or empty. */
export type Task = { id: string; text: string; due: string; done: boolean };

const NONE: Task[] = [];
const isTask = (v: unknown): v is Task => isRecord(v) && typeof v.id === "string" && typeof v.text === "string" && typeof v.due === "string" && typeof v.done === "boolean";
const check = (stored: unknown) => (Array.isArray(stored) ? stored.filter(isTask) : undefined);

const soonest = (some: Task[], due: (t: Task) => string) => some.toSorted((a, b) => (dayIn(due(a)) || Infinity) - (dayIn(due(b)) || Infinity) || 0);

export function useHomework() {
  const [tasks, change] = useSaved("homework", NONE, check);
  return {
    tasks,
    change,
    /** Not done yet, the most urgent first. */
    todo: soonest(tasks.filter((t) => !t.done), (t) => t.due),
    tick: (id: string, done: boolean) => change((all) => all.map((t) => (t.id === id ? { ...t, done } : t))),
  };
}

export const dueWords = (due: string, today: number) => {
  const group = groupOf(due, today);
  if (group === "No date") return "";
  if (group === "Late" || group === "Today" || group === "Tomorrow") return t(group);
  const day = new Date(dayIn(due) * 86_400_000);
  return day.toLocaleDateString(spoken(), { timeZone: "UTC", weekday: "short", ...(group === "Next 7 days" ? {} : { day: "numeric", month: "short" }) });
};

export function Homework() {
  const { tasks, todo, change, tick } = useHomework();
  const today = dayOf(new Date());
  const [text, setText] = useState("");
  const [due, setDue] = useState(dateOn(today + 1));
  const [deleted, setDeleted] = useState<Task[]>();
  const [held, setHeld] = useState<Task>(); // stays where it is while you type a date, or the field would jump away
  const dueOf = (t: Task) => (held?.id === t.id ? held.due : t.due);
  const done = tasks.filter((t) => t.done);

  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    change((all) => [...all, { id: newId(), text: text.trim(), due, done: false }]);
    setText("");
  };
  const remove = (gone: Task[]) => {
    change((all) => all.filter((t) => !gone.includes(t)));
    setDeleted(gone);
  };
  const edit = (task: Task, to: Partial<Task>) => change((all) => all.map((t) => (t.id === task.id ? { ...t, ...to } : t)));

  const list = (name: string, some: Task[]) => (
    <section key={name} aria-label={t(name)}>
      <h3 className={cx("font-display px-1 pb-1.5 text-headline-medium", name === "Late" ? "text-text-error-primary" : "text-text-secondary")}>{t(name)}</h3>
      <ul className="flex flex-col gap-1.5">
        {some.map((task) => (
          <li key={task.id} className="flex items-start gap-1 rounded-2xl bg-background-secondary-default p-1">
            <Checkbox aria-label={t`Done: ${task.text}`} isSelected={task.done} onChange={(to) => tick(task.id, to)} className="size-11 shrink-0 justify-center" />
            <div className="flex min-w-0 flex-1 flex-wrap">
              {/* As tall as the text, so you can read all of it */}
              <TextareaBase
                dir={task.text ? "auto" : undefined}
                aria-label={t("Homework")}
                rows={1}
                resize="none"
                value={task.text}
                onChange={(e) => edit(task, { text: e.target.value })}
                fieldClassName="min-w-48 flex-1 rounded-xl bg-transparent p-0"
                className={cx("field-sizing-content min-h-11 px-1 py-2.5 text-headline-regular", task.done && "text-text-secondary line-through")}
              />
              <Field type="date" aria-label={t`${task.text}, when it's due`} value={task.due} onChange={(to) => edit(task, { due: to })} onFocus={() => setHeld(task)} onBlur={() => setHeld(undefined)} fieldClassName="bg-transparent px-1" className="w-40" inputClassName="text-text-secondary" />
            </div>
            <QuietButton icon={RiDeleteBinLine} label={t`Delete ${task.text}`} className="hover:bg-background-secondary-hover" onClick={() => remove([task])} />
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className="flex h-full flex-col">
      <form onSubmit={add} className="flex flex-wrap gap-2 px-3 pb-3">
        <Field aria-label={t("New homework")} placeholder={t("What do you have to do?")} enterKeyHint="done" value={text} onChange={setText} className="min-w-52 flex-1" />
        <Field type="date" aria-label={t("When it's due")} value={due} onChange={setDue} className="w-40 flex-1 @lg:flex-none" />
        <TouchButton type="submit" leadingIcon={RiAddLine} className="h-11">
          {t("Add")}
        </TouchButton>
      </form>
      <Scroll className="flex flex-col gap-4 px-3 pb-3">
        {GROUPS.flatMap((group) => {
          const some = soonest(todo.filter((t) => groupOf(dueOf(t), today) === group), dueOf);
          return some.length ? [list(group, some)] : [];
        })}
        {todo.length ? null : (
          <p className="px-1 py-2 text-body-regular text-text-secondary">{done.length ? t("All done. Nice work.") : t("Write down your homework and when it's due. The next few show on your desktop.")}</p>
        )}
        {done.length ? (
          <div className="flex flex-col gap-2">
            {list(later("Done"), done)}
            <TouchButton variant="secondary" className="self-start" onClick={() => remove(done)}>
              {t("Clear done")}
            </TouchButton>
          </div>
        ) : null}
      </Scroll>
      {deleted ? (
        <UndoBar
          key={deleted.map((t) => t.id).join()}
          text={deleted.length === 1 ? t`Deleted “${deleted[0].text}”` : t`Deleted ${deleted.length} done`}
          onGone={() => setDeleted(undefined)}
          onUndo={() => {
            change((all) => [...all, ...deleted]);
            setDeleted(undefined);
          }}
        />
      ) : null}
    </div>
  );
}
