import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { getIceServers, parseTurnConfig, type TurnConfig } from "./ice.js";
import { Matchmaker, type PeerTransport, type ServerMessage } from "./matchmaker.js";
import { MetricsStore } from "./metrics.js";
import {
  DeadDropVault,
  sanitizeNoteAmbient,
  sanitizeNoteAtmosphere,
  sanitizeNoteRitual,
  sanitizeNoteText,
} from "./notes.js";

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

const ADMIN_HEADERS: Record<string, string> = {
  ...NO_STORE_HEADERS,
  "X-Robots-Tag": "noindex, nofollow",
};

interface ClientMessage {
  type?: unknown;
  payload?: unknown;
  lang?: unknown;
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
const ADMIN_FAIL_LIMIT = 10;
const ADMIN_FAIL_WINDOW_MS = 60_000;
const MAX_NOTE_BODY_BYTES = 16 * 1024;
const NOTES_RATE_BURST = 30;
const NOTES_RATE_REFILL_PER_SEC = 4;
const ICE_RATE_BURST = 120;
const ICE_RATE_REFILL_PER_SEC = 20;

function consumeToken(
  bucket: TokenBucket,
  burst = RATE_BURST,
  refill = RATE_REFILL_PER_SEC,
): boolean {
  const now = Date.now();
  const elapsed = (now - bucket.lastRefill) / 1000;
  bucket.tokens = Math.min(burst, bucket.tokens + elapsed * refill);
  bucket.lastRefill = now;
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}

function sha256(input: string): Buffer {
  return crypto.createHash("sha256").update(input, "utf8").digest();
}

/**
 * Verifies same-origin requests when an Origin header is present, blocking
 * Cross-Site WebSocket Hijacking (CSWSH) and cross-site CSRF note drops.
 */
function isAllowedOrigin(req: http.IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers.host;
  if (!host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

function readJsonBody(
  req: http.IncomingMessage,
  maxBytes: number,
): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    const finish = (val: Record<string, unknown> | null) => {
      if (!settled) {
        settled = true;
        resolve(val);
      }
    };

    req.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        finish(null);
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          finish(parsed as Record<string, unknown>);
        } else {
          finish(null);
        }
      } catch {
        finish(null);
      }
    });

    req.on("error", () => finish(null));
  });
}

function parseExcludeIds(raw: unknown): Set<string> | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out = new Set<string>();
  for (const item of raw.slice(0, 16)) {
    if (typeof item === "string" && /^[0-9a-f]{24}$/.test(item)) {
      out.add(item);
    }
  }
  return out.size > 0 ? out : undefined;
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

