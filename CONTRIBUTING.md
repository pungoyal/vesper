# Contributing to Vesper

Issues, bug reports, security reviews, and pull requests are welcome. For anything larger than a bug fix, please open an issue first so we can align on design and privacy impact before writing code.

## Non-Negotiable Privacy & Engineering Invariants

Every change must preserve Vesper's core guarantees:
- **Zero third-party requests**: Never load external fonts, scripts, icons, images, or APIs from the client. Strict `Content-Security-Policy` must stay intact.
- **Zero persistence & zero tracking**: Never write chat transcripts, keys, or preferences to `localStorage`, `sessionStorage`, cookies, `IndexedDB`, or server disk. Never log client IPs, headers, or message payloads.
- **Signaling stays minimal**: Keep `/ws` lazy (zero WebSockets on Landing) and drop `/ws` immediately once P2P connects.
- **Pure text-only**: No camera, microphone, or media permission prompts.
- **No hostnames or secrets**: Never commit real domains, server IPs, or credentials; use `.env.example` placeholders.

## Local Development

Requires Node.js >= 20 and `pnpm` (version pinned in `package.json`).

```bash
pnpm install
pnpm dev
```

- Client dev server: `http://localhost:5173` (proxies `/ws`, `/stats`, `/ice`, `/api/*` to the server)
- Signaling server: `http://localhost:8787`

Open two browser tabs to test a live local WebRTC P2P session and Dead-Drop note exchange.

## Verification Before Opening a PR

Run the full check suite locally:

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium # first time only
pnpm test:e2e
```

CI runs `verify`, `browser` (real 2-tab Chromium WebRTC + Dead-Drop + `/admin` E2E), `image` (hardened read-only Docker Compose smoke test), and `CodeQL`.

## Pull Request Style

- Lead every PR description with a `## Goal` section stating what the change achieves.
- Keep diffs focused and minimal; update docs and tests in the same PR as code changes.
- Ensure all CI checks are green before requesting review.

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](LICENSE).
