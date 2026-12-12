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

/**
 * Ephemeral, strictly in-memory anonymous matchmaker.
 * Holds only live socket references — zero identifiers, zero logs, zero persistence.
 */
export class Matchmaker {
  private readonly peers = new Set<PeerTransport>();
  private readonly waiting: PeerTransport[] = [];
  private readonly pairs = new Map<PeerTransport, PeerTransport>();
  // WeakMap drops references automatically when sockets close; only used to
  // avoid instant re-pairing with the same peer when 3+ strangers are waiting.
  private readonly lastPartner = new WeakMap<PeerTransport, PeerTransport>();

  constructor(private readonly hooks: MatchmakerHooks = {}) {}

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

  join(peer: PeerTransport): void {
    if (!this.peers.has(peer) || !peer.isOpen()) return;

    // Tear down any existing pair cleanly before re-entering the pool.
    this.breakPair(peer, true);
    this.removeFromQueue(peer);
    this.pruneQueue();

    const partnerIndex = this.pickPartnerIndex(peer);
    if (partnerIndex === -1) {
      this.waiting.push(peer);
      peer.send({ type: "waiting" });
      return;
    }

    const [partner] = this.waiting.splice(partnerIndex, 1);
    if (!partner || !partner.isOpen()) {
      this.waiting.push(peer);
      peer.send({ type: "waiting" });
      return;
    }

    this.pairs.set(peer, partner);
    this.pairs.set(partner, peer);
    this.lastPartner.set(peer, partner);
    this.lastPartner.set(partner, peer);
    this.hooks.onMatch?.();

    // Deterministic Perfect Negotiation roles: waiting peer is polite, joining peer is impolite.
    partner.send({ type: "matched", polite: true });
    peer.send({ type: "matched", polite: false });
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
    if (!partner || !partner.isOpen()) return;
    partner.send({ type: "signal", payload });
  }

  private pickPartnerIndex(peer: PeerTransport): number {
    if (this.waiting.length === 0) return -1;
    const previous = this.lastPartner.get(peer);

    // Prefer someone other than the immediate previous partner when available.
    const candidates: number[] = [];
    for (let i = 0; i < this.waiting.length; i++) {
      const candidate = this.waiting[i];
      if (candidate && candidate !== peer && candidate.isOpen()) {
        candidates.push(i);
      }
    }
    if (candidates.length === 0) return -1;

    const freshCandidates = candidates.filter((idx) => this.waiting[idx] !== previous);
    const pool = freshCandidates.length > 0 ? freshCandidates : candidates;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return chosen ?? -1;
  }

  private removeFromQueue(peer: PeerTransport): void {
    const idx = this.waiting.indexOf(peer);
    if (idx !== -1) {
      this.waiting.splice(idx, 1);
    }
  }

  private pruneQueue(): void {
    for (let i = this.waiting.length - 1; i >= 0; i--) {
      const candidate = this.waiting[i];
      if (!candidate || !candidate.isOpen()) {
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
