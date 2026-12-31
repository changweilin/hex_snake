const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const RulesCore = require("../src/rules-core");
const {
  createSchedule,
  createUnorderedPairs,
  difficulties,
  difficultyPresets,
  summarizeMatches,
  summarizeMatchupStats
} = require("./sim-scheduler");

const {
  DIRECTIONS,
  FOOD_TYPES,
  attackStats,
  buildCharacterMap,
  canAttack,
  chooseAttackProfile,
  chooseAttackDirection,
  chooseAttackTarget,
  chooseFoodTarget,
  collectFood,
  createBoard,
  createMatchState,
  createRng,
  damageSnake,
  directionToward,
  emptyStock,
  hexDistance,
  highAiStrategiesFromData,
  isProjectileVisibleTo,
  wrappedDistance,
  loadBalance,
  loadCharacters,
  launchAttack,
  nextWrappedCell,
  perceivedSnakeFor,
  randomFoodTypeIdsForCharacter,
  resolveHazards,
  resolveProjectiles,
  runSeries,
  simulateMatch
} = require("./sim-core");

const {
  applyAdjustments,
  clampCandidate,
  findWeakRows,
  parseDeadline
} = require("./tune-balance");

const {
  evaluateCharacterRound,
  runSearch
} = require("./tune-ai-strategy");

const {
  buildTrainingTargetAnalysis,
  buildFinalShortlist,
  characterQualifiedComplete,
  confidencePruneDecision,
  confidencePruneRule,
  eliteRacingPruneDecision,
  evaluateAgainstBasic,
  evaluateAgainstBasicParallel,
  runOptimization
} = require("./run-strategy-optimization");

const {
  BASIC_STRATEGY_ID,
  basicStrategyWeights,
  makeBasicPolicy
} = require("./basic-ai-strategy");

const {
  strategyRowForCharacter
} = require("./simulate-balance");

const {
  buildStrategyData,
  updateIndex
} = require("./apply-ai-strategy");

const {
  resolveRequest
} = require("../server");

const root = path.resolve(__dirname, "..");
const balance = loadBalance(root);
const characters = loadCharacters(root);
const characterById = buildCharacterMap(characters);

const tests = [];
const quickMode = process.argv.includes("--quick");
const heavyOnlyMode = process.argv.includes("--heavy-only");
const filterArg = process.argv.find(arg => arg.startsWith("--filter="));
const filterText = filterArg ? filterArg.slice("--filter=".length).trim().toLowerCase() : "";
const slowTestPatterns = [
  /100 match smoke test/,
  /each character big attack/,
  /scheduled /,
  /balance tuner/,
  /AI strategy tuner/,
  /AI strategy gate/,
  /strategy optimizer/,
  /high difficulty applies character-specific/,
  /simulate-balance strategy files/,
  /apply-ai-strategy/
];

function test(name, fn) {
  tests.push({ name, fn });
}

function createFixedRng(values) {
  let index = 0;
  return {
    next() {
      const value = values[index] ?? 0;
      index += 1;
      return value;
    },
    int(max) {
      return Math.floor(this.next() * max);
    },
    item(items) {
      return items[this.int(items.length)];
    }
  };
}

function balanceWithResourceOverrides(overrides) {
  return {
    ...balance,
    resources: {
      ...balance.resources,
      ...overrides
    }
  };
}

function runtimeConfigFromBalance(sourceBalance) {
  return {
    foodTypes: FOOD_TYPES.map(id => ({ id })),
    ...sourceBalance.resources,
    ...sourceBalance.attack,
    ...sourceBalance.movement,
    ...sourceBalance.health,
    ...sourceBalance.foodWeights,
    attackUltimateBalance: sourceBalance.attack.ultimates
  };
}

test("dev server rejects malformed and escaped paths", () => {
  assert.equal(resolveRequest("/").filePath, path.join(root, "index.html"));
  assert.equal(resolveRequest("/%E0%A4%A").status, 400);
  assert.equal(resolveRequest("/../hex_snake_evil/secret.txt").status, 403);
  assert.equal(resolveRequest("/..%5Chex_snake_evil%5Csecret.txt").status, 403);
});

test("hex distance and wrapped movement are deterministic", () => {
  const board = createBoard(6);
  assert.equal(hexDistance({ q: 0, r: 0 }, { q: 2, r: -1 }), 2);
  assert.deepEqual(nextWrappedCell({ q: 0, r: -board.radius }, 0, board.radius), { q: 0, r: board.radius });
});

test("food collection applies stock and energy rules", () => {
  const fighter = { stock: emptyStock(), ammo: 0, ammoCharge: 0 };
  collectFood(fighter, { types: ["protein"] }, balance, createRng("food"));
  assert.equal(fighter.stock.protein, balance.resources.singleColorStockGain);
  assert.equal(fighter.ammoCharge, balance.resources.foodEnergy);
  collectFood(fighter, { types: ["fat", "carb"] }, balance, createRng("dual"));
  assert.equal(fighter.stock.fat, balance.resources.dualColorStockGain);
  assert.equal(fighter.stock.carb, balance.resources.dualColorStockGain);
});

test("preferred single-color foods can grant character stock bonus", () => {
  const tunedBalance = balanceWithResourceOverrides({ favoriteFoodBonusChance: 1 });
  const fighter = { stock: emptyStock(), ammo: 0, ammoCharge: 0, character: characterById.get("sandworm") };
  collectFood(fighter, { types: ["fat"] }, tunedBalance, createRng("preferred-fat"));
  assert.equal(fighter.stock.fat, tunedBalance.resources.singleColorStockGain + 1);
  collectFood(fighter, { types: ["fat", "carb"] }, tunedBalance, createRng("preferred-dual"));
  assert.equal(fighter.stock.fat, tunedBalance.resources.singleColorStockGain + 1 + tunedBalance.resources.dualColorStockGain);
  assert.equal(fighter.stock.carb, tunedBalance.resources.dualColorStockGain);
});

test("white dragon food bonus applies to any food and randomizes dual colors", () => {
  const tunedBalance = balanceWithResourceOverrides({ balancedFoodBonusChance: 1 });
  const fighter = { stock: emptyStock(), ammo: 0, ammoCharge: 0, character: characterById.get("dragon") };
  collectFood(fighter, { types: ["protein", "carb"] }, tunedBalance, createFixedRng([0, 0]));
  assert.equal(fighter.stock.protein, tunedBalance.resources.dualColorStockGain + 1);
  assert.equal(fighter.stock.carb, tunedBalance.resources.dualColorStockGain);
});

test("gu king mushroom stock bonus is mutually exclusive", () => {
  const guKing = characterById.get("gu_king");
  const doubleBonus = { stock: emptyStock(), ammo: 0, ammoCharge: 0, character: guKing };
  collectFood(doubleBonus, { types: ["black"] }, balance, createFixedRng([0, 0, 0]));
  assert.equal(doubleBonus.stock.protein, 3);

  const singleBonus = { stock: emptyStock(), ammo: 0, ammoCharge: 0, character: guKing };
  collectFood(singleBonus, { types: ["black"] }, balance, createFixedRng([0, 0.1, 0]));
  assert.equal(singleBonus.stock.protein, 2);
});

test("gu king food generation only creates black or single-color foods", () => {
  const guKing = characterById.get("gu_king");
  const rng = createRng("gu-king-food-regression");
  const seen = new Set();
  for (let index = 0; index < 500; index += 1) {
    const types = randomFoodTypeIdsForCharacter(guKing, balance, rng);
    assert.equal(types.length, 1);
    assert.ok(types[0] === "black" || FOOD_TYPES.includes(types[0]));
    seen.add(types[0]);
  }
  assert.ok(seen.has("black"));
});

test("attack costs and damage calculations match core rules", () => {
  const fighter = {
    stock: { protein: 2, fat: 2, fiber: 2, carb: 2 },
    ammo: balance.attack.bigAttackBombCost
  };
  assert.equal(canAttack(fighter, "small", balance), true);
  assert.equal(canAttack(fighter, "big", balance), true);
  assert.equal(canAttack({ stock: { protein: 0, fat: 2, fiber: 0, carb: 1 }, ammo: balance.attack.smallAttackBombCost }, "small", balance), true);
  assert.equal(canAttack({ stock: { protein: 2, fat: 0, fiber: 0, carb: 0 }, ammo: 0 }, "small", balance), false);
  const stats = attackStats(fighter.stock, "small", balance);
  const bigStats = attackStats(fighter.stock, "big", balance);
  assert.ok(Math.abs(stats.damage - bigStats.damage * balance.attack.smallAttackDamageMultiplier / balance.attack.bigAttackDamageMultiplier) < 1e-9);
  const damage = damageSnake([{ q: 0, r: 0 }, { q: 1, r: 0 }], { q: 0, r: 0 }, stats.radius, stats.damage, balance);
  assert.ok(damage > 0);
});

test("shared rules core supports simulator and runtime-shaped configs", () => {
  const runtimeConfig = runtimeConfigFromBalance(balance);
  const stock = { protein: 2, fat: 3, fiber: 4, carb: 5 };
  assert.deepEqual(RulesCore.attackStats(stock, "small", runtimeConfig), attackStats(stock, "small", balance));
  assert.equal(RulesCore.nextWrappedCell({ q: 0, r: -5 }, 0, 5).r, 5);
  assert.equal(RulesCore.damageSnake([{ q: 0, r: 0 }, { q: 1, r: 0 }], { q: 0, r: 0 }, 2, 10), damageSnake([{ q: 0, r: 0 }, { q: 1, r: 0 }], { q: 0, r: 0 }, 2, 10, balance));

  const simCharacter = characterById.get("sandworm");
  const runtimeCharacter = { ...simCharacter, food: simCharacter.foodPreference };
  delete runtimeCharacter.foodPreference;
  const simFighter = { stock: emptyStock(), ammo: 0, ammoCharge: 0, character: simCharacter };
  const runtimeFighter = { stock: RulesCore.emptyStock(runtimeConfig), ammo: 0, ammoCharge: 0, character: runtimeCharacter };
  collectFood(simFighter, { types: ["fat"] }, balance, createFixedRng([0]));
  RulesCore.collectFood(runtimeFighter, { types: ["fat"] }, runtimeConfig, createFixedRng([0]));
  assert.deepEqual(runtimeFighter.stock, simFighter.stock);
  assert.equal(runtimeFighter.ammo, simFighter.ammo);
  assert.equal(runtimeFighter.ammoCharge, simFighter.ammoCharge);
});

test("full fat stock doubles attack damage", () => {
  const emptyDamage = attackStats({ protein: 0, fat: 0, fiber: 0, carb: 0 }, "big", balance).damage;
  const fullFatDamage = attackStats({ protein: 0, fat: balance.resources.maxFoodStock, fiber: 0, carb: 0 }, "big", balance).damage;
  assert.equal(fullFatDamage, emptyDamage * 2);
});

test("circle damage uses the linear distance formula", () => {
  const parts = [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 2, r: 0 },
    { q: 3, r: 0 }
  ];
  const damage = damageSnake(parts, { q: 0, r: 0 }, 2.4, 10, balance);
  const expected = 10 * (1 + (1 - 1 / 2.4) + (1 - 2 / 2.4));
  assert.ok(Math.abs(damage - expected) < 1e-9);
});

test("small attack spends highest stock and one bomb", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "small-cost",
    initialBombs: balance.attack.smallAttackBombCost,
    initialStock: { protein: 1, fat: 3, fiber: 0, carb: 2 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  assert.equal(launchAttack(state, player, computer, "small", state.now, balance), true);
  assert.equal(player.stock.fat, 1);
  assert.equal(player.stock.protein, 1);
  assert.equal(player.stock.carb, 2);
  assert.equal(player.ammo, 0);
});

test("bomb spending converts full energy when bombs were capped", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "capped-bomb-conversion",
    initialBombs: balance.resources.maxAmmo,
    initialEnergy: balance.resources.attackNeedTotal,
    initialStock: { protein: 0, fat: 3, fiber: 0, carb: 0 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  assert.equal(launchAttack(state, player, computer, "small", state.now, balance), true);
  assert.equal(player.ammo, balance.resources.maxAmmo);
  assert.equal(player.ammoCharge, 0);
});

test("fighter hp uses configured snake unit hp", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    initialLength: 3
  });
  const expectedHp = (3 + 1) * balance.health.hpPerSnakeUnit;
  assert.equal(state.fighters.player.hp, expectedHp);
  assert.equal(state.fighters.computer.hp, expectedHp);
});

