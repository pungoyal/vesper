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

async function assertResponsive(page, label, isMobile) {
  const issues = await page.evaluate((mobile) => {
    const found = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (document.documentElement.scrollWidth > vw + 1) {
      found.push(`horizontal overflow (${document.documentElement.scrollWidth} > ${vw})`);
    }
    if (mobile) {
      for (const el of document.querySelectorAll("input, textarea, select")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const size = Number.parseFloat(getComputedStyle(el).fontSize);
        if (size < 16) found.push(`<${el.tagName.toLowerCase()}> fontSize=${size}px (<16px)`);
      }
    }
    for (const el of document.querySelectorAll("[role='dialog'], aside")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.top < -1 || r.left < -1 || r.right > vw + 1 || r.bottom > vh + 1) {
        found.push(
          `clipped dialog (${Math.round(r.top)},${Math.round(r.left)},${Math.round(r.right)},${Math.round(r.bottom)} vs ${vw}x${vh})`,
        );
      }
    }
    for (const hdr of document.querySelectorAll("header nav, header > div")) {
      if (hdr.scrollWidth > hdr.clientWidth + 2) {
        found.push(`header overflow (${hdr.scrollWidth} > ${hdr.clientWidth})`);
      }
    }
    return found;
  }, isMobile);
  assert.deepEqual(issues, [], `Responsive check failed at ${label}: ${issues.join("; ")}`);
}

