import crypto from "node:crypto";

export interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface TurnConfig {
  urls: string[];
  secret: string;
}

/** Clients refetch `/ice` well before this elapses, so a match never starts with an expired one. */
const TURN_CREDENTIAL_TTL_SECONDS = 2 * 60 * 60;
const MIN_TURN_SECRET_LENGTH = 32;
const TURN_URL_PATTERN = /^turns?:[^\s/?@]+(\?transport=(udp|tcp))?$/i;

const DEFAULT_STUN_SERVERS: IceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

/**
 * Reads `TURN_URL` (comma-separated) and `TURN_STATIC_AUTH_SECRET`. Throws on a half-finished or
 * malformed config so a bad deploy fails its healthcheck instead of silently hiding relay mode.
 */
export function parseTurnConfig(env: NodeJS.ProcessEnv): TurnConfig | null {
  const urls = (env.TURN_URL ?? "")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);
  const secret = (env.TURN_STATIC_AUTH_SECRET ?? "").trim();

  if (urls.length === 0 && !secret) return null;
  if (urls.length === 0 || !secret) {
    throw new Error("TURN_URL and TURN_STATIC_AUTH_SECRET must be set together");
  }
  if (secret.length < MIN_TURN_SECRET_LENGTH) {
    throw new Error(
      `TURN_STATIC_AUTH_SECRET must be at least ${MIN_TURN_SECRET_LENGTH} characters`,
    );
  }
  for (const url of urls) {
    if (!TURN_URL_PATTERN.test(url)) throw new Error(`TURN_URL has an invalid entry: ${url}`);
  }
  return { urls, secret };
}

/**
 * Mints a TURN REST API credential (coturn `use-auth-secret`). The username holds only an expiry
 * and a random id, so it identifies nobody and a leaked pair stops working on its own.
 */
export function mintTurnCredential(
  secret: string,
  nowMs = Date.now(),
): { username: string; credential: string } {
  const expiry = Math.floor(nowMs / 1000) + TURN_CREDENTIAL_TTL_SECONDS;
  const username = `${expiry}:${crypto.randomBytes(8).toString("hex")}`;
  // coturn only accepts HMAC-SHA1 here. SHA-1's collision weakness does not affect HMAC.
  const credential = crypto.createHmac("sha1", secret).update(username).digest("base64");
  return { username, credential };
}

export function getIceServers(turn: TurnConfig | null): IceServer[] {
  if (!turn) return DEFAULT_STUN_SERVERS;
  return [...DEFAULT_STUN_SERVERS, { urls: turn.urls, ...mintTurnCredential(turn.secret) }];
}