test("player-owned attacks and hazards do not damage or stun the player", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("lobster"),
    computerCharacter: characterById.get("dragon"),
    seed: "no-self-damage"
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  player.snake = [{ q: 0, r: 0 }, { q: 1, r: 0 }];
  computer.snake = [{ q: 4, r: -4 }, { q: 4, r: -3 }];
  player.hp = 10;
  computer.hp = 10;

  state.projectiles.push({
    kind: "circle",
    owner: "player",
    profile: "big",
    target: { q: 0, r: 0 },
    impactAt: 0,
    radius: 3,
    damage: 99,
    stunChance: 1
  });
  resolveProjectiles(state, 0, balance);
  assert.equal(player.hp, 10);
  assert.equal(player.stunUntil, 0);
  assert.equal(player.slowUntil, 0);

  state.hazards.push({
    kind: "radiation",
    owner: "player",
    target: { q: 0, r: 0 },
    radius: 3,
    damage: 99,
    profile: "big",
    stunChance: 1,
    startedAt: 0,
    nextTickAt: 0,
    tickMs: 500,
    endAt: 1000
  });
  resolveHazards(state, 0, balance);
  assert.equal(player.hp, 10);
  assert.equal(player.stunUntil, 0);
  assert.equal(player.slowUntil, 0);

  state.projectiles.push({
    kind: "circle",
    owner: "player",
    profile: "big",
    target: { q: 4, r: -4 },
    impactAt: 500,
    radius: 2,
    damage: 1,
    stunChance: 1
  });
  resolveProjectiles(state, 500, balance);
  assert.equal(player.stunUntil, 0);
  assert.equal(computer.stunUntil, 500 + balance.attack.attackStunMs);
  assert.equal(computer.slowUntil, computer.stunUntil + balance.attack.attackSlowMs);
});

test("flat circle projectiles still use circle falloff", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "flat-circle-falloff"
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  player.snake = [{ q: 1, r: 0 }];
  computer.snake = [{ q: 5, r: -5 }];
  player.hp = 20;
  state.projectiles.push({
    kind: "headCircle",
    owner: "computer",
    profile: "big",
    target: { q: 0, r: 0 },
    impactAt: 0,
    radius: 2,
    damage: 10,
    flat: true,
    stunChance: 0
  });
  resolveProjectiles(state, 0, balance);
  assert.equal(player.hp, 15);
});

test("low difficulty can cast big attacks but still prefers small attacks", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "low-big-preference",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    computerModel: { aiDifficulty: "low", skillStrategy: "spamSmall", aimPrecision: 0.45, pathPrecision: 0.48 }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  player.hp = 100;
  const choices = { small: 0, big: 0 };
  for (let index = 0; index < 200; index++) {
    const profile = chooseAttackProfile(state, computer, player, balance);
    if (profile) choices[profile] += 1;
  }
  assert.ok(choices.big > 0);
  assert.ok(choices.small > choices.big);
});

test("medium and high difficulties hold big attacks for tactical windows", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "tactical-hold",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    computerModel: { aiDifficulty: "medium", skillStrategy: "balanced", aimPrecision: 0.7, pathPrecision: 0.7 }
  });
  state.now = 100;
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  player.hp = 100;
  assert.equal(chooseAttackProfile(state, computer, player, balance), "small");
  player.stunUntil = 1000;
  assert.equal(chooseAttackProfile(state, computer, player, balance), "big");
});

test("high attack profile uses the cheapest lethal attack", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "ev-cheapest-lethal",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  player.hp = 1;
  assert.equal(chooseAttackProfile(state, computer, player, balance), "small");
});

test("high attack profile does not spend a low-value big attack", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "ev-low-value-big",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2])),
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  player.hp = 100;
  player.snake = [{ q: 4, r: -4 }];
  assert.notEqual(chooseAttackProfile(state, computer, player, balance), "big");
});

test("high attack profile favors big attacks under amplified damage", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "phase-big-shift",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  player.hp = 100;
  state.now = 100;
  assert.equal(chooseAttackProfile(state, computer, player, balance), "big");
  state.now = 120000;
  assert.equal(chooseAttackProfile(state, computer, player, balance), "big");
});

test("high attack profile saves the first bomb for late big setup", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "save-first-bomb-for-big",
    initialBombs: balance.attack.smallAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2])),
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  player.hp = 100;
  state.now = 100;
  assert.equal(chooseAttackProfile(state, computer, player, balance), "small");
  state.now = 30000;
  assert.equal(chooseAttackProfile(state, computer, player, balance), null);
});

test("high attack target EV prefers a dense body cluster over a low-damage head target", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "ev-body-cluster-target",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    computerModel: {
      aiDifficulty: "high",
      pathPrecision: 1,
      aimPrecision: 1,
      strategyWeights: {
        castTarget: { targetHead: 3, bodyCluster: 0, targetNearestFood: 0 }
      }
    }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  player.hp = 100;
  player.snake = [
    { q: 0, r: 0 },
    { q: 4, r: -2 },
    { q: 4, r: -1 },
    { q: 5, r: -2 },
    { q: 5, r: -3 },
    { q: 3, r: -1 }
  ];
  state.foods = [];
  const target = chooseAttackTarget(state, computer, player, balance, "big");
  const stats = attackStats(computer.stock, "big", balance);
  assert.notDeepEqual(target, player.snake[0]);
  assert.ok(
    damageSnake(player.snake, target, stats.radius, stats.damage, balance)
      > damageSnake(player.snake, player.snake[0], stats.radius, stats.damage, balance)
  );
});

test("sandworm underground perception uses last visible snake instead of true position", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("sandworm"),
    computerCharacter: characterById.get("moray"),
    seed: "sandworm-memory",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    computerModel: { aiDifficulty: "high", skillStrategy: "preferBig", aimPrecision: 1, pathPrecision: 1 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  state.now = 500;
  player.lastVisibleSnake = [{ q: 0, r: 0 }, { q: -1, r: 0 }];
  player.snake = [{ q: 4, r: -4 }, { q: 3, r: -3 }];
  player.undergroundFrom = 100;
  player.undergroundUntil = 1000;
  assert.deepEqual(perceivedSnakeFor(state, computer, player)[0], { q: 0, r: 0 });
  const target = chooseAttackTarget(state, computer, player, balance, "big");
  assert.ok(hexDistance(target, { q: 0, r: 0 }) < hexDistance(target, { q: 4, r: -4 }));
});

test("small attack delay is doubled in speed while big attack delay is unchanged", () => {
  const stock = Object.fromEntries(FOOD_TYPES.map(type => [type, 0]));
  assert.equal(attackStats(stock, "small", balance).delay, balance.attack.baseAttackDelayMs * balance.attack.smallAttackDelayScale);
  assert.equal(attackStats(stock, "big", balance).delay, balance.attack.baseAttackDelayMs);
});

test("selected characters use custom big attack cooldowns", () => {
  [
    ["dragon", 4800],
    ["moray", 3600],
    ["quetzal", 3600],
    ["sandworm", 6000]
  ].forEach(([characterId, cooldownMs]) => {
    const state = createMatchState({
      balance,
      playerCharacter: characterById.get(characterId),
      computerCharacter: characterById.get("gu_king"),
      seed: `big-cooldown-${characterId}`,
      initialBombs: balance.attack.bigAttackBombCost,
      initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
      playerModel: { aiDifficulty: "high", aimPrecision: 1, pathPrecision: 1 }
    });
    const player = state.fighters.player;
    const computer = state.fighters.computer;
    assert.equal(launchAttack(state, player, computer, "big", 1000, balance), true);
    const effectiveCooldownMs = cooldownMs / (1 + Math.min(
      balance.attack.maxAttackSpeedBonus,
      player.stock.fiber * balance.attack.attackSpeedBonusPerPoint
    ));
    player.ammo = balance.attack.bigAttackBombCost;
    assert.equal(launchAttack(state, player, computer, "big", 1000 + effectiveCooldownMs - 1, balance), false);
    player.ammo = balance.attack.bigAttackBombCost;
    assert.equal(launchAttack(state, player, computer, "big", 1000 + effectiveCooldownMs, balance), true);
  });
});

test("fiber shortens cooldown while carb shortens attack delay", () => {
  const baseStock = { protein: 0, fat: 0, fiber: 0, carb: 0 };
  const carbStock = { ...baseStock, carb: balance.resources.maxFoodStock };
  const fiberStock = { ...baseStock, fiber: balance.resources.maxFoodStock };
  assert.equal(attackStats(carbStock, "big", balance).delay < attackStats(baseStock, "big", balance).delay, true);
  assert.equal(attackStats(fiberStock, "big", balance).delay, attackStats(baseStock, "big", balance).delay);

  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("moray"),
    computerCharacter: characterById.get("dragon"),
    seed: "fiber-cooldown",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: { protein: 2, fat: 2, fiber: balance.resources.maxFoodStock, carb: 2 },
    playerModel: { aiDifficulty: "high", aimPrecision: 1, pathPrecision: 1 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  assert.equal(launchAttack(state, player, computer, "big", 1000, balance), true);
  const effectiveCooldownMs = balance.attack.ultimates.moray.bigCooldownMs / (1 + balance.attack.maxAttackSpeedBonus);
  player.stock = { protein: 2, fat: 2, fiber: balance.resources.maxFoodStock, carb: 2 };
  player.ammo = balance.attack.bigAttackBombCost;
  assert.equal(launchAttack(state, player, computer, "big", 1000 + effectiveCooldownMs - 1, balance), false);
  player.stock = { protein: 2, fat: 2, fiber: 2, carb: balance.resources.maxFoodStock };
  player.ammo = balance.attack.bigAttackBombCost;
  assert.equal(launchAttack(state, player, computer, "big", 1000 + effectiveCooldownMs, balance), false);
});

test("small and big attack cooldowns are tracked separately", () => {
  function readyState(seed) {
    return createMatchState({
      balance,
      playerCharacter: characterById.get("dragon"),
      computerCharacter: characterById.get("moray"),
      seed,
      initialBombs: balance.resources.maxAmmo,
      initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 4])),
      playerModel: { aiDifficulty: "high", aimPrecision: 1, pathPrecision: 1 }
    });
  }

  const smallThenBig = readyState("separate-cooldown-small-big");
  assert.equal(launchAttack(smallThenBig, smallThenBig.fighters.player, smallThenBig.fighters.computer, "small", 1000, balance), true);
  assert.equal(launchAttack(smallThenBig, smallThenBig.fighters.player, smallThenBig.fighters.computer, "big", 1000, balance), true);

  const bigThenSmall = readyState("separate-cooldown-big-small");
  assert.equal(launchAttack(bigThenSmall, bigThenSmall.fighters.player, bigThenSmall.fighters.computer, "big", 1000, balance), true);
  assert.equal(launchAttack(bigThenSmall, bigThenSmall.fighters.player, bigThenSmall.fighters.computer, "small", 1000, balance), true);
});

test("simulated AI does not attack before its first movement tick", () => {
  const match = simulateMatch({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "attack-after-move-only",
    initialBombs: balance.attack.smallAttackBombCost,
    initialStock: { protein: 2, fat: 0, fiber: 0, carb: 0 },
    maxMatchMs: 100,
    playerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 },
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  assert.equal(match.player.smallCasts + match.player.bigCasts, 0);
  assert.equal(match.computer.smallCasts + match.computer.bigCasts, 0);
});

test("sandworm big attack phases, turns invisible, then impacts at 3T", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("sandworm"),
    computerCharacter: characterById.get("moray"),
    seed: "sandworm-ult-visibility",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    playerModel: { aiDifficulty: "high", skillStrategy: "preferBig", aimPrecision: 1, pathPrecision: 1 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  state.now = 1000;
  assert.equal(launchAttack(state, player, computer, "big", state.now, balance), true);
  const small = attackStats(player.stock, "small", balance);
  const projectile = state.projectiles.find(item => item.owner === "player" && item.profile === "big");
  assert.ok(projectile.sandwormHidden);
  assert.equal(projectile.sandwormParalyzeOnBody, true);
  assert.equal(projectile.sandwormKillOnHead, true);
  assert.equal(projectile.damage, attackStats(player.stock, "big", balance).damage * balance.attack.ultimates.sandworm.damageMultiplier);
  assert.equal(player.statusImmuneFrom, state.now + small.delay);
  assert.equal(player.statusImmuneUntil, player.statusImmuneFrom + 3000);
  assert.equal(player.undergroundFrom, state.now + small.delay * 2);
  assert.equal(player.undergroundUntil, player.undergroundFrom + 1500);
  assert.equal(projectile.impactAt, state.now + small.delay * 3);
  assert.equal(isProjectileVisibleTo(computer, projectile, projectile.impactAt - 201), false);
  assert.equal(isProjectileVisibleTo(computer, projectile, projectile.impactAt - 200), true);
});

test("sandworm super armor clears debuffs and blocks new abnormal statuses", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("sandworm"),
    computerCharacter: characterById.get("moray"),
    seed: "sandworm-super-armor",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    playerModel: { aiDifficulty: "high", skillStrategy: "preferBig", aimPrecision: 1, pathPrecision: 1 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  state.now = 1000;
  assert.equal(launchAttack(state, player, computer, "big", state.now, balance), true);
  const armorAt = player.statusImmuneFrom;
  player.stunUntil = armorAt + 5000;
  player.slowUntil = armorAt + 6000;
  player.collisionParalysisMs = 4000;
  state.projectiles.push({
    kind: "circle",
    owner: "computer",
    profile: "big",
    target: { ...player.snake[0] },
    impactAt: armorAt,
    radius: 2,
    damage: 1,
    stunChance: 1
  });
  resolveProjectiles(state, armorAt, balance);
  assert.equal(player.stunUntil, armorAt);
  assert.equal(player.slowUntil, armorAt);
  assert.equal(player.collisionParalysisMs, 0);
});

test("sandworm invisible window prevents damage", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("sandworm"),
    computerCharacter: characterById.get("moray"),
    seed: "sandworm-invincible",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    playerModel: { aiDifficulty: "high", skillStrategy: "preferBig", aimPrecision: 1, pathPrecision: 1 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  assert.equal(launchAttack(state, player, computer, "big", 1000, balance), true);
  const beforeHp = player.hp;
  state.projectiles.push({
    kind: "circle",
    owner: "computer",
    profile: "big",
    target: { ...player.snake[0] },
    impactAt: player.undergroundFrom,
    radius: 2,
    damage: 99,
    stunChance: 1
  });
  resolveProjectiles(state, player.undergroundFrom, balance);
  assert.equal(player.hp, beforeHp);
  assert.equal(player.stunUntil, 0);
});

test("sandworm exact center body hit paralyzes and exact center head hit kills", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("moray"),
    computerCharacter: characterById.get("sandworm"),
    seed: "sandworm-center-hit",
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6]))
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  player.snake = [{ q: 0, r: 0 }, { q: -1, r: 0 }, { q: -2, r: 0 }];
  player.hp = 3;
  state.now = 2000;
  state.projectiles.push({
    kind: "circle",
    owner: "computer",
    profile: "big",
    target: { q: -1, r: 0 },
    impactAt: state.now,
    radius: 0.5,
    damage: 0,
    stunChance: 0,
    headStunChance: 0,
    sandwormParalyzeOnBody: true,
    sandwormKillOnHead: true
  });
  resolveProjectiles(state, state.now, balance);
  assert.equal(player.hp, 3);
  assert.equal(player.stunUntil, state.now + balance.collision.collisionStunMs);
  assert.equal(player.slowUntil, state.now + balance.collision.collisionStunMs + balance.collision.collisionSlowMs);
  assert.equal(computer.stats.stunApplied, 1);

  player.stunUntil = 0;
  player.slowUntil = 0;
  state.projectiles.push({
    kind: "circle",
    owner: "computer",
    profile: "big",
    target: { q: 0, r: 0 },
    impactAt: state.now,
    radius: 0.5,
    damage: 0,
    stunChance: 0,
    headStunChance: 0,
    sandwormParalyzeOnBody: true,
    sandwormKillOnHead: true
  });
  resolveProjectiles(state, state.now, balance);
  assert.equal(player.hp, 0);
  assert.equal(state.fatalEvents.at(-1).owner, "player");
  assert.equal(state.fatalEvents.at(-1).cause, "big");
  assert.equal(computer.stats.damageDealt, 3);
});

