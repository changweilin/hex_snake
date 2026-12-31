#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { root, withSharedTestEnv } = require("./test-harness");

const actionTimeoutMs = Number(process.env.HEX_SNAKE_E2E_ACTION_MS || 20000);

function assertOk(condition, message) {
  if (!condition) throw new Error(message);
}

function runScriptWithUrl(scriptRelPath, envOverrides = {}) {
  return new Promise(resolve => {
    const startedAt = Date.now();
    const child = spawn(process.execPath, [path.join(root, scriptRelPath)], {
      cwd: root,
      env: { ...process.env, ...envOverrides },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let output = "";
    child.stdout.on("data", chunk => {
      output += chunk.toString();
    });
    child.stderr.on("data", chunk => {
      output += chunk.toString();
    });
    child.on("close", code => {
      resolve({
        name: path.basename(scriptRelPath, ".js"),
        ok: code === 0,
        ms: Date.now() - startedAt,
        output: output.trim()
      });
    });
  });
}

async function runOfflineSpec(browser, distUrl) {
  const startedAt = Date.now();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem("hexSnakeSfxMuted", "1");
      localStorage.setItem("hexSnakeTutorialSeen", "1");
    });
    await page.goto(distUrl, { waitUntil: "networkidle", timeout: 60000 });
    await page.locator("#game").waitFor({ state: "visible", timeout: actionTimeoutMs });
    await page.evaluate(() => navigator.serviceWorker?.ready);
    await context.setOffline(true);
    await page.reload({ waitUntil: "networkidle", timeout: 60000 });
    await page.locator("#game").waitFor({ state: "visible", timeout: actionTimeoutMs });
    return { name: "offline-pwa", ok: true, ms: Date.now() - startedAt, output: "Offline smoke passed." };
  } catch (error) {
    return { name: "offline-pwa", ok: false, ms: Date.now() - startedAt, output: error.stack || error.message };
  } finally {
    await context.setOffline(false).catch(() => {});
    await context.close().catch(() => {});
  }
}

async function runModuleLoaderSpec(browser, devUrl, distUrl) {
  const startedAt = Date.now();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  await context.addInitScript(() => {
    localStorage.setItem("hexSnakeSfxMuted", "1");
    localStorage.setItem("hexSnakeTutorialSeen", "1");
  });
  const errors = [];
  const openPage = async label => {
    const page = await context.newPage();
    page.on("console", m => { if (m.type() === "error") errors.push(`${label}: ${m.text()}`); });
    page.on("pageerror", e => errors.push(`${label}: ${e.stack || e.message}`));
    return page;
  };
  try {
    // 1. module-shadow
    let page = await openPage("module-shadow");
    await page.goto(`${devUrl}?hexSnakeLoader=module-shadow`, { waitUntil: "load", timeout: actionTimeoutMs });
    await page.waitForFunction(() => window.__HEX_SNAKE_MODULE_SHADOW__, null, { timeout: actionTimeoutMs });
    const shadow = await page.evaluate(() => ({
      bootstraps: window.__HEX_SNAKE_MODULE_SHADOW__?.bootstrapsGameplay,
      gameReady: Boolean(window.__HEX_SNAKE_MODULE_SHADOW__?.gameReady),
      hasGame: Boolean(window.__HEX_SNAKE_MODULE_GAME__)
    }));
    await page.close();
    assertOk(shadow.bootstraps === false && shadow.gameReady && !shadow.hasGame, `module-shadow failed: ${JSON.stringify(shadow)}`);

    // 2. source module
    page = await openPage("module");
    await page.goto(`${devUrl}?hexSnakeLoader=module`, { waitUntil: "load", timeout: actionTimeoutMs });
    await page.waitForFunction(() => window.__HEX_SNAKE_MODULE_GAME__ && document.querySelectorAll("#playerCharacter option").length > 0, null, { timeout: actionTimeoutMs });
    const mod = await page.evaluate(() => ({
      mode: window.__HEX_SNAKE_MODULE_GAME__?.mode,
      bootstraps: window.__HEX_SNAKE_MODULE_GAME__?.bootstrapsGameplay
    }));
    await page.close();
    assertOk(mod.mode === "module" && mod.bootstraps === true, `module mode failed: ${JSON.stringify(mod)}`);

    // 3. dist esbuild ESM bundle (module-shadow & module)
    for (const mode of ["module-shadow", "module"]) {
      page = await openPage(`dist-${mode}`);
      await page.goto(`${distUrl}?hexSnakeLoader=${mode}`, { waitUntil: "load", timeout: actionTimeoutMs });
      await page.waitForFunction(() => window.__HEX_SNAKE_BUNDLED_ESM__ && window.__HEX_SNAKE_MODULE_GAME__ && document.querySelectorAll("#playerCharacter option").length > 0, null, { timeout: actionTimeoutMs });
      const distRes = await page.evaluate(() => ({
        bundledEsm: Boolean(window.__HEX_SNAKE_BUNDLED_ESM__),
        hasModuleGame: Boolean(window.__HEX_SNAKE_MODULE_GAME__?.bootstrapsGameplay)
      }));
      await page.close();
      assertOk(distRes.bundledEsm && distRes.hasModuleGame, `dist ${mode} esbuild bundle failed: ${JSON.stringify(distRes)}`);
    }

    assertOk(errors.length === 0, errors.join("\n"));
    return { name: "module-loader", ok: true, ms: Date.now() - startedAt, output: "Module loader passed." };
  } catch (error) {
    return { name: "module-loader", ok: false, ms: Date.now() - startedAt, output: error.stack || error.message };
  } finally {
    await context.close().catch(() => {});
  }
}

