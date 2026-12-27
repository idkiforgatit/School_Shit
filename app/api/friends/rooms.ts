import { createRooms } from "@/components/campus/meet";
import { type Look, readLook } from "@/components/campus/people";
import { refuse } from "./code";

// ponytail: rooms live in the memory of this one server. On several servers, or where functions
// sleep between requests, they need a store that all of those share.
const kept = globalThis as { recessRooms?: ReturnType<typeof createRooms<Look>> };
export const rooms = (kept.recessRooms ??= createRooms(readLook, refuse)); // survives a reload of this file in development
