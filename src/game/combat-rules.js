import { Dom, GameAI, GameAudio, GameConfig, GamePlatform, GameRender, GameReplay, GameRules, GameRuntimeState, GameUI } from "./context.js";
import { attackResourceCostUnits, isPlayerAutoControlActive, nextAttackId, recordDamageEvent, recordSkillCast, startGame, updateHud } from "./match-hud.js";
import { canComputerTurn, canTurn, clearOwnerAbnormalStatus, hexDistance, isNetworkGuestActive, isOwnerDamageImmune, isOwnerSandwormArmored, sendNetworkInput } from "./network-session.js";
import { axialToPixel, isInside, keyOf, triggerTouchFeedback } from "./settings-profiles.js";
import { endGame, step } from "./simulation-input.js";

    function nextCell(head, direction) {
      return GameRules.nextCell(head, direction, GameConfig.directions);
    }

    function nextWrappedCell(head, direction) {
      return GameRules.nextWrappedCell(head, direction, GameRuntimeState.radius, GameConfig.directions);
    }

    function directionalAttackTarget(direction) {
      let target = { ...GameRuntimeState.snake[0] };
      for (let step = 0; step < GameRuntimeState.targetMaxHex; step += 1) {
        const next = nextWrappedCell(target, direction);
        target = next;
      }
      return target;
    }

    function setDirectionButtonHighlight(direction = null) {
      Dom.hexDirButtons.forEach(button => button.classList.toggle("active", Number(button.dataset.dir) === direction));
    }

    function triggerCombatHaptic(kind) {
      if (GameReplay.isPlaybackMode() || isPlayerAutoControlActive()) return;
      if (typeof GamePlatform.haptics?.pattern === "function") {
        GamePlatform.haptics.pattern(kind);
      } else {
        GamePlatform.haptics?.vibrate?.(12);
      }
    }

    function setDirection(newDir, options = {}) {
      if (!Number.isInteger(newDir) || newDir < 0 || newDir > 5) return;
      if (isNetworkGuestActive()) {
        if (!GameRuntimeState.computerSnake?.length || !canComputerTurn(newDir)) return;
        setDirectionButtonHighlight(newDir);
        sendNetworkInput({ kind: "direction", direction: newDir });
        if (options.feedbackEvent) triggerTouchFeedback(options.feedbackEvent, options.feedbackStrength ?? 6);
        return;
      }
      if (canTurn(newDir)) {
        const changed = GameRuntimeState.nextDir !== newDir;
        GameRuntimeState.nextDir = newDir;
        GameRuntimeState.queuedDir = null;
        setDirectionButtonHighlight(newDir);
        if (changed) triggerTouchFeedback(options.feedbackEvent, options.feedbackStrength ?? 6);
        updateHud();
        return;
      }
      // 1-step turn input buffer: allow rapid 2-turn hairpins (e.g. 180° U-turn across 2 ticks)
      const pendingDir = GameRuntimeState.nextDir;
      if (
        pendingDir !== GameRuntimeState.dir
        && newDir !== pendingDir
        && (newDir + 3) % 6 !== pendingDir
      ) {
        const changed = GameRuntimeState.queuedDir !== newDir;
        GameRuntimeState.queuedDir = newDir;
        if (changed) triggerTouchFeedback(options.feedbackEvent, options.feedbackStrength ?? 5);
      }
    }

    function attackStats(stock, profile = "big") {
      return GameRules.attackStats(stock, profile, GameConfig);
    }

    function bandDistanceFromTotalWidth(totalWidth) {
      return GameRules.bandDistanceFromTotalWidth(totalWidth);
    }

    function bandShapeFromTotalWidth(totalWidth) {
      return GameRules.bandShapeFromTotalWidth(totalWidth);
    }

    function lineBandDamageMultiplier(distance, band) {
      return GameRules.lineBandDamageMultiplier(distance, band);
    }

    function ownerDirection(owner) {
      return owner === "player" ? GameRuntimeState.nextDir : GameRuntimeState.computerDir;
    }

    function directionVector(direction) {
      const delta = GameConfig.directions[direction];
      if (!delta) return { x: 1, y: 0 };
      return {
        x: Math.sqrt(3) * (delta.q + delta.r / 2),
        y: 1.5 * delta.r
      };
    }

    function directionScreenAngle(direction) {
      const vector = directionVector(direction);
      return Math.atan2(vector.y, vector.x) * 180 / Math.PI;
    }

    function directionFromSourceToTarget(source, target, fallbackDirection = 0) {
      if (!source || !target || keyOf(source) === keyOf(target)) return fallbackDirection;
      const start = axialToPixel(source);
      const end = axialToPixel(target);
      const vx = end.x - start.x;
      const vy = end.y - start.y;
      if (!vx && !vy) return fallbackDirection;
      let bestDirection = fallbackDirection;
      let bestDot = -Infinity;
      GameConfig.directions.forEach((direction, index) => {
        const vector = directionVector(index);
        const dot = vx * vector.x + vy * vector.y;
        if (dot > bestDot) {
          bestDot = dot;
          bestDirection = index;
        }
      });
      return bestDirection;
    }

    function turnDistance(left, right) {
      const directionCount = GameConfig.directions.length;
      const clockwise = (right - left + directionCount) % directionCount;
      return Math.min(clockwise, directionCount - clockwise);
    }

    function cellsForwardFrom(source, direction, includeSource = true) {
      const path = includeSource ? [{ q: source.q, r: source.r }] : [];
      let cursor = source;
      while (true) {
        const next = nextCell(cursor, direction);
        if (!isInside(next)) break;
        path.push(next);
        cursor = next;
      }
      return path;
    }

    function boardLineThrough(origin, direction) {
      let start = origin;
      const opposite = (direction + 3) % 6;
      while (isInside(nextCell(start, opposite))) {
        start = nextCell(start, opposite);
      }
      return cellsForwardFrom(start, direction, true);
    }

    function lobsterFistDirection(cursor, direction, targetSnake, remainingSteps = 0) {
      const head = targetSnake[0];
      const bodyTarget = targetSnake.slice(1).sort((a, b) => hexDistance(cursor, a) - hexDistance(cursor, b))[0];
      const target = head && hexDistance(cursor, head) <= remainingSteps ? head : (bodyTarget || head);
      if (!target) return direction;
      const directionCount = GameConfig.directions.length;
      const candidates = [direction, (direction + 1) % directionCount, (direction + 5) % directionCount];
      candidates.sort((a, b) => {
        const nextA = nextWrappedCell(cursor, a);
        const nextB = nextWrappedCell(cursor, b);
        const distanceA = hexDistance(nextA, target);
        const distanceB = hexDistance(nextB, target);
        if (distanceA !== distanceB) return distanceA - distanceB;
        return turnDistance(a, direction) - turnDistance(b, direction);
      });
      return candidates[0];
    }

    function lobsterFistPath(source, direction, targetSnake) {
      const path = [];
      let cursor = { q: source.q, r: source.r };
      let currentDirection = direction;
      const maxSteps = Math.max(1, Math.ceil((GameRuntimeState.radius * 2 + 1) / 2));
      const turnStep = Math.ceil(maxSteps / 2);
      for (let step = 0; step < maxSteps; step += 1) {
        if (step === turnStep) {
          currentDirection = lobsterFistDirection(cursor, currentDirection, targetSnake, maxSteps - step);
        }
        cursor = nextWrappedCell(cursor, currentDirection);
        if (keyOf(cursor) === keyOf(source)) break;
        path.push({ q: cursor.q, r: cursor.r });
      }
      return path;
    }

    function pointAlongPath(source, pathCells = [], progress = 0) {
      const points = [source, ...pathCells].map(cell => axialToPixel(cell));
      if (points.length <= 1) return points[0] || { x: 0, y: 0, angle: 0 };
      const segmentProgress = Math.min(points.length - 1, Math.max(0, progress) * (points.length - 1));
      const index = Math.min(points.length - 2, Math.floor(segmentProgress));
      const localProgress = segmentProgress - index;
      const start = points[index];
      const end = points[index + 1];
      return {
        x: start.x + (end.x - start.x) * localProgress,
        y: start.y + (end.y - start.y) * localProgress,
        angle: Math.atan2(end.y - start.y, end.x - start.x)
      };
    }

    function pathHits(path, targetSnake) {
      const targetCells = cellKeySet(targetSnake);
      return path
        .map((cell, index) => ({ cell, index }))
        .filter(hit => targetCells.has(keyOf(hit.cell)));
    }

    function cellKeySet(cellList = []) {
      return GameRules.cellKeySet(cellList);
    }

    function cellsNearCells(effectCells, width, excludedCells = [], minDistance = 0) {
      const excluded = cellKeySet(excludedCells);
      return GameRuntimeState.cells.filter(cell => !excluded.has(keyOf(cell)) && effectCells.some(effectCell => {
        const distance = hexDistance(cell, effectCell);
        return distance >= minDistance && distance <= width;
      }));
    }

    function attackVisualType(owner, profile = "big", characterId = null) {
      const character = GameUI.characterFor(owner);
      return `${characterId || character.id}-${profile}`;
    }

    function characterForVisualType(owner, visualType = null) {
      const visualCharacterId = typeof visualType === "string" ? visualType.split("-")[0] : null;
      return GameUI.characterForId(visualCharacterId) || GameUI.characterFor(owner);
    }

    function burstVisualType(projectile) {
      const type = projectile.visualType || attackVisualType(projectile.owner, projectile.profile);
      return type.endsWith("-big") ? type.replace(/-big$/, "-burst") : type;
    }

    function triggerSmallHitShake(projectile, playerDamage, computerDamage, now) {
      if (projectile.profile !== "small") return;
      if (playerDamage <= 0 && computerDamage <= 0) return;
      GameRender.triggerBoardShake(projectile.visualType || attackVisualType(projectile.owner, projectile.profile), now, { profile: "smallHit" });
    }

    function pushCircleAttack({ owner, profile, source = null, target, createdAt, impactAt, delay, radius, damage, stunChance, hidden = false, flat = false, visualType = null, ...extra }) {
      GameRuntimeState.projectiles.push({
        kind: "circle",
        owner,
        profile,
        visualType: visualType || attackVisualType(owner, profile),
        source: source ? { q: source.q, r: source.r } : { q: target.q, r: target.r },
        target: { q: target.q, r: target.r },
        createdAt,
        impactAt,
        delay,
        radius,
        damage,
        stunChance,
        hidden,
        flat,
        ...extra
      });
    }

    function guKingBestDamageStep(currentTarget, targetSnake, radius, damage) {
      const head = targetSnake[0];
      const current = {
        target: { q: currentTarget.q, r: currentTarget.r },
        damage: damageSnake(targetSnake, currentTarget, radius, damage),
        headDistance: head ? hexDistance(currentTarget, head) : 0
      };
      return GameConfig.directions
        .map((_, direction) => nextWrappedCell(currentTarget, direction))
        .reduce((bestCandidate, candidate) => {
          const next = {
            target: candidate,
            damage: damageSnake(targetSnake, candidate, radius, damage),
            headDistance: head ? hexDistance(candidate, head) : 0
          };
          if (next.damage > bestCandidate.damage) return next;
          if (next.damage === bestCandidate.damage && keyOf(bestCandidate.target) !== keyOf(current.target) && next.headDistance < bestCandidate.headDistance) return next;
          return bestCandidate;
        }, current).target;
    }

    function scheduleLobsterPalmVolley({
      owner,
      source,
      direction,
      targetSnake,
      now,
      smallDelay,
      fistStepMs,
      contactRadius,
      contactDamage,
      burstRadius,
      burstDamage,
      stunChance,
      headStunChance,
      vulnerabilityChance,
      visualType,
      hand,
      attackId
    }) {
      const path = lobsterFistPath(source, direction, targetSnake);
      const hits = pathHits(path, targetSnake);
      const firstHit = hits[0];
      const travelPath = firstHit ? path.slice(0, firstHit.index + 1) : path;
      const endCell = firstHit?.cell || path[path.length - 1] || source;
      const travelDelay = smallDelay + travelPath.length * fistStepMs;
      GameRuntimeState.projectiles.push({
        kind: "lobsterPalm",
        owner,
        profile: "big",
        source: { q: source.q, r: source.r },
        target: { q: endCell.q, r: endCell.r },
        pathCells: travelPath,
        visualType,
        hand,
        createdAt: now,
        impactAt: now + travelDelay,
        delay: travelDelay,
        radius: contactRadius,
        damage: contactDamage,
        burstRadius,
        burstDamage,
        stunChance,
        headStunChance,
        vulnerabilityChance,
        attackId
      });
      const burstHits = firstHit ? [firstHit] : [{ cell: endCell, index: Math.max(0, travelPath.length - 1) }];
      burstHits.forEach(hit => {
        GameRuntimeState.projectiles.push({
          kind: "lobsterPalmBurst",
          owner,
          profile: "big",
          source: { q: source.q, r: source.r },
          target: { q: hit.cell.q, r: hit.cell.r },
          visualType,
          hand,
          hidden: true,
          createdAt: now,
          impactAt: now + smallDelay + (hit.index + 1) * fistStepMs,
          delay: smallDelay + (hit.index + 1) * fistStepMs,
          radius: contactRadius,
          damage: contactDamage,
          burstRadius,
            burstDamage,
            stunChance,
            headStunChance,
            vulnerabilityChance,
            attackId
          });
        });
      return travelDelay;
    }

    function lobsterPalmVulnerabilityChance(stock) {
      return GameUI.attackStunChance(stock, GameAI.ultimateSetting("lobster", "vulnerabilityChance", 0.3));
    }

    function attackHitStunChances(stock) {
      return GameRules.attackHitStunChances(stock, GameConfig);
    }

    function scheduleCharacterBigAttack(owner, character, source, target, now, stock, stunChance, options = {}) {
      const small = attackStats(stock, "small");
      const bigDamage = GameUI.attackDamage(stock, "big");
      const direction = Number.isInteger(options.aimDirection)
        ? options.aimDirection
        : directionFromSourceToTarget(source, target, ownerDirection(owner));

      if (character.id === "lobster") {
        const fistStepMs = GameAI.ultimateSetting(character.id, "fistStepMs", 36);
        const volleys = Math.max(1, Math.round(GameAI.ultimateSetting(character.id, "volleyCount", 2)));
        const contactDamage = bigDamage * GameAI.ultimateSetting(character.id, "contactDamageMultiplier", 0.6);
        const contactRadius = Math.max(0.25, GameAI.ultimateSetting(character.id, "contactRadius", 1));
        const burstRadius = small.radius * GameAI.ultimateSetting(character.id, "burstRadiusMultiplier", 1.6);
        const burstDamage = bigDamage * GameAI.ultimateSetting(character.id, "burstDamageMultiplier", 1.6);
        const palmVulnerabilityChance = Number.isFinite(options.vulnerabilityChance)
          ? options.vulnerabilityChance
          : lobsterPalmVulnerabilityChance(stock);
        const visualType = "lobster-palm-big";
        const volleyIntervalMs = GameUI.attackDelay(stock);
        let maxTravelDelay = 0;
        for (let volley = 0; volley < volleys; volley += 1) {
          const volleyDelay = volley * volleyIntervalMs;
          const hand = volley % 2 === 0 ? "right" : "left";
          if (volley === 0) {
            maxTravelDelay = Math.max(maxTravelDelay, scheduleLobsterPalmVolley({
              owner,
              source,
              direction,
              targetSnake: owner === "player" ? GameRuntimeState.computerSnake : GameRuntimeState.snake,
              now,
              smallDelay: small.delay,
              fistStepMs,
              contactRadius,
              contactDamage,
              burstRadius,
              burstDamage,
              stunChance,
              headStunChance: options.hitStunChances?.head ?? stunChance,
              vulnerabilityChance: palmVulnerabilityChance,
              visualType,
              hand,
              attackId: options.attackId
            }));
          } else {
            const maxSteps = Math.max(1, Math.ceil((GameRuntimeState.radius * 2 + 1) / 2));
            maxTravelDelay = Math.max(maxTravelDelay, small.delay + maxSteps * fistStepMs);
            GameRuntimeState.projectiles.push({
              kind: "lobsterPalmSetup",
              owner,
              profile: "big",
              target: { q: target.q, r: target.r },
              direction,
              visualType,
              hand,
              hidden: true,
              createdAt: now + volleyDelay,
              impactAt: now + volleyDelay,
              delay: 0,
              smallDelay: small.delay,
              fistStepMs,
              radius: contactRadius,
              damage: contactDamage,
              burstRadius,
              burstDamage,
              stunChance,
              headStunChance: options.hitStunChances?.head ?? stunChance,
              vulnerabilityChance: palmVulnerabilityChance,
              attackId: options.attackId
            });
          }
        }
        return maxTravelDelay + (volleys - 1) * volleyIntervalMs;
      }

      if (character.id === "moray") {
        const lineOrigin = options.aimOrigin || target;
        const lineCells = boardLineThrough(lineOrigin, direction);
        const lineShape = bandShapeFromTotalWidth(small.radius);
        const excludedCells = (owner === "player" ? GameRuntimeState.snake : GameRuntimeState.computerSnake).map(segment => ({ q: segment.q, r: segment.r }));
        const durationMs = GameConfig.baseAttackDelayMs * GameConfig.smallAttackDelayScale * Math.max(1, GameAI.ultimateSetting(character.id, "durationBaseTicks", 4));
        const tickMs = Math.max(1, small.delay);
        const damage = bigDamage * GameAI.ultimateSetting(character.id, "damageMultiplier", 0.24);
        GameRuntimeState.projectiles.push({
          kind: "lineHazardSetup",
          owner,
          profile: "big",
          source: { q: source.q, r: source.r },
          target: { q: target.q, r: target.r },
          lineCells,
          excludedCells,
          width: lineShape.width,
          fullDamageWidth: lineShape.fullDamageWidth,
          outerDamageMultiplier: lineShape.outerDamageMultiplier,
          visualType: attackVisualType(owner, "big"),
          createdAt: now,
          impactAt: now + tickMs,
          delay: tickMs,
          tickMs,
          fieldStartedAt: now,
          fieldEndAt: now + durationMs,
          damage,
          stunChance,
          headStunChance: options.hitStunChances?.head ?? stunChance,
          stackStun: true,
          attackId: options.attackId
        });
        return durationMs;
      }

      if (character.id === "quetzal") {
        const trail = (owner === "player" ? GameRuntimeState.snake : GameRuntimeState.computerSnake).map(segment => ({ q: segment.q, r: segment.r }));
        const duration = 3000;
        const extensionDamageMultiplier = Math.max(0, Math.min(1, (stock.protein || 0) / GameConfig.maxFoodStock));
        const outwardWidth = extensionDamageMultiplier > 0 ? 1 : 0;
        const tickMs = GameAI.ultimateSetting(character.id, "tickMs", GameConfig.baseStepMs);
        const slowDurationMs = GameAI.ultimateSetting(character.id, "slowDurationMs", 2000);
        GameRuntimeState.hazards.push({
          kind: "swamp",
          owner,
          cells: trail,
          damageExcludedCells: trail,
          visualExcludedCells: [],
          width: outwardWidth,
          minDistance: 0,
          outerDamageMultiplier: extensionDamageMultiplier,
          visualType: attackVisualType(owner, "big"),
          profile: "big",
          attackId: options.attackId,
          damage: bigDamage * GameAI.ultimateDamageMultiplier(character.id),
          stunChance,
          headStunChance: options.hitStunChances?.head ?? stunChance,
          stunTicksRemaining: 1,
          slowChance: 1,
          slowStack: false,
          slowDurationMs,
          startedAt: now + small.delay,
          nextTickAt: now + small.delay,
          tickMs,
          endAt: now + small.delay + duration
        });
        return small.delay + duration;
      }

      if (character.id === "sandworm") {
        const armorFrom = now + small.delay * GameAI.ultimateSetting(character.id, "superArmorDelayMultiplier", 1);
        const armorUntil = armorFrom + GameAI.ultimateSetting(character.id, "superArmorDurationMs", 3000);
        const undergroundFrom = now + small.delay * GameAI.ultimateSetting(character.id, "invisibleDelayMultiplier", 2);
        const undergroundUntil = undergroundFrom + GameAI.ultimateSetting(character.id, "invisibleDurationMs", 1500);
        const delay = small.delay * GameAI.ultimateSetting(character.id, "impactDelayMultiplier", 3);
        if (owner === "player") {
          GameRuntimeState.playerSandwormArmorFrom = armorFrom;
          GameRuntimeState.playerSandwormArmorUntil = Math.max(GameRuntimeState.playerSandwormArmorUntil, armorUntil);
          GameRuntimeState.playerUndergroundFrom = undergroundFrom;
          GameRuntimeState.playerUndergroundUntil = Math.max(GameRuntimeState.playerUndergroundUntil, undergroundUntil);
        } else {
          GameRuntimeState.computerSandwormArmorFrom = armorFrom;
          GameRuntimeState.computerSandwormArmorUntil = Math.max(GameRuntimeState.computerSandwormArmorUntil, armorUntil);
          GameRuntimeState.computerUndergroundFrom = undergroundFrom;
          GameRuntimeState.computerUndergroundUntil = Math.max(GameRuntimeState.computerUndergroundUntil, undergroundUntil);
        }
        pushCircleAttack({
          owner,
          profile: "big",
          source,
          target,
          createdAt: now,
          impactAt: now + delay,
          delay,
          radius: Math.max(0.5, small.radius * 0.5),
          damage: bigDamage * GameAI.ultimateSetting(character.id, "damageMultiplier", 7),
          stunChance,
          headStunChance: options.hitStunChances?.head ?? stunChance,
          hidden: true,
          sandwormHidden: true,
          sandwormParalyzeOnBody: true,
          sandwormKillOnHead: true,
          attackId: options.attackId
        });
        return delay;
      }

      if (character.id === "dragon") {
        const spiritRadius = small.radius * GameAI.ultimateSetting(character.id, "radiusMultiplier", 2);
        const impactDamage = bigDamage * GameAI.ultimateSetting(character.id, "impactDamageMultiplier", 1.08);
        const radiationTotalDamage = bigDamage * GameAI.ultimateSetting(character.id, "radiationDamageMultiplier", 2);
        const radiationDurationMs = GameAI.ultimateSetting(character.id, "radiationDurationMs", 4000);
        const radiationTickMs = GameAI.ultimateSetting(character.id, "radiationTickMs", 500);
        const firstImpactDelay = small.delay * GameAI.ultimateSetting(character.id, "firstImpactDelayMultiplier", 2);
        const visualType = "dragon-spirit-big";
        const volleys = 1;
        for (let index = 0; index < volleys; index += 1) {
          const impactDelay = firstImpactDelay + index * 2000;
          GameRuntimeState.projectiles.push({
            kind: "headCircle",
            owner,
            profile: "big",
            source: { q: source.q, r: source.r },
            target: { q: target.q, r: target.r },
            createdAt: now,
            impactAt: now + impactDelay,
            delay: impactDelay,
            radius: spiritRadius,
            damage: impactDamage,
            radiationDurationMs,
            radiationTickMs,
            radiationTotalDamage,
            stunChance,
            headStunChance: options.hitStunChances?.head ?? stunChance,
            flat: true,
            ignoreCasterInterrupt: true,
            visualType,
            attackId: options.attackId
          });
        }
        return firstImpactDelay + (volleys - 1) * 2000;
      }

      if (character.id === "gu_king") {
        const volleyIntervalMs = small.delay;
        const firstImpactDelay = small.delay;
        const targetSnake = owner === "player" ? GameRuntimeState.computerSnake : GameRuntimeState.snake;
        const damage = bigDamage * GameAI.ultimateSetting(character.id, "damageMultiplier", 1.414);
        let waveTarget = { q: target.q, r: target.r };
        for (let index = 0; index < 3; index += 1) {
          const impactDelay = firstImpactDelay + index * volleyIntervalMs;
          waveTarget = guKingBestDamageStep(waveTarget, targetSnake, small.radius, damage);
          pushCircleAttack({
            owner,
            profile: "big",
            target: waveTarget,
            createdAt: now,
            impactAt: now + impactDelay,
            delay: impactDelay,
            radius: small.radius,
            damage,
            stunChance,
            headStunChance: options.hitStunChances?.head ?? stunChance,
            attackId: options.attackId
          });
        }
        return firstImpactDelay + volleyIntervalMs * 2;
      }

      const big = attackStats(stock, "big");
      pushCircleAttack({ owner, profile: "big", target, createdAt: now, impactAt: now + big.delay, delay: big.delay, radius: big.radius, damage: big.damage * GameAI.ultimateDamageMultiplier(character.id), stunChance, headStunChance: options.hitStunChances?.head ?? stunChance, attackId: options.attackId });
      return big.delay;
    }

    function launchAttack(owner, target, now, profile = "big", options = {}) {
      const stock = owner === "player" ? GameRuntimeState.playerStock : GameRuntimeState.computerStock;
      const lastAttack = GameUI.lastAttackMsFor(owner, profile);
      const source = owner === "player" ? GameRuntimeState.snake[0] : GameRuntimeState.computerSnake[0];
      const character = GameUI.characterFor(owner);
      const isSmall = profile === "small";
      if (!GameUI.canAttack(owner, profile)) return false;
      if (now - lastAttack < GameUI.attackProfileCooldown(stock, profile, character.id)) return false;
      const stats = attackStats(stock, profile);
      const hitStunChances = attackHitStunChances(stock);
      const stunChance = hitStunChances.body;
      const vulnerabilityChance = !isSmall && character.id === "lobster"
        ? lobsterPalmVulnerabilityChance(stock)
        : 0;
      const attackId = nextAttackId(owner, profile, now);
      recordSkillCast(owner, profile, attackId, {
        resourcesSpent: attackResourceCostUnits(profile)
      });
      GameUI.consumeAttackCost(owner, stock, profile);
      if (owner === "player") {
        GameUI.setLastAttackMsFor(owner, profile, now);
        GameRuntimeState.playerBombFlashUntil = now + 1200;
      } else {
        GameUI.setLastAttackMsFor(owner, profile, now);
        GameRuntimeState.computerBombFlashUntil = now + 1200;
      }
      GameAudio.playCharacter(owner, isSmall ? "small" : "big");
      if (!isSmall) {
        GameRender.triggerUltimateCutin?.(owner, character, now);
      }
      const poseDuration = isSmall
        ? stats.delay
        : scheduleCharacterBigAttack(owner, character, source, target, now, stock, stunChance, { ...options, vulnerabilityChance, hitStunChances, attackId });
      if (isSmall) {
        GameRuntimeState.projectiles.push({
          kind: "circle",
          owner,
          profile,
          visualType: attackVisualType(owner, profile),
          source: { q: source.q, r: source.r },
          target: { q: target.q, r: target.r },
          createdAt: now,
          impactAt: now + stats.delay,
          delay: stats.delay,
          radius: stats.radius,
          damage: stats.damage,
          stunChance,
          headStunChance: hitStunChances.head,
          attackId
        });
      }
      GameUI.setFighterPose(owner, "attack", Math.max(180, Math.min(poseDuration, 520)));
      GameUI.showAttackCallout(owner, profile);
      updateHud();
      return true;
    }

    function damageSnake(parts, target, radius, damageScale) {
      return GameRules.damageSnake(parts, target, radius, damageScale);
    }

    function circleDamageMultiplier(distance, radius) {
      return GameRules.circleDamageMultiplier(distance, radius);
    }

    function circleAttackHitsHead(parts, target, radius) {
      const head = parts[0];
      return Boolean(head && target && circleDamageMultiplier(hexDistance(head, target), radius) > 0);
    }

    function stunChanceForHeadHit(hitHead, projectile) {
      return hitHead ? projectile.headStunChance ?? projectile.stunChance : projectile.stunChance;
    }

    function damageSnakeCells(parts, effectCells, width, damageScale, excludedCells = [], minDistance = 0, outerDamageMultiplier = 1, fullDamageWidth = 0) {
      return GameRules.damageSnakeCells(parts, effectCells, width, damageScale, excludedCells, minDistance, outerDamageMultiplier, fullDamageWidth);
    }

    function lineProjectileHitsHead(parts, projectile) {
      const head = parts[0];
      if (!head) return false;
      if (cellKeySet(projectile.excludedCells || []).has(keyOf(head))) return false;
      return (projectile.lineCells || []).some(cell => {
        const distance = hexDistance(head, cell);
        if (distance < (projectile.minDistance || 0) || distance > (projectile.width || 0)) return false;
        return lineBandDamageMultiplier(distance, {
          width: projectile.width || 0,
          fullDamageWidth: projectile.fullDamageWidth || 0,
          outerDamageMultiplier: projectile.outerDamageMultiplier ?? 1
        }) > 0;
      });
    }

    function lineProjectileStunChance(parts, projectile) {
      return stunChanceForHeadHit(lineProjectileHitsHead(parts, projectile), projectile);
    }

    function effectCellsHitHead(parts, effectCells = [], width = 0, excludedCells = [], minDistance = 0, outerDamageMultiplier = 1, fullDamageWidth = 0) {
      const head = parts[0];
      if (!head) return false;
      if (cellKeySet(excludedCells || []).has(keyOf(head))) return false;
      return effectCells.some(cell => {
        const distance = hexDistance(head, cell);
        if (distance < minDistance || distance > width) return false;
        return lineBandDamageMultiplier(distance, { width, fullDamageWidth, outerDamageMultiplier }) > 0;
      });
    }

    function hazardHitsHead(parts, hazard, excludedCells = []) {
      if (hazard.kind === "radiation") return circleAttackHitsHead(parts, hazard.target, hazard.radius);
      return effectCellsHitHead(
        parts,
        hazard.cells || hazard.lineCells || [],
        hazard.width || 0,
        excludedCells,
        hazard.minDistance || 0,
        hazard.outerDamageMultiplier ?? 1,
        hazard.fullDamageWidth || 0
      );
    }

    function snakeBodyHitAtCenter(parts, target) {
      return parts.slice(1).some(segment => keyOf(segment) === keyOf(target));
    }

    function snakeHeadHitAtCenter(parts, target) {
      return Boolean(parts[0] && keyOf(parts[0]) === keyOf(target));
    }

    function isOwnerVulnerable(owner) {
      return owner === "player" ? GameRuntimeState.playerVulnerable : GameRuntimeState.computerVulnerable;
    }

    function setOwnerVulnerable(owner, vulnerable) {
      if (owner === "player") GameRuntimeState.playerVulnerable = vulnerable;
      else GameRuntimeState.computerVulnerable = vulnerable;
    }

    function applyBlastDamage(owner, damage, now = performance.now(), source = null) {
      if (damage <= 0) return 0;
      if (isOwnerDamageImmune(owner, now)) return 0;
      const beforeHp = owner === "player" ? GameRuntimeState.playerHp : GameRuntimeState.computerHp;
      const wasVulnerable = isOwnerVulnerable(owner);
      const finalDamage = wasVulnerable ? damage * 2 : damage;
      if (wasVulnerable) setOwnerVulnerable(owner, false);
      if (owner === "player") {
        GameRuntimeState.playerHp = Math.max(0, GameRuntimeState.playerHp - finalDamage);
      } else {
        GameRuntimeState.computerHp = Math.max(0, GameRuntimeState.computerHp - finalDamage);
      }
      recordDamageEvent(source, owner, finalDamage, now, beforeHp);
      const isUltimate = source?.profile === "big";
      const isKill = beforeHp > 0 && beforeHp - finalDamage <= 0;
      GameRender.emitDamagePopup?.(owner, finalDamage, {
        vulnerable: wasVulnerable,
        isUltimate
      }, now);
      GameRender.triggerHitImpact?.({
        isUltimate,
        isCrit: wasVulnerable,
        isKill
      }, now);
      if (owner === "computer" && source?.owner === "player") {
        triggerCombatHaptic(isKill || isUltimate ? "hitBig" : wasVulnerable ? "crit" : "hitSmall");
      } else if (owner === "player") {
        triggerCombatHaptic(isKill || isUltimate ? "hitBig" : "hurt");
      }
      return finalDamage;
    }

    function interruptCasting(owner) {
      const beforeCount = GameRuntimeState.projectiles.length;
      GameRuntimeState.projectiles = GameRuntimeState.projectiles.filter(projectile => projectile.owner !== owner || projectile.ignoreCasterInterrupt);
      return GameRuntimeState.projectiles.length !== beforeCount;
    }

    function applyAttackStun(owner, chance = GameConfig.baseAttackStunChance, now = performance.now(), options = {}) {
      if (Math.random() >= chance) return false;
      if (isOwnerSandwormArmored(owner, now)) {
        clearOwnerAbnormalStatus(owner, now);
        return false;
      }
      const interrupted = options.interrupt !== false && interruptCasting(owner);
      const currentStunUntil = owner === "player" ? GameRuntimeState.playerStunUntil : GameRuntimeState.computerStunUntil;
      const stunBase = options.stack ? Math.max(now, currentStunUntil) : now;
      const stunUntil = stunBase + GameConfig.attackStunMs;
      const slowUntil = stunUntil + GameConfig.attackSlowMs;
      if (owner === "player") {
        GameRuntimeState.playerStunUntil = Math.max(GameRuntimeState.playerStunUntil, stunUntil);
        GameRuntimeState.playerSlowUntil = Math.max(GameRuntimeState.playerSlowUntil, slowUntil);
        triggerCombatHaptic("stun");
      } else {
        GameRuntimeState.computerStunUntil = Math.max(GameRuntimeState.computerStunUntil, stunUntil);
        GameRuntimeState.computerSlowUntil = Math.max(GameRuntimeState.computerSlowUntil, slowUntil);
      }
      GameUI.showStatusCallout(owner, interrupted ? "暈眩！招式中斷" : "暈眩！", { interrupted });
      return true;
    }

    function applyAttackSlow(owner, chance = 1, durationMs = 2000, now = performance.now(), options = {}) {
      if (Math.random() >= chance) return false;
      if (isOwnerSandwormArmored(owner, now)) {
        clearOwnerAbnormalStatus(owner, now);
        return false;
      }
      const currentSlowUntil = owner === "player" ? GameRuntimeState.playerSlowUntil : GameRuntimeState.computerSlowUntil;
      const slowUntil = options.stack === false && currentSlowUntil > now
        ? currentSlowUntil
        : Math.max(currentSlowUntil, now + durationMs);
      if (owner === "player") {
        GameRuntimeState.playerSlowUntil = slowUntil;
      } else {
        GameRuntimeState.computerSlowUntil = slowUntil;
      }
      return true;
    }

    function applyVulnerability(owner, chance = GameConfig.baseAttackStunChance, now = performance.now()) {
      if (Math.random() >= chance) return false;
      if (isOwnerSandwormArmored(owner, now)) {
        clearOwnerAbnormalStatus(owner, now);
        return false;
      }
      setOwnerVulnerable(owner, true);
      GameUI.showStatusCallout(owner, "易傷");
      return true;
    }

    function applyCollisionPenalty(owner, severity = 1, now = performance.now()) {
      if (isOwnerSandwormArmored(owner, now)) {
        clearOwnerAbnormalStatus(owner, now);
        return false;
      }
      const interrupted = interruptCasting(owner);
      const stunUntil = now + GameConfig.collisionStunMs * severity;
      const slowUntil = stunUntil + GameConfig.collisionSlowMs * severity;
      if (owner === "player") {
        GameRuntimeState.playerStunUntil = Math.max(GameRuntimeState.playerStunUntil, stunUntil);
        GameRuntimeState.playerSlowUntil = Math.max(GameRuntimeState.playerSlowUntil, slowUntil);
        GameRuntimeState.playerCollisionParalysisMs += GameConfig.collisionStunMs * severity;
        triggerCombatHaptic("collision");
        if (interrupted) GameUI.showStatusCallout(owner, severity > 1 ? "重度麻痺！招式中斷" : "麻痺！招式中斷", { interrupted });
        return GameRuntimeState.playerCollisionParalysisMs > GameConfig.maxCollisionParalysisMs;
      } else {
        GameRuntimeState.computerStunUntil = Math.max(GameRuntimeState.computerStunUntil, stunUntil);
        GameRuntimeState.computerSlowUntil = Math.max(GameRuntimeState.computerSlowUntil, slowUntil);
        GameRuntimeState.computerCollisionParalysisMs += GameConfig.collisionStunMs * severity;
        if (interrupted) GameUI.showStatusCallout(owner, severity > 1 ? "重度麻痺！招式中斷" : "麻痺！招式中斷", { interrupted });
        return GameRuntimeState.computerCollisionParalysisMs > GameConfig.maxCollisionParalysisMs;
      }
    }

    function applyCollisionParalysis(owner, now = performance.now()) {
      if (isOwnerSandwormArmored(owner, now)) {
        clearOwnerAbnormalStatus(owner, now);
        return false;
      }
      const interrupted = interruptCasting(owner);
      const stunUntil = now + GameConfig.collisionStunMs;
      const slowUntil = stunUntil + GameConfig.collisionSlowMs;
      if (owner === "player") {
        GameRuntimeState.playerStunUntil = Math.max(GameRuntimeState.playerStunUntil, stunUntil);
        GameRuntimeState.playerSlowUntil = Math.max(GameRuntimeState.playerSlowUntil, slowUntil);
      } else {
        GameRuntimeState.computerStunUntil = Math.max(GameRuntimeState.computerStunUntil, stunUntil);
        GameRuntimeState.computerSlowUntil = Math.max(GameRuntimeState.computerSlowUntil, slowUntil);
      }
      if (interrupted) GameUI.showStatusCallout(owner, "麻痺！招式中斷", { interrupted });
      return true;
    }

    function collisionSeverity(selfHit, opponentHit) {
      if (selfHit) return 2;
      if (opponentHit) return 1;
      return 0;
    }

    function resolveProjectiles(now) {
      const landed = GameRuntimeState.projectiles.filter(projectile => now >= projectile.impactAt);
      if (!landed.length) return;
      GameRuntimeState.projectiles = GameRuntimeState.projectiles.filter(projectile => now < projectile.impactAt);

      landed.forEach(projectile => {
        let playerDamage = 0;
        let computerDamage = 0;
        let playerStunChance = projectile.stunChance;
        let computerStunChance = projectile.stunChance;
        if (projectile.kind === "lineHazardSetup") {
          GameRuntimeState.hazards.push({
            kind: "lineHazard",
            owner: projectile.owner,
            cells: projectile.lineCells,
            damageExcludedCells: projectile.excludedCells,
            visualExcludedCells: projectile.excludedCells,
            width: projectile.width,
            minDistance: projectile.minDistance || 0,
            fullDamageWidth: projectile.fullDamageWidth || 0,
            outerDamageMultiplier: projectile.outerDamageMultiplier ?? 1,
            visualType: projectile.visualType,
            damage: projectile.damage,
            profile: projectile.profile,
            attackId: projectile.attackId,
            stunChance: projectile.stunChance,
            headStunChance: projectile.headStunChance,
            stackStun: projectile.stackStun,
            startedAt: projectile.fieldStartedAt ?? now,
            nextTickAt: now,
            tickMs: projectile.tickMs,
            endAt: projectile.fieldEndAt ?? now
          });
          return;
        } else if (projectile.kind === "lobsterPalmSetup") {
          const source = GameAI.ownerHead(projectile.owner);
          if (source) {
            scheduleLobsterPalmVolley({
              owner: projectile.owner,
              source,
              direction: Number.isInteger(projectile.direction) ? projectile.direction : ownerDirection(projectile.owner),
              targetSnake: projectile.owner === "player" ? GameRuntimeState.computerSnake : GameRuntimeState.snake,
              now,
              smallDelay: projectile.smallDelay,
              fistStepMs: projectile.fistStepMs,
              contactRadius: projectile.radius,
              contactDamage: projectile.damage,
              burstRadius: projectile.burstRadius,
              burstDamage: projectile.burstDamage,
              stunChance: projectile.stunChance,
              headStunChance: projectile.headStunChance,
              vulnerabilityChance: projectile.vulnerabilityChance,
              visualType: projectile.visualType,
              hand: projectile.hand,
              attackId: projectile.attackId
            });
          }
          return;
        } else if (projectile.kind === "lobsterPalm") {
          return;
        } else if (projectile.kind === "lobsterPalmBurst") {
          const defenderOwner = projectile.owner === "player" ? "computer" : "player";
          const defenderSnake = defenderOwner === "player" ? GameRuntimeState.snake : GameRuntimeState.computerSnake;
          const contactDamage = damageSnake(defenderSnake, projectile.target, projectile.radius, projectile.damage);
          if (defenderOwner === "player") playerDamage += contactDamage;
          else computerDamage += contactDamage;
          playerDamage += damageSnake(GameRuntimeState.snake, projectile.target, projectile.burstRadius, projectile.burstDamage);
          computerDamage += damageSnake(GameRuntimeState.computerSnake, projectile.target, projectile.burstRadius, projectile.burstDamage);
          const playerHeadHit = (defenderOwner === "player" && projectile.damage > 0 && circleAttackHitsHead(GameRuntimeState.snake, projectile.target, projectile.radius))
            || (projectile.burstDamage > 0 && circleAttackHitsHead(GameRuntimeState.snake, projectile.target, projectile.burstRadius));
          const computerHeadHit = (defenderOwner === "computer" && projectile.damage > 0 && circleAttackHitsHead(GameRuntimeState.computerSnake, projectile.target, projectile.radius))
            || (projectile.burstDamage > 0 && circleAttackHitsHead(GameRuntimeState.computerSnake, projectile.target, projectile.burstRadius));
          playerStunChance = stunChanceForHeadHit(playerHeadHit, projectile);
          computerStunChance = stunChanceForHeadHit(computerHeadHit, projectile);
          addProjectileBlastVisual(projectile, now);
        } else if (projectile.kind === "line") {
          playerDamage = damageSnakeCells(GameRuntimeState.snake, projectile.lineCells, projectile.width, projectile.damage, projectile.excludedCells, 0, projectile.outerDamageMultiplier ?? 1, projectile.fullDamageWidth ?? 0);
          computerDamage = damageSnakeCells(GameRuntimeState.computerSnake, projectile.lineCells, projectile.width, projectile.damage, projectile.excludedCells, 0, projectile.outerDamageMultiplier ?? 1, projectile.fullDamageWidth ?? 0);
          playerStunChance = lineProjectileStunChance(GameRuntimeState.snake, projectile);
          computerStunChance = lineProjectileStunChance(GameRuntimeState.computerSnake, projectile);
          addProjectileBlastVisual(projectile, now);
        } else {
          const radiationDamage = projectile.kind === "headCircle" && projectile.radiationDurationMs
            ? projectile.radiationTotalDamage / Math.max(1, Math.ceil(projectile.radiationDurationMs / projectile.radiationTickMs))
            : 0;
          const { explosionTarget, radius } = addProjectileBlastVisual(projectile, now, { radiationDamage });
          const damage = projectile.damage || 1;
          playerDamage = damageSnake(GameRuntimeState.snake, explosionTarget, radius, damage);
          computerDamage = damageSnake(GameRuntimeState.computerSnake, explosionTarget, radius, damage);
          playerStunChance = stunChanceForHeadHit(circleAttackHitsHead(GameRuntimeState.snake, explosionTarget, radius), projectile);
          computerStunChance = stunChanceForHeadHit(circleAttackHitsHead(GameRuntimeState.computerSnake, explosionTarget, radius), projectile);
          if (projectile.sandwormParalyzeOnBody || projectile.sandwormKillOnHead) {
            if (projectile.owner !== "player") {
              if (projectile.sandwormKillOnHead && snakeHeadHitAtCenter(GameRuntimeState.snake, explosionTarget)) playerDamage = Math.max(playerDamage, GameRuntimeState.playerHp);
              else if (projectile.sandwormParalyzeOnBody && snakeBodyHitAtCenter(GameRuntimeState.snake, explosionTarget)) applyCollisionParalysis("player", now);
            }
            if (projectile.owner !== "computer") {
              if (projectile.sandwormKillOnHead && snakeHeadHitAtCenter(GameRuntimeState.computerSnake, explosionTarget)) computerDamage = Math.max(computerDamage, GameRuntimeState.computerHp);
              else if (projectile.sandwormParalyzeOnBody && snakeBodyHitAtCenter(GameRuntimeState.computerSnake, explosionTarget)) applyCollisionParalysis("computer", now);
            }
          }
        }
        if (projectile.owner === "player") playerDamage = 0;
        if (projectile.owner === "computer") computerDamage = 0;
        if (isOwnerDamageImmune("player", now)) playerDamage = 0;
        if (isOwnerDamageImmune("computer", now)) computerDamage = 0;
        triggerSmallHitShake(projectile, playerDamage, computerDamage, now);
        const playerAppliedDamage = applyBlastDamage("player", playerDamage, now, projectile);
        const computerAppliedDamage = applyBlastDamage("computer", computerDamage, now, projectile);
        if (projectile.owner !== "player" && playerAppliedDamage > 0) applyAttackStun("player", playerStunChance, now, { stack: projectile.stackStun });
        if (projectile.owner !== "computer" && computerAppliedDamage > 0) applyAttackStun("computer", computerStunChance, now, { stack: projectile.stackStun });
        if (projectile.owner !== "player" && playerAppliedDamage > 0 && projectile.vulnerabilityChance > 0) applyVulnerability("player", projectile.vulnerabilityChance, now);
        if (projectile.owner !== "computer" && computerAppliedDamage > 0 && projectile.vulnerabilityChance > 0) applyVulnerability("computer", projectile.vulnerabilityChance, now);
      });
      GameRuntimeState.blasts = GameRuntimeState.blasts.filter(blast => now <= blast.endAt);
      if (GameRuntimeState.playerHp <= 0 || GameRuntimeState.computerHp <= 0) {
        endGame(GameRuntimeState.playerHp <= 0, GameRuntimeState.computerHp <= 0);
      }
    }

    function addProjectileBlastVisual(projectile, now, options = {}) {
      if (projectile.kind === "lobsterPalmSetup") return {};
      if (projectile.kind === "lobsterPalm") return {};
      if (projectile.kind === "lobsterPalmBurst") {
        const visualType = burstVisualType(projectile);
        const blast = {
          kind: "circle",
          target: projectile.target,
          owner: projectile.owner,
          radius: projectile.burstRadius,
          visualType,
          hand: projectile.hand,
          startedAt: now,
          endAt: now + GameConfig.blastDurationMs * 1.25
        };
        GameRuntimeState.blasts.push(blast);
        GameRender.emitBlastVfx?.(blast, characterForVisualType(projectile.owner, visualType), now);
        GameRender.triggerBoardShake(visualType, now);
        return { visualType };
      }
      if (projectile.kind === "lineHazardSetup") {
        const visualType = projectile.visualType || attackVisualType(projectile.owner, projectile.profile);
        const blast = {
          kind: "line",
          lineCells: projectile.lineCells,
          excludedCells: projectile.excludedCells,
          width: projectile.width,
          fullDamageWidth: projectile.fullDamageWidth,
          outerDamageMultiplier: projectile.outerDamageMultiplier,
          target: projectile.target,
          owner: projectile.owner,
          visualType,
          startedAt: now,
          endAt: now + GameConfig.blastDurationMs
        };
        GameRuntimeState.blasts.push(blast);
        GameRender.emitBlastVfx?.(blast, characterForVisualType(projectile.owner, visualType), now);
        GameRender.triggerBoardShake(visualType, now);
        return { visualType };
      }
      if (projectile.kind === "line") {
        const visualType = projectile.visualType || attackVisualType(projectile.owner, projectile.profile);
        const blast = {
          kind: "line",
          lineCells: projectile.lineCells,
          excludedCells: projectile.excludedCells,
          width: projectile.width,
          fullDamageWidth: projectile.fullDamageWidth,
          outerDamageMultiplier: projectile.outerDamageMultiplier,
          target: projectile.target,
          owner: projectile.owner,
          visualType,
          startedAt: now,
          endAt: now + GameConfig.blastDurationMs
        };
        GameRuntimeState.blasts.push(blast);
        GameRender.emitBlastVfx?.(blast, characterForVisualType(projectile.owner, visualType), now);
        GameRender.triggerBoardShake(visualType, now);
        return { visualType };
      }
      if (projectile.kind === "headCircle" && projectile.followHead) {
        const head = GameAI.ownerHead(projectile.owner);
        projectile.explosionTarget = { q: head.q, r: head.r };
        projectile.target = { q: projectile.explosionTarget.q, r: projectile.explosionTarget.r };
      }
      const explosionTarget = projectile.explosionTarget || projectile.target;
      const explosionRadius = projectile.radius || GameConfig.baseBlastHexRadius;
      const visualType = projectile.visualType || attackVisualType(projectile.owner, projectile.profile);
      const blast = {
        kind: "circle",
        target: explosionTarget,
        owner: projectile.owner,
        radius: explosionRadius,
        visualType,
        hand: projectile.hand,
        startedAt: now,
        endAt: now + GameConfig.blastDurationMs
      };
      GameRuntimeState.blasts.push(blast);
      GameRender.emitBlastVfx?.(blast, characterForVisualType(projectile.owner, visualType), now);
      GameRender.triggerBoardShake(visualType, now);
      if (projectile.kind === "headCircle" && projectile.radiationDurationMs) {
        GameRuntimeState.hazards.push({
          kind: "radiation",
          owner: projectile.owner,
          target: { q: explosionTarget.q, r: explosionTarget.r },
          radius: explosionRadius,
          width: explosionRadius,
          visualType: projectile.visualType === "dragon-spirit-big" ? "dragon-spirit-radiation" : "lobster-radiation",
          profile: projectile.profile || "big",
          attackId: projectile.attackId,
          damage: options.radiationDamage ?? 0,
          stunChance: 0,
          startedAt: now,
          nextTickAt: now + projectile.radiationTickMs,
          tickMs: projectile.radiationTickMs,
          endAt: now + projectile.radiationDurationMs
        });
      }
      return { explosionTarget, radius: explosionRadius, visualType };
    }

    function addProjectileImpactVisual(projectile, now) {
      addProjectileBlastVisual(projectile, now);
    }

    function advanceGameOverVisuals(now) {
      const landed = GameRuntimeState.projectiles.filter(projectile => now >= projectile.impactAt);
      if (landed.length) {
        GameRuntimeState.projectiles = GameRuntimeState.projectiles.filter(projectile => now < projectile.impactAt);
        landed.forEach(projectile => addProjectileImpactVisual(projectile, now));
      }
      GameRuntimeState.blasts = GameRuntimeState.blasts.filter(blast => now <= blast.endAt);
      GameRuntimeState.hazards = GameRuntimeState.hazards.filter(hazard => now <= hazard.endAt);
      GameRuntimeState.hazards.forEach(hazard => {
        if (now < hazard.startedAt || hazard.shaken) return;
        GameRender.triggerBoardShake(hazard.visualType || attackVisualType(hazard.owner, "big"), now);
        hazard.shaken = true;
      });
      const projectilesActive = GameRuntimeState.projectiles.some(projectile => now < projectile.impactAt);
      const blastsActive = GameRuntimeState.blasts.some(blast => now <= blast.endAt);
      const continuousSkillVisualsActive = GameRuntimeState.hazards.some(hazard => now <= hazard.endAt);
      const boardShakeActive = now < GameRuntimeState.boardShakeUntil;
      if (
        continuousSkillVisualsActive
        && GameRuntimeState.gameOverContinuousVisualDeadlineAt
        && now >= GameRuntimeState.gameOverContinuousVisualDeadlineAt
        && !projectilesActive
        && !blastsActive
        && !boardShakeActive
      ) {
        return false;
      }
      return projectilesActive || blastsActive || continuousSkillVisualsActive || boardShakeActive;
    }

    function showGameOverSettlement() {
      GameRuntimeState.gameOverSettlementPending = false;
      GameRuntimeState.gameOverLogoTransitionEndsAt = 0;
      if (!GameRuntimeState.gameOver || GameRuntimeState.running || GameReplay.isPlaybackMode()) return;
      GameUI.hideCharacterStage();
      GameUI.clearLogoTransition();
      GameUI.renderWinnerPortrait(GameRuntimeState.gameOverResultOwner, GameRuntimeState.gameOverPlayerLost, GameRuntimeState.gameOverComputerLost);
      Dom.overlay.classList.add("show");
      if (GameRuntimeState.gameOverRelayStartOptions) {
        const nextOptions = GameRuntimeState.gameOverRelayStartOptions;
        GameRuntimeState.gameOverRelayStartOptions = null;
        GameRuntimeState.relayRestartTimer = setTimeout(() => {
          GameRuntimeState.relayRestartTimer = null;
          if (!GameRuntimeState.relayMode && !GameRuntimeState.spectatorLeague) return;
          startGame(nextOptions);
        }, Math.max(900, GameConfig.gameOverRestartDelayMs + 80));
      }
    }

    function resolveHazards(now) {
      const activeHazards = GameRuntimeState.hazards.filter(hazard => now <= hazard.endAt);
      GameRuntimeState.hazards = activeHazards;
      activeHazards.forEach(hazard => {
        if (now < hazard.startedAt || now < hazard.nextTickAt) return;
        if (!hazard.shaken) {
          GameRender.triggerBoardShake(hazard.visualType || attackVisualType(hazard.owner, "big"), now);
          hazard.shaken = true;
        }
        hazard.nextTickAt = now + hazard.tickMs;
        const damageExcludedCells = hazard.damageExcludedCells || hazard.excludedCells || [];
        let playerDamage = hazard.kind === "radiation"
          ? damageSnake(GameRuntimeState.snake, hazard.target, hazard.radius, hazard.damage)
          : damageSnakeCells(GameRuntimeState.snake, hazard.cells, hazard.width, hazard.damage, hazard.owner === "player" ? damageExcludedCells : [], hazard.minDistance || 0, hazard.outerDamageMultiplier ?? 1, hazard.fullDamageWidth || 0);
        let computerDamage = hazard.kind === "radiation"
          ? damageSnake(GameRuntimeState.computerSnake, hazard.target, hazard.radius, hazard.damage)
          : damageSnakeCells(GameRuntimeState.computerSnake, hazard.cells, hazard.width, hazard.damage, hazard.owner === "computer" ? damageExcludedCells : [], hazard.minDistance || 0, hazard.outerDamageMultiplier ?? 1, hazard.fullDamageWidth || 0);
        const playerStunChance = stunChanceForHeadHit(
          hazardHitsHead(GameRuntimeState.snake, hazard, hazard.owner === "player" ? damageExcludedCells : []),
          hazard
        );
        const computerStunChance = stunChanceForHeadHit(
          hazardHitsHead(GameRuntimeState.computerSnake, hazard, hazard.owner === "computer" ? damageExcludedCells : []),
          hazard
        );
        const canApplyStun = (hazard.stunTicksRemaining ?? Infinity) > 0;
        if (hazard.owner === "player") playerDamage = 0;
        if (hazard.owner === "computer") computerDamage = 0;
        if (isOwnerDamageImmune("player", now)) playerDamage = 0;
        if (isOwnerDamageImmune("computer", now)) computerDamage = 0;
        const playerAppliedDamage = applyBlastDamage("player", playerDamage, now, hazard);
        const computerAppliedDamage = applyBlastDamage("computer", computerDamage, now, hazard);
        if (hazard.owner !== "player" && playerAppliedDamage > 0 && hazard.slowChance > 0) {
          applyAttackSlow("player", hazard.slowChance, hazard.slowDurationMs ?? 2000, now, { stack: hazard.slowStack });
        }
        if (hazard.owner !== "computer" && computerAppliedDamage > 0 && hazard.slowChance > 0) {
          applyAttackSlow("computer", hazard.slowChance, hazard.slowDurationMs ?? 2000, now, { stack: hazard.slowStack });
        }
        if (canApplyStun && hazard.owner !== "player" && playerAppliedDamage > 0) {
          applyAttackStun("player", playerStunChance, now, { interrupt: false, stack: hazard.stackStun });
        }
        if (canApplyStun && hazard.owner !== "computer" && computerAppliedDamage > 0) {
          applyAttackStun("computer", computerStunChance, now, { interrupt: false, stack: hazard.stackStun });
        }
        if (Number.isFinite(hazard.stunTicksRemaining)) {
          hazard.stunTicksRemaining = Math.max(0, hazard.stunTicksRemaining - 1);
        }
      });
      if (GameRuntimeState.playerHp <= 0 || GameRuntimeState.computerHp <= 0) {
        endGame(GameRuntimeState.playerHp <= 0, GameRuntimeState.computerHp <= 0);
      }
    }


