import { showGameOverSettlement } from "./combat-rules.js";
import { Dom, GameAudio, GameConfig, GamePlatform, GamePresentationState, GameRender, GameReplay, GameRules, GameRuntimeState, GameStorage, GameUI, normalizeAutoBattleSpeed } from "./context.js";
import { dailyChallengeSpec, loadDailyChallengeRecord } from "./daily-challenge.js";
import { createSpectatorLeague, currentLeagueMatch } from "./spectator-league.js";
import { broadcastNetworkStart, clearGameOverSettlementTimer, clearRelayRestartTimer, hexDistance, isNetworkGuestActive, isNetworkRoomActive, refreshNetworkLobbyPresentation, resetNetworkReadyState, setNetworkCountdownPending, setRelayMode, toggleNetworkReadyFromStartButton, updateAutoBattleControls } from "./network-session.js";
import { isInside, keyOf, resolveCharacterChoicesForStart, restoreTrainingComputerDifficulty, saveGmSettings, setComputerDifficulty, setFoodCount, setGmMode, setGridSize, setInitialBombs, setInitialEnergy, setInitialLength, setInitialSpeed, setInitialStock, setSettingsLocked, skillTrainingResourceRefillMs, syncCharacterInputs, updateSettingsActionMode } from "./settings-profiles.js";
import { loop, updateTargetModeIndicator } from "./simulation-input.js";

    function roundAxial(q, r) {
      let x = q;
      let z = r;
      let y = -x - z;
      let rx = Math.round(x);
      let ry = Math.round(y);
      let rz = Math.round(z);
      const xDiff = Math.abs(rx - x);
      const yDiff = Math.abs(ry - y);
      const zDiff = Math.abs(rz - z);
      if (xDiff > yDiff && xDiff > zDiff) rx = -ry - rz;
      else if (yDiff > zDiff) ry = -rx - rz;
      else rz = -rx - ry;
      return { q: rx, r: rz };
    }

    function nearestInsideCell(cell) {
      if (isInside(cell)) return cell;
      return GameRuntimeState.cells.reduce((bestCell, candidate) => {
        return hexDistance(candidate, cell) < hexDistance(bestCell, cell) ? candidate : bestCell;
      }, GameRuntimeState.cells[0]);
    }

    function hexPath(x, y, size) {
      Dom.ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const angle = Math.PI / 180 * (60 * i - 30);
        const px = x + size * Math.cos(angle);
        const py = y + size * Math.sin(angle);
        if (i === 0) Dom.ctx.moveTo(px, py);
        else Dom.ctx.lineTo(px, py);
      }
      Dom.ctx.closePath();
    }

    function resize() {
      const rect = Dom.playArea.getBoundingClientRect();
      const dpr = GamePlatform.display.devicePixelRatio();
      Dom.canvas.width = Math.floor(rect.width * dpr);
      Dom.canvas.height = Math.floor(rect.height * dpr);
      Dom.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      GameRuntimeState.viewportWidth = rect.width;
      GameRuntimeState.viewportHeight = rect.height;
      GameRuntimeState.viewportDpr = dpr;
      GameRuntimeState.center = { x: rect.width / 2, y: rect.height / 2 };
      const boardWidth = Math.sqrt(3) * (GameRuntimeState.radius * 2 + 1);
      const boardHeight = GameRuntimeState.radius * 3 + 2;
      GameRuntimeState.cellSize = Math.min(rect.width / (boardWidth + 0.8), rect.height / (boardHeight + 0.8));
      GameRender.draw();
    }

    function createStartingSnake(head, direction, length) {
      return GameRules.createStartingSnake(head, direction, length, GameRuntimeState.radius, GameConfig.directions);
    }

    function resetGame() {
      clearGameOverSettlementTimer();
      GameRender.resetVfx?.();
      GameUI.renderWinnerPortrait(null);
      setResultHighlights([]);
      Object.values(GameRuntimeState.portraitPoseTimers).forEach(clearTimeout);
      GameRuntimeState.portraitPoseTimers = {};
      Object.values(GameRuntimeState.attackCalloutTimers).forEach(clearTimeout);
      GameRuntimeState.attackCalloutTimers = {};
      GameUI.clearFighterCallouts();
      GameUI.preloadPortraitsFor("player");
      GameUI.preloadPortraitsFor("computer");
      GameUI.buildCharacterStage();
      const offset = Math.min(2, Math.max(1, GameRuntimeState.radius - 3));
      GameRuntimeState.dir = 0;
      GameRuntimeState.nextDir = 0;
      GameRuntimeState.queuedDir = null;
      GameRuntimeState.hoverCell = null;
      GameRuntimeState.computerDir = 3;
      lastAttackButtonReadyState.small = false;
      lastAttackButtonReadyState.big = false;
      clearMobileActionToast();
      const startLength = GameRuntimeState.gmMode ? GameRuntimeState.initialLength : GameConfig.defaultSettings.initialLength;
      GameRuntimeState.snake = createStartingSnake({ q: -offset, r: offset }, GameRuntimeState.dir, startLength);
      GameRuntimeState.computerSnake = createStartingSnake({ q: offset, r: -offset }, GameRuntimeState.computerDir, startLength);
      GameRuntimeState.score = 0;
      GameRuntimeState.computerScore = 0;
      GameRuntimeState.playerHp = GameUI.maxHpForSnake(GameRuntimeState.snake);
      GameRuntimeState.computerHp = GameUI.maxHpForSnake(GameRuntimeState.computerSnake);
      GameRuntimeState.playerStock = GameUI.startingStock();
      GameRuntimeState.computerStock = GameUI.startingStock();
      GameRuntimeState.playerAmmo = GameUI.startingBombs();
      GameRuntimeState.computerAmmo = GameUI.startingBombs();
      GameRuntimeState.playerAmmoCharge = GameUI.startingEnergy();
      GameRuntimeState.computerAmmoCharge = GameUI.startingEnergy();
      GameRuntimeState.playerEnergyFlashUntil = 0;
      GameRuntimeState.computerEnergyFlashUntil = 0;
      GameRuntimeState.playerBombFlashUntil = 0;
      GameRuntimeState.computerBombFlashUntil = 0;
      GameRuntimeState.foods = [];
      GameRuntimeState.projectiles = [];
      GameRuntimeState.blasts = [];
      GameRuntimeState.hazards = [];
      GameRuntimeState.matchHighlights = createMatchHighlights();
      GameRuntimeState.attackSerial = 0;
      GameRuntimeState.trainingMode = false;
      GameRuntimeState.trainingStats = null;
      GameRuntimeState.trainingNextResourceRefillElapsedMs = 0;
      GameRuntimeState.dailyChallengeSpec = null;
      GameRuntimeState.boardShakeUntil = 0;
      GameRuntimeState.boardShakeStartedAt = 0;
      GameRuntimeState.boardShakeStrength = 0;
      GameRuntimeState.keyboardAttackAim.small = { targetModeIndex: 0, direction: GameRuntimeState.dir };
      GameRuntimeState.keyboardAttackAim.big = { targetModeIndex: 0, direction: GameRuntimeState.dir };
      GameRuntimeState.keyboardAttackPreview = null;
      GameRuntimeState.keyboardAimHeldKeys.clear();
      if (GameRuntimeState.keyboardAttackPreviewTimer) {
        clearTimeout(GameRuntimeState.keyboardAttackPreviewTimer);
        GameRuntimeState.keyboardAttackPreviewTimer = null;
      }
      updateTargetModeIndicator();
      GameRuntimeState.targetCell = { ...GameRuntimeState.snake[0] };
      GameRuntimeState.targetActive = false;
      GameRuntimeState.totalElapsedMs = 0;
      GameRuntimeState.lastFeedElapsedMs = 0;
      GameRuntimeState.lastTimerFrame = 0;
      GameRuntimeState.lastHudFrameAt = -Infinity;
      GamePresentationState.lastReplayRecordCheckAt = -Infinity;
      GameRuntimeState.lastPlayerStep = 0;
      GameRuntimeState.lastComputerStep = 0;
      GameRuntimeState.playerStunUntil = 0;
      GameRuntimeState.playerSlowUntil = 0;
      GameRuntimeState.playerCollisionParalysisMs = 0;
      GameRuntimeState.playerVulnerable = false;
      GameRuntimeState.computerStunUntil = 0;
      GameRuntimeState.computerSlowUntil = 0;
      GameRuntimeState.computerCollisionParalysisMs = 0;
      GameRuntimeState.computerVulnerable = false;
      GameRuntimeState.playerUndergroundFrom = 0;
      GameRuntimeState.playerUndergroundUntil = 0;
      GameRuntimeState.computerUndergroundFrom = 0;
      GameRuntimeState.computerUndergroundUntil = 0;
      GameRuntimeState.playerSandwormArmorFrom = 0;
      GameRuntimeState.playerSandwormArmorUntil = 0;
      GameRuntimeState.computerSandwormArmorFrom = 0;
      GameRuntimeState.computerSandwormArmorUntil = 0;
      GameRuntimeState.lastVisiblePlayerSnake = GameRuntimeState.snake.map(segment => ({ ...segment }));
      GameRuntimeState.lastVisibleComputerSnake = GameRuntimeState.computerSnake.map(segment => ({ ...segment }));
      GameRuntimeState.lastVisiblePlayerDir = GameRuntimeState.dir;
      GameRuntimeState.lastVisibleComputerDir = GameRuntimeState.computerDir;
      GameRuntimeState.playerFoodTargetKey = null;
      GameRuntimeState.computerFoodTargetKey = null;
      GameRuntimeState.playerFoodTargetAt = 0;
      GameRuntimeState.computerFoodTargetAt = 0;
      GameRuntimeState.lastPlayerFoodAt = 0;
      GameRuntimeState.lastComputerFoodAt = 0;
      GameRuntimeState.lastPlayerAttackMs = GameUI.resetAttackCooldownTracker();
      GameRuntimeState.lastComputerAttackMs = GameUI.resetAttackCooldownTracker();
      GameReplay.resetSurrendered();
      GameRuntimeState.gameOver = false;
      GameUI.setLastResultShareData(null);
      GameRuntimeState.paused = false;
      placeFoods();
      updateHud();
      setStatus("準備就緒。右搖桿移動，左搖桿瞄準攻擊。");
    }

    function refillSkillTrainingResources(now = performance.now(), options = {}) {
      if (!GameRuntimeState.trainingMode) return false;
      GameRuntimeState.playerStock = Object.fromEntries(GameConfig.foodTypes.map(type => [type.id, GameConfig.maxFoodStock]));
      GameRuntimeState.playerAmmo = GameConfig.maxAmmo;
      GameRuntimeState.playerAmmoCharge = GameConfig.attackNeedTotal;
      if (options.flash !== false) {
        GameRuntimeState.playerEnergyFlashUntil = now + 1200;
        GameRuntimeState.playerBombFlashUntil = now + 1200;
      }
      updateHud();
      return true;
    }

    function queueNextSkillTrainingResourceRefill() {
      GameRuntimeState.trainingNextResourceRefillElapsedMs = GameRuntimeState.totalElapsedMs + skillTrainingResourceRefillMs;
    }

    function updateSkillTrainingResourceRefill(now) {
      if (!GameRuntimeState.trainingMode) return;
      if (!GameRuntimeState.trainingNextResourceRefillElapsedMs) {
        queueNextSkillTrainingResourceRefill();
        return;
      }
      if (GameRuntimeState.totalElapsedMs < GameRuntimeState.trainingNextResourceRefillElapsedMs) return;
      refillSkillTrainingResources(now);
      queueNextSkillTrainingResourceRefill();
    }

    function restoreDailyChallengeSettings() {
      const saved = GameRuntimeState.dailyChallengeSavedSettings;
      if (!saved) return;
      GameRuntimeState.dailyChallengeSavedSettings = null;
      setComputerDifficulty(saved.computerDifficulty);
      setGridSize(saved.gridSize);
      setFoodCount(saved.foodCount);
      setInitialSpeed(saved.initialSpeed);
      GameRuntimeState.playerCharacterChoice = saved.playerCharacterChoice;
      GameRuntimeState.computerCharacterChoice = saved.computerCharacterChoice;
      syncCharacterInputs();
    }

    function startSpectatorLeague() {
      if (GameReplay.isPlaybackMode() || isNetworkRoomActive()) return false;
      if (!GameUI.hasCharacterCatalog()) {
        window.location.reload();
        return false;
      }
      const league = createSpectatorLeague(GameUI.characterList());
      if (!league.matches.length) return false;
      GameRuntimeState.spectatorLeague = league;
      return startGame({ computerBattle: true, spectatorLeague: true, resetRelayScore: true });
    }

    function startDailyChallenge() {
      if (GameReplay.isPlaybackMode() || isNetworkRoomActive()) return false;
      if (!GameUI.hasCharacterCatalog()) {
        window.location.reload();
        return false;
      }
      const spec = dailyChallengeSpec(GameUI.characterList());
      return startGame({ dailyChallenge: spec });
    }

    function startSkillTraining() {
      if (GameReplay.isPlaybackMode() || isNetworkRoomActive()) return false;
      if (!GameUI.hasCharacterCatalog()) {
        window.location.reload();
        return false;
      }
      return startGame({ skillTraining: true, computerDifficulty: "novice" });
    }

    function canRestartAfterGameOver() {
      return !GameRuntimeState.gameOverSettlementPending && performance.now() >= GameRuntimeState.restartUnlockAt;
    }

    function resultCopyText(data) {
      return [data?.text, data?.url].filter(Boolean).join("\n");
    }

    function currentModeLabel(endedInAutoMode = false) {
      if (GameRuntimeState.spectatorLeague) return "觀戰聯賽";
      if (GameRuntimeState.dailyChallengeSpec) return GameRuntimeState.dailyChallengeSpec.title || "每日挑戰";
      if (GameRuntimeState.trainingMode) return "技能訓練";
      if (GameRuntimeState.relayMode) return "接力賽";
      if (GameRuntimeState.computerBattleMode) return "自動對弈";
      if (endedInAutoMode) return "Auto 操作";
      return "玩家操作";
    }

    function currentDifficultyLabel() {
      return Dom.computerDifficultyInput.selectedOptions[0]?.textContent?.trim() || GameRuntimeState.computerDifficulty;
    }

    function emptyOwnerHighlights() {
      return {
        casts: { small: 0, big: 0 },
        hits: { small: 0, big: 0 },
        damageDealt: 0,
        resourcesSpent: 0,
        highestDamage: 0,
        keyKills: 0
      };
    }

    function createMatchHighlights() {
      return {
        player: emptyOwnerHighlights(),
        computer: emptyOwnerHighlights(),
        highestDamage: null,
        keyKill: null,
        hitAttackIds: []
      };
    }

    function ensureMatchHighlights() {
      if (!GameRuntimeState.matchHighlights) GameRuntimeState.matchHighlights = createMatchHighlights();
      return GameRuntimeState.matchHighlights;
    }

    function ownerHighlights(owner) {
      const highlights = ensureMatchHighlights();
      if (owner !== "player" && owner !== "computer") return null;
      if (!highlights[owner]) highlights[owner] = emptyOwnerHighlights();
      return highlights[owner];
    }

    function skillCountTotal(counts = {}) {
      return (Number(counts.small) || 0) + (Number(counts.big) || 0);
    }

    function resourceEfficiency(ownerStats = {}) {
      const spent = Number(ownerStats.resourcesSpent) || 0;
      return spent > 0 ? (Number(ownerStats.damageDealt) || 0) / spent : 0;
    }

    function formatHighlightNumber(value, digits = 1) {
      if (!Number.isFinite(value)) return "0";
      const rounded = Number(value.toFixed(digits));
      return Number.isInteger(rounded) ? String(rounded) : String(rounded);
    }

    function ownerLabel(owner) {
      return owner === "player" ? "P1" : owner === "computer" ? "P2" : "無";
    }

    function profileLabel(profile) {
      return profile === "small" ? "小招" : "大招";
    }

    function attackResourceCostUnits(profile = "big") {
      const bombUnits = GameUI.attackBombCost(profile) * GameConfig.attackNeedTotal;
      const foodUnits = profile === "small"
        ? GameUI.attackFoodCost("small")
        : GameConfig.foodTypes.length * GameUI.attackFoodCost("big");
      return bombUnits + foodUnits;
    }

    function nextAttackId(owner, profile, now = performance.now()) {
      GameRuntimeState.attackSerial = (GameRuntimeState.attackSerial || 0) + 1;
      return `${owner}-${profile}-${Math.round(now)}-${GameRuntimeState.attackSerial}`;
    }

    function recordSkillCast(owner, profile = "big", attackId = "", options = {}) {
      const stats = ownerHighlights(owner);
      if (!stats) return;
      const safeProfile = profile === "small" ? "small" : "big";
      stats.casts[safeProfile] += 1;
      stats.resourcesSpent += Math.max(0, Number(options.resourcesSpent) || 0);
      if (attackId) {
        const highlights = ensureMatchHighlights();
        highlights.lastAttackId = attackId;
      }
    }

    function recordSkillHit(owner, profile = "big", attackId = "") {
      const stats = ownerHighlights(owner);
      if (!stats) return;
      const safeProfile = profile === "small" ? "small" : "big";
      const highlights = ensureMatchHighlights();
      const key = attackId || `${owner}-${safeProfile}-${Math.round(performance.now())}`;
      if (highlights.hitAttackIds.includes(key)) return;
      highlights.hitAttackIds.push(key);
      stats.hits[safeProfile] += 1;
    }

    function recordDamageEvent(source, targetOwner, amount, now, beforeHp) {
      const attacker = source?.owner;
      if (attacker !== "player" && attacker !== "computer") return;
      if (attacker === targetOwner) return;
      if (!(amount > 0)) return;
      const profile = source.profile === "small" ? "small" : "big";
      const stats = ownerHighlights(attacker);
      const roundedAmount = Number(amount) || 0;
      stats.damageDealt += roundedAmount;
      stats.highestDamage = Math.max(stats.highestDamage, roundedAmount);
      recordSkillHit(attacker, profile, source.attackId);
      const event = {
        owner: attacker,
        target: targetOwner,
        profile,
        amount: roundedAmount,
        atMs: Math.round(GameRuntimeState.totalElapsedMs || now || 0)
      };
      const highlights = ensureMatchHighlights();
      if (!highlights.highestDamage || roundedAmount > highlights.highestDamage.amount) {
        highlights.highestDamage = event;
      }
      if (beforeHp > 0 && beforeHp - roundedAmount <= 0) {
        stats.keyKills += 1;
        highlights.keyKill = event;
      }
    }

    function publicOwnerHighlights(owner) {
      const stats = ownerHighlights(owner) || emptyOwnerHighlights();
      return {
        casts: { ...stats.casts },
        hits: { ...stats.hits },
        damageDealt: Math.round(stats.damageDealt * 10) / 10,
        resourcesSpent: Math.round(stats.resourcesSpent * 10) / 10,
        highestDamage: Math.round(stats.highestDamage * 10) / 10,
        keyKills: stats.keyKills
      };
    }

    function publicDamageEvent(event) {
      if (!event) return null;
      return {
        owner: event.owner,
        target: event.target,
        profile: event.profile,
        amount: Math.round((Number(event.amount) || 0) * 10) / 10,
        atMs: Math.round(Number(event.atMs) || 0)
      };
    }

    function finalizeMatchHighlights() {
      const highlights = ensureMatchHighlights();
      return {
        player: publicOwnerHighlights("player"),
        computer: publicOwnerHighlights("computer"),
        highestDamage: publicDamageEvent(highlights.highestDamage),
        keyKill: publicDamageEvent(highlights.keyKill)
      };
    }

    function resultHighlightItems(highlights = finalizeMatchHighlights()) {
      const player = highlights.player || emptyOwnerHighlights();
      const castTotal = skillCountTotal(player.casts);
      const hitTotal = skillCountTotal(player.hits);
      const items = [
        {
          label: "技能命中",
          value: `${hitTotal}/${Math.max(castTotal, hitTotal)}`,
          detail: `小 ${player.hits?.small || 0}/${player.casts?.small || 0} · 大 ${player.hits?.big || 0}/${player.casts?.big || 0}`
        },
        {
          label: "最高傷害",
          value: highlights.highestDamage?.amount ? formatHighlightNumber(highlights.highestDamage.amount) : "0",
          detail: highlights.highestDamage?.owner
            ? `${ownerLabel(highlights.highestDamage.owner)} ${profileLabel(highlights.highestDamage.profile)}`
            : "尚未造成技能傷害"
        },
        {
          label: "關鍵擊殺",
          value: highlights.keyKill?.owner ? ownerLabel(highlights.keyKill.owner) : "無",
          detail: highlights.keyKill?.owner
            ? `${profileLabel(highlights.keyKill.profile)} 終結 ${ownerLabel(highlights.keyKill.target)}`
            : "本局沒有技能收尾"
        },
        {
          label: "資源效率",
          value: formatHighlightNumber(resourceEfficiency(player)),
          detail: `${formatHighlightNumber(player.damageDealt)} 傷害 / ${formatHighlightNumber(player.resourcesSpent)} 資源`
        }
      ];
      return items;
    }

    function setResultHighlights(items = []) {
      if (!Dom.resultHighlights) return;
      Dom.resultHighlights.innerHTML = "";
      Dom.resultHighlights.hidden = !items.length;
      items.forEach(item => {
        const card = document.createElement("div");
        card.className = "result-highlight-card";
        const value = document.createElement("strong");
        value.textContent = item.value;
        const label = document.createElement("span");
        label.textContent = item.label;
        const detail = document.createElement("small");
        detail.textContent = item.detail;
        card.append(value, label, detail);
        Dom.resultHighlights.append(card);
      });
    }

    function resultHighlightLines(highlights = finalizeMatchHighlights()) {
      return resultHighlightItems(highlights).map(item => `${item.label}：${item.value}（${item.detail}）`);
    }

    function buildResultShareData({ winnerOwner, plainResultText, scoreText, resultReason, endedInAutoMode, highlights }) {
      const playerCharacter = GameUI.characterFor("player");
      const computerCharacter = GameUI.characterFor("computer");
      const url = window.location.href.split("#")[0];
      const lines = [
        "Hex Snake 對戰結果",
        plainResultText,
        scoreText,
        `角色：P1 ${playerCharacter?.name || "隨機選擇"} vs P2 ${computerCharacter?.name || "隨機選擇"}`,
        `時間：${GameUI.formatTime(GameRuntimeState.totalElapsedMs)}`,
        `模式：${currentModeLabel(endedInAutoMode)}`,
        `難度：${currentDifficultyLabel()}`,
        ...resultHighlightLines(highlights),
        resultReason,
        winnerOwner ? `勝者：${winnerOwner === "player" ? "P1" : "P2"}` : "勝者：平手"
      ];
      return {
        title: "Hex Snake 對戰結果",
        text: lines.join("\n"),
        url
      };
    }

    async function copyCurrentResult() {
      if (!GamePresentationState.lastResultShareData || GamePresentationState.resultShareInProgress) return;
      GamePresentationState.resultShareInProgress = true;
      GameUI.updateResultSharePanel();
      GameUI.setResultShareStatus("正在複製結果...");
      try {
        if (await GamePlatform.share.copyText(resultCopyText(GamePresentationState.lastResultShareData))) {
          GameUI.setResultShareStatus("結果已複製。", "success");
          return;
        }
        GameUI.setResultShareStatus("此瀏覽器無法複製結果。", "error");
      } catch (error) {
        console.warn("Unable to copy result.", error);
        GameUI.setResultShareStatus("複製失敗，請稍後再試。", "error");
      } finally {
        GamePresentationState.resultShareInProgress = false;
        GameUI.updateResultSharePanel();
      }
    }

    async function shareCurrentResult() {
      if (!GamePresentationState.lastResultShareData || GamePresentationState.resultShareInProgress) return;
      const shareData = GamePresentationState.lastResultShareData;
      GamePresentationState.resultShareInProgress = true;
      GameUI.updateResultSharePanel();
      GameUI.setResultShareStatus("正在開啟分享...");
      try {
        if (await GamePlatform.share.canShare(shareData) && await GamePlatform.share.share(shareData)) {
          GameUI.setResultShareStatus("已開啟系統分享。", "success");
          return;
        }
        if (await GamePlatform.share.copyText(resultCopyText(shareData))) {
          GameUI.setResultShareStatus("此裝置不支援系統分享，已複製戰報。", "success");
          return;
        }
        GameUI.setResultShareStatus("此瀏覽器無法分享或複製戰報。", "error");
      } catch (error) {
        if (error?.name === "AbortError") {
          GameUI.setResultShareStatus("已取消分享。");
        } else {
          console.warn("Unable to share result.", error);
          GameUI.setResultShareStatus("分享失敗，請稍後再試。", "error");
        }
      } finally {
        GamePresentationState.resultShareInProgress = false;
        GameUI.updateResultSharePanel();
      }
    }

    function matchHistoryTabForEntry(entry = "recent") {
      if (entry === "post-match") return GamePresentationState.lastResultShareData ? "share" : "recent";
      if (entry === "mastery" || entry === "favorite" || entry === "share") return entry;
      return "recent";
    }

    function openMatchHistoryFromEntry(event) {
      const entry = event?.currentTarget?.dataset?.matchHistoryEntry || "recent";
      GameReplay.openModal(matchHistoryTabForEntry(entry));
    }

    function copyCurrentResultFromControl(event) {
      event?.preventDefault?.();
      copyCurrentResult();
    }

    function beginStartLogoCountdown() {
      if (isNetworkGuestActive()) {
        setStatus("LAN guest is waiting for Host to start.");
        return false;
      }
      if (GameReplay.isPlaybackMode() || GameRuntimeState.running || GamePresentationState.startLogoCountdownPending || GameUI.isLogoTransitionActive()) return false;
      if (GameRuntimeState.gameOver) {
        if (!canRestartAfterGameOver()) return false;
        returnToStartScreen();
      }
      GameUI.showCharacterStage({ startLogoCharacters: true, "overlay": true });
      GamePresentationState.startLogoCountdownPending = true;
      setSettingsLocked(true);
      setStatus("開局倒數中：3 秒後開始。");
      GameUI.playStartLogoCountdown().then(ready => {
        GamePresentationState.startLogoCountdownPending = false;
        if (!ready || GameRuntimeState.running || GameRuntimeState.gameOver || GameReplay.isPlaybackMode()) {
          if (!GameRuntimeState.running && !GameRuntimeState.gameOver) setSettingsLocked(false);
          return;
        }
        startGame();
      });
      return true;
    }

    function skipLogoTransition() {
      if (GameUI.logoTransitionDirection() !== "in" || GameRuntimeState.gameOverLogoTransitionEndsAt <= 0) return false;
      GameRuntimeState.gameOverLogoTransitionEndsAt = 0;
      showGameOverSettlement();
      return true;
    }

    function startGame(options = {}) {
      if (isNetworkRoomActive() && !options.networkStart) {
        return toggleNetworkReadyFromStartButton();
      }
      if (isNetworkGuestActive()) {
        setStatus("LAN guest cannot start the host simulation.");
        return false;
      }
      if (GameReplay.isPlaybackMode()) return false;
      if (GameRuntimeState.gameOver && !canRestartAfterGameOver()) return false;
      const skillTraining = Boolean(options.skillTraining);
      const spectatorLeagueMode = Boolean(options.spectatorLeague && GameRuntimeState.spectatorLeague && !GameRuntimeState.spectatorLeague.completed);
      if (!spectatorLeagueMode) GameRuntimeState.spectatorLeague = null;
      const dailySpec = options.dailyChallenge && typeof options.dailyChallenge === "object" ? options.dailyChallenge : null;
      const previousTrainingDifficulty = Dom.computerDifficultyInput.value || GameRuntimeState.computerDifficulty;
      clearGameOverSettlementTimer();
      clearRelayRestartTimer();
      if (dailySpec) {
        if (!GameRuntimeState.dailyChallengeSavedSettings) {
          GameRuntimeState.dailyChallengeSavedSettings = {
            computerDifficulty: previousTrainingDifficulty,
            gridSize: GameRuntimeState.gridSize,
            foodCount: GameRuntimeState.foodCount,
            initialSpeed: GameRuntimeState.initialSpeed,
            playerCharacterChoice: GameRuntimeState.playerCharacterChoice,
            computerCharacterChoice: GameRuntimeState.computerCharacterChoice
          };
        }
      } else {
        restoreDailyChallengeSettings();
      }
      GameRuntimeState.computerBattleMode = Boolean(options.computerBattle);
      GameRuntimeState.playerAutoMode = Boolean(options.playerAuto) && !GameRuntimeState.computerBattleMode;
      GameRuntimeState.computerBattleManualOverride = false;
      if (GameRuntimeState.computerBattleMode || GameRuntimeState.playerAutoMode) setRelayMode(GameRuntimeState.relayModePreference, Boolean(options.resetRelayScore), false);
      if (!GameRuntimeState.computerBattleMode && !GameRuntimeState.playerAutoMode) setRelayMode(false, false, false);
      if (GameRuntimeState.computerBattleMode || GameRuntimeState.playerAutoMode) setComputerBattleSpeed(GameStorage.get("hexSnakeAutoBattleSpeed"), false);
      setFoodCount(Dom.foodCountInput.value);
      setComputerDifficulty(Dom.computerDifficultyInput.value);
      setInitialSpeed(Dom.initialSpeedInput.value);
      setGmMode(GameRuntimeState.gmMode);
      setInitialLength(Dom.initialLengthInput.value);
      setInitialEnergy(Dom.initialEnergyInput.value);
      setInitialBombs(Dom.initialBombsInput.value);
      Dom.initialStockInputs.forEach(input => setInitialStock(input.dataset.initialStock, input.value));
      saveGmSettings();
      if (dailySpec) {
        restoreTrainingComputerDifficulty();
        setComputerDifficulty(dailySpec.computerDifficulty);
        setGridSize(dailySpec.gridSize);
        setFoodCount(dailySpec.foodCount);
        setInitialSpeed(dailySpec.initialSpeed);
        GameRuntimeState.playerCharacterChoice = dailySpec.playerCharacterId;
        GameRuntimeState.computerCharacterChoice = dailySpec.computerCharacterId;
        syncCharacterInputs();
      } else if (skillTraining) {
        GameRuntimeState.trainingPreviousComputerDifficulty = previousTrainingDifficulty;
        setComputerDifficulty(options.computerDifficulty || "novice");
      } else {
        restoreTrainingComputerDifficulty();
      }
      const leagueMatch = spectatorLeagueMode ? currentLeagueMatch(GameRuntimeState.spectatorLeague) : null;
      if (leagueMatch) {
        GameRuntimeState.playerCharacterChoice = leagueMatch.p1;
        GameRuntimeState.computerCharacterChoice = leagueMatch.p2;
        syncCharacterInputs();
      }
      resolveCharacterChoicesForStart();
      resetGame();
      GameRuntimeState.dailyChallengeSpec = dailySpec;
      GameRuntimeState.trainingMode = skillTraining;
      GameRuntimeState.trainingStats = null;
      GameAudio.warmup([GameUI.characterFor("player"), GameUI.characterFor("computer")]);
      GameAudio.playCharacter("player", "start", { unlock: true });
      GameAudio.playCharacter("computer", "start", { delay: 0.08, gainScale: 0.75 });
      GameRuntimeState.running = true;
      setSettingsLocked(true);
      if (skillTraining) {
        refillSkillTrainingResources(performance.now());
        queueNextSkillTrainingResourceRefill();
      }
      if (leagueMatch) {
        const p1Name = GameUI.characterForId(leagueMatch.p1)?.name || leagueMatch.p1;
        const p2Name = GameUI.characterForId(leagueMatch.p2)?.name || leagueMatch.p2;
        setStatus(`AI 觀戰聯賽 第 ${leagueMatch.index + 1}/${leagueMatch.total} 場：${p1Name} vs ${p2Name}`);
      } else if (dailySpec) {
        const dailyRecord = loadDailyChallengeRecord(GameStorage, dailySpec.dateKey);
        const dailyRecordText = dailyRecord?.wins > 0
          ? `（今日已通關 ${dailyRecord.wins} 次，最高 ${dailyRecord.bestScore} 分）`
          : "";
        setStatus(`${dailySpec.title}：難度 ${dailySpec.difficultyLabel}、棋盤 ${dailySpec.gridSize}、食物 ${dailySpec.foodCount}${dailyRecordText}`);
      } else {
        setStatus(skillTraining ? "技能訓練：開場滿資源，每 5 秒補滿一次；電腦固定為新手難度。" : "對戰中：吃食物累積能量，集滿可獲得炸彈。");
      }
      Dom.overlay.classList.remove("show");
      GameUI.showCharacterStage({ rebuild: false, "overlay": false });
      updateAutoBattleControls();
      GameRuntimeState.lastPlayerStep = performance.now();
      GameRuntimeState.lastComputerStep = GameRuntimeState.lastPlayerStep;
      GameRuntimeState.lastTimerFrame = GameRuntimeState.lastPlayerStep;
      GameReplay.startRecording();
      broadcastNetworkStart(GameRuntimeState.lastPlayerStep);
      setNetworkCountdownPending(false);
      cancelAnimationFrame(GameRuntimeState.rafId);
      GameRuntimeState.rafId = requestAnimationFrame(loop);
      return true;
    }

    function autoStartGame() {
      if (GameRuntimeState.running && !GameRuntimeState.gameOver) return true;
      if (GameRuntimeState.gameOver) return false;
      beginStartLogoCountdown();
      return false;
    }

    function returnToStartScreen() {
      clearGameOverSettlementTimer();
      clearRelayRestartTimer();
      restoreTrainingComputerDifficulty();
      restoreDailyChallengeSettings();
      GameRuntimeState.spectatorLeague = null;
      GameRuntimeState.computerBattleMode = false;
      GameRuntimeState.playerAutoMode = false;
      GameRuntimeState.computerBattleManualOverride = false;
      setRelayMode(false, false, false);
      updateSettingsActionMode();
      updateAutoBattleControls();
      resetGame();
      Dom.overlayTitle.textContent = "準備開局";
      Dom.overlayText.textContent = "重新選擇角色後按開始。";
      Dom.startButton.textContent = "開始";
      Dom.computerBattleButton.hidden = false;
      if (Dom.dailyChallengeButton) Dom.dailyChallengeButton.hidden = false;
      Dom.replayArchiveButton.hidden = true;
      GameUI.renderIntroPortraits(false);
      Dom.overlay.classList.add("show");
      resetNetworkReadyState();
      refreshNetworkLobbyPresentation();
    }

    function openGameOverCharacterSelect(owner) {
      if (!GameRuntimeState.gameOver) return;
      const nextOwner = owner === "computer" ? "computer" : "player";
      returnToStartScreen();
      GamePresentationState.selectedPortraitOwner = nextOwner;
      Dom.overlayTitle.textContent = "角色選擇";
      Dom.overlayText.textContent = "選好角色後關閉選擇畫面，會回到開始畫面。";
      GameUI.renderIntroPortraits(true);
      Dom.overlay.classList.add("show");
    }

    function randomFoodTypeIdsForCharacter(character) {
      return GameRules.randomFoodTypeIdsForCharacter(character, GameConfig);
    }

    function placeFoods(preferredOwners = []) {
      const occupied = new Set([
        ...GameRuntimeState.snake.map(keyOf),
        ...GameRuntimeState.computerSnake.map(keyOf),
        ...GameRuntimeState.foods.map(keyOf)
      ]);
      let generated = 0;
      while (GameRuntimeState.foods.length < GameRuntimeState.foodCount) {
        const openCells = GameRuntimeState.cells.filter(cell => !occupied.has(keyOf(cell)));
        if (!openCells.length) return;
        const cell = openCells[Math.floor(Math.random() * openCells.length)];
        const owner = preferredOwners[generated];
        const character = owner ? GameUI.characterFor(owner) : null;
        GameRuntimeState.foods.push({ q: cell.q, r: cell.r, types: randomFoodTypeIdsForCharacter(character) });
        occupied.add(keyOf(cell));
        generated += 1;
      }
    }

    function updateStockHud(owner, stock, ammo, ammoCharge) {
      const totalEl = GameRuntimeState.resourceEls.get(owner);
      if (totalEl) {
        const now = performance.now();
        const energyFlashing = now < (owner === "player" ? GameRuntimeState.playerEnergyFlashUntil : GameRuntimeState.computerEnergyFlashUntil);
        const bombFlashing = now < (owner === "player" ? GameRuntimeState.playerBombFlashUntil : GameRuntimeState.computerBombFlashUntil);
        const energyRatio = Math.max(0, Math.min(1, ammoCharge / Math.max(1, GameConfig.attackNeedTotal)));
        const bombRatio = Math.max(0, Math.min(1, ammo / Math.max(1, GameConfig.maxAmmo)));
        totalEl.innerHTML = `
          <span class="resource-chip${energyFlashing ? " is-flashing" : ""}" title="能量">
            <span class="resource-icon energy-icon" aria-hidden="true"></span>
            <span class="resource-chip-track" role="meter" aria-label="能量" aria-valuemin="0" aria-valuenow="${ammoCharge}" aria-valuemax="${GameConfig.attackNeedTotal}" aria-valuetext="${ammoCharge}/${GameConfig.attackNeedTotal}">
              <span class="resource-chip-fill" style="--resource-ratio: ${energyRatio.toFixed(4)}"></span>
            </span>
            <span class="resource-chip-value">${ammoCharge}/${GameConfig.attackNeedTotal}</span>
          </span>
          <span class="resource-chip${bombFlashing ? " is-flashing" : ""}" title="炸彈">
            <span class="resource-icon missile-icon" aria-hidden="true"></span>
            <span class="resource-chip-track" role="meter" aria-label="炸彈" aria-valuemin="0" aria-valuenow="${ammo}" aria-valuemax="${GameConfig.maxAmmo}" aria-valuetext="${ammo}/${GameConfig.maxAmmo}">
              <span class="resource-chip-fill" style="--resource-ratio: ${bombRatio.toFixed(4)}"></span>
            </span>
            <span class="resource-chip-value">${ammo}/${GameConfig.maxAmmo}</span>
          </span>
        `;
      }
      const now = performance.now();
      const energyFlashing = now < (owner === "player" ? GameRuntimeState.playerEnergyFlashUntil : GameRuntimeState.computerEnergyFlashUntil);
      const bombFlashing = now < (owner === "player" ? GameRuntimeState.playerBombFlashUntil : GameRuntimeState.computerBombFlashUntil);
      const energyRatio = Math.max(0, Math.min(1, ammoCharge / Math.max(1, GameConfig.attackNeedTotal)));
      const bombRatio = Math.max(0, Math.min(1, ammo / Math.max(1, GameConfig.maxAmmo)));
      const energyChip = GameRuntimeState.resourceEls.get(`${owner}-energyChip`);
      const energyTrack = GameRuntimeState.resourceEls.get(`${owner}-energyTrack`);
      const energyFill = GameRuntimeState.resourceEls.get(`${owner}-energyFill`);
      const energyValue = GameRuntimeState.resourceEls.get(`${owner}-energyValue`);
      const bombChip = GameRuntimeState.resourceEls.get(`${owner}-bombChip`);
      const bombTrack = GameRuntimeState.resourceEls.get(`${owner}-bombTrack`);
      const bombFill = GameRuntimeState.resourceEls.get(`${owner}-bombFill`);
      const bombValue = GameRuntimeState.resourceEls.get(`${owner}-bombValue`);
      energyChip?.classList.toggle("is-flashing", energyFlashing);
      bombChip?.classList.toggle("is-flashing", bombFlashing);
      if (energyTrack) {
        energyTrack.setAttribute("aria-valuenow", String(ammoCharge));
        energyTrack.setAttribute("aria-valuemax", String(GameConfig.attackNeedTotal));
        energyTrack.setAttribute("aria-valuetext", `${ammoCharge}/${GameConfig.attackNeedTotal}`);
      }
      if (bombTrack) {
        bombTrack.setAttribute("aria-valuenow", String(ammo));
        bombTrack.setAttribute("aria-valuemax", String(GameConfig.maxAmmo));
        bombTrack.setAttribute("aria-valuetext", `${ammo}/${GameConfig.maxAmmo}`);
      }
      if (energyFill) energyFill.style.setProperty("--resource-ratio", energyRatio.toFixed(4));
      if (bombFill) bombFill.style.setProperty("--resource-ratio", bombRatio.toFixed(4));
      if (energyValue) energyValue.textContent = `${ammoCharge}/${GameConfig.attackNeedTotal}`;
      if (bombValue) bombValue.textContent = `${ammo}/${GameConfig.maxAmmo}`;
      GameConfig.foodTypes.forEach(type => {
        const count = Math.max(0, Math.min(GameConfig.maxFoodStock, Math.round(stock[type.id] || 0)));
        const countEl = GameRuntimeState.resourceEls.get(`${owner}-${type.id}-count`);
        const fill = GameRuntimeState.resourceEls.get(`${owner}-${type.id}-fill`);
        if (countEl) countEl.textContent = count;
        if (fill) fill.style.width = `${Math.min(100, count / GameConfig.maxFoodStock * 100)}%`;
      });
    }

    const healthBarLastRatio = { player: 1, computer: 1 };
    const healthBarHitTimers = { player: 0, computer: 0 };

    function updateHealthBar(owner, hp, maxHp) {
      const bar = owner === "player" ? Dom.playerHealthBar : Dom.computerHealthBar;
      if (!bar) return;
      const safeMax = Math.max(1, maxHp);
      const safeHp = Math.max(0, Math.min(safeMax, hp));
      const ratio = safeHp / safeMax;
      const prevRatio = healthBarLastRatio[owner] ?? 1;
      const metric = bar.closest(".player-metric");

      if (ratio < prevRatio - 0.005) {
        bar.style.setProperty("--health-ghost-ratio", prevRatio.toFixed(4));
        if (metric) {
          metric.classList.remove("is-hit");
          void metric.offsetWidth;
          metric.classList.add("is-hit");
          clearTimeout(healthBarHitTimers[owner]);
          healthBarHitTimers[owner] = setTimeout(() => {
            metric.classList.remove("is-hit");
          }, 260);
        }
        requestAnimationFrame(() => {
          bar.style.setProperty("--health-ghost-ratio", ratio.toFixed(4));
        });
      } else if (ratio > prevRatio) {
        bar.style.setProperty("--health-ghost-ratio", ratio.toFixed(4));
      }
      healthBarLastRatio[owner] = ratio;

      bar.style.setProperty("--health-ratio", ratio.toFixed(4));
      bar.setAttribute("aria-valuenow", String(Math.ceil(safeHp)));
      bar.setAttribute("aria-valuemax", String(safeMax));
      bar.setAttribute("aria-valuetext", `${Math.ceil(safeHp)}/${safeMax}`);
      metric?.classList.toggle("is-low-health", ratio <= 0.3 && ratio > 0);
      metric?.classList.toggle("is-critical-health", ratio <= 0.16 && ratio > 0);
    }

    function cooldownTimerText(remainingMs) {
      if (remainingMs <= 0) return "0";
      const seconds = remainingMs / 1000;
      return seconds >= 10 ? String(Math.ceil(seconds)) : seconds.toFixed(1);
    }

    const lastAttackButtonReadyState = { small: false, big: false };
    let mobileActionToastTimer = null;

    function clearMobileActionToast() {
      if (mobileActionToastTimer) {
        clearTimeout(mobileActionToastTimer);
        mobileActionToastTimer = null;
      }
      if (!Dom.mobileActionToast) return;
      Dom.mobileActionToast.hidden = true;
      Dom.mobileActionToast.classList.remove("is-visible", "is-ready", "is-warn", "is-hit", "is-cancel");
    }

    function showMobileActionToast(text, options = {}) {
      const toast = Dom.mobileActionToast;
      if (!toast || !text) return;
      const tone = options.tone || "info";
      const duration = options.duration ?? 1750;
      toast.textContent = text;
      toast.hidden = false;
      toast.classList.remove("is-ready", "is-warn", "is-hit", "is-cancel");
      if (tone === "ready" || tone === "warn" || tone === "hit" || tone === "cancel") {
        toast.classList.add(`is-${tone}`);
      }
      toast.classList.add("is-visible");
      if (mobileActionToastTimer) clearTimeout(mobileActionToastTimer);
      if (duration > 0) {
        mobileActionToastTimer = setTimeout(() => {
          mobileActionToastTimer = null;
          toast.classList.remove("is-visible");
          setTimeout(() => {
            if (!toast.classList.contains("is-visible")) toast.hidden = true;
          }, 180);
        }, duration);
      }
    }

    function syncTouchAttackButton(profile, cooling, available, remainingMs, text) {
      const button = profile === "big" ? Dom.bigAttackButton : Dom.smallAttackButton;
      const subEl = profile === "big" ? Dom.bigAttackSub : Dom.smallAttackSub;
      if (!button) return;
      const ready = !cooling && available;
      button.classList.toggle("is-cooling", cooling);
      button.classList.toggle("is-ready", ready);
      button.classList.toggle("is-blocked", !cooling && !available);
      const desktopChip = Dom.desktopKeybar?.querySelector(`[data-desktop-skill="${profile}"]`);
      if (desktopChip) {
        desktopChip.classList.toggle("is-cooling", cooling);
        desktopChip.classList.toggle("is-ready", ready);
        desktopChip.classList.toggle("is-blocked", !cooling && !available);
      }
      const totalCooldownMs = Math.max(1, GameUI.attackCooldownMs?.(profile) || (profile === "big" ? (GameConfig.bigAttackCooldownMs || 6000) : (GameConfig.smallAttackCooldownMs || 2500)));
      const progress = cooling ? Math.max(0, Math.min(1, remainingMs / totalCooldownMs)) : 0;
      button.style.setProperty("--cooldown-progress", progress.toFixed(4));
      if (subEl) {
        if (cooling) {
          subEl.textContent = `${text}s`;
        } else if (ready) {
          subEl.textContent = "就緒";
        } else {
          const bombCost = GameUI.attackBombCost(profile);
          const hasBombs = GameUI.ammoFor("player") >= bombCost;
          subEl.textContent = hasBombs ? "缺料" : "缺彈";
        }
      }
      if (
        profile === "big"
        && ready
        && !lastAttackButtonReadyState.big
        && GameRuntimeState.running
        && !GameRuntimeState.paused
        && !GameRuntimeState.gameOver
        && !GameReplay.isPlaybackMode()
        && !isPlayerAutoControlActive()
      ) {
        GamePlatform.haptics?.pattern?.("bombReady");
        showMobileActionToast("大招就緒！點大招或拖曳棋盤施放", { tone: "ready", duration: 2100 });
      }
      lastAttackButtonReadyState[profile] = ready;
    }

    function updateCooldownIndicator(profile = "small", indicator = null, valueEl = null, now = performance.now()) {
      if (!indicator || !valueEl) return;
      const remainingMs = GameUI.attackCooldownRemainingMs("player", profile, now);
      const cooling = remainingMs > 0;
      const available = GameUI.canAttack("player", profile);
      const label = profile === "big" ? "大招" : "小招";
      const text = cooldownTimerText(remainingMs);
      valueEl.textContent = text;
      indicator.classList.toggle("is-cooling", cooling);
      indicator.classList.toggle("is-ready", !cooling && available);
      indicator.classList.toggle("is-blocked", !cooling && !available);
      syncTouchAttackButton(profile, cooling, available, remainingMs, text);
      const title = cooling
        ? `${label}冷卻 ${text} 秒`
        : available
          ? `${label}冷卻完成`
          : `${label}冷卻完成，資源不足`;
      indicator.title = title;
      indicator.setAttribute("aria-label", title);
    }

    function updateCooldownHud(now = performance.now()) {
      updateCooldownIndicator("small", Dom.cooldownSmallIndicator, Dom.cooldownSmallValue, now);
      updateCooldownIndicator("big", Dom.cooldownBigIndicator, Dom.cooldownBigValue, now);
    }

    function updateSkillPrepVisibility() {
      const visible = !GameReplay.isPlaybackMode() && !isPlayerAutoControlActive();
      const skillPrepHud = [
        Dom.targetModeSmallIndicator,
        Dom.targetModeBigIndicator,
        Dom.cooldownSmallIndicator,
        Dom.cooldownBigIndicator
      ];
      skillPrepHud.forEach(element => {
        if (element) element.hidden = !visible;
      });
    }

    function updateHud() {
      GameRuntimeState.lastHudFrameAt = performance.now();
      updateSkillPrepVisibility();
      const playerMaxHp = GameUI.maxHpForSnake(GameRuntimeState.snake);
      const computerMaxHp = GameUI.maxHpForSnake(GameRuntimeState.computerSnake);
      Dom.scoreEl.textContent = `HP ${Math.max(0, Math.ceil(GameRuntimeState.playerHp))}/${playerMaxHp}`;
      Dom.computerScoreEl.textContent = `HP ${Math.max(0, Math.ceil(GameRuntimeState.computerHp))}/${computerMaxHp}`;
      updateHealthBar("player", GameRuntimeState.playerHp, playerMaxHp);
      updateHealthBar("computer", GameRuntimeState.computerHp, computerMaxHp);
      Dom.bestEl.textContent = GameRuntimeState.best;
      Dom.totalTimeEl.textContent = GameUI.formatTime(GameRuntimeState.totalElapsedMs);
      Dom.lastFeedTimeEl.textContent = GameUI.formatTime(GameRuntimeState.lastFeedElapsedMs);
      Dom.bestTimeEl.textContent = GameUI.formatTime(GameRuntimeState.bestTotalMs);
      const now = performance.now();
      const playerSpeedValue = GameUI.isMovementStunned("player", now) ? 0 : GameUI.movementSpeed(GameRuntimeState.playerStock) / (now < GameRuntimeState.playerSlowUntil ? 2 : 1);
      const computerSpeedValue = GameUI.isMovementStunned("computer", now) ? 0 : GameUI.movementSpeed(GameRuntimeState.computerStock) / (now < GameRuntimeState.computerSlowUntil ? 2 : 1);
      const playerSpeed = Math.round(playerSpeedValue * 10) / 10;
      const computerSpeed = Math.round(computerSpeedValue * 10) / 10;
      Dom.playerSpeedEl.textContent = `${playerSpeed}x`;
      Dom.computerSpeedEl.textContent = `${computerSpeed}x`;
      Dom.keyEls.forEach(el => el.classList.toggle("active", Number(el.dataset.dir) === GameRuntimeState.nextDir));
      updateStockHud("player", GameRuntimeState.playerStock, GameRuntimeState.playerAmmo, GameRuntimeState.playerAmmoCharge);
      updateStockHud("computer", GameRuntimeState.computerStock, GameRuntimeState.computerAmmo, GameRuntimeState.computerAmmoCharge);
      updateCooldownHud(now);
    }

    function updateHudThrottled(now = performance.now()) {
      if (now - GameRuntimeState.lastHudFrameAt < GameConfig.hudFrameIntervalMs) return;
      updateHud();
    }

    function recordReplaySnapshotThrottled(now) {
      if (now - GamePresentationState.lastReplayRecordCheckAt < GamePresentationState.replayRecordCheckIntervalMs) return;
      GamePresentationState.lastReplayRecordCheckAt = now;
      GameReplay.recordSnapshot(now);
    }

    function setStatus(text, options = {}) {
      Dom.statusEl.textContent = text;
      if (
        options.toast !== false
        && text
        && GameRuntimeState.running
        && !GameRuntimeState.gameOver
        && !GameReplay.isPlaybackMode()
        && !isPlayerAutoControlActive()
      ) {
        const tone = options.tone
          || (/失敗|不足|冷卻|麻痺|暈眩|中斷/.test(text) ? "warn"
            : /就緒|發動/.test(text) ? "ready"
              : "info");
        showMobileActionToast(text, { tone, duration: options.duration ?? 1750 });
      }
    }

    function setMobileSheetTab(tab = "actions") {
      const tabs = new Set(["actions", "resources", "settings", "report"]);
      const nextTab = tabs.has(tab) ? tab : "actions";
      const sheet = Dom.mobileSheetTabs?.parentElement;
      if (sheet) sheet.dataset.mobileTab = nextTab;
      Dom.mobileSheetTabButtons.forEach(button => {
        const selected = button.dataset.mobileSheetTab === nextTab;
        button.classList.toggle("is-active", selected);
        button.setAttribute("aria-selected", selected ? "true" : "false");
        button.tabIndex = selected ? 0 : -1;
      });
    }

    function autoBattleSpeedLabel(value) {
      return `x${Number(value).toString()}`;
    }

    function renderAutoSpeedMenu() {
      Dom.autoSpeedMenu.innerHTML = GameConfig.autoBattleSpeeds.map(speed => `
        <button class="${speed === GameRuntimeState.computerBattleSpeed ? "is-selected" : ""}" type="button" data-auto-speed="${speed}">${autoBattleSpeedLabel(speed)}</button>
      `).join("");
    }

    function setAutoSpeedMenuOpen(open) {
      Dom.autoSpeedMenu.hidden = !open;
      Dom.autoBattleSpeedSelect.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) renderAutoSpeedMenu();
    }

    function replaySpeedOptions() {
      return [...GameReplay.playbackSpeeds].sort((a, b) => b - a);
    }

    function replaySpeedLabel(value) {
      return `x${Number(value).toString()}`;
    }

    function renderReplaySpeedMenu() {
      const playback = GameReplay.playback;
      const selectedSpeed = playback?.speed ?? 1;
      Dom.replaySpeedMenu.innerHTML = replaySpeedOptions().map(speed => `
        <button class="${speed === selectedSpeed ? "is-selected" : ""}" type="button" data-replay-speed="${speed}">${replaySpeedLabel(speed)}</button>
      `).join("");
    }

    function setReplaySpeedMenuOpen(open) {
      Dom.replaySpeedMenu.hidden = !open;
      Dom.replaySpeedSelect.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) renderReplaySpeedMenu();
    }

    function setComputerBattleSpeed(value, persist = true) {
      GameRuntimeState.computerBattleSpeed = normalizeAutoBattleSpeed(value);
      Dom.autoBattleSpeedSelect.textContent = autoBattleSpeedLabel(GameRuntimeState.computerBattleSpeed);
      Dom.autoBattleSpeedSelect.dataset.value = String(GameRuntimeState.computerBattleSpeed);
      Dom.autoBattleSpeedSelect.setAttribute("aria-valuenow", String(GameRuntimeState.computerBattleSpeed));
      Dom.autoBattleSpeedSelect.setAttribute("aria-valuetext", autoBattleSpeedLabel(GameRuntimeState.computerBattleSpeed));
      renderAutoSpeedMenu();
      if (persist) {
        GameStorage.set("hexSnakeAutoBattleSpeed", String(GameRuntimeState.computerBattleSpeed));
      }
    }

    function resetAutoBattleStepTimers() {
      GameRuntimeState.lastPlayerStep = performance.now();
      GameRuntimeState.lastComputerStep = GameRuntimeState.lastPlayerStep;
      GameRuntimeState.lastTimerFrame = GameRuntimeState.lastPlayerStep;
    }

    function isPlayerAutoControlActive() {
      return (GameRuntimeState.computerBattleMode && !GameRuntimeState.computerBattleManualOverride) || GameRuntimeState.playerAutoMode;
    }

    function isRelayModeAvailable() {
      return GameRuntimeState.computerBattleMode ? !GameRuntimeState.computerBattleManualOverride : GameRuntimeState.playerAutoMode;
    }


