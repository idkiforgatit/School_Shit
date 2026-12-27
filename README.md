# School_Shit
SHIT

## Start it

Use Node.js 24 or newer. Run `npm install` once, then `npm run dev` for working on it, or `npm run build` and `npm start` to play. Open http://127.0.0.1:3000 and tap a room. For a private one, tap **Private room** and send its link with **Invite** in the menu.

`npm test` runs all the tests.

## Put it online

No computer has to stay on. Players open https://studyland.web.app: those pages are at Firebase (`firebase.json`). The rest is at Cloudflare, behind https://playstudyland.pages.dev (`cloudflare/pages/`): the 3D files, as Firebase only gives away 10 GB of downloads a month, and everything under `/api`, which is `cloudflare/worker.ts`. That is the server: one Durable Object with all rooms in its memory and the courses in its storage. Another address for the pages goes into `site` in `firebase.json` and `PAGES` in `cloudflare/wrangler.jsonc`, another one for the server into `next.config.ts`.

1. Once: `wrangler auth create studyland --scopes account:read user:read workers_scripts:write workers_tail:read pages:write`, and click **Allow** in the browser within two minutes. Then `wrangler pages project create playstudyland --production-branch main --cwd cloudflare/pages --profile studyland` (without `--cwd` it makes a Worker instead), `firebase login`, `firebase projects:addfirebase <a project of yours>`, `firebase hosting:sites:create studyland --project <that project>`, and put the name of that project into `deploy` in `package.json`.
2. Once, before the first players: `wrangler secret put SCHOOL_CODE --name studyland --profile studyland`, and type a code of at least 7 characters where it asks. Every device asks for it once, and without it the server gives nothing: no rooms, no voices, no courses. Without a code (or with a shorter one) the server stays shut. The same command changes it, for example when it got around: then every device asks again. On your own computer there is no code, unless you put `SCHOOL_CODE=` into `.env.local`.
3. `npm run deploy` builds the pages, checks the types and puts everything online. Whoever is playing is connected again by itself, but what was in the rooms (the whiteboard, a game) starts afresh.
4. Once, for the courses: `wrangler secret put ANTHROPIC_API_KEY --name studyland --profile studyland`, and paste the key where it asks. Without it everything works except new material.

The free plan stops the game until midnight UTC after 100,000 requests a day, and 20 messages of a player count as one. The paid plan has no such stop.

## Your own material, with Claude

Students upload what they have to learn, and Claude Haiku makes a course and questions of it. That needs a Claude API key, which only the server sees.

1. Make a key at https://platform.claude.com, and put some credit on the account there.
2. In the folder of the project, open the file `.env.local` (make it if it isn't there) and paste the key after the `=`: `ANTHROPIC_API_KEY=`. Git leaves this file out. Never send the key to anybody.
3. Run `npm run check:ai`. It says whether the key works, and never shows it.
4. Start the server again: it reads the key only when it starts.

Haiku costs $0.10 for a million tokens it reads and $0.50 for a million it writes (December 2026). Everybody with the school code shares your credit, so the server makes at most 40 courses a day (`A_DAY` in `app/api/classes/route.ts`), and you can set a limit for the account in the Console too. What students upload goes to Anthropic to be read, is deleted there afterwards, and isn't kept here: only the course is, in `data/` or in the storage of the Durable Object.

## Friends and voice chat

Everything goes through this one server: where your friends are, what they say to the game, and their voices. There is no other server to start and nothing to set up. Each browser keeps one WebSocket open to `/api/friends/live`, on the same address and port as the pages. Where a network blocks WebSockets the game still works by asking the server again and again, but voice chat doesn't.

- Tap **Join voice** and allow the microphone. A browser only allows it over HTTPS, or on localhost.
- You hear whoever is near you, less through a wall and nothing from far away. A whole class hears each other, and so do people in one race or game.
- Tap **Nearby** and invite friends to a group. A group hears each other wherever they are, and nobody else hears it. The server decides that: it never sends a voice to somebody who may not hear it.
- **Mute** beside a name is only for you.

Voices are never stored. Players never see each other's internet address. Anybody with the school code and the link of a room can go in and hear who is near them there, so keep private links in your group.

Rooms live in the memory of one server, so there is only ever one.

On a computer (`npm start`) the server gives itself a higher priority than other programs, so friends don't wait while the computer is busy. While somebody plays, the 3D files for whoever comes in go out at a steady pace, for the same reason: see `app/api/friends/gently.ts`.
