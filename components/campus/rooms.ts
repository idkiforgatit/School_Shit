// Stable IDs let players on the same server meet without trading a link. The first one is where everybody met before there was a lobby.
/** Every room is about a subject. `about` is how the ids of its topics in questions.ts start. */
export const rooms = [
  { id: "7d1f6c1e-52b8-4c0a-9f3e-2a64b8d0c915", name: "Maths", about: ["maths:"] },
  { id: "b24edb4d-4354-4e06-8b97-43a0cb34bb41", name: "Science", about: ["facts:body", "facts:units"] },
  { id: "3693ada7-1301-45fa-91ea-fabb8a5e21b9", name: "The world", about: ["facts:years", "facts:capitals"] },
  { id: "e0c5a3f2-6d19-4b7e-a4c8-5f21d97b3e60", name: "English", about: ["facts:words"] },
] as const;

/** What the lobby hears from the server: the rooms somebody made for a topic, and how many are in each room. */
export type OpenRooms = { topics: { id: string; name: string; /** Its course is there. */ ready: boolean }[]; here: Record<string, number>; voice: Record<string, number> };

export const roomId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

export function inviteFromHash(hash: string) {
  const id = new URLSearchParams(hash.slice(1)).get("voice");
  return id && roomId.test(id) ? id : null;
}
