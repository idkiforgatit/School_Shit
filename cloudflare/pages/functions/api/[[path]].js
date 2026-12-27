/** The pages come from Cloudflare Pages, for its short address. What isn't a page goes to the server: ../../../worker.ts */
export const onRequest = ({ request, env }) => env.SERVER.fetch(request);
