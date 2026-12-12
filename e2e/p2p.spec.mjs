import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { chromium } from "playwright";

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on("error", reject);
  });
}

async function waitForHealth(url) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Server at ${url} did not become healthy`);
}

async function main() {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;

  const adminToken = "e2e-admin-secret-token-0123456789";
  const serverProc = spawn("node", ["server/dist/index.js"], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      BUILD_SHA: "e2e-test",
      ADMIN_TOKEN: adminToken,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const browser = await chromium.launch({ headless: true });

  try {
    await waitForHealth(baseUrl);

    const thirdPartyRequests = [];
    const consoleErrors = [];
    let landingWebSockets = 0;

    const ctxA = await browser.newContext({ timezoneId: "Europe/Berlin" });
    const ctxB = await browser.newContext({ timezoneId: "Asia/Tokyo" });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    for (const page of [pageA, pageB]) {
      page.on("websocket", () => {
        landingWebSockets += 1;
      });
      page.on("request", (req) => {
        const url = req.url();
        if (!url.startsWith(baseUrl) && !url.startsWith("data:") && !url.startsWith("blob:")) {
          thirdPartyRequests.push(url);
        }
      });
      page.on("pageerror", (err) => consoleErrors.push(err.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") consoleErrors.push(msg.text());
      });
    }

    await pageA.goto(baseUrl, { waitUntil: "networkidle" });
    await pageB.goto(baseUrl, { waitUntil: "networkidle" });

    // Idle Landing tabs must open ZERO WebSockets
    assert.equal(
      landingWebSockets,
      0,
      `Expected 0 WebSockets on Landing, saw ${landingWebSockets}`,
    );

    // Confirm privacy-first default: coarse atmosphere toggle is OFF by default
    const atmoSwitchA = pageA.getByRole("switch", { name: /Share coarse region/i });
    assert.equal(await atmoSwitchA.getAttribute("aria-checked"), "false");

    // Opt in on Tab A only, leave Tab B strictly zero-metadata
    await atmoSwitchA.click();
    assert.equal(await atmoSwitchA.getAttribute("aria-checked"), "true");

    // Open Security modal briefly on Tab A and verify visual threat matrix & honest IP disclosure
    await pageA.getByRole("button", { name: "Security" }).click();
    await pageA.getByText("Built to know nothing about you.").waitFor({ state: "visible" });
    await pageA.getByText("Honest IP disclosure:").waitFor({ state: "visible" });
    await pageA.getByRole("button", { name: "Got it" }).click();

    // Test asynchronous "Leave a Message" burn-after-reading dead-drop across Tab A & Tab B
    await pageA.getByRole("button", { name: /Leave a Message/i }).click();
    await pageA
      .getByLabel("Your anonymous note for a stranger")
      .fill("Hope tomorrow treats you kindly.");
    await pageA.getByRole("button", { name: "Seal & Exchange" }).click();
    await pageA.getByText(/Your note is sealed in RAM/).waitFor({ state: "visible" });

    await pageB.getByRole("button", { name: /Leave a Message/i }).click();
    await pageB
      .getByLabel("Your anonymous note for a stranger")
      .fill("Reading this at midnight, thank you.");
    await pageB.getByRole("button", { name: "Seal & Exchange" }).click();
    await pageB.getByText("Hope tomorrow treats you kindly.").waitFor({ state: "visible" });
    await pageB.getByText(/Burned from vault/).waitFor({ state: "visible" });

    // Tab A draws Tab B's note (and never its own)
    await pageA.getByRole("button", { name: /Read a stranger's note/i }).click();
    await pageA.getByText("Reading this at midnight, thank you.").waitFor({ state: "visible" });

    // Return both tabs to Landing; still ZERO WebSockets opened!
    await pageA.getByRole("button", { name: /Back/i }).click();
    await pageB.getByRole("button", { name: /Back/i }).click();
    assert.equal(
      landingWebSockets,
      0,
      `Expected 0 WebSockets after Notes flow, saw ${landingWebSockets}`,
    );

    // Start matching on both tabs
    await pageA.getByRole("button", { name: /Meet a Stranger/i }).click();
    await pageA.getByText("Finding a stranger…").waitFor({ state: "visible" });
    await pageB.getByRole("button", { name: /Meet a Stranger/i }).click();

    // Wait for real WebRTC DataChannel + ECDH P-256 + AES-256-GCM handshake on both tabs
    const composerA = pageA.getByPlaceholder("Write a message…");
    const composerB = pageB.getByPlaceholder("Write a message…");
    await Promise.all([
      composerA.waitFor({ state: "visible", timeout: 15_000 }),
      composerB.waitFor({ state: "visible", timeout: 15_000 }),
    ]);

    // Verify identical 4-emoji + 8-hex SAS fingerprint on both peers
    const pillA =
      (await pageA
        .getByRole("button", { name: "Inspect end-to-end encryption details" })
        .textContent()) ?? "";
    const pillB =
      (await pageB
        .getByRole("button", { name: "Inspect end-to-end encryption details" })
        .textContent()) ?? "";
    const hexRe = /[0-9A-F]{4}-[0-9A-F]{4}/;
    const hexA = pillA.match(hexRe)?.[0];
    const hexB = pillB.match(hexRe)?.[0];
    assert.ok(hexA, `Expected SAS hex in Tab A pill, got: ${pillA}`);
    assert.equal(hexA, hexB, `SAS mismatch: ${pillA} vs ${pillB}`);
    assert.equal(pillA, pillB, `Full SAS pill mismatch: ${pillA} vs ${pillB}`);

    // Tab B should see Tab A's opted-in coarse atmosphere (Germany), while Tab A sees none
    await pageB.getByText(/Stranger · Germany · /).waitFor({ state: "visible" });
    assert.equal(await pageA.getByText(/Stranger · Japan/).count(), 0);

    // Verify typing indicator over encrypted P2P DataChannel
    await composerA.fill("Hello from across the dark.");
    await pageB.getByText("Stranger is typing…").waitFor({ state: "visible", timeout: 5000 });

    // Send encrypted message A -> B and verify receipt + delivered checkmark
    await composerA.press("Enter");
    await pageB
      .getByText("Hello from across the dark.")
      .waitFor({ state: "visible", timeout: 5000 });
    await pageA
      .getByLabel("Delivered and decrypted by stranger")
      .waitFor({ state: "visible", timeout: 5000 });

    // Reply B -> A
    await composerB.fill("Loud and clear. Completely private.");
    await composerB.press("Enter");
    await pageA
      .getByText("Loud and clear. Completely private.")
      .waitFor({ state: "visible", timeout: 5000 });

    // Inspect Cryptographic Inspector on Tab A: verify signaling server dropped off + 0 bytes stored
    await pageA.getByRole("button", { name: "Inspect end-to-end encryption details" }).click();
    await pageA.getByText("Disconnected (Pure P2P)").waitFor({ state: "visible" });
    await pageA.getByText("0 bytes (RAM only)").waitFor({ state: "visible" });
    await pageA.getByRole("button", { name: "Mark code verified" }).click();
    await pageA.getByText("Code matched").waitFor({ state: "visible" });

    // Verify zero cookies / localStorage / sessionStorage written
    const storageCount = await pageA.evaluate(
      () => localStorage.length + sessionStorage.length + document.cookie.length,
    );
    assert.equal(storageCount, 0, "Expected zero browser storage writes");

    // Burn & Disconnect from Tab A -> Tab A returns to Landing, Tab B shows disconnected state
    await pageA.getByRole("button", { name: "Burn & Disconnect" }).click();
    await pageA.getByRole("button", { name: /Meet a Stranger/i }).waitFor({ state: "visible" });
    await pageB
      .getByText(/Stranger left the conversation · Ephemeral keys destroyed/)
      .waitFor({ state: "visible", timeout: 5000 });

    // Verify token-gated /admin dashboard renders live zero-PII metrics with zero storage
    await pageA.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
    await pageA.getByLabel("Admin token").fill(adminToken);
    await pageA.getByRole("button", { name: "Unlock Dashboard" }).click();
    await pageA.getByText("Handshake Success").waitFor({ state: "visible", timeout: 5000 });
    await pageA.getByText("100%").waitFor({ state: "visible" });
    await pageA.getByText("1 P2P handoffs / 1 matches").waitFor({ state: "visible" });
    await pageA.getByText(/2 dropped · 2 read/).waitFor({ state: "visible" });

    const adminStorageCount = await pageA.evaluate(
      () => localStorage.length + sessionStorage.length + document.cookie.length,
    );
    assert.equal(adminStorageCount, 0, "Expected zero browser storage writes on /admin");

    assert.deepEqual(
      thirdPartyRequests,
      [],
      `Unexpected third-party requests: ${thirdPartyRequests}`,
    );
    assert.deepEqual(consoleErrors, [], `Unexpected console errors: ${consoleErrors}`);

    console.log(
      `[e2e] PASS — Verified real 2-tab WebRTC P2P E2E chat (SAS ${hexA}), signaling drop-off, /admin metrics, zero 3rd-party requests, and zero storage.`,
    );
  } finally {
    await browser.close();
    serverProc.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error("[e2e] FAIL:", err);
  process.exit(1);
});
