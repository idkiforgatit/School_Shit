# School_Shit
SHIT

## Campus voice chat

Use Node.js 24 or newer. Choose one local server setup.

- On Windows x64, extract the [official LiveKit zip](https://github.com/livekit/livekit/releases/download/v1.14.1/livekit_1.14.1_windows_amd64.zip) into `%LOCALAPPDATA%\Recess\livekit-1.14.1` so it contains `livekit-server.exe`. All sockets use loopback. Signaling uses TCP 7880 and audio uses UDP 7882. A local TURN relay on TCP 7881 with UDP ports 17890–17950 supports Chrome with saved microphone permissions. The native ICE TCP listener is disabled because it listens on all interfaces.
- Alternatively, start Docker Desktop with Linux containers. The launcher uses Docker when the Windows binary is absent. Use `npm run voice -- --docker` to select Docker explicitly.

From the project root, follow these steps.

1. Run `npm install` once, then `npm run voice` to start both LiveKit and Next.js.
2. Open the local URL printed by Next.js, normally http://127.0.0.1:3000.
3. Tap **Hangout**, **Study Club** or **Game Club** to go in. In another browser window on the same computer, enter the same room. For a private group, tap **Private room** and copy its link with **Invite** in the menu. Whoever opens it sees that private room first in the lobby.
4. Once inside, click **Join voice** in both windows. Use headphones. Choose **Enable sound** if prompted, then **Unmute** to grant microphone access. **Rooms** in the menu disconnects voice and returns you to the lobby.

The voice command creates local credentials once in `%LOCALAPPDATA%\Recess\.env` on Windows, outside the OneDrive project. It passes those settings to the local app and LiveKit. Keep this file private. Stop both with Ctrl+C or run `npm run voice:stop` in another terminal.

The lobby shows how many people are playing in each shared room, and how many of them are connected to voice across all areas. Private groups are excluded. Anyone with access to this server can enter a shared room. Keep private links within your group. You can hear each other when you join voice in the same room and area of the map. The yard, hall, lounge, class and basement each have a separate LiveKit channel. The voice bar shows your area and the number connected there, including you.

Voice starts muted. Walking between areas switches the call and keeps your microphone choice. **Leave voice** keeps you out until you choose **Join**. Try walking one window into class and back while the other stays in the lounge. The count should fall to one and return to two. Friends in the same room see each other walk, wave and play, also without the voice server. Rooms live in the memory of one server.

## Friends on different networks

The local setup only accepts connections on this computer. For remote participants, host the app over HTTPS and use a reachable [LiveKit server](https://docs.livekit.io/transport/self-hosting/deployment/) over WSS. Set `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` privately on the Next.js server to match that server. Skip the local launcher for this configuration. Never use a public client variable for secrets.

This prototype uses link-based access. Anyone with an invite can join its areas. The server limits each token to one area, but the game reports each player's location from the browser. Restrict the deployment to your study group. Before a public launch, verify membership and position on the server and rate-limit the token endpoint.

Run `npm run test:voice` to check credential handling and voice grants.
