import { advanceGameOverVisuals, applyCollisionPenalty, collisionSeverity, directionFromSourceToTarget, directionScreenAngle, directionVector, directionalAttackTarget, launchAttack, nextWrappedCell, ownerDirection, resolveHazards, resolveProjectiles, setDirection, setDirectionButtonHighlight, showGameOverSettlement } from "./combat-rules.js";
import { Dom, GameAI, GameAudio, GameConfig, GamePlatform, GamePresentationState, GameRender, GameReplay, GameRootState, GameRuntimeState, GameStats, GameStorage, GameUI } from "./context.js";
import { recordDailyChallengeAttempt } from "./daily-challenge.js";
import { formatLeagueStandings, recordLeagueResult } from "./spectator-league.js";
import { autoStartGame, beginStartLogoCountdown, buildResultShareData, clearMobileActionToast, finalizeMatchHighlights, isPlayerAutoControlActive, nearestInsideCell, placeFoods, recordReplaySnapshotThrottled, resultHighlightItems, returnToStartScreen, roundAxial, setResultHighlights, setStatus, showMobileActionToast, updateHud, updateHudThrottled, updateSkillTrainingResourceRefill } from "./match-hud.js";
import { broadcastNetworkSnapshot, clearGameOverSettlementTimer, hexDistance, isNetworkGuestActive, isNetworkHostActive, isNetworkMatchInProgress, isNetworkRoomActive, localNetworkLossFlags, localNetworkRole, networkAdapter, refreshSandwormProtections, resetNetworkReadyState, safeNetworkDirection, sendNetworkInput, setRelayMode, settleNetworkForfeit, updateAutoBattleControls, updateRelayControls } from "./network-session.js";
import { setGmOpen, setSettingsOpen } from "./panels-shell.js";
import { axialToPixel, flashAttackButton, flashAttackButtonDenied, keyOf, pixelToAxial, releaseAttackButtonHighlight, setAttackButtonHighlight, setSettingsLocked, triggerTouchFeedback, updatePerfOverlay } from "./settings-profiles.js";

    function advanceOwnerMovement(owner, next, eatenFood) {
      const parts = owner === "player" ? GameRuntimeState.snake : GameRuntimeState.computerSnake;
      const ate = Boolean(eatenFood);
      const stepNow = performance.now();
      GameRender.recordSnakeStep?.(owner, parts, stepNow);
      parts.unshift(next);
      if (!ate) {
        parts.pop();
        return null;
      }

      const eatenTypes = GameUI.foodTypeIds(eatenFood).map(typeId => GameConfig.foodTypeById.get(typeId)).filter(Boolean);
      const healAmount = GameUI.foodHealAmount();

      if (owner === "player") {
        const prevAmmo = GameUI.ammoFor("player");
        GameRuntimeState.score += 1;
        GameUI.collectFood("player", eatenFood);
        GameRuntimeState.best = Math.max(GameRuntimeState.best, GameRuntimeState.score);
        GameStorage.set("hexSnakeBest", String(GameRuntimeState.best));
        GameRuntimeState.lastFeedElapsedMs = 0;
        GameRuntimeState.lastPlayerFoodAt = stepNow;
        GameRuntimeState.playerFoodTargetKey = null;
        GameRuntimeState.playerFoodTargetAt = 0;
        GameRuntimeState.playerHp = Math.min(GameUI.maxHpForSnake(GameRuntimeState.snake), GameRuntimeState.playerHp + healAmount);
        GameRender.emitFoodBurst?.(next, eatenTypes, owner, healAmount, stepNow);
        if (!isPlayerAutoControlActive() && !GameReplay.isPlaybackMode()) {
          const nextAmmo = GameUI.ammoFor("player");
          GamePlatform.haptics?.pattern?.(nextAmmo > prevAmmo ? "bombReady" : "eat");
        }
      } else {
        GameRuntimeState.computerScore += 1;
        GameRuntimeState.lastComputerFoodAt = stepNow;
        GameRuntimeState.computerFoodTargetKey = null;
        GameRuntimeState.computerFoodTargetAt = 0;
        if (GameAI.computerCanGrow()) {
          GameUI.collectFood("computer", eatenFood);
          GameRuntimeState.computerHp = Math.min(GameUI.maxHpForSnake(GameRuntimeState.computerSnake), GameRuntimeState.computerHp + healAmount);
        } else {
          parts.pop();
        }
        GameRender.emitFoodBurst?.(next, eatenTypes, owner, 0, stepNow);
      }

      return { owner, key: keyOf(next) };
    }

    function replaceConsumedFoods(consumedFoods, attemptedFood = false) {
      const consumed = consumedFoods.filter(Boolean);
      if (!attemptedFood && !consumed.length) return;
      const eatenKeys = new Set(consumed.map(food => food.key));
      if (eatenKeys.size) GameRuntimeState.foods = GameRuntimeState.foods.filter(food => !eatenKeys.has(keyOf(food)));
      placeFoods(consumed.map(food => food.owner));
    }

    function consumeQueuedPlayerDirection() {
      if (GameRuntimeState.queuedDir === null || GameRuntimeState.queuedDir === undefined) return;
      const queued = GameRuntimeState.queuedDir;
      GameRuntimeState.queuedDir = null;
      if (GameRuntimeState.snake.length < 2 || (queued + 3) % 6 !== GameRuntimeState.dir) {
        GameRuntimeState.nextDir = queued;
        setDirectionButtonHighlight(queued);
      }
    }

    function step(headCollisionOrder = "simultaneous", now = performance.now()) {
      if (isPlayerAutoControlActive()) {
        GameRuntimeState.nextDir = GameAI.chooseAutoDirection("player");
        GameRuntimeState.queuedDir = null;
        setDirectionButtonHighlight(GameRuntimeState.nextDir);
      }
      GameRuntimeState.dir = GameRuntimeState.nextDir;
      consumeQueuedPlayerDirection();
      if (!isNetworkHostActive()) GameRuntimeState.computerDir = GameAI.chooseComputerDirection();

      const next = nextWrappedCell(GameRuntimeState.snake[0], GameRuntimeState.dir);
      const computerNext = nextWrappedCell(GameRuntimeState.computerSnake[0], GameRuntimeState.computerDir);
      const nextKey = keyOf(next);
      const computerNextKey = keyOf(computerNext);
      const eatenFood = GameRuntimeState.foods.find(food => next.q === food.q && next.r === food.r);
      const computerEatenFood = GameRuntimeState.foods.find(food => computerNext.q === food.q && computerNext.r === food.r);
      const eating = Boolean(eatenFood);
      const computerEating = Boolean(computerEatenFood);
      const body = eating ? GameRuntimeState.snake : GameRuntimeState.snake.slice(0, -1);
      const computerBody = computerEating ? GameRuntimeState.computerSnake : GameRuntimeState.computerSnake.slice(0, -1);
      const playerSelfHit = body.some(segment => keyOf(segment) === nextKey);
      const computerSelfHit = computerBody.some(segment => keyOf(segment) === computerNextKey);
      let playerOpponentHit = computerBody.some(segment => keyOf(segment) === nextKey);
      let computerOpponentHit = body.some(segment => keyOf(segment) === computerNextKey);
      if (nextKey === computerNextKey) {
        if (headCollisionOrder === "playerFirst") {
          computerOpponentHit = true;
        } else if (headCollisionOrder === "computerFirst") {
          playerOpponentHit = true;
        } else {
          playerOpponentHit = true;
          computerOpponentHit = true;
        }
      }
      if (nextKey === keyOf(GameRuntimeState.computerSnake[0]) && computerNextKey === keyOf(GameRuntimeState.snake[0])) {
        playerOpponentHit = true;
        computerOpponentHit = true;
      }

      let playerCollision = collisionSeverity(playerSelfHit, playerOpponentHit);
      let computerCollision = collisionSeverity(computerSelfHit, computerOpponentHit);
      if (computerCollision && !playerCollision && GameRuntimeState.computerSnake.some(segment => keyOf(segment) === nextKey)) {
        playerOpponentHit = true;
        playerCollision = collisionSeverity(playerSelfHit, playerOpponentHit);
      }
      if (playerCollision && !computerCollision && GameRuntimeState.snake.some(segment => keyOf(segment) === computerNextKey)) {
        computerOpponentHit = true;
        computerCollision = collisionSeverity(computerSelfHit, computerOpponentHit);
      }
      const playerParalysisLimitReached = playerCollision && applyCollisionPenalty("player", playerCollision);
      const computerParalysisLimitReached = computerCollision && applyCollisionPenalty("computer", computerCollision);
      if (playerCollision || computerCollision) {
        setStatus("撞擊造成麻痺與減速，撞到自己懲罰加倍。");
      }
      if (playerParalysisLimitReached || computerParalysisLimitReached) {
        endGame(playerParalysisLimitReached, computerParalysisLimitReached);
        return;
      }

      const playerConsumedFood = !playerCollision ? advanceOwnerMovement("player", next, eatenFood) : null;
      const computerConsumedFood = !computerCollision ? advanceOwnerMovement("computer", computerNext, computerEatenFood) : null;
      replaceConsumedFoods([playerConsumedFood, computerConsumedFood], eating || computerEating);

      if (!playerCollision && GameRuntimeState.running && !GameRuntimeState.paused) GameAI.maybeAutoBattlePlayerAttack(now);
      if (!computerCollision && GameRuntimeState.running && !GameRuntimeState.paused && !isNetworkHostActive()) GameAI.maybeComputerAttack(now);
      updateHud();
    }

    function stepPlayerOnly(now = performance.now()) {
      if (isPlayerAutoControlActive()) {
        GameRuntimeState.nextDir = GameAI.chooseAutoDirection("player");
        GameRuntimeState.queuedDir = null;
        setDirectionButtonHighlight(GameRuntimeState.nextDir);
      }
      GameRuntimeState.dir = GameRuntimeState.nextDir;
      consumeQueuedPlayerDirection();
      const next = nextWrappedCell(GameRuntimeState.snake[0], GameRuntimeState.dir);
      const nextKey = keyOf(next);
      const eatenFood = GameRuntimeState.foods.find(food => next.q === food.q && next.r === food.r);
      const eating = Boolean(eatenFood);
      const body = eating ? GameRuntimeState.snake : GameRuntimeState.snake.slice(0, -1);
      const playerSelfHit = body.some(segment => keyOf(segment) === nextKey);
      const playerOpponentHit = GameRuntimeState.computerSnake.some(segment => keyOf(segment) === nextKey);
      const playerCollision = collisionSeverity(playerSelfHit, playerOpponentHit);

      if (playerCollision) {
        const playerParalysisLimitReached = applyCollisionPenalty("player", playerCollision);
        setStatus("撞擊造成麻痺與減速，撞到自己懲罰加倍。");
        updateHud();
        if (playerParalysisLimitReached) endGame(true, false);
        return;
      }

      const consumedFood = advanceOwnerMovement("player", next, eatenFood);
      replaceConsumedFoods([consumedFood], eating);
      if (GameRuntimeState.running && !GameRuntimeState.paused) GameAI.maybeAutoBattlePlayerAttack(now);
      updateHud();
    }

    function stepComputerOnly(now = performance.now()) {
      if (!isNetworkHostActive()) GameRuntimeState.computerDir = GameAI.chooseComputerDirection();
      const computerNext = nextWrappedCell(GameRuntimeState.computerSnake[0], GameRuntimeState.computerDir);
      const computerNextKey = keyOf(computerNext);
      const computerEatenFood = GameRuntimeState.foods.find(food => computerNext.q === food.q && computerNext.r === food.r);
      const computerEating = Boolean(computerEatenFood);
      const computerBody = computerEating ? GameRuntimeState.computerSnake : GameRuntimeState.computerSnake.slice(0, -1);
      const computerSelfHit = computerBody.some(segment => keyOf(segment) === computerNextKey);
      const computerOpponentHit = GameRuntimeState.snake.some(segment => keyOf(segment) === computerNextKey);
      const computerCollision = collisionSeverity(computerSelfHit, computerOpponentHit);

      if (computerCollision) {
        const computerParalysisLimitReached = applyCollisionPenalty("computer", computerCollision);
        setStatus("P2 撞擊後麻痺並減速。");
        updateHud();
        if (computerParalysisLimitReached) endGame(false, true);
        return;
      }

      const consumedFood = advanceOwnerMovement("computer", computerNext, computerEatenFood);
      replaceConsumedFoods([consumedFood], computerEating);
      if (GameRuntimeState.running && !GameRuntimeState.paused && !isNetworkHostActive()) GameAI.maybeComputerAttack(now);
      updateHud();
    }

    function endGame(playerLost = true, computerLost = false) {
      if (GameRuntimeState.gameOver) return;
      clearGameOverSettlementTimer();
      const activeLeague = GameRuntimeState.spectatorLeague && !GameRuntimeState.spectatorLeague.completed
        ? GameRuntimeState.spectatorLeague
        : null;
      const shouldContinueRelay = Boolean(activeLeague) || (GameRuntimeState.relayMode && (GameRuntimeState.computerBattleMode || GameRuntimeState.playerAutoMode));
      const endedInAutoMode = isPlayerAutoControlActive();
      const shouldUseGameOverLogo = !endedInAutoMode && !shouldContinueRelay && !GameReplay.isPlaybackMode();
      const nextRelayStartOptions = activeLeague
        ? { computerBattle: true, spectatorLeague: true }
        : GameRuntimeState.computerBattleMode
          ? { computerBattle: true }
          : { playerAuto: true };
      const gameOverAt = performance.now();
      GameReplay.finishRecording(playerLost, computerLost);
      GameRuntimeState.running = false;
      GameRuntimeState.playerAutoMode = false;
      GameRuntimeState.computerBattleManualOverride = false;
      GameRuntimeState.gameOver = true;
      if (shouldUseGameOverLogo) GameUI.showCharacterStage({ rebuild: false, "overlay": true });
      else GameUI.hideCharacterStage();
      GameRuntimeState.gameOverContinuousVisualDeadlineAt = gameOverAt + GameConfig.gameOverContinuousVisualMaxWaitMs;
      GameRuntimeState.gameOverLogoTransitionEndsAt = shouldUseGameOverLogo ? gameOverAt + GamePresentationState.logoTransitionDurationMs : 0;
      updateAutoBattleControls();
      GameRuntimeState.restartUnlockAt = gameOverAt + (shouldUseGameOverLogo ? GamePresentationState.logoTransitionDurationMs : GameConfig.gameOverRestartDelayMs);
      setSettingsLocked(false);
      if (GameRuntimeState.totalElapsedMs > GameRuntimeState.bestTotalMs) {
        GameRuntimeState.bestTotalMs = GameRuntimeState.totalElapsedMs;
        GameStorage.set("hexSnakeBestTotalMs", String(Math.floor(GameRuntimeState.bestTotalMs)));
      }
      updateHud();
      broadcastNetworkSnapshot(gameOverAt, true, true, {
        playerLost,
        computerLost,
        surrendered: Boolean(GameRootState.replay.surrendered)
      });
      const winnerOwner = (!playerLost && computerLost) || (playerLost && computerLost && GameRuntimeState.score > GameRuntimeState.computerScore)
        ? "player"
        : (playerLost && !computerLost) || (playerLost && computerLost && GameRuntimeState.computerScore > GameRuntimeState.score)
          ? "computer"
          : null;
      const plainResultText = winnerOwner === "player" ? "P1 勝利" : winnerOwner === "computer" ? "P2 勝利" : "平手";
      const matchHighlights = finalizeMatchHighlights();
      try {
        GameStats.recordMatch({
          winnerOwner,
          playerScore: GameRuntimeState.score,
          computerScore: GameRuntimeState.computerScore,
          durationMs: Math.round(GameRuntimeState.totalElapsedMs),
          playerCharacterId: GameRuntimeState.playerCharacterId,
          computerCharacterId: GameRuntimeState.computerCharacterId,
          mode: GameRuntimeState.spectatorLeague ? "spectatorLeague" : GameRuntimeState.dailyChallengeSpec ? "dailyChallenge" : GameRuntimeState.trainingMode ? "training" : GameRuntimeState.relayMode ? "relay" : GameRuntimeState.computerBattleMode ? "autoBattle" : endedInAutoMode ? "playerAuto" : "player",
          difficulty: GameRuntimeState.computerDifficulty,
          surrendered: Boolean(GameRootState.replay.surrendered),
          highlights: matchHighlights
        });
        if (GameRuntimeState.dailyChallengeSpec) {
          recordDailyChallengeAttempt(GameStorage, {
            dateKey: GameRuntimeState.dailyChallengeSpec.dateKey,
            won: winnerOwner === "player",
            score: GameRuntimeState.score,
            durationMs: Math.round(GameRuntimeState.totalElapsedMs)
          });
        }
      } catch (error) {
        console.warn("Unable to record match stats.", error);
      }
      const resultTitleHtml = winnerOwner === "player"
        ? `本局結果：<span class="owner-name is-p1">P1</span> 勝利`
        : winnerOwner === "computer"
          ? `本局結果：<span class="owner-name is-p2">P2</span> 勝利`
          : "本局結果：平手";
      const scoreText = `比分：P1 ${GameRuntimeState.score}：${GameRuntimeState.computerScore} P2`;
      const resultReason = playerLost && computerLost
        ? GameRuntimeState.score === GameRuntimeState.computerScore
          ? "雙方同時結束，分數相同。"
          : "雙方同時結束，以分數較高者勝出。"
        : winnerOwner === "player"
          ? "P2 淘汰，P1 獲勝。"
          : winnerOwner === "computer"
            ? "P1 淘汰，P2 獲勝。"
            : "雙方分數相同。";
      GameUI.setLastResultShareData(buildResultShareData({
        winnerOwner,
        plainResultText,
        scoreText,
        resultReason,
        endedInAutoMode,
        highlights: matchHighlights
      }));
      setResultHighlights(resultHighlightItems(matchHighlights));
      setStatus(`對戰結束：${plainResultText}`);
      Dom.overlayTitle.innerHTML = resultTitleHtml;
      GameAudio.playCharacter("player", winnerOwner === "player" ? "victory" : "defeat", { gainScale: winnerOwner ? 1 : 0.82 });
      GameAudio.playCharacter("computer", winnerOwner === "computer" ? "victory" : "defeat", { delay: winnerOwner ? 0.08 : 0.12, gainScale: winnerOwner ? 1 : 0.82 });
      if (!endedInAutoMode && !GameReplay.isPlaybackMode()) {
        GamePlatform.haptics?.pattern?.(winnerOwner === "player" ? "victory" : "defeat");
      }
      clearMobileActionToast();
      GameRuntimeState.gameOverResultOwner = winnerOwner;
      GameRuntimeState.gameOverPlayerLost = playerLost;
      GameRuntimeState.gameOverComputerLost = computerLost;
      GameUI.showResultCallout("player", winnerOwner === "player" ? "victory" : "defeat");
      GameUI.showResultCallout("computer", winnerOwner === "computer" ? "victory" : "defeat");
      let leagueOutcome = null;
      if (activeLeague) {
        leagueOutcome = recordLeagueResult(activeLeague, {
          winnerOwner,
          playerScore: GameRuntimeState.score,
          computerScore: GameRuntimeState.computerScore
        });
        updateRelayControls();
      } else if (shouldContinueRelay) {
        if (winnerOwner === "player") GameRuntimeState.relayPlayerWins += 1;
        else if (winnerOwner === "computer") GameRuntimeState.relayComputerWins += 1;
        else GameRuntimeState.relayDraws += 1;
        updateRelayControls();
      }
      const shouldQueueNextMatch = activeLeague
        ? Boolean(leagueOutcome && !leagueOutcome.done)
        : shouldContinueRelay;
      Dom.startButton.textContent = "重新開始";
      resetNetworkReadyState();
      GameRuntimeState.gameOverSettlementPending = true;
      GameRuntimeState.gameOverRelayStartOptions = shouldQueueNextMatch ? nextRelayStartOptions : null;
      if (activeLeague) {
        const nameForId = id => GameUI.characterForId(id)?.name || id;
        const standingsText = formatLeagueStandings(activeLeague, nameForId, 3);
        if (leagueOutcome?.done) {
          const champName = leagueOutcome.championId ? nameForId(leagueOutcome.championId) : "無";
          setStatus(`觀戰聯賽結束！冠軍：${champName}（${standingsText}）`);
          Dom.overlayText.textContent = `${scoreText}。觀戰聯賽冠軍：${champName}。積分榜：${standingsText}`;
        } else {
          Dom.overlayText.textContent = `${scoreText}。觀戰聯賽進行中：${standingsText}`;
        }
      } else {
        Dom.overlayText.textContent = shouldContinueRelay
          ? `${scoreText}。${resultReason} 接力賽：P1 ${GameRuntimeState.relayPlayerWins} 勝，P2 ${GameRuntimeState.relayComputerWins} 勝，平手 ${GameRuntimeState.relayDraws}。`
          : `${scoreText}。${resultReason}`;
      }
      Dom.overlayText.hidden = true;
      if (shouldUseGameOverLogo) {
        const winnerLabel = winnerOwner === "player" ? "P1" : winnerOwner === "computer" ? "P2" : null;
        const winnerCharacter = winnerOwner ? GameUI.characterFor(winnerOwner) : null;
        const winnerMessage = winnerOwner
          ? `\u606d\u559c ${winnerLabel}\uff08${winnerCharacter?.name || "\u96a8\u6a5f\u9078\u64c7"}\uff09\u7372\u52dd`
          : "\u672c\u5c40\u5e73\u624b";
        GameUI.showLogoTransition("in", { message: winnerMessage });
      }
      cancelAnimationFrame(GameRuntimeState.rafId);
      GameRuntimeState.rafId = requestAnimationFrame(loop);
    }

    function loop(now) {
      if (GamePlatform.lifecycle.isPaused()) {
        GameRuntimeState.rafId = 0;
        return;
      }
      updatePerfOverlay(GamePlatform.display.recordFrame(now || performance.now()));
      if (!GameRuntimeState.running) {
        const frameNow = now || performance.now();
        const visualsActive = GameRuntimeState.gameOverSettlementPending && advanceGameOverVisuals(frameNow);
        GameRender.draw();
        if (GameRuntimeState.gameOverSettlementPending && GameRuntimeState.gameOverLogoTransitionEndsAt) {
          if (frameNow < GameRuntimeState.gameOverLogoTransitionEndsAt) {
            GameRuntimeState.rafId = requestAnimationFrame(loop);
          } else {
            showGameOverSettlement();
          }
        } else if (visualsActive) {
          GameRuntimeState.rafId = requestAnimationFrame(loop);
        } else if (GameRuntimeState.gameOverSettlementPending) {
          showGameOverSettlement();
        }
        return;
      }
      if (!GameRuntimeState.paused) {
        const delta = GameRuntimeState.lastTimerFrame ? now - GameRuntimeState.lastTimerFrame : 0;
        const timeScale = isPlayerAutoControlActive() ? GameRuntimeState.computerBattleSpeed : 1;
        GameRuntimeState.totalElapsedMs += delta * timeScale;
        GameRuntimeState.lastFeedElapsedMs += delta * timeScale;
        GameRuntimeState.lastTimerFrame = now;
        if (GameRuntimeState.totalElapsedMs >= GameConfig.maxMatchMs) {
          GameRuntimeState.totalElapsedMs = GameConfig.maxMatchMs;
          endGame(true, true);
          return;
        }
        updateSkillTrainingResourceRefill(now);
      } else {
        GameRuntimeState.lastTimerFrame = now;
      }
      if (!GameRuntimeState.paused) {
        refreshSandwormProtections(now);
        resolveProjectiles(now);
        resolveHazards(now);
        refreshSandwormProtections(now);
        GameAI.updateAiVisibilityMemory(now);
      }
      if (GameRuntimeState.running && !GameRuntimeState.paused) {
        const playerDue = !GameUI.isMovementStunned("player", now) && now - GameRuntimeState.lastPlayerStep >= GameUI.moveIntervalFor("player", now);
        const computerDue = !GameUI.isMovementStunned("computer", now) && now - GameRuntimeState.lastComputerStep >= GameUI.moveIntervalFor("computer", now);
        if (playerDue && computerDue) {
          const playerDueAt = GameRuntimeState.lastPlayerStep + GameUI.moveIntervalFor("player", now);
          const computerDueAt = GameRuntimeState.lastComputerStep + GameUI.moveIntervalFor("computer", now);
          const headCollisionOrder = Math.abs(playerDueAt - computerDueAt) < 0.001
            ? "simultaneous"
            : playerDueAt < computerDueAt ? "playerFirst" : "computerFirst";
          step(headCollisionOrder, now);
          GameRuntimeState.lastPlayerStep = now;
          GameRuntimeState.lastComputerStep = now;
        } else if (playerDue) {
          stepPlayerOnly(now);
          GameRuntimeState.lastPlayerStep = now;
        } else if (computerDue) {
          stepComputerOnly(now);
          GameRuntimeState.lastComputerStep = now;
        }
      }
      GameRuntimeState.blasts = GameRuntimeState.blasts.filter(blast => now <= blast.endAt);
      GameRuntimeState.hazards = GameRuntimeState.hazards.filter(hazard => now <= hazard.endAt);
      updateHudThrottled(now);
      recordReplaySnapshotThrottled(now);
      broadcastNetworkSnapshot(now);
      updateAutoBattleControls();
      GameRender.draw();
      GameRuntimeState.rafId = requestAnimationFrame(loop);
    }

    function pointerToDirection(event, rect) {
      const x = event.clientX - (rect.left + rect.width / 2);
      const y = event.clientY - (rect.top + rect.height / 2);
      const distance = Math.hypot(x, y);
      if (distance < Math.max(4, rect.width * 0.035)) return null;
      let bestDirection = 0;
      let bestDot = -Infinity;
      GameConfig.directions.forEach((_, direction) => {
        const vector = directionVector(direction);
        const dot = x * vector.x + y * vector.y;
        if (dot > bestDot) {
          bestDot = dot;
          bestDirection = direction;
        }
      });
      return bestDirection;
    }

    function controlPadDirectionFromEvent(event) {
      const rect = Dom.joyZone.contains(event.target) ? Dom.joyZone.getBoundingClientRect() : Dom.controlRow.getBoundingClientRect();
      return pointerToDirection(event, rect);
    }

    function beginControlPadAttackPointer(event) {
      if (GameUI.isLogoTransitionActive()) {
        event.preventDefault();
        event.stopPropagation();
        return true;
      }
      if (!GameAI.shouldUseControlPadAttackDirection()) return false;
      if (!GameRuntimeState.running || GameRuntimeState.gameOver) {
        if (!autoStartGame()) return true;
      }
      event.preventDefault();
      event.stopPropagation();
      const dirButton = event.target.closest("[data-dir-button]");
      const direction = dirButton ? Number(dirButton.dataset.dir) : controlPadDirectionFromEvent(event);
      GameRuntimeState.controlAttackPointer = {
        pointerId: event.pointerId,
        direction: Number.isInteger(direction) ? direction : ownerDirection("player")
      };
      triggerTouchFeedback(event, 10);
      GameRuntimeState.targetCell = directionalAttackTarget(GameRuntimeState.controlAttackPointer.direction);
      GameRuntimeState.targetActive = true;
      try {
        Dom.controlRow.setPointerCapture(event.pointerId);
      } catch (error) {
        // Window-level pointer listeners still finish the attack gesture.
      }
      GameRender.requestPreviewDraw();
      return true;
    }

    function moveControlPadAttackPointer(event) {
      if (!GameRuntimeState.controlAttackPointer || event.pointerId !== GameRuntimeState.controlAttackPointer.pointerId) return;
      event.preventDefault();
      const direction = controlPadDirectionFromEvent(event);
      const previousDirection = GameRuntimeState.controlAttackPointer.direction;
      if (direction !== null) GameRuntimeState.controlAttackPointer.direction = direction;
      GameRuntimeState.targetCell = directionalAttackTarget(GameRuntimeState.controlAttackPointer.direction);
      GameRuntimeState.targetActive = true;
      if (GameRuntimeState.controlAttackPointer.direction !== previousDirection) triggerTouchFeedback(event, 5);
      GameRender.requestPreviewDraw();
    }

    function finishControlPadAttackPointer(event) {
      if (!GameRuntimeState.controlAttackPointer || event.pointerId !== GameRuntimeState.controlAttackPointer.pointerId) return;
      event.preventDefault();
      const direction = GameRuntimeState.controlAttackPointer.direction;
      GameRuntimeState.controlAttackPointer = null;
      if (Dom.controlRow.hasPointerCapture?.(event.pointerId)) Dom.controlRow.releasePointerCapture(event.pointerId);
      triggerTouchFeedback(event, 6);
      launchPlayerAttackDirection(direction, "big");
    }

    function cancelControlPadAttackPointer(event) {
      if (!GameRuntimeState.controlAttackPointer || event.pointerId !== GameRuntimeState.controlAttackPointer.pointerId) return;
      GameRuntimeState.controlAttackPointer = null;
      GameRuntimeState.targetActive = false;
      if (Dom.controlRow.hasPointerCapture?.(event.pointerId)) Dom.controlRow.releasePointerCapture(event.pointerId);
      GameRender.requestPreviewDraw();
    }

    function moveStick(event) {
      clearMoveStickRebound();
      const rect = Dom.joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = event.clientX - cx;
      const dy = event.clientY - cy;
      const distance = Math.min(54, Math.hypot(dx, dy));
      const angle = Math.atan2(dy, dx);
      Dom.stick.style.transform = `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px)`;
      const newDir = pointerToDirection(event, rect);
      if (newDir !== null) {
        GameRuntimeState.movePointerMoved = true;
        setDirection(newDir, { feedbackEvent: event, feedbackStrength: 5 });
      }
    }

    function setMoveStickLocked(locked) {
      GameRuntimeState.moveStickLocked = locked;
      GameRuntimeState.moveStickEngaged = locked;
      Dom.joyZone.querySelector(".joystick").classList.toggle("locked", locked);
      if (!locked) {
        GameRuntimeState.movePointerId = null;
        GameRuntimeState.moveStickEngaged = false;
        clearMoveStickRebound();
        Dom.stick.style.transform = "translate(0, 0)";
      }
    }

    function clearMoveStickHoldTimer() {
      if (!GameRuntimeState.moveStickHoldTimer) return;
      clearTimeout(GameRuntimeState.moveStickHoldTimer);
      GameRuntimeState.moveStickHoldTimer = null;
    }

    function clearMoveStickRebound() {
      if (GameRuntimeState.moveStickReboundTimer) {
        clearTimeout(GameRuntimeState.moveStickReboundTimer);
        GameRuntimeState.moveStickReboundTimer = null;
      }
      Dom.stick.classList.remove("is-rebounding");
    }

    function clearAttackPointerLongPressTimer() {
      if (!GameRuntimeState.attackPointerLongPressTimer) return;
      clearTimeout(GameRuntimeState.attackPointerLongPressTimer);
      GameRuntimeState.attackPointerLongPressTimer = null;
    }

    function pointerNearMoveCenter(event) {
      const rect = Dom.joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      return Math.hypot(event.clientX - cx, event.clientY - cy) < Math.min(46, rect.width * 0.36);
    }

    function engageMoveStick(event) {
      clearMoveStickHoldTimer();
      if (GameRuntimeState.movePointerId !== event.pointerId || GameRuntimeState.moveStickEngaged) return;
      GameRuntimeState.moveStickEngaged = true;
      Dom.joyZone.querySelector(".joystick").classList.add("locked");
      moveStick(event);
    }

    function releaseMoveStick(event) {
      clearMoveStickHoldTimer();
      if (GameRuntimeState.moveStickLocked) return;
      GameRuntimeState.movePointerId = null;
      GameRuntimeState.moveStickEngaged = false;
      Dom.joyZone.querySelector(".joystick").classList.remove("locked");
      setDirectionButtonHighlight(null);
      Dom.stick.classList.add("is-rebounding");
      Dom.stick.style.transform = "translate(0, 0)";
      if (GameRuntimeState.moveStickReboundTimer) clearTimeout(GameRuntimeState.moveStickReboundTimer);
      GameRuntimeState.moveStickReboundTimer = setTimeout(() => {
        GameRuntimeState.moveStickReboundTimer = null;
        Dom.stick.classList.remove("is-rebounding");
      }, 180);
    }

    function moveTargetStick(event) {
      if (GameReplay.isPlaybackMode()) return;
      if (GameUI.isLogoTransitionActive()) return;
      if (!GameRuntimeState.running || GameRuntimeState.gameOver) {
        if (!autoStartGame()) return;
      }
      const rect = targetZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = event.clientX - cx;
      const dy = event.clientY - cy;
      const rawDistance = Math.hypot(dx, dy);
      const distance = Math.min(54, rawDistance);
      const angle = Math.atan2(dy, dx);
      targetStick.style.transform = `translate(${Math.cos(angle) * distance}px, ${Math.sin(angle) * distance}px)`;
      const playerPixel = axialToPixel(GameRuntimeState.snake[0]);
      const maxPixelRange = GameRuntimeState.targetMaxHex * GameRuntimeState.cellSize;
      const ratio = Math.min(1, rawDistance / Math.max(1, rect.width * 0.44));
      const targetPixel = {
        x: playerPixel.x + Math.cos(angle) * maxPixelRange * ratio,
        y: playerPixel.y + Math.sin(angle) * maxPixelRange * ratio
      };
      GameRuntimeState.targetCell = nearestInsideCell(pixelToAxial(targetPixel.x, targetPixel.y));
      GameRuntimeState.targetActive = true;
      GameRender.requestPreviewDraw();
    }

    function releaseTargetStick() {
      GameRuntimeState.targetPointerId = null;
      targetStick.style.transform = "translate(0, 0)";
      if (GameRuntimeState.targetActive && GameRuntimeState.running && !GameRuntimeState.paused && !GameRuntimeState.gameOver) {
        if (launchAttack("player", GameRuntimeState.targetCell || GameRuntimeState.snake[0], performance.now())) {
          setStatus("P1 施放炸彈，2 秒後落地。");
        } else {
          setStatus(`大招需要 ${GameConfig.bigAttackBombCost} 枚炸彈，且四種庫存各至少 2。`);
        }
      }
      GameRuntimeState.targetActive = false;
    }

    function opponentHeadTarget() {
      return GameRuntimeState.computerSnake?.[0] || GameRuntimeState.snake?.[0] || GameRuntimeState.targetCell;
    }

    function opponentCentroidTarget() {
      const computerSnake = GameRuntimeState.computerSnake;
      if (!computerSnake?.length) return opponentHeadTarget();
      const average = computerSnake.reduce((total, segment) => ({
        q: total.q + segment.q / computerSnake.length,
        r: total.r + segment.r / computerSnake.length
      }), { q: 0, r: 0 });
      return nearestInsideCell(roundAxial(average.q, average.r));
    }

    function opponentNearestFoodTarget() {
      const head = opponentHeadTarget();
      const foods = GameRuntimeState.foods;
      if (!foods.length || !head) return head;
      return [...foods].sort((a, b) => hexDistance(head, a) - hexDistance(head, b))[0] || head;
    }

    function keyboardTargetMode(profile = "small") {
      const aim = GameRuntimeState.keyboardAttackAim[profile] || GameRuntimeState.keyboardAttackAim.small;
      const targetModes = GameConfig.keyboardTargetModes;
      return targetModes[aim.targetModeIndex % targetModes.length] || "head";
    }

    function keyboardAttackTarget(profile = "small") {
      if (keyboardAttackUsesDirection(profile)) return opponentHeadTarget();
      const mode = keyboardTargetMode(profile);
      if (mode === "centroid") return opponentCentroidTarget();
      if (mode === "food") return opponentNearestFoodTarget();
      return opponentHeadTarget();
    }

    function keyboardAttackUsesDirection(profile = "small") {
      return profile === "big" && GameAI.bigAttackUsesDrawnDirection(GameUI.characterFor("player").id);
    }

    function keyboardAttackDirection(profile = "big") {
      const aim = GameRuntimeState.keyboardAttackAim[profile] || GameRuntimeState.keyboardAttackAim.big;
      return Number.isInteger(aim.direction) ? aim.direction : ownerDirection("player");
    }

    function keyboardAttackOptions(profile = "small", target = null) {
      if (!keyboardAttackUsesDirection(profile) || !GameRuntimeState.snake?.length) return {};
      const character = GameUI.characterFor("player");
      const direction = keyboardAttackDirection(profile);
      return {
        aimDirection: direction,
        aimOrigin: character.id === "moray" ? (target || opponentHeadTarget()) : GameRuntimeState.snake[0]
      };
    }

    function clearKeyboardAttackPreviewTimer() {
      if (!GameRuntimeState.keyboardAttackPreviewTimer) return;
      clearTimeout(GameRuntimeState.keyboardAttackPreviewTimer);
      GameRuntimeState.keyboardAttackPreviewTimer = null;
    }

    function keyboardAttackHintLabel(profile = "small") {
      if (keyboardAttackUsesDirection(profile)) {
        const direction = GameConfig.directions[keyboardAttackDirection(profile)];
        return direction ? direction.label : "目前方向";
      }
      return GameConfig.keyboardTargetModeLabels[keyboardTargetMode(profile)] || "目標頭部";
    }

    function currentKeyboardAimProfile() {
      return GameRuntimeState.selectedAttackProfile === "big" ? "big" : "small";
    }

    function targetModeCrosshairSvg(content) {
      return `
        <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
          <g fill="none" stroke="#fde68a" stroke-width="2.2" stroke-linecap="round">
            <circle cx="16" cy="16" r="11.2"></circle>
            <path d="M16 3.8v6.2M16 22v6.2M3.8 16h6.2M22 16h6.2"></path>
          </g>
          ${content}
        </svg>
      `;
    }

    function targetModeIconSvg(mode, directionAngle = 0) {
      if (mode === "food") {
        return targetModeCrosshairSvg(`
          <path d="M16 1.8 29.3 28.4H2.7Z" fill="#f8fafc" stroke="#e5e7eb" stroke-width="1.7" stroke-linejoin="round"></path>
          <path d="M9.2 15.2h13.6v13H9.2z" fill="#14532d" stroke="#052e16" stroke-width="0.85" stroke-linejoin="round"></path>
          <path d="M11.7 17.7h8.6v8.5h-8.6z" fill="#166534"></path>
          <circle cx="16" cy="12.8" r="2.9" fill="#facc15" stroke="#422006" stroke-width="0.85"></circle>
        `);
      }
      if (mode === "body") {
        return targetModeCrosshairSvg(`
          <path d="M2 23.8c6.5-10.4 20.8-9.5 20.8-1.1 0 7.4-15 6.8-15 0.7 0-5.4 11.2-5.5 11.2-0.8 0 3.7-7.2 3.5-7.2 0.5 0-2.3 3.6-2.7 6.4-1.8 3.9 1.3 5.2-4.1 8.4-4.9" fill="none" stroke="#052e16" stroke-width="9.2" stroke-linecap="round" stroke-linejoin="round"></path>
          <path d="M2 23.8c6.5-10.4 20.8-9.5 20.8-1.1 0 7.4-15 6.8-15 0.7 0-5.4 11.2-5.5 11.2-0.8 0 3.7-7.2 3.5-7.2 0.5 0-2.3 3.6-2.7 6.4-1.8 3.9 1.3 5.2-4.1 8.4-4.9" fill="none" stroke="#34d399" stroke-width="7.1" stroke-linecap="round" stroke-linejoin="round"></path>
          <path d="M2 23.8c6.5-10.4 20.8-9.5 20.8-1.1 0 7.4-15 6.8-15 0.7 0-5.4 11.2-5.5 11.2-0.8 0 3.7-7.2 3.5-7.2 0.5 0-2.3 3.6-2.7 6.4-1.8 3.9 1.3 5.2-4.1 8.4-4.9" fill="none" stroke="#a7f3d0" stroke-width="3.1" stroke-linecap="round" stroke-linejoin="round"></path>
          <circle cx="27" cy="13.8" r="5.8" fill="#fca5a5" stroke="#fecaca" stroke-width="1.35"></circle>
          <circle cx="28.8" cy="12.2" r="1.15" fill="#111827"></circle>
          <path d="M23.7 8.9 21 5.6M24 18.5l-3.6 1.8" stroke="#fecaca" stroke-width="1.25" stroke-linecap="round"></path>
        `);
      }
      if (mode === "direction") {
        return `
          <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <g transform="rotate(${directionAngle} 16 16)" fill="none" stroke="#fde68a" stroke-linecap="round" stroke-linejoin="round">
              <path d="M1.8 16H28.7" stroke-width="6.2"></path>
              <path d="M19.5 5.4 30.8 16 19.5 26.6" stroke-width="6.2"></path>
              <path d="M1.8 16H28.7" stroke="#f59e0b" stroke-width="2.3"></path>
              <path d="M19.5 5.4 30.8 16 19.5 26.6" stroke="#f59e0b" stroke-width="2.3"></path>
            </g>
          </svg>
        `;
      }
      return targetModeCrosshairSvg(`
        <path d="M0.8 25c4.9-7.7 9.1 6.8 13.6-0.7 1.8-3.2 3.1-4.7 5.1-5.8" fill="none" stroke="#34d399" stroke-width="6.4" stroke-linecap="round"></path>
        <path d="M0.8 25c4.9-7.7 9.1 6.8 13.6-0.7 1.8-3.2 3.1-4.7 5.1-5.8" fill="none" stroke="#a7f3d0" stroke-width="3.2" stroke-linecap="round"></path>
        <circle cx="16" cy="16" r="7.3" fill="#fca5a5" stroke="#fecaca" stroke-width="1.55"></circle>
        <circle cx="18.5" cy="14.1" r="1.25" fill="#111827"></circle>
        <path d="M12.4 10.6 9.5 7.2M12 20.1l-3.8 1.7" stroke="#fecaca" stroke-width="1.3" stroke-linecap="round"></path>
      `);
    }

    function updateTargetModeIndicatorFor(profile = "small", indicator = null, icon = null) {
      if (!indicator || !icon) return;
      const isDirection = keyboardAttackUsesDirection(profile);
      const mode = isDirection ? "direction" : keyboardTargetMode(profile);
      const iconMode = mode === "centroid" ? "body" : mode;
      icon.dataset.mode = iconMode;
      const directionAngle = isDirection ? directionScreenAngle(keyboardAttackDirection(profile)) : 0;
      if (isDirection) {
        icon.style.setProperty("--target-direction-angle", `${directionAngle}deg`);
      } else {
        icon.style.removeProperty("--target-direction-angle");
      }
      icon.innerHTML = targetModeIconSvg(iconMode, directionAngle);
      const label = `${profile === "big" ? "大招" : "小招"}：${keyboardAttackHintLabel(profile)}`;
      indicator.title = label;
      indicator.setAttribute("aria-label", `顯示${label}位置提示`);
    }

    function updateTargetModeIndicator() {
      updateTargetModeIndicatorFor("small", Dom.targetModeSmallIndicator, Dom.targetModeSmallIcon);
      updateTargetModeIndicatorFor("big", Dom.targetModeBigIndicator, Dom.targetModeBigIcon);
    }

    function showKeyboardAttackHint(profile = "small") {
      const target = keyboardAttackTarget(profile);
      const preview = {
        profile,
        target,
        startedAt: performance.now(),
        endAt: performance.now() + 900
      };
      if (keyboardAttackUsesDirection(profile)) {
        preview.direction = keyboardAttackDirection(profile);
        preview.origin = GameUI.characterFor("player").id === "moray" ? target : GameRuntimeState.snake?.[0];
      }
      GameRuntimeState.keyboardAttackPreview = preview;
      GameRuntimeState.targetCell = target;
      GameRuntimeState.targetActive = Boolean(target);
      GameRuntimeState.selectedAttackProfile = profile;
      updateTargetModeIndicator();
      GameRender.requestPreviewDraw();
      clearKeyboardAttackPreviewTimer();
      GameRuntimeState.keyboardAttackPreviewTimer = setTimeout(() => {
        GameRuntimeState.keyboardAttackPreviewTimer = null;
        if (GameRuntimeState.keyboardAttackPreview === preview) GameRuntimeState.keyboardAttackPreview = null;
        GameRuntimeState.targetActive = false;
        GameRender.requestPreviewDraw();
      }, 900);
      setStatus(`${profile === "big" ? "大招" : "小招"}按鍵目標：${keyboardAttackHintLabel(profile)}`);
    }

    function cycleKeyboardAttackAim(profile = "small") {
      if (!GameRuntimeState.running || GameRuntimeState.gameOver) {
        if (!autoStartGame()) return false;
      }
      const aim = GameRuntimeState.keyboardAttackAim[profile] || GameRuntimeState.keyboardAttackAim.small;
      if (keyboardAttackUsesDirection(profile)) {
        aim.direction = (keyboardAttackDirection(profile) + 1) % GameConfig.directions.length;
      } else {
        aim.targetModeIndex = (aim.targetModeIndex + 1) % GameConfig.keyboardTargetModes.length;
      }
      GameRuntimeState.keyboardAttackAim[profile] = aim;
      GameRuntimeState.selectedAttackProfile = profile;
      showKeyboardAttackHint(profile);
      return true;
    }

    function handleKeyboardAimKeyDown(event, profile = "small", key = "") {
      event.preventDefault();
      if (event.repeat) return true;
      const heldKeys = GameRuntimeState.keyboardAimHeldKeys;
      if (heldKeys.has(key)) {
        heldKeys.delete(key);
        setAttackButtonHighlight(null);
      }
      heldKeys.add(key);
      setAttackButtonHighlight(profile === "big" ? "bigAim" : "smallAim");
      triggerTouchFeedback(event, profile === "big" ? 12 : 8);
      cycleKeyboardAttackAim(profile);
      return true;
    }

    function handleKeyboardAimKeyUp(event, key = "") {
      const heldKeys = GameRuntimeState.keyboardAimHeldKeys;
      if (!heldKeys.has(key)) return false;
      event.preventDefault();
      heldKeys.delete(key);
      releaseAttackButtonHighlight();
      triggerTouchFeedback(event, 5);
      return true;
    }

    function clearKeyboardAimKeyLocks() {
      const heldKeys = GameRuntimeState.keyboardAimHeldKeys;
      if (!heldKeys.size) return;
      heldKeys.clear();
      setAttackButtonHighlight(null);
    }

    function launchKeyboardPlayerAttack(profile = "small") {
      const target = keyboardAttackTarget(profile);
      return launchPlayerAttack(target, profile, keyboardAttackOptions(profile, target));
    }

    function remindKeyboardAttackTarget(profile = currentKeyboardAimProfile(), event = null) {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      const indicator = profile === "big" ? Dom.targetModeBigIndicator : Dom.targetModeSmallIndicator;
      indicator.classList.add("is-active");
      triggerTouchFeedback(event, profile === "big" ? 12 : 8);
      showKeyboardAttackHint(profile);
      setTimeout(() => indicator.classList.remove("is-active"), 140);
    }

    function playerDirectAttackTarget(profile = "small", pointer = null) {
      const character = GameUI.characterFor("player");
      if (profile === "big" && pointer && character.id === "moray") {
        return pointer.currentCell || pointer.startCell || opponentHeadTarget();
      }
      if (profile === "big" && pointer && !GameAI.bigAttackUsesDrawnDirection(character.id)) {
        return pointer.currentCell || pointer.startCell || opponentHeadTarget();
      }
      return opponentHeadTarget();
    }

    function playerGestureAttackDirection(pointer, fallbackTarget) {
      if (pointer?.moved) {
        return directionFromSourceToTarget(pointer.startCell, pointer.currentCell, directionFromSourceToTarget(GameRuntimeState.snake[0], fallbackTarget, ownerDirection("player")));
      }
      return directionFromSourceToTarget(GameRuntimeState.snake[0], fallbackTarget, ownerDirection("player"));
    }

    function playerDirectAttackOptions(profile = "small", pointer = null) {
      const target = playerDirectAttackTarget(profile, pointer);
      const character = GameUI.characterFor("player");
      if (profile === "big" && GameAI.bigAttackUsesDrawnDirection(character.id) && GameRuntimeState.snake?.length) {
        return {
          aimDirection: playerGestureAttackDirection(pointer, target),
          aimOrigin: character.id === "moray" && pointer?.moved ? target : GameRuntimeState.snake[0]
        };
      }
      return {};
    }

    function previewDirectAttack(profile = "small", pointer = null) {
      GameRuntimeState.selectedAttackProfile = profile === "big" ? "big" : "small";
      GameRuntimeState.targetCell = playerDirectAttackTarget(profile, pointer);
      GameRuntimeState.targetActive = Boolean(GameRuntimeState.targetCell);
      GameRender.requestPreviewDraw();
    }

    function launchDirectPlayerAttack(profile = "small", pointer = null) {
      const target = playerDirectAttackTarget(profile, pointer);
      return launchPlayerAttack(target, profile, playerDirectAttackOptions(profile, pointer));
    }

    function playerAttackFailureReason(target, profile = GameRuntimeState.selectedAttackProfile, now = performance.now()) {
      const moveName = profile === "small" ? GameUI.characterFor("player").smallMove : GameUI.characterFor("player").bigMove;
      if (GameReplay.isPlaybackMode()) return "正在播放重播，不能施放招式。";
      if (!GameRuntimeState.running || GameRuntimeState.gameOver) return "尚未開局；開始後再點棋盤可施放招式。";
      if (GameRuntimeState.paused) return "遊戲暫停中，請先繼續再施放招式。";
      if (!target || !GameRuntimeState.snake?.length) return `${moveName} 施放失敗：沒有有效目標格。`;

      const stock = GameRuntimeState.playerStock;
      const foodCost = GameUI.attackFoodCost(profile);
      if (profile === "small") {
        const highestType = GameUI.highestStockFoodType(stock);
        const highestCount = highestType ? stock[highestType.id] || 0 : 0;
        if (highestCount < foodCost) return `${moveName} 施放失敗：最高庫存不足，需要任一食物庫存至少 ${foodCost}。`;
      } else {
        const missingFood = GameConfig.foodTypes
          .filter(type => stock[type.id] < foodCost)
          .map(type => type.label)
          .join("、");
        if (missingFood) return `${moveName} 施放失敗：${missingFood}庫存不足，需要四種庫存各 ${foodCost}。`;
      }

      const bombCost = GameUI.attackBombCost(profile);
      if (GameUI.ammoFor("player") < bombCost) return `${moveName} 施放失敗：炸彈不足，需要 ${bombCost} 枚，目前 ${GameUI.ammoFor("player")} 枚。`;

      const remainingMs = GameUI.attackCooldownRemainingMs("player", profile, now);
      if (remainingMs > 0) return `${moveName} 施放失敗：冷卻中，還需 ${(remainingMs / 1000).toFixed(1)} 秒。`;

      return `${moveName} 施放失敗：目前條件不允許施放。`;
    }

    function launchPlayerAttack(target, profile = GameRuntimeState.selectedAttackProfile, options = {}) {
      if (GameReplay.isPlaybackMode()) {
        setStatus(playerAttackFailureReason(target, profile));
        return false;
      }
      if (isNetworkGuestActive()) {
        const safeProfile = profile === "small" ? "small" : "big";
        const ownHeadKey = GameRuntimeState.computerSnake?.[0] ? keyOf(GameRuntimeState.computerSnake[0]) : "";
        const targetIsOwnHead = target && keyOf(target) === ownHeadKey;
        const networkTarget = target && !targetIsOwnHead ? target : GameRuntimeState.snake?.[0];
        const networkOptions = { ...options };
        if (networkOptions.aimOrigin && GameRuntimeState.snake?.[0] && keyOf(networkOptions.aimOrigin) === keyOf(GameRuntimeState.snake[0])) {
          networkOptions.aimOrigin = GameRuntimeState.computerSnake?.[0] ? { ...GameRuntimeState.computerSnake[0] } : networkOptions.aimOrigin;
        }
        sendNetworkInput({
          kind: "attack",
          profile: safeProfile,
          target: networkTarget ? { q: networkTarget.q, r: networkTarget.r } : null,
          options: networkOptions
        });
        flashAttackButton(safeProfile);
        setStatus(safeProfile === "small" ? "Sent P2 LAN attack." : "Sent P2 LAN big attack.");
        return true;
      }
      if (!GameRuntimeState.running || GameRuntimeState.gameOver) {
        if (!autoStartGame()) {
          setStatus(playerAttackFailureReason(target, profile));
          return false;
        }
      }
      if (GameRuntimeState.paused) {
        setStatus(playerAttackFailureReason(target, profile));
        return false;
      }
      const now = performance.now();
      if (launchAttack("player", target, now, profile, options)) {
        GameRuntimeState.keyboardAttackPreview = null;
        clearKeyboardAttackPreviewTimer();
        GameRuntimeState.targetCell = { ...target };
        GameRuntimeState.targetActive = true;
        flashAttackButton(profile);
        GamePlatform.haptics?.pattern?.(profile === "big" ? "castBig" : "castSmall");
        GameRender.draw();
        setTimeout(() => {
          GameRuntimeState.targetActive = false;
          GameRender.draw();
        }, 180);
        const moveName = profile === "small" ? GameUI.characterFor("player").smallMove : GameUI.characterFor("player").bigMove;
        setStatus(`${moveName} 發動。`, { tone: "ready", duration: 1100 });
        return true;
      }
      flashAttackButtonDenied(profile);
      GamePlatform.haptics?.pattern?.("error");
      setStatus(playerAttackFailureReason(target, profile, now), { tone: "warn", duration: 1900 });
      return false;
    }

    function launchPlayerAttackDirection(direction, profile = GameRuntimeState.selectedAttackProfile) {
      if (isNetworkGuestActive()) {
        const safeDirection = safeNetworkDirection(direction);
        if (safeDirection === null) return false;
        const safeProfile = profile === "small" ? "small" : "big";
        sendNetworkInput({ kind: "attack-direction", profile: safeProfile, direction: safeDirection });
        flashAttackButton(safeProfile);
        return true;
      }
      if (!GameRuntimeState.running || GameRuntimeState.gameOver) {
        if (!autoStartGame()) return false;
      }
      return launchPlayerAttack(opponentHeadTarget(), profile, { aimDirection: direction, aimOrigin: GameRuntimeState.snake[0] });
    }

    function performModuleAttack() {
      const module = Dom.characterStage.querySelector('[data-module="player"]');
      if (module) module.classList.remove("is-charging");
      launchPlayerAttack(GameRuntimeState.targetCell || GameRuntimeState.snake[0]);
    }

    function clearModuleHold() {
      clearTimeout(GameRuntimeState.moduleHoldTimer);
      GameRuntimeState.moduleHoldTimer = null;
      const module = Dom.characterStage.querySelector('[data-module="player"]');
      if (module) module.classList.remove("is-charging");
    }

    function togglePause() {
      if (GameReplay.isPlaybackMode()) return;
      if (!GameRuntimeState.running || GameRuntimeState.gameOver) {
        beginStartLogoCountdown();
        return;
      }
      GameRuntimeState.paused = !GameRuntimeState.paused;
      setStatus(GameRuntimeState.paused ? "已暫停" : "對戰中：吃食物累積能量，集滿可獲得炸彈。");
      Dom.overlayTitle.textContent = "暫停";
      Dom.overlayText.textContent = "按開始或快捷鍵繼續。";
      Dom.startButton.textContent = "繼續";
      GameUI.setOverlayChromeVisible(true);
      Dom.overlay.classList.toggle("show", GameRuntimeState.paused);
      if (!GameRuntimeState.paused) {
        GameRuntimeState.lastPlayerStep = performance.now();
        GameRuntimeState.lastComputerStep = GameRuntimeState.lastPlayerStep;
        GameRuntimeState.lastTimerFrame = GameRuntimeState.lastPlayerStep;
      }
      updateAutoBattleControls();
    }

    function surrenderGame() {
      if (GameReplay.isPlaybackMode()) return;
      if (GameRuntimeState.trainingMode) {
        GameRuntimeState.running = false;
        cancelAnimationFrame(GameRuntimeState.rafId);
        GameRuntimeState.rafId = 0;
        setSettingsLocked(false);
        returnToStartScreen();
        setStatus("技能訓練已結束。");
        return;
      }
      const networkMatchActive = isNetworkMatchInProgress();
      if ((!GameRuntimeState.running && !networkMatchActive) || GameRuntimeState.gameOver) {
        if (GameRuntimeState.computerBattleMode && GameRuntimeState.relayMode) {
          setRelayMode(false, false, false);
          setStatus("接力賽已停止。");
        }
        return;
      }
      if (isNetworkRoomActive()) {
        const role = localNetworkRole();
        if (role === "guest") networkAdapter()?.sendGameMessage?.({ type: "forfeit", role });
        setRelayMode(false, false, false);
        settleNetworkForfeit(localNetworkLossFlags(role), "你已投降。");
        return;
      }
      setStatus("你已投降。");
      setRelayMode(false, false, false);
      GameReplay.markSurrendered();
      endGame(true, false);
    }

    function boardCellFromPointer(event) {
      const rect = Dom.canvas.getBoundingClientRect();
      return nearestInsideCell(pixelToAxial(event.clientX - rect.left, event.clientY - rect.top));
    }

    function beginBoardAttackPointer(event) {
      if (GameReplay.isPlaybackMode()) return;
      if (event.target !== Dom.canvas) return;
      if (event.button === 1) return;
      event.preventDefault();
      const isRightClick = event.button === 2;
      const cell = boardCellFromPointer(event);
      GameRuntimeState.attackPointer = {
        pointerId: event.pointerId,
        startCell: { ...cell },
        currentCell: { ...cell },
        startedAt: performance.now(),
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        longPressed: false,
        rightClick: isRightClick,
        previewProfile: isRightClick ? "big" : "small"
      };
      previewDirectAttack(isRightClick ? "big" : "small", GameRuntimeState.attackPointer);
      clearAttackPointerLongPressTimer();
      if (isRightClick) {
        showMobileActionToast("右鍵大招瞄準 · 放開施放（Esc 取消）", { tone: "ready", duration: 0 });
      } else {
        GameRuntimeState.attackPointerLongPressTimer = setTimeout(() => {
          if (!GameRuntimeState.attackPointer || GameRuntimeState.attackPointer.pointerId !== event.pointerId) return;
          GameRuntimeState.attackPointer.longPressed = true;
          GameRuntimeState.attackPointer.previewProfile = "big";
          triggerTouchFeedback(event, 10);
          showMobileActionToast("瞄準大招 · 放開施放", { tone: "ready", duration: 0 });
          previewDirectAttack("big", GameRuntimeState.attackPointer);
        }, 360);
      }
      try {
        Dom.canvas.setPointerCapture(event.pointerId);
      } catch (error) {
        // Pointer capture is a convenience; window-level listeners still finish the drag.
      }
      GameRender.requestPreviewDraw();
    }

    function moveBoardAttackPointer(event) {
      if (!GameRuntimeState.attackPointer || event.pointerId !== GameRuntimeState.attackPointer.pointerId) return;
      event.preventDefault();
      const cell = boardCellFromPointer(event);
      GameRuntimeState.attackPointer.currentCell = { ...cell };
      const dragDistance = Math.hypot(event.clientX - GameRuntimeState.attackPointer.startX, event.clientY - GameRuntimeState.attackPointer.startY);
      GameRuntimeState.attackPointer.moved = GameRuntimeState.attackPointer.moved || dragDistance > Math.max(8, GameRuntimeState.cellSize * 0.28) || keyOf(cell) !== keyOf(GameRuntimeState.attackPointer.startCell);
      if (GameRuntimeState.attackPointer.moved) {
        clearAttackPointerLongPressTimer();
        if (GameRuntimeState.attackPointer.previewProfile !== "big") {
          triggerTouchFeedback(event, 8);
          showMobileActionToast("瞄準大招 · 放開施放", { tone: "ready", duration: 0 });
        }
        GameRuntimeState.attackPointer.previewProfile = "big";
        previewDirectAttack("big", GameRuntimeState.attackPointer);
        return;
      }
      previewDirectAttack(GameRuntimeState.attackPointer.previewProfile, GameRuntimeState.attackPointer);
      GameRender.requestPreviewDraw();
    }

    function finishBoardAttackPointer(event) {
      if (!GameRuntimeState.attackPointer || event.pointerId !== GameRuntimeState.attackPointer.pointerId) return;
      event.preventDefault();
      const pointer = GameRuntimeState.attackPointer;
      pointer.currentCell = boardCellFromPointer(event);
      GameRuntimeState.attackPointer = null;
      clearAttackPointerLongPressTimer();
      if (Dom.canvas.hasPointerCapture?.(event.pointerId)) Dom.canvas.releasePointerCapture(event.pointerId);
      const heldLongEnough = performance.now() - pointer.startedAt >= 360;
      const profile = pointer.rightClick || pointer.moved || pointer.longPressed || heldLongEnough ? "big" : "small";
      clearMobileActionToast();
      launchDirectPlayerAttack(profile, pointer);
    }

    function cancelBoardAttackPointer(event) {
      if (!GameRuntimeState.attackPointer || event.pointerId !== GameRuntimeState.attackPointer.pointerId) return;
      GameRuntimeState.attackPointer = null;
      clearAttackPointerLongPressTimer();
      clearMobileActionToast();
      GameRuntimeState.targetActive = false;
      if (Dom.canvas.hasPointerCapture?.(event.pointerId)) Dom.canvas.releasePointerCapture(event.pointerId);
      GameRender.requestPreviewDraw();
    }

    function currentSettingsPage() {
      if (!Dom.settingsContent.hidden) return "settings";
      if (!Dom.gmContent.hidden) return "gm";
      return "";
    }

    function setSettingsPageTransition(content, direction = "") {
      delete content.dataset.pageTransition;
      if (!direction) return;
      content.dataset.pageTransition = direction;
      window.setTimeout(() => {
        if (content.dataset.pageTransition === direction) delete content.dataset.pageTransition;
      }, 260);
    }

    function updateSettingsPageBars(activePage = currentSettingsPage()) {
      Dom.settingsPageButtons.forEach(button => {
        const active = button.dataset.settingsPageButton === activePage;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-selected", String(active));
      });
    }

    function openSettingsPage(page) {
      const previousPage = currentSettingsPage();
      if (page === "gm") {
        if (isNetworkRoomActive()) {
          setStatus("LAN 連線中鎖定 GM 設定，採用真實模式。");
          return;
        }
        setGmOpen(true, { direction: previousPage === "settings" ? "next" : "", focus: false });
        return;
      }
      setSettingsOpen(true, { direction: previousPage === "gm" ? "prev" : "", focus: false });
    }

    function updateSettingsPanelState() {
      const settingsPagesOpen = !Dom.settingsContent.hidden || !Dom.gmContent.hidden;
      Dom.settingsToggle.setAttribute("aria-expanded", String(settingsPagesOpen));
      Dom.networkToggle.setAttribute("aria-expanded", String(!Dom.networkContent.hidden));
      Dom.settingsToggle.closest(".settings-section").classList.toggle("open", settingsPagesOpen || !Dom.networkContent.hidden);
      updateSettingsPageBars();
      if (!GameRuntimeState.running || GameRuntimeState.gameOver || GameReplay.isPlaybackMode()) {
        Dom.networkToggle.classList.toggle("is-active", !Dom.networkContent.hidden);
      }
    }


