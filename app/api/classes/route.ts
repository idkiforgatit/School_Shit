import { randomUUID } from "node:crypto";
import { mkdir, readFile as read, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { after } from "next/server";
import { ROOM } from "@/components/campus/meet";
import { type Class, type Classes, type Content, countOf, line, type Material, MOST } from "@/components/campus/study";
import { failed, type Piece, readFile, study } from "./teacher";

// The classes of a room, in one file each. Only what Claude made is kept, never the material itself.
// ponytail: files on the disk of this one server, and all of a room in memory. Use a database on several servers.
type Kept = Omit<Material, "count"> & { content?: Content };
type Room = (Omit<Class, "materials"> & { materials: Kept[] })[];
const kept = globalThis as { recessClasses?: { rooms: Map<string, Promise<Room>>; busy: Set<string>; day: string; today: number; writing: Promise<unknown> } };
const all = (kept.recessClasses ??= { rooms: new Map(), busy: new Set(), day: "", today: 0, writing: Promise.resolve() });
const A_DAY = 40; // materials for everybody together: whoever has the link spends the money of who has the key

const FOLDER = process.env.RECESS_DATA || path.join(/* turbopackIgnore: true */ process.cwd(), "data");
const fileOf = (id: string) => path.join(/* turbopackIgnore: true */ FOLDER, `${id}.json`);

function open(id: string): Promise<Room> {
  let room = all.rooms.get(id);
  if (!room) {
    room = read(fileOf(id), "utf8").then((text) => JSON.parse(text) as Room, (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      all.rooms.delete(id); // try again next time, and never write over what is there
      throw error;
    });
    all.rooms.set(id, room);
  }
  return room;
}

function save(id: string, room: Room) {
  const text = JSON.stringify(room.map((c) => ({ ...c, materials: c.materials.filter((m) => m.state === "ready") })).filter((c) => c.materials.length));
  return (all.writing = all.writing.then(async () => {
    await mkdir(FOLDER, { recursive: true });
    await writeFile(`${fileOf(id)}.new`, text);
    await rename(`${fileOf(id)}.new`, fileOf(id));
  }).catch((error) => console.error("Classes not saved:", (error as Error).message)));
}

const no = (status: number) => new Response(null, { status });
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** Whoever has the link is in the room, as with voice: see ../voice/route.ts. */
function roomOf(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  const id = request.headers.get("x-study-room") ?? "";
  return (!site || site === "same-origin") && ROOM.test(id) ? id : undefined;
}

/** All classes, or what is in one material. */
export async function GET(request: Request) {
  const id = roomOf(request);
  if (!id) return no(400);
  const room = await open(id);
  const wanted = new URL(request.url).searchParams.get("material");
  if (wanted) {
    const content = room.flatMap((c) => c.materials).find((m) => m.id === wanted)?.content;
    return content ? reply(content) : no(404);
  }
  const classes = room.map((c) => ({ ...c, materials: c.materials.map(({ id, title, state, failure, made, content }) => ({ id, title, state, failure, made, count: content ? countOf(content) : 0 })) }));
  return reply({ on: hasKey(), classes } satisfies Classes);
}

/** The body, or nothing as soon as it is too big: not everybody says how big it will be. */
async function form(request: Request) {
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (let part = await reader?.read(); part && !part.done; part = await reader!.read()) {
    parts.push(part.value);
    if ((size += part.value.length) > MOST.bytes + 1e6) return void reader!.cancel();
  }
  return new Response(new Blob(parts as BlobPart[]), { headers: { "content-type": request.headers.get("content-type") ?? "" } }).formData().catch(() => null);
}

/** New material for the class called `name`, which may be a new one: `file`s, and `text`. */
export async function POST(request: Request) {
  const id = roomOf(request);
  if (!id) return no(400);
  if (!hasKey()) return no(503);
  const from = await form(request);
  if (from === undefined) return no(413);
  if (!from) return no(400);

  const files = from.getAll("file").filter((f) => f instanceof File);
  const text = from.get("text");
  if (files.length > MOST.files || (typeof text === "string" && text.length > MOST.text)) return no(413);
  const pieces: Piece[] = [];
  for (const file of files) {
    const piece = readFile(Buffer.from(await file.arrayBuffer()));
    if (!piece) return no(415);
    pieces.push(piece);
  }
  if (typeof text === "string" && text.trim()) pieces.push({ type: "text", text });
  if (!pieces.length) return no(400);

  const room = await open(id);
  const today = new Date().toISOString().slice(0, 10);
  if (all.day !== today) Object.assign(all, { day: today, today: 0 });
  if (all.busy.has(id)) return no(409); // one at a time
  if (all.today >= A_DAY) return no(429);
  const name = line(from.get("name"), MOST.name);
  if (!name) return no(400);
  let place = room.find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (!place && room.length >= MOST.classes) return no(507);
  if (!place) room.push((place = { id: randomUUID(), name, materials: [] }));
  if (place.materials.filter((m) => m.state !== "failed").length >= MOST.materials) return no(507);

  const title = files[0]?.name.replace(/\.\w+$/, "").slice(0, MOST.title) || "Notes";
  const material: Kept = { id: randomUUID(), title, state: "making" };
  place.materials = [...place.materials.filter((m) => m.state !== "failed"), material];
  all.busy.add(id);
  all.today++;
  after(async () => {
    const course = await study(pieces, (made) => (material.made = made)).catch(failed).finally(() => all.busy.delete(id));
    delete material.made;
    if (typeof course === "string") return void Object.assign(material, { state: "failed", failure: course });
    const { title, ...content } = course;
    Object.assign(material, { state: "ready", title: title || material.title, content });
    await save(id, room);
  });
  return reply({ class: place.id, material: material.id }, 202);
}

/** Takes a material away, and the class with its last one. */
export async function DELETE(request: Request) {
  const id = roomOf(request);
  if (!id) return no(400);
  const room = await open(id);
  const wanted = new URL(request.url).searchParams.get("material");
  const place = room.find((c) => c.materials.some((m) => m.id === wanted && m.state !== "making"));
  if (!place) return no(404);
  place.materials = place.materials.filter((m) => m.id !== wanted);
  if (!place.materials.length) room.splice(room.indexOf(place), 1);
  await save(id, room);
  return no(204);
}
