import { RiAddLine, RiArrowLeftLine, RiDeleteBinLine, RiDownloadLine, RiSearchLine } from "@remixicon/react";
import { useState } from "react";
import { TextareaBase } from "@/components/base/textarea/textarea";
import { cx } from "@/utils/cx";
import { spoken, t } from "../say";
import { TouchButton } from "../ui";
import { type AppProps, Field, Own, QuietButton, Scroll, UndoBar, useWanted } from "./parts";
import { isRecord, newId, useSaved } from "./saved";

type Note = { id: string; text: string; changed: number };

const NONE: Note[] = [];
const isNote = (v: unknown): v is Note =>
  isRecord(v) && typeof v.id === "string" && typeof v.text === "string" && typeof v.changed === "number";
const check = (stored: unknown) => (Array.isArray(stored) ? stored.filter(isNote) : undefined);

export const useNotes = () => useSaved("notes", NONE, check);

export const lines = (note: Note) => note.text.split("\n").map((line) => line.trim()).filter(Boolean);
export const title = (note: Note) => lines(note)[0] ?? t("New note");

function saveFile(note: Note) {
  const link = document.createElement("a");
  link.download = `${title(note).slice(0, 60)}.txt`;
  link.href = URL.createObjectURL(new Blob([note.text], { type: "text/plain" }));
  link.click();
  URL.revokeObjectURL(link.href);
}

export function Notes({ wanted }: AppProps) {
  const [notes, change] = useNotes();
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string>();
  const [deleted, setDeleted] = useState<Note>();
  const open = notes.find((n) => n.id === openId);

  const add = () => {
    const blank = notes.find((n) => !n.text.trim()); // one empty note is enough
    const note = blank ?? { id: newId(), text: "", changed: Date.now() };
    if (!blank) change((all) => [note, ...all]);
    setOpenId(note.id);
  };

  useWanted(wanted, (what) => (what === "new" ? add() : setOpenId(what)));

  const found = notes.filter((n) => n.text.toLowerCase().includes(search.trim().toLowerCase())).toSorted((a, b) => b.changed - a.changed);
  const words = open?.text.trim() ? open.text.trim().split(/\s+/).length : 0;

  const remove = (note: Note) => {
    change((all) => all.filter((n) => n.id !== note.id));
    setDeleted(note.text.trim() ? note : undefined);
    setOpenId(undefined);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1">
        {/* In a narrow window you see the list or the note, in a wide one both */}
        <div className={cx("flex min-w-0 flex-1 flex-col @xl:max-w-60 @xl:border-e @xl:border-separator-border", open && "hidden @xl:flex")}>
          <div className="flex flex-col gap-2 p-2">
            <TouchButton leadingIcon={RiAddLine} className="h-11 w-full" onClick={add}>
              {t("New note")}
            </TouchButton>
            {notes.length > 3 || search ? <Field type="search" aria-label={t("Find a note")} placeholder={t("Find a note")} leadingIcon={RiSearchLine} value={search} onChange={setSearch} /> : null}
          </div>
          <Scroll className="px-2 pb-2">
            {found.length ? (
              <ul className="flex flex-col gap-1">
                {found.map((note) => (
                    <li key={note.id}>
                      <button
                        type="button"
                        aria-current={note === open || undefined}
                        onClick={() => setOpenId(note.id)}
                        className={cx(
                          "flex min-h-14 w-full cursor-pointer flex-col justify-center rounded-2xl px-3 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring focus-visible:ring-inset",
                          note === open ? "bg-button-ghost-background text-button-ghost-foreground" : "text-text-primary hover:bg-background-secondary-default",
                        )}
                      >
                        <Own className="font-display w-full text-headline-medium">{title(note)}</Own>
                        <span className={cx("flex w-full gap-2 text-body-regular", note !== open && "text-text-secondary")}>
                          <span className="shrink-0">{new Date(note.changed).toLocaleDateString(spoken(), { day: "numeric", month: "short" })}</span>
                          <Own>{lines(note)[1]}</Own>
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="px-3 py-2 text-body-regular text-text-secondary">{notes.length ? t("No note has that in it.") : t("Your notes show up here. They stay on this device.")}</p>
            )}
          </Scroll>
        </div>

        {open ? (
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex items-center gap-1 p-2">
              <QuietButton icon={RiArrowLeftLine} label={t("All notes")} className="rtl:[&_svg]:-scale-x-100 @xl:hidden" onClick={() => setOpenId(undefined)} />
              <span className="min-w-0 flex-1 truncate px-2 text-body-regular text-text-secondary">{words === 1 ? t("Saved, 1 word") : words ? t`Saved, ${words} words` : t("Saves while you type")}</span>
              <QuietButton icon={RiDownloadLine} label={t("Save as a file")} disabled={!words} onClick={() => saveFile(open)} />
              <QuietButton icon={RiDeleteBinLine} label={t("Delete this note")} onClick={() => remove(open)} />
            </div>
            <TextareaBase
              key={open.id}
              dir={open.text ? "auto" : undefined}
              aria-label={t("Note")}
              placeholder={t("The first line is the title")}
              autoFocus={!open.text}
              value={open.text}
              onChange={(e) => {
                const text = e.target.value;
                change((all) => all.map((n) => (n.id === open.id ? { ...n, text, changed: Date.now() } : n)));
              }}
              resize="none"
              fieldClassName="min-h-0 flex-1 rounded-none bg-transparent p-0 ring-0"
              className="min-h-0 flex-1 px-4 pb-4 text-headline-regular"
            />
          </div>
        ) : (
          <p className="hidden flex-1 place-content-center p-6 text-center text-body-regular text-text-secondary @xl:grid">{t("Pick a note, or start a new one.")}</p>
        )}
      </div>
      {deleted ? (
        <UndoBar
          key={deleted.id}
          text={t`Deleted “${title(deleted)}”`}
          onGone={() => setDeleted(undefined)}
          onUndo={() => {
            change((all) => [...all, deleted]);
            setOpenId(deleted.id);
            setDeleted(undefined);
          }}
        />
      ) : null}
    </div>
  );
}