export {
  attackResourceCostUnits,
  autoBattleSpeedLabel,
  autoStartGame,
  beginStartLogoCountdown,
  buildResultShareData,
  canRestartAfterGameOver,
  clearMobileActionToast,
  cooldownTimerText,
  copyCurrentResult,
  copyCurrentResultFromControl,
  createMatchHighlights,
  createStartingSnake,
  currentDifficultyLabel,
  currentModeLabel,
  emptyOwnerHighlights,
  ensureMatchHighlights,
  finalizeMatchHighlights,
  formatHighlightNumber,
  hexPath,
  isPlayerAutoControlActive,
  isRelayModeAvailable,
  matchHistoryTabForEntry,
  nearestInsideCell,
  nextAttackId,
  openGameOverCharacterSelect,
  openMatchHistoryFromEntry,
  ownerHighlights,
  ownerLabel,
  placeFoods,
  profileLabel,
  publicDamageEvent,
  publicOwnerHighlights,
  queueNextSkillTrainingResourceRefill,
  randomFoodTypeIdsForCharacter,
  recordDamageEvent,
  recordReplaySnapshotThrottled,
  recordSkillCast,
  recordSkillHit,
  refillSkillTrainingResources,
  renderAutoSpeedMenu,
  renderReplaySpeedMenu,
  replaySpeedLabel,
  replaySpeedOptions,
  resetAutoBattleStepTimers,
  resetGame,
  resize,
  resourceEfficiency,
  resultCopyText,
  resultHighlightItems,
  resultHighlightLines,
  returnToStartScreen,
  roundAxial,
  setAutoSpeedMenuOpen,
  setComputerBattleSpeed,
  setMobileSheetTab,
  setReplaySpeedMenuOpen,
  setResultHighlights,
  setStatus,
  shareCurrentResult,
  showMobileActionToast,
  skillCountTotal,
  skipLogoTransition,
  startDailyChallenge,
  startGame,
  startSkillTraining,
  startSpectatorLeague,
  updateCooldownHud,
  updateCooldownIndicator,
  updateHealthBar,
  updateHud,
  updateHudThrottled,
  updateSkillPrepVisibility,
  updateSkillTrainingResourceRefill,
  updateStockHud
};
