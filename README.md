# Vesper

A completely private, end-to-end encrypted, peer-to-peer text chat application that matches two strangers with a single click.

## Privacy & Cryptographic Architecture

- **Direct WebRTC P2P**: A minimal, stateless, zero-log WebSocket signaling server only pairs two sockets in RAM and relays opaque SDP/ICE offers. Once the `RTCDataChannel` opens, all messages, typing indicators, and delivery receipts travel directly browser-to-browser.
- **Double End-to-End Encryption**: On top of WebRTC DTLS transport encryption, both peers generate fresh, non-extractable **ECDH P-256** keypairs directly inside the DataChannel, derive a 256-bit **AES-256-GCM** session key via **HKDF-SHA256**, and bind each message to a random 96-bit IV + monotonic sequence number AAD (replay & tamper protection).
- **Short Authentication String (SAS)**: Both browsers derive an identical 4-emoji + 8-hex safety code from the canonical handshake transcript so strangers can visually verify zero interception.
- **Zero Persistence & Zero Media Permissions**: Pure text-only. No accounts, cookies, localStorage, IndexedDB, analytics, camera, or microphone. Keys and messages exist exclusively in volatile RAM and are wiped on exit or Next Stranger.

## Development

```bash
pnpm install
pnpm dev
```

- Client dev server: `http://localhost:5173` (proxies `/ws` to signaling server)
- Signaling server: `ws://localhost:8787/ws`

Open two browser tabs at `http://localhost:5173` and click **Meet a Stranger** in both to establish a live local E2E WebRTC P2P session.

## Docker & OCI Deployment

Vesper builds a hardened, read-only, non-root `linux/arm64` container serving both the static client and `/ws` signaling endpoint on port `8787`, joining the shared `edge` Docker network behind Caddy (`vesper:8787`).

### Local Container Test

```bash
docker build -t vesper:dev .
docker network create edge 2>/dev/null || true
cp .env.example .env
docker compose up -d --wait
```

`compose.override.yaml` binds `127.0.0.1:8787:8787` locally while `compose.yaml` keeps host ports closed in production.

### OCI Server Setup

1. Create the deploy directory on the OCI host:
   ```sh
   sudo install -d -o "$USER" /opt/vesper
   ```
2. Configure the `oracle-cloud` GitHub environment:
   ```sh
   gh api -X PUT "repos/pungoyal/vesper/environments/oracle-cloud"
   gh variable set SSH_HOST --env oracle-cloud --body <SERVER_IP>
   gh variable set SSH_USER --env oracle-cloud --body <DEPLOY_USER>
   gh variable set SSH_KNOWN_HOSTS --env oracle-cloud --body "$(ssh-keyscan -t ed25519 <SERVER_IP> 2>/dev/null)"
   gh variable set DOCKER_NETWORK --env oracle-cloud --body edge
   gh secret set SSH_PRIVATE_KEY --env oracle-cloud < deploy_key
   ```
3. Route a hostname to `vesper:8787` in `pungoyal/edge` (`sites/vesper.caddy`). Caddy proxies WebSockets (`/ws`) automatically.

## Tests

```bash
pnpm typecheck
pnpm test
pnpm build
```
