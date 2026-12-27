import { randomUUID } from "node:crypto";
import { ROOM } from "@/components/campus/meet";
import { type Classes, countOf, line, MOST } from "@/components/campus/study";
import { refused } from "../friends/code";
import { whoIs } from "../friends/who";
import { addTopic, all, type Kept, open, save, saveToday, today, topicOf, topics } from "./kept";
import { failed, type Piece, readFile, study, unpacked } from "./teacher";

const A_DAY = 40; // materials for everybody together: whoever has the link spends the money of who has the key
const FROM_ONE = 15; // of them from one address: a whole class at school shares one
const AT_ONCE = MOST.bytes + 1e6; // bytes of uploads at the same time: each is in memory three times until Claude has it, and Cloudflare gives 128 MB for everything

const no = (status: number) => new Response(null, { status });
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** The room a request is about, or a refusal. Whoever knows the school code and has the link is in it, also in its voice chat. */
function roomOf(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  const id = request.headers.get("x-study-room") ?? "";
  return (!site || site === "same-origin") && ROOM.test(id) ? (refused(request) ?? id) : no(400);
}

/** All classes, or what is in one material. */
export async function GET(request: Request) {
  const id = roomOf(request);
  if (typeof id !== "string") return id;
  const room = await open(id);
  const wanted = new URL(request.url).searchParams.get("material");
  if (wanted) {
    const content = room.flatMap((c) => c.materials).find((m) => m.id === wanted)?.content;
    return content ? reply(content) : no(404);
  }
  const classes = room.map((c) => ({ ...c, materials: c.materials.map(({ id, title, state, failure, made, content }) => ({ id, title, state, failure, made, count: content ? countOf(content) : 0 })) }));
  return reply({ on: hasKey(), topic: await topicOf(id), classes } satisfies Classes);
}


/** New material for the class called `name`, which may be a new one: `file`s, and `text`. With `topic` the room itself is new, called `name` too, and everybody sees it. */
export async function POST(request: Request) {
  const id = roomOf(request);
  if (typeof id !== "string") return id;
  if (!hasKey()) return no(503);
  const who = whoIs((name) => request.headers.get(name)) ?? "";
  const made = await today();
  const enough = () => (all.busy.has(id) ? 409 : made[1] >= A_DAY || (who && (all.from.get(who) ?? 0) >= FROM_ONE) ? 429 : undefined); // one at a time
  const early = enough();
  if (early) return no(early); // before it has all come in
  let size = Number(request.headers.get("content-length")); // a server never takes more than it says
  if (!size) return no(411);
  if (size > AT_ONCE) return no(413);
  if (all.coming + size > AT_ONCE) return no(409);
  all.coming += size;
  const through = () => void ([all.coming, size] = [all.coming - size, 0]);
  const answer = await take(request, id, who, enough, through).catch((error) => {
    through();
    throw error;
  });
  if (answer.status !== 202) through();
  return answer;
}

/** Reads what came, and gets it going. `through` is for when it is out of memory again. */
async function take(request: Request, id: string, who: string, enough: () => number | undefined, through: () => void) {
  const from = await request.formData().catch(() => undefined);
  if (!from) return no(400);

  const files = from.getAll("file").filter((f) => f instanceof File);
  const text = from.get("text");
  if (files.length > MOST.files || (typeof text === "string" && text.length > MOST.text)) return no(413);
  const pieces: Piece[] = [];
  const space = unpacked();
  for (const file of files) {
    const piece = await readFile(file, space);
    if (!piece) return no(415);
    pieces.push(piece);
  }
  if (typeof text === "string" && text.trim()) pieces.push({ type: "text", text });
  if (!pieces.length) return no(400);

  const room = await open(id);
  const topic = from.has("topic");
  if (topic && (room.length || (await topicOf(id)))) return no(400);
  if (topic && (await topics()).length >= MOST.topics) return no(507);
  await today(); // it may be tomorrow by now
  const late = enough();
  if (late) return no(late);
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
  (await today())[1]++;
  all.from.set(who, (all.from.get(who) ?? 0) + 1);
  void saveToday();
  if (topic) await addTopic(id, name);
  void save(id, room);
  // Not `after` of Next.js: at Cloudflare there is none, and both servers go on with it by themselves
  void (async () => {
    const course = await study(pieces, place.name, (made) => {
      through();
      material.made = made;
    }).catch(failed).finally(() => all.busy.delete(id));
    through();
    delete material.made;
    if (typeof course === "string") Object.assign(material, { state: "failed", failure: course });
    else {
      const { title, ...content } = course;
      Object.assign(material, { state: "ready", title: title || material.title, content });
    }
    await save(id, room);
  })();
  return reply({ class: place.id, material: material.id }, 202);
}

/** Takes a material away, and the class with its last one. */
export async function DELETE(request: Request) {
  const id = roomOf(request);
  if (typeof id !== "string") return id;
  const room = await open(id);
  const wanted = new URL(request.url).searchParams.get("material");
  const place = room.find((c) => c.materials.some((m) => m.id === wanted && m.state !== "making"));
  if (!place) return no(404);
  place.materials = place.materials.filter((m) => m.id !== wanted);
  if (!place.materials.length) room.splice(room.indexOf(place), 1);
  await save(id, room);
  return no(204);
}
