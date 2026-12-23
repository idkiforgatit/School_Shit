import { randomBytes } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, watchFile, unwatchFile, writeFileSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { setTimeout as wait } from "node:timers/promises";
import { parseEnv } from "node:util";
import { pathToFileURL } from "node:url";

const localUrl = "ws://127.0.0.1:7880";
const variables = ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"];

// Keep the local credentials outside the synced project. Preserve any existing configuration.
export function localKeys(path) {
  const exists = existsSync(path);
  if (exists && !lstatSync(path).isFile()) throw new Error("Expected a regular .env file.");
  const source = exists ? readFileSync(path, "utf8") : "";
  const config = parseEnv(source);
  if (!variables.some((key) => Object.hasOwn(config, key))) {
    const key = "API" + randomBytes(12).toString("hex");
    const secret = randomBytes(32).toString("hex");
    const values = [localUrl, key, secret];
    const lines = variables.map((name, i) => name + "=" + values[i]);
    writeFileSync(path, (source && !source.endsWith("\n") ? "\n" : "") + lines.join("\n") + "\n", {
      flag: exists ? "a" : "wx", mode: 0o600,
    });
    return { key, secret };
  }
  const { LIVEKIT_URL: url, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret } = config;
  if (url !== localUrl || !/^API[a-f0-9]{24}$/.test(key ?? "") || !/^[a-f0-9]{64}$/.test(secret ?? "")) {
    throw new Error("Existing LiveKit settings found. Use your configured server or check .env.");
  }
  return { key, secret };
}

function checkPort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", () => reject(new Error("Port 7880 is busy. Stop the previous server first.")));
    server.listen(7880, "127.0.0.1", () => server.close(resolve));
  });
}

function startDocker(name, env) {
  const image = "livekit/livekit-server:v1.14.1";
  console.log("Starting local LiveKit with Docker.");
  try {
    execFileSync("docker", [
      "run", "--detach", "--rm", "--name", name, "--env", "LIVEKIT_KEYS",
      "-p", "127.0.0.1:7880:7880", "-p", "127.0.0.1:7881:7881",
      "-p", "127.0.0.1:7882:7882/udp", image,
      "--bind", "0.0.0.0", "--node-ip", "127.0.0.1", "--udp-port", "7882",
    ], { env, stdio: ["ignore", "ignore", "inherit"] });
  } catch {
    throw new Error("Install LiveKit for Windows (see README) or start Docker with Linux containers.");
  }
}

async function start() {
  const root = process.env.LOCALAPPDATA || join(homedir(), ".config");
  const dir = join(root, "Recess");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stopFile = join(dir, "voice.stop");
  if (process.argv.includes("--stop")) {
    writeFileSync(stopFile, randomBytes(8).toString("hex"));
    console.log("Requested shutdown of Recess and LiveKit.");
    return;
  }
  await checkPort();
  const { key, secret } = localKeys(join(dir, ".env"));
  const name = "recess-" + randomBytes(6).toString("hex");
  const binary = join(dir, "livekit-1.14.1", "livekit-server.exe");
  const env = { ...process.env, LIVEKIT_KEYS: key + ": " + secret };
  let livekit;
  if (process.platform === "win32" && existsSync(binary) && !process.argv.includes("--docker")) {
    // The Windows ICE TCP listener binds all interfaces even with --bind.
    // Use loopback UDP and a loopback-only TURN TCP fallback for browsers
    // that bind their UDP sockets to a physical adapter after mic permission.
    const config = {
      bind_addresses: ["127.0.0.1"],
      rtc: {
        node_ip: "127.0.0.1", enable_loopback_candidate: true,
        ips: { includes: ["127.0.0.1/32"] }, udp_port: 7882, tcp_port: 0,
      },
      turn: {
        enabled: true, bind_addresses: ["127.0.0.1"], domain: "127.0.0.1",
        external_tls: true, tls_port: 7881, udp_port: 0,
        relay_range_start: 17890, relay_range_end: 17950,
        allow_restricted_peer_cidrs: ["127.0.0.1/32"],
        // Deny every destination outside 127/8. Only 127.0.0.1 is allowed inside it.
        deny_peer_cidrs: [
          "0.0.0.0/2", "64.0.0.0/3", "96.0.0.0/4", "112.0.0.0/5", "120.0.0.0/6",
          "124.0.0.0/7", "126.0.0.0/8", "128.0.0.0/1", "::/0",
        ],
      },
    };
    console.log("Starting LiveKit for Windows on 127.0.0.1.");
    livekit = spawn(binary, [], {
      env: { ...env, LIVEKIT_CONFIG: JSON.stringify(config) },
      windowsHide: true, stdio: "ignore",
    });
    livekit.once("error", fail);
    livekit.once("exit", fail);
  } else {
    startDocker(name, env);
  }

  let app;
  let closed = false;
  function fail() {
    if (closed) return;
    console.error("LiveKit stopped unexpectedly. Check ports 7880–7882.");
    process.exitCode = 1;
    close();
  }
  function close() {
    if (closed) return;
    closed = true;
    unwatchFile(stopFile);
    if (app?.pid && app.exitCode === null && app.signalCode === null) {
      // Next dev starts a worker. Windows does not relay SIGTERM to it.
      if (process.platform === "win32") {
        try {
          execFileSync("taskkill.exe", ["/pid", String(app.pid), "/t", "/f"], { stdio: "ignore" });
        } catch {
          app.kill();
        }
      } else app.kill();
    }
    if (livekit) {
      livekit.kill();
      return;
    }
    try {
      execFileSync("docker", ["stop", "--time", "3", name], { stdio: "ignore", timeout: 10000 });
    } catch {
      console.warn("If the server is still running, stop the Docker container named " + name);
    }
  }
  watchFile(stopFile, { interval: 500 }, (stat) => {
    if (stat.isFile()) close();
  });
  process.once("exit", close);
  process.once("SIGINT", () => process.exit(130));
  process.once("SIGTERM", () => process.exit(143));
  for (let attempt = 0; attempt < 40; attempt++) {
    const check = await fetch("http://127.0.0.1:7880/", { signal: AbortSignal.timeout(1000) }).catch(() => null);
    if (closed) return;
    if (check?.ok) {
      app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1"], {
        stdio: "inherit",
        env: { ...process.env, LIVEKIT_URL: localUrl, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret },
      });
      app.once("error", () => { process.exitCode = 1; close(); });
      app.once("exit", code => { if (!closed) process.exitCode = code ?? 1; close(); });
      return;
    }
    await wait(500);
  }
  close();
  throw new Error("LiveKit did not become ready on port 7880.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
