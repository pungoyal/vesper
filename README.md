# Vesper

[![CI](https://github.com/pungoyal/vesper/actions/workflows/ci.yml/badge.svg)](https://github.com/pungoyal/vesper/actions/workflows/ci.yml)
[![CodeQL](https://github.com/pungoyal/vesper/actions/workflows/codeql.yml/badge.svg)](https://github.com/pungoyal/vesper/actions/workflows/codeql.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/pungoyal/vesper/badge)](https://scorecard.dev/viewer/?uri=github.com/pungoyal/vesper)
[![License: MIT](https://img.shields.io/badge/License-MIT-E6A960.svg)](LICENSE)

Completely private, end-to-end encrypted, peer-to-peer text chat matching two strangers — paired with RAM-only, burn-after-reading anonymous notes.

**Project site & documentation:** [pungoyal.github.io/vesper](https://pungoyal.github.io/vesper/)

## Privacy & Cryptographic Architecture

- **Direct WebRTC P2P + Signaling Drop-Off**: Idle Landing tabs open **zero** WebSockets. On match start, a minimal stateless zero-log WebSocket server pairs two sockets in RAM and relays opaque SDP/ICE offers. The instant the encrypted `RTCDataChannel` opens, both browsers send `handoff` and disconnect from `/ws` — the server cannot observe messages, typing, or conversation duration.
- **Double End-to-End Encryption & 256-Byte Padding**: Inside WebRTC DTLS, both peers generate non-extractable **ECDH P-256** keypairs directly over the DataChannel, derive a 256-bit **AES-256-GCM** key via **HKDF-SHA256**, pad every frame into fixed 256-byte buckets to mask message lengths, and bind every packet to a random 96-bit IV + monotonic sequence AAD (replay & tamper protection).
- **Visual MITM Verification (SAS)**: Both browsers derive an identical 4-emoji + 8-hex Short Authentication String from the canonical handshake transcript so strangers can verify zero interception.
- **Burn-After-Reading Anonymous Notes ("Leave a Message")**: Asynchronous stranger notes are encrypted in server RAM under an ephemeral per-boot **AES-256-GCM** key. Atomic `POST /api/notes/exchange` pops and burns an earlier stranger's note *before* sealing yours, making self-delivery impossible with zero cookies or IPs. Unread notes auto-expire after 24h or restart.
- **50 Global Languages + Full RTL & Language-Preferred Matching**: Automatically infers the user's language from `navigator.languages` (top 50 global languages, lazy-loaded per locale with full RTL layout for Arabic, Urdu, Persian, and Hebrew), lets users switch anytime via a searchable picker in RAM, and gives matchmaking & Dead-Drop notes a soft preference for same-language strangers with automatic zero-starvation fallback.
- **Zero Persistence & Zero Third-Party Requests**: Self-hosted Fontsource typography under a strict `Content-Security-Policy` (`font-src 'self'`). Pure text-only — no accounts, cookies, `localStorage`, `sessionStorage`, `IndexedDB`, analytics, camera, or microphone. Optional coarse region & 15m-rounded local time sharing is derived strictly in-browser without IP lookup and can be toggled off anytime.
- **Honest IP Note & Optional TURN Relay**: Direct WebRTC ICE exposes your public IP to the matched peer. Use a VPN or run the optional [coturn relay](deploy/coturn/README.md) (`TURN_URL` + `TURN_STATIC_AUTH_SECRET`) to enable relay fallback and an opt-in *"Hide IP via TURN relay"* mode.

## Local Development

```bash
pnpm install
pnpm dev
```

- Client dev server: `http://localhost:5173` (proxies `/ws`, `/stats`, `/ice`, `/api/*` to the server)
- Signaling server: `http://localhost:8787`

Open two browser tabs at `http://localhost:5173` to test a live E2E WebRTC P2P session and burn-after-reading Dead-Drop notes.

## Docker & OCI Deployment

Vesper builds a hardened, read-only, non-root `linux/arm64` container serving RAM-cached static assets, `/ws`, and `/api/notes/*` on port `8787`, joining the shared `edge` Docker network behind Caddy (`vesper:8787`).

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
3. Route a hostname to `vesper:8787` in `pungoyal/edge` (`sites/vesper.caddy`) using `import hardened-app-policy 1MB`.
4. *(Optional)* Set secret `ADMIN_TOKEN` (`openssl rand -hex 32`) in `oracle-cloud` to enable the read-only, RAM-only `/admin` observability dashboard (returns `404` when unset; tracks only 60-minute aggregate counters with zero PII).
5. *(Optional)* Follow [deploy/coturn/README.md](deploy/coturn/README.md) to run a TURN relay and offer *"Hide IP via TURN relay"*.

## Testing

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
```

## Community & Security

- **Architecture & Protocol Spec**: See [ARCHITECTURE.md](ARCHITECTURE.md)
- **Contributing**: See [CONTRIBUTING.md](CONTRIBUTING.md)
- **Security & Threat Model**: See [SECURITY.md](SECURITY.md) — please report vulnerabilities privately via [GitHub Security Advisories](https://github.com/pungoyal/vesper/security/advisories/new)
- **Code of Conduct**: See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)
- **Changelog**: See [CHANGELOG.md](CHANGELOG.md)
- **License**: [MIT](LICENSE)
