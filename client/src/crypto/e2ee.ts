/**
 * Application-layer End-to-End Encryption over WebRTC DataChannels.
 *
 * Protocol:
 *  - Ephemeral ECDH (P-256) keypair per session (private key non-extractable).
 *  - Ephemeral 16-byte random salt per peer.
 *  - Canonical transcript ordering by raw public key bytes ensures identical
 *    HKDF-SHA256 derivation and Short Authentication String (SAS) on both peers.
 *  - AES-256-GCM with fresh 96-bit random IV per message + AAD bound to monotonic
 *    sequence numbers to prevent tampering, reordering, and replay attacks.
 */

// 64 unique, crisp nocturnal emojis for unambiguous visual comparison.
export const VERIFICATION_ALPHABET = [
  "🌙",
  "🔑",
  "🌿",
  "🔥",
  "⭐",
  "🌊",
  "🕯️",
  "🦉",
  "💎",
  "🧭",
  "🪶",
  "🍄",
  "🪐",
  "⚓",
  "🐚",
  "❄️",
  "🌲",
  "⚡",
  "🪷",
  "🦊",
  "🌌",
  "🔔",
  "🪨",
  "🦋",
  "☄️",
  "🌾",
  "🗝️",
  "🌋",
  "🌧️",
  "🦢",
  "🍀",
  "🔮",
  "⛵",
  "🌻",
  "🪁",
  "🧊",
  "🦚",
  "🌒",
  "🪵",
  "🧲",
  "🪻",
  "🕊️",
  "🌠",
  "🏮",
  "🫐",
  "🏜️",
  "🦔",
  "🌵",
  "🪸",
  "🎻",
  "🧩",
  "🪙",
  "🍁",
  "🦎",
  "🔭",
  "🫖",
  "🧶",
  "✨",
  "🫧",
  "🏔️",
  "🐝",
  "🐬",
  "🦅",
  "🌺",
] as const;

export interface SafetyFingerprint {
  emojis: [string, string, string, string];
  hex: string; // e.g. "4F8A-9C2E"
}

export interface KeyExchangePayload {
  pub: string; // base64 raw 65-byte P-256 uncompressed public key
  salt: string; // base64 16-byte random salt
}

export interface EncryptedFrame {
  seq: number;
  iv: string; // base64 12-byte GCM IV
  ct: string; // base64 ciphertext + 16-byte auth tag
}

const INFO_LABEL = new TextEncoder().encode("vesper-e2e-v1");
const PADDING_BUCKET_BYTES = 256;
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

/**
 * Pads plaintext into fixed 256-byte buckets with cryptographically random fill
 * (`[uint32_be length][payload][random pad]`) so ciphertext size never leaks
 * exact message length or distinguishes typing/ack frames from short texts.
 */
function padPlaintext(payload: Uint8Array): Uint8Array {
  const minSize = 4 + payload.length;
  const paddedLength = Math.ceil(minSize / PADDING_BUCKET_BYTES) * PADDING_BUCKET_BYTES;
  const out = new Uint8Array(paddedLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, payload.length, false);
  out.set(payload, 4);
  if (paddedLength > minSize) {
    globalThis.crypto.getRandomValues(out.subarray(minSize));
  }
  return out;
}

function unpadPlaintext(padded: Uint8Array): Uint8Array {
  if (padded.length < 4 || padded.length % PADDING_BUCKET_BYTES !== 0) {
    throw new Error("Invalid padded frame length");
  }
  const view = new DataView(padded.buffer, padded.byteOffset, padded.byteLength);
  const payloadLength = view.getUint32(0, false);
  if (4 + payloadLength > padded.length) {
    throw new Error("Corrupted plaintext length prefix");
  }
  return padded.subarray(4, 4 + payloadLength);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = a[i]! - b[i]!;
    if (diff !== 0) return diff;
  }
  return a.length - b.length;
}

