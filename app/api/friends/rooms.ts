import { createRooms } from "@/components/campus/meet";
import { type Look, readLook } from "@/components/campus/people";

// ponytail: rooms live in the memory of this one server. On several servers, or where functions
// sleep between requests, send the same words over LiveKit data messages or a socket instead.
const kept = globalThis as { recessRooms?: ReturnType<typeof createRooms<Look>> };
export const rooms = (kept.recessRooms ??= createRooms(readLook)); // survives a reload of this file in development