test("sandworm grazing hits still use split stun chances", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("moray"),
    computerCharacter: characterById.get("sandworm"),
    seed: "sandworm-graze-hit",
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6]))
  });
  const player = state.fighters.player;
  player.snake = [{ q: 0, r: 0 }, { q: 2, r: 0 }];
  player.hp = 100;
  state.now = 2000;
  state.projectiles.push({
    kind: "circle",
    owner: "computer",
    profile: "big",
    target: { q: 1, r: 0 },
    impactAt: state.now,
    radius: 2,
    damage: 10,
    stunChance: 0,
    headStunChance: 1,
    sandwormParalyzeOnBody: true,
    sandwormKillOnHead: true
  });
  resolveProjectiles(state, state.now, balance);
  assert.equal(player.hp, 90);
  assert.equal(player.stunUntil, state.now + balance.attack.attackStunMs);
});

test("paralysis interrupts active skills without resetting cooldown", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("moray"),
    computerCharacter: characterById.get("sandworm"),
    seed: "paralysis-interrupt-cooldown",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    playerModel: { aiDifficulty: "high", skillStrategy: "preferBig", aimPrecision: 1, pathPrecision: 1 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  player.snake = [{ q: 0, r: 0 }, { q: -1, r: 0 }, { q: -2, r: 0 }];
  state.now = 1000;
  assert.equal(launchAttack(state, player, computer, "big", state.now, balance), true);
  const castAt = player.lastAttack.big;
  assert.equal(castAt, state.now);
  assert.ok(state.projectiles.some(projectile => projectile.owner === "player"));

  const interruptAt = state.now + 100;
  state.projectiles.push({
    kind: "circle",
    owner: "computer",
    profile: "big",
    target: { q: -1, r: 0 },
    impactAt: interruptAt,
    radius: 0.5,
    damage: 0,
    stunChance: 0,
    headStunChance: 0,
    sandwormParalyzeOnBody: true,
    sandwormKillOnHead: true
  });
  resolveProjectiles(state, interruptAt, balance);
  assert.equal(state.projectiles.some(projectile => projectile.owner === "player"), false);
  assert.equal(player.lastAttack.big, castAt);

  player.ammo = balance.attack.bigAttackBombCost;
  FOOD_TYPES.forEach(type => {
    player.stock[type] = 6;
  });
  assert.equal(launchAttack(state, player, computer, "big", interruptAt + 1, balance), false);
});

test("high difficulty movement ignores character story roles", () => {
  const dragonState = createMatchState({
    balance,
    playerCharacter: characterById.get("moray"),
    computerCharacter: characterById.get("dragon"),
    seed: "dragon-no-rush-target",
    computerModel: { aiDifficulty: "high", skillStrategy: "preferBig", aimPrecision: 1, pathPrecision: 1 }
  });
  dragonState.fighters.computer.snake[0] = { q: 1, r: -1 };
  dragonState.fighters.player.snake[0] = { q: 0, r: 0 };
  dragonState.foods = [{ q: 1, r: 0, types: ["fat"] }];
  assert.deepEqual(chooseFoodTarget(dragonState, dragonState.fighters.computer, dragonState.fighters.player), dragonState.foods[0]);

  const sandwormState = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("sandworm"),
    seed: "sandworm-no-ambush-target",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    computerModel: { aiDifficulty: "high", skillStrategy: "preferBig", aimPrecision: 1, pathPrecision: 1 }
  });
  sandwormState.fighters.computer.snake[0] = { q: 1, r: -1 };
  sandwormState.fighters.player.snake[0] = { q: 0, r: 0 };
  sandwormState.foods = [{ q: 1, r: 0, types: ["fat"] }];
  assert.deepEqual(chooseFoodTarget(sandwormState, sandwormState.fighters.computer, sandwormState.fighters.player), sandwormState.foods[0]);
});

test("weighted movement avoids an immediate self-trapping path", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "safe-path-weight",
    computerModel: {
      aiDifficulty: "high",
      pathPrecision: 1,
      strategyWeights: {
        movement: { safePath: 3, leastDamage: 1, fastestArrival: 3 }
      }
    }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  computer.snake = [{ q: 0, r: 0 }, { q: 0, r: -1 }, { q: 1, r: -1 }];
  computer.dir = 0;
  player.snake = [{ q: 5, r: -5 }, { q: 4, r: -4 }];
  assert.notEqual(directionToward(state, computer, player, { q: 0, r: -1 }), 0);
});

test("movement hard rules avoid lethal incoming attack cells", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "avoid-lethal-attack-cell",
    computerModel: {
      aiDifficulty: "high",
      pathPrecision: 1,
      strategyWeights: {
        movement: { safePath: 0, leastDamage: 0, fastestArrival: 3 }
      }
    }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  computer.snake = [{ q: 0, r: 0 }];
  computer.hp = 1;
  computer.dir = 2;
  player.snake = [{ q: 4, r: -4 }];
  const lethalCell = nextWrappedCell(computer.snake[0], 2, state.radius);
  state.projectiles.push({
    owner: "player",
    kind: "circle",
    target: lethalCell,
    radius: 0,
    damage: 2
  });
  assert.notEqual(directionToward(state, computer, player, lethalCell), 2);
});

test("movement hard rules avoid predicted head-on collision cells", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "avoid-head-on-collision",
    computerModel: {
      aiDifficulty: "high",
      pathPrecision: 1,
      strategyWeights: {
        movement: { safePath: 0, leastDamage: 0, fastestArrival: 3 }
      }
    }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  computer.snake = [{ q: 0, r: 0 }];
  computer.dir = 2;
  player.snake = [{ q: 2, r: 0 }];
  player.dir = 5;
  assert.notEqual(directionToward(state, computer, player, player.snake[0]), 2);
});

function delayedTrapState(aiDifficulty) {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: `delayed-trap-${aiDifficulty}`,
    computerModel: {
      aiDifficulty,
      pathPrecision: 1,
      strategyWeights: {
        movement: { safePath: 0, leastDamage: 0, fastestArrival: 3 }
      }
    }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  const start = { q: 0, r: 0 };
  const tail = { q: -1, r: 0 };
  const corridor = [
    { q: 1, r: 0 },
    { q: 2, r: 0 },
    { q: 3, r: 0 }
  ];
  const openPocket = [
    { q: 0, r: -1 },
    { q: 0, r: -2 },
    { q: 1, r: -2 },
    { q: -1, r: -1 },
    { q: -1, r: 0 },
    { q: -2, r: 0 },
    { q: -2, r: 1 },
    { q: -1, r: -2 },
    { q: 0, r: -3 },
    { q: -2, r: -1 },
    { q: -3, r: 1 }
  ];
  const allowed = new Set([start, tail, ...corridor, ...openPocket].map(cell => `${cell.q},${cell.r}`));
  const blocked = state.cells.filter(cell => !allowed.has(`${cell.q},${cell.r}`));
  computer.snake = [start, tail];
  computer.dir = 2;
  player.snake = [{ q: 6, r: -6 }, ...blocked.filter(cell => !(cell.q === 6 && cell.r === -6))];
  player.dir = 0;
  state.foods = [corridor.at(-1)];
  return { state, computer, player, target: corridor.at(-1) };
}

test("medium movement keeps single-step hard-safety behavior in a delayed trap", () => {
  const { state, computer, player, target } = delayedTrapState("medium");
  assert.equal(directionToward(state, computer, player, target), 0);
});

test("high movement lookahead avoids a delayed corridor trap", () => {
  const { state, computer, player, target } = delayedTrapState("high");
  assert.notEqual(directionToward(state, computer, player, target), 2);
});

test("food hard rules keep nearby food when fighter has race advantage", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("quetzal"),
    seed: "keep-nearby-food",
    computerModel: { aiDifficulty: "medium", pathPrecision: 1 }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  computer.snake[0] = { q: 0, r: 0 };
  player.snake[0] = { q: 5, r: -5 };
  state.foods = [
    { q: 1, r: 0, types: ["fiber"] },
    { q: 2, r: 0, types: ["fiber"] }
  ];
  computer.policy.strategyWeights.food = { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 };
  assert.deepEqual(chooseFoodTarget(state, computer, player), state.foods[0]);
});

test("food hard rules skip food when opponent has the largest race advantage", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("quetzal"),
    seed: "skip-opponent-race-advantage-food",
    computerModel: { aiDifficulty: "medium", pathPrecision: 1 }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  computer.snake[0] = { q: 0, r: 0 };
  player.snake[0] = { q: 3, r: 0 };
  state.foods = [
    { q: 2, r: 0, types: ["fiber"] },
    { q: 0, r: 1, types: ["fiber"] }
  ];
  computer.policy.strategyWeights.food = { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 };
  assert.deepEqual(chooseFoodTarget(state, computer, player), state.foods[1]);
});

test("weighted food strategy can prefer arrival speed or character preference", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("quetzal"),
    seed: "food-weights",
    computerModel: { aiDifficulty: "medium", pathPrecision: 1 }
  });
  state.fighters.computer.snake[0] = { q: 0, r: 0 };
  state.fighters.player.snake[0] = { q: 5, r: -5 };
  state.foods = [
    { q: 1, r: 0, types: ["fat"] },
    { q: 4, r: -1, types: ["fiber"] }
  ];

  state.fighters.computer.policy.strategyWeights.food = {
    fastestArrival: 3,
    ownDeficit: 0,
    opponentDeficit: 0,
    ownPreferred: 0,
    opponentPreferred: 0
  };
  assert.deepEqual(chooseFoodTarget(state, state.fighters.computer, state.fighters.player), state.foods[0]);

  state.fighters.computer.policy.strategyWeights.food = {
    fastestArrival: 0,
    ownDeficit: 0,
    opponentDeficit: 0,
    ownPreferred: 3,
    opponentPreferred: 0
  };
  state.fighters.computer.foodTargetKey = null;
  state.fighters.computer.foodTargetAt = 0;
  assert.deepEqual(chooseFoodTarget(state, state.fighters.computer, state.fighters.player), state.foods[1]);
});

