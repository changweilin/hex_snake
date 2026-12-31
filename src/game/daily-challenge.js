const DAILY_CHALLENGE_STORAGE_KEY = "hexSnakeDailyChallengeV1";
const DAILY_DIFFICULTIES = ["medium", "high", "extreme"];
const DAILY_DIFFICULTY_LABELS = {
  medium: "中",
  high: "高",
  extreme: "極難",
};
const DAILY_GRID_SIZES = [7, 8, 9];
const DAILY_FOOD_COUNTS = [2, 3];
const DAILY_SPEEDS = [1, 1.25];

export function dailyDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createSeededRng(seedText) {
  let state = hashSeed(String(seedText)) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickFrom(list, rng) {
  return list[Math.floor(rng() * list.length) % list.length];
}

export function dailyChallengeSpec(characters = [], date = new Date()) {
  const dateKey = dailyDateKey(date);
  const rng = createSeededRng(`hex-snake-daily:${dateKey}`);
  const ids = characters
    .map((character) => (typeof character === "string" ? character : character?.id))
    .filter(Boolean);
  const playerCharacterId = ids.length ? pickFrom(ids, rng) : "dragon";
  const opponentPool = ids.filter((id) => id !== playerCharacterId);
  const computerCharacterId = opponentPool.length
    ? pickFrom(opponentPool, rng)
    : playerCharacterId;
  const computerDifficulty = pickFrom(DAILY_DIFFICULTIES, rng);
  const gridSize = pickFrom(DAILY_GRID_SIZES, rng);
  const foodCount = pickFrom(DAILY_FOOD_COUNTS, rng);
  const initialSpeed = pickFrom(DAILY_SPEEDS, rng);
  return {
    dateKey,
    seed: `daily-${dateKey}`,
    playerCharacterId,
    computerCharacterId,
    computerDifficulty,
    difficultyLabel: DAILY_DIFFICULTY_LABELS[computerDifficulty] || computerDifficulty,
    gridSize,
    foodCount,
    initialSpeed,
    title: `每日挑戰 ${dateKey}`,
  };
}

export function loadDailyChallengeRecord(storage, dateKey = dailyDateKey()) {
  if (!storage || typeof storage.getJson !== "function") return null;
  try {
    const all = storage.getJson(DAILY_CHALLENGE_STORAGE_KEY, {});
    return all && typeof all === "object" ? all[dateKey] || null : null;
  } catch {
    return null;
  }
}

export function recordDailyChallengeAttempt(
  storage,
  { dateKey = dailyDateKey(), won = false, score = 0, durationMs = 0 } = {},
) {
  if (!storage || typeof storage.getJson !== "function" || typeof storage.setJson !== "function") {
    return null;
  }
  try {
    const all = storage.getJson(DAILY_CHALLENGE_STORAGE_KEY, {});
    const safeAll = all && typeof all === "object" ? { ...all } : {};
    const prev = safeAll[dateKey] || {
      attempts: 0,
      wins: 0,
      bestScore: 0,
      bestDurationMs: 0,
    };
    const next = {
      attempts: (prev.attempts || 0) + 1,
      wins: (prev.wins || 0) + (won ? 1 : 0),
      bestScore: Math.max(prev.bestScore || 0, Number(score) || 0),
      bestDurationMs: won
        ? prev.bestDurationMs > 0
          ? Math.min(prev.bestDurationMs, Number(durationMs) || 0)
          : Number(durationMs) || 0
        : prev.bestDurationMs || 0,
    };
    safeAll[dateKey] = next;
    const keys = Object.keys(safeAll).sort();
    while (keys.length > 30) {
      delete safeAll[keys.shift()];
    }
    storage.setJson(DAILY_CHALLENGE_STORAGE_KEY, safeAll);
    return next;
  } catch {
    return null;
  }
}
