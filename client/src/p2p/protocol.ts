import type { EncryptedFrame, KeyExchangePayload, SafetyFingerprint } from "../crypto/e2ee";
import type { RitualEvent, RitualItem } from "../rituals/types";
import type { StrangerAtmosphere } from "./atmosphere";

export type SessionPhase =
  | "idle"
  | "waiting"
  | "connecting"
  | "handshaking"
  | "connected"
  | "disconnected";

export type SignalingInbound =
  | { type: "waiting" }
  | { type: "matched"; polite: boolean }
  | { type: "signal"; payload: WebRTCSignalPayload }
  | { type: "peer_left" };

export type WebRTCSignalPayload =
  | { description: RTCSessionDescriptionInit }
  | { candidate: RTCIceCandidateInit };

export type DataChannelWireFrame =
  | { t: "key"; payload: KeyExchangePayload }
  | { t: "enc"; frame: EncryptedFrame };

export type DecryptedPayload =
  | { kind: "hello"; atmosphere?: StrangerAtmosphere }
  | { kind: "msg"; id: string; text: string }
  | { kind: "ack"; id: string }
  | { kind: "typing"; active: boolean }
  | { kind: "ritual"; event: RitualEvent }
  | { kind: "bye" };

export interface ChatMessage {
  id: string;
  sender: "me" | "stranger";
  text: string;
  timestamp: number;
  delivered?: boolean;
}

export type TimelineItem = ({ kind: "message" } & ChatMessage) | RitualItem;

export type TransportKey = "transportDirect" | "transportNat" | "transportTurn";

export interface ConnectionTelemetry {
  transport: TransportKey;
  rttMs: number | null;
  cipherSuite: string;
  fingerprint: SafetyFingerprint | null;
  connectedAt: number | null;
  encryptedFrames: number;
  signalingClosed: boolean;
}
