import { useCallback, useEffect, useRef, useState } from "react";
import { E2ESession, type KeyExchangePayload } from "../crypto/e2ee";
import { chimes } from "../audio/chimes";
import type {
  ChatMessage,
  ConnectionTelemetry,
  DataChannelWireFrame,
  DecryptedPayload,
  SessionPhase,
  SignalingInbound,
  WebRTCSignalPayload,
} from "./protocol";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

const CIPHER_SUITE = "ECDH P-256 · HKDF-SHA256 · AES-256-GCM over DTLS";
const NEGOTIATION_TIMEOUT_MS = 18_000;

function getSignalingUrl(): string {
  const custom = import.meta.env.VITE_SIGNALING_URL as string | undefined;
  if (custom) return custom;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws`;
}

export interface UseVesperSessionResult {
  phase: SessionPhase;
  onlineCount: number;
  signalingReady: boolean;
  messages: ChatMessage[];
  strangerTyping: boolean;
  telemetry: ConnectionTelemetry;
  statusNote: string | null;
  verifiedByUser: boolean;
  setVerifiedByUser: (v: boolean) => void;
  findStranger: () => void;
  cancelSearch: () => void;
  sendMessage: (text: string) => Promise<void>;
  notifyTyping: (active: boolean) => void;
  nextStranger: () => void;
  burnAndDisconnect: () => void;
}

export function useVesperSession(soundEnabled: boolean): UseVesperSessionResult {
  const [phase, setPhase] = useState<SessionPhase>("idle");
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [signalingReady, setSignalingReady] = useState<boolean>(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [strangerTyping, setStrangerTyping] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [verifiedByUser, setVerifiedByUser] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<ConnectionTelemetry>({
    transport: "Direct WebRTC P2P",
    rttMs: null,
    cipherSuite: CIPHER_SUITE,
    fingerprint: null,
    connectedAt: null,
    encryptedFrames: 0,
  });

  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  const phaseRef = useRef<SessionPhase>(phase);
  phaseRef.current = phase;

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pendingJoinRef = useRef<boolean>(false);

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
  const queuedEncFramesRef = useRef<Array<Extract<DataChannelWireFrame, { t: "enc" }>["frame"]>>([]);
  const watchdogRef = useRef<number | null>(null);
  const statsTimerRef = useRef<number | null>(null);
  const remoteTypingTimeoutRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef<{ active: boolean; at: number }>({ active: false, at: 0 });
  const localTypingStopRef = useRef<number | null>(null);

  const sendSignalWs = useCallback((data: unknown) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  }, []);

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
    lastTypingSentRef.current = { active: false, at: 0 };
    setStrangerTyping(false);
  }, [clearTimers]);

  const sendEncrypted = useCallback(async (payload: DecryptedPayload): Promise<boolean> => {
    const dc = dcRef.current;
    const e2e = e2eRef.current;
    if (!dc || dc.readyState !== "open" || !e2e || !e2e.isReady) {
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

  const handlePeerDisconnected = useCallback(
    (reason?: string) => {
      const current = phaseRef.current;
      if (current === "idle" || current === "disconnected") return;

      teardownPeerOnly();

      if (current === "connected") {
        if (soundRef.current) chimes.playDisconnected();
        setStatusNote(reason ?? "Stranger disconnected · Ephemeral keys destroyed");
        setPhase("disconnected");
      } else {
        // Peer left during handshake/negotiation — smoothly re-queue for another stranger!
        setStatusNote("Connection interrupted — finding another stranger…");
        setPhase("waiting");
        sendSignalWs({ type: "join" });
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
          if (r.type === "candidate-pair" && (r.selected === true || r.nominated === true) && r.state === "succeeded") {
            activePair = r;
          }
        });

        if (activePair) {
          const pair = activePair as Record<string, unknown>;
          const localCand = candidates.get(String(pair.localCandidateId));
          const candType = typeof localCand?.candidateType === "string" ? localCand.candidateType : "host";
          const transport =
            candType === "relay"
              ? "WebRTC TURN Relay (E2E)"
              : candType === "srflx" || candType === "prflx"
                ? "Direct WebRTC P2P (NAT)"
                : "Direct WebRTC P2P";
          const rttSec = typeof pair.currentRoundTripTime === "number" ? pair.currentRoundTripTime : null;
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
        setTelemetry({
          transport: "Direct WebRTC P2P",
          rttMs: null,
          cipherSuite: CIPHER_SUITE,
          fingerprint: fp,
          connectedAt: Date.now(),
          encryptedFrames: 1,
        });
        setStatusNote(null);
        setPhase("connected");
        if (soundRef.current) chimes.playMatched();
        pollStats(pc, sid);
      };

      const processEncryptedFrame = async (
        frame: Extract<DataChannelWireFrame, { t: "enc" }>["frame"],
      ) => {
        const e2e = e2eRef.current;
        if (!e2e || !e2e.isReady || sessionIdRef.current !== sid) return;
        try {
          const payload = await e2e.decryptJSON<DecryptedPayload>(frame);
          if (sessionIdRef.current !== sid) return;
          setTelemetry((prev) => ({ ...prev, encryptedFrames: prev.encryptedFrames + 1 }));

          switch (payload.kind) {
            case "hello":
              remoteHelloReceivedRef.current = true;
              completeIfReady();
              break;

            case "msg": {
              setStrangerTyping(false);
              if (remoteTypingTimeoutRef.current !== null) {
                window.clearTimeout(remoteTypingTimeoutRef.current);
                remoteTypingTimeoutRef.current = null;
              }
              const incoming: ChatMessage = {
                id: payload.id,
                sender: "stranger",
                text: payload.text,
                timestamp: Date.now(),
              };
              setMessages((prev) => [...prev, incoming]);
              if (soundRef.current) chimes.playIncoming();
              void sendEncrypted({ kind: "ack", id: payload.id });
              break;
            }

            case "ack":
              setMessages((prev) =>
                prev.map((m) => (m.id === payload.id ? { ...m, delivered: true } : m)),
              );
              break;

            case "typing":
              setStrangerTyping(payload.active);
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
              handlePeerDisconnected("Stranger left the conversation · Ephemeral keys destroyed");
              break;
          }
        } catch {
          // Drop any frame that fails GCM auth or replay checks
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
          await sendEncrypted({ kind: "hello" });

          // Flush any encrypted frames that arrived while ECDH derivation was in flight
          const bufferedEnc = queuedEncFramesRef.current.splice(0);
          for (const frame of bufferedEnc) {
            await processEncryptedFrame(frame);
          }

          completeIfReady();
        } catch {
          handlePeerDisconnected("Cryptographic handshake failed");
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
          // Assign ref only after init() succeeds so onmessage buffers early keys safely
          e2eRef.current = e2e;

          const keyFrame: DataChannelWireFrame = { t: "key", payload: localKey };
          dc.send(JSON.stringify(keyFrame));

          // If peer's key frame arrived before our keypair finished initializing, process it now.
          if (queuedPeerKeyRef.current) {
            const buffered = queuedPeerKeyRef.current;
            queuedPeerKeyRef.current = null;
            await processPeerKey(buffered);
          }
        } catch {
          handlePeerDisconnected("Failed to initialize encryption");
        }
      };

      dc.onmessage = async (event) => {
        if (sessionIdRef.current !== sid) return;
        if (typeof event.data !== "string") return;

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
          if (!e2e || !e2e.isReady) {
            queuedEncFramesRef.current.push(wire.frame);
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
    [handlePeerDisconnected, pollStats, sendEncrypted],
  );

  const startPeerConnection = useCallback(
    (polite: boolean) => {
      teardownPeerOnly();
      const sid = sessionIdRef.current;
      politeRef.current = polite;
      setMessages([]);
      setVerifiedByUser(false);
      setStatusNote(null);
      setPhase("connecting");

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcRef.current = pc;

      watchdogRef.current = window.setTimeout(() => {
        if (sessionIdRef.current !== sid) return;
        if (phaseRef.current === "connecting" || phaseRef.current === "handshaking") {
          handlePeerDisconnected("Direct P2P tunnel timed out — retrying with another stranger…");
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
    [attachDataChannel, handlePeerDisconnected, sendSignalWs, teardownPeerOnly],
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

          // Flush any ICE candidates that arrived before remote description was set.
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

  // Persistent, auto-reconnecting signaling socket
  useEffect(() => {
    let closedByEffect = false;
    let attempt = 0;

    const connect = () => {
      if (closedByEffect) return;
      const ws = new WebSocket(getSignalingUrl());
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setSignalingReady(true);
        if (pendingJoinRef.current) {
          pendingJoinRef.current = false;
          ws.send(JSON.stringify({ type: "join" }));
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
          case "stats":
            setOnlineCount(Math.max(1, msg.online));
            break;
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
            // Only act on signaling peer_left if P2P hasn't fully closed yet
            handlePeerDisconnected();
            break;
        }
      };

      ws.onclose = () => {
        setSignalingReady(false);
        if (closedByEffect) return;
        const delay = Math.min(8000, 600 * Math.pow(1.6, attempt++));
        reconnectTimerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    };

    connect();

    const handleBeforeUnload = () => {
      try {
        if (dcRef.current?.readyState === "open") {
          dcRef.current.close();
        }
        wsRef.current?.close();
      } catch {
        // ignore
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      closedByEffect = true;
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      teardownPeerOnly();
      wsRef.current?.close();
    };
  }, [handleIncomingSignal, handlePeerDisconnected, startPeerConnection, teardownPeerOnly]);

  const findStranger = useCallback(() => {
    teardownPeerOnly();
    setMessages([]);
    setVerifiedByUser(false);
    setStatusNote(null);
    setPhase("waiting");

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "join" }));
    } else {
      pendingJoinRef.current = true;
    }
  }, [teardownPeerOnly]);

  const cancelSearch = useCallback(() => {
    pendingJoinRef.current = false;
    teardownPeerOnly();
    sendSignalWs({ type: "leave" });
    setMessages([]);
    setStatusNote(null);
    setPhase("idle");
  }, [sendSignalWs, teardownPeerOnly]);

  const burnAndDisconnect = useCallback(() => {
    pendingJoinRef.current = false;
    if (phaseRef.current === "connected") {
      void sendEncrypted({ kind: "bye" });
    }
    // Give the bye frame a brief tick to flush before closing DataChannel
    window.setTimeout(() => {
      teardownPeerOnly();
      sendSignalWs({ type: "leave" });
      setMessages([]);
      setVerifiedByUser(false);
      setStatusNote(null);
      setTelemetry({
        transport: "Direct WebRTC P2P",
        rttMs: null,
        cipherSuite: CIPHER_SUITE,
        fingerprint: null,
        connectedAt: null,
        encryptedFrames: 0,
      });
      setPhase("idle");
    }, 40);
  }, [sendEncrypted, sendSignalWs, teardownPeerOnly]);

  const nextStranger = useCallback(() => {
    if (phaseRef.current === "connected") {
      void sendEncrypted({ kind: "bye" });
    }
    window.setTimeout(() => {
      teardownPeerOnly();
      setMessages([]);
      setVerifiedByUser(false);
      setStatusNote(null);
      setPhase("waiting");
      sendSignalWs({ type: "join" });
    }, 40);
  }, [sendEncrypted, sendSignalWs, teardownPeerOnly]);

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
      setMessages((prev) => [...prev, message]);
      if (soundRef.current) chimes.playOutgoing();

      const ok = await sendEncrypted({ kind: "msg", id, text });
      if (!ok) {
        handlePeerDisconnected("Could not send message — peer connection lost");
      }
    },
    [handlePeerDisconnected, notifyTyping, sendEncrypted],
  );

  return {
    phase,
    onlineCount,
    signalingReady,
    messages,
    strangerTyping,
    telemetry,
    statusNote,
    verifiedByUser,
    setVerifiedByUser,
    findStranger,
    cancelSearch,
    sendMessage,
    notifyTyping,
    nextStranger,
    burnAndDisconnect,
  };
}
