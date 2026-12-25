# Security Policy

## Reporting a Vulnerability

Please **do not** open a public issue for security or privacy vulnerabilities. Report them privately through [GitHub's private vulnerability reporting form](https://github.com/pungoyal/vesper/security/advisories/new). You should receive an initial response within 7 days.

High-value reports demonstrate a concrete privacy or security break — for example:
- A way for the signaling server or a passive observer to read or forge live P2P messages without changing the Short Authentication String (SAS).
- A third-party network request, browser storage write (`localStorage`, `sessionStorage`, cookies, `IndexedDB`), or IP/payload log leak.
- A Cross-Site WebSocket Hijacking (CSWSH), CSRF, XSS, CSP bypass, or `/admin` authentication bypass.
- A memory leak, self-delivery flaw, or burn-after-reading bypass in the Dead-Drop vault.

## Supported Versions

Only the latest commit on `main` and the latest tagged release receive security updates.

## Threat Model: What Vesper Protects & Does Not Protect

### Protected
- **Message confidentiality & integrity in live chat**: Double-encrypted via WebRTC DTLS + ephemeral in-channel `ECDH P-256` → `HKDF-SHA256` → `AES-256-GCM` with 256-byte bucket padding, random 96-bit IVs, monotonic sequence AAD replay guards, and a 4-emoji + 8-hex SAS fingerprint.
- **Signaling metadata minimization**: Idle landing tabs open zero WebSockets, and active chats send `handoff` and close `/ws` the instant P2P connects so the signaling server cannot observe messages, typing, or conversation duration.
- **Zero persistence & zero third-party calls**: Self-hosted fonts, strict `Content-Security-Policy`, `read_only: true` container with zero volumes, and zero browser storage writes.
- **Async Dead-Drop notes**: Encrypted in server RAM with an ephemeral per-boot `AES-256-GCM` key, atomically burned on first read, zeroized on read/expiry/shutdown, and auto-expired after 24 hours.

### Not Protected (Explicit Trade-Offs)
- **Peer IP visibility in direct WebRTC**: Direct browser-to-browser ICE exposes your public IP address to the matched stranger's browser. Users needing IP-level anonymity from their peer must use a VPN or a deployment that runs a [TURN relay](deploy/coturn/README.md) with *"Hide IP via TURN relay"* switched on. The relay operator can still see both IP addresses, but not message contents.
- **Compromised server serving malicious JavaScript**: Like any web application, a compromised host can alter the client bundle served to browsers. Verifying open-source builds, signed container images, and SLSA provenance mitigates supply-chain tampering.
- **Async Dead-Drop server trust**: Because the future reader is not online yet when a note is dropped, the server briefly holds the RAM-encrypted note until one stranger draws it (or 24h / restart).
- **Reverse-proxy access logs**: Vesper itself logs zero IPs or requests; operators should also disable or scrub access logs on their reverse proxy (e.g., Caddy/Nginx).
