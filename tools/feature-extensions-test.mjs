import assert from "node:assert/strict";
import {
  dailyChallengeSpec,
  dailyDateKey,
  loadDailyChallengeRecord,
  recordDailyChallengeAttempt,
} from "../src/game/daily-challenge.js";
import {
  createSpectatorLeague,
  currentLeagueMatch,
  formatLeagueStandings,
  recordLeagueResult,
} from "../src/game/spectator-league.js";
import { createInviteQrSvg } from "../src/network/qr-invite.js";
import { createWebRtcTransport, isWebRtcSupported } from "../src/network/webrtc-transport.js";
import {
  buildReplayExportPayload,
  parseImportedReplayPayload,
  safeReplayExportFilename,
} from "../src/replay/codec.js";

function createMemoryStorage() {
  const store = new Map();
  return {
    getJson(key, fallback) {
      return store.has(key) ? JSON.parse(store.get(key)) : fallback;
    },
    setJson(key, value) {
      store.set(key, JSON.stringify(value));
    },
  };
}

const sampleCharacters = [
  { id: "dragon", name: "白龍" },
  { id: "mantis", name: "螳螂" },
  { id: "sandworm", name: "沙蟲" },
  { id: "lobster", name: "龍蝦" },
];

// 1. Daily challenge determinism & non-mirror matchup
const d1 = new Date(2026, 11, 31);
const d2 = new Date(2027, 0, 1);
assert.equal(dailyDateKey(d1), "2026-12-31");
const specA = dailyChallengeSpec(sampleCharacters, d1);
const specB = dailyChallengeSpec(sampleCharacters, d1);
const specNext = dailyChallengeSpec(sampleCharacters, d2);
assert.deepEqual(specA, specB, "same date must produce identical daily challenge spec");
assert.notEqual(specA.playerCharacterId, specA.computerCharacterId, "daily opponent should differ from player");
assert.notEqual(specA.dateKey, specNext.dateKey);

// 2. Daily challenge storage & 30-day rolling cap
const storage = createMemoryStorage();
assert.equal(loadDailyChallengeRecord(storage, "2026-12-31"), null);
recordDailyChallengeAttempt(storage, { dateKey: "2026-12-31", won: false, score: 12, durationMs: 45000 });
recordDailyChallengeAttempt(storage, { dateKey: "2026-12-31", won: true, score: 25, durationMs: 60000 });
recordDailyChallengeAttempt(storage, { dateKey: "2026-12-31", won: true, score: 18, durationMs: 40000 });
const rec = loadDailyChallengeRecord(storage, "2026-12-31");
assert.equal(rec.attempts, 3);
assert.equal(rec.wins, 2);
assert.equal(rec.bestScore, 25);
assert.equal(rec.bestDurationMs, 40000);

for (let day = 1; day <= 35; day += 1) {
  const key = `2026-01-${String(day).padStart(2, "0")}`;
  recordDailyChallengeAttempt(storage, { dateKey: key, won: true, score: day, durationMs: 10000 });
}
assert.equal(loadDailyChallengeRecord(storage, "2026-01-01"), null, "oldest daily records beyond 30 days should be pruned");

// 3. Spectator league round-robin scheduling & standings
let rngStep = 0;
const fixedRng = () => {
  rngStep = (rngStep + 0.37) % 1;
  return rngStep;
};
const league = createSpectatorLeague(sampleCharacters, { rng: fixedRng, maxMatches: 12 });
assert.equal(league.matches.length, 6, "4 characters should produce 6 unique round-robin matches");
assert.equal(league.completed, false);

let safety = 0;
let lastOutcome = null;
while (currentLeagueMatch(league) && safety < 20) {
  const match = currentLeagueMatch(league);
  assert.notEqual(match.p1, match.p2);
  lastOutcome = recordLeagueResult(league, {
    winnerOwner: safety % 3 === 0 ? "player" : safety % 3 === 1 ? "computer" : null,
    playerScore: 10 + safety,
    computerScore: 8,
  });
  safety += 1;
}
assert.equal(safety, 6);
assert.equal(league.completed, true);
assert.ok(lastOutcome.done && lastOutcome.championId);
const summary = formatLeagueStandings(league, (id) => sampleCharacters.find((c) => c.id === id)?.name || id);
assert.ok(summary.includes("分("), "formatted standings should include points and wins");

// 4. LAN invite QR SVG generator
const qrA = createInviteQrSvg("http://192.168.1.10:3000/?join=ABCD");
const qrB = createInviteQrSvg("http://192.168.1.10:3000/?join=ABCD");
assert.equal(qrA, qrB, "QR SVG output should be deterministic");
assert.ok(qrA.startsWith('<svg viewBox="0 0 45 45"') && qrA.endsWith("</svg>"));
assert.throws(() => createInviteQrSvg("x".repeat(300)), /too long/i);

