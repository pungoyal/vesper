import { useCallback, useEffect, useRef, useState } from "react";
import { chimes } from "../audio/chimes";
import { musicEngine } from "../audio/musicEngine";
import { soundscape } from "../audio/soundscape";
import { E2ESession, type KeyExchangePayload } from "../crypto/e2ee";
import type { TranslationKey } from "../i18n/en";
import type { LocaleCode } from "../i18n/languages";
import {
  type AmbientScene,
  type CanvasInkColor,
  type CanvasStroke,
  type MusicPattern,
  type RitualEvent,
  sanitizeRitualEvent,
} from "../rituals/types";
import { buildLocalAtmosphere, type StrangerAtmosphere, sanitizeAtmosphere } from "./atmosphere";
import type {
  ChatMessage,
  ConnectionTelemetry,
  DataChannelWireFrame,
  DecryptedPayload,
  SessionPhase,
  SignalingInbound,
  TimelineItem,
  TransportKey,
  WebRTCSignalPayload,
} from "./protocol";

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

const CIPHER_SUITE = "ECDH P-256 · HKDF-SHA256 · AES-256-GCM (256B pad) over DTLS";
const NEGOTIATION_TIMEOUT_MS = 18_000;
const MAX_DC_FRAME_BYTES = 16 * 1024;
const MAX_DC_FRAMES_PER_SEC = 45;
const MAX_QUEUED_ENC_FRAMES = 16;
const MAX_MESSAGES_IN_RAM = 500;
const MAX_CANVAS_STROKES = 200;

export interface RemoteCursorState {
  x: number;
  y: number;
  color: CanvasInkColor;
  active: boolean;
}

export interface ChimePulse {
  id: number;
  note: number;
  sender: "me" | "stranger";
}

