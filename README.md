# School_Shit
SHIT

## Start it

Use Node.js 24 or newer. Run `npm install` once, then `npm run dev` for working on it, or `npm run build` and `npm start` to play. Open http://127.0.0.1:3000 and tap a room. For a private one, tap **Private room** and send its link with **Invite** in the menu.

`npm test` runs all the tests.

## Friends and voice chat

Everything goes through this one server: where your friends are, what they say to the game, and their voices. There is no other server to start and nothing to set up. Each browser keeps one WebSocket open to `/api/friends/live`, on the same address and port as the pages. Where a network blocks WebSockets the game still works by asking the server again and again, but voice chat doesn't.

- Tap **Join voice** and allow the microphone. A browser only allows it over HTTPS, or on localhost.
- You hear whoever is near you, less through a wall and nothing from far away. A whole class hears each other, and so do people in one race or game.
- Tap **Nearby** and invite friends to a group. A group hears each other wherever they are, and nobody else hears it. The server decides that: it never sends a voice to somebody who may not hear it.
- **Mute** beside a name is only for you.

Voices are never stored. Players never see each other's internet address. Anybody with the link of a room can go in and hear who is near them there, so keep private links in your group.

Rooms live in the memory of one server, so run one, behind an address with HTTPS such as a Cloudflare tunnel.

The server gives itself a higher priority than other programs, so friends don't wait while the computer is busy. Do the same for the tunnel. In PowerShell: `(Get-Process cloudflared).PriorityClass = "AboveNormal"`. While somebody plays, the 3D files for whoever comes in go out at a steady pace, for the same reason: see `app/api/friends/gently.ts`.
