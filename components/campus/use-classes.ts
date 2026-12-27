"use client";
// The classes of the room you are in, and which one everything asks about. One store for the page: every game looks in here (see `useQuiz`).

import { useEffect, useSyncExternalStore } from "react";
import { withCode } from "./code";
import { SERVER } from "./file";
import { isRecord, useSaved } from "./laptop/saved";
import type { Beat } from "./lesson";
import type { Riddle } from "./boss";
import type { Course, Probe } from "./learn";
import { type Subject, subjectOf, type Topic } from "./questions";
import { inviteFromHash, rooms } from "./rooms";
import { later, t } from "./say";
import { type Class, classCourse, type Classes, type Content, type Material, MOST, studyTopic } from "./study";

/** A class, or only one material of it. Without `id` it is what the room is about, and an empty one is nothing. */
export type Chosen = { id?: string; material?: string };
/** What you learn now, ready to play. */
export type Study = { topic: Topic; /** What the games ask, by its words: a friend sends no more than those. */ asked: Map<string, Probe>; course: Course; riddles: Riddle[]; lessons: { title: string; beats: Beat[] }[] };
type Store = Classes & { /** Whether the server has answered yet. */ known: boolean; contents: Map<string, Content> };

const NONE: Store = { on: false, classes: [], known: false, contents: new Map() };
let store = NONE;
const listeners = new Set<() => void>();
const studies = new Map<string, Study>(); // the same one every time, so that a game goes on where the last one was
const latest = new Map<string, Study>(); // of each class
const change = (to: Partial<Store>) => {
  store = { ...store, ...to };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const here = () => inviteFromHash(location.hash) ?? ""; // lobby.tsx has put it there
const subjects = new Map<string, Subject>(rooms.map((room) => [room.id, subjectOf(room)]));

const call = (query = "", init?: RequestInit, room = here()) => fetch(`${SERVER}/api/classes${query}`, { ...init, headers: { ...withCode(), "x-study-room": room } });

let timer: ReturnType<typeof setTimeout> | undefined;
/** Looks what there is. While something is being made it looks again by itself. */
export async function refreshClasses() {
  clearTimeout(timer);
  const room = here();
  // `null` is a no, and nothing at all is no connection, or a server that is just starting again
  const got: Classes | null | undefined = await call("", { signal: AbortSignal.timeout(15_000) }).then((answer) => (answer.ok ? answer.json() : answer.status < 500 && answer.status !== 429 ? null : undefined)).catch(() => undefined);
  if (room !== here()) return;
  if (got) change({ on: got.on, topic: got.topic, classes: got.classes, known: true });
  clearTimeout(timer);
  if (got === undefined) timer = setTimeout(refreshClasses, 5000);
  else if (got?.classes.some((c) => c.materials.some((m) => m.state === "making"))) timer = setTimeout(refreshClasses, 2500);
}

/** What was made from the material of a class, once all of it is here. */
function made({ id, name }: Class, wanted: Material[]): Study | undefined {
  const there = wanted.flatMap((m) => store.contents.get(m.id) ?? []);
  if (!there.length) return;
  if (there.length < wanted.length) return latest.get(`${id} ${name}`); // something new is on its way: go on with what there was until then
  const key = `${name} ${wanted.map((m) => m.id).join()}`;
  let study = studies.get(key);
  if (!study) {
    const all = there.flatMap((c, i) => c.questions.map((q) => ({ unit: 0, ...q, id: `${wanted[i].id} ${q.id}` })));
    studies.set(key, (study = {
      course: classCourse(id, name, wanted, there),
      topic: studyTopic(`class:${key}`, name, all),
      asked: new Map(all.map((q) => [q.ask, q])),
      riddles: there.flatMap((c) => c.riddles),
      lessons: there.flatMap((c, i) => (c.lesson.length ? { title: wanted[i].title, beats: c.lesson } : [])),
    }));
  }
  latest.set(`${id} ${name}`, study);
  return study;
}
export const isReady = (m: Material) => m.state === "ready";

const HEBREW = /[\u0590-\u05ff]/;
/** Whether it got here. */
async function load(id: string) {
  const answer = await call(`?material=${id}`).catch(() => undefined);
  if (!answer?.ok) return false;
  const content: Content = await answer.json();
  // The chalkboard can only write with letters that are there
  const text = JSON.stringify(content);
  const page = document.querySelector(".font-display");
  if (HEBREW.test(text) && page) await document.fonts.load(`600 40px ${getComputedStyle(page).fontFamily}`, text.replace(/[^\u05d0-\u05ea]/g, "").slice(0, 50)).catch(() => {});
  change({ contents: new Map(store.contents).set(id, content) });
  return true;
}

type Saved = Chosen & { room?: string };
const text = (v: unknown) => (typeof v === "string" ? v : undefined);
const check = (v: unknown): Saved | undefined => (isRecord(v) ? { id: text(v.id), material: text(v.material), room: text(v.room) } : undefined);

export function useClasses() {
  const { on, topic, classes, known, contents } = useSyncExternalStore(subscribe, () => store, () => NONE);
  const [saved, save] = useSaved<Saved>("class", {}, check);
  const room = here();
  const chosen: Chosen = saved.room === room ? saved : {}; // in another room you learn something else
  const place = classes.find((c) => c.id === chosen.id) ?? (topic && chosen.id === undefined ? classes[0] : undefined);
  const only = place?.materials.find((m) => m.id === chosen.material);
  const wanted = (only ? [only] : (place?.materials ?? [])).filter(isReady);

  const study = place && made(only ? { ...place, name: only.title } : place, wanted);
  return { on, known, classes, place, only, study, /** What somebody made this room for. */ made: topic, /** What we made it for. */ subject: subjects.get(room), choose: (to: Chosen) => save(() => ({ ...to, room })), /** Still to be fetched. */ missing: wanted.filter((m) => !contents.has(m.id)).map((m) => m.id).join() };
}

/** Keeps the store filled for the room you are in. Use it once. */
export function useClassRoom(ready: boolean) {
  const { missing } = useClasses();
  useEffect(() => {
    if (!ready) return;
    void refreshClasses();
    addEventListener("hashchange", refreshClasses);
    return () => {
      clearTimeout(timer);
      removeEventListener("hashchange", refreshClasses);
    };
  }, [ready]);
  useEffect(() => {
    let again: ReturnType<typeof setTimeout> | undefined;
    let here = true;
    const get = async () => {
      const got = await Promise.all(missing.split(",").map((id) => !id || load(id)));
      if (here && got.includes(false)) again = setTimeout(get, 4000); // no connection
    };
    void get();
    return () => {
      here = false;
      clearTimeout(again);
    };
  }, [missing]);
}

/** Pictures as large as Claude looks at them, or a few photos would be too much to send. */
async function smaller(file: File) {
  if (!file.type.startsWith("image/")) return file;
  try {
    const picture = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(picture.width, picture.height));
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [Math.round(picture.width * scale), Math.round(picture.height * scale)];
    const paper = canvas.getContext("2d")!;
    paper.fillStyle = "white"; // or what one can see through turns black
    paper.fillRect(0, 0, canvas.width, canvas.height);
    paper.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }) : file;
  } catch {
    return file; // the server says so if it can't read it either
  }
}

