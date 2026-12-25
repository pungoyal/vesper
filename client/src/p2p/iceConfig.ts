const FALLBACK_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

// The server's TURN credentials last 2 hours, so one used for a match has at least an hour left.
const REFRESH_AFTER_MS = 60 * 60 * 1000;
const RETRY_AFTER_MS = 15 * 1000;
const FETCH_TIMEOUT_MS = 3000;

export function hasTurnServer(servers: RTCIceServer[]): boolean {
  return servers.some((server) =>
    [server.urls].flat().some((url) => typeof url === "string" && /^turns?:/i.test(url)),
  );
}

/** Holds the ICE servers in RAM and refetches them before their TURN credentials go stale. */
export class IceConfig {
  servers: RTCIceServer[] = FALLBACK_ICE_SERVERS;
  private refreshDueAt = 0;
  private inFlight: Promise<void> | null = null;

  get hasTurn(): boolean {
    return hasTurnServer(this.servers);
  }

  /** Resolves immediately while fresh. Never rejects: a failed fetch keeps the last known servers. */
  refresh(): Promise<void> {
    // Wall-clock time, because performance.now() can pause while a laptop sleeps.
    if (Date.now() < this.refreshDueAt) return Promise.resolve();
    this.inFlight ??= this.load().finally(() => {
      this.inFlight = null;
    });
    return this.inFlight;
  }

  private async load(): Promise<void> {
    try {
      const res = await fetch("/ice", {
        cache: "no-store",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`/ice returned ${res.status}`);
      const data = (await res.json()) as { iceServers?: RTCIceServer[] } | null;
      if (!Array.isArray(data?.iceServers) || data.iceServers.length === 0) {
        throw new Error("/ice returned no servers");
      }
      this.servers = data.iceServers;
      this.refreshDueAt = Date.now() + REFRESH_AFTER_MS;
    } catch {
      this.refreshDueAt = Date.now() + RETRY_AFTER_MS;
    }
  }
}

/**
 * Relay-only is a privacy promise, so it follows the user's choice alone. If no relay is usable
 * the connection fails rather than quietly falling back to one that exposes their IP.
 */
export function buildRtcConfig(servers: RTCIceServer[], relayOnly: boolean): RTCConfiguration {
  return { iceServers: servers, ...(relayOnly ? { iceTransportPolicy: "relay" } : {}) };
}
