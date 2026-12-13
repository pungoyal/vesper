import {
  Activity,
  Cpu,
  Lock,
  LogOut,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

interface MinuteBucket {
  minuteEpoch: number;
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

interface AdminMetricsSnapshot {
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

function formatUptime(sec: number): string {
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${rem}s`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
}

function formatMinute(epoch: number): string {
  return new Date(epoch).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function DualBarChart({
  buckets,
  primaryKey,
  secondaryKey,
  primaryLabel,
  secondaryLabel,
  primaryColor,
  secondaryColor,
}: {
  buckets: MinuteBucket[];
  primaryKey: keyof MinuteBucket;
  secondaryKey: keyof MinuteBucket;
  primaryLabel: string;
  secondaryLabel: string;
  primaryColor: string;
  secondaryColor: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const maxVal = useMemo(() => {
    let max = 1;
    for (const b of buckets) {
      const v1 = Number(b[primaryKey]);
      const v2 = Number(b[secondaryKey]);
      if (v1 > max) max = v1;
      if (v2 > max) max = v2;
    }
    return max;
  }, [buckets, primaryKey, secondaryKey]);

  const hovered = hoverIdx !== null ? buckets[hoverIdx] : null;

  const scrubAt = (clientX: number, rect: DOMRect) => {
    if (rect.width <= 0) return;
    const relX = (clientX - rect.left) / rect.width;
    const idx = Math.max(0, Math.min(buckets.length - 1, Math.floor(relX * buckets.length)));
    setHoverIdx(idx);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono text-[#8A8F9B]">
        <div className="flex items-center gap-3 sm:gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: primaryColor }} />
            {primaryLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: secondaryColor }} />
            {secondaryLabel}
          </span>
        </div>
        <span className="tabular-nums text-[#C5C8D0]">
          {hovered
            ? `${formatMinute(hovered.minuteEpoch)} · ${Number(hovered[primaryKey])} / ${Number(hovered[secondaryKey])}`
            : `peak ${maxVal}`}
        </span>
      </div>

      <svg
        viewBox="0 0 600 120"
        className="w-full h-28 overflow-visible cursor-crosshair touch-pan-y"
        onPointerMove={(e) => scrubAt(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setHoverIdx(null)}
        role="img"
        aria-label={`${primaryLabel} and ${secondaryLabel} over the last 60 minutes`}
      >
        <line x1="0" y1="119" x2="600" y2="119" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
        <line
          x1="0"
          y1="60"
          x2="600"
          y2="60"
          stroke="rgba(255,255,255,0.04)"
          strokeDasharray="3 3"
        />

        {buckets.map((b, idx) => {
          const x = idx * 10;
          const v1 = Number(b[primaryKey]);
          const v2 = Number(b[secondaryKey]);
          const h1 = v1 > 0 ? Math.max(3, (v1 / maxVal) * 110) : 0;
          const h2 = v2 > 0 ? Math.max(3, (v2 / maxVal) * 110) : 0;
          const active = hoverIdx === idx;

          return (
            <g key={b.minuteEpoch}>
              <rect
                x={x}
                y="0"
                width="10"
                height="120"
                fill={active ? "rgba(255,255,255,0.04)" : "transparent"}
              />
              {h1 > 0 && (
                <rect
                  x={x + 1}
                  y={119 - h1}
                  width="3.5"
                  height={h1}
                  rx="1"
                  fill={primaryColor}
                  opacity={active ? 1 : 0.82}
                />
              )}
              {h2 > 0 && (
                <rect
                  x={x + 5}
                  y={119 - h2}
                  width="3.5"
                  height={h2}
                  rx="1"
                  fill={secondaryColor}
                  opacity={active ? 1 : 0.88}
                />
              )}
            </g>
          );
        })}
      </svg>

      <div className="flex items-center justify-between font-mono text-[10px] text-[#666B77] tabular-nums">
        <span>{buckets[0] ? formatMinute(buckets[0].minuteEpoch) : "-60m"}</span>
        <span>-30m</span>
        <span>{buckets.at(-1) ? formatMinute(buckets.at(-1)!.minuteEpoch) : "now"}</span>
      </div>
    </div>
  );
}

function MemoryChart({ buckets }: { buckets: MinuteBucket[] }) {
  const maxMb = useMemo(() => {
    let max = 32;
    for (const b of buckets) {
      if (b.rssMb > max) max = b.rssMb;
    }
    return Math.ceil(max / 16) * 16;
  }, [buckets]);

  const pointsFor = (key: "rssMb" | "heapMb") =>
    buckets
      .map((b, idx) => {
        const x = (idx / Math.max(1, buckets.length - 1)) * 600;
        const y = 114 - (b[key] / maxMb) * 104;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono text-[#8A8F9B]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#34D399]" />
            RSS (MB)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#E6A960]" />
            Heap (MB)
          </span>
        </div>
        <span className="tabular-nums text-[#C5C8D0]">scale 0–{maxMb} MB</span>
      </div>

      <svg
        viewBox="0 0 600 120"
        className="w-full h-28 overflow-visible"
        role="img"
        aria-label="Process RSS and Heap memory over the last 60 minutes"
      >
        <line x1="0" y1="114" x2="600" y2="114" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
        <line
          x1="0"
          y1="62"
          x2="600"
          y2="62"
          stroke="rgba(255,255,255,0.04)"
          strokeDasharray="3 3"
        />
        <polyline
          fill="none"
          stroke="#34D399"
          strokeWidth="1.75"
          strokeLinejoin="round"
          points={pointsFor("rssMb")}
        />
        <polyline
          fill="none"
          stroke="#E6A960"
          strokeWidth="1.5"
          strokeLinejoin="round"
          opacity="0.85"
          points={pointsFor("heapMb")}
        />
      </svg>

      <div className="flex items-center justify-between font-mono text-[10px] text-[#666B77] tabular-nums">
        <span>{buckets[0] ? formatMinute(buckets[0].minuteEpoch) : "-60m"}</span>
        <span>-30m</span>
        <span>{buckets.at(-1) ? formatMinute(buckets.at(-1)!.minuteEpoch) : "now"}</span>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  // Strictly in-memory token — zero localStorage, sessionStorage, or cookies.
  const [tokenInput, setTokenInput] = useState("");
  const [activeToken, setActiveToken] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<AdminMetricsSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const fetchMetrics = useCallback(async (token: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/metrics", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });

      if (res.status === 404) {
        setError("Admin observability is disabled on this server (ADMIN_TOKEN unset).");
        setActiveToken(null);
        setSnapshot(null);
        return false;
      }
      if (res.status === 429) {
        setError("Too many failed attempts. Wait 60 seconds before trying again.");
        return false;
      }
      if (res.status === 401) {
        setError("Invalid admin token.");
        setActiveToken(null);
        setSnapshot(null);
        return false;
      }
      if (!res.ok) {
        setError(`Server returned ${res.status}.`);
        return false;
      }

      const data = (await res.json()) as AdminMetricsSnapshot;
      setSnapshot(data);
      setError(null);
      return true;
    } catch {
      setError("Unable to reach metrics endpoint.");
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeToken || !autoRefresh) return;
    const id = window.setInterval(() => {
      if (!document.hidden) {
        void fetchMetrics(activeToken);
      }
    }, 5000);
    return () => window.clearInterval(id);
  }, [activeToken, autoRefresh, fetchMetrics]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = tokenInput.trim();
    if (!trimmed) return;
    const ok = await fetchMetrics(trimmed);
    if (ok) {
      setActiveToken(trimmed);
      setTokenInput("");
    }
  };

  const handleSignOut = () => {
    setActiveToken(null);
    setSnapshot(null);
    setTokenInput("");
    setError(null);
  };

  if (!activeToken || !snapshot) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center bg-[#090A0D] text-[#F3F2EE] px-6 py-12 animate-fade-in">
        <div className="w-full max-w-sm rounded-2xl bg-[#12141A] border border-white/[0.08] p-7 flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.06em] text-[#34D399]">
              <Lock className="w-3.5 h-3.5" />
              <span>vesper · admin</span>
            </div>
            <h1 className="font-serif text-[28px] leading-[1.2] text-[#F3F2EE]">
              Zero-PII Observability
            </h1>
            <p className="text-[13px] text-[#8A8F9B]">
              Enter your server <code className="font-mono text-[#C5C8D0]">ADMIN_TOKEN</code>. Kept
              only in memory and cleared when you close this tab.
            </p>
          </div>

          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            <input
              type="password"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Admin bearer token…"
              aria-label="Admin token"
              autoComplete="off"
              className="w-full rounded-xl bg-[#0D0E12] border border-white/[0.1] focus:border-[#E6A960]/60 outline-none px-4 py-3 font-mono text-[16px] text-[#F3F2EE] placeholder:text-[#666B77] transition-colors"
            />

            {error && (
              <p role="alert" className="font-mono text-[11px] text-[#F87171]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || tokenInput.trim().length === 0}
              className="w-full py-3 rounded-full bg-[#E6A960] hover:bg-[#F4BE7C] disabled:bg-[#1E212B] disabled:text-[#666B77] text-[#090A0D] text-[14px] font-medium transition-colors cursor-pointer disabled:cursor-default"
            >
              {loading ? "Verifying…" : "Unlock Dashboard"}
            </button>
          </form>

          <a
            href="/"
            className="text-center font-mono text-[11px] text-[#666B77] hover:text-[#8A8F9B] transition-colors"
          >
            ← Return to vesper
          </a>
        </div>
      </div>
    );
  }

  const handshakeRate =
    snapshot.totals.matches > 0
      ? Math.round((snapshot.totals.handoffs / snapshot.totals.matches) * 100)
      : null;

  const recentHourMatches = snapshot.buckets.reduce((s, b) => s + b.matches, 0);
  const recentHourHandoffs = snapshot.buckets.reduce((s, b) => s + b.handoffs, 0);
  const totalAbuseGuards = snapshot.totals.rateLimited + snapshot.totals.capacityRejected;

  return (
    <div className="min-h-dvh flex flex-col bg-[#090A0D] text-[#F3F2EE] animate-fade-in">
      <header className="w-full sticky top-0 z-20 px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4 pb-1">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2 sm:gap-4 bg-[#12141A]/85 backdrop-blur-md border border-white/[0.07] rounded-full px-3.5 sm:px-5 py-2 sm:py-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <a href="/" className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#E6A960] shadow-[0_0_10px_1px_rgba(230,169,96,0.65)] shrink-0" />
              <span className="font-serif text-[19px] sm:text-[20px] leading-none tracking-[-0.015em] lowercase">
                vesper
              </span>
            </a>
            <span className="h-3.5 w-px bg-white/[0.1] shrink-0" />
            <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#34D399] shrink-0">
              admin
            </span>
            <span className="hidden md:inline font-mono text-[11px] text-[#666B77] tabular-nums truncate">
              rev {snapshot.revision.slice(0, 7)} · up {formatUptime(snapshot.uptimeSec)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-mono text-[11px] ${
                snapshot.turnConfigured
                  ? "bg-[#34D399]/10 border-[#34D399]/25 text-[#34D399]"
                  : "bg-[#12141A] border-white/[0.08] text-[#8A8F9B]"
              }`}
            >
              {snapshot.turnConfigured ? "TURN enabled" : "STUN only"}
            </span>

            <button
              type="button"
              onClick={() => setAutoRefresh((v) => !v)}
              aria-label={autoRefresh ? "Pause 5s auto-refresh" : "Resume 5s auto-refresh"}
              title={autoRefresh ? "Pause 5s auto-refresh" : "Resume 5s auto-refresh"}
              className="inline-flex items-center justify-center gap-1.5 min-w-8 h-8 sm:h-auto px-2.5 sm:px-3 py-1.5 rounded-full border border-white/[0.09] text-[#8A8F9B] hover:text-[#F3F2EE] hover:border-white/[0.18] font-mono text-[11px] transition-colors cursor-pointer"
            >
              {autoRefresh ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{autoRefresh ? "Live 5s" : "Paused"}</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchMetrics(activeToken)}
              aria-label="Refresh metrics now"
              className="flex items-center justify-center w-8 h-8 rounded-full border border-white/[0.09] text-[#8A8F9B] hover:text-[#F3F2EE] hover:border-white/[0.18] transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[#E6A960]" : ""}`}
              />
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Lock and sign out of admin dashboard"
              className="inline-flex items-center justify-center gap-1.5 min-w-8 h-8 sm:h-auto px-2.5 sm:px-3 py-1.5 rounded-full border border-white/[0.09] text-[#F87171]/90 hover:bg-[#F87171]/10 hover:border-[#F87171]/35 font-mono text-[11px] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-5 sm:gap-6">
        <div className="flex md:hidden flex-wrap items-center justify-between gap-2 px-1 font-mono text-[11px] text-[#8A8F9B] tabular-nums">
          <span>
            rev {snapshot.revision.slice(0, 7)} · up {formatUptime(snapshot.uptimeSec)}
          </span>
          <span className={snapshot.turnConfigured ? "text-[#34D399]" : "text-[#8A8F9B]"}>
            {snapshot.turnConfigured ? "TURN enabled" : "STUN only"}
          </span>
        </div>
        {error && (
          <div
            role="alert"
            className="px-4 py-2.5 rounded-xl bg-[#F87171]/10 border border-[#F87171]/30 font-mono text-[12px] text-[#FCA5A5]"
          >
            {error}
          </div>
        )}

        {/* KPI Grid */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-[#12141A] border border-white/[0.07] p-5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[#8A8F9B]">
              <span className="font-mono text-[11px] uppercase tracking-[0.04em]">
                Signaling Sockets
              </span>
              <Users className="w-4 h-4 text-[#E6A960]" />
            </div>
            <div className="font-mono text-[28px] font-medium text-[#F3F2EE] tabular-nums">
              {snapshot.live.activeWs}
              <span className="text-[13px] text-[#666B77] font-normal">
                {" "}
                / {snapshot.maxConnections.toLocaleString()}
              </span>
            </div>
            <div className="font-mono text-[11px] text-[#8A8F9B] tabular-nums">
              {snapshot.live.waitingNow} waiting · {snapshot.live.handshakingPairs} handshaking
            </div>
          </div>

          <div className="rounded-2xl bg-[#12141A] border border-white/[0.07] p-5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[#8A8F9B]">
              <span className="font-mono text-[11px] uppercase tracking-[0.04em]">
                Handshake Success
              </span>
              <ShieldCheck className="w-4 h-4 text-[#34D399]" />
            </div>
            <div className="font-mono text-[28px] font-medium text-[#34D399] tabular-nums">
              {handshakeRate !== null ? `${handshakeRate}%` : "—"}
            </div>
            <div className="font-mono text-[11px] text-[#8A8F9B] tabular-nums">
              {snapshot.totals.handoffs} P2P handoffs / {snapshot.totals.matches} matches
            </div>
          </div>

          <div className="rounded-2xl bg-[#12141A] border border-white/[0.07] p-5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[#8A8F9B]">
              <span className="font-mono text-[11px] uppercase tracking-[0.04em]">
                Server Memory
              </span>
              <Cpu className="w-4 h-4 text-[#34D399]" />
            </div>
            <div className="font-mono text-[28px] font-medium text-[#F3F2EE] tabular-nums">
              {snapshot.live.rssMb}
              <span className="text-[13px] text-[#666B77] font-normal"> MB RSS</span>
            </div>
            <div className="font-mono text-[11px] text-[#8A8F9B] tabular-nums">
              {snapshot.live.heapMb} MB V8 heap · RAM-only
            </div>
          </div>

          <div className="rounded-2xl bg-[#12141A] border border-white/[0.07] p-5 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[#8A8F9B]">
              <span className="font-mono text-[11px] uppercase tracking-[0.04em]">
                Notes Vault &amp; Guards
              </span>
              <ShieldAlert className="w-4 h-4 text-[#E6A960]" />
            </div>
            <div className="font-mono text-[28px] font-medium text-[#F3F2EE] tabular-nums">
              {snapshot.live.notesInVault}
              <span className="text-[13px] text-[#666B77] font-normal"> waiting</span>
            </div>
            <div className="font-mono text-[11px] text-[#8A8F9B] tabular-nums">
              {snapshot.totals.notesDropped} dropped · {snapshot.totals.notesRead} read ·{" "}
              {totalAbuseGuards} blocked
            </div>
          </div>
        </section>

        {/* Charts */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="min-w-0 rounded-2xl bg-[#12141A] border border-white/[0.07] p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-medium text-[#F3F2EE] flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#E6A960] shrink-0" />
                <span>Matches &amp; P2P Handoffs (60m)</span>
              </h2>
              <span className="font-mono text-[11px] text-[#8A8F9B] tabular-nums">
                {recentHourMatches} matched · {recentHourHandoffs} handoffs
              </span>
            </div>
            <DualBarChart
              buckets={snapshot.buckets}
              primaryKey="matches"
              secondaryKey="handoffs"
              primaryLabel="Matches"
              secondaryLabel="P2P Handoffs"
              primaryColor="#E6A960"
              secondaryColor="#34D399"
            />
          </div>

          <div className="min-w-0 rounded-2xl bg-[#12141A] border border-white/[0.07] p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-medium text-[#F3F2EE]">
                Peak Signaling Sockets &amp; Queue (60m)
              </h2>
              <span className="font-mono text-[11px] text-[#8A8F9B]">per-minute max</span>
            </div>
            <DualBarChart
              buckets={snapshot.buckets}
              primaryKey="peakWs"
              secondaryKey="peakWaiting"
              primaryLabel="Peak WS"
              secondaryLabel="Peak Waiting"
              primaryColor="#8A8F9B"
              secondaryColor="#E6A960"
            />
          </div>
        </section>

        <section className="min-w-0 rounded-2xl bg-[#12141A] border border-white/[0.07] p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-medium text-[#F3F2EE]">Process Memory (60m)</h2>
            <span className="font-mono text-[11px] text-[#8A8F9B] tabular-nums">
              Updated {formatMinute(snapshot.generatedAt)}
            </span>
          </div>
          <MemoryChart buckets={snapshot.buckets} />
        </section>
      </main>

      <footer className="w-full border-t border-white/[0.05] bg-[#0B0C10]/70 pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#666B77]">
          <span>Zero PII · Zero IPs · Zero DB · Rolling 60m RAM buckets (resets on restart)</span>
          <span>Active P2P chats disconnect from signaling and are never tracked</span>
        </div>
      </footer>
    </div>
  );
}