test("high AI strategy normalization fills cast target and direction weights", () => {
  const tunedBalance = JSON.parse(JSON.stringify(balance));
  tunedBalance.highAiStrategies = {
    dragon: {
      movement: { safePath: 0.25, leastDamage: 0.5, fastestArrival: 0.75 },
      food: { fastestArrival: 0.5 },
      skillAllocation: { preferSmall: 2.5, preferBig: 0.25 },
      castTiming: { lethal: 3 }
    }
  };
  const state = createMatchState({
    balance: tunedBalance,
    playerCharacter: characterById.get("moray"),
    computerCharacter: characterById.get("dragon"),
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const weights = state.fighters.computer.policy.strategyWeights;
  assert.equal(weights.movement.safePath, 0.25);
  assert.ok(weights.castTarget.targetHead >= 0);
  assert.ok(weights.castTarget.bodyCluster <= 3);
  assert.ok(weights.castDirection.selfHeadToOpponentHead >= 0);
  assert.ok(weights.castDirection.opponentHeadToNearestFood <= 3);
});

test("attack target weights can prefer head cluster or target nearest food", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("moray"),
    computerCharacter: characterById.get("moray"),
    seed: "cast-target-weights",
    computerModel: { aiDifficulty: "high", aimPrecision: 1 }
  });
  const attacker = state.fighters.computer;
  const defender = state.fighters.player;
  attacker.stock = { protein: 20, fat: 0, fiber: 0, carb: 0 };
  defender.snake = [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }];
  defender.hp = 99;
  state.foods = [{ q: 4, r: -4, types: ["protein"] }];

  attacker.policy.strategyWeights.castTarget = { targetHead: 3, bodyCluster: 0, targetNearestFood: 0 };
  assert.deepEqual(chooseAttackTarget(state, attacker, defender, balance, "small"), defender.snake[0]);

  attacker.policy.strategyWeights.castTarget = { targetHead: 0, bodyCluster: 3, targetNearestFood: 0 };
  const clusterTarget = chooseAttackTarget(state, attacker, defender, balance, "small");
  assert.ok(damageSnake(defender.snake, clusterTarget, attackStats(attacker.stock, "small", balance).radius, 1, balance) >= 2);

  attacker.policy.strategyWeights.castTarget = { targetHead: 0, bodyCluster: 0, targetNearestFood: 10 };
  assert.deepEqual(chooseAttackTarget(state, attacker, defender, balance, "small"), state.foods[0]);
});

test("directional cast weights can prefer each direction strategy", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("moray"),
    computerCharacter: characterById.get("moray"),
    seed: "cast-direction-weights",
    computerModel: { aiDifficulty: "high", aimPrecision: 1 }
  });
  const attacker = state.fighters.computer;
  const defender = state.fighters.player;
  attacker.snake[0] = { q: 0, r: 0 };
  attacker.dir = 0;
  defender.snake = [{ q: 2, r: 0 }, { q: 1, r: 0 }, { q: 0, r: 0 }];
  state.foods = [{ q: 2, r: -2, types: ["carb"] }];
  const target = defender.snake[0];

  attacker.policy.strategyWeights.castDirection = { selfHeadToOpponentHead: 3, opponentBodyLongestAxis: 0, opponentHeadToNearestFood: 0 };
  assert.equal(chooseAttackDirection(state, attacker, defender, target, attacker.dir), 2);

  attacker.policy.strategyWeights.castDirection = { selfHeadToOpponentHead: 0, opponentBodyLongestAxis: 3, opponentHeadToNearestFood: 0 };
  assert.equal(chooseAttackDirection(state, attacker, defender, target, attacker.dir), 5);

  attacker.policy.strategyWeights.castDirection = { selfHeadToOpponentHead: 0, opponentBodyLongestAxis: 0, opponentHeadToNearestFood: 3 };
  assert.equal(chooseAttackDirection(state, attacker, defender, target, attacker.dir), 0);
});

test("moray big attack chooses the longest opponent body line instead of forcing the head line", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "moray-longest-body-line",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2])),
    computerModel: { aiDifficulty: "high", aimPrecision: 1, pathPrecision: 1 }
  });
  const attacker = state.fighters.computer;
  const defender = state.fighters.player;
  const key = cell => `${cell.q},${cell.r}`;
  const longLine = [
    { q: -2, r: 2 },
    { q: -1, r: 2 },
    { q: 0, r: 2 },
    { q: 1, r: 2 }
  ];
  attacker.snake = [{ q: 5, r: -5 }];
  attacker.dir = 5;
  defender.snake = [{ q: 0, r: 0 }, ...longLine];
  defender.hp = 100;
  state.foods = [];

  const target = chooseAttackTarget(state, attacker, defender, balance, "big");
  assert.equal(target.r, 2);
  assert.equal(launchAttack(state, attacker, defender, "big", state.now, balance), true);
  const line = state.projectiles.find(projectile => projectile.kind === "lineHazardSetup");
  const lineKeys = new Set(line.lineCells.map(key));
  assert.equal(lineKeys.has(key(defender.snake[0])), false);
  longLine.forEach(segment => assert.equal(lineKeys.has(key(segment)), true));
});

test("moray big attack creates a speed-scaled continuous line hazard", () => {
  function launchMoray(carbStock, seed) {
    const state = createMatchState({
      balance,
      playerCharacter: characterById.get("dragon"),
      computerCharacter: characterById.get("moray"),
      seed,
      initialBombs: balance.attack.bigAttackBombCost,
      initialStock: { protein: 2, fat: 2, fiber: 2, carb: carbStock },
      computerModel: { aiDifficulty: "high", aimPrecision: 1, pathPrecision: 1 }
    });
    const attacker = state.fighters.computer;
    const defender = state.fighters.player;
    attacker.snake = [{ q: 5, r: -5 }];
    defender.snake = [{ q: 0, r: 0 }];
    defender.hp = 1000;
    state.foods = [];
    assert.equal(launchAttack(state, attacker, defender, "big", state.now, balance), true);
    const setup = state.projectiles.find(projectile => projectile.kind === "lineHazardSetup");
    return { state, attacker, defender, setup };
  }

  function countDamageTicks(state, defender, setup) {
    resolveProjectiles(state, setup.impactAt, balance);
    let ticks = 0;
    while (state.hazards.length) {
      const hazard = state.hazards[0];
      const beforeHp = defender.hp;
      resolveHazards(state, hazard.nextTickAt, balance);
      if (defender.hp < beforeHp) ticks += 1;
      if (hazard.nextTickAt > hazard.endAt) break;
    }
    return ticks;
  }

  const normal = launchMoray(2, "moray-continuous-normal");
  const normalBigStats = attackStats(normal.attacker.stock, "big", balance);
  const normalSmallStats = attackStats(normal.attacker.stock, "small", balance);
  assert.ok(Math.abs(normal.setup.damage - normalBigStats.damage * balance.attack.ultimates.moray.damageMultiplier) < 1e-9);
  assert.ok(Math.abs(normal.setup.tickMs - normalSmallStats.delay) < 1e-9);
  assert.ok(Math.abs(normal.setup.fieldEndAt - normal.setup.fieldStartedAt - balance.attack.baseAttackDelayMs * balance.attack.smallAttackDelayScale * balance.attack.ultimates.moray.durationBaseTicks) < 1e-9);
  assert.equal(normal.setup.stackStun, true);
  assert.ok(Math.abs(normal.setup.stunChance - 0.17) < 1e-9);
  assert.ok(Math.abs(normal.setup.headStunChance - 0.34) < 1e-9);
  assert.equal(countDamageTicks(normal.state, normal.defender, normal.setup), 4);

  const fast = launchMoray(balance.resources.maxFoodStock + 2, "moray-continuous-fast");
  assert.equal(countDamageTicks(fast.state, fast.defender, fast.setup), 8);
});

test("moray fractional line range spills into the outer band with proportional damage", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "moray-fractional-line-band",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2])),
    computerModel: { aiDifficulty: "high", aimPrecision: 1, pathPrecision: 1 }
  });
  const attacker = state.fighters.computer;
  const defender = state.fighters.player;
  const centerLine = [
    { q: -1, r: 0 },
    { q: 0, r: 0 },
    { q: 1, r: 0 }
  ];
  const outerBandSegment = { q: 0, r: 1 };
  attacker.snake = [{ q: 5, r: -5 }];
  attacker.stock = { protein: 7, fat: 2, fiber: 2, carb: 2 };
  defender.snake = [...centerLine, outerBandSegment];
  defender.hp = 100;
  state.foods = [];

  assert.equal(launchAttack(state, attacker, defender, "big", state.now, balance), true);
  const line = state.projectiles.find(projectile => projectile.kind === "lineHazardSetup");
  assert.equal(line.width, 1);
  assert.equal(line.fullDamageWidth, 0);
  assert.equal(line.outerDamageMultiplier, 0.25);

  const expectedDamage = line.damage * (centerLine.length + line.outerDamageMultiplier);
  resolveProjectiles(state, line.impactAt, balance);
  const hazard = state.hazards.find(item => item.kind === "lineHazard");
  resolveHazards(state, hazard.nextTickAt, balance);
  assert.ok(Math.abs(defender.hp - (100 - expectedDamage)) < 1e-9);
});

test("line attacks use body damage but head stun chance", () => {
  function resolveLineAgainst(defenderSnake) {
    const state = createMatchState({
      balance,
      playerCharacter: characterById.get("moray"),
      computerCharacter: characterById.get("dragon"),
      seed: "moray-head-stun-split"
    });
    const attacker = state.fighters.player;
    const defender = state.fighters.computer;
    attacker.snake = [{ q: 5, r: -5 }];
    defender.snake = defenderSnake;
    defender.hp = 100;
    state.projectiles.push({
      kind: "line",
      owner: "player",
      profile: "big",
      target: { q: 0, r: 0 },
      lineCells: [{ q: 0, r: 0 }],
      width: 0,
      fullDamageWidth: 0,
      outerDamageMultiplier: 0,
      impactAt: 0,
      damage: 5,
      stunChance: 0,
      headStunChance: 1
    });
    resolveProjectiles(state, 0, balance);
    return { damage: 100 - defender.hp, stunned: defender.stunUntil > 0 };
  }

  assert.deepEqual(resolveLineAgainst([{ q: 0, r: 1 }, { q: 0, r: 0 }]), { damage: 5, stunned: false });
  assert.deepEqual(resolveLineAgainst([{ q: 0, r: 0 }, { q: 0, r: 1 }]), { damage: 5, stunned: true });
});

test("circle attacks use body damage but head stun chance", () => {
  function resolveCircleAgainst(defenderSnake) {
    const state = createMatchState({
      balance,
      playerCharacter: characterById.get("dragon"),
      computerCharacter: characterById.get("moray"),
      seed: "circle-head-stun-split"
    });
    const defender = state.fighters.computer;
    defender.snake = defenderSnake;
    defender.hp = 100;
    state.projectiles.push({
      kind: "circle",
      owner: "player",
      profile: "small",
      target: { q: 0, r: 0 },
      impactAt: 0,
      radius: 0.5,
      damage: 5,
      stunChance: 0,
      headStunChance: 1
    });
    resolveProjectiles(state, 0, balance);
    return { damage: 100 - defender.hp, stunned: defender.stunUntil > 0 };
  }

  assert.deepEqual(resolveCircleAgainst([{ q: 0, r: 1 }, { q: 0, r: 0 }]), { damage: 5, stunned: false });
  assert.deepEqual(resolveCircleAgainst([{ q: 0, r: 0 }, { q: 0, r: 1 }]), { damage: 5, stunned: true });
});

test("dragon radiation does not stun and quetzal swamp stuns only on the first tick", () => {
  const tunedBalance = JSON.parse(JSON.stringify(balance));
  tunedBalance.attack.baseAttackStunChance = 1;
  tunedBalance.attack.attackStunChanceBonusPerPoint = 0;
  tunedBalance.attack.bodyHitStunChance = 1;
  tunedBalance.attack.bodyHitStunChanceBonusPerPoint = 0;
  tunedBalance.attack.headHitStunChance = 1;
  tunedBalance.attack.headHitStunChanceBonusPerPoint = 0;

  const dragonState = createMatchState({
    balance: tunedBalance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "dragon-radiation-no-stun",
    initialBombs: tunedBalance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2]))
  });
  const dragon = dragonState.fighters.player;
  const dragonDefender = dragonState.fighters.computer;
  dragon.snake = [{ q: 0, r: 0 }];
  dragonDefender.snake = [{ q: 1, r: 0 }];
  dragonDefender.hp = 1000;
  assert.equal(launchAttack(dragonState, dragon, dragonDefender, "big", dragonState.now, tunedBalance), true);
  const spirit = dragonState.projectiles.find(projectile => projectile.kind === "headCircle");
  assert.equal(spirit.ignoreCasterInterrupt, true);
  resolveProjectiles(dragonState, spirit.impactAt, tunedBalance);
  const radiation = dragonState.hazards.find(hazard => hazard.kind === "radiation");
  assert.equal(radiation.stunChance, 0);
  assert.equal(radiation.endAt - radiation.startedAt, tunedBalance.attack.ultimates.dragon.radiationDurationMs);
  assert.ok(Math.abs(radiation.damage * Math.ceil(tunedBalance.attack.ultimates.dragon.radiationDurationMs / tunedBalance.attack.ultimates.dragon.radiationTickMs) - attackStats(dragon.stock, "big", tunedBalance).damage * tunedBalance.attack.ultimates.dragon.radiationDamageMultiplier) < 1e-9);
  dragonDefender.stunUntil = 0;
  dragonDefender.slowUntil = 0;
  resolveHazards(dragonState, radiation.nextTickAt, tunedBalance);
  assert.equal(dragonDefender.stunUntil, 0);

  const quetzalState = createMatchState({
    balance: tunedBalance,
    playerCharacter: characterById.get("quetzal"),
    computerCharacter: characterById.get("moray"),
    seed: "quetzal-swamp-no-stun",
    initialBombs: tunedBalance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2]))
  });
  const quetzal = quetzalState.fighters.player;
  const quetzalDefender = quetzalState.fighters.computer;
  quetzal.stock.carb = tunedBalance.resources.maxFoodStock;
  quetzal.snake = [{ q: 0, r: 0 }, { q: 1, r: 0 }];
  quetzalDefender.snake = [{ q: 1, r: 0 }];
  quetzalDefender.hp = 1000;
  assert.equal(launchAttack(quetzalState, quetzal, quetzalDefender, "big", quetzalState.now, tunedBalance), true);
  const swamp = quetzalState.hazards.find(hazard => hazard.kind === "swamp");
  assert.equal(swamp.stunChance, 1);
  assert.equal(swamp.stunTicksRemaining, 1);
  assert.equal(swamp.slowChance, 1);
  assert.equal(swamp.slowDurationMs, tunedBalance.attack.ultimates.quetzal.slowDurationMs);
  assert.equal(swamp.tickMs, tunedBalance.attack.ultimates.quetzal.tickMs);
  const firstTickAt = swamp.nextTickAt;
  resolveHazards(quetzalState, firstTickAt, tunedBalance);
  assert.equal(quetzalDefender.stunUntil, firstTickAt + tunedBalance.attack.attackStunMs);
  assert.equal(quetzalDefender.slowUntil, firstTickAt + tunedBalance.attack.ultimates.quetzal.slowDurationMs);
  assert.equal(swamp.stunTicksRemaining, 0);
  quetzalDefender.stunUntil = 0;
  quetzalDefender.slowUntil = 0;
  const secondTickAt = swamp.nextTickAt;
  resolveHazards(quetzalState, secondTickAt, tunedBalance);
  assert.equal(quetzalDefender.stunUntil, 0);
  assert.equal(quetzalDefender.slowUntil, secondTickAt + tunedBalance.attack.ultimates.quetzal.slowDurationMs);
});

