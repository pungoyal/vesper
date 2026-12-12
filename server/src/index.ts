import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { Matchmaker, type PeerTransport, type ServerMessage } from "./matchmaker.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? "0.0.0.0";
const MAX_CONNECTIONS = Number(process.env.MAX_CONNECTIONS ?? 25_000);
const CLIENT_DIST = path.resolve(__dirname, "../../client/dist");

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' wss: ws:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join("; ");

const BASE_SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": CSP,
  "Cross-Origin-Opener-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), interest-cohort=()",
};

const NO_STORE_HEADERS: Record<string, string> = {
  ...BASE_SECURITY_HEADERS,
  "Cache-Control": "no-store",
};

const DEFAULT_STUN_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

interface ClientMessage {
  type?: unknown;
  payload?: unknown;
}

interface TokenBucket {
  tokens: number;
  lastRefill: number;
}

interface CachedAsset {
  body: Buffer;
  contentType: string;
  cacheControl: string;
}

const RATE_BURST = 45;
const RATE_REFILL_PER_SEC = 18;

function consumeToken(bucket: TokenBucket): boolean {
  const now = Date.now();
  const elapsed = (now - bucket.lastRefill) / 1000;
  bucket.tokens = Math.min(RATE_BURST, bucket.tokens + elapsed * RATE_REFILL_PER_SEC);
  bucket.lastRefill = now;
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}

function getIceServers() {
  const servers: Array<{ urls: string; username?: string; credential?: string }> = [
    ...DEFAULT_STUN_SERVERS,
  ];
  const turnUrl = process.env.TURN_URL?.trim();
  if (turnUrl) {
    const entry: { urls: string; username?: string; credential?: string } = { urls: turnUrl };
    if (process.env.TURN_USERNAME) entry.username = process.env.TURN_USERNAME;
    if (process.env.TURN_CREDENTIAL) entry.credential = process.env.TURN_CREDENTIAL;
    servers.push(entry);
  }
  return servers;
}

/**
 * Loads the built static SPA (~1-2 MB including self-hosted fonts) into RAM once at
 * startup so HTTP requests perform zero disk I/O under high churn.
 */
function loadStaticAssets(rootDir: string): Map<string, CachedAsset> {
  const cache = new Map<string, CachedAsset>();
  if (!fs.existsSync(rootDir)) return cache;

  const walk = (dir: string, prefix: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      const urlPath = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(fullPath, urlPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name);
        const isHashedAsset = urlPath.startsWith("/assets/");
        cache.set(urlPath, {
          body: fs.readFileSync(fullPath),
          contentType: MIME_TYPES[ext] ?? "application/octet-stream",
          cacheControl: isHashedAsset ? "public, max-age=31536000, immutable" : "no-store",
        });
      }
    }
  };

  walk(rootDir, "");
  return cache;
}

export function createVesperServer(options?: { maxConnections?: number }) {
  const maxConnections = options?.maxConnections ?? MAX_CONNECTIONS;
  const matchmaker = new Matchmaker();
  const staticAssets = loadStaticAssets(CLIENT_DIST);
  const indexAsset = staticAssets.get("/index.html");

  const server = http.createServer((req, res) => {
    const urlPath = (req.url ?? "/").split("?")[0] ?? "/";

    if (urlPath === "/health") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", ...NO_STORE_HEADERS });
      res.end(JSON.stringify({ ok: true, revision: process.env.BUILD_SHA ?? "dev" }));
      return;
    }

    if (urlPath === "/stats") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        ...BASE_SECURITY_HEADERS,
        "Cache-Control": "public, max-age=5",
      });
      res.end(JSON.stringify({ matching: matchmaker.onlineCount }));
      return;
    }

    if (urlPath === "/ice") {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", ...NO_STORE_HEADERS });
      res.end(JSON.stringify({ iceServers: getIceServers() }));
      return;
    }

    if (indexAsset) {
      const asset = urlPath === "/" ? indexAsset : (staticAssets.get(urlPath) ?? indexAsset);
      res.writeHead(200, {
        "Content-Type": asset.contentType,
        "Content-Length": String(asset.body.length),
        ...BASE_SECURITY_HEADERS,
        "Cache-Control": asset.cacheControl,
      });
      res.end(asset.body);
      return;
    }

    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE_HEADERS });
    res.end("vesper zero-knowledge signaling server");
  });

  const wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: 64 * 1024, // 64 KB max SDP/ICE frame
  });

  const aliveMap = new WeakMap<WebSocket, boolean>();

  wss.on("connection", (ws) => {
    if (wss.clients.size > maxConnections) {
      ws.close(1013, "Server at capacity");
      return;
    }

    aliveMap.set(ws, true);
    const bucket: TokenBucket = { tokens: RATE_BURST, lastRefill: Date.now() };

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
      if (!consumeToken(bucket)) {
        ws.close(1008, "Rate limit exceeded");
        return;
      }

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
        case "handoff":
          matchmaker.handoff(peer);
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
