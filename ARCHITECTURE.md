# Vesper Architecture & Protocol Specification

This document specifies Vesper's runtime components, wire formats, cryptographic protocol, and trust boundaries.

## 1. System Overview

Vesper consists of two minimal packages in a single read-only container:

- **`server/`**: Stateless Node.js HTTP + WebSocket rendezvous (`ws` is the sole runtime dependency). Preloads `client/dist` into RAM at startup, serves static assets, pairs strangers in memory, relays opaque WebRTC SDP/ICE frames, and holds the ephemeral RAM-only Dead-Drop note vault. Zero disk writes, zero database, zero IP or payload logging.
- **`client/`**: React + TypeScript SPA with self-hosted Fontsource typography under a strict `Content-Security-Policy` (`default-src 'self'`, `font-src 'self'`). Zero third-party HTTP requests and zero browser storage (`localStorage`, `sessionStorage`, cookies, `IndexedDB`).

## 2. Live P2P Chat Protocol

### 2.1 Lazy Signaling & Drop-Off Lifecycle

1. **Idle Landing**: Opens **0** WebSockets. Polls `GET /stats` (`Cache-Control: public, max-age=5`) only while the tab is visible.
2. **Matchmaking**: Clicking **Meet a Stranger** opens `wss://<host>/ws` (guarded by `Origin === Host` check, 64 KB frame cap, per-socket token bucket) and sends `{ "type": "join", "lang": "<bcp47>" }` (inferred from `navigator.languages` or chosen from 50 supported languages).
3. **Perfect Negotiation & Language Preference**: The server pairs same-language waiting sockets immediately and gives cross-language peers a short 4-second grace window before falling back to any waiting stranger so nobody starves, assigning deterministic roles (`{ "type": "matched", "polite": true | false }`). The impolite peer creates `RTCDataChannel("vesper-e2e", { ordered: true })`. SDP descriptions and ICE candidates are relayed opaquely via `{ "type": "signal", "payload": ... }`. Early ICE candidates arriving before `setRemoteDescription` are buffered client-side.
4. **In-Channel ECDH Handshake**: Once the DTLS-encrypted `RTCDataChannel` opens, **key exchange never touches the signaling server**:
   - Each peer generates an ephemeral, **non-extractable** `ECDH` (`P-256`) keypair and a 16-byte random salt, sending `{ "t": "key", "payload": { "pub": "<b64 65B raw>", "salt": "<b64 16B>" } }`.
   - Both peers sort `(pubA, pubB)` lexicographically into `(firstPub, secondPub)` with matching salt order `combinedSalt = firstSalt || secondSalt`.
   - Shared 256-bit ECDH secret is fed into `HKDF-SHA256(salt=combinedSalt, info="vesper-e2e-v1")` to derive a non-extractable 256-bit `AES-GCM` session key, then raw shared secret bytes are immediately zeroed (`fill(0)`).
   - **Short Authentication String (SAS)**: `SHA-256(firstPub || secondPub || combinedSalt)` yields 4 distinct emojis from a 64-symbol nocturnal alphabet plus 8 uppercase hex characters (`XXXX-XXXX`). Any active signaling MITM produces a different SAS on the two screens.
   - Each peer sends an encrypted `{ "kind": "hello", "atmosphere"?: ... }` frame. Only after decrypting and authenticating the peer's `hello` does the UI transition to `connected`.
5. **Signaling Drop-Off**: Immediately on entering `connected`, both browsers send `{ "type": "handoff" }` and close `/ws` (`1000`). The server silently deletes the pair without firing `peer_left`, so the signaling server cannot observe messages, typing, or conversation duration.

### 2.2 Encrypted Wire Frame & 256-Byte Padding

Every application packet (`hello`, `msg`, `ack`, `typing`, `bye`) is encoded as:

```text
plaintext = [ uint32_be(len) || utf8_json(payload) || random_bytes(pad) ]
            padded to ceil((4 + len) / 256) * 256 bytes
```

It is encrypted with `AES-256-GCM`:
- Fresh 96-bit random IV (`crypto.getRandomValues(new Uint8Array(12))`)
- Additional Authenticated Data (`AAD`): `utf8("vesper-v1:" + seq)` where `seq` is a strictly increasing counter (`1, 2, 3, ...`)
- Receiver enforces strict monotonic `seq > lastRecvSeq` (advancing only after GCM tag verification succeeds), rejecting replays, reordering, and tampering.
- Incoming DataChannel traffic is bounded to 16 KB/frame and 30 frames/s.

## 3. Asynchronous Dead-Drop Notes Protocol (`server/src/notes.ts`)

Because an asynchronous note must persist briefly until an unknown future stranger arrives, it uses a RAM-only burn-after-reading vault rather than P2P:

- **Per-boot vault key**: On startup, the server generates an ephemeral 256-bit random `AES-256-GCM` key and 16-byte HMAC deduplication salt in RAM (never written to disk or environment).
- **Atomic Exchange (`POST /api/notes/exchange`)**: Pops and decrypts **one random existing unread note FIRST** (zeroizing its buffers), then encrypts and inserts the caller's note (1–600 chars, optional coarse atmosphere). This prevents self-delivery mathematically without cookies, accounts, or IP tracking.
- **Anti-Correlation & Expiry**: Exact timestamps are never returned (only coarse age buckets). Notes auto-expire after 24 hours, the vault caps at 2,000 entries (~2 MB RAM), and identical spam is blocked for 10 minutes via salted HMAC hashes.

## 4. Security Boundaries & Hardening

- **Container**: Native `linux/arm64` (built & tested on `ubuntu-26.04-arm`), non-root `node` user, `init: true`, `read_only: true`, hardened `noexec,nosuid,nodev` `/tmp` tmpfs, `cap_drop: [ALL]`, `no-new-privileges:true`, `pids: 128`, `nofile: 65536`, zero volumes.
- **Origin & Method Controls**: `Origin === Host` enforced on `/ws` upgrades and `POST /api/notes/*`. Non-`GET`/`HEAD` requests to read routes return `405`.
- **Optional `/admin` Observability**: Returns `404` when `ADMIN_TOKEN` is unset. When set, validates `Authorization: Bearer <token>` via `crypto.timingSafeEqual` on SHA-256 digests with a 10-failure/60s lockout (`429`), exposing only 60-minute rolling RAM aggregate counters (zero PII).
- **Direct WebRTC IP Visibility**: Direct ICE exposes public IPs to the matched peer. Deployments may run the [coturn stack](deploy/coturn/README.md) and set `TURN_URL` (comma-separated) and `TURN_STATIC_AUTH_SECRET` to enable relay fallback and an opt-in *TURN IP relay* mode (`iceTransportPolicy: "relay"`). Relay mode fails closed: if no relay is usable, the match fails instead of connecting directly.
- **Short-Lived TURN Credentials**: `/ice` mints a coturn REST credential per request (`<expiry>:<random-id>` signed with `HMAC-SHA1`, 2-hour TTL, no user ID or IP) behind a global rate limit. Browsers refetch it hourly before joining or while queued. The shared secret never leaves the server, and the server refuses to start on a partial or malformed TURN config.
