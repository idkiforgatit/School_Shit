# School_Shit
SHIT

## Start it

Use Node.js 24 or newer. Run `npm install` once, then `npm run dev` for working on it, or `npm run build` and `npm start` to play. Open http://127.0.0.1:3000 and tap a room. For a private one, tap **Private room** and send its link with **Invite** in the menu.

`npm test` runs all the tests.

## Your own material, with Claude

Students upload what they have to learn, and Claude Haiku makes a course and questions of it. That needs a Claude API key, which only the server sees.

1. Make a key at https://platform.claude.com, and put some credit on the account there.
2. In the folder of the project, open the file `.env.local` (make it if it isn't there) and paste the key after the `=`: `ANTHROPIC_API_KEY=`. Git leaves this file out. Never send the key to anybody.
3. Run `npm run check:ai`. It says whether the key works, and never shows it.
4. Start the server again: it reads the key only when it starts.

Haiku costs $0.10 for a million tokens it reads and $0.50 for a million it writes (December 2026). Everybody with the link shares your credit, so the server makes at most 40 courses a day (`A_DAY` in `app/api/classes/route.ts`), and you can set a limit for the account in the Console too. What students upload goes to Anthropic to be read, and isn't kept here: only the course is, in `data/`.

## Friends and voice chat

Everything goes through this one server: where your friends are, what they say to the game, and their voices. There is no other server to start and nothing to set up. Each browser keeps one WebSocket open to `/api/friends/live`, on the same address and port as the pages. Where a network blocks WebSockets the game still works by asking the server again and again, but voice chat doesn't.

- Tap **Join voice** and allow the microphone. A browser only allows it over HTTPS, or on localhost.
- You hear whoever is near you, less through a wall and nothing from far away. A whole class hears each other, and so do people in one race or game.
- Tap **Nearby** and invite friends to a group. A group hears each other wherever they are, and nobody else hears it. The server decides that: it never sends a voice to somebody who may not hear it.
- **Mute** beside a name is only for you.

Voices are never stored. Players never see each other's internet address. Anybody with the link of a room can go in and hear who is near them there, so keep private links in your group.

Rooms live in the memory of one server, so run one, behind an address with HTTPS such as a Cloudflare tunnel.

The server gives itself a higher priority than other programs, so friends don't wait while the computer is busy. Do the same for the tunnel. In PowerShell: `(Get-Process cloudflared).PriorityClass = "AboveNormal"`. While somebody plays, the 3D files for whoever comes in go out at a steady pace, for the same reason: see `app/api/friends/gently.ts`.
