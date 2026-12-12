import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { Matchmaker, type PeerTransport, type ServerMessage } from "./matchmaker.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? "0.0.0.0";
const CLIENT_DIST = path.resolve(__dirname, "../../client/dist");

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
};

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  "Cache-Control": "no-store",
};

interface ClientMessage {
  type?: unknown;
  payload?: unknown;
}

export function createVesperServer() {
  const matchmaker = new Matchmaker();

  const server = http.createServer((req, res) => {
    const urlPath = (req.url ?? "/").split("?")[0] ?? "/";

    if (urlPath === "/health") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", ...SECURITY_HEADERS });
      res.end(JSON.stringify({ ok: true, revision: process.env.BUILD_SHA ?? "dev" }));
      return;
    }

    // Serve built client assets in production if available
    if (fs.existsSync(CLIENT_DIST)) {
      const requestedPath = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const safePath = path.normalize(requestedPath).replace(/^(\.\.(\/|\\|$))+/, "");
      let filePath = path.join(CLIENT_DIST, safePath);

      if (!filePath.startsWith(CLIENT_DIST) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(CLIENT_DIST, "index.html");
      }

      const ext = path.extname(filePath);
      const contentType = MIME_TYPES[ext] ?? "application/octet-stream";
      res.writeHead(200, { "Content-Type": contentType, ...SECURITY_HEADERS });
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", ...SECURITY_HEADERS });
    res.end("vesper zero-knowledge signaling server");
  });

  const wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: 64 * 1024, // 64 KB max SDP/ICE frame
  });

  const aliveMap = new WeakMap<WebSocket, boolean>();

  wss.on("connection", (ws) => {
    aliveMap.set(ws, true);

    const peer: PeerTransport = {
      send(message: ServerMessage) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(message));
        }
      },
      isOpen() {
        return ws.readyState === WebSocket.OPEN;
      },
    };

    matchmaker.register(peer);

    ws.on("pong", () => {
      aliveMap.set(ws, true);
    });

    ws.on("message", (raw) => {
      let parsed: ClientMessage;
      try {
        parsed = JSON.parse(raw.toString("utf8")) as ClientMessage;
      } catch {
        return;
      }

      if (!parsed || typeof parsed !== "object") return;

      switch (parsed.type) {
        case "join":
          matchmaker.join(peer);
          break;
        case "leave":
          matchmaker.leave(peer);
          break;
        case "signal":
          if (parsed.payload !== undefined) {
            matchmaker.relaySignal(peer, parsed.payload);
          }
          break;
        default:
          break;
      }
    });

    ws.on("close", () => {
      matchmaker.unregister(peer);
    });

    ws.on("error", () => {
      matchmaker.unregister(peer);
    });
  });

  // Heartbeat to reap silently dropped sockets without storing any client info
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (aliveMap.get(ws) === false) {
        ws.terminate();
        continue;
      }
      aliveMap.set(ws, false);
      ws.ping();
    }
  }, 25_000);

  wss.on("close", () => {
    clearInterval(heartbeat);
  });

  return { server, wss, matchmaker };
}

const isDirectRun =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const { server, wss } = createVesperServer();
  server.listen(PORT, HOST, () => {
    // Intentionally log only bind address — never log connections, IPs, or payloads.
    console.log(`[vesper] zero-knowledge signaling listening on http://${HOST}:${PORT}`);
  });

  const shutdown = () => {
    for (const ws of wss.clients) {
      ws.close(1001, "Server shutting down");
    }
    wss.close(() => {
      server.close(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
