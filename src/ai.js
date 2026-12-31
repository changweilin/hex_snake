    const AiRuntime = HexSnakeRuntime;
    const AiRootState = HexSnakeState;
    const AiConfig = AiRootState.config;
    const AiState = AiRootState.game;
    const AiUI = HexSnakeUI;
    const AiGame = AiUI.aiGame;
    const AiStorage = AiRuntime.storage;

    let wrappedDistanceBoardCache = null;
    let activeAiDecisionCache = null;
    let aiPerfEnabledCache = null;
    const aiPerfStats = new Map();

    function isAiPerfEnabled() {
      if (aiPerfEnabledCache !== null) return aiPerfEnabledCache;
      try {
        aiPerfEnabledCache = AiStorage.get("hexSnakeAiPerf") === "1";
      } catch {
        aiPerfEnabledCache = false;
      }
      return aiPerfEnabledCache;
    }

    function recordAiPerf(label, elapsedMs) {
      if (!isAiPerfEnabled()) return;
      const row = aiPerfStats.get(label) || { calls: 0, totalMs: 0, maxMs: 0 };
      row.calls += 1;
      row.totalMs += elapsedMs;
      row.maxMs = Math.max(row.maxMs, elapsedMs);
      aiPerfStats.set(label, row);
      if (label === "chooseAiDirection" && row.calls % 120 === 0) {
        console.table([...aiPerfStats.entries()].map(([name, stats]) => ({
          name,
          calls: stats.calls,
          totalMs: stats.totalMs.toFixed(2),
          avgMs: (stats.totalMs / Math.max(1, stats.calls)).toFixed(3),
          maxMs: stats.maxMs.toFixed(3)
        })));
      }
    }

    function withAiPerf(label, callback) {
      if (!isAiPerfEnabled()) return callback();
      const startedAt = performance.now();
      try {
        return callback();
      } finally {
        recordAiPerf(label, performance.now() - startedAt);
      }
    }

    function createAiDecisionCache(owner, opponent, now) {
      return {
        owner,
        opponent,
        now,
        damageMaps: new Map(),
        foodResourceValues: new Map(),
        occupiedSignatures: new WeakMap(),
        reachableSpaces: new Map(),
        targetBenefits: new Map()
      };
    }

    function withAiDecisionCache(owner, opponent, now, callback) {
      const previous = activeAiDecisionCache;
      activeAiDecisionCache = createAiDecisionCache(owner, opponent, now);
      try {
        return callback();
      } finally {
        activeAiDecisionCache = previous;
      }
    }

    function activeCacheFor(owner, now) {
      return activeAiDecisionCache?.owner === owner && activeAiDecisionCache?.now === now
        ? activeAiDecisionCache
        : null;
    }

    function occupiedBitsetFor(occupied, cache) {
      if (!cache) return null;
      const decisionCache = activeAiDecisionCache;
      if (decisionCache) {
        const existing = decisionCache.occupiedBitsets?.get(occupied);
        if (existing) return existing;
      }
      const words = new Uint32Array(cache.bitsetWords);
      for (const key of occupied) {
        const idx = cache.indexByKey.get(key);
        if (idx !== undefined) {
          words[idx >>> 5] |= 1 << (idx & 31);
        }
      }
      if (decisionCache) {
        if (!decisionCache.occupiedBitsets) decisionCache.occupiedBitsets = new WeakMap();
        decisionCache.occupiedBitsets.set(occupied, words);
      }
      return words;
    }

    function occupiedSignature(occupied) {
      const boardCache = ensureWrappedDistanceBoardCache();
      if (boardCache) {
        if (activeAiDecisionCache) {
          const cached = activeAiDecisionCache.occupiedSignatures.get(occupied);
          if (cached) return cached;
        }
        const words = occupiedBitsetFor(occupied, boardCache);
        let signature = "";
        for (let i = 0; i < words.length; i += 1) {
          if (i > 0) signature += ",";
          signature += words[i].toString(36);
        }
        if (activeAiDecisionCache) activeAiDecisionCache.occupiedSignatures.set(occupied, signature);
        return signature;
      }
      if (!activeAiDecisionCache) return [...occupied].sort().join(";");
      const cached = activeAiDecisionCache.occupiedSignatures.get(occupied);
      if (cached) return cached;
      const signature = [...occupied].sort().join(";");
      activeAiDecisionCache.occupiedSignatures.set(occupied, signature);
      return signature;
    }

    function boardCacheSignature() {
      const first = AiState.cells[0] ? AiGame.keyOf(AiState.cells[0]) : "";
      const last = AiState.cells.length ? AiGame.keyOf(AiState.cells[AiState.cells.length - 1]) : "";
      return `${AiState.radius}:${AiState.cells.length}:${first}:${last}`;
    }

    function ensureWrappedDistanceBoardCache() {
      if (!AiState.cells.length) return null;
      const signature = boardCacheSignature();
      if (wrappedDistanceBoardCache?.signature === signature) return wrappedDistanceBoardCache;

      const indexByKey = new Map(AiState.cells.map((cell, index) => [AiGame.keyOf(cell), index]));
      const neighborsByKey = new Map(AiState.cells.map(cell => [
        AiGame.keyOf(cell),
        AiConfig.directions.map((_, direction) => AiGame.nextWrappedCell(cell, direction))
      ]));
      const nearbyOneByKey = new Map(AiState.cells.map(cell => {
        const list = [cell];
        for (let d = 0; d < AiConfig.directions.length; d += 1) {
          const delta = AiConfig.directions[d];
          const nq = cell.q + delta.q;
          const nr = cell.r + delta.r;
          const neighborIndex = indexByKey.get(`${nq},${nr}`);
          if (Number.isInteger(neighborIndex)) list.push(AiState.cells[neighborIndex]);
        }
        return [AiGame.keyOf(cell), list];
      }));
      const distances = AiState.cells.map((source, sourceIndex) => {
        const row = new Uint16Array(AiState.cells.length);
        row.fill(65535);
        row[sourceIndex] = 0;
        const queue = [source];
        for (let index = 0; index < queue.length; index += 1) {
          const current = queue[index];
          const currentDistance = row[indexByKey.get(AiGame.keyOf(current))];
          AiConfig.directions.forEach((_, direction) => {
            const next = AiGame.nextWrappedCell(current, direction);
            const nextIndex = indexByKey.get(AiGame.keyOf(next));
            if (!Number.isInteger(nextIndex) || row[nextIndex] !== 65535) return;
            row[nextIndex] = currentDistance + 1;
            queue.push(next);
          });
        }
        return row;
      });

      const neighborIndices = AiState.cells.map(cell => {
        const list = new Int16Array(AiConfig.directions.length);
        for (let direction = 0; direction < AiConfig.directions.length; direction += 1) {
          const next = AiGame.nextWrappedCell(cell, direction);
          const idx = indexByKey.get(AiGame.keyOf(next));
          list[direction] = Number.isInteger(idx) ? idx : -1;
        }
        return list;
      });
      const bitsetWords = Math.ceil(AiState.cells.length / 32);
      const bfsVisitedEpoch = new Uint32Array(AiState.cells.length);
      const bfsQueue = new Int16Array(AiState.cells.length);
      const bfsDist = new Int16Array(AiState.cells.length);
      const foodMarkEpoch = new Uint32Array(AiState.cells.length);

      wrappedDistanceBoardCache = {
        signature,
        indexByKey,
        neighborsByKey,
        neighborIndices,
        nearbyOneByKey,
        distances,
        bitsetWords,
        bfsVisitedEpoch,
        bfsEpoch: 0,
        bfsQueue,
        bfsDist,
        foodMarkEpoch,
        foodEpoch: 0
      };
      return wrappedDistanceBoardCache;
    }

    function cachedWrappedDistance(start, target) {
      const cache = ensureWrappedDistanceBoardCache();
      if (!cache || !start || !target) return null;
      const startIndex = cache.indexByKey.get(AiGame.keyOf(start));
      const targetIndex = cache.indexByKey.get(AiGame.keyOf(target));
      if (!Number.isInteger(startIndex) || !Number.isInteger(targetIndex)) return null;
      const value = cache.distances[startIndex][targetIndex];
      return value === 65535 ? null : value;
    }

    function nearbyCellsWithinOne(cell) {
      const cache = ensureWrappedDistanceBoardCache();
      return cache?.nearbyOneByKey.get(AiGame.keyOf(cell)) || AiState.cells.filter(candidate => AiGame.hexDistance(candidate, cell) <= 1);
    }

    function neighborCellsFor(cell) {
      const cache = ensureWrappedDistanceBoardCache();
      return cache?.neighborsByKey.get(AiGame.keyOf(cell)) || AiConfig.directions.map((_, direction) => AiGame.nextWrappedCell(cell, direction));
    }

    function nearbyOpenSpace(cell, occupied) {
      return nearbyCellsWithinOne(cell).reduce((count, candidate) => count + (occupied.has(AiGame.keyOf(candidate)) ? 0 : 1), 0);
    }

    function nearestFoodDistance(cell) {
      const foods = AiState.foods;
      if (!foods.length) return Number.POSITIVE_INFINITY;
      let best = Number.POSITIVE_INFINITY;
      for (let i = 0; i < foods.length; i += 1) {
        const d = wrappedDistance(cell, foods[i]);
        if (d < best) best = d;
      }
      return best;
    }

    function wrappedDistance(start, target) {
      if (!start || !target) return Number.POSITIVE_INFINITY;
      if (AiGame.keyOf(start) === AiGame.keyOf(target)) return 0;
      const cachedDistance = cachedWrappedDistance(start, target);
      if (cachedDistance !== null) return cachedDistance;
      const visited = new Set([AiGame.keyOf(start)]);
      const queue = [{ cell: start, distance: 0 }];
      for (let index = 0; index < queue.length; index += 1) {
        const current = queue[index];
        for (let direction = 0; direction < AiConfig.directions.length; direction += 1) {
          const next = AiGame.nextWrappedCell(current.cell, direction);
          const nextKey = AiGame.keyOf(next);
          if (visited.has(nextKey)) continue;
          if (nextKey === AiGame.keyOf(target)) return current.distance + 1;
          visited.add(nextKey);
          queue.push({ cell: next, distance: current.distance + 1 });
        }
      }
      return AiGame.hexDistance(start, target);
    }

    function nearestFoodFor(cell) {
      const foods = AiState.foods;
      if (!foods.length) return null;
      let bestFood = foods[0];
      let bestDist = wrappedDistance(cell, bestFood);
      for (let i = 1; i < foods.length; i += 1) {
        const dist = wrappedDistance(cell, foods[i]);
        if (dist < bestDist) {
          bestDist = dist;
          bestFood = foods[i];
        }
      }
      return bestFood;
    }

    function randomItem(items) {
      return items[Math.floor(Math.random() * items.length)];
    }

    const aiProfiles = {
      dragon: { preferredFood: "balanced" },
      sandworm: { preferredFood: "fat" },
      quetzal: { preferredFood: "fiber" },
      moray: { preferredFood: "carb" },
      lobster: { preferredFood: "protein" },
      gu_king: { preferredFood: "black" }
    };

    const aiLookaheadDepth = 3;
    const aiLookaheadBeamWidth = 3;
    const aiLookaheadFutureDiscount = 0.65;
    const foodRaceTieWindow = 0.05;

    const baselineHighAiStrategyWeightsByCharacter = {
      dragon: {
        movement: { safePath: 0, leastDamage: 0, fastestArrival: 3 },
        food: { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 },
        skillAllocation: { preferSmall: 1, preferBig: 1 },
        castTiming: { lethal: 3, nearFullEnergy: 3, opponentDebuffed: 3, opponentAlmostReady: 0, nearOpponent: 0, farOpponent: 0 },
        castTarget: { targetHead: 3, bodyCluster: 0, targetNearestFood: 0 },
        castDirection: { selfHeadToOpponentHead: 0, opponentBodyLongestAxis: 0, opponentHeadToNearestFood: 3 }
      },
      sandworm: {
        movement: { safePath: 0, leastDamage: 0, fastestArrival: 3 },
        food: { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 },
        skillAllocation: { preferSmall: 1, preferBig: 1 },
        castTiming: { lethal: 3, nearFullEnergy: 3, opponentDebuffed: 3, opponentAlmostReady: 0, nearOpponent: 0, farOpponent: 0 },
        castTarget: { targetHead: 3, bodyCluster: 0, targetNearestFood: 0 },
        castDirection: { selfHeadToOpponentHead: 0, opponentBodyLongestAxis: 0, opponentHeadToNearestFood: 3 }
      },
      quetzal: {
        movement: { safePath: 0, leastDamage: 0, fastestArrival: 3 },
        food: { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 },
        skillAllocation: { preferSmall: 1, preferBig: 1 },
        castTiming: { lethal: 3, nearFullEnergy: 3, opponentDebuffed: 3, opponentAlmostReady: 0, nearOpponent: 0, farOpponent: 0 },
        castTarget: { targetHead: 3, bodyCluster: 0, targetNearestFood: 0 },
        castDirection: { selfHeadToOpponentHead: 0, opponentBodyLongestAxis: 0, opponentHeadToNearestFood: 3 }
      },
      moray: {
        movement: { safePath: 0, leastDamage: 0, fastestArrival: 3 },
        food: { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 },
        skillAllocation: { preferSmall: 1, preferBig: 1 },
        castTiming: { lethal: 3, nearFullEnergy: 3, opponentDebuffed: 3, opponentAlmostReady: 0, nearOpponent: 0, farOpponent: 0 },
        castTarget: { targetHead: 3, bodyCluster: 0, targetNearestFood: 0 },
        castDirection: { selfHeadToOpponentHead: 0, opponentBodyLongestAxis: 3, opponentHeadToNearestFood: 0 }
      },
      lobster: {
        movement: { safePath: 0, leastDamage: 0, fastestArrival: 3 },
        food: { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 },
        skillAllocation: { preferSmall: 1, preferBig: 1 },
        castTiming: { lethal: 3, nearFullEnergy: 3, opponentDebuffed: 3, opponentAlmostReady: 0, nearOpponent: 0, farOpponent: 0 },
        castTarget: { targetHead: 3, bodyCluster: 0, targetNearestFood: 0 },
        castDirection: { selfHeadToOpponentHead: 3, opponentBodyLongestAxis: 0, opponentHeadToNearestFood: 0 }
      },
      gu_king: {
        movement: { safePath: 0, leastDamage: 0, fastestArrival: 3 },
        food: { fastestArrival: 3, ownDeficit: 0, opponentDeficit: 0, ownPreferred: 0, opponentPreferred: 0 },
        skillAllocation: { preferSmall: 1, preferBig: 1 },
        castTiming: { lethal: 3, nearFullEnergy: 3, opponentDebuffed: 3, opponentAlmostReady: 0, nearOpponent: 0, farOpponent: 0 },
        castTarget: { targetHead: 3, bodyCluster: 0, targetNearestFood: 0 },
        castDirection: { selfHeadToOpponentHead: 0, opponentBodyLongestAxis: 0, opponentHeadToNearestFood: 3 }
      }
    };
    let highAiStrategyWeightsByCharacter = { ...baselineHighAiStrategyWeightsByCharacter };
    let extremeAiStrategyWeightsByCharacter = { ...baselineHighAiStrategyWeightsByCharacter };

    function highAiStrategiesFromData(file) {
      const rows = file?.strategies || file?.bestStrategies || file;
      if (Array.isArray(rows)) {
        return Object.fromEntries(rows
          .filter(row => row?.characterId && row.characterId !== "universal")
          .map(row => [row.characterId, row.strategyWeights || row]));
      }
      if (rows && typeof rows === "object") {
        return Object.fromEntries(Object.entries(rows)
          .filter(([characterId]) => characterId !== "universal")
          .map(([characterId, row]) => [characterId, row?.strategyWeights || row]));
      }
      return {};
    }

    function isHighAiDifficulty() {
      return AiState.computerDifficulty === "high" || AiState.computerDifficulty === "extreme";
    }

    async function loadAiStrategyFile(source, fallbackWeights, label) {
      try {
        const response = await fetch(source, { cache: "no-store" });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const nextWeights = highAiStrategiesFromData(await response.json());
        if (!Object.keys(nextWeights).length) throw new Error("No character strategy weights found.");
        return {
          ...fallbackWeights,
          ...nextWeights
        };
      } catch (error) {
        console.warn(`Using built-in ${label} AI strategies: ${error.message}`);
        return { ...fallbackWeights };
      }
    }

    async function loadHighAiStrategyConfig() {
      highAiStrategyWeightsByCharacter = await loadAiStrategyFile(
        "data/high-ai-strategies.json",
        baselineHighAiStrategyWeightsByCharacter,
        "high"
      );
      extremeAiStrategyWeightsByCharacter = await loadAiStrategyFile(
        "data/extreme-ai-strategies.json",
        baselineHighAiStrategyWeightsByCharacter,
        "extreme"
      );
    }
    function ultimateSetting(characterId, key, fallback) {
      const value = AiConfig.attackUltimateBalance?.[characterId]?.[key];
      return Number.isFinite(value) ? value : fallback;
    }

    function ultimateDamageMultiplier(characterId) {
      return ultimateSetting(characterId, "damageMultiplier", 1);
    }

    function bigAttackUsesDrawnDirection(characterId) {
      return characterId === "moray" || characterId === "lobster";
    }

    function shouldUseControlPadAttackDirection() {
      return AiState.selectedAttackProfile === "big" && bigAttackUsesDrawnDirection(AiUI.characterFor("player").id);
    }

    function defaultAiStrategyWeights() {
      return {
        movement: {
          safePath: isHighAiDifficulty() ? 1.6 : AiState.computerDifficulty === "low" ? 0.9 : 1.2,
          leastDamage: isHighAiDifficulty() ? 1.3 : 1,
          fastestArrival: AiState.computerDifficulty === "low" ? 1.3 : 1
        },
        food: {
          fastestArrival: 1,
          ownDeficit: 0.8,
          opponentDeficit: isHighAiDifficulty() ? 1.5 : 0.45,
          ownPreferred: isHighAiDifficulty() ? 1.1 : 0.75,
          opponentPreferred: isHighAiDifficulty() ? 1.4 : 0.35
        },
        skillAllocation: {
          preferSmall: AiState.computerDifficulty === "low" ? 2.1 : isHighAiDifficulty() ? 0.45 : 1,
          preferBig: isHighAiDifficulty() ? 2.1 : AiState.computerDifficulty === "low" ? 0.45 : 1
        },
        castTiming: {
          lethal: 3,
          nearFullEnergy: 0.75,
          opponentDebuffed: AiState.computerDifficulty === "low" ? 0.4 : 1.25,
          opponentAlmostReady: isHighAiDifficulty() ? 1.2 : 0.65,
          nearOpponent: isHighAiDifficulty() ? 1.15 : 0.85,
          farOpponent: isHighAiDifficulty() ? 0.75 : 0.35
        },
        castTarget: {
          targetHead: 1.3,
          bodyCluster: isHighAiDifficulty() ? 1.2 : 0.8,
          targetNearestFood: isHighAiDifficulty() ? 0.8 : 0.5
        },
        castDirection: {
          selfHeadToOpponentHead: 1.4,
          opponentBodyLongestAxis: isHighAiDifficulty() ? 1.1 : 0.7,
          opponentHeadToNearestFood: isHighAiDifficulty() ? 0.8 : 0.4
        }
      };
    }

    function mergeAiWeights(defaults, provided = {}) {
      return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => {
        const value = Number(provided[key]);
        return [key, Number.isFinite(value) ? Math.min(3, Math.max(0, value)) : fallback];
      }));
    }

    function normalizeAiStrategyWeights(provided = {}) {
      const defaults = defaultAiStrategyWeights();
      return {
        movement: mergeAiWeights(defaults.movement, provided.movement),
        food: mergeAiWeights(defaults.food, provided.food),
        skillAllocation: mergeAiWeights(defaults.skillAllocation, provided.skillAllocation),
        castTiming: mergeAiWeights(defaults.castTiming, provided.castTiming),
        castTarget: mergeAiWeights(defaults.castTarget, provided.castTarget),
        castDirection: mergeAiWeights(defaults.castDirection, provided.castDirection)
      };
    }

    function aiProfileFor(owner) {
      const character = AiUI.characterFor(owner);
      return aiProfiles[character.id] || { preferredFood: character.foodPreference };
    }

    function aiStrategyWeightsFor(owner) {
      if (!isHighAiDifficulty()) return defaultAiStrategyWeights();
      const strategyWeightsByCharacter = AiState.computerDifficulty === "extreme"
        ? extremeAiStrategyWeightsByCharacter
        : highAiStrategyWeightsByCharacter;
      return normalizeAiStrategyWeights(strategyWeightsByCharacter[AiUI.characterFor(owner).id]);
    }

    function ownerSnake(owner) {
      return owner === "player" ? AiState.snake : AiState.computerSnake;
    }

    function ownerStock(owner) {
      return owner === "player" ? AiState.playerStock : AiState.computerStock;
    }

    function ownerHead(owner) {
      return ownerSnake(owner)[0];
    }

    function arrivalTimeForDistance(owner, distance, now) {
      if (!Number.isFinite(distance)) return Number.POSITIVE_INFINITY;
      const interval = AiUI.moveIntervalFor(owner, now);
      const baseInterval = Number.isFinite(AiConfig.baseStepMs) && AiConfig.baseStepMs > 0 ? AiConfig.baseStepMs : 1;
      return distance * ((Number.isFinite(interval) ? interval : baseInterval) / baseInterval);
    }

    function foodTypeIdsForValue(food) {
      const types = food?.types || [];
      if (types.includes("black")) return AiConfig.foodTypes.map(type => type.id);
      return types.filter(type => AiConfig.foodTypes.some(foodType => foodType.id === type));
    }

    function foodExpectedStockGain(food) {
      const types = food?.types || [];
      if (types.includes("black")) return 1;
      return types.length > 1 ? AiConfig.dualColorStockGain : AiConfig.singleColorStockGain;
    }

    function foodGainPerType(food, normalizedTypes) {
      const types = food?.types || [];
      if (types.includes("black")) return 1 / Math.max(1, normalizedTypes.length);
      return foodExpectedStockGain(food);
    }

    function projectedAmmoAfterFood(owner, food) {
      let ammo = AiUI.ammoFor(owner);
      let charge = AiUI.ammoChargeFor(owner) + ((food?.types || []).includes("black") ? AiConfig.blackFoodEnergy : AiConfig.foodEnergy);
      if (charge >= AiConfig.attackNeedTotal) {
        if (ammo < AiConfig.maxAmmo) {
          ammo = Math.min(AiConfig.maxAmmo, ammo + 1);
          charge = 0;
        } else {
          charge = AiConfig.attackNeedTotal;
        }
      }
      return { ammo, charge };
    }

    function projectedStockAfterFood(stock, food) {
      const projected = { ...stock };
      const normalizedTypes = foodTypeIdsForValue(food);
      const gain = foodGainPerType(food, normalizedTypes);
      normalizedTypes.forEach(type => {
        projected[type] = Math.min(AiConfig.maxFoodStock, (projected[type] || 0) + gain);
      });
      return projected;
    }

    function canAttackWithResources(stock, ammo, profile = "big") {
      if (ammo < AiUI.attackBombCost(profile)) return false;
      const cost = AiUI.attackFoodCost(profile);
      if (profile === "small") {
        const highest = AiConfig.foodTypes.reduce((best, type) => Math.max(best, stock[type.id] || 0), 0);
        return highest >= cost;
      }
      return AiConfig.foodTypes.every(type => (stock[type.id] || 0) >= cost);
    }

    function foodResourceValueFor(owner, food) {
      const cache = activeAiDecisionCache;
      const cacheKey = food ? `${owner}:${AiGame.keyOf(food)}` : null;
      if (cache && cacheKey && cache.foodResourceValues.has(cacheKey)) {
        return cache.foodResourceValues.get(cacheKey);
      }
      const stock = ownerStock(owner);
      const projectedStock = projectedStockAfterFood(stock, food);
      const projectedAmmo = projectedAmmoAfterFood(owner, food);
      const normalizedTypes = foodTypeIdsForValue(food);
      const expectedStockGain = foodExpectedStockGain(food);
      const actualStockGain = normalizedTypes.reduce((sum, type) => sum + Math.max(0, (projectedStock[type] || 0) - (stock[type] || 0)), 0);
      const stockValue = normalizedTypes.reduce((sum, type) => {
        const before = stock[type] || 0;
        const gained = Math.max(0, (projectedStock[type] || 0) - before);
        const roomRatio = Math.max(0, AiConfig.maxFoodStock - before) / Math.max(1, AiConfig.maxFoodStock);
        const bigGap = Math.max(0, AiUI.attackFoodCost("big") - before);
        return sum + gained * (1 + roomRatio + (bigGap > 0 ? 0.85 : 0));
      }, 0);
      const beforeAmmo = AiUI.ammoFor(owner);
      const beforeCharge = AiUI.ammoChargeFor(owner);
      const bombGain = Math.max(0, projectedAmmo.ammo - beforeAmmo);
      const chargeGain = Math.max(0, projectedAmmo.charge - beforeCharge) / Math.max(1, AiConfig.attackNeedTotal);
      const energyValue = bombGain * 2.2 + chargeGain * 1.4;
      const smallReady = !AiUI.canAttack(owner, "small") && canAttackWithResources(projectedStock, projectedAmmo.ammo, "small") ? 2.1 : 0;
      const bigReady = !AiUI.canAttack(owner, "big") && canAttackWithResources(projectedStock, projectedAmmo.ammo, "big") ? 3.2 : 0;
      const overflowPenalty = Math.max(0, expectedStockGain - actualStockGain) * 0.45
        + (beforeAmmo >= AiConfig.maxAmmo && beforeCharge >= AiConfig.attackNeedTotal ? 0.9 : 0);
      const value = Math.max(0, 0.5 + stockValue + energyValue + smallReady + bigReady - overflowPenalty);
      if (cache && cacheKey) cache.foodResourceValues.set(cacheKey, value);
      return value;
    }

    function opponentOf(owner) {
      return owner === "player" ? "computer" : "player";
    }

    function isNoviceComputer() {
      return AiState.computerDifficulty === "novice";
    }

    function aiAvoidsOpponentBody() {
      const ignoreBodyChance = { novice: 0.55, low: 0.35, medium: 0, high: 0, extreme: 0 }[AiState.computerDifficulty] ?? 0;
      return Math.random() >= ignoreBodyChance;
    }

    function computerCanGrow() {
      return !isNoviceComputer();
    }

    function computerCanUseAttack() {
      return !isNoviceComputer();
    }

    function ownerStunUntil(owner) {
      return owner === "player" ? AiState.playerStunUntil : AiState.computerStunUntil;
    }

    function ownerSlowUntil(owner) {
      return owner === "player" ? AiState.playerSlowUntil : AiState.computerSlowUntil;
    }

    function ownerCollisionParalysis(owner) {
      return owner === "player" ? AiState.playerCollisionParalysisMs : AiState.computerCollisionParalysisMs;
    }

    function ownerHp(owner) {
      return owner === "player" ? AiState.playerHp : AiState.computerHp;
    }

    function isOwnerUnderground(owner, now) {
      if (AiUI.characterFor(owner).id !== "sandworm") return false;
      const from = owner === "player" ? AiState.playerUndergroundFrom : AiState.computerUndergroundFrom;
      const until = owner === "player" ? AiState.playerUndergroundUntil : AiState.computerUndergroundUntil;
      return Boolean(from && now >= from && now <= until);
    }

    function updateAiVisibilityMemory(now) {
      if (AiState.snake && !isOwnerUnderground("player", now)) {
        AiState.lastVisiblePlayerSnake = AiState.snake.map(segment => ({ ...segment }));
        AiState.lastVisiblePlayerDir = AiState.dir;
      }
      if (AiState.computerSnake && !isOwnerUnderground("computer", now)) {
        AiState.lastVisibleComputerSnake = AiState.computerSnake.map(segment => ({ ...segment }));
        AiState.lastVisibleComputerDir = AiState.computerDir;
      }
    }

    function perceivedSnakeFor(observer, target, now) {
      if (!isOwnerUnderground(target, now)) return ownerSnake(target);
      const remembered = target === "player" ? AiState.lastVisiblePlayerSnake : AiState.lastVisibleComputerSnake;
      return remembered.length ? remembered : ownerSnake(target).map(segment => ({ ...segment }));
    }

    function perceivedDirectionFor(target, now) {
      if (!isOwnerUnderground(target, now)) return target === "player" ? AiState.nextDir : AiState.computerDir;
      return target === "player" ? AiState.lastVisiblePlayerDir : AiState.lastVisibleComputerDir;
    }

    function hasOpponentDebuff(owner, now) {
      const opponent = opponentOf(owner);
      return now < ownerStunUntil(opponent) || now < ownerSlowUntil(opponent) || ownerCollisionParalysis(opponent) > 0;
    }

    function hasResourcePressure(owner) {
      const stock = ownerStock(owner);
      const nearStockCap = AiConfig.foodTypes.some(type => stock[type.id] >= AiConfig.maxFoodStock - 2);
      return nearStockCap || hasFullBombsAndNearFullEnergy(owner);
    }

    function hasFullBombsAndNearFullEnergy(owner) {
      return AiUI.ammoFor(owner) >= AiConfig.maxAmmo && AiUI.ammoChargeFor(owner) >= AiConfig.attackNeedTotal - 1;
    }

    function strongestVisibleDamage(owner, profile, now) {
      const opponent = opponentOf(owner);
      const stock = ownerStock(owner);
      const stats = AiGame.attackStats(stock, profile);
      const targetSnake = perceivedSnakeFor(owner, opponent, now);
      const head = targetSnake[0];
      const candidates = cellsWithinDistance(head, 0, Math.max(1, Math.ceil(stats.radius + 1)));
      return candidates.reduce((best, cell) => Math.max(best, AiGame.damageSnake(targetSnake, cell, stats.radius, stats.damage)), 0);
    }

    function shouldUseBigAttack(owner, now) {
      if (!AiUI.canAttack(owner, "big")) return false;
      if (AiState.computerDifficulty === "low") {
        const distance = AiGame.hexDistance(ownerHead(owner), perceivedSnakeFor(owner, opponentOf(owner), now)[0]);
        return !AiUI.canAttack(owner, "small") || hasResourcePressure(owner) || lateGameSkillPhase(owner, now) >= 0.86 || (distance <= 2 && Math.random() < 0.35) || Math.random() < 0.18;
      }
      if (AiState.computerDifficulty === "medium" || isHighAiDifficulty()) {
        const lethal = strongestVisibleDamage(owner, "big", now) >= ownerHp(opponentOf(owner));
        return hasOpponentDebuff(owner, now) || lethal || hasResourcePressure(owner) || lateGameSkillPhase(owner, now) >= 0.78;
      }
      return false;
    }

    function isLethalAttack(owner, profile, now) {
      return AiUI.canAttack(owner, profile) && strongestVisibleDamage(owner, profile, now) >= ownerHp(opponentOf(owner));
    }

    function attackResourceCost(profile = "big") {
      const foodMultiplier = profile === "small" ? 1 : AiConfig.foodTypes.length;
      return AiUI.attackFoodCost(profile) * foodMultiplier + AiUI.attackBombCost(profile) * AiConfig.foodTypes.length;
    }

    function clampAiRatio(value) {
      return Math.min(1, Math.max(0, value));
    }

    function lateGameSkillPhase(owner, now) {
      const stock = ownerStock(owner);
      const bigFoodCost = AiUI.attackFoodCost("big");
      const averageStockRatio = AiConfig.foodTypes.reduce((sum, type) => sum + (stock[type.id] || 0), 0)
        / Math.max(1, AiConfig.foodTypes.length * AiConfig.maxFoodStock);
      const surplusRatio = AiConfig.foodTypes.reduce((sum, type) => sum + Math.max(0, (stock[type.id] || 0) - bigFoodCost), 0)
        / Math.max(1, AiConfig.foodTypes.length * (AiConfig.maxFoodStock - bigFoodCost));
      const bombReserveRatio = Math.max(0, AiUI.ammoFor(owner) - AiUI.attackBombCost("big"))
        / Math.max(1, AiConfig.maxAmmo - AiUI.attackBombCost("big"));
      const cappedEnergyRatio = AiUI.ammoFor(owner) >= AiConfig.maxAmmo
        ? AiUI.ammoChargeFor(owner) / Math.max(1, AiConfig.attackNeedTotal)
        : 0;
      const timeRatio = clampAiRatio((now - 30000) / 90000);
      const opponent = opponentOf(owner);
      const opponentSnake = perceivedSnakeFor(owner, opponent, now);
      const opponentMaxHp = Math.max(1, AiUI.maxHpForSnake(opponentSnake));
      const opponentMissingHpRatio = clampAiRatio(1 - ownerHp(opponent) / opponentMaxHp);
      return clampAiRatio(
        averageStockRatio * 0.35
        + surplusRatio * 0.45
        + bombReserveRatio * 0.18
        + cappedEnergyRatio * 0.12
        + timeRatio * 0.25
        + opponentMissingHpRatio * 0.25
        + (hasResourcePressure(owner) ? 0.18 : 0)
      );
    }

    function bigAttackReadiness(owner) {
      const stock = ownerStock(owner);
      const bigFoodCost = AiUI.attackFoodCost("big");
      const stockReadiness = AiConfig.foodTypes.reduce((sum, type) => {
        return sum + clampAiRatio((stock[type.id] || 0) / Math.max(1, bigFoodCost));
      }, 0) / Math.max(1, AiConfig.foodTypes.length);
      const weakestStockReadiness = AiConfig.foodTypes.reduce((best, type) => {
        return Math.min(best, clampAiRatio((stock[type.id] || 0) / Math.max(1, bigFoodCost)));
      }, 1);
      const ammoReadiness = clampAiRatio((AiUI.ammoFor(owner) + AiUI.ammoChargeFor(owner) / Math.max(1, AiConfig.attackNeedTotal)) / Math.max(1, AiUI.attackBombCost("big")));
      return Math.min(ammoReadiness, weakestStockReadiness * 0.7 + stockReadiness * 0.3);
    }

    function shouldSaveSmallForBig(owner, now) {
      if (!AiUI.canAttack(owner, "small") || AiUI.canAttack(owner, "big")) return false;
      if (isLethalAttack(owner, "small", now)) return false;
      const stock = ownerStock(owner);
      const bigFoodCost = AiUI.attackFoodCost("big");
      const readiness = bigAttackReadiness(owner);
      const preparationTime = clampAiRatio((now - 15000) / 45000);
      const stockReadyForBig = AiConfig.foodTypes.every(type => (stock[type.id] || 0) >= bigFoodCost);
      if (stockReadyForBig && AiUI.ammoFor(owner) >= AiUI.attackBombCost("small") && preparationTime >= 0.2) return true;
      return readiness >= 0.72 && (preparationTime >= 0.25 || lateGameSkillPhase(owner, now) >= 0.22);
    }

    function skillPhaseBias(owner, profile, now) {
      const phase = lateGameSkillPhase(owner, now);
      if (profile === "small") {
        return (1 - phase) * 1.8 - (AiUI.canAttack(owner, "big") ? phase * 2.8 : 0);
      }
      return phase * 5.2 - (1 - phase) * 1.8 + (hasResourcePressure(owner) ? 1 : 0);
    }

    function opponentAlmostReady(owner) {
      const opponent = opponentOf(owner);
      const stock = ownerStock(opponent);
      if (AiUI.canAttack(opponent, "small") || AiUI.canAttack(opponent, "big")) return true;
      const highestType = AiUI.highestStockFoodType(stock);
      const stockClose = highestType && (stock[highestType.id] || 0) >= Math.max(0, AiUI.attackFoodCost("small") - 1);
      const ammoClose = AiUI.ammoFor(opponent) >= AiUI.attackBombCost("small") || AiUI.ammoChargeFor(opponent) >= AiConfig.attackNeedTotal - 1;
      return stockClose || ammoClose;
    }

    function castTimingScore(owner, profile, now) {
      const weights = aiStrategyWeightsFor(owner).castTiming;
      const opponent = opponentOf(owner);
      const distance = AiGame.hexDistance(ownerHead(owner), perceivedSnakeFor(owner, opponent, now)[0]);
      let score = 0;
      if (isLethalAttack(owner, profile, now)) score += weights.lethal * 3;
      if (hasFullBombsAndNearFullEnergy(owner)) score += weights.nearFullEnergy;
      if (hasOpponentDebuff(owner, now)) score += weights.opponentDebuffed;
      if (opponentAlmostReady(owner)) score += weights.opponentAlmostReady;
      if (distance <= 3) score += weights.nearOpponent * (4 - distance) / 3;
      if (distance >= 5) score += weights.farOpponent * Math.min(1, (distance - 4) / 4);
      return score;
    }

    function attackExpectedValue(owner, profile, target, targetWeight, now, damageOverride = null) {
      const opponent = opponentOf(owner);
      const stats = AiGame.attackStats(ownerStock(owner), profile);
      const targetSnake = perceivedSnakeFor(owner, opponent, now);
      const damage = damageOverride ?? attackTargetDamage(targetSnake, target, stats.radius, stats.damage);
      const cappedDamage = Math.min(damage, ownerHp(opponent));
      const overkill = Math.max(0, damage - ownerHp(opponent));
      const allocation = aiStrategyWeightsFor(owner).skillAllocation;
      const allocationScore = profile === "small" ? allocation.preferSmall : allocation.preferBig;
      const resourcePenalty = attackResourceCost(profile) * (profile === "big" ? 0.34 : 0.24);
      const controlValue = AiGame.attackHitStunChances(ownerStock(owner)).body * 1.4 + (hasOpponentDebuff(owner, now) ? 0.75 : 0);
      return cappedDamage * 1.15
        + targetWeight * 0.6
        + castTimingScore(owner, profile, now)
        + allocationScore
        + skillPhaseBias(owner, profile, now)
        + controlValue
        + (damage > 0 ? 0.6 : -2.5)
        - resourcePenalty
        - overkill * 0.35;
    }

    function highAttackTargetRows(owner, profile, now) {
      const opponent = opponentOf(owner);
      const targetSnake = perceivedSnakeFor(owner, opponent, now);
      const targetHead = targetSnake[0];
      const stats = AiGame.attackStats(ownerStock(owner), profile);
      const maxDamageTarget = bestBodyClusterTarget(targetSnake, stats) || targetHead;
      const weights = aiStrategyWeightsFor(owner).castTarget;
      const nearestFood = nearestFoodFor(targetHead);
      if (profile === "big" && AiUI.characterFor(owner).id === "moray") {
        const plan = chooseMorayLineAttackPlan(owner, now);
        const target = plan.target || targetHead;
        const weight = Math.max(weights.targetHead, weights.bodyCluster, nearestFood ? weights.targetNearestFood : 0);
        const damage = morayLinePlanDamage(owner, plan, now);
        const expectedValue = attackExpectedValue(owner, profile, target, weight, now, damage);
        return [{
          target,
          weight,
          damage,
          expectedValue,
          targetScore: expectedValue + damage * 1.1 + weight * 1.2 + (damage <= 0 ? weight * 5 : 0)
        }];
      }
      const seen = new Set();
      return [
        { target: targetHead, weight: weights.targetHead },
        { target: maxDamageTarget, weight: weights.bodyCluster },
        { target: nearestFood || targetHead, weight: nearestFood ? weights.targetNearestFood : 0 }
      ]
        .filter(item => item.target && !seen.has(AiGame.keyOf(item.target)) && seen.add(AiGame.keyOf(item.target)))
        .map(item => {
          const damage = attackTargetDamage(targetSnake, item.target, stats.radius, stats.damage);
          return {
            target: item.target,
            weight: item.weight,
            damage,
            expectedValue: attackExpectedValue(owner, profile, item.target, item.weight, now, damage)
          };
        })
        .map(row => ({
          ...row,
          targetScore: row.expectedValue + row.damage * 1.1 + row.weight * 1.2 + (row.damage <= 0 ? row.weight * 5 : 0)
        }))
        .sort((a, b) => {
          if (a.targetScore !== b.targetScore) return b.targetScore - a.targetScore;
          if (a.damage !== b.damage) return b.damage - a.damage;
          return wrappedDistance(targetHead, a.target) - wrappedDistance(targetHead, b.target);
        });
    }

    function attackProfileThreshold(profile) {
      return profile === "big" ? 4.2 : 4.5;
    }

    function chooseAiAttackProfile(owner, now) {
      if (isNoviceComputer()) return null;
      const lethalProfiles = ["small", "big"].filter(profile => isLethalAttack(owner, profile, now));
      const lethal = lethalProfiles.includes("big") && lateGameSkillPhase(owner, now) >= 0.55
        ? "big"
        : lethalProfiles.sort((a, b) => attackResourceCost(a) - attackResourceCost(b))[0];
      if (lethal) return lethal;
      if (AiState.computerDifficulty === "low" && shouldUseBigAttack(owner, now)) return "big";

      if (isHighAiDifficulty()) {
        const available = ["small", "big"]
          .filter(profile => AiUI.canAttack(owner, profile))
          .filter(profile => profile !== "small" || !shouldSaveSmallForBig(owner, now));
        if (!available.length) return null;
        const scored = available.map(profile => {
          const bestTarget = highAttackTargetRows(owner, profile, now)[0];
          const legacyBoost = profile === "big" && shouldUseBigAttack(owner, now) ? 1.25 : 0;
          return { profile, score: (bestTarget?.expectedValue ?? -Infinity) + legacyBoost };
        }).sort((a, b) => b.score - a.score);
        const accepted = scored.find(row => row.score >= attackProfileThreshold(row.profile));
        return accepted ? accepted.profile : null;
      }

      if (shouldUseBigAttack(owner, now)) return "big";
      if (shouldSaveSmallForBig(owner, now)) return null;
      if (AiUI.canAttack(owner, "small")) return "small";
      if (AiState.computerDifficulty === "low" && AiUI.canAttack(owner, "big")) return "big";
      return null;
    }

    function cellsWithinDistance(origin, minDistance, maxDistance) {
      return AiState.cells.filter(cell => {
        const distance = AiGame.hexDistance(cell, origin);
        return distance >= minDistance && distance <= maxDistance;
      });
    }

    function attackTargetDamage(targetSnake, target, impactRadius, damageScale) {
      return AiGame.damageSnake(targetSnake, target, impactRadius, damageScale);
    }

    function bestBodyClusterTarget(targetSnake, stats) {
      if (!targetSnake.length) return null;
      const seen = new Set();
      const candidates = targetSnake.flatMap(segment => cellsWithinDistance(segment, 0, Math.max(1, Math.ceil(stats.radius))))
        .filter(cell => {
          const key = AiGame.keyOf(cell);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      return (candidates.length ? candidates : AiState.cells).sort((a, b) => {
        const damageDiff = attackTargetDamage(targetSnake, b, stats.radius, stats.damage) - attackTargetDamage(targetSnake, a, stats.radius, stats.damage);
        if (damageDiff) return damageDiff;
        return wrappedDistance(targetSnake[0], a) - wrappedDistance(targetSnake[0], b);
      })[0];
    }

    function directionForLongestBodyAxis(targetSnake, fallbackDirection = 0) {
      if (!targetSnake.length) return fallbackDirection;
      const values = targetSnake.map(cell => ({ q: cell.q, r: cell.r, s: -cell.q - cell.r }));
      const rangeFor = axis => Math.max(...values.map(value => value[axis])) - Math.min(...values.map(value => value[axis]));
      const axis = ["q", "r", "s"].sort((a, b) => rangeFor(b) - rangeFor(a))[0];
      const head = values[0];
      const tailAverage = values.slice(1).reduce((sum, value) => sum + value[axis], 0) / Math.max(1, values.length - 1);
      const positive = tailAverage >= head[axis];
      if (axis === "q") return positive ? 2 : 5;
      if (axis === "r") return positive ? 3 : 0;
      return positive ? 4 : 1;
    }

    function morayLineCandidateStats(targetSnake, lineCells, lineShape) {
      return targetSnake.reduce((stats, segment, index) => {
        const distance = lineCells.reduce((best, lineCell) => Math.min(best, AiGame.hexDistance(segment, lineCell)), Infinity);
        const damageMultiplier = AiGame.lineBandDamageMultiplier(distance, lineShape);
        if (index === 0) stats.headDistance = distance;
        if (damageMultiplier > 0) {
          stats.hits += 1;
          stats.damageScore += damageMultiplier;
          if (distance === 0) stats.exactHits += 1;
        }
        return stats;
      }, { hits: 0, exactHits: 0, damageScore: 0, headDistance: Infinity });
    }

    function isBetterMorayLineCandidate(candidate, best) {
      if (!best) return true;
      if (candidate.damageScore !== best.damageScore) return candidate.damageScore > best.damageScore;
      if (candidate.hits !== best.hits) return candidate.hits > best.hits;
      if (candidate.exactHits !== best.exactHits) return candidate.exactHits > best.exactHits;
      if (candidate.directionTurn !== best.directionTurn) return candidate.directionTurn < best.directionTurn;
      if (candidate.headDistance !== best.headDistance) return candidate.headDistance < best.headDistance;
      if (candidate.originIndex !== best.originIndex) return candidate.originIndex < best.originIndex;
      return candidate.ownerTurn < best.ownerTurn;
    }

    function chooseMorayLineAttackPlan(owner, now) {
      const opponent = opponentOf(owner);
      const targetSnake = perceivedSnakeFor(owner, opponent, now);
      const fallbackTarget = targetSnake[0] || ownerHead(opponent) || ownerHead(owner);
      const fallbackDirection = AiGame.ownerDirection(owner);
      if (!targetSnake.length || !fallbackTarget) return { target: fallbackTarget, direction: fallbackDirection };

      const lineShape = AiGame.bandShapeFromTotalWidth(AiGame.attackStats(ownerStock(owner), "small").radius);
      const idealDirection = directionForLongestBodyAxis(targetSnake, fallbackDirection);
      let best = null;
      targetSnake.forEach((origin, originIndex) => {
        AiConfig.directions.forEach((_, direction) => {
          const stats = morayLineCandidateStats(targetSnake, AiGame.boardLineThrough(origin, direction), lineShape);
          const candidate = {
            target: { q: origin.q, r: origin.r },
            direction,
            originIndex,
            directionTurn: AiGame.turnDistance(direction, idealDirection),
            ownerTurn: AiGame.turnDistance(direction, fallbackDirection),
            ...stats
          };
          if (isBetterMorayLineCandidate(candidate, best)) best = candidate;
        });
      });
      return {
        target: best?.target || fallbackTarget,
        direction: Number.isInteger(best?.direction) ? best.direction : fallbackDirection
      };
    }

    function morayFieldDurationMs() {
      return AiConfig.baseAttackDelayMs * AiConfig.smallAttackDelayScale * Math.max(1, ultimateSetting("moray", "durationBaseTicks", 4));
    }

    function morayFieldTickMs(stock) {
      return Math.max(1, AiGame.attackStats(stock, "small").delay);
    }

    function morayFieldDamageTicks(stock) {
      return Math.max(1, Math.floor((morayFieldDurationMs() + 1e-9) / morayFieldTickMs(stock)));
    }

    function morayLinePlanDamage(owner, plan, now) {
      const opponent = opponentOf(owner);
      const targetSnake = perceivedSnakeFor(owner, opponent, now);
      if (!targetSnake.length || !plan?.target) return 0;
      const lineShape = AiGame.bandShapeFromTotalWidth(AiGame.attackStats(ownerStock(owner), "small").radius);
      const stats = morayLineCandidateStats(targetSnake, AiGame.boardLineThrough(plan.target, plan.direction), lineShape);
      const damageMultiplier = ultimateSetting("moray", "damageMultiplier", 0.24);
      return stats.damageScore * AiUI.attackDamage(ownerStock(owner), "big") * damageMultiplier * morayFieldDamageTicks(ownerStock(owner));
    }

    function chooseAiAttackDirection(owner, target, now) {
      const opponent = opponentOf(owner);
      const targetSnake = perceivedSnakeFor(owner, opponent, now);
      const targetHead = targetSnake[0] || target;
      const nearestFood = nearestFoodFor(targetHead);
      const fallbackDirection = AiGame.ownerDirection(owner);
      const ideal = AiGame.directionFromSourceToTarget(ownerHead(owner), target, fallbackDirection);
      const weights = aiStrategyWeightsFor(owner).castDirection;
      const candidates = [
        {
          direction: AiGame.directionFromSourceToTarget(ownerHead(owner), targetHead, fallbackDirection),
          weight: weights.selfHeadToOpponentHead
        },
        {
          direction: directionForLongestBodyAxis(targetSnake, fallbackDirection),
          weight: weights.opponentBodyLongestAxis
        },
        {
          direction: nearestFood ? AiGame.directionFromSourceToTarget(targetHead, nearestFood, fallbackDirection) : fallbackDirection,
          weight: nearestFood ? weights.opponentHeadToNearestFood : 0
        }
      ];
      candidates.sort((a, b) => b.weight - a.weight || AiGame.turnDistance(a.direction, ideal) - AiGame.turnDistance(b.direction, ideal));
      return candidates[0].direction;
    }

    function chooseAiAttackTarget(owner, profile, now) {
      const opponent = opponentOf(owner);
      const targetSnake = perceivedSnakeFor(owner, opponent, now);
      const targetHead = targetSnake[0];
      const stats = AiGame.attackStats(ownerStock(owner), profile);
      if (profile === "big" && AiUI.characterFor(owner).id === "moray") return chooseMorayLineAttackPlan(owner, now).target;

      if (isHighAiDifficulty()) {
        const maxDamageTarget = bestBodyClusterTarget(targetSnake, stats) || targetHead;
        if (attackTargetDamage(targetSnake, maxDamageTarget, stats.radius, stats.damage) >= ownerHp(opponent)) return { ...maxDamageTarget };
        const best = highAttackTargetRows(owner, profile, now)[0];
        return { ...(best?.target || targetHead) };
      }

      if (AiState.computerDifficulty === "medium") {
        const nearTarget = cellsWithinDistance(targetHead, 0, 1);
        return { ...randomItem(nearTarget.length ? nearTarget : [targetHead]) };
      }

      const looseAim = cellsWithinDistance(targetHead, 2, 4);
      return { ...randomItem(looseAim.length ? looseAim : cellsWithinDistance(targetHead, 0, 2)) };
    }

    function shortestFoodDistance(start, occupied) {
      if (!AiState.foods.length) return Number.POSITIVE_INFINITY;
      const boardCache = ensureWrappedDistanceBoardCache();
      if (boardCache) {
        const startIdx = boardCache.indexByKey.get(AiGame.keyOf(start));
        if (startIdx !== undefined) {
          boardCache.foodEpoch += 1;
          if (boardCache.foodEpoch >= 0xffffffff) {
            boardCache.foodMarkEpoch.fill(0);
            boardCache.foodEpoch = 1;
          }
          const fEpoch = boardCache.foodEpoch;
          const foodMark = boardCache.foodMarkEpoch;
          let foodCount = 0;
          for (let i = 0; i < AiState.foods.length; i += 1) {
            const idx = boardCache.indexByKey.get(AiGame.keyOf(AiState.foods[i]));
            if (idx !== undefined) {
              foodMark[idx] = fEpoch;
              foodCount += 1;
            }
          }
          if (!foodCount) return Number.POSITIVE_INFINITY;
          if (foodMark[startIdx] === fEpoch) return 0;

          const occBits = occupiedBitsetFor(occupied, boardCache);
          boardCache.bfsEpoch += 1;
          if (boardCache.bfsEpoch >= 0xffffffff) {
            boardCache.bfsVisitedEpoch.fill(0);
            boardCache.bfsEpoch = 1;
          }
          const epoch = boardCache.bfsEpoch;
          const visited = boardCache.bfsVisitedEpoch;
          const queue = boardCache.bfsQueue;
          const dist = boardCache.bfsDist;
          const neighborIndices = boardCache.neighborIndices;
          visited[startIdx] = epoch;
          queue[0] = startIdx;
          dist[0] = 0;
          let head = 0;
          let tail = 1;
          while (head < tail) {
            const currentIdx = queue[head];
            const nextDist = dist[head] + 1;
            head += 1;
            const neighbors = neighborIndices[currentIdx];
            for (let d = 0; d < neighbors.length; d += 1) {
              const nextIdx = neighbors[d];
              if (nextIdx < 0 || visited[nextIdx] === epoch) continue;
              const isFood = foodMark[nextIdx] === fEpoch;
              if (isFood) return nextDist;
              if ((occBits[nextIdx >>> 5] & (1 << (nextIdx & 31))) !== 0) continue;
              visited[nextIdx] = epoch;
              queue[tail] = nextIdx;
              dist[tail] = nextDist;
              tail += 1;
            }
          }
          return Number.POSITIVE_INFINITY;
        }
      }

      const foodKeys = new Set(AiState.foods.map(AiGame.keyOf));
      const visited = new Set([AiGame.keyOf(start)]);
      const queue = [{ cell: start, distance: 0 }];

      for (let index = 0; index < queue.length; index += 1) {
        const current = queue[index];
        if (foodKeys.has(AiGame.keyOf(current.cell))) return current.distance;

        neighborCellsFor(current.cell).forEach(next => {
          const nextKey = AiGame.keyOf(next);
          if (visited.has(nextKey)) return;
          if (occupied.has(nextKey) && !foodKeys.has(nextKey)) return;
          visited.add(nextKey);
          queue.push({ cell: next, distance: current.distance + 1 });
        });
      }

      return Number.POSITIVE_INFINITY;
    }

    function reachableSpaceUncached(start, occupied, maxCells = 10) {
      const boardCache = ensureWrappedDistanceBoardCache();
      if (boardCache) {
        const startIdx = boardCache.indexByKey.get(AiGame.keyOf(start));
        if (startIdx !== undefined) {
          const occBits = occupiedBitsetFor(occupied, boardCache);
          if ((occBits[startIdx >>> 5] & (1 << (startIdx & 31))) !== 0) return 0;
          boardCache.bfsEpoch += 1;
          if (boardCache.bfsEpoch >= 0xffffffff) {
            boardCache.bfsVisitedEpoch.fill(0);
            boardCache.bfsEpoch = 1;
          }
          const epoch = boardCache.bfsEpoch;
          const visited = boardCache.bfsVisitedEpoch;
          const queue = boardCache.bfsQueue;
          const neighborIndices = boardCache.neighborIndices;
          visited[startIdx] = epoch;
          queue[0] = startIdx;
          let head = 0;
          let tail = 1;
          while (head < tail && tail < maxCells) {
            const currentIdx = queue[head++];
            const neighbors = neighborIndices[currentIdx];
            for (let d = 0; d < neighbors.length; d += 1) {
              const nextIdx = neighbors[d];
              if (nextIdx < 0 || visited[nextIdx] === epoch) continue;
              if ((occBits[nextIdx >>> 5] & (1 << (nextIdx & 31))) !== 0) continue;
              visited[nextIdx] = epoch;
              queue[tail++] = nextIdx;
              if (tail >= maxCells) return tail;
            }
          }
          return tail;
        }
      }
      if (occupied.has(AiGame.keyOf(start))) return 0;
      const visited = new Set([AiGame.keyOf(start)]);
      const queue = [start];
      for (let index = 0; index < queue.length && visited.size < maxCells; index += 1) {
        const current = queue[index];
        neighborCellsFor(current).forEach(next => {
          const nextKey = AiGame.keyOf(next);
          if (visited.has(nextKey) || occupied.has(nextKey)) return;
          visited.add(nextKey);
          queue.push(next);
        });
      }
      return visited.size;
    }

    function reachableSpace(start, occupied, maxCells = 10) {
      const cache = activeAiDecisionCache;
      if (!cache) return reachableSpaceUncached(start, occupied, maxCells);
      const cacheKey = `${AiGame.keyOf(start)}|${maxCells}|${occupiedSignature(occupied)}`;
      if (!cache.reachableSpaces.has(cacheKey)) {
        cache.reachableSpaces.set(cacheKey, reachableSpaceUncached(start, occupied, maxCells));
      }
      return cache.reachableSpaces.get(cacheKey);
    }

    function expectedDamageAtUncached(owner, cell, now) {
      if (AiGame.isOwnerDamageImmune(owner, now)) return 0;
      const opponent = opponentOf(owner);
      let damage = 0;
      AiState.projectiles.forEach(projectile => {
        if (projectile.owner !== opponent) return;
        if (!isProjectileVisibleTo(owner, projectile, now)) return;
        if (projectile.kind === "line" || projectile.kind === "lineHazardSetup") {
          const multiplier = projectile.lineCells?.reduce((best, lineCell) => (
            Math.max(best, AiGame.lineBandDamageMultiplier(AiGame.hexDistance(lineCell, cell), projectile))
          ), 0) || 0;
          damage += (projectile.damage || 0) * multiplier;
          return;
        }
        const target = projectile.explosionTarget || projectile.target;
        if (target) damage += (projectile.damage || 0) * AiGame.circleDamageMultiplier(AiGame.hexDistance(cell, target), projectile.radius || 0);
      });
      AiState.hazards.forEach(hazard => {
        if (hazard.owner !== opponent || now > hazard.endAt) return;
        if (hazard.kind === "radiation") damage += (hazard.damage || 0) * AiGame.circleDamageMultiplier(AiGame.hexDistance(cell, hazard.target), hazard.radius || 0);
        if (hazard.kind !== "radiation" && hazard.cells?.length) {
          const multiplier = hazard.cells.reduce((best, hazardCell) => (
            Math.max(best, AiGame.lineBandDamageMultiplier(AiGame.hexDistance(hazardCell, cell), hazard))
          ), 0);
          damage += (hazard.damage || 0) * multiplier;
        }
      });
      return damage;
    }

    function expectedDamageMapFor(owner, now) {
      const cache = activeCacheFor(owner, now);
      if (!cache) return null;
      if (cache.damageMaps.has(owner)) return cache.damageMaps.get(owner);
      const opponent = opponentOf(owner);
      const hasVisibleThreat = AiState.projectiles.some(projectile => projectile.owner === opponent && isProjectileVisibleTo(owner, projectile, now))
        || AiState.hazards.some(hazard => hazard.owner === opponent && now <= hazard.endAt);
      const damageMap = new Map();
      if (hasVisibleThreat) {
        AiState.cells.forEach(cell => {
          const damage = expectedDamageAtUncached(owner, cell, now);
          if (damage > 0) damageMap.set(AiGame.keyOf(cell), damage);
        });
      }
      cache.damageMaps.set(owner, damageMap);
      return damageMap;
    }

    function expectedDamageAt(owner, cell, now) {
      const damageMap = expectedDamageMapFor(owner, now);
      if (damageMap) return damageMap.get(AiGame.keyOf(cell)) || 0;
      return expectedDamageAtUncached(owner, cell, now);
    }

    function isProjectileVisibleTo(observer, projectile, now) {
      if (projectile.kind === "lobsterPalmSetup") return false;
      if (projectile.owner === observer) return true;
      if (!projectile.sandwormHidden) return true;
      return projectile.impactAt - now <= AiConfig.sandwormRevealBeforeImpactMs;
    }

    function foodValueFor(owner, opponent, food, now) {
      const ownDistance = wrappedDistance(ownerHead(owner), food);
      const opponentHead = perceivedSnakeFor(owner, opponent, now)[0];
      const opponentDistance = wrappedDistance(opponentHead, food);
      const ownArrivalTime = arrivalTimeForDistance(owner, ownDistance, now);
      const opponentArrivalTime = arrivalTimeForDistance(opponent, opponentDistance, now);
      const profile = aiProfileFor(owner);
      const opponentProfile = aiProfileFor(opponent);
      const weights = aiStrategyWeightsFor(owner).food;
      const normalizedTypes = foodTypeIdsForValue(food);
      const ownStock = ownerStock(owner);
      const opponentStock = ownerStock(opponent);
      const ownDeficit = normalizedTypes.reduce((sum, type) => sum + AiConfig.maxFoodStock - (ownStock[type] || 0), 0) / Math.max(1, normalizedTypes.length);
      const opponentDeficit = normalizedTypes.reduce((sum, type) => sum + AiConfig.maxFoodStock - (opponentStock[type] || 0), 0) / Math.max(1, normalizedTypes.length);
      const preferred = foodMatchesPreference(profile.preferredFood, food);
      const opponentPreferred = foodMatchesPreference(opponentProfile.preferredFood, food);
      if (isHighAiDifficulty()) {
        const ownResourceValue = foodResourceValueFor(owner, food);
        const opponentResourceValue = foodResourceValueFor(opponent, food);
        const raceLead = opponentArrivalTime - ownArrivalTime;
        return (
          weights.fastestArrival * (8 + ownResourceValue) / (1 + ownArrivalTime) +
          ownResourceValue * (0.7 + weights.ownDeficit * 0.12) +
          weights.ownDeficit * ownDeficit / 6 +
          weights.opponentDeficit * opponentDeficit / 8 +
          weights.ownPreferred * (preferred ? 2.5 : 0) +
          weights.opponentPreferred * (opponentPreferred ? Math.min(2.4, 0.8 + opponentResourceValue * 0.32) : 0) +
          weights.opponentDeficit * opponentResourceValue / (1 + opponentArrivalTime) * 0.25 +
          (opponentArrivalTime <= ownArrivalTime ? weights.opponentDeficit * 0.35 : 0) +
          (raceLead >= 0 ? Math.min(2.5, raceLead * 0.35) : -Math.min(3.5, -raceLead * 0.8))
        );
      }
      const preferredBonus = preferred ? 1.5 : 0;
      return -ownDistance + preferredBonus + (opponentDistance <= ownDistance ? 0.4 : 0);
    }

    function foodRaceAdvantage(owner, opponent, food, now) {
      if (isHighAiDifficulty()) {
        const opponentHead = perceivedSnakeFor(owner, opponent, now)[0] || ownerHead(opponent);
        return arrivalTimeForDistance(owner, wrappedDistance(ownerHead(owner), food), now)
          - arrivalTimeForDistance(opponent, wrappedDistance(opponentHead, food), now);
      }
      return wrappedDistance(ownerHead(owner), food) - wrappedDistance(ownerHead(opponent), food);
    }

    function foodMatchesPreference(preferredFood, food) {
      const types = food?.types || [];
      const normalizedTypes = foodTypeIdsForValue(food);
      if (preferredFood === "balanced") return normalizedTypes.length > 0;
      if (preferredFood === "black") return types.includes("black");
      return types.includes(preferredFood);
    }

    function ownerPrefersFood(owner, food) {
      const profile = aiProfileFor(owner);
      return foodMatchesPreference(profile.preferredFood, food);
    }

    function foodArrivalFrom(owner, head, food, now) {
      if (!head || !food) return Number.POSITIVE_INFINITY;
      return arrivalTimeForDistance(owner, wrappedDistance(head, food), now);
    }

    function alternativeFoodArrivals(owner, head, contestedFood, now) {
      const contestedKey = AiGame.keyOf(contestedFood);
      return AiState.foods
        .filter(food => AiGame.keyOf(food) !== contestedKey)
        .map(food => ({
          key: AiGame.keyOf(food),
          arrival: foodArrivalFrom(owner, head, food, now)
        }))
        .sort((a, b) => a.arrival - b.arrival || a.key.localeCompare(b.key));
    }

    function stableFoodRaceTieOwner(food) {
      return AiGame.stableVariantIndex(food, 41, 2) === 0 ? "player" : "computer";
    }

    function isAutoFoodRaceTieBreakActive(owner, opponent) {
      if (owner === opponent) return false;
      if (typeof AiGame.isPlayerAutoControlActive !== "function") return true;
      return AiGame.isPlayerAutoControlActive();
    }

    function contestedFoodTieWinner(owner, opponent, food, now) {
      if (!isHighAiDifficulty()) return null;
      if (!isAutoFoodRaceTieBreakActive(owner, opponent)) return null;
      const ownHead = ownerHead(owner);
      const opponentHead = perceivedSnakeFor(owner, opponent, now)[0] || ownerHead(opponent);
      const ownArrival = foodArrivalFrom(owner, ownHead, food, now);
      const opponentArrival = foodArrivalFrom(opponent, opponentHead, food, now);
      if (!Number.isFinite(ownArrival) || !Number.isFinite(opponentArrival)) return null;
      if (Math.abs(ownArrival - opponentArrival) > foodRaceTieWindow) return null;

      const ownPreferred = ownerPrefersFood(owner, food);
      const opponentPreferred = ownerPrefersFood(opponent, food);
      if (ownPreferred !== opponentPreferred) return ownPreferred ? owner : opponent;

      const ownAlternatives = alternativeFoodArrivals(owner, ownHead, food, now);
      const opponentAlternatives = alternativeFoodArrivals(opponent, opponentHead, food, now);
      const count = Math.max(ownAlternatives.length, opponentAlternatives.length);
      for (let index = 0; index < count; index += 1) {
        const ownAlternativeArrival = ownAlternatives[index]?.arrival ?? Number.POSITIVE_INFINITY;
        const opponentAlternativeArrival = opponentAlternatives[index]?.arrival ?? Number.POSITIVE_INFINITY;
        if (ownAlternativeArrival + foodRaceTieWindow < opponentAlternativeArrival) return opponent;
        if (opponentAlternativeArrival + foodRaceTieWindow < ownAlternativeArrival) return owner;
      }

      return stableFoodRaceTieOwner(food);
    }

    function filterContestedFoodTargets(owner, opponent, candidateFoods, now) {
      return candidateFoods.filter(food => contestedFoodTieWinner(owner, opponent, food, now) !== opponent);
    }

    function setAiFoodTarget(owner, nextTargetKey, now) {
      if (owner === "player") {
        if (nextTargetKey !== AiState.playerFoodTargetKey) AiState.playerFoodTargetAt = nextTargetKey ? now : 0;
        AiState.playerFoodTargetKey = nextTargetKey;
      } else {
        if (nextTargetKey !== AiState.computerFoodTargetKey) AiState.computerFoodTargetAt = nextTargetKey ? now : 0;
        AiState.computerFoodTargetKey = nextTargetKey;
      }
    }

    function shouldAbandonFoodTarget(owner, opponent, food, now, lockedScore, bestScore, targetAge) {
      if (!isHighAiDifficulty()) return false;
      const occupied = movementOccupiedSet(owner, opponent, now);
      const reachable = reachableSpace(food, occupied, AiConfig.deadEndMinSpace);
      const expectedDamage = expectedDamageAt(owner, food, now);
      const opponentAdvantage = foodRaceAdvantage(owner, opponent, food, now);
      return expectedDamage >= ownerHp(owner)
        || reachable < AiConfig.deadEndMinSpace
        || opponentAdvantage > 0.45
        || (targetAge >= 750 && bestScore > lockedScore + 2.25);
    }

    function chooseAiMoveTarget(owner, opponent, now) {
      const perceivedOpponent = perceivedSnakeFor(owner, opponent, now);
      if (!AiState.foods.length) return perceivedOpponent[0];
      const targetKey = owner === "player" ? AiState.playerFoodTargetKey : AiState.computerFoodTargetKey;
      const targetAt = owner === "player" ? AiState.playerFoodTargetAt : AiState.computerFoodTargetAt;
      const staleTarget = targetKey && Number.isFinite(targetAt) && now - targetAt >= 20000 ? targetKey : null;
      const choices = AiState.foods.filter(food => AiGame.keyOf(food) !== staleTarget);
      const filteredChoices = filterUnsafeFoodTargets(owner, opponent, choices.length ? choices : AiState.foods, now);
      const targetPool = filterContestedFoodTargets(owner, opponent, filteredChoices.length ? filteredChoices : choices.length ? choices : AiState.foods, now);
      if (!targetPool.length) {
        setAiFoodTarget(owner, null, now);
        return perceivedOpponent[0];
      }
      const lockedTarget = !staleTarget && targetKey ? targetPool.find(food => AiGame.keyOf(food) === targetKey) : null;
      const sortedTargets = [...targetPool]
        .map(food => ({ food, score: foodValueFor(owner, opponent, food, now) }))
        .sort((a, b) => b.score - a.score);
      const bestTarget = sortedTargets[0] || null;
      const lockedScore = lockedTarget ? foodValueFor(owner, opponent, lockedTarget, now) : -Infinity;
      const targetAge = Number.isFinite(targetAt) ? now - targetAt : Infinity;
      const target = lockedTarget && !shouldAbandonFoodTarget(owner, opponent, lockedTarget, now, lockedScore, bestTarget?.score ?? -Infinity, targetAge)
        ? lockedTarget
        : bestTarget?.food;
      const nextTargetKey = target ? AiGame.keyOf(target) : null;
      setAiFoodTarget(owner, nextTargetKey, now);
      return target;
    }

    function movementOccupiedSet(owner, opponent, now) {
      const ownSnake = ownerSnake(owner);
      const opponentSnake = perceivedSnakeFor(owner, opponent, now);
      const occupied = new Set(ownSnake.slice(0, -1).map(AiGame.keyOf));
      if (aiAvoidsOpponentBody() && !isOwnerUnderground(opponent, now)) {
        opponentSnake.forEach(segment => occupied.add(AiGame.keyOf(segment)));
      }
      return occupied;
    }

    function filterUnsafeFoodTargets(owner, opponent, candidateFoods, now) {
      if (candidateFoods.length <= 1) return candidateFoods;
      const occupied = movementOccupiedSet(owner, opponent, now);
      const withRace = candidateFoods.map(food => ({
        food,
        opponentAdvantage: foodRaceAdvantage(owner, opponent, food, now),
        expectedDamage: expectedDamageAt(owner, food, now),
        reachable: reachableSpace(food, occupied, AiConfig.deadEndMinSpace)
      }));
      const maxOpponentAdvantage = Math.max(0, ...withRace.map(row => row.opponentAdvantage));
      const filtered = withRace
        .filter(row => !isHighAiDifficulty() || row.expectedDamage < ownerHp(owner))
        .filter(row => !(maxOpponentAdvantage > 0 && row.opponentAdvantage === maxOpponentAdvantage))
        .filter(row => row.reachable >= AiConfig.deadEndMinSpace)
        .map(row => row.food);
      return filtered.length ? filtered : candidateFoods;
    }

    function canTurnForSnake(snakeParts, currentDirection, nextDirection) {
      return snakeParts.length < 2 || (nextDirection + 3) % AiConfig.directions.length !== currentDirection;
    }

    function movementOccupiedSetForSnake(owner, opponent, snakeParts, now) {
      const opponentSnake = perceivedSnakeFor(owner, opponent, now);
      const occupied = new Set(snakeParts.slice(0, -1).map(AiGame.keyOf));
      if (!isOwnerUnderground(opponent, now)) opponentSnake.forEach(segment => occupied.add(AiGame.keyOf(segment)));
      return occupied;
    }

    function movementTargetBenefit(owner, opponent, target, now) {
      if (!isHighAiDifficulty() || !target) return 0;
      const cache = activeCacheFor(owner, now);
      const cacheKey = AiGame.keyOf(target);
      if (cache?.targetBenefits.has(cacheKey)) return cache.targetBenefits.get(cacheKey);
      const targetFood = AiState.foods.find(food => AiGame.keyOf(food) === AiGame.keyOf(target));
      const value = targetFood ? Math.min(20, foodResourceValueFor(owner, targetFood)) : 0;
      if (cache) cache.targetBenefits.set(cacheKey, value);
      return value;
    }

    function opponentEtaThreatForCell(owner, opponent, from, cell, opponentHead, now) {
      if (!isHighAiDifficulty() || !cell || !opponentHead) return 0;
      const ownArrival = arrivalTimeForDistance(owner, wrappedDistance(from, cell), now);
      const opponentArrival = arrivalTimeForDistance(opponent, wrappedDistance(opponentHead, cell), now);
      if (!Number.isFinite(ownArrival) || !Number.isFinite(opponentArrival)) return 0;
      if (opponentArrival <= ownArrival) return 10 + Math.min(10, (ownArrival - opponentArrival) * 4);
      if (opponentArrival <= ownArrival + 0.5) return 4;
      return 0;
    }

    function movementOptionForState(owner, opponent, snakeParts, currentDirection, candidate, target, occupied, opponentSnake, opponentThreat, now, distanceToTarget = cell => wrappedDistance(cell, target)) {
      const next = AiGame.nextWrappedCell(snakeParts[0], candidate);
      const nextKey = AiGame.keyOf(next);
      const selfBlocked = snakeParts.slice(0, -1).some(segment => AiGame.keyOf(segment) === nextKey);
      const opponentBlocked = opponentSnake.some(segment => AiGame.keyOf(segment) === nextKey);
      const blocked = selfBlocked || opponentBlocked || occupied.has(nextKey);
      const headThreat = AiGame.keyOf(opponentThreat) === nextKey;
      const danger = headThreat ? 20 : 0;
      const wallPressure = nearbyOpenSpace(next, occupied);
      const pathDistance = isHighAiDifficulty() ? Number.POSITIVE_INFINITY : shortestFoodDistance(next, occupied);
      const targetDistance = distanceToTarget(next);
      const expectedDamage = expectedDamageAt(owner, next, now);
      const reachable = reachableSpace(next, occupied, 10);
      const trapRisk = Math.max(0, 5 - reachable);
      const deadEnd = reachableSpace(next, occupied, AiConfig.deadEndMinSpace) < AiConfig.deadEndMinSpace;
      const lethalThreat = expectedDamage >= ownerHp(owner);
      const weights = aiStrategyWeightsFor(owner).movement;
      const etaThreat = opponentEtaThreatForCell(owner, opponent, snakeParts[0], next, opponentSnake[0], now);
      const targetBenefit = movementTargetBenefit(owner, opponent, target, now);
      const risk = (blocked ? 100 : 0) + danger + etaThreat + trapRisk * 4 + expectedDamage;
      const fallbackValue = isHighAiDifficulty()
        ? targetDistance + danger
        : nearestFoodDistance(next) + targetDistance * 0.45 + danger - wallPressure * 0.08;
      return {
        direction: candidate,
        next,
        blocked,
        headThreat,
        deadEnd,
        lethalThreat,
        pathValue: isHighAiDifficulty() ? targetDistance : Number.isFinite(pathDistance) ? pathDistance : nearestFoodDistance(next),
        risk,
        tacticalValue: isHighAiDifficulty()
          ? weights.fastestArrival * targetDistance + weights.safePath * risk + weights.leastDamage * expectedDamage + etaThreat * 0.65 - targetBenefit / (1 + targetDistance) * 1.15 - wallPressure * 0.04
          : (Number.isFinite(pathDistance) ? pathDistance : nearestFoodDistance(next)) + targetDistance * 0.45 + danger - wallPressure * 0.08,
        fallbackValue
      };
    }

    function movementHardPenalty(option) {
      return (option.blocked ? 120 : 0)
        + (option.headThreat ? 80 : 0)
        + (option.lethalThreat ? 120 : 0)
        + (option.deadEnd ? 60 : 0);
    }

    function movementFoodKeySet() {
      return new Set(AiState.foods.map(AiGame.keyOf));
    }

    function advanceMovementSnake(snakeParts, option, foodKeys) {
      const nextKey = AiGame.keyOf(option.next);
      const ateFood = foodKeys.has(nextKey);
      let nextFoodKeys = foodKeys;
      if (ateFood) {
        nextFoodKeys = new Set(foodKeys);
        nextFoodKeys.delete(nextKey);
      }
      const len = ateFood ? snakeParts.length + 1 : snakeParts.length;
      const nextSnake = new Array(len);
      nextSnake[0] = option.next;
      const copyCount = len - 1;
      for (let i = 0; i < copyCount; i += 1) {
        nextSnake[i + 1] = snakeParts[i];
      }
      return { snakeParts: nextSnake, foodKeys: nextFoodKeys };
    }

    function terminalMobilityPenalty(owner, opponent, snakeParts, currentDirection, target, opponentSnake, opponentThreat, now, distanceToTarget) {
      const occupied = movementOccupiedSetForSnake(owner, opponent, snakeParts, now);
      let optionCount = 0;
      let hardSafeCount = 0;
      const dirCount = AiConfig.directions.length;
      for (let candidate = 0; candidate < dirCount; candidate += 1) {
        if (!canTurnForSnake(snakeParts, currentDirection, candidate)) continue;
        optionCount += 1;
        const option = movementOptionForState(owner, opponent, snakeParts, currentDirection, candidate, target, occupied, opponentSnake, opponentThreat, now, distanceToTarget);
        if (!option.blocked && !option.headThreat && !option.deadEnd && !option.lethalThreat) {
          hardSafeCount += 1;
          if (hardSafeCount >= 2) return 0;
        }
      }
      if (!optionCount) return 1200;
      if (!hardSafeCount) return 1000;
      return 36;
    }

    function lookaheadMovementScore(owner, opponent, firstOption, target, opponentSnake, opponentThreat, now, distanceToTarget) {
      const firstStep = advanceMovementSnake(ownerSnake(owner), firstOption, movementFoodKeySet());
      let beam = [{
        snakeParts: firstStep.snakeParts,
        direction: firstOption.direction,
        foodKeys: firstStep.foodKeys,
        score: firstOption.tacticalValue + movementHardPenalty(firstOption),
        discount: aiLookaheadFutureDiscount
      }];
      const dirCount = AiConfig.directions.length;

      for (let depth = 1; depth < aiLookaheadDepth; depth += 1) {
        const expanded = [];
        for (let b = 0; b < beam.length; b += 1) {
          const row = beam[b];
          const occupied = movementOccupiedSetForSnake(owner, opponent, row.snakeParts, now);
          for (let candidate = 0; candidate < dirCount; candidate += 1) {
            if (!canTurnForSnake(row.snakeParts, row.direction, candidate)) continue;
            const option = movementOptionForState(owner, opponent, row.snakeParts, row.direction, candidate, target, occupied, opponentSnake, opponentThreat, now, distanceToTarget);
            const nextStep = advanceMovementSnake(row.snakeParts, option, row.foodKeys);
            expanded.push({
              snakeParts: nextStep.snakeParts,
              direction: option.direction,
              foodKeys: nextStep.foodKeys,
              score: row.score + row.discount * (option.tacticalValue + movementHardPenalty(option)),
              discount: row.discount * aiLookaheadFutureDiscount
            });
          }
        }
        if (!expanded.length) return beam[0].score + beam[0].discount * 1200;
        expanded.sort((a, b) => a.score - b.score);
        beam = expanded.length > aiLookaheadBeamWidth ? expanded.slice(0, aiLookaheadBeamWidth) : expanded;
      }

      let best = Infinity;
      for (let b = 0; b < beam.length; b += 1) {
        const row = beam[b];
        const total = row.score + row.discount * terminalMobilityPenalty(owner, opponent, row.snakeParts, row.direction, target, opponentSnake, opponentThreat, now, distanceToTarget);
        if (total < best) best = total;
      }
      return best;
    }

    function chooseAiDirection(owner, now = performance.now()) {
      const opponent = opponentOf(owner);
      return withAiDecisionCache(owner, opponent, now, () => withAiPerf("chooseAiDirection", () => {
        const ownSnake = ownerSnake(owner);
        const currentDirection = owner === "player" ? AiState.dir : AiState.computerDir;
        const opponentSnake = perceivedSnakeFor(owner, opponent, now);
        const opponentDirection = perceivedDirectionFor(opponent, now);
        const opponentThreat = AiGame.nextWrappedCell(opponentSnake[0], opponentDirection);
        const target = chooseAiMoveTarget(owner, opponent, now);
        const occupied = movementOccupiedSet(owner, opponent, now);
        const targetDistanceCache = new Map();
        const distanceToTarget = cell => {
          const key = AiGame.keyOf(cell);
          if (!targetDistanceCache.has(key)) {
            const distance = wrappedDistance(cell, target);
            targetDistanceCache.set(key, isHighAiDifficulty() ? arrivalTimeForDistance(owner, distance, now) : distance);
          }
          return targetDistanceCache.get(key);
        };
        const options = [];

        AiConfig.directions.forEach((_, candidate) => {
          if (!AiGame.canOwnerTurn(owner, candidate)) return;
          options.push(movementOptionForState(owner, opponent, ownSnake, currentDirection, candidate, target, occupied, opponentSnake, opponentThreat, now, distanceToTarget));
        });

        if (!options.length) return currentDirection;

        const hardSafe = options.filter(option => !option.blocked && !option.headThreat && !option.deadEnd && !option.lethalThreat);
        const rankedOptions = hardSafe.length ? hardSafe : options.filter(option => !option.blocked && !option.headThreat && !option.lethalThreat);
        const sortableOptions = rankedOptions.length ? rankedOptions : options;
        if (isHighAiDifficulty() && sortableOptions.length > 1) {
          sortableOptions.forEach(option => {
            option.lookaheadValue = withAiPerf("lookaheadMovementScore", () => lookaheadMovementScore(owner, opponent, option, target, opponentSnake, opponentThreat, now, distanceToTarget));
          });
        }
        sortableOptions.sort((a, b) => {
          if (isHighAiDifficulty()) return (a.lookaheadValue ?? a.tacticalValue) - (b.lookaheadValue ?? b.tacticalValue) || a.tacticalValue - b.tacticalValue;
          const aValue = Number.isFinite(a.tacticalValue) ? a.tacticalValue : a.fallbackValue;
          const bValue = Number.isFinite(b.tacticalValue) ? b.tacticalValue : b.fallbackValue;
          return aValue - bValue;
        });
        const randomChance = { high: 0, extreme: 0, medium: 0.3, low: 0.52, novice: 0.52 }[AiState.computerDifficulty];

        if (Math.random() < randomChance) return randomItem(sortableOptions).direction;
        return sortableOptions[0].direction;
      }));
    }

    function chooseComputerDirection() {
      return chooseAiDirection("computer");
    }

    function chooseAutoDirection(owner) {
      return chooseAiDirection(owner);
    }

    function maybeComputerAttack(now) {
      if (!computerCanUseAttack()) return;
      const profile = chooseAiAttackProfile("computer", now);
      if (!profile) return;
      const target = chooseAiAttackTarget("computer", profile, now);
      const computerCharacter = AiUI.characterFor("computer");
      const morayLinePlan = profile === "big" && computerCharacter.id === "moray"
        ? chooseMorayLineAttackPlan("computer", now)
        : null;
      const attackTarget = morayLinePlan?.target || target;
      const options = profile === "big" ? {
        aimDirection: morayLinePlan?.direction ?? chooseAiAttackDirection("computer", attackTarget, now),
        aimOrigin: computerCharacter.id === "moray" ? attackTarget : AiState.computerSnake[0]
      } : {};
      if (AiGame.launchAttack("computer", attackTarget, now, profile, options)) {
        AiGame.setStatus(profile === "small" ? "P2 施放小招。" : "P2 施放大招，2 秒後落地。");
      }
    }

    function autoBattleAttackProfile(owner) {
      return chooseAiAttackProfile(owner, performance.now());
    }

    function autoBattleAttackTarget(owner, profile) {
      return chooseAiAttackTarget(owner, profile, performance.now());
    }

    function maybeAutoBattlePlayerAttack(now) {
      if (!AiGame.isPlayerAutoControlActive() || isNoviceComputer()) return;
      const profile = chooseAiAttackProfile("player", now);
      if (!profile) return;
      const target = chooseAiAttackTarget("player", profile, now);
      const playerCharacter = AiUI.characterFor("player");
      const morayLinePlan = profile === "big" && playerCharacter.id === "moray"
        ? chooseMorayLineAttackPlan("player", now)
        : null;
      const attackTarget = morayLinePlan?.target || target;
      const options = profile === "big" ? {
        aimDirection: morayLinePlan?.direction ?? chooseAiAttackDirection("player", attackTarget, now),
        aimOrigin: playerCharacter.id === "moray" ? attackTarget : AiState.snake[0]
      } : {};
      if (AiGame.launchAttack("player", attackTarget, now, profile, options)) AiGame.flashAttackButton(profile, 150);
    }

    const HexSnakeAI = Object.freeze({
      bigAttackUsesDrawnDirection,
      chooseAutoDirection,
      chooseComputerDirection,
      computerCanGrow,
      isOwnerUnderground,
      loadHighAiStrategyConfig,
      maybeAutoBattlePlayerAttack,
      maybeComputerAttack,
      ownerCollisionParalysis,
      ownerHead,
      ownerSlowUntil,
      ownerSnake,
      ownerStunUntil,
      shouldUseControlPadAttackDirection,
      ultimateDamageMultiplier,
      ultimateSetting,
      updateAiVisibilityMemory
    });

    Object.defineProperties(AiUI.ai, Object.getOwnPropertyDescriptors(HexSnakeAI));

export {
  HexSnakeAI,
  HexSnakeAI as ai
};