test("dragon and quetzal floor effects survive caster interruption", () => {
  const tunedBalance = JSON.parse(JSON.stringify(balance));
  const dragonState = createMatchState({
    balance: tunedBalance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "dragon-floor-survives-interrupt",
    initialBombs: tunedBalance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2]))
  });
  const dragon = dragonState.fighters.player;
  const dragonDefender = dragonState.fighters.computer;
  dragon.hp = 1000;
  dragonDefender.hp = 1000;
  assert.equal(launchAttack(dragonState, dragon, dragonDefender, "big", dragonState.now, tunedBalance), true);
  const spirit = dragonState.projectiles.find(projectile => projectile.owner === "player" && projectile.kind === "headCircle");
  dragonState.projectiles.push({
    kind: "circle",
    owner: "computer",
    profile: "small",
    target: { ...dragon.snake[0] },
    impactAt: dragonState.now + 1,
    radius: 1,
    damage: 1,
    stunChance: 1,
    headStunChance: 1
  });
  resolveProjectiles(dragonState, dragonState.now + 1, tunedBalance);
  assert.ok(dragonState.projectiles.some(projectile => projectile === spirit));
  resolveProjectiles(dragonState, spirit.impactAt, tunedBalance);
  assert.ok(dragonState.hazards.some(hazard => hazard.kind === "radiation" && hazard.owner === "player"));

  const quetzalState = createMatchState({
    balance: tunedBalance,
    playerCharacter: characterById.get("quetzal"),
    computerCharacter: characterById.get("moray"),
    seed: "quetzal-floor-survives-interrupt",
    initialBombs: tunedBalance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2]))
  });
  const quetzal = quetzalState.fighters.player;
  const quetzalDefender = quetzalState.fighters.computer;
  quetzal.hp = 1000;
  quetzal.snake = [{ q: 0, r: 0 }, { q: 1, r: 0 }];
  quetzalDefender.hp = 1000;
  quetzalDefender.snake = [{ q: 1, r: 0 }];
  assert.equal(launchAttack(quetzalState, quetzal, quetzalDefender, "big", quetzalState.now, tunedBalance), true);
  const swamp = quetzalState.hazards.find(hazard => hazard.kind === "swamp");
  quetzalState.projectiles.push({
    kind: "circle",
    owner: "computer",
    profile: "small",
    target: { ...quetzal.snake[0] },
    impactAt: quetzalState.now + 1,
    radius: 1,
    damage: 1,
    stunChance: 1,
    headStunChance: 1
  });
  resolveProjectiles(quetzalState, quetzalState.now + 1, tunedBalance);
  assert.ok(quetzalState.hazards.some(hazard => hazard === swamp));
  const beforeHp = quetzalDefender.hp;
  resolveHazards(quetzalState, swamp.nextTickAt, tunedBalance);
  assert.ok(quetzalDefender.hp < beforeHp);
});

test("lobster palm uses split hit stun and separate vulnerability chance", () => {
  function palmChancesFor(carb) {
    const state = createMatchState({
      balance,
      playerCharacter: characterById.get("lobster"),
      computerCharacter: characterById.get("dragon"),
      seed: `lobster-palm-stun-${carb}`,
      initialBombs: balance.attack.bigAttackBombCost,
      initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2]))
    });
    const attacker = state.fighters.player;
    const defender = state.fighters.computer;
    attacker.stock.carb = carb;
    attacker.snake = [{ q: 0, r: 0 }];
    defender.snake = [{ q: 1, r: 0 }];
    assert.equal(launchAttack(state, attacker, defender, "big", state.now, balance), true);
    const palm = state.projectiles.find(projectile => projectile.kind === "lobsterPalmBurst");
    return {
      stunChance: Number(palm.stunChance.toFixed(6)),
      headStunChance: Number(palm.headStunChance.toFixed(6)),
      vulnerabilityChance: Number(palm.vulnerabilityChance.toFixed(6))
    };
  }

  assert.deepEqual(palmChancesFor(2), { stunChance: 0.17, headStunChance: 0.34, vulnerabilityChance: 0.32 });
  assert.deepEqual(palmChancesFor(balance.resources.maxFoodStock), { stunChance: 0.35, headStunChance: 0.7, vulnerabilityChance: 0.5 });
});

test("vulnerability doubles the next damage and then clears", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("lobster"),
    computerCharacter: characterById.get("dragon"),
    seed: "vulnerability-next-hit",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2]))
  });
  const attacker = state.fighters.player;
  const defender = state.fighters.computer;
  attacker.snake = [{ q: 0, r: 0 }];
  defender.snake = [{ q: 1, r: 0 }];
  defender.hp = 100;

  state.projectiles.push({
    kind: "lobsterPalmBurst",
    owner: "player",
    profile: "big",
    target: { q: 1, r: 0 },
    impactAt: 0,
    radius: 1,
    damage: 10,
    burstRadius: 0,
    burstDamage: 0,
    stunChance: 0,
    vulnerabilityChance: 1
  });
  resolveProjectiles(state, 0, balance);
  assert.equal(defender.hp, 90);
  assert.equal(defender.vulnerable, true);

  state.projectiles.push({
    kind: "circle",
    owner: "player",
    profile: "small",
    target: { q: 1, r: 0 },
    impactAt: 100,
    radius: 1,
    damage: 10,
    stunChance: 0
  });
  resolveProjectiles(state, 100, balance);
  assert.equal(defender.hp, 70);
  assert.equal(defender.vulnerable, false);
});

test("wrapped distance and stale food target switching affect food choices", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("quetzal"),
    computerCharacter: characterById.get("quetzal"),
    seed: "wrapped-food-target",
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const fighter = state.fighters.computer;
  const opponent = state.fighters.player;
  fighter.snake[0] = { q: 0, r: -state.radius };
  opponent.snake[0] = { q: 5, r: -5 };
  state.foods = [
    { q: 0, r: state.radius, types: ["fiber"] },
    { q: 2, r: -2, types: ["fiber"] }
  ];
  fighter.policy.strategyWeights.food = { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 };
  assert.equal(wrappedDistance(state, fighter.snake[0], state.foods[0]), 1);
  assert.deepEqual(chooseFoodTarget(state, fighter, opponent), state.foods[0]);
  fighter.foodTargetKey = `${state.foods[0].q},${state.foods[0].r}`;
  fighter.foodTargetAt = 0;
  state.now = 21000;
  assert.deepEqual(chooseFoodTarget(state, fighter, opponent), state.foods[1]);
});

test("high food race compares arrival time using each fighter speed", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("quetzal"),
    computerCharacter: characterById.get("quetzal"),
    seed: "high-food-arrival-time",
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const fighter = state.fighters.computer;
  const opponent = state.fighters.player;
  fighter.snake[0] = { q: 0, r: 0 };
  opponent.snake[0] = { q: 5, r: -5 };
  opponent.stock.fiber = balance.resources.maxFoodStock;
  state.foods = [
    { q: 2, r: -2, types: ["fiber"] },
    { q: -2, r: 0, types: ["fiber"] }
  ];
  fighter.policy.strategyWeights.food = { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 };
  assert.equal(wrappedDistance(state, fighter.snake[0], state.foods[0]), 2);
  assert.equal(wrappedDistance(state, opponent.snake[0], state.foods[0]), 3);
  assert.deepEqual(chooseFoodTarget(state, fighter, opponent), state.foods[1]);
});

test("tied food races yield to the fighter that prefers that food", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("quetzal"),
    computerCharacter: characterById.get("moray"),
    seed: "food-race-preference-yield",
    playerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 },
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  player.snake[0] = { q: 1, r: 0 };
  computer.snake[0] = { q: -1, r: 0 };
  state.foods = [
    { q: 0, r: 0, types: ["fiber"] },
    { q: -2, r: 0, types: ["carb"] }
  ];
  player.policy.strategyWeights.food = { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 };
  computer.policy.strategyWeights.food = { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 };

  assert.deepEqual(chooseFoodTarget(state, player, computer), state.foods[0]);
  assert.deepEqual(chooseFoodTarget(state, computer, player), state.foods[1]);
});

test("tied food races yield to the fighter with the farther next food", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("quetzal"),
    computerCharacter: characterById.get("quetzal"),
    seed: "food-race-alternative-yield",
    playerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 },
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  player.snake[0] = { q: 1, r: 0 };
  computer.snake[0] = { q: -1, r: 0 };
  state.foods = [
    { q: 0, r: 0, types: ["fiber"] },
    { q: -2, r: 0, types: ["fiber"] },
    { q: 3, r: 0, types: ["fiber"] }
  ];
  player.policy.strategyWeights.food = { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 };
  computer.policy.strategyWeights.food = { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 };

  assert.deepEqual(chooseFoodTarget(state, player, computer), state.foods[0]);
  assert.deepEqual(chooseFoodTarget(state, computer, player), state.foods[1]);
});

test("high food target abandons locked food when resource value collapses", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("quetzal"),
    seed: "high-food-retarget-resource-value",
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const fighter = state.fighters.computer;
  const opponent = state.fighters.player;
  fighter.snake[0] = { q: 0, r: 0 };
  opponent.snake[0] = { q: 5, r: -5 };
  fighter.stock.fat = balance.resources.maxFoodStock;
  fighter.stock.fiber = 0;
  state.now = 2000;
  state.foods = [
    { q: 1, r: 0, types: ["fat"] },
    { q: 2, r: 0, types: ["fiber"] }
  ];
  fighter.foodTargetKey = `${state.foods[0].q},${state.foods[0].r}`;
  fighter.foodTargetAt = 1000;
  fighter.policy.strategyWeights.food = { fastestArrival: 0, ownDeficit: 3, opponentDeficit: 0, ownPreferred: 3, opponentPreferred: 0 };
  assert.deepEqual(chooseFoodTarget(state, fighter, opponent), state.foods[1]);
});

test("stale food target timer resets when switching to a new target", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("quetzal"),
    computerCharacter: characterById.get("quetzal"),
    seed: "food-target-stale-reset",
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const fighter = state.fighters.computer;
  const opponent = state.fighters.player;
  fighter.snake[0] = { q: 0, r: 0 };
  opponent.snake[0] = { q: 5, r: -5 };
  state.foods = [
    { q: 1, r: 0, types: ["fiber"] },
    { q: 3, r: 0, types: ["fiber"] }
  ];
  fighter.policy.strategyWeights.food = { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 };
  fighter.foodTargetKey = `${state.foods[0].q},${state.foods[0].r}`;
  fighter.foodTargetAt = 0;
  state.now = 21000;
  assert.deepEqual(chooseFoodTarget(state, fighter, opponent), state.foods[1]);
  assert.equal(fighter.foodTargetKey, `${state.foods[1].q},${state.foods[1].r}`);
  assert.equal(fighter.foodTargetAt, 21000);

  state.now = 21100;
  assert.deepEqual(chooseFoodTarget(state, fighter, opponent), state.foods[1]);
});

test("lethal attack opportunity overrides small or big skill preferences", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "lethal-hard-rule",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 8])),
    computerModel: {
      aiDifficulty: "high",
      skillStrategy: "spamSmall",
      aimPrecision: 1,
      strategyWeights: {
        skillAllocation: { preferSmall: 3, preferBig: 0 },
        castTiming: { lethal: 3 }
      }
    }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  player.hp = 1;
  assert.equal(chooseAttackProfile(state, computer, player, balance), "small");
});

