export type ServerMessage =
  | { type: "waiting" }
  | { type: "matched"; polite: boolean }
  | { type: "signal"; payload: unknown }
  | { type: "peer_left" };

export interface PeerTransport {
  send(message: ServerMessage): void;
  isOpen(): boolean;
}

export interface MatchmakerHooks {
  onMatch?: () => void;
  onHandoff?: () => void;
  onHandshakeAbort?: () => void;
}

export interface MatchmakerOptions {
  /**
   * Soft preference window (ms) during which a waiting peer prefers same-language
   * strangers before falling back to any waiting stranger so nobody ever starves.
   */
  sameLangGraceMs?: number;
  nowFn?: () => number;
}

interface QueueEntry {
  peer: PeerTransport;
  lang: string | null;
  joinedAt: number;
}

const DEFAULT_SAME_LANG_GRACE_MS = 4_000;
const LANG_RE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/;

export function sanitizeLang(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const normalized = raw.trim().replace(/_/g, "-").toLowerCase();
  if (normalized.length < 2 || normalized.length > 12) return null;
  return LANG_RE.test(normalized) ? normalized : null;
}

/**
 * Ephemeral, strictly in-memory anonymous matchmaker with soft language preference.
 * Holds only live socket references and ephemeral language hints — zero identifiers,
 * zero logs, zero persistence.
 */
export class Matchmaker {
  private readonly peers = new Set<PeerTransport>();
  private readonly waiting: QueueEntry[] = [];
  private readonly pairs = new Map<PeerTransport, PeerTransport>();
  // WeakMap drops references automatically when sockets close; only used to
  // avoid instant re-pairing with the same peer when 3+ strangers are waiting.
  private readonly lastPartner = new WeakMap<PeerTransport, PeerTransport>();
  private readonly sameLangGraceMs: number;
  private readonly nowFn: () => number;

  constructor(
    private readonly hooks: MatchmakerHooks = {},
    options: MatchmakerOptions = {},
  ) {
    this.sameLangGraceMs = options.sameLangGraceMs ?? DEFAULT_SAME_LANG_GRACE_MS;
    this.nowFn = options.nowFn ?? (() => Date.now());
  }

  get onlineCount(): number {
    return this.peers.size;
  }

  get waitingCount(): number {
    return this.waiting.length;
  }

  get activePairCount(): number {
    return this.pairs.size / 2;
  }

  register(peer: PeerTransport): void {
    this.peers.add(peer);
  }

  unregister(peer: PeerTransport): void {
    this.removeFromQueue(peer);
    this.breakPair(peer, true);
    this.peers.delete(peer);
  }

  join(peer: PeerTransport, rawLang?: unknown): void {
    if (!this.peers.has(peer) || !peer.isOpen()) return;

    const lang = sanitizeLang(rawLang);
    const now = this.nowFn();

    // Tear down any existing pair cleanly before re-entering the pool.
    this.breakPair(peer, true);
    this.removeFromQueue(peer);
    this.pruneQueue();

    const partnerIndex = this.pickPartnerIndex(peer, lang, now);
    if (partnerIndex === -1) {
      this.waiting.push({ peer, lang, joinedAt: now });
      peer.send({ type: "waiting" });
      return;
    }

    const [partnerEntry] = this.waiting.splice(partnerIndex, 1);
    if (!partnerEntry?.peer.isOpen()) {
      this.waiting.push({ peer, lang, joinedAt: now });
      peer.send({ type: "waiting" });
      return;
    }

    this.connectPair(partnerEntry.peer, peer);
  }

  /**
   * Pairs any waiting peers whose language-preference grace window has elapsed,
   * guaranteeing cross-language fallback with zero starvation.
   */
  flushFallbacks(): number {
    this.pruneQueue();
    if (this.waiting.length < 2) return 0;

    const now = this.nowFn();
    let matchedCount = 0;

    while (this.waiting.length >= 2) {
      const oldestIdx = this.waiting.findIndex((e) => now - e.joinedAt >= this.sameLangGraceMs);
      if (oldestIdx === -1) break;

      const [first] = this.waiting.splice(oldestIdx, 1);
      if (!first?.peer.isOpen()) continue;

      const partnerIdx = this.pickAnyPartnerIndex(first.peer, first.lang);
      if (partnerIdx === -1) {
        this.waiting.unshift(first);
        break;
      }

      const [second] = this.waiting.splice(partnerIdx, 1);
      if (!second?.peer.isOpen()) {
        this.waiting.unshift(first);
        continue;
      }

      this.connectPair(first.peer, second.peer);
      matchedCount += 1;
    }

    return matchedCount;
  }