const TROUBLE: Record<number, string> = {
  409: later("Something else is still being made here. Try again when it's done."),
  413: later("That's too much at once. Try one chapter, or fewer photos."),
  415: later("Can't read one of these. Use a PDF, photos, Word, PowerPoint or plain text."),
  429: later("That was enough for today. Try again tomorrow."),
  503: later("Making questions isn't switched on here yet."),
  507: later("There's no room for more here. Delete an old one first."),
};

/** Sends material to a class. With `room` it makes that room, for this topic. Gives the class and the material, or what went wrong in words. */
export async function addMaterial(name: string, files: File[], text: string, room?: string): Promise<{ class: string; material: string } | string> {
  const form = new FormData();
  if (room) form.set("topic", "yes");
  form.set("name", name);
  form.set("text", text);
  const small = await Promise.all(files.map(smaller));
  if (small.reduce((sum, { size }) => sum + size, 0) > MOST.bytes) return t(TROUBLE[413]); // before it has all gone up
  for (const file of small) form.append("file", file);
  const answer = await call("", { method: "POST", body: form }, room).catch(() => undefined);
  if (room && answer?.status === 507) return t("There are enough topics for now. Join one of them, or delete an old one's material first.");
  if (!answer?.ok) return (answer && TROUBLE[answer.status] && t(TROUBLE[answer.status])) || t("That didn't get through. Check your connection and try again.");
  const made = await answer.json();
  if (!room) await refreshClasses();
  return made;
}

export async function deleteMaterial(id: string) {
  await call(`?material=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
  await refreshClasses();
}