export function createVesperServer(options?: {
  maxConnections?: number;
  adminToken?: string;
  turn?: TurnConfig | null;
}) {
  const maxConnections = options?.maxConnections ?? MAX_CONNECTIONS;
  const adminToken = (options?.adminToken ?? process.env.ADMIN_TOKEN ?? "").trim();
  const adminTokenDigest = adminToken.length > 0 ? sha256(adminToken) : null;

  const turn = options?.turn === undefined ? parseTurnConfig(process.env) : options.turn;

  // Global sliding windows & buckets (zero IP storage).
  const adminAuthFailures: number[] = [];
  const notesBucket: TokenBucket = { tokens: NOTES_RATE_BURST, lastRefill: Date.now() };
  const iceBucket: TokenBucket = { tokens: ICE_RATE_BURST, lastRefill: Date.now() };

  const vault = new DeadDropVault();
  const metrics = new MetricsStore();
  const matchmaker = new Matchmaker({
    onMatch: () => metrics.recordMatch(),
    onHandoff: () => metrics.recordHandoff(),
    onHandshakeAbort: () => metrics.recordHandshakeAbort(),
  });
  const staticAssets = loadStaticAssets(CLIENT_DIST);
  const indexAsset = staticAssets.get("/index.html");

  const server = http.createServer(async (req, res) => {
    const method = req.method ?? "GET";
    const urlPath = (req.url ?? "/").split("?")[0] ?? "/";

    // Asynchronous Dead-Drop note exchange & draw (POST only, same-origin, zero-PII RAM vault)
    if (urlPath === "/api/notes/exchange" || urlPath === "/api/notes/draw") {
      if (method !== "POST") {
        res.writeHead(405, {
          Allow: "POST",
          "Content-Type": "application/json; charset=utf-8",
          ...NO_STORE_HEADERS,
        });
        res.end(JSON.stringify({ error: "Method not allowed" }));
        return;
      }
      if (!isAllowedOrigin(req)) {
        res.writeHead(403, {
          "Content-Type": "application/json; charset=utf-8",
          ...NO_STORE_HEADERS,
        });
        res.end(JSON.stringify({ error: "Forbidden origin" }));
        return;
      }
      if (!consumeToken(notesBucket, NOTES_RATE_BURST, NOTES_RATE_REFILL_PER_SEC)) {
        metrics.recordRateLimited();
        res.writeHead(429, {
          "Content-Type": "application/json; charset=utf-8",
          ...NO_STORE_HEADERS,
        });
        res.end(JSON.stringify({ error: "Vault is busy. Please wait a moment." }));
        return;
      }

      const body = await readJsonBody(req, MAX_NOTE_BODY_BYTES);
      if (!body) {
        res.writeHead(400, {
          "Content-Type": "application/json; charset=utf-8",
          ...NO_STORE_HEADERS,
        });
        res.end(JSON.stringify({ error: "Invalid request payload" }));
        return;
      }

      const excludeIds = parseExcludeIds(body.excludeIds);

      if (urlPath === "/api/notes/draw") {
        const note = vault.draw(excludeIds, body.lang);
        if (note) metrics.recordNoteRead();
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          ...NO_STORE_HEADERS,
        });
        res.end(JSON.stringify({ note }));
        return;
      }

      const ritual = sanitizeNoteRitual(body.ritual);
      const ambient = sanitizeNoteAmbient(body.ambient);
      const rawText =
        typeof body.text === "string" && body.text.trim().length > 0
          ? body.text
          : ritual?.kind === "dilemma"
            ? `${ritual.optionA} / ${ritual.optionB}`
            : ritual?.kind === "story"
              ? ritual.segments.join(" ")
              : ritual?.kind === "sketch"
                ? ritual.prompt
                : ritual?.kind === "music"
                  ? ritual.title
                  : "";
      const text = sanitizeNoteText(rawText);
      if (!text) {
        res.writeHead(400, {
          "Content-Type": "application/json; charset=utf-8",
          ...NO_STORE_HEADERS,
        });
        res.end(JSON.stringify({ error: "Note must be between 1 and 600 characters." }));
        return;
      }

      const atmosphere = sanitizeNoteAtmosphere(body.atmosphere);
      const result = vault.exchange({ text, atmosphere, ritual, ambient }, excludeIds, body.lang);
      if (result.duplicate) {
        res.writeHead(409, {
          "Content-Type": "application/json; charset=utf-8",
          ...NO_STORE_HEADERS,
        });
        res.end(
          JSON.stringify({
            error: "An identical note was just left. Try writing something unique.",
          }),
        );
        return;
      }

      metrics.recordNoteDropped();
      if (result.received) metrics.recordNoteRead();
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        ...NO_STORE_HEADERS,
      });
      res.end(JSON.stringify({ receiptId: result.receiptId, received: result.received }));
      return;
    }

    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405, {
        Allow: "GET, HEAD",
        "Content-Type": "text/plain; charset=utf-8",
        ...NO_STORE_HEADERS,
      });
      res.end("Method not allowed");
      return;
    }

    if (urlPath === "/health") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        ...NO_STORE_HEADERS,
      });
      res.end(
        method === "HEAD"
          ? undefined
          : JSON.stringify({ ok: true, revision: process.env.BUILD_SHA ?? "dev" }),
      );
      return;
    }

    if (urlPath === "/stats") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        ...BASE_SECURITY_HEADERS,
        "Cache-Control": "public, max-age=5",
      });
      res.end(
        method === "HEAD"
          ? undefined
          : JSON.stringify({ matching: matchmaker.onlineCount, notesWaiting: vault.size > 0 }),
      );
      return;
    }

    if (urlPath === "/ice") {
      // Only minting TURN credentials is worth limiting; the STUN list is a constant.
      if (
        turn &&
        method === "GET" &&
        !consumeToken(iceBucket, ICE_RATE_BURST, ICE_RATE_REFILL_PER_SEC)
      ) {
        metrics.recordRateLimited();
        res.writeHead(429, {
          "Content-Type": "application/json; charset=utf-8",
          "Retry-After": "1",
          ...NO_STORE_HEADERS,
        });
        res.end(JSON.stringify({ error: "Too many requests" }));
        return;
      }
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        ...NO_STORE_HEADERS,
      });
      res.end(method === "HEAD" ? undefined : JSON.stringify({ iceServers: getIceServers(turn) }));
      return;
    }

    // Admin routes fail closed (404) when ADMIN_TOKEN is not configured.
    if (urlPath === "/api/admin/metrics") {
      if (!adminTokenDigest) {
        res.writeHead(404, { "Content-Type": "application/json; charset=utf-8", ...ADMIN_HEADERS });
        res.end(JSON.stringify({ error: "Not found" }));
        return;
      }

      const now = Date.now();
      while (adminAuthFailures.length > 0 && now - adminAuthFailures[0]! > ADMIN_FAIL_WINDOW_MS) {
        adminAuthFailures.shift();
      }
      if (adminAuthFailures.length >= ADMIN_FAIL_LIMIT) {
        res.writeHead(429, {
          "Content-Type": "application/json; charset=utf-8",
          "Retry-After": "60",
          ...ADMIN_HEADERS,
        });
        res.end(JSON.stringify({ error: "Too many failed attempts. Wait 60 seconds." }));
        return;
      }

      const authHeader = (req.headers.authorization ?? "").trim();
      const candidate = authHeader.toLowerCase().startsWith("bearer ")
        ? authHeader.slice(7).trim()
        : "";
      const valid =
        candidate.length > 0 && crypto.timingSafeEqual(sha256(candidate), adminTokenDigest);

      if (!valid) {
        adminAuthFailures.push(now);
        res.writeHead(401, {
          "Content-Type": "application/json; charset=utf-8",
          "WWW-Authenticate": 'Bearer realm="vesper-admin"',
          ...ADMIN_HEADERS,
        });
        res.end(JSON.stringify({ error: "Unauthorized" }));
        return;
      }

      const snapshot = metrics.snapshot({
        activeWs: matchmaker.onlineCount,
        waitingNow: matchmaker.waitingCount,
        handshakingPairs: matchmaker.activePairCount,
        notesInVault: vault.size,
        maxConnections,
        turnConfigured: turn !== null,
        revision: process.env.BUILD_SHA ?? "dev",
      });

      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", ...ADMIN_HEADERS });
      res.end(method === "HEAD" ? undefined : JSON.stringify(snapshot));
      return;
    }

    if (urlPath === "/admin" || urlPath === "/admin/") {
      if (!adminTokenDigest || !indexAsset) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", ...ADMIN_HEADERS });
        res.end("Not found");
        return;
      }
      res.writeHead(200, {
        "Content-Type": indexAsset.contentType,
        "Content-Length": String(indexAsset.body.length),
        ...ADMIN_HEADERS,
      });
      res.end(method === "HEAD" ? undefined : indexAsset.body);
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
      res.end(method === "HEAD" ? undefined : asset.body);
      return;
    }

    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", ...NO_STORE_HEADERS });
    res.end(method === "HEAD" ? undefined : "vesper zero-knowledge signaling server");
  });

  // Explicit HTTP timeouts defend against slowloris even if hit directly without Caddy
  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;
  server.keepAliveTimeout = 65_000;

  const wss = new WebSocketServer({
    server,
    path: "/ws",
    maxPayload: 64 * 1024, // 64 KB max SDP/ICE frame
    verifyClient: ({ req }: { req: http.IncomingMessage }) => isAllowedOrigin(req),
  });

  const aliveMap = new WeakMap<WebSocket, boolean>();

  wss.on("connection", (ws) => {
    if (wss.clients.size > maxConnections) {
      metrics.recordCapacityRejected();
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
    metrics.observeGauges(matchmaker.onlineCount, matchmaker.waitingCount);

    ws.on("pong", () => {
      aliveMap.set(ws, true);
    });

    ws.on("message", (raw) => {
      if (!consumeToken(bucket)) {
        metrics.recordRateLimited();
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
          matchmaker.join(peer, parsed.lang);
          metrics.observeGauges(matchmaker.onlineCount, matchmaker.waitingCount);
          break;
        case "leave":
          matchmaker.leave(peer);
          metrics.observeGauges(matchmaker.onlineCount, matchmaker.waitingCount);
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

  // Release cross-language fallbacks once a waiting stranger's same-language grace window elapses
  const fallbackTicker = setInterval(() => {
    if (matchmaker.waitingCount >= 2 && matchmaker.flushFallbacks() > 0) {
      metrics.observeGauges(matchmaker.onlineCount, matchmaker.waitingCount);
    }
  }, 1_000);
  fallbackTicker.unref();

  // Sample process memory & queue gauges once per minute into the rolling RAM ring
  const metricsTicker = setInterval(() => {
    metrics.observeGauges(matchmaker.onlineCount, matchmaker.waitingCount);
  }, 60_000);
  metricsTicker.unref();

  wss.on("close", () => {
    clearInterval(heartbeat);
    clearInterval(fallbackTicker);
    clearInterval(metricsTicker);
    vault.destroy();
  });

  return { server, wss, matchmaker, metrics, vault };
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
