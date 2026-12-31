#!/usr/bin/env node
"use strict";

const http = require("http");
const net = require("net");
const path = require("path");
const { spawn } = require("child_process");

const root = path.resolve(__dirname, "..");

function loadPlaywright() {
  try {
    return require("playwright");
  } catch {
    throw new Error("Playwright is required for browser tests. Run `npm install` first.");
  }
}

function requestOk(url) {
  return new Promise(resolve => {
    const request = http.get(url, response => {
      response.resume();
      resolve(response.statusCode >= 200 && response.statusCode < 500);
    });
    request.on("error", () => resolve(false));
    request.setTimeout(1000, () => {
      request.destroy();
      resolve(false);
    });
  });
}

function findOpenPort(startPort = 6300) {
  return new Promise(resolve => {
    const server = net.createServer();
    server.unref();
    server.on("error", () => resolve(findOpenPort(startPort + 1)));
    server.listen(startPort, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 15000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    if (await requestOk(url)) return;
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function startLocalServer({ dist = false, startPort = 6300, timeoutMs = 15000 } = {}) {
  const port = await findOpenPort(startPort);
  const url = `http://127.0.0.1:${port}/`;
  const args = dist ? ["server.js", "--dist"] : ["server.js"];
  const child = spawn(process.execPath, args, {
    cwd: root,
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"]
  });
  let stderr = "";
  child.stderr.on("data", chunk => {
    stderr += chunk.toString();
  });

  await waitForServer(url, timeoutMs).catch(error => {
    if (!child.killed) child.kill();
    throw new Error(`${error.message}${stderr ? `\n${stderr}` : ""}`);
  });

  return {
    port,
    url,
    stop() {
      if (!child.killed) child.kill();
    }
  };
}

async function withSharedTestEnv({ dev = true, dist = false, browser = true } = {}, callback) {
  const servers = [];
  let browserInstance = null;
  try {
    const [devServer, distServer] = await Promise.all([
      dev ? startLocalServer({ dist: false, startPort: 6320 }) : Promise.resolve(null),
      dist ? startLocalServer({ dist: true, startPort: 6360 }) : Promise.resolve(null)
    ]);
    if (devServer) servers.push(devServer);
    if (distServer) servers.push(distServer);

    if (browser) {
      const { chromium } = loadPlaywright();
      browserInstance = await chromium.launch({ headless: true, args: ["--disable-gpu"] });
    }

    return await callback({ devServer, distServer, browser: browserInstance });
  } finally {
    if (browserInstance) await browserInstance.close().catch(() => {});
    servers.forEach(server => server.stop());
  }
}

module.exports = {
  findOpenPort,
  loadPlaywright,
  requestOk,
  root,
  startLocalServer,
  waitForServer,
  withSharedTestEnv
};
