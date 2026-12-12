/**
 * Privacy-first, strictly in-memory rolling 60-minute aggregate metrics.
 *
 * Stores ONLY anonymous counts and process resource gauges per 60-second bucket:
 * zero IPs, zero identifiers, zero payloads, zero per-connection timestamps.
 */

export interface MinuteBucket {
  minuteEpoch: number; // floor(Date.now() / 60_000) * 60_000
  matches: number;
  handoffs: number;
  handshakeAborts: number;
  rateLimited: number;
  capacityRejected: number;
  peakWaiting: number;
  peakWs: number;
  rssMb: number;
  heapMb: number;
}

export interface AdminMetricsSnapshot {
  generatedAt: number;
  revision: string;
  uptimeSec: number;
  maxConnections: number;
  turnConfigured: boolean;
  live: {
    activeWs: number;
    waitingNow: number;
    handshakingPairs: number;
    notesInVault: number;
    rssMb: number;
    heapMb: number;
  };
  totals: {
    matches: number;
    handoffs: number;
    handshakeAborts: number;
    rateLimited: number;
    capacityRejected: number;
    notesDropped: number;
    notesRead: number;
  };
  buckets: MinuteBucket[];
}

const WINDOW_MINUTES = 60;
const MINUTE_MS = 60_000;

function readMemoryMb(): { rssMb: number; heapMb: number } {
  const mem = process.memoryUsage();
  return {
    rssMb: Math.round((mem.rss / (1024 * 1024)) * 10) / 10,
    heapMb: Math.round((mem.heapUsed / (1024 * 1024)) * 10) / 10,
  };
}

export class MetricsStore {
  private readonly startedAt: number;
  private readonly buckets = new Map<number, MinuteBucket>();
  private readonly totals = {
    matches: 0,
    handoffs: 0,
    handshakeAborts: 0,
    rateLimited: 0,
    capacityRejected: 0,
    notesDropped: 0,
    notesRead: 0,
  };

  constructor(private readonly nowFn: () => number = () => Date.now()) {
    this.startedAt = nowFn();
    this.getCurrentBucket();
  }

  private getCurrentBucket(): MinuteBucket {
    const now = this.nowFn();
    const minuteEpoch = Math.floor(now / MINUTE_MS) * MINUTE_MS;
    let bucket = this.buckets.get(minuteEpoch);
    if (!bucket) {
      const mem = readMemoryMb();
      bucket = {
        minuteEpoch,
        matches: 0,
        handoffs: 0,
        handshakeAborts: 0,
        rateLimited: 0,
        capacityRejected: 0,
        peakWaiting: 0,
        peakWs: 0,
        rssMb: mem.rssMb,
        heapMb: mem.heapMb,
      };
      this.buckets.set(minuteEpoch, bucket);
      this.prune(minuteEpoch);
    }
    return bucket;
  }

  private prune(currentMinute: number): void {
    const cutoff = currentMinute - (WINDOW_MINUTES - 1) * MINUTE_MS;
    for (const key of this.buckets.keys()) {
      if (key < cutoff) {
        this.buckets.delete(key);
      }
    }
  }

  recordMatch(): void {
    this.totals.matches += 1;
    this.getCurrentBucket().matches += 1;
  }

  recordHandoff(): void {
    this.totals.handoffs += 1;
    this.getCurrentBucket().handoffs += 1;
  }

  recordHandshakeAbort(): void {
    this.totals.handshakeAborts += 1;
    this.getCurrentBucket().handshakeAborts += 1;
  }

  recordRateLimited(): void {
    this.totals.rateLimited += 1;
    this.getCurrentBucket().rateLimited += 1;
  }

  recordCapacityRejected(): void {
    this.totals.capacityRejected += 1;
    this.getCurrentBucket().capacityRejected += 1;
  }

  recordNoteDropped(): void {
    this.totals.notesDropped += 1;
  }

  recordNoteRead(): void {
    this.totals.notesRead += 1;
  }

  observeGauges(activeWs: number, waitingNow: number): void {
    const bucket = this.getCurrentBucket();
    if (activeWs > bucket.peakWs) bucket.peakWs = activeWs;
    if (waitingNow > bucket.peakWaiting) bucket.peakWaiting = waitingNow;
    const mem = readMemoryMb();
    bucket.rssMb = mem.rssMb;
    bucket.heapMb = mem.heapMb;
  }

  snapshot(live: {
    activeWs: number;
    waitingNow: number;
    handshakingPairs: number;
    notesInVault: number;
    maxConnections: number;
    turnConfigured: boolean;
    revision: string;
  }): AdminMetricsSnapshot {
    const now = this.nowFn();
    const currentMinute = Math.floor(now / MINUTE_MS) * MINUTE_MS;
    this.observeGauges(live.activeWs, live.waitingNow);
    this.prune(currentMinute);

    const mem = readMemoryMb();
    const series: MinuteBucket[] = [];
    for (let i = WINDOW_MINUTES - 1; i >= 0; i--) {
      const epoch = currentMinute - i * MINUTE_MS;
      const existing = this.buckets.get(epoch);
      series.push(
        existing
          ? { ...existing }
          : {
              minuteEpoch: epoch,
              matches: 0,
              handoffs: 0,
              handshakeAborts: 0,
              rateLimited: 0,
              capacityRejected: 0,
              peakWaiting: 0,
              peakWs: 0,
              rssMb: 0,
              heapMb: 0,
            },
      );
    }

    return {
      generatedAt: now,
      revision: live.revision,
      uptimeSec: Math.max(0, Math.floor((now - this.startedAt) / 1000)),
      maxConnections: live.maxConnections,
      turnConfigured: live.turnConfigured,
      live: {
        activeWs: live.activeWs,
        waitingNow: live.waitingNow,
        handshakingPairs: live.handshakingPairs,
        notesInVault: live.notesInVault,
        rssMb: mem.rssMb,
        heapMb: mem.heapMb,
      },
      totals: { ...this.totals },
      buckets: series,
    };
  }
}
