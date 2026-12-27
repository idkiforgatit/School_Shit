/** Where the game's server is when the pages have another address (see next.config.ts), or nothing. */
export const SERVER = process.env.SERVER ?? "";

/** Where a file in public/ is. The `v` changes when any of them does (see next.config.ts), so a browser can keep them for good and never has to ask again.
 * What makes sound is code, and a browser only runs that from the page's own address. */
export const file = (path: string) => `${path.startsWith("/sound/") ? "" : SERVER}${path}?v=${process.env.FILES}`;

/** The address of an open line to a room. */
export const lineTo = (room: string) => `${(SERVER || location.origin).replace(/^http/, "ws")}/api/friends/live?room=${encodeURIComponent(room)}`;