export {
  advanceOwnerMovement,
  beginBoardAttackPointer,
  beginControlPadAttackPointer,
  boardCellFromPointer,
  cancelBoardAttackPointer,
  cancelControlPadAttackPointer,
  clearAttackPointerLongPressTimer,
  clearKeyboardAimKeyLocks,
  clearKeyboardAttackPreviewTimer,
  clearModuleHold,
  clearMoveStickHoldTimer,
  clearMoveStickRebound,
  controlPadDirectionFromEvent,
  currentKeyboardAimProfile,
  currentSettingsPage,
  cycleKeyboardAttackAim,
  endGame,
  engageMoveStick,
  finishBoardAttackPointer,
  finishControlPadAttackPointer,
  handleKeyboardAimKeyDown,
  handleKeyboardAimKeyUp,
  keyboardAttackDirection,
  keyboardAttackHintLabel,
  keyboardAttackOptions,
  keyboardAttackTarget,
  keyboardAttackUsesDirection,
  keyboardTargetMode,
  launchDirectPlayerAttack,
  launchKeyboardPlayerAttack,
  launchPlayerAttack,
  launchPlayerAttackDirection,
  loop,
  moveBoardAttackPointer,
  moveControlPadAttackPointer,
  moveStick,
  moveTargetStick,
  openSettingsPage,
  opponentCentroidTarget,
  opponentHeadTarget,
  opponentNearestFoodTarget,
  performModuleAttack,
  playerAttackFailureReason,
  playerDirectAttackOptions,
  playerDirectAttackTarget,
  playerGestureAttackDirection,
  pointerNearMoveCenter,
  pointerToDirection,
  previewDirectAttack,
  releaseMoveStick,
  releaseTargetStick,
  remindKeyboardAttackTarget,
  replaceConsumedFoods,
  setMoveStickLocked,
  setSettingsPageTransition,
  showKeyboardAttackHint,
  step,
  stepComputerOnly,
  stepPlayerOnly,
  surrenderGame,
  targetModeCrosshairSvg,
  targetModeIconSvg,
  togglePause,
  updateSettingsPageBars,
  updateSettingsPanelState,
  updateTargetModeIndicator,
  updateTargetModeIndicatorFor
};
