// Stable IDs let players on the same server meet without trading a link. The first one is where everybody met before there was a lobby.
export const rooms = [
  { id: "7d1f6c1e-52b8-4c0a-9f3e-2a64b8d0c915", name: "Hangout" },
  { id: "b24edb4d-4354-4e06-8b97-43a0cb34bb41", name: "Study Club" },
  { id: "3693ada7-1301-45fa-91ea-fabb8a5e21b9", name: "Game Club" },
] as const;

export const roomId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

export function inviteFromHash(hash: string) {
  const id = new URLSearchParams(hash.slice(1)).get("voice");
  return id && roomId.test(id) ? id : null;
}
