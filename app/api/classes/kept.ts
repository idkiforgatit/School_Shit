import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Class, Content, Material } from "@/components/campus/study";

// The classes of a room, in one file each, and which rooms are about a topic somebody made. Only what Claude made is kept, never the material itself.
// ponytail: files on the disk of this one server, and all of a room in memory. Use a database on several servers.
export type Kept = Omit<Material, "count"> & { content?: Content };
export type Room = (Omit<Class, "materials"> & { materials: Kept[] })[];
type Named = { id: string; name: string }[];
const kept = globalThis as { recessClasses?: { files: Map<string, Promise<unknown>>; busy: Set<string>; from: Map<string, number>; writing: Promise<unknown> } };
export const all = (kept.recessClasses ??= { files: new Map(), busy: new Set(), from: new Map(), writing: Promise.resolve() });

const FOLDER = process.env.RECESS_DATA || path.join(/* turbopackIgnore: true */ process.cwd(), "data");
const fileOf = (name: string) => path.join(/* turbopackIgnore: true */ FOLDER, `${name}.json`);

/** The list in a file, always the same one. Empty when there is no file yet. */
function list<T extends unknown[]>(name: string): Promise<T> {
  let file = all.files.get(name) as Promise<T> | undefined;
  if (!file) {
    file = readFile(fileOf(name), "utf8").then((text) => JSON.parse(text) as T, (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [] as unknown as T;
      all.files.delete(name); // try again next time, and never write over what is there
      throw error;
    });
    all.files.set(name, file);
  }
  return file;
}

function write(name: string, what: unknown) {
  const text = JSON.stringify(what);
  return (all.writing = all.writing.then(async () => {
    await mkdir(FOLDER, { recursive: true });
    await writeFile(`${fileOf(name)}.new`, text);
    await rename(`${fileOf(name)}.new`, fileOf(name));
  }).catch((error) => console.error("Classes not saved:", (error as Error).message)));
}

export const open = (id: string) => list<Room>(id);
export const save = (id: string, room: Room) => write(id, room.map((c) => ({ ...c, materials: c.materials.filter((m) => m.state === "ready") })).filter((c) => c.materials.length));

/** The day and how many courses were made on it, always the same list. A restart doesn't start it again. `all.from` has how many of them came from which address, only in memory. */
export async function today() {
  const made = await list<[day: string, count: number]>("today");
  const day = new Date().toISOString().slice(0, 10);
  if (made[0] !== day) {
    [made[0], made[1]] = [day, 0];
    all.from.clear();
  }
  return made;
}
export const saveToday = async () => write("today", await today());

/** The rooms somebody made for a topic, as long as there is something to learn in them. */
export async function topics() {
  const named = await list<Named>("topics");
  const states = await Promise.all(named.map(async ({ id }) => new Set((await open(id)).flatMap((c) => c.materials.map((m) => m.state)))));
  return named.flatMap((topic, i) => (states[i].has("ready") || states[i].has("making") ? [{ ...topic, ready: states[i].has("ready") }] : []));
}
export const topicOf = async (id: string) => (await list<Named>("topics")).find((topic) => topic.id === id)?.name;
export async function addTopic(id: string, name: string) {
  const named = await list<Named>("topics");
  named.push({ id, name });
  await write("topics", named);
}
