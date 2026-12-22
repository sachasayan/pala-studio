const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
    headless: true,
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1360, height: 850 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route(/^https?:/, (route) => route.abort());
    await p.goto(pathToFileURL(path.resolve("docs/index.html")).href);
    await p.waitForFunction(
      () => !document.querySelector("#loading").textContent,
      null,
      { timeout: 30000 },
    );
    assert.deepEqual(await p.locator("section button").allTextContents(), [
      "Full fidelity",
      "Wireframe",
      "Studio",
      "Courtyard",
    ]);
    fs.mkdirSync("test-results", { recursive: true });
    const shots = {};
    for (const [key, action, view, place] of [
      ["studio", "", "Full fidelity", "Studio"],
      ["wire", "#wire", "Wireframe", "Studio"],
      ["wireyard", '[data-i="1"]', "Wireframe", "Courtyard"],
      ["yard", "#lit", "Full fidelity", "Courtyard"],
      ["w", "W", "Wireframe", "Courtyard"],
      ["again", "W", "Full fidelity", "Courtyard"],
    ]) {
      if (action === "W") await p.keyboard.press("w");
      else if (action) await p.click(action);
      await p.waitForTimeout(550);
      assert.deepEqual(
        await p.locator("section button[aria-pressed=true]").allTextContents(),
        [view, place],
      );
      shots[key] = await p.screenshot({ path: "test-results/" + key + ".png" });
    }
    assert(!shots.studio.equals(shots.yard));
    assert(!shots.wire.equals(shots.studio));
    assert.deepEqual(errors, []);
    console.log(
      "Offline viewer passed all four states and the wireframe shortcut",
    );
  } finally {
    await browser.close();
  }
})();