// 5. Replay JSON export/import codec
assert.equal(safeReplayExportFilename("match/123?abc"), "hex-snake-replay-match_123_abc.json");
assert.equal(parseImportedReplayPayload("").ok, false);
assert.equal(parseImportedReplayPayload("{bad json").ok, false);
assert.equal(parseImportedReplayPayload(JSON.stringify({ snapshots: [] })).ok, false);
assert.equal(parseImportedReplayPayload(JSON.stringify({ snapshots: [{ bad: true }, { bad: true }] })).ok, false);

const sampleReplay = {
  id: "replay-demo-1",
  title: "",
  snapshots: [
    { snake: [{ q: 0, r: 0 }], computerSnake: [{ q: 1, r: 0 }] },
    { snake: [{ q: 0, r: 1 }], computerSnake: [{ q: 1, r: 1 }] },
    { snake: [{ q: 0, r: 2 }], computerSnake: [{ q: 1, r: 2 }] },
  ],
};
const wrappedPayload = buildReplayExportPayload(sampleReplay);
assert.equal(wrappedPayload.format, "hex-snake-replay");
assert.equal(wrappedPayload.version, 1);
const importedWrapped = parseImportedReplayPayload(JSON.stringify(wrappedPayload), {
  maxSnapshots: 2,
  titleFor: () => "Fallback Title",
});
assert.equal(importedWrapped.ok, true);
assert.equal(importedWrapped.record.id, "replay-demo-1");
assert.equal(importedWrapped.record.snapshots.length, 2, "should respect maxSnapshots cap");
assert.equal(importedWrapped.record.title, "Fallback Title");

const importedDirect = parseImportedReplayPayload(JSON.stringify({ snapshots: sampleReplay.snapshots }));
assert.equal(importedDirect.ok, true);
assert.ok(importedDirect.record.id.startsWith("replay-import-"));

// 6. WebRTC DataChannel transport adapter (offer/answer/ICE + bidirectional messaging)
assert.equal(isWebRtcSupported(function MockPeer() {}), true);
assert.equal(isWebRtcSupported(undefined), false);

function createMockChannelPair() {
  const chA = { readyState: "connecting", send(data) { chB.onmessage?.({ data }); }, close() { this.readyState = "closed"; this.onclose?.(); } };
  const chB = { readyState: "connecting", send(data) { chA.onmessage?.({ data }); }, close() { this.readyState = "closed"; this.onclose?.(); } };
  return [chA, chB];
}
const [hostChannel, guestChannel] = createMockChannelPair();
let guestPcRef = null;
const hostMessages = [];
const guestMessages = [];
const hostSignals = [];
const guestSignals = [];

const hostTransport = createWebRtcTransport({
  role: "host",
  sendSignal: (signal) => hostSignals.push(signal),
  onMessage: (msg) => hostMessages.push(msg),
  peerConnectionFactory: () => ({
    createDataChannel: () => hostChannel,
    createOffer: async () => ({ type: "offer", sdp: "mock-offer" }),
    setLocalDescription: async () => {},
    setRemoteDescription: async () => {
      hostChannel.readyState = "open";
      guestChannel.readyState = "open";
      hostChannel.onopen?.();
      guestChannel.onopen?.();
    },
    addIceCandidate: async () => {},
    close() {},
  }),
});

const guestTransport = createWebRtcTransport({
  role: "guest",
  sendSignal: (signal) => guestSignals.push(signal),
  onMessage: (msg) => guestMessages.push(msg),
  peerConnectionFactory: () => {
    const pc = {
      setRemoteDescription: async () => {
        pc.ondatachannel?.({ channel: guestChannel });
      },
      createAnswer: async () => ({ type: "answer", sdp: "mock-answer" }),
      setLocalDescription: async () => {},
      addIceCandidate: async () => {},
      close() {},
    };
    guestPcRef = pc;
    return pc;
  },
});

await hostTransport.start();
assert.equal(hostSignals.length, 1);
assert.equal(hostSignals[0].signalType, "offer");
await guestTransport.handleSignal(hostSignals[0]);
assert.equal(guestSignals.length, 1);
assert.equal(guestSignals[0].signalType, "answer");
assert.ok(guestPcRef);
await hostTransport.handleSignal(guestSignals[0]);
assert.equal(hostTransport.isOpen(), true);
assert.equal(guestTransport.isOpen(), true);
assert.equal(hostTransport.send({ type: "snapshot", tick: 7 }), true);
assert.equal(guestTransport.send({ type: "input", dir: 2 }), true);
assert.deepEqual(guestMessages, [{ type: "snapshot", tick: 7 }]);
assert.deepEqual(hostMessages, [{ type: "input", dir: 2 }]);
hostTransport.close();
guestTransport.close();
assert.equal(hostTransport.isOpen(), false);
assert.equal(guestTransport.state(), "closed");

console.log("PASS: feature-extensions-test (daily-challenge + spectator-league + qr-invite + replay-codec + webrtc-transport)");