test("near-full resource timing requires both bombs and energy to be near full", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    seed: "near-full-resource-timing",
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  const computer = state.fighters.computer;
  const player = state.fighters.player;
  computer.stock = { protein: 2, fat: 1, fiber: 1, carb: 1 };
  computer.policy.strategyWeights.skillAllocation = { preferSmall: -6, preferBig: -6 };
  computer.policy.strategyWeights.castTiming = {
    lethal: 0,
    nearFullEnergy: 4,
    opponentDebuffed: 0,
    opponentAlmostReady: 0,
    nearOpponent: 0,
    farOpponent: 0
  };
  computer.policy.strategyWeights.castTarget = { targetHead: 0, bodyCluster: 0, targetNearestFood: 0 };
  player.hp = 99;

  computer.ammo = balance.resources.maxAmmo;
  computer.ammoCharge = 0;
  assert.equal(chooseAttackProfile(state, computer, player, balance), null);

  computer.ammo = 0;
  computer.ammoCharge = balance.resources.attackNeedTotal - 1;
  assert.equal(chooseAttackProfile(state, computer, player, balance), null);

  computer.ammo = balance.resources.maxAmmo;
  computer.ammoCharge = balance.resources.attackNeedTotal - 1;
  assert.equal(chooseAttackProfile(state, computer, player, balance), "small");
});

test("high difficulty uses deterministic EV instead of random tied attack scores", () => {
  const makeTiedState = picker => {
    const state = createMatchState({
      balance,
      playerCharacter: characterById.get("dragon"),
      computerCharacter: characterById.get("gu_king"),
      seed: "tied-attack-score",
      initialBombs: balance.attack.bigAttackBombCost,
      initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
      computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
    });
    const computer = state.fighters.computer;
    const player = state.fighters.player;
    computer.snake = [{ q: 0, r: 0 }];
    player.snake = [{ q: 5, r: -5 }];
    player.hp = 100;
    state.foods = [];
    state.rng.item = picker;
    computer.policy.strategyWeights.skillAllocation = { preferSmall: 1, preferBig: 1 };
    computer.policy.strategyWeights.castTiming = {
      lethal: 0,
      nearFullEnergy: 0,
      opponentDebuffed: 0,
      opponentAlmostReady: 0,
      nearOpponent: 0,
      farOpponent: 0
    };
    return { state, computer, player };
  };

  const smallTie = makeTiedState(items => items[0]);
  const smallTieChoice = chooseAttackProfile(smallTie.state, smallTie.computer, smallTie.player, balance);

  const bigPicker = makeTiedState(items => items[items.length - 1]);
  const bigPickerChoice = chooseAttackProfile(bigPicker.state, bigPicker.computer, bigPicker.player, balance);

  assert.equal(smallTieChoice, bigPickerChoice);
  assert.equal(smallTieChoice, "big");
});

test("auto battle attack decisions are owner-mirrored under equal conditions", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("moray"),
    computerCharacter: characterById.get("moray"),
    seed: "mirror-ai",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
    playerModel: { aiDifficulty: "high", skillStrategy: "preferBig", aimPrecision: 1, pathPrecision: 1 },
    computerModel: { aiDifficulty: "high", skillStrategy: "preferBig", aimPrecision: 1, pathPrecision: 1 }
  });
  state.now = 100;
  state.fighters.player.stunUntil = 1000;
  state.fighters.computer.stunUntil = 1000;
  const playerChoice = chooseAttackProfile(state, state.fighters.player, state.fighters.computer, balance);
  const computerChoice = chooseAttackProfile(state, state.fighters.computer, state.fighters.player, balance);
  assert.equal(playerChoice, computerChoice);
  assert.ok(["small", "big"].includes(playerChoice));
});

test("lobster palm big attack stops the fist at the first collision", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("lobster"),
    computerCharacter: characterById.get("dragon"),
    seed: "lobster-palm-first-hit",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6]))
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  player.snake = [{ q: 0, r: 0 }];
  player.dir = 2;
  player.policy.strategyWeights.castDirection = {
    selfHeadToOpponentHead: 3,
    opponentBodyLongestAxis: 0,
    opponentHeadToNearestFood: 0
  };
  computer.snake = [{ q: 2, r: 0 }, { q: 3, r: 0 }];
  state.foods = [];

  assert.equal(launchAttack(state, player, computer, "big", state.now, balance), true);
  const bigDamage = attackStats(player.stock, "big", balance).damage;
  const firstFist = state.projectiles
    .filter(projectile => projectile.kind === "lobsterPalm")
    .sort((left, right) => left.impactAt - right.impactAt)[0];
  const firstBurst = state.projectiles
    .filter(projectile => projectile.kind === "lobsterPalmBurst")
    .sort((left, right) => left.impactAt - right.impactAt)[0];

  assert.deepEqual(firstFist.target, computer.snake[0]);
  assert.deepEqual(firstFist.pathCells.at(-1), computer.snake[0]);
  assert.equal(firstFist.impactAt, firstBurst.impactAt);
  assert.equal(firstFist.damage, bigDamage * 0.6);
  assert.equal(firstBurst.burstDamage, bigDamage * 1.6);
});

test("lobster second palm volley starts from current head and retracks the turn", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("lobster"),
    computerCharacter: characterById.get("dragon"),
    seed: "lobster-palm-second-volley-retrack",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6]))
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  player.snake = [{ q: 0, r: 0 }];
  player.dir = 2;
  player.hp = 1000;
  computer.hp = 1000;
  computer.snake = [{ q: 2, r: 0 }];
  state.foods = [];

  assert.equal(launchAttack(state, player, computer, "big", state.now, balance), true);
  const setup = state.projectiles.find(projectile => projectile.kind === "lobsterPalmSetup");
  assert.ok(setup);

  player.snake = [{ q: 0, r: 1 }];
  computer.snake = [{ q: 6, r: 0 }, { q: 6, r: -1 }];
  resolveProjectiles(state, setup.impactAt, balance);
  const secondFist = state.projectiles
    .filter(projectile => projectile.kind === "lobsterPalm" && projectile.createdAt === setup.impactAt)
    .sort((left, right) => left.impactAt - right.impactAt)[0];
  assert.ok(secondFist);
  assert.deepEqual(secondFist.source, player.snake[0]);
  assert.deepEqual(secondFist.target, computer.snake[0]);
  assert.deepEqual(secondFist.pathCells.at(-1), computer.snake[0]);
});

test("gu king big attack uses configured wave damage and steps toward highest damage", () => {
  const state = createMatchState({
    balance,
    playerCharacter: characterById.get("gu_king"),
    computerCharacter: characterById.get("dragon"),
    seed: "gu-king-wave-damage",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2])),
    playerModel: { aiDifficulty: "high", aimPrecision: 1, pathPrecision: 1 }
  });
  const player = state.fighters.player;
  const computer = state.fighters.computer;
  computer.snake = [
    { q: 0, r: 0 },
    { q: 1, r: 0 },
    { q: 2, r: 0 },
    { q: 2, r: -1 },
    { q: 3, r: -1 }
  ];

  const originalTarget = chooseAttackTarget(state, player, computer, balance, "big");
  assert.equal(launchAttack(state, player, computer, "big", state.now, balance), true);
  const bigDamage = attackStats(player.stock, "big", balance).damage;
  const blasts = state.projectiles.filter(projectile => projectile.kind === "circle" && projectile.profile === "big");
  assert.equal(blasts.length, 3);
  blasts.forEach(projectile => assert.equal(projectile.damage, bigDamage * balance.attack.ultimates.gu_king.damageMultiplier));
  const cellKey = cell => `${cell.q},${cell.r}`;
  const bestStep = currentTarget => DIRECTIONS
    .map((_, direction) => nextWrappedCell(currentTarget, direction, state.radius))
    .reduce((best, candidate) => {
      const next = {
        target: candidate,
        damage: damageSnake(computer.snake, candidate, blasts[0].radius, blasts[0].damage, balance),
        headDistance: hexDistance(candidate, computer.snake[0])
      };
      if (next.damage > best.damage) return next;
      if (next.damage === best.damage && cellKey(best.target) !== cellKey(currentTarget) && next.headDistance < best.headDistance) return next;
      return best;
    }, {
      target: currentTarget,
      damage: damageSnake(computer.snake, currentTarget, blasts[0].radius, blasts[0].damage, balance),
      headDistance: hexDistance(currentTarget, computer.snake[0])
    }).target;
  assert.deepEqual(blasts[0].target, bestStep(originalTarget));
  assert.deepEqual(blasts[1].target, bestStep(blasts[0].target));
  assert.deepEqual(blasts[2].target, bestStep(blasts[1].target));

  const stableState = createMatchState({
    balance,
    playerCharacter: characterById.get("gu_king"),
    computerCharacter: characterById.get("dragon"),
    seed: "gu-king-stay-on-best",
    initialBombs: balance.attack.bigAttackBombCost,
    initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 2]))
  });
  const stablePlayer = stableState.fighters.player;
  const stableComputer = stableState.fighters.computer;
  stableComputer.snake = [{ q: 0, r: 0 }];
  stableComputer.hp = 1000;
  stableState.foods = [];
  stablePlayer.policy.aiDifficulty = "high";
  stablePlayer.policy.strategyWeights.castTarget = { targetHead: 3, bodyCluster: 0, targetNearestFood: 0 };
  const stableTarget = chooseAttackTarget(stableState, stablePlayer, stableComputer, balance, "big");
  assert.equal(launchAttack(stableState, stablePlayer, stableComputer, "big", stableState.now, balance), true);
  const stableBlast = stableState.projectiles.find(projectile => projectile.kind === "circle" && projectile.profile === "big");
  assert.deepEqual(stableBlast.target, stableTarget);
});

test("protein fractional radius uses linear falloff only inside the circle", () => {
  const stock = { protein: 5, fat: 0, fiber: 0, carb: 0 };
  const stats = attackStats(stock, "big", balance);
  assert.equal(stats.radius, 2.5);
  const damage = damageSnake([{ q: 2, r: 0 }, { q: 3, r: 0 }], { q: 0, r: 0 }, stats.radius, stats.damage, balance);
  assert.equal(damage, stats.damage * (1 - 2 / stats.radius));
});

test("protein range growth can be configured without changing default behavior", () => {
  const tuned = JSON.parse(JSON.stringify(balance));
  tuned.attack.proteinRangeBonusPerPoint = 0.025;
  const stats = attackStats({ protein: 10, fat: 0, fiber: 0, carb: 0 }, "big", tuned);
  assert.equal(stats.radius, 2.5);
});

test("same seed produces same series result", () => {
  const options = {
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    runs: 20,
    seed: "repeatable"
  };
  assert.deepEqual(runSeries(options), runSeries(options));
});

test("empty tick skipping preserves fixed tick match results", () => {
  const options = {
    balance,
    playerCharacter: characterById.get("sandworm"),
    computerCharacter: characterById.get("lobster"),
    seed: "skip-empty-ticks-equivalence",
    playerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1, skillStrategy: "preferBig", foodStrategy: "balanced" },
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1, skillStrategy: "preferBig", foodStrategy: "balanced" }
  };
  assert.deepEqual(simulateMatch({ ...options, skipEmptyTicks: false }), simulateMatch(options));
});

test("100 match smoke test completes with valid metrics", () => {
  const result = runSeries({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    runs: balance.simulation.smokeRuns,
    seed: "smoke"
  });
  assert.equal(result.runs, balance.simulation.smokeRuns);
  assert.ok(Number.isFinite(result.winRate));
  assert.ok(Number.isFinite(result.averageHpDiff));
  assert.ok(result.wins + result.losses + result.draws === result.runs);
});

test("each character big attack can be simulated in a deterministic setup", () => {
  characters.forEach(character => {
    const match = simulateMatch({
      balance,
      playerCharacter: character,
      computerCharacter: characterById.get("dragon"),
      seed: `big-${character.id}`,
      initialLength: 20,
      initialEnergy: balance.resources.attackNeedTotal,
      initialBombs: balance.resources.maxAmmo,
      initialStock: Object.fromEntries(FOOD_TYPES.map(type => [type, 6])),
      playerModel: { skillStrategy: "preferBig", aimPrecision: 1, pathPrecision: 1, foodStrategy: "balanced" },
      computerModel: { skillStrategy: "saveBurst", aimPrecision: 0, pathPrecision: 0, foodStrategy: "balanced" },
      maxMatchMs: 5000
    });
    assert.ok(match.player.bigCasts >= 1, `${character.id} should cast a big attack`);
  });
});

test("scheduled simulator builds 15 unordered pairs and 45 matches per cycle", () => {
  const pairs = createUnorderedPairs(characters);
  const schedule = createSchedule(characters, 1);
  assert.equal(pairs.length, 15);
  assert.equal(schedule.length, 45);
  assert.deepEqual(difficulties, ["low", "medium", "high"]);
  assert.equal(Object.hasOwn(difficultyPresets, "novice"), false);
  assert.ok(schedule.every(entry => entry.pair[0] !== entry.pair[1]));
});

test("scheduled match records include duration and loss causes", () => {
  const match = simulateMatch({
    balance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("moray"),
    playerModel: difficultyPresets.high,
    computerModel: difficultyPresets.high,
    seed: "scheduled-fields"
  });
  assert.ok(Number.isFinite(match.durationMs));
  assert.ok(["small", "big", "collisionParalysis", "stunLocked", "scoreDecision", "draw"].includes(match.fatalCause));
  assert.ok(["small", "big", "none"].includes(match.topDamageCause));
});

