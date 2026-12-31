#!/usr/bin/env node
"use strict";

const path = require("path");
const { spawn } = require("child_process");

const root = path.resolve(__dirname, "..");

const staticChecks = [
  { name: "text:check", script: "tools/check-text-encoding.js" },
  { name: "data:check", script: "tools/check-utf8-json.js" },
  { name: "check:assets", script: "tools/check-assets.js" },
  { name: "check:size", script: "tools/check-dist-size.js" },
  { name: "app:check", script: "tools/check-app-readiness.js" },
  { name: "store:check", script: "tools/check-store-readiness.js" }
];

function runCheck(check) {
  return new Promise(resolve => {
    const startedAt = Date.now();
    const child = spawn(process.execPath, [path.join(root, check.script)], {
      cwd: root,
      env: process.env,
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
        name: check.name,
        ok: code === 0,
        code: code ?? 1,
        ms: Date.now() - startedAt,
        output: output.trim()
      });
    });
  });
}

async function main() {
  const startedAt = Date.now();
  const results = await Promise.all(staticChecks.map(runCheck));
  let failed = 0;

  for (const result of results) {
    const status = result.ok ? "PASS" : "FAIL";
    console.log(`[${status}] ${result.name} (${result.ms}ms)`);
    if (!result.ok) {
      failed += 1;
      if (result.output) console.error(result.output);
    }
  }

  console.log(`Static checks finished in ${Date.now() - startedAt}ms (${results.length - failed}/${results.length} passed).`);
  if (failed > 0) process.exit(1);
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
