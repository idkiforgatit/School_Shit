# School_Shit
SHIT

## Campus voice chat

Use Node.js 24 or newer. Choose one local server setup.

- On Windows x64, extract the [official LiveKit zip](https://github.com/livekit/livekit/releases/download/v1.14.1/livekit_1.14.1_windows_amd64.zip) into `%LOCALAPPDATA%\Recess\livekit-1.14.1` so it contains `livekit-server.exe`. All sockets use loopback. Signaling uses TCP 7880 and audio uses UDP 7882. A local TURN relay on TCP 7881 with UDP ports 17890–17950 supports Chrome with saved microphone permissions. The native ICE TCP listener is disabled because it listens on all interfaces.
- Alternatively, start Docker Desktop with Linux containers. The launcher uses Docker when the Windows binary is absent. Use `npm run voice -- --docker` to select Docker explicitly.

From the project root, follow these steps.

1. Run `npm install` once, then `npm run voice` to start both LiveKit and Next.js.
2. Open the local URL printed by Next.js, normally http://127.0.0.1:3000.
3. Use **Invite** and open the copied URL in another browser window on the same computer. Use headphones. Choose **Enable sound** if prompted, then **Unmute** to grant microphone access. Try speaking, muting, switching to class and leaving voice.

The voice command creates local credentials once in `%LOCALAPPDATA%\Recess\.env` on Windows, outside the OneDrive project. It passes those settings to the local app and LiveKit. Keep this file private. Stop both with Ctrl+C or run `npm run voice:stop` in another terminal.

A new visit without a link gets a separate study group. Anyone with the same invite link can listen, so only share it privately. Voice stays connected between the lounge and class. The first three remote speakers use the sample avatar slots. Other participants can still speak. Avatar movement and Ada's lesson remain local.

## Friends on different networks

The local setup only accepts connections on this computer. For remote participants, host the app over HTTPS and use a reachable [LiveKit server](https://docs.livekit.io/transport/self-hosting/deployment/) over WSS. Set `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` privately on the Next.js server to match that server. Skip the local launcher for this configuration. Never use a public client variable for secrets.

This prototype uses link-based access. Anyone who can reach the app can start a new voice room. Restrict the deployment to your study group. Before a public launch, add account-based membership checks and rate limiting at the token endpoint.

Run `npm run test:voice` to check credential handling and voice grants.