test("scheduled summary aggregates wins, losses, draws, causes, and durations", () => {
  const matches = [
    { difficulty: "low", pair: ["dragon", "moray"], winnerCharacterId: "dragon", loserCharacterId: "moray", fatalCause: "small", topDamageCause: "small", durationMs: 1000 },
    { difficulty: "low", pair: ["dragon", "moray"], winnerCharacterId: "moray", loserCharacterId: "dragon", fatalCause: "big", topDamageCause: "big", durationMs: 3000 },
    { difficulty: "low", pair: ["dragon", "moray"], winnerCharacterId: null, loserCharacterId: null, fatalCause: "draw", topDamageCause: "none", durationMs: 2000 }
  ];
  const summary = summarizeMatches(matches, characters);
  const dragon = summary.characterDifficulty.find(row => row.difficulty === "low" && row.characterId === "dragon");
  const matchup = summary.matchupDifficulty.find(row => row.difficulty === "low" && row.characterA === "dragon" && row.characterB === "moray");
  assert.equal(dragon.runs, 3);
  assert.equal(dragon.wins, 1);
  assert.equal(dragon.losses, 1);
  assert.equal(dragon.draws, 1);
  assert.equal(matchup.runs, 3);
  assert.equal(matchup.characterAWins + matchup.characterBWins + matchup.draws, matchup.runs);
  assert.equal(matchup.fatalSmallLosses, 1);
  assert.equal(matchup.fatalBigLosses, 1);
  assert.equal(matchup.topDamageSmallLosses + matchup.topDamageBigLosses, 2);
  assert.equal(matchup.averageDurationMs, 2000);
  assert.equal(matchup.medianDurationMs, 2000);
  assert.equal(matchup.minDurationMs, 1000);
  assert.equal(matchup.maxDurationMs, 3000);
});

test("scheduled summaries are deterministic for the same raw matches", () => {
  const matches = createSchedule(characters, 1).slice(0, 6).map((entry, index) => ({
    cycle: entry.cycle,
    difficulty: entry.difficulty,
    pair: entry.pair,
    winnerCharacterId: index % 3 === 0 ? entry.pair[0] : index % 3 === 1 ? entry.pair[1] : null,
    loserCharacterId: index % 3 === 0 ? entry.pair[1] : index % 3 === 1 ? entry.pair[0] : null,
    fatalCause: index % 2 === 0 ? "collisionParalysis" : "stunLocked",
    topDamageCause: index % 2 === 0 ? "small" : "big",
    durationMs: 1000 + index
  }));
  assert.deepEqual(summarizeMatches(matches, characters), summarizeMatches(matches, characters));
});

test("scheduled matchup stats include 45 rows with averages, standard deviations, and medians", () => {
  const fighter = (characterId, value) => ({
    characterId,
    hp: value,
    length: value,
    score: value,
    smallCasts: value,
    bigCasts: value,
    smallCastRate: value / 10,
    damageDealt: value,
    damageTaken: value,
    damageTakenByCause: { small: value, big: value },
    stunApplied: value,
    foodCollected: value,
    averageStock: value,
    hpDiff: value,
    scoreDiff: value
  });
  const matches = [
    {
      difficulty: "low",
      pair: ["dragon", "moray"],
      winnerCharacterId: "dragon",
      durationMs: 1000,
      player: fighter("dragon", 2),
      computer: fighter("moray", 4)
    },
    {
      difficulty: "low",
      pair: ["dragon", "moray"],
      winnerCharacterId: "moray",
      durationMs: 3000,
      player: fighter("moray", 8),
      computer: fighter("dragon", 6)
    }
  ];
  const rows = summarizeMatchupStats(matches, characters);
  const row = rows.find(entry => entry.difficulty === "low" && entry.characterA === "dragon" && entry.characterB === "moray");
  assert.equal(rows.length, 45);
  assert.equal(row.runs, 2);
  assert.equal(row.characterAWinRate, 0.5);
  assert.equal(row.durationMsAverage, 2000);
  assert.equal(row.durationMsStandardDeviation, 1000);
  assert.equal(row.durationMsMedian, 2000);
  assert.equal(row.characterAHpAverage, 4);
  assert.equal(row.characterAHpStandardDeviation, 2);
  assert.equal(row.characterAHpMedian, 4);
});

test("balance tuner detects weak rows and clamps values to original bounds", () => {
  const weakRows = findWeakRows([
    { difficulty: "low", characterId: "dragon", runs: 10, winRate: 0.39 },
    { difficulty: "high", characterId: "moray", runs: 10, winRate: 0.4 }
  ]);
  assert.equal(weakRows.length, 2);
  assert.equal(clampCandidate(50, 4), 40);
  assert.equal(clampCandidate(0.1, 4), 0.4);
});

test("balance tuner adjustment keeps candidate values within ultimate bounds", () => {
  const candidate = JSON.parse(JSON.stringify(balance));
  const summary = {
    characterDifficulty: difficulties.flatMap(difficulty => characters.map(character => ({
      difficulty,
      characterId: character.id,
      runs: 10,
      winRate: character.id === "lobster" && difficulty === "high" ? 0.25 : 0.55
    })))
  };
  const bounds = new Map([
    ["attack.ultimates.dragon.radiusMultiplier", { path: ["attack", "ultimates", "dragon", "radiusMultiplier"], direction: "higher-is-stronger", original: balance.attack.ultimates.dragon.radiusMultiplier }],
    ["attack.ultimates.dragon.impactDamageMultiplier", { path: ["attack", "ultimates", "dragon", "impactDamageMultiplier"], direction: "higher-is-stronger", original: balance.attack.ultimates.dragon.impactDamageMultiplier }],
    ["attack.ultimates.dragon.radiationDamageMultiplier", { path: ["attack", "ultimates", "dragon", "radiationDamageMultiplier"], direction: "higher-is-stronger", original: balance.attack.ultimates.dragon.radiationDamageMultiplier }],
    ["attack.ultimates.dragon.firstImpactDelayMultiplier", { path: ["attack", "ultimates", "dragon", "firstImpactDelayMultiplier"], direction: "lower-is-stronger", original: balance.attack.ultimates.dragon.firstImpactDelayMultiplier }],
    ["attack.ultimates.lobster.fistStepMs", { path: ["attack", "ultimates", "lobster", "fistStepMs"], direction: "lower-is-stronger", original: balance.attack.ultimates.lobster.fistStepMs }],
    ["attack.ultimates.lobster.contactDamageMultiplier", { path: ["attack", "ultimates", "lobster", "contactDamageMultiplier"], direction: "higher-is-stronger", original: balance.attack.ultimates.lobster.contactDamageMultiplier }],
    ["attack.ultimates.lobster.burstDamageMultiplier", { path: ["attack", "ultimates", "lobster", "burstDamageMultiplier"], direction: "higher-is-stronger", original: balance.attack.ultimates.lobster.burstDamageMultiplier }],
    ["attack.ultimates.lobster.burstRadiusMultiplier", { path: ["attack", "ultimates", "lobster", "burstRadiusMultiplier"], direction: "higher-is-stronger", original: balance.attack.ultimates.lobster.burstRadiusMultiplier }],
    ["attack.ultimates.sandworm.damageMultiplier", { path: ["attack", "ultimates", "sandworm", "damageMultiplier"], direction: "higher-is-stronger", original: balance.attack.ultimates.sandworm.damageMultiplier }],
    ["attack.ultimates.quetzal.damageMultiplier", { path: ["attack", "ultimates", "quetzal", "damageMultiplier"], direction: "higher-is-stronger", original: balance.attack.ultimates.quetzal.damageMultiplier }],
    ["attack.ultimates.moray.damageMultiplier", { path: ["attack", "ultimates", "moray", "damageMultiplier"], direction: "higher-is-stronger", original: balance.attack.ultimates.moray.damageMultiplier }],
    ["attack.ultimates.gu_king.damageMultiplier", { path: ["attack", "ultimates", "gu_king", "damageMultiplier"], direction: "higher-is-stronger", original: balance.attack.ultimates.gu_king.damageMultiplier }]
  ]);
  const result = applyAdjustments(candidate, balance, bounds, summary);
  const lobsterChange = result.changes.find(change => change.path === "attack.ultimates.lobster.fistStepMs");
  assert.ok(lobsterChange);
  assert.ok(result.nextBalance.attack.ultimates.lobster.fistStepMs >= balance.attack.ultimates.lobster.fistStepMs * 0.1);
});

test("balance tuner parses local time deadlines", () => {
  const deadline = parseDeadline("08:00", new Date("2026-05-01T01:00:00+08:00"));
  assert.equal(deadline.getHours(), 8);
  assert.equal(deadline.getMinutes(), 0);
});

test("AI strategy tuner produces character and universal best strategies", () => {
  const result = runSearch({
    balance,
    characters,
    seed: "ai-strategy-test",
    durationHours: 0.000001,
    mirrorRuns: 2,
    populationSize: 6,
    eliteCount: 1,
    topCount: 2,
    minRounds: 1,
    maxRounds: 1,
    outputDir: path.join(root, "reports", "ai-strategy-test")
  });
  assert.equal(result.bestStrategies.length, characters.length + 1);
  assert.equal(result.manifest.topCount, 2);
  assert.equal(result.manifest.stopReason, "max-rounds");
  characters.forEach(character => {
    const row = result.bestStrategies.find(entry => entry.characterId === character.id);
    assert.ok(row);
    assert.ok(Number.isFinite(row.decisiveWinRate));
    assert.ok(row.strategyWeights.movement.safePath >= 0);
    assert.ok(row.strategyWeights.movement.safePath <= 3);
    assert.ok(result.topStrategies[character.id].length <= 2);
  });
  const universal = result.bestStrategies.find(entry => entry.characterId === "universal");
  assert.ok(universal);
  assert.ok(universal.strategyWeights.movement.safePath >= 0);
  assert.ok(universal.strategyWeights.movement.safePath <= 3);
});

test("AI strategy tuner defaults to two-hour full-character rounds", () => {
  const result = runSearch({
    balance,
    characters,
    seed: "ai-strategy-full-round-test",
    mirrorRuns: 2,
    populationSize: 6,
    eliteCount: 1,
    topCount: 5,
    minRounds: 1,
    maxRounds: 1,
    outputDir: path.join(root, "reports", "ai-strategy-full-round-test")
  });
  assert.equal(result.manifest.durationHours, 2);
  assert.equal(result.manifest.stopOnConvergence, false);
  assert.equal(result.manifest.stopReason, "max-rounds");
  characters.forEach(character => {
    assert.ok(result.topStrategies[character.id].length <= 5);
    assert.ok(result.topStrategies[character.id].length >= 1);
  });
  const roundsByCharacter = new Map(characters.map(character => [character.id, 0]));
  result.history.forEach(entry => roundsByCharacter.set(entry.characterId, roundsByCharacter.get(entry.characterId) + 1));
  assert.deepEqual([...roundsByCharacter.values()], characters.map(() => 1));
});

test("strategy optimizer writes live progress, target analysis, and checkpoint", async () => {
  const selectedCharacters = characters.slice(0, 2);
  const outputDir = path.join(root, "reports", "strategy-optimization-progress-test");
  const result = await runOptimization({
    balance,
    characters: selectedCharacters,
    seed: "strategy-progress-test",
    gaPopulation: 2,
    gaRounds: 1,
    gaRuns: 1,
    cemRounds: 1,
    cemSamples: 1,
    cemElites: 1,
    cemRuns: 1,
    rlRounds: 1,
    rlSamples: 1,
    rlRuns: 1,
    crossRuns: 1,
    finalCandidatesPerCharacter: 2,
    finalCandidateRuns: 1,
    minQualified: 1,
    jobs: 2,
    parallelChunkGames: 2,
    outputDir,
    resume: false,
    progressLogIntervalMs: Number.MAX_SAFE_INTEGER
  });
  const progressPath = path.join(outputDir, "training-progress.json");
  const checkpointPath = path.join(outputDir, "checkpoint.json");
  const targetsPath = path.join(outputDir, "training-targets.md");
  const progress = JSON.parse(fs.readFileSync(progressPath, "utf8"));
  const checkpoint = JSON.parse(fs.readFileSync(checkpointPath, "utf8"));
  const expectedAnalysis = buildTrainingTargetAnalysis(result.manifest.config, selectedCharacters);

  assert.ok(fs.existsSync(targetsPath));
  assert.equal(progress.progress.plannedGames, expectedAnalysis.plannedWork.totalGames);
  assert.equal(progress.progress.completedGames, expectedAnalysis.plannedWork.totalGames);
  assert.equal(checkpoint.ga.completed, true);
  assert.equal(checkpoint.cem.completed, true);
  assert.equal(checkpoint.rl.completed, true);
  assert.equal(checkpoint.cross.finalShortlist.completed, true);
  assert.equal(checkpoint.cross.baselineCross.completed, true);
  assert.equal(checkpoint.cross.bestCross.completed, true);
  assert.equal(result.cem.rounds, 1);
  assert.ok(fs.existsSync(result.manifest.outputs.cemQualified));
  assert.ok(fs.existsSync(result.manifest.outputs.finalShortlist));
  assert.ok(fs.existsSync(result.manifest.outputs.finalShortlistValidation));
  assert.equal(result.manifest.outputs.progress, progressPath);
  assert.equal(result.manifest.outputs.checkpoint, checkpointPath);
});

