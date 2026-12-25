/** Where a file in public/ is. The `v` changes when any of them does (see next.config.ts), so a browser can keep them for good and never has to ask again. */
export const file = (path: string) => `${path}?v=${process.env.FILES}`;
