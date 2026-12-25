# Changelog

All notable changes to Vesper are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Ready-to-run hardened [coturn stack](deploy/coturn/README.md) for the optional TURN relay, with blocked private ranges, quotas, and no IP logging.
- `TURN_URL` accepts several comma-separated `turn:` / `turns:` URLs.

### Changed
- **Breaking for TURN deployments**: `/ice` now mints 2-hour credentials from `TURN_STATIC_AUTH_SECRET`. The static `TURN_USERNAME` / `TURN_CREDENTIAL` settings, which any visitor could read and reuse, are gone.
- The server refuses to start on a partial or malformed TURN config instead of silently hiding relay mode.

### Fixed
- *Hide IP via TURN relay* now fails the match when no relay is usable, instead of connecting directly and exposing the user's IP.
- Tabs left open for hours refetch ICE servers before matching, so relay credentials are never stale.

## [0.2.0] - 2026-12-12

### Added
- Full internationalization across the top 50 global languages with lazy-loaded per-locale chunks, automatic browser language inference, a searchable in-memory language switcher, localized region/vibe formatting, and full RTL layout support (`ar`, `ur`, `fa`, `he`).
- Soft same-language matchmaking preference (immediate same-language pairing with a 4-second grace window and zero-starvation cross-language fallback) plus same-language preference in the RAM Dead-Drop notes vault.
- Desktop + mobile (`375×812`) cross-device Playwright E2E assertions guarding overflow, dialog clipping, and iOS input font-size invariants.

### Changed
- Enabled browser-only coarse region & 15-minute rounded local time sharing by default (one-tap opt-out on Landing and Dead-Drop).
- Hardened mobile (`320px`, `375px`, landscape) and desktop responsiveness across all app screens, `/admin`, and the GitHub Pages showcase.
- Optimized CI, releases, Dockerfile, and Compose strictly for native `linux/arm64` (`ubuntu-26.04-arm` runners, zero QEMU emulation, `init: true`, `nofile: 65536`, `pids: 128`, hardened `/tmp` tmpfs, and `NODE_OPTIONS=--max-old-space-size=384`).
- Upgraded all dependencies, base image (`node:26.15.0-trixie-slim`), and SHA-pinned GitHub Actions to verified latest (`vite@8.4.2`, `vitest@5.1.2`, `typescript@7.0.2`, `lucide-react@1.91.0`, `react@19.3.1`, `@tailwindcss/vite@4.3.5`).

### Fixed
- Replaced regex parsing of the `/api/admin/metrics` `Authorization: Bearer` header with linear prefix matching (resolving CodeQL `js/polynomial-redos`).

## [0.1.0] - 2026-12-12

### Added
- Direct WebRTC P2P text-only stranger chat with Perfect Negotiation and double E2E encryption (`DTLS` + in-channel `ECDH P-256` / `HKDF-SHA256` / `AES-256-GCM` with 256-byte bucket padding, replay protection, and 4-emoji + 8-hex SAS verification).
- Lazy `/ws` connection on match start and automatic signaling drop-off (`handoff`) once P2P connects.
- Asynchronous **Leave a Message** dead-drop vault encrypted in server RAM with a per-boot `AES-256-GCM` key, atomic burn-after-reading exchange preventing self-delivery, 24h TTL, and salted duplicate suppression.
- Optional, opt-in (off by default) coarse browser-only region & 15-minute rounded local time sharing, plus optional `TURN_URL` IP-relay mode.
- Self-hosted Fontsource typography under a strict `Content-Security-Policy` with zero third-party requests and zero browser storage.
- Token-gated, read-only, zero-PII `/admin` observability dashboard backed by 60-minute rolling RAM aggregate counters.
- Hardened read-only multi-arch (`linux/amd64`, `linux/arm64`) OCI image with SBOM & SLSA provenance attestations, Compose setup, Renovate config, Biome lint/format, and 2-tab Playwright WebRTC E2E suite.
- Open-source governance & architecture docs (`LICENSE`, `SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `ARCHITECTURE.md`, issue & PR templates), GitHub Pages showcase (`docs/`), CodeQL, OpenSSF Scorecard, and attested releases.
