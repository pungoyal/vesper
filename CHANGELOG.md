# Changelog

All notable changes to Vesper are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Full internationalization across the top 50 global languages with lazy-loaded per-locale chunks, automatic browser language inference, a searchable in-memory language switcher, localized region/vibe formatting, and full RTL layout support (`ar`, `ur`, `fa`, `he`).
- Soft same-language matchmaking preference (immediate same-language pairing with a 4-second grace window and zero-starvation cross-language fallback) plus same-language preference in the RAM Dead-Drop notes vault.

### Changed
- Enabled browser-only coarse region & 15-minute rounded local time sharing by default (one-tap opt-out on Landing and Dead-Drop).
- Optimized CI, releases, Dockerfile, and Compose strictly for native `linux/arm64` (`ubuntu-26.04-arm` runners, zero QEMU emulation, `init: true`, `nofile: 65536`, `pids: 128`, hardened `/tmp` tmpfs, and `NODE_OPTIONS=--max-old-space-size=384`).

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