async function runMobilePlatformSpec(browser) {
  const startedAt = Date.now();
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.setContent("<!doctype html><html><head></head><body></body></html>", { waitUntil: "domcontentloaded" });
    await page.evaluate(() => {
      window.__h = { listeners: {}, haptics: [], prefs: { set: [], remove: [] }, exits: 0, confirms: 0 };
      window.confirm = () => { window.__h.confirms += 1; return true; };
      window.Capacitor = {
        getPlatform: () => "android",
        isNativePlatform: () => true,
        Plugins: {
          App: {
            addListener: (e, cb) => { window.__h.listeners[e] = cb; return Promise.resolve({ remove: async () => {} }); },
            exitApp: () => { window.__h.exits += 1; return Promise.resolve(); }
          },
          Haptics: { impact: o => { window.__h.haptics.push(o.style); return Promise.resolve(); } },
          Preferences: {
            set: o => { window.__h.prefs.set.push(o.key); return Promise.resolve(); },
            remove: o => { window.__h.prefs.remove.push(o.key); return Promise.resolve(); }
          }
        }
      };
    });
    await page.addScriptTag({ path: path.join(root, "src", "platform", "mobile.js"), type: "module" });
    await page.waitForFunction(() => window.HexSnakePlatform?.kind === "mobile", null, { timeout: actionTimeoutMs });
    const res = await page.evaluate(async () => {
      const p = window.HexSnakePlatform;
      const ev = [];
      p.lifecycle.onPause(() => ev.push("pause"));
      p.lifecycle.onResume(() => ev.push("resume"));
      window.__h.listeners.appStateChange({ isActive: false });
      window.__h.listeners.appStateChange({ isActive: true });
      const off = p.lifecycle.onBackButton(() => true);
      window.__h.listeners.backButton({ canGoBack: false });
      off();
      window.__h.listeners.backButton({ canGoBack: false });
      p.haptics.vibrate(8); p.haptics.vibrate(12); p.haptics.vibrate(18);
      p.storage.setJson("k", { ok: true });
      const roundTrip = p.storage.getJson("k", null);
      p.storage.remove("k");
      await Promise.resolve();
      return { ev, exits: window.__h.exits, confirms: window.__h.confirms, haptics: window.__h.haptics, roundTrip };
    });
    assertOk(res.ev.join(",") === "pause,resume", `lifecycle mismatch: ${JSON.stringify(res)}`);
    assertOk(res.exits === 1 && res.confirms === 1, `back button mismatch: ${JSON.stringify(res)}`);
    assertOk(res.haptics.join(",") === "LIGHT,MEDIUM,HEAVY", `haptics mismatch: ${JSON.stringify(res)}`);
    assertOk(res.roundTrip?.ok === true, `storage mismatch: ${JSON.stringify(res)}`);
    return { name: "mobile-platform", ok: true, ms: Date.now() - startedAt, output: "Mobile platform passed." };
  } catch (error) {
    return { name: "mobile-platform", ok: false, ms: Date.now() - startedAt, output: error.stack || error.message };
  } finally {
    await context.close().catch(() => {});
  }
}

async function main() {
  if (!fs.existsSync(path.join(root, "dist", "index.html"))) {
    throw new Error("dist/index.html is missing. Run `npm run build` before `npm run test:e2e`.");
  }

  const startedAt = Date.now();
  await withSharedTestEnv({ dev: true, dist: true, browser: true }, async ({ devServer, distServer, browser }) => {
    const results = await Promise.all([
      runOfflineSpec(browser, distServer.url),
      runModuleLoaderSpec(browser, devServer.url, distServer.url),
      runMobilePlatformSpec(browser),
      runScriptWithUrl("tools/smoke-test.js", { HEX_SNAKE_URL: devServer.url }),
      runScriptWithUrl("tools/mobile-smoke-test.js", { HEX_SNAKE_URL: devServer.url })
    ]);

    let failed = 0;
    for (const r of results) {
      console.log(`  [${r.ok ? "PASS" : "FAIL"}] ${r.name} (${Math.round(r.ms / 1000)}s)`);
      if (!r.ok) {
        failed += 1;
        console.error(`\n--- ${r.name} ---\n${r.output}\n---`);
      }
    }
    console.log(`Consolidated E2E finished in ${Math.round((Date.now() - startedAt) / 1000)}s (${results.length - failed}/${results.length} passed).`);
    if (failed > 0) process.exit(1);
  });
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
