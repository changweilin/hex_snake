#!/usr/bin/env node
"use strict";

const { spawn, spawnSync } = require("child_process");

const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm";
const npmExecPath = process.env.npm_execpath || "";

const buildStep = { script: "build", reason: "produce a fresh dist package" };

const parallelStages = [
  {
    name: "Static, Unit & Network Gates",
    checks: [
      { script: "check:static", reason: "run UTF-8 text, JSON data, asset manifest, dist size, and app readiness checks in parallel" },
      { script: "test:quick", reason: "run fast gameplay and data unit checks" },
      { script: "test:features", reason: "verify daily challenge and spectator league ESM modules" },
      { script: "test:network", reason: "verify LAN relay room routing and protocol metadata" }
    ]
  },
  {
    name: "Consolidated Browser, Mobile & Offline E2E Gate",
    checks: [
      { script: "test:e2e", reason: "run offline, module-loader, mobile-platform, smoke, and mobile-smoke in parallel using shared servers" }
    ]
  }
];

function formatDuration(ms) {
  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes ? `${minutes}m ${rest}s` : `${rest}s`;
}

function npmRunInvocation(script) {
  if (npmExecPath && /\.c?js$/i.test(npmExecPath)) {
    return {
      command: process.execPath,
      args: [npmExecPath, "run", script],
      shell: false
    };
  }

  return {
    command: npmCommand,
    args: ["run", script],
    shell: process.platform === "win32"
  };
}

function printChecklist() {
  console.log("Release check plan (parallelized):");
  console.log(` 1. [serial]   npm run ${buildStep.script} - ${buildStep.reason}`);
  let idx = 2;
  for (const stage of parallelStages) {
    console.log(`\nStage: ${stage.name} (parallel)`);
    for (const check of stage.checks) {
      console.log(`${String(idx).padStart(2, " ")}. [parallel] npm run ${check.script} - ${check.reason}`);
      idx += 1;
    }
  }
}

function runCheckAsync(check) {
  return new Promise(resolve => {
    const startedAt = Date.now();
    const invocation = npmRunInvocation(check.script);
    const child = spawn(invocation.command, invocation.args, {
      cwd: process.cwd(),
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
      shell: invocation.shell
    });
    let output = "";
    child.stdout.on("data", chunk => {
      output += chunk.toString();
    });
    child.stderr.on("data", chunk => {
      output += chunk.toString();
    });
    child.on("error", error => {
      resolve({
        script: check.script,
        ok: false,
        code: 1,
        ms: Date.now() - startedAt,
        output: `Failed to start: ${error.message}`
      });
    });
    child.on("close", code => {
      resolve({
        script: check.script,
        ok: code === 0,
        code: code ?? 1,
        ms: Date.now() - startedAt,
        output: output.trim()
      });
    });
  });
}

async function main() {
  if (process.argv.includes("--list")) {
    printChecklist();
    process.exit(0);
  }

  const suiteStartedAt = Date.now();
  printChecklist();

  console.log(`\n[Build] npm run ${buildStep.script}`);
  const buildStartedAt = Date.now();
  const buildInvocation = npmRunInvocation(buildStep.script);
  const buildResult = spawnSync(buildInvocation.command, buildInvocation.args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: "inherit",
    shell: buildInvocation.shell
  });
  if (buildResult.error || buildResult.status !== 0) {
    console.error(`\n[Build] npm run ${buildStep.script} failed after ${formatDuration(Date.now() - buildStartedAt)}.`);
    process.exit(buildResult.status || 1);
  }
  console.log(`[Build] passed in ${formatDuration(Date.now() - buildStartedAt)}`);

  for (const stage of parallelStages) {
    const stageStartedAt = Date.now();
    console.log(`\n=== ${stage.name} (${stage.checks.length} checks in parallel) ===`);
    const results = await Promise.all(stage.checks.map(runCheckAsync));
    let stageFailed = false;
    for (const result of results) {
      const tag = result.ok ? "PASS" : "FAIL";
      console.log(`  [${tag}] npm run ${result.script} (${formatDuration(result.ms)})`);
      if (!result.ok) {
        stageFailed = true;
        if (result.output) {
          console.error(`\n--- Output for npm run ${result.script} ---\n${result.output}\n---`);
        }
      }
    }
    console.log(`=== ${stage.name} finished in ${formatDuration(Date.now() - stageStartedAt)} ===`);
    if (stageFailed) process.exit(1);
  }

  console.log(`\nRelease check passed in ${formatDuration(Date.now() - suiteStartedAt)}.`);
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exit(1);
});