async function assertBeforeUnloadGuard(page) {
  const [dialogType] = await Promise.all([
    page.waitForEvent("dialog", { timeout: 5000 }).then(async (dialog) => {
      const type = dialog.type();
      await dialog.dismiss();
      return type;
    }),
    page.evaluate(() => window.location.reload()),
  ]);
  assert.equal(dialogType, "beforeunload");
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

    const ctxA = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      locale: "en-US",
      timezoneId: "Europe/Berlin",
    });
    const ctxB = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
      locale: "en-US",
      timezoneId: "Asia/Tokyo",
    });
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
    await assertResponsive(pageA, "desktop:landing", false);
    await assertResponsive(pageB, "mobile:landing", true);

    // Idle Landing tabs must open ZERO WebSockets
    assert.equal(
      landingWebSockets,
      0,
      `Expected 0 WebSockets on Landing, saw ${landingWebSockets}`,
    );

    // Verify automatic timezone-based theme (Obsidian night / Paper day) + 4-theme top-right picker
    for (const [label, pg] of [
      ["Berlin", pageA],
      ["Tokyo", pageB],
    ]) {
      const check = await pg.evaluate(() => {
        const h = new Date().getHours();
        const expected = h >= 19 || h < 6 ? "obsidian" : "paper";
        return {
          expected,
          actual: document.documentElement.dataset.theme,
          hasDarkClass: document.documentElement.classList.contains("dark"),
        };
      });
      assert.equal(check.actual, check.expected, `${label} auto theme mismatch`);
      assert.equal(check.hasDarkClass, check.expected === "obsidian");
    }

    const beforeTheme = await pageA.evaluate(() => document.documentElement.dataset.theme);
    await pageA.getByRole("button", { name: "Choose theme" }).click();
    await assertResponsive(pageA, "desktop:theme-picker", false);
    const targetLabel = beforeTheme === "obsidian" ? "Sunlit Linen" : "Velvet Hearth";
    const expectedAfter = beforeTheme === "obsidian" ? "paper" : "obsidian";
    await pageA.getByRole("button", { name: targetLabel }).click();
    assert.equal(
      await pageA.evaluate(() => document.documentElement.dataset.theme),
      expectedAfter,
      "Expected theme picker to switch theme",
    );
    await assertResponsive(pageA, `desktop:landing-${expectedAfter}`, false);
    // Also test Midnight Moss & restore original theme
    await pageA.getByRole("button", { name: "Choose theme" }).click();
    await pageA.getByRole("button", { name: "Midnight Moss" }).click();
    assert.equal(await pageA.evaluate(() => document.documentElement.dataset.theme), "moss");
    await pageA.getByRole("button", { name: "Choose theme" }).click();
    await pageA
      .getByRole("button", {
        name: beforeTheme === "obsidian" ? "Velvet Hearth" : "Sunlit Linen",
      })
      .click();
    assert.equal(
      await pageA.evaluate(() => document.documentElement.dataset.theme),
      beforeTheme,
      "Expected theme picker to restore theme",
    );

    // Confirm default: coarse region & local time toggle shows exact preview and is ON by default
    const atmoSwitchA = pageA.getByRole("switch", { name: /Share coarse region/i });
    const atmoSwitchB = pageB.getByRole("switch", { name: /Share coarse region/i });
    assert.equal(await atmoSwitchA.getAttribute("aria-checked"), "true");
    assert.equal(await atmoSwitchB.getAttribute("aria-checked"), "true");
    const atmoPreviewTextA = (await atmoSwitchA.textContent()) ?? "";
    assert.ok(
      atmoPreviewTextA.includes("Germany") && atmoPreviewTextA.includes("~"),
      `Expected exact region & time preview in toggle, got: ${atmoPreviewTextA}`,
    );

    // Opt out on Tab B only, leaving Tab A sharing coarse region/time by default
    await atmoSwitchB.click();
    assert.equal(await atmoSwitchB.getAttribute("aria-checked"), "false");
    assert.ok(((await atmoSwitchB.textContent()) ?? "").includes("Hidden"));

    // Open Security modal briefly on both desktop and mobile and verify layout & honest IP disclosure
    await pageA.getByRole("button", { name: "Safe & Private" }).click();
    await pageA.getByText("Built to know nothing about you.").waitFor({ state: "visible" });
    await pageA.getByText("Honest IP disclosure:").waitFor({ state: "visible" });
    await assertResponsive(pageA, "desktop:security-modal", false);
    await pageA.getByRole("button", { name: "Got it" }).click();

    await pageB.getByRole("button", { name: "Safe & Private" }).click();
    await pageB.getByText("Built to know nothing about you.").waitFor({ state: "visible" });
    await assertResponsive(pageB, "mobile:security-modal", true);
    await pageB.getByRole("button", { name: "Got it" }).click();

    // Verify 1280px floating orbit cards never overlap hero <h1>
    const orbitCollision = await pageA.evaluate(() => {
      const h1 = document.querySelector("h1")?.getBoundingClientRect();
      const cards = Array.from(document.querySelectorAll("main section:first-of-type > button"))
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0 && r.width >= 150);
      if (!h1 || cards.length < 2) return null;
      return cards.some(
        (c) =>
          !(c.right <= h1.left || c.left >= h1.right || c.bottom <= h1.top || c.top >= h1.bottom),
      );
    });
    assert.equal(orbitCollision, false, "Expected floating orbit cards not to overlap hero <h1>");

    // Verify Music Loom toyMode Surprise Groove & pebble toggle on Landing Playtable
    const firstPebble = pageA.locator("button[data-row='0'][data-col='0']");
    await firstPebble.waitFor({ state: "visible", timeout: 5000 });
    const pressedBefore = await firstPebble.getAttribute("aria-pressed");
    await firstPebble.click();
    assert.notEqual(
      await firstPebble.getAttribute("aria-pressed"),
      pressedBefore,
      "Expected toyMode pebble click to toggle note state",
    );
    await pageA.getByRole("button", { name: /Surprise Groove/i }).click();
    await pageA.getByRole("button", { name: /Pause/i }).click();

    // Test Landing Act III inline bottle draft -> Continue to Bottle -> NotesView prefill + burn-after-reading swap
    await pageA
      .getByLabel("Your anonymous note for a stranger")
      .fill("Hope tomorrow treats you kindly.");
    await pageA.getByRole("button", { name: /Continue to Bottle/i }).click();
    assert.equal(
      await pageA.getByLabel("Your anonymous note for a stranger").inputValue(),
      "Hope tomorrow treats you kindly.",
      "Expected Landing inline bottle draft to prefill NotesView",
    );
    await assertBeforeUnloadGuard(pageA);
    await pageA.getByRole("button", { name: "Seal & Swap Bottle" }).click();
    await pageA.getByText(/Your bottle is sealed and adrift/).waitFor({ state: "visible" });

    await pageB.getByRole("button", { name: /Leave a Message/i }).click();
    await pageB
      .getByLabel("Your anonymous note for a stranger")
      .fill("Reading this at midnight, thank you.");
    await pageB.getByRole("button", { name: "Seal & Swap Bottle" }).click();
    await pageB.getByText("Hope tomorrow treats you kindly.").waitFor({ state: "visible" });
    await pageB.getByText(/Opened once · Dissolved/).waitFor({ state: "visible" });
    await assertResponsive(pageB, "mobile:notes", true);

    // Share revealed Dead-Drop Note as a local PNG screenshot card on mobile
    await pageB.getByRole("button", { name: "Share note as screenshot" }).click();
    const notePreview = pageB.locator("[role='dialog'] img");
    await notePreview.waitFor({ state: "visible", timeout: 5000 });
    const noteCardInfo = await notePreview.evaluate((img) => ({
      src: img.getAttribute("src") ?? "",
      w: img.naturalWidth,
      h: img.naturalHeight,
    }));
    assert.ok(
      noteCardInfo.src.startsWith("data:image/png;base64,"),
      "Expected PNG data URL for note card",
    );
    assert.equal(noteCardInfo.w, 1080, `Expected 1080px wide note card, got ${noteCardInfo.w}`);
    assert.ok(noteCardInfo.h >= 620, `Expected note card height >= 620, got ${noteCardInfo.h}`);
    await assertResponsive(pageB, "mobile:share-note-modal", true);
    await pageB.getByRole("button", { name: "Close share modal" }).click();

    // Tab A draws Tab B's note (and never its own); revealed burned note is guarded against accidental refresh
    await pageA.getByRole("button", { name: /Open a Stranger's Bottle/i }).click();
    await pageA.getByText("Reading this at midnight, thank you.").waitFor({ state: "visible" });
    await assertBeforeUnloadGuard(pageA);
    await pageA.getByText("Reading this at midnight, thank you.").waitFor({ state: "visible" });

    // Return both tabs to Landing; still ZERO WebSockets opened!
    await pageA.getByRole("button", { name: /Back/i }).click();
    await pageB.getByRole("button", { name: /Back/i }).click();

    // Test 1-click Homepage Async Ritual spotlight: For Later mode -> Blind Reveal -> secret pick -> instant reveal!
    await pageA.getByRole("button", { name: "For Later", exact: true }).click();
    await pageA.getByRole("tab", { name: "Blind Reveal" }).click();
    await pageA.getByRole("button", { name: "Blind Reveal · For Later" }).click();
    await pageA.getByRole("button", { name: "A", exact: true }).click();
    await pageA.getByRole("button", { name: "Seal & Swap Bottle" }).click();
    await pageA.getByText(/Your bottle is sealed and adrift/).waitFor({ state: "visible" });
    await pageA.getByRole("button", { name: /Back/i }).click();

    await pageB.getByRole("button", { name: /Leave a Message/i }).click();
    await pageB.getByRole("button", { name: /Open a Stranger's Bottle/i }).click();
    await pageB.getByText("Stranger locked in").waitFor({ state: "visible" });
    await pageB.getByText("Know the exact date you will die").click();
    await pageB.getByText("Same wavelength").waitFor({ state: "visible" });
    await assertResponsive(pageB, "mobile:async-blind-reveal", true);
    await pageB.getByRole("button", { name: /Back/i }).click();

    assert.equal(
      landingWebSockets,
      0,
      `Expected 0 WebSockets after Notes & Async Rituals flow, saw ${landingWebSockets}`,
    );

    // Verify Waiting Lounge has a direct "Leave a Message" CTA that transitions cleanly to Bottle Post
    await pageA.getByRole("button", { name: "Live Room", exact: true }).click();
    await pageA.getByRole("tab", { name: "Question Deck" }).click();
    await pageA.getByRole("button", { name: "Starting with Question Deck" }).click();
    await pageA.getByText("Finding someone awake right now…").waitFor({ state: "visible" });
    await pageA.getByText("Starting with Question Deck").waitFor({ state: "visible" });
    await assertResponsive(pageA, "desktop:searching", false);
    await pageA.getByRole("button", { name: /Leave a Message/i }).click();
    await pageA.getByRole("button", { name: "Seal & Swap Bottle" }).waitFor({ state: "visible" });
    await pageA.getByRole("button", { name: /Back/i }).click();

    // Now start matching on Tab A directly from Homepage with Live Room Question Deck ritual queued!
    await pageA.getByRole("button", { name: "Live Room", exact: true }).click();
    await pageA.getByRole("tab", { name: "Question Deck" }).click();
    await pageA.getByRole("button", { name: "Starting with Question Deck" }).click();
    await pageA.getByText("Finding someone awake right now…").waitFor({ state: "visible" });
    await pageA.getByText("Starting with Question Deck").waitFor({ state: "visible" });
    await pageB.getByRole("button", { name: /Meet a Stranger/i }).click();

    // Wait for real WebRTC DataChannel + ECDH P-256 + AES-256-GCM handshake on both tabs
    const composerA = pageA.getByPlaceholder("Say hi, or drop a toy…");
    const composerB = pageB.getByPlaceholder("Say hi, or drop a toy…");
    await Promise.all([
      composerA.waitFor({ state: "visible", timeout: 15_000 }),
      composerB.waitFor({ state: "visible", timeout: 15_000 }),
    ]);
    // Homepage-launched Question Deck auto-dealt Ritual · 01 to both peers on connect!
    await pageA.getByText("Ritual · 01").waitFor({ state: "visible", timeout: 5000 });
    await pageB.getByText("Ritual · 01").waitFor({ state: "visible", timeout: 5000 });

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

    // Tab B should see Tab A's default-on coarse atmosphere (Germany), while Tab A sees none from opted-out Tab B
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

    // Reply B -> A (including a long unbroken URL to guard mobile word wrapping)
    await composerB.fill(
      "Loud and clear. https://vesper.example/longunbrokentokenforwrappingcheck1234567890",
    );
    await composerB.press("Enter");
    await pageA.getByText(/Loud and clear\./).waitFor({ state: "visible", timeout: 5000 });
    await assertResponsive(pageA, "desktop:chat", false);
    await assertResponsive(pageB, "mobile:chat", true);

    // --- Verify all 5 Encrypted P2P Stranger Rituals live across Desktop A <-> Mobile B ---
    // 1) Question Deck (Ritual · 02 since Ritual · 01 auto-launched from homepage)
    const ritualsDialogA = pageA.getByRole("dialog", { name: "Stranger rituals menu" });
    await pageA.getByRole("button", { name: "Open stranger rituals & activities" }).click();
    await assertResponsive(pageA, "desktop:rituals-tray", false);
    await ritualsDialogA.getByRole("button", { name: "Question Deck" }).click();
    await pageA.getByText("Ritual · 02").waitFor({ state: "visible", timeout: 5000 });
    await pageB.getByText("Ritual · 02").waitFor({ state: "visible", timeout: 5000 });

    // 2) Blind Reveal (secret lock-in + simultaneous reveal)
    await pageA.getByRole("button", { name: "Open stranger rituals & activities" }).click();
    await ritualsDialogA.getByRole("button", { name: "Blind Reveal" }).click();
    await pageB
      .getByText("Both choices lock secretly before revealing.")
      .waitFor({ state: "visible", timeout: 5000 });
    const dilemmaCardA = pageA.locator("article").filter({ hasText: "Blind Reveal" }).last();
    const dilemmaCardB = pageB.locator("article").filter({ hasText: "Blind Reveal" }).last();
    await dilemmaCardA.locator("button").first().click();
    await dilemmaCardA
      .getByText("Locked in · Waiting…")
      .waitFor({ state: "visible", timeout: 5000 });
    await dilemmaCardB.getByText("Stranger locked in").waitFor({ state: "visible", timeout: 5000 });
    await dilemmaCardB.locator("button").first().click();
    await dilemmaCardA.getByText("Same wavelength").waitFor({ state: "visible", timeout: 5000 });
    await dilemmaCardB.getByText("Same wavelength").waitFor({ state: "visible", timeout: 5000 });

    // 3) 3-Word Story Co-Writer
    await pageA.getByRole("button", { name: "Open stranger rituals & activities" }).click();
    await ritualsDialogA.getByRole("button", { name: "3-Word Story" }).click();
    const storyCardA = pageA.locator("article").filter({ hasText: "3-Word Story" }).last();
    const storyCardB = pageB.locator("article").filter({ hasText: "3-Word Story" }).last();
    await storyCardA.getByPlaceholder("Add 3 words…").fill("rain taps softly");
    await storyCardA.getByRole("button", { name: "Send encrypted message" }).click();
    await storyCardB.getByText("rain taps softly").waitFor({ state: "visible", timeout: 5000 });
    await storyCardB.getByPlaceholder("Add 3 words…").fill("against dark glass");
    await storyCardB.getByRole("button", { name: "Send encrypted message" }).click();
    await storyCardA.getByText("against dark glass").waitFor({ state: "visible", timeout: 5000 });

    // 4) Shared Nocturnal Canvas (60fps multi-brush: Glow, Stardust, Symmetry, Constellation Line, Undo/Redo + Drop to Chat)
    await pageA.getByRole("button", { name: "Open stranger rituals & activities" }).click();
    await ritualsDialogA.getByRole("button", { name: "Shared Canvas" }).click();
    const canvasA = pageA.locator("[role='dialog'] canvas");
    await canvasA.waitFor({ state: "visible", timeout: 5000 });
    const boxA = await canvasA.boundingBox();
    assert.ok(boxA, "Expected visible shared canvas bounding box");
    await pageA.getByRole("button", { name: "Stardust" }).click();
    await pageA.getByRole("button", { name: "1×" }).click(); // enable 2× mirror symmetry
    await pageA.mouse.move(boxA.x + 80, boxA.y + 80);
    await pageA.mouse.down();
    await pageA.mouse.move(boxA.x + 220, boxA.y + 140, { steps: 5 });
    await pageA.mouse.up();
    await pageA.getByRole("button", { name: "Line" }).click();
    await pageA.mouse.move(boxA.x + 120, boxA.y + 180);
    await pageA.mouse.down();
    await pageA.mouse.move(boxA.x + 260, boxA.y + 100, { steps: 3 });
    await pageA.mouse.up();
    await pageA.getByRole("button", { name: "Undo" }).click();
    await pageA.getByRole("button", { name: "Redo" }).click();
    await pageB.getByRole("button", { name: "Stranger opened Canvas · Join" }).click();
    await pageB.locator("[role='dialog'] canvas").waitFor({ state: "visible", timeout: 5000 });
    await assertResponsive(pageB, "mobile:shared-canvas", true);
    await pageB.getByRole("button", { name: "Drop to Chat" }).click();
    await pageA.getByRole("button", { name: "Close shared canvas" }).click();
    await pageA.locator("article canvas").waitFor({ state: "visible", timeout: 5000 });
    await pageB.locator("article canvas").waitFor({ state: "visible", timeout: 5000 });

    // 5) Ambient Room soundscape + pentatonic chime sync
    await pageA.getByRole("button", { name: "Open stranger rituals & activities" }).click();
    await ritualsDialogA.getByRole("button", { name: "Ambient Room" }).click();
    await ritualsDialogA.getByRole("button", { name: "Midnight Rain" }).click();
    await pageB.getByText("Midnight Rain").waitFor({ state: "visible", timeout: 5000 });
    await ritualsDialogA.getByRole("button", { name: "D", exact: true }).click();
    await pageA.keyboard.press("Escape");

    // 6) Music Loom duet ritual: open, seed groove, drop playable melody card into both timelines
    await pageA.getByRole("button", { name: "Open stranger rituals & activities" }).click();
    await ritualsDialogA.getByRole("button", { name: "Music Loom" }).click();
    const musicDialogA = pageA.getByRole("dialog", { name: "Music Loom" });
    await musicDialogA.waitFor({ state: "visible", timeout: 5000 });
    await assertResponsive(pageA, "desktop:music-loom", false);
    await musicDialogA.getByRole("button", { name: "Groove" }).click();
    await musicDialogA.getByRole("button", { name: "Drop to Chat" }).click();
    await pageB.getByText(/Raindrop/).waitFor({ state: "visible", timeout: 5000 });

    // Verify Desktop Table Studio stays mounted and blurs under Privacy Veil
    const tableStudioA = pageA.locator("section[aria-label='Table Studio']");
    await tableStudioA.waitFor({ state: "visible", timeout: 5000 });
    await pageA.getByRole("button", { name: "Enable privacy veil" }).click();
    assert.ok(
      (await tableStudioA.getAttribute("class"))?.includes("blur-md"),
      "Expected Privacy Veil to blur Desktop Table Studio",
    );
    await pageA.getByRole("button", { name: "Disable privacy veil" }).click();

    // Test Share Screenshot modal on desktop (live chat + rituals, format presets, PNG download) and mobile
    await pageA.getByRole("button", { name: "Share chat as screenshot" }).click();
    const chatPreviewA = pageA.locator("[role='dialog'] img");
    await chatPreviewA.waitFor({ state: "visible", timeout: 5000 });
    const autoDims = await chatPreviewA.evaluate((img) => ({
      src: img.getAttribute("src") ?? "",
      w: img.naturalWidth,
      h: img.naturalHeight,
    }));
    assert.ok(
      autoDims.src.startsWith("data:image/png;base64,"),
      "Expected PNG data URL for chat card",
    );
    assert.equal(autoDims.w, 1080);
    await pageA.getByRole("button", { name: "1:1 Post" }).click();
    await pageA.waitForFunction(
      () => {
        const img = document.querySelector("[role='dialog'] img");
        return img && img.naturalWidth === 1080 && img.naturalHeight === 1080;
      },
      undefined,
      { timeout: 5000 },
    );
    await pageA.getByRole("button", { name: "9:16 Story" }).click();
    await pageA.waitForFunction(
      () => {
        const img = document.querySelector("[role='dialog'] img");
        return img && img.naturalWidth === 1080 && img.naturalHeight === 1920;
      },
      undefined,
      { timeout: 5000 },
    );
    // Verify Paper Edition swatches in Keepsake Atelier (Velvet <-> Linen <-> Indigo)
    await pageA.getByRole("button", { name: "Linen" }).click();
    await pageA.getByRole("button", { name: "Indigo" }).click();
    await pageA.getByRole("button", { name: "Velvet" }).click();
    await assertResponsive(pageA, "desktop:share-chat-modal", false);
    const [download] = await Promise.all([
      pageA.waitForEvent("download"),
      pageA.getByRole("button", { name: "Save PNG" }).click(),
    ]);
    assert.equal(download.suggestedFilename(), "vesper-chat.png");
    await pageA.getByRole("button", { name: "Close share modal" }).click();

    await pageB.getByRole("button", { name: "Share chat as screenshot" }).click();
    await pageB.locator("[role='dialog'] img").waitFor({ state: "visible", timeout: 5000 });
    await assertResponsive(pageB, "mobile:share-chat-modal", true);
    await pageB.getByRole("button", { name: "Close share modal" }).click();

    // Verify accidental refresh triggers native beforeunload guard and canceling keeps the live P2P session intact
    await assertBeforeUnloadGuard(pageA);
    await composerA.fill("Still here after canceling refresh.");
    await composerA.press("Enter");
    await pageB
      .getByText("Still here after canceling refresh.")
      .waitFor({ state: "visible", timeout: 5000 });

    // Inspect Cryptographic Inspector on mobile Tab B (incl. Privacy Veil parity) and desktop Tab A
    await pageB.getByRole("button", { name: "Inspect end-to-end encryption details" }).click();
    await pageB.getByText("Disconnected (Pure P2P)").waitFor({ state: "visible" });
    await assertResponsive(pageB, "mobile:crypto-inspector", true);
    await pageB.getByRole("button", { name: "Close cryptographic inspector" }).click();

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
    // Post-disconnect Share Screenshot CTA should remain available before moving on
    await pageB.getByRole("button", { name: "Share Screenshot" }).waitFor({ state: "visible" });

    // Verify token-gated /admin dashboard renders live zero-PII metrics with zero storage
    await pageA.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
    await pageA.getByLabel("Admin token").fill(adminToken);
    await pageA.getByRole("button", { name: "Unlock Dashboard" }).click();
    await pageA.getByText("Handshake Success").waitFor({ state: "visible", timeout: 5000 });
    await pageA.getByText("100%").waitFor({ state: "visible" });
    await pageA.getByText("1 P2P handoffs / 1 matches").waitFor({ state: "visible" });
    await pageA.getByText(/3 dropped · 3 read/).waitFor({ state: "visible" });
    await assertResponsive(pageA, "desktop:admin", false);

    // Verify /admin dashboard layout on mobile viewport too
    await pageB.goto(`${baseUrl}/admin`, { waitUntil: "networkidle" });
    await assertResponsive(pageB, "mobile:admin-login", true);
    await pageB.getByLabel("Admin token").fill(adminToken);
    await pageB.getByRole("button", { name: "Unlock Dashboard" }).click();
    await pageB.getByText("Handshake Success").waitFor({ state: "visible", timeout: 5000 });
    await assertResponsive(pageB, "mobile:admin-dashboard", true);

    const adminStorageCount = await pageA.evaluate(
      () => localStorage.length + sessionStorage.length + document.cookie.length,
    );
    assert.equal(adminStorageCount, 0, "Expected zero browser storage writes on /admin");

    // Verify automatic browser language inference (ja-JP) & manual switch to RTL Arabic (ar) on mobile
    const ctxI18n = await browser.newContext({
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
      locale: "ja-JP",
      timezoneId: "Asia/Tokyo",
    });
    const pageI18n = await ctxI18n.newPage();
    pageI18n.on("request", (req) => {
      const url = req.url();
      if (!url.startsWith(baseUrl) && !url.startsWith("data:") && !url.startsWith("blob:")) {
        thirdPartyRequests.push(url);
      }
    });
    pageI18n.on("pageerror", (err) => consoleErrors.push(err.message));

    await pageI18n.goto(baseUrl, { waitUntil: "networkidle" });
    await pageI18n.waitForFunction(() => document.documentElement.lang === "ja", undefined, {
      timeout: 5000,
    });
    assert.equal(await pageI18n.evaluate(() => document.documentElement.dir), "ltr");
    await assertResponsive(pageI18n, "mobile:ja-inferred", true);

    // Switch language via searchable LanguagePicker to Arabic (RTL)
    await pageI18n
      .locator("button[aria-haspopup='dialog']:not([aria-label='Choose theme'])")
      .click();
    await assertResponsive(pageI18n, "mobile:language-picker", true);
    await pageI18n.locator("input[type='search']").fill("Arabic");
    await pageI18n.getByText("العربية").click();
    await pageI18n.waitForFunction(
      () => document.documentElement.lang === "ar" && document.documentElement.dir === "rtl",
      undefined,
      { timeout: 5000 },
    );
    await assertResponsive(pageI18n, "mobile:ar-rtl", true);
    // Verify RTL sliding switch thumb stays inside its pill track
    const rtlSwitchContained = await pageI18n.evaluate(() => {
      const sw = document.querySelector("button[role='switch']");
      if (!sw) return false;
      const track = sw.querySelector("span[aria-hidden='true']");
      const thumb = track?.firstElementChild;
      if (!track || !thumb) return false;
      const tr = track.getBoundingClientRect();
      const th = thumb.getBoundingClientRect();
      return th.left >= tr.left - 1 && th.right <= tr.right + 1;
    });
    assert.equal(
      rtlSwitchContained,
      true,
      "Expected RTL sliding switch thumb to stay inside track",
    );
    const i18nStorageCount = await pageI18n.evaluate(
      () => localStorage.length + sessionStorage.length + document.cookie.length,
    );
    assert.equal(i18nStorageCount, 0, "Expected zero browser storage writes after language switch");
    await ctxI18n.close();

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