function getSignalingUrl(): string {
  const custom = import.meta.env.VITE_SIGNALING_URL as string | undefined;
  if (custom) return custom;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws`;
}

export interface VesperSessionOptions {
  soundEnabled: boolean;
  shareAtmosphere: boolean;
  relayOnly: boolean;
  locale: LocaleCode;
}

const DEFAULT_MUSIC_PATTERN: MusicPattern = {
  scale: "pentatonic",
  voice: "rhodes",
  bpm: 84,
  cells: [],
};

export interface UseVesperSessionResult {
  phase: SessionPhase;
  matchingCount: number;
  notesWaiting: boolean;
  poolReachable: boolean;
  turnAvailable: boolean;
  timeline: TimelineItem[];
  strangerTyping: boolean;
  strangerAtmosphere: StrangerAtmosphere | null;
  telemetry: ConnectionTelemetry;
  statusNote: TranslationKey | null;
  verifiedByUser: boolean;
  canvasStrokes: CanvasStroke[];
  canvasPromptIdx: number;
  remoteCursor: RemoteCursorState | null;
  peerCanvasActive: boolean;
  musicPattern: MusicPattern;
  peerMusicActive: boolean;
  ambientScene: AmbientScene;
  lastChime: ChimePulse | null;
  setVerifiedByUser: (v: boolean) => void;
  findStranger: () => void;
  cancelSearch: () => void;
  sendMessage: (text: string) => Promise<void>;
  sendRitual: (event: RitualEvent) => Promise<void>;
  notifyTyping: (active: boolean) => void;
  nextStranger: () => void;
  burnAndDisconnect: () => void;
}

export function useVesperSession(options: VesperSessionOptions): UseVesperSessionResult {
  const { soundEnabled, shareAtmosphere, relayOnly, locale } = options;

  const [phase, setPhase] = useState<SessionPhase>("idle");
  const [matchingCount, setMatchingCount] = useState<number>(0);
  const [notesWaiting, setNotesWaiting] = useState<boolean>(false);
  const [poolReachable, setPoolReachable] = useState<boolean>(true);
  const [turnAvailable, setTurnAvailable] = useState<boolean>(false);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [strangerTyping, setStrangerTyping] = useState<boolean>(false);
  const [strangerAtmosphere, setStrangerAtmosphere] = useState<StrangerAtmosphere | null>(null);
  const [statusNote, setStatusNote] = useState<TranslationKey | null>(null);
  const [verifiedByUser, setVerifiedByUser] = useState<boolean>(false);
  const [canvasStrokes, setCanvasStrokes] = useState<CanvasStroke[]>([]);
  const [canvasPromptIdx, setCanvasPromptIdx] = useState<number>(0);
  const [remoteCursor, setRemoteCursor] = useState<RemoteCursorState | null>(null);
  const [peerCanvasActive, setPeerCanvasActive] = useState<boolean>(false);
  const [musicPattern, setMusicPattern] = useState<MusicPattern>(DEFAULT_MUSIC_PATTERN);
  const [peerMusicActive, setPeerMusicActive] = useState<boolean>(false);
  const [ambientScene, setAmbientScene] = useState<AmbientScene>("off");
  const [lastChime, setLastChime] = useState<ChimePulse | null>(null);
  const [telemetry, setTelemetry] = useState<ConnectionTelemetry>({
    transport: "transportDirect",
    rttMs: null,
    cipherSuite: CIPHER_SUITE,
    fingerprint: null,
    connectedAt: null,
    encryptedFrames: 0,
    signalingClosed: false,
  });

  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  const shareAtmosphereRef = useRef(shareAtmosphere);
  shareAtmosphereRef.current = shareAtmosphere;

  const relayOnlyRef = useRef(relayOnly);
  relayOnlyRef.current = relayOnly;

  const localeRef = useRef(locale);
  localeRef.current = locale;
  const turnAvailableRef = useRef(turnAvailable);
  turnAvailableRef.current = turnAvailable;

  const iceServersRef = useRef<RTCIceServer[]>(FALLBACK_ICE_SERVERS);

  const phaseRef = useRef<SessionPhase>(phase);
  phaseRef.current = phase;

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const suppressReconnectRef = useRef<boolean>(false);
  const pendingJoinRef = useRef<boolean>(false);
  const unmountedRef = useRef<boolean>(false);

  // Per-session WebRTC & Crypto mutable refs (kept strictly in RAM)
  const sessionIdRef = useRef<number>(0);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const e2eRef = useRef<E2ESession | null>(null);
  const politeRef = useRef<boolean>(false);
  const makingOfferRef = useRef<boolean>(false);
  const ignoreOfferRef = useRef<boolean>(false);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteHelloReceivedRef = useRef<boolean>(false);
  const localDerivedRef = useRef<boolean>(false);
  const queuedPeerKeyRef = useRef<KeyExchangePayload | null>(null);
  const queuedEncFramesRef = useRef<Array<Extract<DataChannelWireFrame, { t: "enc" }>["frame"]>>(
    [],
  );
  const dcRateWindowRef = useRef<{ windowStart: number; count: number }>({
    windowStart: 0,
    count: 0,
  });
  const watchdogRef = useRef<number | null>(null);
  const statsTimerRef = useRef<number | null>(null);
  const remoteTypingTimeoutRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef<{ active: boolean; at: number }>({ active: false, at: 0 });
  const localTypingStopRef = useRef<number | null>(null);
  const remoteCursorTimerRef = useRef<number | null>(null);
  const ritualCounterRef = useRef<number>(0);
  const chimeCounterRef = useRef<number>(0);
  const canvasStrokesRef = useRef<CanvasStroke[]>([]);
  canvasStrokesRef.current = canvasStrokes;
  const musicPatternRef = useRef<MusicPattern>(DEFAULT_MUSIC_PATTERN);
  musicPatternRef.current = musicPattern;

  // Keep procedural Web Audio soundscape synchronized ONLY while connected so Landing/Searching previews stay intact
  useEffect(() => {
    if (phase !== "connected") return;
    soundscape.setScene(ambientScene, soundEnabled);
    return () => {
      soundscape.stop();
    };
  }, [ambientScene, phase, soundEnabled]);

  // Fetch ICE configuration once on mount (enables optional TURN relay when configured on server)
  useEffect(() => {
    let active = true;
    fetch("/ice", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { iceServers?: RTCIceServer[] } | null) => {
        if (!active || !data || !Array.isArray(data.iceServers) || data.iceServers.length === 0) {
          return;
        }
        iceServersRef.current = data.iceServers;
        const hasTurn = data.iceServers.some((s) => {
          const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
          return urls.some((u) => /^turns?:/i.test(u));
        });
        setTurnAvailable(hasTurn);
      })
      .catch(() => {
        // Keep built-in STUN fallback
      });
    return () => {
      active = false;
    };
  }, []);

  // Poll cached /stats while idle so Landing never opens a persistent WebSocket.
  useEffect(() => {
    if (phase !== "idle") return;
    let active = true;

    const refreshStats = () => {
      if (document.hidden) return;
      fetch("/stats")
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { matching?: number; notesWaiting?: boolean } | null) => {
          if (!active) return;
          if (data && typeof data.matching === "number") {
            setMatchingCount(Math.max(0, data.matching));
            setNotesWaiting(Boolean(data.notesWaiting));
            setPoolReachable(true);
          } else {
            setPoolReachable(false);
          }
        })
        .catch(() => {
          if (active) setPoolReachable(false);
        });
    };

    refreshStats();
    const id = window.setInterval(refreshStats, 15_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [phase]);

  const sendSignalWs = useCallback((data: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  }, []);

  /**
   * Closes the signaling WebSocket cleanly (optionally sending `handoff` or `leave` first).
   * Keeps idle Landing tabs and active P2P chats at zero open server sockets.
   */
  const closeSignalingSocket = useCallback((finalType?: "handoff" | "leave") => {
    suppressReconnectRef.current = true;
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    const ws = wsRef.current;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      if (ws.readyState === WebSocket.OPEN && finalType) {
        try {
          ws.send(JSON.stringify({ type: finalType }));
        } catch {
          // ignore
        }
      }
      ws.close(1000, finalType ?? "done");
    }
    wsRef.current = null;
    if (finalType === "handoff") {
      setTelemetry((prev) => ({ ...prev, signalingClosed: true }));
    }
  }, []);

  const dropSignalingSocket = useCallback(() => {
    closeSignalingSocket("handoff");
  }, [closeSignalingSocket]);

  const clearTimers = useCallback(() => {
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
    if (statsTimerRef.current !== null) {
      window.clearInterval(statsTimerRef.current);
      statsTimerRef.current = null;
    }
    if (remoteTypingTimeoutRef.current !== null) {
      window.clearTimeout(remoteTypingTimeoutRef.current);
      remoteTypingTimeoutRef.current = null;
    }
    if (localTypingStopRef.current !== null) {
      window.clearTimeout(localTypingStopRef.current);
      localTypingStopRef.current = null;
    }
    if (remoteCursorTimerRef.current !== null) {
      window.clearTimeout(remoteCursorTimerRef.current);
      remoteCursorTimerRef.current = null;
    }
  }, []);

  const resetRitualsState = useCallback(() => {
    if (phaseRef.current === "connected") {
      soundscape.stop();
      musicEngine.stop();
    }
    ritualCounterRef.current = 0;
    canvasStrokesRef.current = [];
    musicPatternRef.current = DEFAULT_MUSIC_PATTERN;
    setCanvasStrokes([]);
    setCanvasPromptIdx(0);
    setRemoteCursor(null);
    setPeerCanvasActive(false);
    setMusicPattern(DEFAULT_MUSIC_PATTERN);
    setPeerMusicActive(false);
    setAmbientScene("off");
    setLastChime(null);
  }, []);

  const applyRitualEvent = useCallback((event: RitualEvent, origin: "me" | "stranger") => {
    const now = Date.now();

    switch (event.op) {
      case "question": {
        ritualCounterRef.current += 1;
        const num = ritualCounterRef.current;
        setTimeline((prev) => {
          const next: TimelineItem[] = [
            ...prev,
            {
              kind: "question",
              id: event.id,
              ritualNumber: num,
              tier: event.tier,
              prompt: event.prompt,
              by: origin,
              timestamp: now,
            },
          ];
          return next.length > MAX_MESSAGES_IN_RAM ? next.slice(-MAX_MESSAGES_IN_RAM) : next;
        });
        if (origin === "stranger" && soundRef.current) chimes.playIncoming();
        break;
      }

      case "dilemma": {
        setTimeline((prev) => {
          const next: TimelineItem[] = [
            ...prev,
            {
              kind: "dilemma",
              id: event.id,
              optionA: event.optionA,
              optionB: event.optionB,
              myPick: null,
              peerPick: null,
              by: origin,
              timestamp: now,
            },
          ];
          return next.length > MAX_MESSAGES_IN_RAM ? next.slice(-MAX_MESSAGES_IN_RAM) : next;
        });
        if (origin === "stranger" && soundRef.current) chimes.playIncoming();
        break;
      }

      case "dilemma_vote": {
        setTimeline((prev) =>
          prev.map((item) => {
            if (item.kind !== "dilemma" || item.id !== event.id) return item;
            if (origin === "me") {
              return item.myPick ? item : { ...item, myPick: event.pick };
            }
            return item.peerPick ? item : { ...item, peerPick: event.pick };
          }),
        );
        if (origin === "stranger" && soundRef.current) chimes.playIncoming();
        break;
      }

      case "story_start": {
        setTimeline((prev) => {
          const next: TimelineItem[] = [
            ...prev,
            {
              kind: "story",
              id: event.id,
              segments: [{ sender: "seed", text: event.seed }],
              // Initiator adds the first 3-word continuation right away so momentum starts immediately
              nextTurn: origin,
              finished: false,
              timestamp: now,
            },
          ];
          return next.length > MAX_MESSAGES_IN_RAM ? next.slice(-MAX_MESSAGES_IN_RAM) : next;
        });
        if (origin === "stranger" && soundRef.current) chimes.playIncoming();
        break;
      }

      case "story_turn": {
        setTimeline((prev) =>
          prev.map((item) => {
            if (item.kind !== "story" || item.id !== event.id || item.finished) return item;
            if (item.nextTurn !== origin) return item;
            if (item.segments.length >= 24) return { ...item, finished: true };
            return {
              ...item,
              segments: [...item.segments, { sender: origin, text: event.words }],
              nextTurn: origin === "me" ? "stranger" : "me",
            };
          }),
        );
        if (origin === "stranger" && soundRef.current) chimes.playIncoming();
        break;
      }

      case "story_end": {
        setTimeline((prev) =>
          prev.map((item) =>
            item.kind === "story" && item.id === event.id ? { ...item, finished: true } : item,
          ),
        );
        break;
      }

      case "canvas_open": {
        setCanvasPromptIdx(event.promptIdx);
        if (origin === "stranger") setPeerCanvasActive(true);
        break;
      }

      case "canvas_prompt": {
        setCanvasPromptIdx(event.promptIdx);
        break;
      }

      case "canvas_stroke": {
        if (origin === "stranger") setPeerCanvasActive(true);
        setCanvasStrokes((prev) => {
          const idx = prev.findIndex((s) => s.id === event.strokeId);
          if (idx >= 0) {
            const existing = prev[idx]!;
            if (existing.points.length >= 600) return prev;
            const updated: CanvasStroke = {
              ...existing,
              points: [...existing.points, ...event.points],
            };
            const copy = [...prev];
            copy[idx] = updated;
            return copy;
          }
          const created: CanvasStroke = {
            id: event.strokeId,
            sender: origin,
            color: event.color,
            tool: event.tool ?? "glow",
            size: event.size ?? "m",
            sym: event.sym ?? 1,
            points: [...event.points],
          };
          const next = [...prev, created];
          return next.length > MAX_CANVAS_STROKES ? next.slice(-MAX_CANVAS_STROKES) : next;
        });
        break;
      }

      case "canvas_cursor": {
        if (origin === "stranger") {
          setRemoteCursor(
            event.active ? { x: event.x, y: event.y, color: event.color, active: true } : null,
          );
          if (remoteCursorTimerRef.current !== null) {
            window.clearTimeout(remoteCursorTimerRef.current);
            remoteCursorTimerRef.current = null;
          }
          if (event.active) {
            remoteCursorTimerRef.current = window.setTimeout(() => {
              setRemoteCursor(null);
            }, 2400);
          }
        }
        break;
      }

      case "canvas_undo": {
        setCanvasStrokes((prev) => prev.filter((s) => s.id !== event.strokeId));
        break;
      }

      case "canvas_clear": {
        setCanvasStrokes([]);
        break;
      }

      case "canvas_drop": {
        const snapshot = canvasStrokesRef.current.map((s) => ({
          ...s,
          points: s.points.map(([x, y]): [number, number] => [x, y]),
        }));
        if (snapshot.length === 0) break;
        setTimeline((prev) => {
          const next: TimelineItem[] = [
            ...prev,
            {
              kind: "artwork",
              id: event.id,
              prompt: event.prompt,
              strokes: snapshot,
              by: origin,
              timestamp: now,
            },
          ];
          return next.length > MAX_MESSAGES_IN_RAM ? next.slice(-MAX_MESSAGES_IN_RAM) : next;
        });
        if (origin === "stranger" && soundRef.current) chimes.playIncoming();
        break;
      }

      case "ambient": {
        setAmbientScene(event.scene);
        break;
      }

      case "chime": {
        chimeCounterRef.current += 1;
        setLastChime({ id: chimeCounterRef.current, note: event.note, sender: origin });
        if (soundRef.current) soundscape.playChime(event.note);
        break;
      }

      case "music_open": {
        if (origin === "stranger") setPeerMusicActive(true);
        break;
      }

      case "music_toggle": {
        if (origin === "stranger") setPeerMusicActive(true);
        const prev = musicPatternRef.current;
        const filtered = prev.cells.filter((c) => !(c.row === event.row && c.col === event.col));
        const next: MusicPattern = {
          ...prev,
          cells: event.on
            ? [...filtered, { row: event.row, col: event.col, by: origin }]
            : filtered,
        };
        musicPatternRef.current = next;
        setMusicPattern(next);
        break;
      }

      case "music_meta": {
        if (origin === "stranger") setPeerMusicActive(true);
        const next: MusicPattern = {
          ...musicPatternRef.current,
          scale: event.scale,
          voice: event.voice,
          bpm: event.bpm,
        };
        musicPatternRef.current = next;
        setMusicPattern(next);
        break;
      }

      case "music_seed": {
        if (origin === "stranger") setPeerMusicActive(true);
        const next: MusicPattern = {
          scale: event.scale,
          voice: event.voice,
          bpm: event.bpm,
          cells: event.cells.map(([row, col]) => ({ row, col, by: origin })),
        };
        musicPatternRef.current = next;
        setMusicPattern(next);
        break;
      }

      case "music_clear": {
        const next: MusicPattern = { ...musicPatternRef.current, cells: [] };
        musicPatternRef.current = next;
        setMusicPattern(next);
        break;
      }

      case "music_drop": {
        const current = musicPatternRef.current;
        if (current.cells.length === 0) break;
        const snapshotCells = current.cells.map((c) => ({ ...c }));
        setTimeline((prev) => {
          if (prev.some((i) => i.id === event.id)) return prev;
          const next: TimelineItem[] = [
            ...prev,
            {
              kind: "music",
              id: event.id,
              title: event.title,
              scale: current.scale,
              voice: current.voice,
              bpm: current.bpm,
              cells: snapshotCells,
              by: origin,
              timestamp: now,
            },
          ];
          return next.length > MAX_MESSAGES_IN_RAM ? next.slice(-MAX_MESSAGES_IN_RAM) : next;
        });
        if (origin === "stranger" && soundRef.current) chimes.playIncoming();
        break;
      }
    }
  }, []);

  const teardownPeerOnly = useCallback(() => {
    sessionIdRef.current += 1;
    clearTimers();

    if (dcRef.current) {
      try {
        dcRef.current.onopen = null;
        dcRef.current.onmessage = null;
        dcRef.current.onclose = null;
        dcRef.current.onerror = null;
        dcRef.current.close();
      } catch {
        // ignore close errors
      }
      dcRef.current = null;
    }

    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.onnegotiationneeded = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.ondatachannel = null;
        pcRef.current.close();
      } catch {
        // ignore close errors
      }
      pcRef.current = null;
    }

    if (e2eRef.current) {
      e2eRef.current.destroy();
      e2eRef.current = null;
    }

    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
    pendingCandidatesRef.current = [];
    remoteHelloReceivedRef.current = false;
    localDerivedRef.current = false;
    queuedPeerKeyRef.current = null;
    queuedEncFramesRef.current = [];
    dcRateWindowRef.current = { windowStart: 0, count: 0 };
    lastTypingSentRef.current = { active: false, at: 0 };
    setStrangerTyping(false);
    if (phaseRef.current === "connected") {
      soundscape.stop();
      musicEngine.stop();
    }
  }, [clearTimers]);

  const sendEncrypted = useCallback(async (payload: DecryptedPayload): Promise<boolean> => {
    const dc = dcRef.current;
    const e2e = e2eRef.current;
    if (dc?.readyState !== "open" || !e2e || !e2e.isReady) {
      return false;
    }
    try {
      const frame = await e2e.encryptJSON(payload);
      const wire: DataChannelWireFrame = { t: "enc", frame };
      dc.send(JSON.stringify(wire));
      setTelemetry((prev) => ({ ...prev, encryptedFrames: prev.encryptedFrames + 1 }));
      return true;
    } catch {
      return false;
    }
  }, []);

  // Forward ref to connectSignaling so callbacks can re-establish signaling on demand
  const ensureSignalingRef = useRef<() => void>(() => {});

  const handlePeerDisconnected = useCallback(
    (reason?: TranslationKey) => {
      const current = phaseRef.current;
      if (current === "idle" || current === "disconnected") return;

      teardownPeerOnly();

      if (current === "connected") {
        if (soundRef.current) chimes.playDisconnected();
        setStatusNote(reason ?? "defaultDisconnectNote");
        setPhase("disconnected");
      } else {
        // Peer left during handshake/negotiation — smoothly re-queue for another stranger
        setStatusNote("statusFindingAnother");
        setPhase("waiting");
        const ws = wsRef.current;
        if (ws && ws.readyState === WebSocket.OPEN) {
          pendingJoinRef.current = false;
          ws.send(JSON.stringify({ type: "join", lang: localeRef.current }));
        } else {
          pendingJoinRef.current = true;
          ensureSignalingRef.current();
        }
      }
    },
    [sendSignalWs, teardownPeerOnly],
  );

  const pollStats = useCallback((pc: RTCPeerConnection, sid: number) => {
    const updateStats = async () => {
      if (sessionIdRef.current !== sid || pc.connectionState === "closed") return;
      try {
        const stats = await pc.getStats();
        let activePair: Record<string, unknown> | null = null;
        const candidates = new Map<string, Record<string, unknown>>();

        stats.forEach((report) => {
          const r = report as unknown as Record<string, unknown>;
          if (r.type === "local-candidate" || r.type === "remote-candidate") {
            candidates.set(String(r.id), r);
          }
          if (
            r.type === "candidate-pair" &&
            (r.selected === true || r.nominated === true) &&
            r.state === "succeeded"
          ) {
            activePair = r;
          }
        });

        if (activePair) {
          const pair = activePair as Record<string, unknown>;
          const localCand = candidates.get(String(pair.localCandidateId));
          const candType =
            typeof localCand?.candidateType === "string" ? localCand.candidateType : "host";
          const transport: TransportKey =
            candType === "relay"
              ? "transportTurn"
              : candType === "srflx" || candType === "prflx"
                ? "transportNat"
                : "transportDirect";
          const rttSec =
            typeof pair.currentRoundTripTime === "number" ? pair.currentRoundTripTime : null;
          const rttMs = rttSec !== null ? Math.max(1, Math.round(rttSec * 1000)) : null;

          setTelemetry((prev) => ({
            ...prev,
            transport,
            rttMs,
          }));
        }
      } catch {
        // Ignore transient getStats errors
      }
    };

    void updateStats();
    statsTimerRef.current = window.setInterval(() => {
      void updateStats();
    }, 4000);
  }, []);

  const attachDataChannel = useCallback(
    (dc: RTCDataChannel, pc: RTCPeerConnection, sid: number) => {
      dcRef.current = dc;

      const completeIfReady = () => {
        if (sessionIdRef.current !== sid) return;
        if (!localDerivedRef.current || !remoteHelloReceivedRef.current) return;
        if (phaseRef.current === "connected") return;

        if (watchdogRef.current !== null) {
          window.clearTimeout(watchdogRef.current);
          watchdogRef.current = null;
        }

        const fp = e2eRef.current?.fingerprint ?? null;
        setTelemetry((prev) => ({
          ...prev,
          transport: "transportDirect",
          rttMs: null,
          cipherSuite: CIPHER_SUITE,
          fingerprint: fp,
          connectedAt: Date.now(),
          encryptedFrames: Math.max(1, prev.encryptedFrames),
          signalingClosed: true,
        }));
        setStatusNote(null);
        setPhase("connected");

        // Privacy-first: sever the signaling socket now that the E2E P2P tunnel is verified.
        dropSignalingSocket();

        if (soundRef.current) chimes.playMatched();
        pollStats(pc, sid);
      };

      const processEncryptedFrame = async (
        frame: Extract<DataChannelWireFrame, { t: "enc" }>["frame"],
      ) => {
        const e2e = e2eRef.current;
        if (!e2e?.isReady || sessionIdRef.current !== sid) return;
        try {
          const payload = await e2e.decryptJSON<DecryptedPayload>(frame);
          if (sessionIdRef.current !== sid) return;
          setTelemetry((prev) => ({ ...prev, encryptedFrames: prev.encryptedFrames + 1 }));

          switch (payload.kind) {
            case "hello":
              setStrangerAtmosphere(sanitizeAtmosphere(payload.atmosphere));
              remoteHelloReceivedRef.current = true;
              completeIfReady();
              break;

            case "msg": {
              if (typeof payload.text !== "string" || typeof payload.id !== "string") return;
              const boundedText = payload.text.slice(0, 2000);
              setStrangerTyping(false);
              if (remoteTypingTimeoutRef.current !== null) {
                window.clearTimeout(remoteTypingTimeoutRef.current);
                remoteTypingTimeoutRef.current = null;
              }
              const incoming: ChatMessage = {
                id: payload.id.slice(0, 64),
                sender: "stranger",
                text: boundedText,
                timestamp: Date.now(),
              };
              setTimeline((prev) => {
                const next: TimelineItem[] = [...prev, { kind: "message", ...incoming }];
                return next.length > MAX_MESSAGES_IN_RAM ? next.slice(-MAX_MESSAGES_IN_RAM) : next;
              });
              if (soundRef.current) chimes.playIncoming();
              void sendEncrypted({ kind: "ack", id: incoming.id });
              break;
            }

            case "ack":
              setTimeline((prev) =>
                prev.map((m) =>
                  m.kind === "message" && m.id === payload.id ? { ...m, delivered: true } : m,
                ),
              );
              break;

            case "ritual": {
              const safe = sanitizeRitualEvent(payload.event);
              if (safe) applyRitualEvent(safe, "stranger");
              break;
            }

            case "typing":
              setStrangerTyping(Boolean(payload.active));
              if (remoteTypingTimeoutRef.current !== null) {
                window.clearTimeout(remoteTypingTimeoutRef.current);
                remoteTypingTimeoutRef.current = null;
              }
              if (payload.active) {
                remoteTypingTimeoutRef.current = window.setTimeout(() => {
                  setStrangerTyping(false);
                }, 3600);
              }
              break;

            case "bye":
              handlePeerDisconnected("statusPeerLeft");
              break;
          }
        } catch {
          // Drop any frame that fails GCM auth, padding, or replay checks
        }
      };

      const processPeerKey = async (peerKey: KeyExchangePayload) => {
        const e2e = e2eRef.current;
        if (!e2e || sessionIdRef.current !== sid) return;
        try {
          const fp = await e2e.deriveSharedSession(peerKey);
          if (sessionIdRef.current !== sid) return;
          localDerivedRef.current = true;
          setTelemetry((prev) => ({ ...prev, fingerprint: fp }));

          const helloPayload: DecryptedPayload = shareAtmosphereRef.current
            ? { kind: "hello", atmosphere: buildLocalAtmosphere() }
            : { kind: "hello" };
          await sendEncrypted(helloPayload);

          const bufferedEnc = queuedEncFramesRef.current.splice(0);
          for (const frame of bufferedEnc) {
            await processEncryptedFrame(frame);
          }

          completeIfReady();
        } catch {
          handlePeerDisconnected("statusHandshakeTimeout");
        }
      };

      dc.onopen = async () => {
        if (sessionIdRef.current !== sid) return;
        setPhase("handshaking");
        try {
          const e2e = new E2ESession();
          const localKey = await e2e.init();
          if (sessionIdRef.current !== sid || dc.readyState !== "open") {
            e2e.destroy();
            return;
          }
          e2eRef.current = e2e;

          const keyFrame: DataChannelWireFrame = { t: "key", payload: localKey };
          dc.send(JSON.stringify(keyFrame));

          if (queuedPeerKeyRef.current) {
            const buffered = queuedPeerKeyRef.current;
            queuedPeerKeyRef.current = null;
            await processPeerKey(buffered);
          }
        } catch {
          handlePeerDisconnected("statusHandshakeTimeout");
        }
      };

      dc.onmessage = async (event) => {
        if (sessionIdRef.current !== sid) return;
        if (typeof event.data !== "string") return;

        // Guard against oversized or flooding DataChannel frames from a hostile peer.
        if (event.data.length > MAX_DC_FRAME_BYTES) return;
        const now = Date.now();
        if (now - dcRateWindowRef.current.windowStart > 1000) {
          dcRateWindowRef.current = { windowStart: now, count: 1 };
        } else {
          dcRateWindowRef.current.count += 1;
          if (dcRateWindowRef.current.count > MAX_DC_FRAMES_PER_SEC) return;
        }

        let wire: DataChannelWireFrame;
        try {
          wire = JSON.parse(event.data) as DataChannelWireFrame;
        } catch {
          return;
        }

        if (wire.t === "key") {
          if (!e2eRef.current) {
            queuedPeerKeyRef.current = wire.payload;
            return;
          }
          await processPeerKey(wire.payload);
          return;
        }

        if (wire.t === "enc") {
          const e2e = e2eRef.current;
          if (!e2e?.isReady) {
            if (queuedEncFramesRef.current.length < MAX_QUEUED_ENC_FRAMES) {
              queuedEncFramesRef.current.push(wire.frame);
            }
            return;
          }
          await processEncryptedFrame(wire.frame);
        }
      };

      dc.onclose = () => {
        if (sessionIdRef.current !== sid) return;
        handlePeerDisconnected();
      };

      dc.onerror = () => {
        if (sessionIdRef.current !== sid) return;
        handlePeerDisconnected();
      };
    },
    [applyRitualEvent, dropSignalingSocket, handlePeerDisconnected, pollStats, sendEncrypted],
  );

  const startPeerConnection = useCallback(
    (polite: boolean) => {
      teardownPeerOnly();
      resetRitualsState();
      const sid = sessionIdRef.current;
      politeRef.current = polite;
      setTimeline([]);
      setStrangerAtmosphere(null);
      setVerifiedByUser(false);
      setStatusNote(null);
      setPhase("connecting");

      const config: RTCConfiguration = {
        iceServers: iceServersRef.current,
        ...(relayOnlyRef.current && turnAvailableRef.current
          ? { iceTransportPolicy: "relay" }
          : {}),
      };
      const pc = new RTCPeerConnection(config);
      pcRef.current = pc;

      watchdogRef.current = window.setTimeout(() => {
        if (sessionIdRef.current !== sid) return;
        if (phaseRef.current === "connecting" || phaseRef.current === "handshaking") {
          handlePeerDisconnected("statusTunnelFailed");
        }
      }, NEGOTIATION_TIMEOUT_MS);

      pc.onicecandidate = ({ candidate }) => {
        if (sessionIdRef.current !== sid) return;
        if (candidate) {
          sendSignalWs({ type: "signal", payload: { candidate: candidate.toJSON() } });
        }
      };

      pc.onnegotiationneeded = async () => {
        if (sessionIdRef.current !== sid) return;
        try {
          makingOfferRef.current = true;
          await pc.setLocalDescription();
          if (pc.localDescription && sessionIdRef.current === sid) {
            sendSignalWs({
              type: "signal",
              payload: { description: pc.localDescription.toJSON() },
            });
          }
        } catch {
          // ignore race during teardown
        } finally {
          makingOfferRef.current = false;
        }
      };

      pc.onconnectionstatechange = () => {
        if (sessionIdRef.current !== sid) return;
        if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          handlePeerDisconnected();
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (sessionIdRef.current !== sid) return;
        if (pc.iceConnectionState === "failed") {
          handlePeerDisconnected();
        }
      };

      if (!polite) {
        const dc = pc.createDataChannel("vesper-e2e", { ordered: true });
        attachDataChannel(dc, pc, sid);
      } else {
        pc.ondatachannel = (event) => {
          if (sessionIdRef.current !== sid) return;
          attachDataChannel(event.channel, pc, sid);
        };
      }
    },
    [attachDataChannel, handlePeerDisconnected, resetRitualsState, sendSignalWs, teardownPeerOnly],
  );

  const handleIncomingSignal = useCallback(
    async (payload: WebRTCSignalPayload) => {
      const pc = pcRef.current;
      const sid = sessionIdRef.current;
      if (!pc) return;

      try {
        if ("description" in payload) {
          const description = payload.description;
          const offerCollision =
            description.type === "offer" &&
            (makingOfferRef.current || pc.signalingState !== "stable");

          ignoreOfferRef.current = !politeRef.current && offerCollision;
          if (ignoreOfferRef.current) return;

          await pc.setRemoteDescription(description);
          if (sessionIdRef.current !== sid) return;

          const buffered = pendingCandidatesRef.current.splice(0);
          for (const candidate of buffered) {
            try {
              await pc.addIceCandidate(candidate);
            } catch {
              // ignore stale candidates
            }
          }

          if (description.type === "offer") {
            await pc.setLocalDescription();
            if (pc.localDescription && sessionIdRef.current === sid) {
              sendSignalWs({
                type: "signal",
                payload: { description: pc.localDescription.toJSON() },
              });
            }
          }
        } else if ("candidate" in payload) {
          try {
            if (!pc.remoteDescription) {
              pendingCandidatesRef.current.push(payload.candidate);
            } else {
              await pc.addIceCandidate(payload.candidate);
            }
          } catch {
            if (!ignoreOfferRef.current) {
              // benign candidate mismatch
            }
          }
        }
      } catch {
        // ignore transient negotiation error
      }
    },
    [sendSignalWs],
  );

  const ensureSignalingConnected = useCallback(() => {
    if (unmountedRef.current) return;
    suppressReconnectRef.current = false;
    const existing = wsRef.current;
    if (
      existing &&
      (existing.readyState === WebSocket.OPEN || existing.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const ws = new WebSocket(getSignalingUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      reconnectAttemptRef.current = 0;
      setPoolReachable(true);
      setTelemetry((prev) => ({ ...prev, signalingClosed: false }));
      if (pendingJoinRef.current) {
        pendingJoinRef.current = false;
        ws.send(JSON.stringify({ type: "join", lang: localeRef.current }));
      }
    };

    ws.onmessage = (event) => {
      if (typeof event.data !== "string") return;
      let msg: SignalingInbound;
      try {
        msg = JSON.parse(event.data) as SignalingInbound;
      } catch {
        return;
      }

      switch (msg.type) {
        case "waiting":
          setPhase("waiting");
          break;
        case "matched":
          startPeerConnection(msg.polite);
          break;
        case "signal":
          void handleIncomingSignal(msg.payload);
          break;
        case "peer_left":
          handlePeerDisconnected();
          break;
      }
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      if (unmountedRef.current || suppressReconnectRef.current) return;
      if (phaseRef.current === "waiting") {
        pendingJoinRef.current = true;
      }
      setPoolReachable(false);
      const delay = Math.min(8000, 600 * 1.6 ** reconnectAttemptRef.current++);
      reconnectTimerRef.current = window.setTimeout(() => {
        ensureSignalingConnected();
      }, delay);
    };

    ws.onerror = () => {
      ws.close();
    };
  }, [handleIncomingSignal, handlePeerDisconnected, startPeerConnection]);

  ensureSignalingRef.current = ensureSignalingConnected;

  // Warn before accidental refresh or tab close while actively chatting.
  // Teardown lives in `pagehide` so canceling the prompt never kills the live DataChannel.
  useEffect(() => {
    if (phase !== "connected") return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [phase]);

  // Keep Landing strictly WebSocket-free; only register cleanup handlers on mount.
  useEffect(() => {
    unmountedRef.current = false;

    const handlePageHide = () => {
      try {
        if (dcRef.current?.readyState === "open") {
          dcRef.current.close();
        }
        wsRef.current?.close();
      } catch {
        // ignore
      }
    };
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      unmountedRef.current = true;
      window.removeEventListener("pagehide", handlePageHide);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      teardownPeerOnly();
      wsRef.current?.close();
    };
  }, [teardownPeerOnly]);

  const findStranger = useCallback(() => {
    teardownPeerOnly();
    resetRitualsState();
    setTimeline([]);
    setStrangerAtmosphere(null);
    setVerifiedByUser(false);
    setStatusNote(null);
    setPhase("waiting");

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "join", lang: localeRef.current }));
    } else {
      pendingJoinRef.current = true;
      ensureSignalingConnected();
    }
  }, [ensureSignalingConnected, resetRitualsState, teardownPeerOnly]);

  const cancelSearch = useCallback(() => {
    pendingJoinRef.current = false;
    teardownPeerOnly();
    resetRitualsState();
    closeSignalingSocket("leave");
    setTimeline([]);
    setStrangerAtmosphere(null);
    setStatusNote(null);
    setPhase("idle");
  }, [closeSignalingSocket, resetRitualsState, teardownPeerOnly]);

  const burnAndDisconnect = useCallback(() => {
    pendingJoinRef.current = false;
    if (phaseRef.current === "connected") {
      void sendEncrypted({ kind: "bye" });
    }
    window.setTimeout(() => {
      teardownPeerOnly();
      resetRitualsState();
      closeSignalingSocket("leave");
      setTimeline([]);
      setStrangerAtmosphere(null);
      setVerifiedByUser(false);
      setStatusNote(null);
      setTelemetry({
        transport: "transportDirect",
        rttMs: null,
        cipherSuite: CIPHER_SUITE,
        fingerprint: null,
        connectedAt: null,
        encryptedFrames: 0,
        signalingClosed: false,
      });
      setPhase("idle");
    }, 40);
  }, [closeSignalingSocket, resetRitualsState, sendEncrypted, teardownPeerOnly]);

  const nextStranger = useCallback(() => {
    if (phaseRef.current === "connected") {
      void sendEncrypted({ kind: "bye" });
    }
    window.setTimeout(() => {
      teardownPeerOnly();
      resetRitualsState();
      setTimeline([]);
      setStrangerAtmosphere(null);
      setVerifiedByUser(false);
      setStatusNote(null);
      setPhase("waiting");

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "join", lang: localeRef.current }));
      } else {
        pendingJoinRef.current = true;
        ensureSignalingConnected();
      }
    }, 40);
  }, [ensureSignalingConnected, resetRitualsState, sendEncrypted, teardownPeerOnly]);

  const notifyTyping = useCallback(
    (active: boolean) => {
      if (phaseRef.current !== "connected") return;
      const now = Date.now();
      const prev = lastTypingSentRef.current;

      if (localTypingStopRef.current !== null) {
        window.clearTimeout(localTypingStopRef.current);
        localTypingStopRef.current = null;
      }

      if (active) {
        if (!prev.active || now - prev.at > 1800) {
          lastTypingSentRef.current = { active: true, at: now };
          void sendEncrypted({ kind: "typing", active: true });
        }
        localTypingStopRef.current = window.setTimeout(() => {
          lastTypingSentRef.current = { active: false, at: Date.now() };
          void sendEncrypted({ kind: "typing", active: false });
        }, 2500);
      } else if (prev.active) {
        lastTypingSentRef.current = { active: false, at: now };
        void sendEncrypted({ kind: "typing", active: false });
      }
    },
    [sendEncrypted],
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || phaseRef.current !== "connected") return;

      const id =
        typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

      notifyTyping(false);

      const message: ChatMessage = {
        id,
        sender: "me",
        text,
        timestamp: Date.now(),
        delivered: false,
      };
      setTimeline((prev) => {
        const next: TimelineItem[] = [...prev, { kind: "message", ...message }];
        return next.length > MAX_MESSAGES_IN_RAM ? next.slice(-MAX_MESSAGES_IN_RAM) : next;
      });
      if (soundRef.current) chimes.playOutgoing();

      const ok = await sendEncrypted({ kind: "msg", id, text });
      if (!ok) {
        handlePeerDisconnected("statusClosed");
      }
    },
    [handlePeerDisconnected, notifyTyping, sendEncrypted],
  );

  const sendRitual = useCallback(
    async (event: RitualEvent) => {
      if (phaseRef.current !== "connected") return;
      applyRitualEvent(event, "me");
      await sendEncrypted({ kind: "ritual", event });
    },
    [applyRitualEvent, sendEncrypted],
  );

  return {
    phase,
    matchingCount,
    notesWaiting,
    poolReachable,
    turnAvailable,
    timeline,
    strangerTyping,
    strangerAtmosphere,
    telemetry,
    statusNote,
    verifiedByUser,
    canvasStrokes,
    canvasPromptIdx,
    remoteCursor,
    peerCanvasActive,
    musicPattern,
    peerMusicActive,
    ambientScene,
    lastChime,
    setVerifiedByUser,
    findStranger,
    cancelSearch,
    sendMessage,
    sendRitual,
    notifyTyping,
    nextStranger,
    burnAndDisconnect,
  };
}
