"use client";
// Adding material (חומר): files, photos or text, and the class it is for, or a whole new room for it. Claude makes the course of it (app/api/classes).

import { RiCloseLine, RiFileAddLine } from "@remixicon/react";
import { useEffect, useRef, useState } from "react";
import { Textarea } from "@/components/base/textarea/textarea";
import { Field, QuietButton } from "./laptop/parts";
import type { Word } from "./meet";
import { later, t } from "./say";
import { line, MOST } from "./study";
import { type Frame, Page } from "./study-page";
import { Slab } from "./ui";
import { addMaterial, useClasses } from "./use-classes";

const SUBJECTS = [later("Maths"), later("Chemistry"), later("Physics"), later("Biology"), later("History"), later("English")];
const KINDS = ".pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,image/*";

type Props = { frame: Frame } & (
  | { /** The class it is probably for. */ name: string; /** Tells the others that there is something new. */ say: (word: Word) => void; onDone: () => void; taken?: undefined }
  | { /** It is for a new room, and these topics have one. */ taken: string[]; onDone: (room: string) => void }
);

export function AddPage(props: Props) {
  const { frame, taken } = props;
  const { classes, choose } = useClasses();
  const [name, setName] = useState(taken ? "" : props.name);
  const [over, setOver] = useState(false); // you hold files over the page
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState<string>(); // nothing until you want to type
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const here = useRef(true); // you haven't gone back in the meantime
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  const isTaken = (topic: string) => taken?.some((o) => o.toLowerCase() === line(topic, MOST.name).toLowerCase());
  const chips = !taken && classes.length ? classes.map((c) => c.name) : SUBJECTS.map((s) => t(s)).filter((s) => !isTaken(s));
  const add = (more: Iterable<File>) => setFiles((was) => [...was, ...more].slice(0, MOST.files));

  async function send() {
    if (isTaken(name)) return setProblem(t("That topic already has a room. Join it, or choose another name."));
    const room = taken && crypto.randomUUID();
    setBusy(true);
    setProblem("");
    const made = await addMaterial(name.trim(), files, text ?? "", room);
    setBusy(false);
    if (typeof made === "string") return setProblem(made);
    if (props.taken) return here.current ? props.onDone(room!) : undefined;
    choose({ id: made.class });
    props.say({ kind: "class" });
    if (here.current) props.onDone();
  }

  return (
    <Page
      frame={frame}
      title={taken ? t("New topic") : t("Add your material")}
      over={over}
      onFiles={{
        onDragOver: (e) => {
          e.preventDefault();
          setOver(true);
        },
        onDragLeave: () => setOver(false),
        onDrop: (e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        },
      }}
      actions={<Slab tone="tomato" disabled={busy || !name.trim() || (!files.length && !text?.trim())} onClick={() => void send()}>{busy ? t("Sending") : taken ? t("Make the room") : t("Make my course")}</Slab>}
    >
      {problem ? <p role="alert" className="text-headline-semibold text-text-error-primary">{problem}</p> : null}
      {files.length ? (
        <ul aria-label={t("Files")} className="flex flex-col">
          {files.map((file, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-headline-semibold">{file.name}</span>
              <QuietButton icon={RiCloseLine} label={t`Leave out ${file.name}`} onClick={() => setFiles(files.filter((f) => f !== file))} />
            </li>
          ))}
        </ul>
      ) : null}
      <input
        ref={input}
        type="file"
        accept={KINDS}
        multiple
        hidden
        onChange={(e) => {
          add([...(e.target.files ?? [])]); // now, because it is emptied
          e.target.value = ""; // so the same file can be picked again
        }}
      />
      {/* Side by side on a phone that lies on its side, or the class would be out of sight */}
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        <div className="flex min-w-0 flex-col items-start gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Slab tone="marigold" trailingIcon={RiFileAddLine} disabled={files.length >= MOST.files} onClick={() => input.current?.click()} className="gap-2 px-5">{files.length ? t("Add another") : t("Files or photos")}</Slab>
            {text === undefined ? <Slab onClick={() => setText("")}>{t("Paste text")}</Slab> : null}
          </div>
          {text === undefined ? null : <Textarea autoFocus label={t("Your text")} value={text} onChange={setText} maxLength={MOST.text} rows={4} autoResize maxRows={8} dir="auto" fieldClassName="rounded-none border-3 border-(--ink) bg-(--white)" className="text-headline-regular" />}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <Field label={taken ? t("What is it about?") : t("Which class is it for?")} value={name} onChange={setName} maxLength={MOST.name} dir="auto" autoComplete="off" fieldClassName="rounded-none border-3 border-(--ink) bg-(--white)" />
          <div role="group" aria-label={taken ? t("Topics") : t("Classes")} className="flex flex-wrap gap-1.5">
            {chips.filter((chip) => chip.toLowerCase() !== name.trim().toLowerCase()).map((chip) => (
              <Slab key={chip} size="s" onClick={() => setName(chip)} className="max-w-full">{chip}</Slab>
            ))}
          </div>
        </div>
      </div>
      <p className="max-w-prose text-body-regular text-text-secondary">{t("This goes to Claude, the AI that writes your course. Studyland keeps the course, not your file. Leave out names, grades and other private things.")} {taken ? t("The room shows up in the menu, and everybody can come in and learn from it.") : t("Everybody with the link to this room can use it.")}</p>
    </Page>
  );
}