function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export class E2ESession {
  private keyPair: CryptoKeyPair | null = null;
  private localRawPub: Uint8Array | null = null;
  private localSalt: Uint8Array | null = null;
  private aesKey: CryptoKey | null = null;
  private sas: SafetyFingerprint | null = null;
  private sendSeq = 0;
  private lastRecvSeq = 0;
  private destroyed = false;

  async init(): Promise<KeyExchangePayload> {
    if (this.destroyed) {
      throw new Error("E2ESession has been destroyed");
    }

    const subtle = globalThis.crypto.subtle;
    this.keyPair = await subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      false, // private key is non-extractable
      ["deriveBits"],
    );

    const rawPubBuf = await subtle.exportKey("raw", this.keyPair.publicKey);
    this.localRawPub = new Uint8Array(rawPubBuf);
    this.localSalt = globalThis.crypto.getRandomValues(new Uint8Array(16));

    return {
      pub: bytesToBase64(this.localRawPub),
      salt: bytesToBase64(this.localSalt),
    };
  }

  async deriveSharedSession(peer: KeyExchangePayload): Promise<SafetyFingerprint> {
    if (this.destroyed || !this.keyPair || !this.localRawPub || !this.localSalt) {
      throw new Error("E2ESession is not initialized");
    }

    const peerRawPub = base64ToBytes(peer.pub);
    const peerSalt = base64ToBytes(peer.salt);

    if (peerRawPub.length !== 65 || peerRawPub[0] !== 0x04) {
      throw new Error("Invalid peer P-256 public key");
    }
    if (peerSalt.length !== 16) {
      throw new Error("Invalid peer salt length");
    }

    const subtle = globalThis.crypto.subtle;
    const peerPublicKey = await subtle.importKey(
      "raw",
      toArrayBuffer(peerRawPub),
      { name: "ECDH", namedCurve: "P-256" },
      false,
      [],
    );

    const sharedBits = await subtle.deriveBits(
      { name: "ECDH", public: peerPublicKey },
      this.keyPair.privateKey,
      256,
    );

    // Canonical ordering so Alice and Bob compute the identical HKDF salt & SAS.
    const localFirst = compareBytes(this.localRawPub, peerRawPub) <= 0;
    const firstPub = localFirst ? this.localRawPub : peerRawPub;
    const secondPub = localFirst ? peerRawPub : this.localRawPub;
    const combinedSalt = localFirst
      ? concatBytes(this.localSalt, peerSalt)
      : concatBytes(peerSalt, this.localSalt);

    const hkdfKey = await subtle.importKey("raw", sharedBits, "HKDF", false, ["deriveKey"]);
    this.aesKey = await subtle.deriveKey(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: toArrayBuffer(combinedSalt),
        info: toArrayBuffer(INFO_LABEL),
      },
      hkdfKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );

    // Zeroize raw shared secret bytes immediately after import
    new Uint8Array(sharedBits).fill(0);

    // Derive Short Authentication String (SAS) from canonical transcript
    const transcript = concatBytes(firstPub, secondPub, combinedSalt);
    const digest = new Uint8Array(await subtle.digest("SHA-256", toArrayBuffer(transcript)));
    transcript.fill(0);

    // Pick 4 distinct emojis from our 64-symbol alphabet
    const used = new Set<number>();
    const chosen: string[] = [];
    let cursor = 0;
    while (chosen.length < 4 && cursor < digest.length) {
      const idx = digest[cursor]! & 0x3f;
      cursor++;
      if (!used.has(idx)) {
        used.add(idx);
        chosen.push(VERIFICATION_ALPHABET[idx]!);
      }
    }
    while (chosen.length < 4) {
      chosen.push(VERIFICATION_ALPHABET[chosen.length]!);
    }

    const hexPart1 = Array.from(digest.slice(8, 10))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    const hexPart2 = Array.from(digest.slice(10, 12))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();

    this.sas = {
      emojis: [chosen[0]!, chosen[1]!, chosen[2]!, chosen[3]!],
      hex: `${hexPart1}-${hexPart2}`,
    };

    return this.sas;
  }

  get fingerprint(): SafetyFingerprint | null {
    return this.sas;
  }

  get isReady(): boolean {
    return !this.destroyed && this.aesKey !== null;
  }

  async encryptJSON(payload: unknown): Promise<EncryptedFrame> {
    if (!this.aesKey || this.destroyed) {
      throw new Error("Cannot encrypt before session key is derived");
    }

    const seq = ++this.sendSeq;
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const rawPlaintext = textEncoder.encode(JSON.stringify(payload));
    const paddedPlaintext = padPlaintext(rawPlaintext);
    rawPlaintext.fill(0);
    const aad = textEncoder.encode(`vesper-v1:${seq}`);

    const ciphertext = await globalThis.crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(aad),
      },
      this.aesKey,
      toArrayBuffer(paddedPlaintext),
    );

    paddedPlaintext.fill(0);

    return {
      seq,
      iv: bytesToBase64(iv),
      ct: bytesToBase64(new Uint8Array(ciphertext)),
    };
  }

  async decryptJSON<T = unknown>(frame: EncryptedFrame): Promise<T> {
    if (!this.aesKey || this.destroyed) {
      throw new Error("Cannot decrypt before session key is derived");
    }
    if (!Number.isInteger(frame.seq) || frame.seq <= this.lastRecvSeq) {
      throw new Error("Replay or out-of-order frame rejected");
    }

    const iv = base64ToBytes(frame.iv);
    if (iv.length !== 12) {
      throw new Error("Invalid GCM IV length");
    }
    const ct = base64ToBytes(frame.ct);
    const aad = textEncoder.encode(`vesper-v1:${frame.seq}`);

    const plaintextBuf = await globalThis.crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: toArrayBuffer(iv),
        additionalData: toArrayBuffer(aad),
      },
      this.aesKey,
      toArrayBuffer(ct),
    );

    // Advance replay watermark only after GCM tag verification succeeds
    this.lastRecvSeq = frame.seq;

    const paddedBytes = new Uint8Array(plaintextBuf);
    const unpadded = unpadPlaintext(paddedBytes);
    const decoded = textDecoder.decode(unpadded);
    paddedBytes.fill(0);

    return JSON.parse(decoded) as T;
  }

  destroy(): void {
    this.destroyed = true;
    this.localRawPub?.fill(0);
    this.localSalt?.fill(0);
    this.localRawPub = null;
    this.localSalt = null;
    this.keyPair = null;
    this.aesKey = null;
    this.sas = null;
    this.sendSeq = 0;
    this.lastRecvSeq = 0;
  }
}