test("confidence pruning uses staged Wilson upper-bound thresholds", () => {
  const rule = confidencePruneRule("10-50:0.45,51-100:0.48,101-:0.5", 1.96);
  assert.equal(confidencePruneDecision({ games: 9, wins: 0 }, rule), null);
  assert.equal(confidencePruneDecision({ games: 10, wins: 2 }, rule), null);
  const earlyDecision = confidencePruneDecision({ games: 10, wins: 1 }, rule);
  assert.equal(earlyDecision.pruned, true);
  assert.equal(earlyDecision.pruneStage, "10-50");
  assert.ok(earlyDecision.pruneCiHigh < 0.45);
  assert.equal(confidencePruneDecision({ games: 100, wins: 40 }, rule), null);
  const midDecision = confidencePruneDecision({ games: 100, wins: 38 }, rule);
  assert.equal(midDecision.pruned, true);
  assert.equal(midDecision.pruneStage, "51-100");
  assert.ok(midDecision.pruneCiHigh < 0.48);
  const decision = confidencePruneDecision({ games: 101, wins: 39 }, rule);
  assert.equal(decision.pruned, true);
  assert.equal(decision.pruneAtGames, 101);
  assert.equal(decision.pruneStage, "101+");
  assert.ok(decision.pruneCiHigh < 0.5);
});

test("parallel strategy evaluation matches serial totals", async () => {
  const character = characters[0];
  const candidate = {
    id: "parallel-equivalence-basic",
    strategyWeights: basicStrategyWeights()
  };
  const options = {
    balance,
    character,
    candidate,
    runs: 12,
    seed: "parallel-equivalence",
    phase: "test"
  };
  const serial = evaluateAgainstBasic(options);
  const parallel = await evaluateAgainstBasicParallel({
    ...options,
    jobs: 3,
    parallelChunkGames: 5
  });
  ["games", "wins", "losses", "draws", "totalDurationMs", "totalScoreDiff"].forEach(key => {
    assert.equal(parallel[key], serial[key]);
  });
  assert.ok(Math.abs(parallel.totalHpDiff - serial.totalHpDiff) < 1e-9);
  ["winRate", "drawRate", "decisiveWinRate", "outcomeWinRate", "averageDurationMs", "averageHpDiff", "averageScoreDiff", "reward"].forEach(key => {
    assert.equal(parallel[key], serial[key]);
  });
});

test("elite racing prunes candidates that cannot reach the cutoff lower bound", () => {
  const leader = {
    strategyId: "leader",
    games: 100,
    wins: 82
  };
  const trailing = {
    strategyId: "trailing",
    games: 100,
    wins: 50
  };
  const decision = eliteRacingPruneDecision(trailing, leader, 1, 1.96, 100);
  assert.equal(decision.pruned, true);
  assert.equal(decision.pruneMethod, "elite-racing-wilson");
  assert.equal(decision.pruneStage, "top-1");
  assert.ok(decision.pruneCiHigh < decision.pruneTargetWinRate);
  assert.equal(eliteRacingPruneDecision({ strategyId: "early", games: 99, wins: 0 }, leader, 1, 1.96, 100), null);
});

test("per-character GA completion checks diverse qualified strategies", () => {
  const character = characters[0];
  const baseWeights = basicStrategyWeights();
  const rows = [
    {
      characterId: character.id,
      strategyId: "qualified-a",
      passedGate: true,
      novelFromBaseline: true,
      strategyWeights: baseWeights
    },
    {
      characterId: character.id,
      strategyId: "qualified-b-close",
      passedGate: true,
      novelFromBaseline: true,
      strategyWeights: baseWeights
    },
    {
      characterId: characters[1].id,
      strategyId: "other-character",
      passedGate: true,
      novelFromBaseline: true,
      strategyWeights: baseWeights
    }
  ];
  assert.equal(characterQualifiedComplete(rows, character, 0.18, 1), true);
  assert.equal(characterQualifiedComplete(rows, character, 0.18, 2), false);
  assert.equal(characterQualifiedComplete(rows, character, 0, 2), true);
});

test("final shortlist merges GA, CEM, and RL candidates by character", () => {
  const character = characters[0];
  const makeWeights = value => {
    const weights = basicStrategyWeights();
    weights.movement.safePath = value;
    weights.movement.fastestArrival = 3 - value;
    return weights;
  };
  const gaRow = {
    characterId: character.id,
    strategyId: "ga-candidate",
    passedGate: true,
    novelFromBaseline: true,
    games: 10,
    wins: 7,
    losses: 3,
    draws: 0,
    winRate: 0.7,
    outcomeWinRate: 0.7,
    reward: 0.65,
    strategyWeights: makeWeights(1.2)
  };
  const cemRow = {
    characterId: character.id,
    strategyId: "cem-candidate",
    passedGate: true,
    novelFromBaseline: true,
    games: 10,
    wins: 6,
    losses: 4,
    draws: 0,
    winRate: 0.6,
    outcomeWinRate: 0.6,
    reward: 0.55,
    strategyWeights: makeWeights(1.6)
  };
  const rlRow = {
    characterId: character.id,
    strategyId: "rl-candidate",
    games: 10,
    wins: 5,
    losses: 5,
    draws: 0,
    winRate: 0.5,
    outcomeWinRate: 0.5,
    reward: 0.5,
    strategyWeights: makeWeights(2)
  };
  const shortlist = buildFinalShortlist({
    characters: [character],
    gaRows: [gaRow],
    cemRows: [cemRow],
    rlBest: [rlRow],
    limit: 2,
    minDistance: 0
  });
  assert.equal(shortlist.rows.length, 2);
  assert.deepEqual(shortlist.rows.map(row => row.finalSource), ["ga", "cem"]);
  assert.deepEqual(shortlist.rows.map(row => row.finalRank), [1, 2]);
});

test("basic strategy weights are fixed and not role-adjusted", () => {
  const weights = basicStrategyWeights();
  assert.deepEqual(weights.movement, { safePath: 0, leastDamage: 0, fastestArrival: 3 });
  assert.deepEqual(weights.food, {
    fastestArrival: 3,
    ownDeficit: 0,
    opponentDeficit: 0,
    ownPreferred: 0,
    opponentPreferred: 0
  });
  assert.deepEqual(weights.skillAllocation, { preferSmall: 1, preferBig: 1 });
  assert.equal(weights.castTiming.nearFullEnergy, 3);
  assert.equal(weights.castTiming.opponentDebuffed, 3);
  assert.deepEqual(weights.castTarget, { targetHead: 3, bodyCluster: 0, targetNearestFood: 0 });
  assert.deepEqual(weights.castDirection, {
    selfHeadToOpponentHead: 0,
    opponentBodyLongestAxis: 0,
    opponentHeadToNearestFood: 3
  });
  assert.deepEqual(makeBasicPolicy("gu_king").strategyWeights, weights);
  assert.deepEqual(makeBasicPolicy("dragon").strategyWeights, weights);
  assert.deepEqual(makeBasicPolicy("moray").strategyWeights.castDirection, {
    selfHeadToOpponentHead: 0,
    opponentBodyLongestAxis: 3,
    opponentHeadToNearestFood: 0
  });
  assert.deepEqual(makeBasicPolicy("lobster").strategyWeights.castDirection, {
    selfHeadToOpponentHead: 3,
    opponentBodyLongestAxis: 0,
    opponentHeadToNearestFood: 0
  });
});

test("high AI strategy parser accepts object arrays and raw maps", () => {
  const dragonWeights = { movement: { safePath: 0.2 } };
  const morayWeights = { movement: { safePath: 2.4 } };
  const lobsterWeights = { movement: { safePath: 1.4 } };
  assert.deepEqual(highAiStrategiesFromData({
    strategies: {
      dragon: { strategyId: "dragon-best", strategyWeights: dragonWeights },
      universal: { strategyWeights: { movement: { safePath: 3 } } }
    }
  }), { dragon: dragonWeights });
  assert.deepEqual(highAiStrategiesFromData({
    bestStrategies: [
      { characterId: "moray", strategyWeights: morayWeights },
      { characterId: "universal", strategyWeights: { movement: { safePath: 3 } } }
    ]
  }), { moray: morayWeights });
  assert.deepEqual(highAiStrategiesFromData({
    lobster: lobsterWeights
  }), { lobster: lobsterWeights });
});

test("AI strategy gate falls back to the basic baseline when no candidate wins decisively", () => {
  const character = characterById.get("dragon");
  const ranked = evaluateCharacterRound({
    balance,
    character,
    population: [
      {
        id: "same-as-basic-candidate",
        strategyWeights: basicStrategyWeights()
      }
    ],
    mirrorRuns: 2,
    seed: "gate-fallback-test",
    round: 1
  });
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].id, BASIC_STRATEGY_ID);
  assert.equal(ranked[0].gatePassed, true);
  assert.ok(ranked[0].gateOutcomeWinRate >= 0);
  assert.ok(ranked[0].gateOutcomeWinRate <= 1);
  assert.deepEqual(ranked[0].strategyWeights, basicStrategyWeights());
});

test("high difficulty applies character-specific default strategy weights", () => {
  const tunedBalance = JSON.parse(JSON.stringify(balance));
  tunedBalance.highAiStrategies = {
    dragon: {
      movement: { safePath: 0.25, leastDamage: 0.5, fastestArrival: 0.75 },
      food: { fastestArrival: 0.5 },
      skillAllocation: { preferSmall: 2.5, preferBig: 0.25 },
      castTiming: { lethal: 3 }
    }
  };
  const state = createMatchState({
    balance: tunedBalance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("dragon"),
    computerModel: { aiDifficulty: "high", pathPrecision: 1, aimPrecision: 1 }
  });
  assert.equal(state.fighters.player.policy.strategyWeights.movement.safePath, 1.2);
  assert.equal(state.fighters.computer.policy.strategyWeights.movement.safePath, 0.25);
});

test("extreme difficulty applies character-specific best strategy weights", () => {
  const tunedBalance = JSON.parse(JSON.stringify(balance));
  tunedBalance.highAiStrategies = {
    dragon: {
      movement: { safePath: 0.25, leastDamage: 0.5, fastestArrival: 0.75 }
    }
  };
  tunedBalance.extremeAiStrategies = {
    dragon: {
      movement: { safePath: 2.75, leastDamage: 0.5, fastestArrival: 0.75 },
      food: { fastestArrival: 0.5 },
      skillAllocation: { preferSmall: 2.5, preferBig: 0.25 },
      castTiming: { lethal: 3 }
    }
  };
  const state = createMatchState({
    balance: tunedBalance,
    playerCharacter: characterById.get("dragon"),
    computerCharacter: characterById.get("dragon"),
    computerModel: { aiDifficulty: "extreme", pathPrecision: 1, aimPrecision: 1 }
  });
  assert.equal(state.fighters.computer.policy.aiDifficulty, "extreme");
  assert.equal(state.fighters.player.policy.strategyWeights.movement.safePath, 1.2);
  assert.equal(state.fighters.computer.policy.strategyWeights.movement.safePath, 2.75);
  assert.ok(state.fighters.computer.policy.strategyWeights.castTarget.targetHead >= 0);
});

test("simulate-balance strategy files select rows by character", () => {
  const strategyFile = {
    strategies: {
      dragon: { strategyId: "dragon-best", strategyWeights: { movement: { safePath: 0.2 } } },
      moray: { strategyId: "moray-best", strategyWeights: { movement: { safePath: 2.4 } } }
    }
  };
  assert.equal(strategyRowForCharacter(strategyFile, "moray").strategyId, "moray-best");
  assert.equal(strategyRowForCharacter(strategyFile, "dragon").strategyId, "dragon-best");
});

test("apply-ai-strategy builds complete character strategy data", () => {
  const rows = characters.map((character, index) => ({
    characterId: character.id,
    strategyId: `${character.id}-best`,
    winRate: index / characters.length,
    strategyWeights: {
      movement: { safePath: 1, leastDamage: 1, fastestArrival: 1 },
      food: { fastestArrival: 1, ownDeficit: 1, opponentDeficit: 1, ownPreferred: 1, opponentPreferred: 1 },
      skillAllocation: { preferSmall: 1, preferBig: 1 },
      castTiming: { lethal: 3, nearFullEnergy: 1, opponentDebuffed: 1, opponentAlmostReady: 1, nearOpponent: 1, farOpponent: 1 }
    }
  }));
  const strategyData = buildStrategyData(rows, characters, "unit-test");
  assert.equal(Object.keys(strategyData.strategies).length, characters.length);
  assert.equal(strategyData.strategies.dragon.strategyId, "dragon-best");
  assert.equal(updateIndex(strategyData, characters), false);
});

const isSlowTest = name => slowTestPatterns.some(pattern => pattern.test(name));
const selectedTests = tests.filter(({ name }) => {
  if (quickMode && isSlowTest(name)) return false;
  if (heavyOnlyMode && !isSlowTest(name)) return false;
  if (filterText && !name.toLowerCase().includes(filterText)) return false;
  return true;
});

async function runSelectedTests() {
  const startedAt = Date.now();
  let failed = 0;
  for (const { name, fn } of selectedTests) {
    try {
      await fn();
      console.log(`ok - ${name}`);
    } catch (error) {
      failed += 1;
      console.error(`not ok - ${name}`);
      console.error(error.stack || error.message);
    }
  }
  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);

  if (failed) {
    console.error(`${failed}/${selectedTests.length} tests failed (${elapsedSec}s).`);
    process.exit(1);
  } else {
    const scope = quickMode || heavyOnlyMode || filterText ? `/${tests.length}` : "";
    console.log(`${selectedTests.length}${scope} tests passed (${elapsedSec}s).`);
    process.exit(0);
  }
}

runSelectedTests();