export {
  addProjectileBlastVisual,
  addProjectileImpactVisual,
  advanceGameOverVisuals,
  applyAttackSlow,
  applyAttackStun,
  applyBlastDamage,
  applyCollisionParalysis,
  applyCollisionPenalty,
  applyVulnerability,
  attackHitStunChances,
  attackStats,
  attackVisualType,
  bandDistanceFromTotalWidth,
  bandShapeFromTotalWidth,
  boardLineThrough,
  burstVisualType,
  cellKeySet,
  cellsForwardFrom,
  cellsNearCells,
  characterForVisualType,
  circleAttackHitsHead,
  circleDamageMultiplier,
  collisionSeverity,
  damageSnake,
  damageSnakeCells,
  directionFromSourceToTarget,
  directionScreenAngle,
  directionVector,
  directionalAttackTarget,
  effectCellsHitHead,
  guKingBestDamageStep,
  hazardHitsHead,
  interruptCasting,
  isOwnerVulnerable,
  launchAttack,
  lineBandDamageMultiplier,
  lineProjectileHitsHead,
  lineProjectileStunChance,
  lobsterFistDirection,
  lobsterFistPath,
  lobsterPalmVulnerabilityChance,
  nextCell,
  nextWrappedCell,
  ownerDirection,
  pathHits,
  pointAlongPath,
  pushCircleAttack,
  resolveHazards,
  resolveProjectiles,
  scheduleCharacterBigAttack,
  scheduleLobsterPalmVolley,
  setDirection,
  setDirectionButtonHighlight,
  setOwnerVulnerable,
  showGameOverSettlement,
  snakeBodyHitAtCenter,
  snakeHeadHitAtCenter,
  stunChanceForHeadHit,
  triggerSmallHitShake,
  turnDistance
};