  leave(peer: PeerTransport): void {
    this.removeFromQueue(peer);
    this.breakPair(peer, true);
  }

  /**
   * Silently releases the signaling pair once both peers have established a direct
   * WebRTC DataChannel, so dropping the WebSocket does not trigger a false peer_left.
   */
  handoff(peer: PeerTransport): void {
    this.removeFromQueue(peer);
    if (this.pairs.has(peer)) {
      this.breakPair(peer, false);
      this.hooks.onHandoff?.();
    }
  }

  relaySignal(peer: PeerTransport, payload: unknown): void {
    const partner = this.pairs.get(peer);
    if (!partner?.isOpen()) return;
    partner.send({ type: "signal", payload });
  }

  private connectPair(politePeer: PeerTransport, impolitePeer: PeerTransport): void {
    this.pairs.set(impolitePeer, politePeer);
    this.pairs.set(politePeer, impolitePeer);
    this.lastPartner.set(impolitePeer, politePeer);
    this.lastPartner.set(politePeer, impolitePeer);
    this.hooks.onMatch?.();

    // Deterministic Perfect Negotiation roles: waiting peer is polite, joining peer is impolite.
    politePeer.send({ type: "matched", polite: true });
    impolitePeer.send({ type: "matched", polite: false });
  }

  private chooseFromIndices(peer: PeerTransport, indices: number[]): number {
    if (indices.length === 0) return -1;
    const previous = this.lastPartner.get(peer);
    const fresh = indices.filter((idx) => this.waiting[idx]?.peer !== previous);
    const pool = fresh.length > 0 ? fresh : indices;
    return pool[Math.floor(Math.random() * pool.length)] ?? -1;
  }

  private pickPartnerIndex(peer: PeerTransport, lang: string | null, now: number): number {
    if (this.waiting.length === 0) return -1;

    const sameLang: number[] = [];
    const expiredFallback: number[] = [];
    const anyOpen: number[] = [];

    for (let i = 0; i < this.waiting.length; i++) {
      const entry = this.waiting[i];
      if (!entry || entry.peer === peer || !entry.peer.isOpen()) continue;
      anyOpen.push(i);
      if (lang !== null && entry.lang === lang) {
        sameLang.push(i);
      } else if (
        this.sameLangGraceMs <= 0 ||
        lang === null ||
        entry.lang === null ||
        now - entry.joinedAt >= this.sameLangGraceMs
      ) {
        expiredFallback.push(i);
      }
    }

    // Tier 1: Immediate same-language match
    if (sameLang.length > 0) {
      return this.chooseFromIndices(peer, sameLang);
    }

    // Tier 2: Immediate fallback if grace window disabled/elapsed or either peer has no lang preference
    if (expiredFallback.length > 0) {
      return this.chooseFromIndices(peer, expiredFallback);
    }

    // Otherwise hold briefly in queue to give same-language peers a head start.
    return anyOpen.length > 0 ? -1 : -1;
  }

  private pickAnyPartnerIndex(peer: PeerTransport, lang: string | null): number {
    const sameLang: number[] = [];
    const others: number[] = [];
    for (let i = 0; i < this.waiting.length; i++) {
      const entry = this.waiting[i];
      if (!entry || entry.peer === peer || !entry.peer.isOpen()) continue;
      if (lang !== null && entry.lang === lang) {
        sameLang.push(i);
      } else {
        others.push(i);
      }
    }
    if (sameLang.length > 0) return this.chooseFromIndices(peer, sameLang);
    return this.chooseFromIndices(peer, others);
  }

  private removeFromQueue(peer: PeerTransport): void {
    const idx = this.waiting.findIndex((e) => e.peer === peer);
    if (idx !== -1) {
      this.waiting.splice(idx, 1);
    }
  }

  private pruneQueue(): void {
    for (let i = this.waiting.length - 1; i >= 0; i--) {
      const entry = this.waiting[i];
      if (!entry?.peer.isOpen()) {
        this.waiting.splice(i, 1);
      }
    }
  }

  private breakPair(peer: PeerTransport, notifyPartner: boolean): void {
    const partner = this.pairs.get(peer);
    if (!partner) return;
    this.pairs.delete(peer);
    this.pairs.delete(partner);
    if (notifyPartner) {
      this.hooks.onHandshakeAbort?.();
      if (partner.isOpen()) {
        partner.send({ type: "peer_left" });
      }
    }
  }
}
