import { attackHitStunChances, attackStats, attackVisualType, bandDistanceFromTotalWidth, bandShapeFromTotalWidth, boardLineThrough, cellsNearCells, characterForVisualType, circleDamageMultiplier, damageSnake, directionFromSourceToTarget, directionScreenAngle, directionalAttackTarget, launchAttack, lineBandDamageMultiplier, lobsterFistPath, nextWrappedCell, ownerDirection, pointAlongPath, setDirection, turnDistance } from "./game/combat-rules.js";
import { Dom, GameAI, GameAbout, GameAudio, GameConfig, GamePlatform, GamePresentationState, GameRender, GameRenderGame, GameReplay, GameRuntimeState, GameStats, GameStorage, GameUI, keyLabel, normalizeKey } from "./game/context.js";
import { autoStartGame, beginStartLogoCountdown, canRestartAfterGameOver, clearMobileActionToast, copyCurrentResultFromControl, createStartingSnake, hexPath, isPlayerAutoControlActive, isRelayModeAvailable, openGameOverCharacterSelect, openMatchHistoryFromEntry, renderReplaySpeedMenu, replaySpeedOptions, resetAutoBattleStepTimers, resetGame, resize, returnToStartScreen, setAutoSpeedMenuOpen, setComputerBattleSpeed, setMobileSheetTab, setReplaySpeedMenuOpen, setStatus, shareCurrentResult, showMobileActionToast, skipLogoTransition, startDailyChallenge, startGame, startSkillTraining, startSpectatorLeague, updateHud } from "./game/match-hud.js";
import { canOwnerTurn, clearRelayRestartTimer, handleLocalNetworkChoiceChanged, hexDistance, isNetworkRoomActive, isOwnerDamageImmune, networkAdapter, networkOwnerIsLocal, networkRoleReveal, refreshNetworkLobbyPresentation, sandwormUndergroundAlpha, sendNetworkLobbyState, setNetworkRoleReveal, setRelayMode, toggleNetworkReadyFromStartButton, updateAutoBattleControls } from "./game/network-session.js";
import { beginSettingsPageSwipe, cancelSettingsPageSwipe, finishSettingsPageSwipe, handlePlatformBackButton, isSettingsInteractiveTarget, moveSettingsPageSwipe, setGmOpen, setNetworkOpen, setSettingsOpen, suppressSettingsPageClickAfterDrag, toggleNetworkSettings, toggleSettings } from "./game/panels-shell.js";
import { applyGmSettingsChanged, applyKeybinds, applyLateGameModePreset, applyMidGameModePreset, applySelectedControlProfile, applyUltimateModePreset, axialToPixel, buildCells, clampInitialBombs, clampInitialEnergy, clampInitialStock, commitPendingDirectionKeybind, deleteSelectedControlProfile, flashAttackButton, keyOf, loadSavedCharacterChoices, loadSavedGmSettings, refreshGmPreview, releaseAttackButtonHighlight, renderControlProfiles, resetGmParameters, saveCharacterChoices, saveCurrentControlProfile, saveGmSettings, saveKeybinds, saveSelectedControlProfileId, selectedControlProfile, setAttackButtonHighlight, setComputerDifficulty, setControlProfileStatus, setFoodCount, setGmMode, setGridSize, setHapticsEnabled, setInitialBombs, setInitialEnergy, setInitialLength, setInitialSpeed, setInitialStock, setLeftHandMode, setLowPowerPreference, setPendingDirectionKeybind, setPerfStatsVisible, setSelectedControlProfileId, setSettingsLocked, stableVariantIndex, syncCharacterInputs, syncHapticsMode, syncLowPowerMode, triggerTouchFeedback, updateAttackButtons, updateGmPresetHighlight, updatePerfOverlay, updateSettingsActionMode } from "./game/settings-profiles.js";
import { beginBoardAttackPointer, boardCellFromPointer, cancelBoardAttackPointer, cancelControlPadAttackPointer, clearKeyboardAimKeyLocks, clearModuleHold, clearMoveStickHoldTimer, engageMoveStick, finishBoardAttackPointer, finishControlPadAttackPointer, handleKeyboardAimKeyDown, handleKeyboardAimKeyUp, launchDirectPlayerAttack, launchKeyboardPlayerAttack, loop, moveBoardAttackPointer, moveControlPadAttackPointer, moveStick, openSettingsPage, opponentHeadTarget, pointerNearMoveCenter, previewDirectAttack, releaseMoveStick, remindKeyboardAttackTarget, surrenderGame, togglePause } from "./game/simulation-input.js";

    const HexSnakeGame = Object.freeze({
      attackHitStunChances,
      attackStats,
      attackVisualType,
      axialToPixel,
      bandDistanceFromTotalWidth,
      bandShapeFromTotalWidth,
      boardLineThrough,
      bootstrapGame,
      buildCells,
      canOwnerTurn,
      cellsNearCells,
      characterForVisualType,
      circleDamageMultiplier,
      clearRelayRestartTimer,
      clampInitialBombs,
      clampInitialEnergy,
      clampInitialStock,
      createStartingSnake,
      damageSnake,
      directionFromSourceToTarget,
      directionScreenAngle,
      flashAttackButton,
      hexDistance,
      hexPath,
      isPlayerAutoControlActive,
      isOwnerDamageImmune,
      keyOf,
      launchAttack,
      lineBandDamageMultiplier,
      loadGameShell,
      loadSavedCharacterChoices,
      lobsterFistPath,
      nextWrappedCell,
      opponentHeadTarget,
      ownerDirection,
      pointAlongPath,
      returnToStartScreen,
      resize,
      sandwormUndergroundAlpha,
      saveCharacterChoices,
      setGmOpen,
      setSettingsLocked,
      setSettingsOpen,
      setStatus,
      stableVariantIndex,
      syncCharacterInputs,
      turnDistance,
      updateAutoBattleControls,
      updatePerfOverlay,
      updateHud,
      updateSettingsActionMode
    });

    let gameShellLoaded = false;
    let gameBootstrapPromise = null;
    const gameBootstrapContract = Object.freeze({
      mode: "game",
      entry: "src/game.js",
      bootstrapsGameplay: true
    });

    function loadGameShell() {
      if (gameShellLoaded) return HexSnakeGame;
      gameShellLoaded = true;

    document.addEventListener("pointerdown", GameAudio.unlock, { once: true, passive: true });
    document.addEventListener("keydown", GameAudio.unlock, { once: true });

    Dom.settingsToggle.addEventListener("click", toggleSettings);
    Dom.networkToggle.addEventListener("click", toggleNetworkSettings);
    (navigator.connection || navigator.mozConnection || navigator.webkitConnection)
      ?.addEventListener?.("change", () => updateSettingsActionMode());
    Dom.settingsCloseButton.addEventListener("click", () => setSettingsOpen(false));
    Dom.gmCloseButton.addEventListener("click", () => setGmOpen(false));
    Dom.networkCloseButton.addEventListener("click", () => setNetworkOpen(false));
    Dom.networkRevealRolesInput?.addEventListener("change", () => {
      if (!isNetworkRoomActive()) {
        setNetworkRoleReveal(Boolean(Dom.networkRevealRolesInput.checked));
        return;
      }
      if (!networkAdapter()?.isHost?.() || GameRuntimeState.running || GamePresentationState.startLogoCountdownPending) {
        Dom.networkRevealRolesInput.checked = networkRoleReveal;
        return;
      }
      setNetworkRoleReveal(Boolean(Dom.networkRevealRolesInput.checked));
      sendNetworkLobbyState();
      refreshNetworkLobbyPresentation();
    });
    Dom.settingsPageButtons.forEach(button => {
      button.addEventListener("click", () => openSettingsPage(button.dataset.settingsPageButton));
    });

    Dom.settingsToggle.addEventListener("pointerdown", event => {
      event.stopPropagation();
    });

    Dom.networkToggle.addEventListener("pointerdown", event => {
      event.stopPropagation();
    });

    Dom.settingsContent.addEventListener("pointerdown", event => {
      if (event.target === Dom.settingsContent) {
        setSettingsOpen(false);
        return;
      }
      if (isSettingsInteractiveTarget(event.target)) return;
      beginSettingsPageSwipe(event, "settings");
    }, { capture: true });
    Dom.settingsContent.addEventListener("pointermove", moveSettingsPageSwipe, { capture: true, passive: false });
    Dom.settingsContent.addEventListener("pointerup", finishSettingsPageSwipe, { capture: true });
    Dom.settingsContent.addEventListener("pointercancel", cancelSettingsPageSwipe, { capture: true });
    Dom.settingsContent.addEventListener("click", suppressSettingsPageClickAfterDrag, { capture: true });

    Dom.gmContent.addEventListener("pointerdown", event => {
      if (event.target === Dom.gmContent) {
        setGmOpen(false);
        return;
      }
      if (isSettingsInteractiveTarget(event.target)) return;
      beginSettingsPageSwipe(event, "gm");
    }, { capture: true });
    Dom.gmContent.addEventListener("pointermove", moveSettingsPageSwipe, { capture: true, passive: false });
    Dom.gmContent.addEventListener("pointerup", finishSettingsPageSwipe, { capture: true });
    Dom.gmContent.addEventListener("pointercancel", cancelSettingsPageSwipe, { capture: true });
    Dom.gmContent.addEventListener("click", suppressSettingsPageClickAfterDrag, { capture: true });

    Dom.networkContent.addEventListener("pointerdown", event => {
      if (event.target === Dom.networkContent) {
        setNetworkOpen(false);
        return;
      }
      event.stopPropagation();
    });

    Dom.characterStage.addEventListener("pointerdown", event => {
      if (GameReplay.isPlaybackMode()) return;
      const module = event.target.closest('[data-module="player"]');
      if (!module) return;
      event.preventDefault();
    });

    Dom.characterStage.addEventListener("pointerup", clearModuleHold);
    Dom.characterStage.addEventListener("pointercancel", clearModuleHold);
    Dom.characterStage.addEventListener("pointerleave", clearModuleHold);

    Dom.winnerPortrait.addEventListener("pointerdown", event => {
      const swipeZone = event.target.closest("[data-portrait-swipe-owner]");
      if (swipeZone && (event.target.closest("[data-portrait-select]") || event.target.closest(".intro-avatar-gate"))) {
        GamePresentationState.portraitSwipeStartX = event.clientX;
        GamePresentationState.portraitSwipeStartY = event.clientY;
        GamePresentationState.portraitSwipeOwner = swipeZone.dataset.portraitSwipeOwner === "computer" ? "computer" : "player";
        GamePresentationState.portraitIntroDidSwipe = false;
        return;
      }
      if (event.target.closest(".portrait-copy") && event.target.closest("[data-portrait-select]")) {
        GamePresentationState.portraitInfoSwipeStartX = event.clientX;
        GamePresentationState.portraitInfoSwipeStartY = event.clientY;
        GamePresentationState.portraitIntroDidSwipe = false;
      }
    });

    Dom.winnerPortrait.addEventListener("click", event => {
      if (GamePresentationState.portraitIntroDidSwipe) {
        GamePresentationState.portraitIntroDidSwipe = false;
        return;
      }
      const portraitShift = event.target.closest("[data-portrait-shift][data-portrait-owner]");
      if (portraitShift) {
        if (!networkOwnerIsLocal(portraitShift.dataset.portraitOwner)) return;
        GameUI.applyPortraitCharacter(portraitShift.dataset.portraitOwner, Number(portraitShift.dataset.portraitShift));
        return;
      }
      const resultPortrait = event.target.closest("[data-result-owner]");
      if (resultPortrait) {
        openGameOverCharacterSelect(resultPortrait.dataset.resultOwner);
        return;
      }
      const fullPortrait = event.target.closest("[data-full-portrait]");
      if (fullPortrait) {
        const owner = fullPortrait.dataset.fullPortrait === "computer" ? "computer" : "player";
        if (!networkOwnerIsLocal(owner)) return;
        if (owner !== GamePresentationState.selectedPortraitOwner) {
          GameUI.selectPortraitOwner(owner);
          return;
        }
        GameUI.openPortraitLightbox(owner);
        return;
      }
      const portraitOption = event.target.closest("[data-portrait-owner]");
      if (portraitOption) {
        if (!networkOwnerIsLocal(portraitOption.dataset.portraitOwner)) return;
        GameUI.selectPortraitOwner(portraitOption.dataset.portraitOwner === "computer" ? "computer" : "player");
        return;
      }
      const introButton = event.target.closest("[data-open-intro]");
      if (!introButton) return;
      if (!networkOwnerIsLocal(introButton.dataset.openIntro === "computer" ? "computer" : "player")) return;
      GamePresentationState.selectedPortraitOwner = introButton.dataset.openIntro === "computer" ? "computer" : "player";
      Dom.overlayTitle.textContent = "角色選擇";
      Dom.overlayText.textContent = "點擊 P1 或 P2 立繪選擇要調整的角色，使用左右箭頭切換。";
      Dom.startButton.textContent = "開始";
      GameUI.renderIntroPortraits(true);
    });

    Dom.winnerPortrait.addEventListener("pointerup", event => {
      if (GamePresentationState.portraitSwipeStartX !== null) {
        const deltaX = event.clientX - GamePresentationState.portraitSwipeStartX;
        const deltaY = event.clientY - GamePresentationState.portraitSwipeStartY;
        const owner = GamePresentationState.portraitSwipeOwner;
        GamePresentationState.portraitSwipeStartX = null;
        GamePresentationState.portraitSwipeStartY = null;
        GamePresentationState.portraitSwipeOwner = null;
        if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) >= 42) {
          GamePresentationState.portraitIntroDidSwipe = true;
          setTimeout(() => {
            GamePresentationState.portraitIntroDidSwipe = false;
          }, 160);
          GameUI.shiftPortraitVariantMode(deltaY < 0 ? -1 : 1);
          return;
        }
        if (Math.abs(deltaX) < 42) return;
        GamePresentationState.portraitIntroDidSwipe = true;
        setTimeout(() => {
          GamePresentationState.portraitIntroDidSwipe = false;
        }, 160);
        if (!networkOwnerIsLocal(owner)) return;
        GameUI.applyPortraitCharacter(owner, deltaX < 0 ? 1 : -1);
        return;
      }
      if (GamePresentationState.portraitInfoSwipeStartX !== null) {
        const deltaX = event.clientX - GamePresentationState.portraitInfoSwipeStartX;
        const deltaY = event.clientY - GamePresentationState.portraitInfoSwipeStartY;
        GamePresentationState.portraitInfoSwipeStartX = null;
        GamePresentationState.portraitInfoSwipeStartY = null;
        if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) >= 42) {
          GamePresentationState.portraitIntroDidSwipe = true;
          setTimeout(() => {
            GamePresentationState.portraitIntroDidSwipe = false;
          }, 160);
          GameUI.shiftPortraitVariantMode(deltaY < 0 ? -1 : 1);
          return;
        }
        if (Math.abs(deltaX) < 42) return;
        GamePresentationState.portraitIntroDidSwipe = true;
        setTimeout(() => {
          GamePresentationState.portraitIntroDidSwipe = false;
        }, 160);
        if (!networkOwnerIsLocal(GamePresentationState.selectedPortraitOwner)) return;
        GameUI.applyPortraitCharacter(GamePresentationState.selectedPortraitOwner, deltaX < 0 ? 1 : -1);
      }
    });

    Dom.winnerPortrait.addEventListener("pointercancel", () => {
      GamePresentationState.portraitSwipeStartX = null;
      GamePresentationState.portraitSwipeStartY = null;
      GamePresentationState.portraitSwipeOwner = null;
      GamePresentationState.portraitInfoSwipeStartX = null;
      GamePresentationState.portraitInfoSwipeStartY = null;
    });

    Dom.portraitLightboxClose.addEventListener("click", GameUI.closePortraitLightbox);

    Dom.portraitLightboxShiftButtons.forEach(button => {
      button.addEventListener("click", event => {
        event.stopPropagation();
        GameUI.shiftPortraitLightbox(Number(button.dataset.portraitLightboxShift));
      });
    });

    Dom.portraitLightboxVariantButtons.forEach(button => {
      button.addEventListener("click", event => {
        event.stopPropagation();
        GameUI.shiftPortraitVariantMode(button.dataset.portraitLightboxDirection === "up" ? -1 : 1);
      });
    });

    Dom.portraitLightbox.addEventListener("pointerdown", event => {
      if (event.target.closest("button")) return;
      GamePresentationState.portraitSwipeStartX = event.clientX;
      GamePresentationState.portraitSwipeStartY = event.clientY;
      GamePresentationState.portraitLightboxDidSwipe = false;
    });

    Dom.portraitLightbox.addEventListener("pointerup", event => {
      if (GamePresentationState.portraitSwipeStartX === null) return;
      const deltaX = event.clientX - GamePresentationState.portraitSwipeStartX;
      const deltaY = event.clientY - GamePresentationState.portraitSwipeStartY;
      GamePresentationState.portraitSwipeStartX = null;
      GamePresentationState.portraitSwipeStartY = null;
      if (Math.abs(deltaY) > Math.abs(deltaX) && Math.abs(deltaY) >= 42) {
        GamePresentationState.portraitLightboxDidSwipe = true;
        GameUI.shiftPortraitVariantMode(deltaY < 0 ? -1 : 1);
        return;
      }
      if (Math.abs(deltaX) < 42) return;
      GamePresentationState.portraitLightboxDidSwipe = true;
      GameUI.shiftPortraitLightbox(deltaX < 0 ? 1 : -1);
    });

    Dom.portraitLightbox.addEventListener("pointercancel", () => {
      GamePresentationState.portraitSwipeStartX = null;
      GamePresentationState.portraitSwipeStartY = null;
    });

    Dom.portraitLightbox.addEventListener("click", event => {
      if (GamePresentationState.portraitLightboxDidSwipe) {
        GamePresentationState.portraitLightboxDidSwipe = false;
        return;
      }
      if (event.target === Dom.portraitLightbox) GameUI.closePortraitLightbox();
    });

    Dom.gridSizeInput.addEventListener("change", () => {
      if (GameRuntimeState.running) return;
      setGridSize(Dom.gridSizeInput.value);
      applyGmSettingsChanged();
      cancelAnimationFrame(GameRuntimeState.rafId);
      resetGame();
      resize();
      Dom.overlayTitle.textContent = "棋盤已更新";
      Dom.overlayText.textContent = `棋盤半徑已設為 ${GameRuntimeState.gridSize}。開始後設定會鎖定到下一局。`;
      Dom.startButton.textContent = "開始";
      GameUI.renderIntroPortraits(true);
      Dom.overlay.classList.add("show");
    });

    Dom.foodCountInput.addEventListener("change", () => {
      if (GameRuntimeState.running) return;
      setFoodCount(Dom.foodCountInput.value);
      applyGmSettingsChanged();
      resetGame();
      resize();
      Dom.overlayTitle.textContent = "食物數量已更新";
      Dom.overlayText.textContent = `場上會維持 ${GameRuntimeState.foodCount} 個蛋白、脂肪、纖維、碳水隨機食物。`;
      Dom.startButton.textContent = "開始";
      GameUI.renderIntroPortraits(true);
      Dom.overlay.classList.add("show");
    });

    Dom.computerDifficultyInput.addEventListener("change", () => {
      if (GameRuntimeState.running) return;
      setComputerDifficulty(Dom.computerDifficultyInput.value);
      saveGmSettings();
      resetGame();
      resize();
      Dom.overlayTitle.textContent = "難度已更新";
      Dom.overlayText.textContent = `電腦難度設為 ${Dom.computerDifficultyInput.selectedOptions[0].textContent}。`;
      Dom.startButton.textContent = "開始";
      GameUI.renderIntroPortraits(true);
      Dom.overlay.classList.add("show");
    });

    Dom.initialSpeedInput.addEventListener("change", () => {
      if (GameRuntimeState.running) return;
      setInitialSpeed(Dom.initialSpeedInput.value);
      applyGmSettingsChanged();
      resetGame();
      resize();
      Dom.overlayTitle.textContent = "初始速度已更新";
      Dom.overlayText.textContent = `初始速度已設為 ${GameRuntimeState.initialSpeed}x。`;
      Dom.startButton.textContent = "開始";
      GameUI.renderIntroPortraits(true);
      Dom.overlay.classList.add("show");
    });

    Dom.initialLengthInput.addEventListener("change", () => {
      if (GameRuntimeState.running) return;
      setInitialLength(Dom.initialLengthInput.value);
      applyGmSettingsChanged();
      resetGame();
      resize();
    });

    Dom.initialEnergyInput.addEventListener("change", () => {
      if (GameRuntimeState.running) return;
      setInitialEnergy(Dom.initialEnergyInput.value);
      applyGmSettingsChanged();
      resetGame();
      resize();
    });

    Dom.initialBombsInput.addEventListener("change", () => {
      if (GameRuntimeState.running) return;
      setInitialBombs(Dom.initialBombsInput.value);
      applyGmSettingsChanged();
      resetGame();
      resize();
    });

    Dom.initialStockInputs.forEach(input => {
      input.addEventListener("change", () => {
        if (GameRuntimeState.running) return;
        setInitialStock(input.dataset.initialStock, input.value);
        applyGmSettingsChanged();
        resetGame();
        resize();
      });
    });

    [Dom.playerCharacterInput, Dom.computerCharacterInput].forEach(input => {
      input.addEventListener("change", () => {
        if (GameRuntimeState.running) return;
        const changedOwner = input === Dom.computerCharacterInput ? "computer" : "player";
        if (!networkOwnerIsLocal(changedOwner)) {
          syncCharacterInputs();
          refreshNetworkLobbyPresentation();
          return;
        }
        GameRuntimeState.playerCharacterChoice = GameUI.isSelectableCharacterChoiceId(Dom.playerCharacterInput.value) ? Dom.playerCharacterInput.value : GameConfig.defaultSettings.playerCharacterId;
        GameRuntimeState.computerCharacterChoice = GameUI.isSelectableCharacterChoiceId(Dom.computerCharacterInput.value) ? Dom.computerCharacterInput.value : GameConfig.defaultSettings.computerCharacterId;
        if (GameUI.hasCharacterId(GameRuntimeState.playerCharacterChoice)) GameRuntimeState.playerCharacterId = GameRuntimeState.playerCharacterChoice;
        if (GameUI.hasCharacterId(GameRuntimeState.computerCharacterChoice)) GameRuntimeState.computerCharacterId = GameRuntimeState.computerCharacterChoice;
        syncCharacterInputs();
        saveCharacterChoices();
        GameUI.preloadPortraitsFor("player");
        GameUI.preloadPortraitsFor("computer");
        GameUI.buildCharacterStage();
        resetGame();
        resize();
        Dom.overlayTitle.textContent = "角色已更新";
        Dom.overlayText.textContent = `P1 選擇 ${GameUI.selectedCharacterFor("player")?.name || "隨機選擇"}，P2 選擇 ${GameUI.selectedCharacterFor("computer")?.name || "隨機選擇"}。`;
        Dom.startButton.textContent = "開始";
        GameUI.renderIntroPortraits(true);
        Dom.overlay.classList.add("show");
        const selectedId = changedOwner === "computer" ? GameRuntimeState.computerCharacterChoice : GameRuntimeState.playerCharacterChoice;
        const selectedCharacter = GameUI.characterForId(selectedId);
        if (selectedCharacter) {
          GameAudio.playCharacter(changedOwner, "select", { character: selectedCharacter, unlock: true });
        }
        handleLocalNetworkChoiceChanged(changedOwner);
      });
    });

    Dom.resetBestTimeButton.addEventListener("click", () => {
      GameRuntimeState.bestTotalMs = 0;
      GameStorage.set("hexSnakeBestTotalMs", "0");
      updateHud();
    });

    Dom.realModeButton.addEventListener("click", () => {
      if (GameRuntimeState.running || isNetworkRoomActive()) return;
      setGmMode(true);
      resetGmParameters();
      applyGmSettingsChanged({ presetMode: "real" });
      refreshGmPreview();
    });

    Dom.midGameModeButton.addEventListener("click", () => {
      if (GameRuntimeState.running || isNetworkRoomActive()) return;
      applyMidGameModePreset();
      applyGmSettingsChanged({ presetMode: "mid" });
      refreshGmPreview();
    });

    Dom.ultimateModeButton.addEventListener("click", () => {
      if (GameRuntimeState.running || isNetworkRoomActive()) return;
      applyUltimateModePreset();
      applyGmSettingsChanged({ presetMode: "battle" });
      refreshGmPreview();
    });

    Dom.lateGameModeButton.addEventListener("click", () => {
      if (GameRuntimeState.running || isNetworkRoomActive()) return;
      applyLateGameModePreset();
      applyGmSettingsChanged({ presetMode: "late" });
      refreshGmPreview();
    });

    Dom.resetSettingsButton.addEventListener("click", () => {
      if (GameRuntimeState.running || isNetworkRoomActive()) return;
      setComputerDifficulty(GameConfig.defaultSettings.computerDifficulty);
      setGmMode(GameConfig.defaultSettings.gmMode);
      resetGmParameters();
      applyGmSettingsChanged({ presetMode: "real" });
      GameRuntimeState.playerCharacterId = GameConfig.defaultSettings.playerCharacterId;
      GameRuntimeState.computerCharacterId = GameConfig.defaultSettings.computerCharacterId;
      GameRuntimeState.playerCharacterChoice = GameRuntimeState.playerCharacterId;
      GameRuntimeState.computerCharacterChoice = GameRuntimeState.computerCharacterId;
      syncCharacterInputs();
      saveCharacterChoices();
      GameRuntimeState.keybinds = structuredClone(GameConfig.defaultKeybinds);
      saveKeybinds();
      applyKeybinds();
      setLeftHandMode(false);
      renderControlProfiles();
      GameAudio.setMuted(false);
      GamePlatform.display.clearLowPowerModePreference();
      syncLowPowerMode();
      setPerfStatsVisible(false);
      resetGame();
      resize();
      Dom.overlayTitle.textContent = "已回到預設值";
      Dom.overlayText.textContent = "一般設定已恢復預設，GM 設定維持不變。";
      Dom.startButton.textContent = "開始";
      GameUI.renderIntroPortraits(true);
      Dom.overlay.classList.add("show");
    });

    function defaultPlayerAttackTarget() {
      return GameRuntimeState.targetCell || GameRuntimeState.computerSnake[0] || GameRuntimeState.snake[0];
    }

    function attackButtonPointerTarget(profile) {
      if (profile === "big" && GameAI.bigAttackUsesDrawnDirection(GameUI.characterFor("player").id)) {
        return directionalAttackTarget(ownerDirection("player"));
      }
      return defaultPlayerAttackTarget();
    }

    function attackButtonPointerOptions(profile) {
      if (profile === "big" && GameAI.bigAttackUsesDrawnDirection(GameUI.characterFor("player").id)) {
        return { aimDirection: ownerDirection("player"), aimOrigin: GameRuntimeState.snake[0] };
      }
      return {};
    }

    let attackButtonGesture = null;

    function clearAttackButtonGestureVisuals() {
      if (attackButtonGesture?.button) {
        attackButtonGesture.button.classList.remove("is-cancelling");
      }
      attackButtonGesture = null;
    }

    function handleAttackButtonDown(event, profile) {
      event.preventDefault();
      event.stopPropagation();
      if (GameUI.isLogoTransitionActive()) return;
      GameRuntimeState.attackButtonPointerId = event.pointerId;
      const rect = event.currentTarget.getBoundingClientRect();
      attackButtonGesture = {
        pointerId: event.pointerId,
        profile,
        button: event.currentTarget,
        centerX: rect.left + rect.width / 2,
        centerY: rect.top + rect.height / 2,
        cancelled: false
      };
      setAttackButtonHighlight(profile);
      triggerTouchFeedback(event, profile === "big" ? 12 : 8);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch (error) {
        // Pointer capture keeps the visual press state paired with release/cancel.
      }
      previewDirectAttack(profile);
    }

    function handleAttackButtonMove(event) {
      if (!attackButtonGesture || event.pointerId !== attackButtonGesture.pointerId) return;
      const dist = Math.hypot(event.clientX - attackButtonGesture.centerX, event.clientY - attackButtonGesture.centerY);
      const shouldCancel = dist > 68;
      if (shouldCancel !== attackButtonGesture.cancelled) {
        attackButtonGesture.cancelled = shouldCancel;
        attackButtonGesture.button?.classList.toggle("is-cancelling", shouldCancel);
        if (shouldCancel) {
          triggerTouchFeedback(event, 6);
          showMobileActionToast("放開取消施放", { tone: "cancel", duration: 0 });
        } else {
          clearMobileActionToast();
        }
      }
    }

    function handleAttackButtonUp(event, profile) {
      event.preventDefault();
      event.stopPropagation();
      if (GameUI.isLogoTransitionActive()) return;
      if (GameRuntimeState.attackButtonPointerId !== null && event.pointerId !== GameRuntimeState.attackButtonPointerId) return;
      const wasCancelled = Boolean(attackButtonGesture?.cancelled);
      GameRuntimeState.attackButtonPointerId = null;
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      clearAttackButtonGestureVisuals();
      releaseAttackButtonHighlight();
      if (wasCancelled) {
        GameRuntimeState.targetActive = false;
        GameRender.requestPreviewDraw();
        showMobileActionToast("已取消施放", { tone: "info", duration: 900 });
        return;
      }
      triggerTouchFeedback(event, 5);
      launchDirectPlayerAttack(profile);
    }

    function handleAttackButtonCancel(event) {
      if (GameRuntimeState.attackButtonPointerId !== null && event.pointerId !== GameRuntimeState.attackButtonPointerId) return;
      GameRuntimeState.attackButtonPointerId = null;
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      clearAttackButtonGestureVisuals();
      clearMobileActionToast();
      GameRuntimeState.targetActive = false;
      setAttackButtonHighlight(null);
    }

    function handleKeyboardAimButtonDown(event, profile) {
      event.preventDefault();
      event.stopPropagation();
      if (GameUI.isLogoTransitionActive()) return;
      GameRuntimeState.attackButtonPointerId = event.pointerId;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch (error) {
        // Pointer capture keeps the visual press state paired with release/cancel.
      }
      handleKeyboardAimKeyDown(event, profile, `button-${profile}`);
    }

    function handleKeyboardAimButtonUp(event, profile) {
      event.preventDefault();
      event.stopPropagation();
      if (GameRuntimeState.attackButtonPointerId !== null && event.pointerId !== GameRuntimeState.attackButtonPointerId) return;
      GameRuntimeState.attackButtonPointerId = null;
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      handleKeyboardAimKeyUp(event, `button-${profile}`);
    }

    function handleKeyboardAimButtonCancel(event) {
      if (GameRuntimeState.attackButtonPointerId !== null && event.pointerId !== GameRuntimeState.attackButtonPointerId) return;
      GameRuntimeState.attackButtonPointerId = null;
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      clearKeyboardAimKeyLocks();
    }

    Dom.smallAttackButton.addEventListener("pointerdown", event => handleAttackButtonDown(event, "small"));
    Dom.bigAttackButton.addEventListener("pointerdown", event => handleAttackButtonDown(event, "big"));
    Dom.smallAttackButton.addEventListener("pointermove", handleAttackButtonMove);
    Dom.bigAttackButton.addEventListener("pointermove", handleAttackButtonMove);
    Dom.keyboardSmallAimButton.addEventListener("pointerdown", event => handleKeyboardAimButtonDown(event, "small"));
    Dom.keyboardBigAimButton.addEventListener("pointerdown", event => handleKeyboardAimButtonDown(event, "big"));
    Dom.smallAttackButton.addEventListener("pointerup", event => handleAttackButtonUp(event, "small"));
    Dom.bigAttackButton.addEventListener("pointerup", event => handleAttackButtonUp(event, "big"));
    Dom.keyboardSmallAimButton.addEventListener("pointerup", event => handleKeyboardAimButtonUp(event, "small"));
    Dom.keyboardBigAimButton.addEventListener("pointerup", event => handleKeyboardAimButtonUp(event, "big"));
    Dom.smallAttackButton.addEventListener("pointercancel", handleAttackButtonCancel);
    Dom.bigAttackButton.addEventListener("pointercancel", handleAttackButtonCancel);
    Dom.keyboardSmallAimButton.addEventListener("pointercancel", handleKeyboardAimButtonCancel);
    Dom.keyboardBigAimButton.addEventListener("pointercancel", handleKeyboardAimButtonCancel);
    Dom.smallAttackButton.addEventListener("click", event => event.preventDefault());
    Dom.bigAttackButton.addEventListener("click", event => event.preventDefault());

    function handleAttackButtonHoverEnter(event, profile) {
      if (event.pointerType !== "mouse") return;
      if (!GameRuntimeState.running || GameRuntimeState.paused || GameRuntimeState.gameOver || GameReplay.isPlaybackMode()) return;
      if (GameRuntimeState.attackPointer || GameRuntimeState.attackButtonPointerId !== null) return;
      previewDirectAttack(profile);
    }

    function handleAttackButtonHoverLeave(event) {
      if (event.pointerType !== "mouse") return;
      if (GameRuntimeState.attackPointer || GameRuntimeState.attackButtonPointerId !== null) return;
      if (GameRuntimeState.targetActive) {
        GameRuntimeState.targetActive = false;
        GameRender.requestPreviewDraw();
      }
    }

    Dom.smallAttackButton.addEventListener("pointerenter", event => handleAttackButtonHoverEnter(event, "small"));
    Dom.bigAttackButton.addEventListener("pointerenter", event => handleAttackButtonHoverEnter(event, "big"));
    Dom.smallAttackButton.addEventListener("pointerleave", handleAttackButtonHoverLeave);
    Dom.bigAttackButton.addEventListener("pointerleave", handleAttackButtonHoverLeave);
    Dom.keyboardSmallAimButton.addEventListener("click", event => event.preventDefault());
    Dom.keyboardBigAimButton.addEventListener("click", event => event.preventDefault());
    Dom.targetModeSmallIndicator.addEventListener("pointerdown", event => remindKeyboardAttackTarget("small", event));
    Dom.targetModeBigIndicator.addEventListener("pointerdown", event => remindKeyboardAttackTarget("big", event));
    Dom.targetModeSmallIndicator.addEventListener("click", event => event.preventDefault());
    Dom.targetModeBigIndicator.addEventListener("click", event => event.preventDefault());
    Dom.controlRow.addEventListener("pointerdown", event => {
      if (Dom.joyZone.contains(event.target)) return;
      if (event.target.closest("#bigAttackButton")) previewDirectAttack("big");
    });
    Dom.leftHandModeInput.addEventListener("change", () => setLeftHandMode(Dom.leftHandModeInput.checked));
    Dom.sfxMuteToggle.addEventListener("change", () => GameAudio.setMuted(Dom.sfxMuteToggle.checked));
    Dom.hapticsToggle?.addEventListener("change", () => setHapticsEnabled(Dom.hapticsToggle.checked));
    Dom.lowPowerModeInput.addEventListener("change", () => setLowPowerPreference(Dom.lowPowerModeInput.checked));
    Dom.perfStatsToggle.addEventListener("change", () => setPerfStatsVisible(Dom.perfStatsToggle.checked));
    Dom.surrenderButton.addEventListener("click", surrenderGame);
    Dom.rulesButton.addEventListener("click", GameUI.openRulesModal);
    Dom.rulesCloseButton.addEventListener("click", GameUI.closeRulesModal);
    Dom.skillTrainingButton.addEventListener("click", startSkillTraining);
    if (Dom.dailyChallengeButton) Dom.dailyChallengeButton.addEventListener("click", startDailyChallenge);
    if (Dom.spectatorLeagueButton) Dom.spectatorLeagueButton.addEventListener("click", startSpectatorLeague);
    Dom.rulesContent.addEventListener("click", event => {
      if (event.target.closest("[data-open-tutorial]")) GameUI.showTutorial(0);
    });
    Dom.rulesContent.addEventListener("keydown", event => {
      const tutorialCard = event.target.closest("[data-open-tutorial]");
      if (!tutorialCard || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      GameUI.showTutorial(0);
    });
    Dom.mobileSheetTabButtons.forEach(button => {
      button.addEventListener("click", () => setMobileSheetTab(button.dataset.mobileSheetTab));
    });
    Dom.matchHistoryEntryButtons.forEach(button => {
      button.addEventListener("click", openMatchHistoryFromEntry);
    });
    Dom.overlayText.addEventListener("click", event => {
      if (!Dom.overlayText.classList.contains("is-copyable-result")) return;
      copyCurrentResultFromControl(event);
    });
    Dom.overlayText.addEventListener("keydown", event => {
      if (!Dom.overlayText.classList.contains("is-copyable-result")) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      copyCurrentResultFromControl(event);
    });
    Dom.controlProfileSelect.addEventListener("change", () => {
      setSelectedControlProfileId(Dom.controlProfileSelect.value);
      saveSelectedControlProfileId();
      const profile = selectedControlProfile();
      if (profile) Dom.controlProfileNameInput.value = profile.name;
      renderControlProfiles();
    });
    Dom.controlProfileNameInput.addEventListener("input", () => setControlProfileStatus(""));
    Dom.controlProfileSaveButton.addEventListener("click", saveCurrentControlProfile);
    Dom.controlProfileApplyButton.addEventListener("click", applySelectedControlProfile);
    Dom.controlProfileDeleteButton.addEventListener("click", deleteSelectedControlProfile);
    Dom.statsClearButton.addEventListener("click", GameStats.clear);
    Dom.matchHistoryShareCopyButton.addEventListener("click", copyCurrentResultFromControl);
    Dom.matchHistorySystemShareButton.addEventListener("click", shareCurrentResult);
    Dom.versionInfoButton.addEventListener("click", GameAbout.openModal);
    Dom.versionModalClose.addEventListener("click", GameAbout.closeModal);
    Dom.versionModal.addEventListener("pointerdown", event => {
      if (event.target === Dom.versionModal) GameAbout.closeModal();
    });
    Dom.versionModal.querySelector(".app-version-dialog").addEventListener("pointerdown", event => event.stopPropagation());
    Dom.replayModalClose.addEventListener("click", GameReplay.closeModal);
    Dom.replayModal.addEventListener("pointerdown", event => {
      if (event.target === Dom.replayModal) GameReplay.closeModal();
    });
    Dom.replayModal.querySelector(".replay-dialog").addEventListener("pointerdown", event => event.stopPropagation());
    Dom.replayModal.addEventListener("click", event => {
      const tabButton = event.target.closest("[data-match-history-tab]");
      const playButton = event.target.closest("[data-replay-play]");
      const favoriteButton = event.target.closest("[data-replay-favorite]");
      const exportButton = event.target.closest("[data-replay-export]");
      const deleteButton = event.target.closest("[data-replay-delete]");
      if (tabButton) {
        GameReplay.setTab(tabButton.dataset.matchHistoryTab);
        return;
      }
      if (playButton) {
        const record = GameReplay.findRecord(playButton.dataset.replayPlay);
        if (record) GameReplay.startPlayback(record);
        return;
      }
      if (favoriteButton) {
        GameReplay.toggleFavorite(favoriteButton.dataset.replayFavorite);
        return;
      }
      if (exportButton) {
        GameReplay.exportRecord(exportButton.dataset.replayExport);
        return;
      }
      if (deleteButton) {
        GameReplay.deleteRecord(deleteButton.dataset.replayDelete, deleteButton.dataset.replaySection);
      }
    });
    Dom.replayImportButton?.addEventListener("click", () => {
      if (!Dom.replayImportInput) return;
      Dom.replayImportInput.value = "";
      Dom.replayImportInput.click();
    });
    Dom.replayImportInput?.addEventListener("change", () => {
      const file = Dom.replayImportInput.files?.[0];
      if (!file) return;
      file.text()
        .then(text => GameReplay.importRecordText(text))
        .catch(() => GameReplay.importRecordText(""));
    });
    Dom.replayPlayButton.addEventListener("click", () => {
      GameReplay.togglePlaybackPaused();
    });
    Dom.replayReverseButton.addEventListener("click", () => {
      GameReplay.reversePlayback();
    });
    Dom.replayPrevButton.addEventListener("click", () => {
      GameReplay.switchPlayback(-1);
    });
    Dom.replayNextButton.addEventListener("click", () => {
      GameReplay.switchPlayback(1);
    });
    Dom.replaySpeedSelect.addEventListener("change", () => {
      GameReplay.setPlaybackSpeed(Dom.replaySpeedSelect.value);
    });
    Dom.replayTimeline.addEventListener("input", () => {
      GameReplay.seekPlayback(Dom.replayTimeline.value);
    });
    Dom.replayExitButton.addEventListener("click", GameReplay.exitPlayback);
    Dom.rulesModal.addEventListener("pointerdown", event => {
      if (event.target === Dom.rulesModal) GameUI.closeRulesModal();
    });
    Dom.rulesModal.querySelector(".rules-dialog").addEventListener("pointerdown", event => event.stopPropagation());

    Dom.keybindInputs.forEach(input => {
      input.addEventListener("keydown", event => {
        event.preventDefault();
        const value = event.key === " " ? " " : event.key;
        input.value = keyLabel(normalizeKey(value, input.value));
        input.dispatchEvent(new Event("change", { bubbles: true }));
      });
      input.addEventListener("change", () => {
        const normalized = normalizeKey(input.value, " ");
        if (input.id === "smallAttackKey") GameRuntimeState.keybinds.smallAttack = normalized;
        else if (input.id === "bigAttackKey") GameRuntimeState.keybinds.bigAttack = normalized;
        else if (input.id === "pauseKey") GameRuntimeState.keybinds.pause = normalized;
        else if (input.id === "surrenderKey") GameRuntimeState.keybinds.surrender = normalized;
        else if (input.dataset.keybindDir !== undefined) GameRuntimeState.keybinds.directions[Number(input.dataset.keybindDir)] = normalized;
        saveKeybinds();
        applyKeybinds();
      });
    });

    Dom.settingsDirButtons.forEach(button => {
      button.addEventListener("click", () => {
        setPendingDirectionKeybind(Number(button.dataset.dir));
        button.focus();
      });
    });

    Dom.introCloseButton.addEventListener("click", () => {
      GameUI.renderIntroPortraits(false);
      Dom.overlay.classList.add("show");
    });

    const tutorialActionButtonFromEvent = (event) => {
      const path = event.composedPath?.() || [];
      for (const node of path) {
        if (node instanceof Element && typeof node.closest === "function") {
          const button = node.closest("[data-tutorial-action]");
          if (button) return button;
        }
      }
      return event.target?.closest?.("[data-tutorial-action]") || null;
    };

    Dom.winnerPortrait.addEventListener("click", event => {
      if (GamePresentationState.tutorialSwipeDidMove) {
        GamePresentationState.tutorialSwipeDidMove = false;
        event.preventDefault();
        return;
      }
      const button = tutorialActionButtonFromEvent(event);
      if (!button) return;
      const action = button.dataset.tutorialAction;
      if (action === "next") {
        GameUI.moveTutorial(1);
      } else if (action === "prev") {
        GameUI.moveTutorial(-1);
      } else if (action === "skip" || action === "done") {
        GameUI.finishTutorial(true);
      }
    });

    Dom.overlay.addEventListener("pointerdown", event => {
      if (!GameUI.isTutorialOpen() || event.button > 0) return;
      if (tutorialActionButtonFromEvent(event)) return;
      GamePresentationState.tutorialSwipeStartX = event.clientX;
      GamePresentationState.tutorialSwipeStartY = event.clientY;
      GamePresentationState.tutorialSwipePointerId = event.pointerId;
      GamePresentationState.tutorialSwipeDidMove = false;
      Dom.overlay.setPointerCapture?.(event.pointerId);
    }, true);

    Dom.overlay.addEventListener("pointermove", event => {
      if (!GameUI.isTutorialOpen() || GamePresentationState.tutorialSwipeStartX === null) return;
      if (GamePresentationState.tutorialSwipePointerId !== null && event.pointerId !== GamePresentationState.tutorialSwipePointerId) return;
      const deltaX = event.clientX - GamePresentationState.tutorialSwipeStartX;
      const deltaY = event.clientY - GamePresentationState.tutorialSwipeStartY;
      if (Math.abs(deltaX) > 10 && Math.abs(deltaX) > Math.abs(deltaY)) event.preventDefault();
    }, true);

    Dom.overlay.addEventListener("pointerup", event => {
      if (!GameUI.isTutorialOpen() || GamePresentationState.tutorialSwipeStartX === null) return;
      if (GamePresentationState.tutorialSwipePointerId !== null && event.pointerId !== GamePresentationState.tutorialSwipePointerId) return;
      const deltaX = event.clientX - GamePresentationState.tutorialSwipeStartX;
      const deltaY = event.clientY - GamePresentationState.tutorialSwipeStartY;
      const pointerId = GamePresentationState.tutorialSwipePointerId;
      GamePresentationState.tutorialSwipeStartX = null;
      GamePresentationState.tutorialSwipeStartY = null;
      GamePresentationState.tutorialSwipePointerId = null;
      if (pointerId !== null && Dom.overlay.hasPointerCapture?.(pointerId)) Dom.overlay.releasePointerCapture(pointerId);
      if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < 42) return;
      if (Math.abs(deltaX) <= Math.abs(deltaY)) return;
      GamePresentationState.tutorialSwipeDidMove = true;
      event.preventDefault();
      GameUI.moveTutorial(deltaX < 0 ? 1 : -1);
      setTimeout(() => {
        GamePresentationState.tutorialSwipeDidMove = false;
      }, 160);
    }, true);

    Dom.overlay.addEventListener("pointercancel", event => {
      if (GamePresentationState.tutorialSwipePointerId === null || event.pointerId !== GamePresentationState.tutorialSwipePointerId) return;
      const pointerId = GamePresentationState.tutorialSwipePointerId;
      GamePresentationState.tutorialSwipeStartX = null;
      GamePresentationState.tutorialSwipeStartY = null;
      GamePresentationState.tutorialSwipePointerId = null;
      if (Dom.overlay.hasPointerCapture?.(pointerId)) Dom.overlay.releasePointerCapture(pointerId);
    }, true);

    Dom.startButton.addEventListener("click", () => {
      if (GameReplay.isPlaybackMode()) return;
      if (!GameUI.hasCharacterCatalog()) {
        window.location.reload();
        return;
      }
      if (GameRuntimeState.paused && GameRuntimeState.running && !GameRuntimeState.gameOver) {
        GameRuntimeState.paused = false;
        setStatus("對戰中：吃食物累積能量，集滿可獲得炸彈。");
        Dom.overlay.classList.remove("show");
        GameUI.showCharacterStage({ rebuild: false, "overlay": false });
        GameRuntimeState.lastPlayerStep = performance.now();
        GameRuntimeState.lastComputerStep = GameRuntimeState.lastPlayerStep;
        GameRuntimeState.lastTimerFrame = GameRuntimeState.lastPlayerStep;
        updateAutoBattleControls();
        return;
      }
      if (GameRuntimeState.gameOver) {
        if (!canRestartAfterGameOver()) return;
        returnToStartScreen();
        return;
      }
      if (isNetworkRoomActive()) {
        toggleNetworkReadyFromStartButton();
        return;
      }
      Dom.overlayTitle.textContent = "準備開局";
      Dom.overlayText.textContent = `每吃 1 個食物獲得 2 點能量，集滿 ${GameConfig.attackNeedTotal} 點獲得 1 枚炸彈，最多 ${GameConfig.maxAmmo} 枚；HP 上限為（蛇長 + 1）× ${GameConfig.hpPerSnakeUnit}；能量與炸彈都滿時，施放消耗炸彈的招式會立刻把滿能量轉為 1 枚炸彈；小招消耗目前最高的食物庫存 ${GameConfig.smallAttackFoodCost} 點與 ${GameConfig.smallAttackBombCost} 枚炸彈，大招消耗 ${GameConfig.bigAttackBombCost} 枚炸彈與四種庫存各 2 點。`;
      Dom.startButton.textContent = "開始";
      GameUI.setOverlayChromeVisible(true);
      beginStartLogoCountdown();
    });

    Dom.computerBattleButton.addEventListener("click", () => {
      if (GameReplay.isPlaybackMode()) return;
      if (!GameUI.hasCharacterCatalog()) {
        window.location.reload();
        return;
      }
      if (isNetworkRoomActive()) return;
      if (GameRuntimeState.gameOver && !canRestartAfterGameOver()) return;
      Dom.overlayTitle.textContent = "自動對弈";
      Dom.overlayText.textContent = "P1 / P2 皆自動操作，控制面板可調整對弈速度或暫停。";
      GameUI.setOverlayChromeVisible(true);
      startGame({ computerBattle: true, resetRelayScore: true });
    });

    function applyAutoBattleSpeedIndex(index) {
      const nextIndex = Math.max(0, Math.min(GameConfig.autoBattleSpeeds.length - 1, index));
      if (GameConfig.autoBattleSpeeds[nextIndex] === GameRuntimeState.computerBattleSpeed) return;
      setComputerBattleSpeed(GameConfig.autoBattleSpeeds[nextIndex]);
      resetAutoBattleStepTimers();
      updateAutoBattleControls();
    }

    function autoBattleSpeedIndex() {
      return GameConfig.autoBattleSpeeds.indexOf(GameRuntimeState.computerBattleSpeed);
    }

    function replayPlaybackSpeedIndex() {
      const options = replaySpeedOptions();
      const currentIndex = options.indexOf(GameReplay.playback?.speed ?? 1);
      return currentIndex >= 0 ? currentIndex : options.indexOf(1);
    }

    function applyReplayPlaybackSpeedIndex(index) {
      if (!GameReplay.playback) return;
      const options = replaySpeedOptions();
      const nextIndex = Math.max(0, Math.min(options.length - 1, index));
      if (options[nextIndex] === GameReplay.playback.speed) return;
      GameReplay.setPlaybackSpeed(options[nextIndex]);
      renderReplaySpeedMenu();
    }

    function bindSpeedScrubber({
      select,
      menu,
      isActive,
      currentIndex,
      applyIndex,
      setMenuOpen,
      menuButtonSelector,
      applyMenuButton
    }) {
      let drag = null;

      select.addEventListener("pointerdown", event => {
        event.preventDefault();
        event.stopPropagation();
        if (!isActive()) return;
        drag = {
          pointerId: event.pointerId,
          startY: event.clientY,
          startIndex: currentIndex(),
          moved: false
        };
        select.classList.add("is-dragging");
        select.setPointerCapture(event.pointerId);
      });

      select.addEventListener("pointermove", event => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        event.preventDefault();
        event.stopPropagation();
        const dragDistance = event.clientY - drag.startY;
        if (Math.abs(dragDistance) > 6) {
          drag.moved = true;
          setMenuOpen(false);
        }
        const stepDelta = Math.round((event.clientY - drag.startY) / 28);
        applyIndex(drag.startIndex + stepDelta);
      });

      function endDrag(event) {
        if (!drag || event.pointerId !== drag.pointerId) return;
        event.preventDefault();
        event.stopPropagation();
        const shouldToggleMenu = !drag.moved && isActive();
        select.classList.remove("is-dragging");
        if (select.hasPointerCapture(event.pointerId)) {
          select.releasePointerCapture(event.pointerId);
        }
        drag = null;
        if (shouldToggleMenu) setMenuOpen(menu.hidden);
      }

      select.addEventListener("pointerup", endDrag);
      select.addEventListener("pointercancel", endDrag);

      select.addEventListener("wheel", event => {
        if (!isActive()) return;
        event.preventDefault();
        event.stopPropagation();
        applyIndex(currentIndex() + (event.deltaY > 0 ? 1 : -1));
      }, { passive: false });

      select.addEventListener("keydown", event => {
        if (!isActive() || !["ArrowUp", "ArrowDown", "Enter", " "].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Enter" || event.key === " ") {
          setMenuOpen(menu.hidden);
          return;
        }
        applyIndex(currentIndex() + (event.key === "ArrowDown" ? 1 : -1));
      });

      menu.addEventListener("click", event => {
        event.stopPropagation();
        const button = event.target.closest(menuButtonSelector);
        if (!button || !isActive()) return;
        applyMenuButton(button);
        setMenuOpen(false);
      });
    }

    bindSpeedScrubber({
      select: Dom.autoBattleSpeedSelect,
      menu: Dom.autoSpeedMenu,
      isActive: isPlayerAutoControlActive,
      currentIndex: autoBattleSpeedIndex,
      applyIndex: applyAutoBattleSpeedIndex,
      setMenuOpen: setAutoSpeedMenuOpen,
      menuButtonSelector: "[data-auto-speed]",
      applyMenuButton(button) {
        setComputerBattleSpeed(button.dataset.autoSpeed);
        resetAutoBattleStepTimers();
        updateAutoBattleControls();
      }
    });

    bindSpeedScrubber({
      select: Dom.replaySpeedSelect,
      menu: Dom.replaySpeedMenu,
      isActive: () => Boolean(GameReplay.playback),
      currentIndex: replayPlaybackSpeedIndex,
      applyIndex: applyReplayPlaybackSpeedIndex,
      setMenuOpen: setReplaySpeedMenuOpen,
      menuButtonSelector: "[data-replay-speed]",
      applyMenuButton(button) {
        GameReplay.setPlaybackSpeed(button.dataset.replaySpeed);
      }
    });

    let replayBoardGesture = null;
    let lastReplayBoardTap = { at: 0, x: 0, y: 0 };
    const replayBoardLongPressMs = 360;
    const replayBoardTapMs = 320;
    const replayBoardTapPx = 26;
    const replayBoardSwipePx = 48;

    function clearReplayBoardLongPressTimer() {
      if (!replayBoardGesture?.longPressTimer) return;
      clearTimeout(replayBoardGesture.longPressTimer);
      replayBoardGesture.longPressTimer = null;
    }

    function beginReplayBoardGesture(event) {
      if (!GameReplay.isPlaybackMode() || !GameReplay.playback) return false;
      if (event.button > 0 || event.target.closest(".overlay")) return false;
      event.preventDefault();
      event.stopPropagation();
      setReplaySpeedMenuOpen(false);
      replayBoardGesture = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTime: performance.now(),
        startReplayTime: GameReplay.playback.time,
        startSpeedIndex: replayPlaybackSpeedIndex(),
        activated: false,
        moved: false,
        mode: null,
        longPressTimer: setTimeout(() => {
          if (!replayBoardGesture || replayBoardGesture.pointerId !== event.pointerId || !GameReplay.playback) return;
          replayBoardGesture.activated = true;
          replayBoardGesture.startReplayTime = GameReplay.playback.time;
          replayBoardGesture.startSpeedIndex = replayPlaybackSpeedIndex();
        }, replayBoardLongPressMs)
      };
      Dom.playArea.setPointerCapture?.(event.pointerId);
      return true;
    }

    function moveReplayBoardGesture(event) {
      if (!replayBoardGesture || event.pointerId !== replayBoardGesture.pointerId) return false;
      if (!GameReplay.playback) {
        clearReplayBoardLongPressTimer();
        replayBoardGesture = null;
        return false;
      }
      event.preventDefault();
      event.stopPropagation();
      const dx = event.clientX - replayBoardGesture.startX;
      const dy = event.clientY - replayBoardGesture.startY;
      if (Math.hypot(dx, dy) > 8) replayBoardGesture.moved = true;
      if (!replayBoardGesture.activated && Math.hypot(dx, dy) > 14) {
        clearReplayBoardLongPressTimer();
      }
      if (!replayBoardGesture.activated) return true;

      if (!replayBoardGesture.mode && Math.max(Math.abs(dx), Math.abs(dy)) > 12) {
        replayBoardGesture.mode = Math.abs(dx) >= Math.abs(dy) ? "seek" : "speed";
      }
      if (replayBoardGesture.mode === "seek") {
        const width = Math.max(1, Dom.playArea.getBoundingClientRect().width);
        const nextTime = replayBoardGesture.startReplayTime + GameReplay.playback.duration * (dx / width);
        GameReplay.seekPlayback(nextTime);
      } else if (replayBoardGesture.mode === "speed") {
        const stepDelta = Math.round(dy / 28);
        applyReplayPlaybackSpeedIndex(replayBoardGesture.startSpeedIndex + stepDelta);
      }
      return true;
    }

    function endReplayBoardGesture(event) {
      if (!replayBoardGesture || event.pointerId !== replayBoardGesture.pointerId) return false;
      event.preventDefault();
      event.stopPropagation();
      const gesture = replayBoardGesture;
      const dx = event.clientX - gesture.startX;
      const dy = event.clientY - gesture.startY;
      clearReplayBoardLongPressTimer();
      if (Dom.playArea.hasPointerCapture?.(event.pointerId)) Dom.playArea.releasePointerCapture(event.pointerId);
      replayBoardGesture = null;

      if (gesture.activated) return true;
      if (Math.abs(dx) >= replayBoardSwipePx && Math.abs(dx) > Math.abs(dy) * 1.25) {
        lastReplayBoardTap = { at: 0, x: 0, y: 0 };
        GameReplay.switchPlayback(dx < 0 ? 1 : -1);
        return true;
      }
      if (Math.hypot(dx, dy) <= 12) {
        const now = performance.now();
        const tapDistance = Math.hypot(event.clientX - lastReplayBoardTap.x, event.clientY - lastReplayBoardTap.y);
        if (now - lastReplayBoardTap.at <= replayBoardTapMs && tapDistance <= replayBoardTapPx) {
          lastReplayBoardTap = { at: 0, x: 0, y: 0 };
          GameReplay.togglePlaybackPaused();
        } else {
          lastReplayBoardTap = { at: now, x: event.clientX, y: event.clientY };
        }
      }
      return true;
    }

    function cancelReplayBoardGesture(event) {
      if (!replayBoardGesture || event.pointerId !== replayBoardGesture.pointerId) return false;
      event.preventDefault();
      event.stopPropagation();
      clearReplayBoardLongPressTimer();
      if (Dom.playArea.hasPointerCapture?.(event.pointerId)) Dom.playArea.releasePointerCapture(event.pointerId);
      replayBoardGesture = null;
      return true;
    }

    document.addEventListener("pointerdown", event => {
      if (!Dom.autoSpeedMenu.hidden && !Dom.autoBattlePanel.contains(event.target)) {
        setAutoSpeedMenuOpen(false);
      }
      if (!Dom.replaySpeedMenu.hidden && !Dom.replayControls.contains(event.target)) {
        setReplaySpeedMenuOpen(false);
      }
    });

    Dom.relayModeInput.addEventListener("change", event => {
      event.stopPropagation();
      if (!isRelayModeAvailable()) {
        Dom.relayModeInput.checked = false;
        return;
      }
      setRelayMode(Dom.relayModeInput.checked, Dom.relayModeInput.checked);
    });

    Dom.autoPauseButton.addEventListener("click", event => {
      event.stopPropagation();
      if (!isPlayerAutoControlActive() || !GameRuntimeState.running || GameRuntimeState.gameOver) return;
      GameRuntimeState.paused = !GameRuntimeState.paused;
      if (!GameRuntimeState.paused) {
        GameRuntimeState.lastPlayerStep = performance.now();
        GameRuntimeState.lastComputerStep = GameRuntimeState.lastPlayerStep;
        GameRuntimeState.lastTimerFrame = GameRuntimeState.lastPlayerStep;
      }
      updateAutoBattleControls();
    });

    Dom.joyZone.addEventListener("pointerdown", event => {
      event.preventDefault();
      const dirButton = event.target.closest("[data-dir-button]");
      GameRuntimeState.movePointerId = event.pointerId;
      GameRuntimeState.movePointerStartedAt = performance.now();
      GameRuntimeState.movePointerStartX = event.clientX;
      GameRuntimeState.movePointerStartY = event.clientY;
      GameRuntimeState.movePointerMoved = false;
      GameRuntimeState.moveStickEngaged = true;
      clearMoveStickHoldTimer();
      Dom.joyZone.querySelector(".joystick")?.classList.add("locked");
      try {
        Dom.joyZone.setPointerCapture(GameRuntimeState.movePointerId);
      } catch (error) {
        // Window-level pointer listeners still track joystick movement.
      }
      if (dirButton) {
        triggerTouchFeedback(event, 7);
        setDirection(Number(dirButton.dataset.dir), { feedbackEvent: event, feedbackStrength: 5 });
        return;
      }
      triggerTouchFeedback(event, 5);
      moveStick(event);
    });

    Dom.joyZone.addEventListener("pointermove", event => {
      if (GameRuntimeState.controlAttackPointer && event.pointerId === GameRuntimeState.controlAttackPointer.pointerId) {
        moveControlPadAttackPointer(event);
        return;
      }
      if (event.pointerId === GameRuntimeState.movePointerId && !GameRuntimeState.moveStickEngaged) {
        const dragDistance = Math.hypot(event.clientX - GameRuntimeState.movePointerStartX, event.clientY - GameRuntimeState.movePointerStartY);
        if (dragDistance > 5) engageMoveStick(event);
      }
      if (event.pointerId === GameRuntimeState.movePointerId && GameRuntimeState.moveStickEngaged) moveStick(event);
    });

    Dom.joyZone.addEventListener("pointerup", event => {
      if (GameRuntimeState.controlAttackPointer && event.pointerId === GameRuntimeState.controlAttackPointer.pointerId) {
        finishControlPadAttackPointer(event);
        return;
      }
      releaseMoveStick(event);
    });
    Dom.joyZone.addEventListener("pointercancel", event => {
      if (GameRuntimeState.controlAttackPointer && event.pointerId === GameRuntimeState.controlAttackPointer.pointerId) {
        cancelControlPadAttackPointer(event);
        return;
      }
      releaseMoveStick(event);
    });

    window.addEventListener("pointermove", event => {
      if (GameRuntimeState.controlAttackPointer && event.pointerId === GameRuntimeState.controlAttackPointer.pointerId) {
        moveControlPadAttackPointer(event);
        return;
      }
      if (!GameRuntimeState.moveStickLocked && !GameRuntimeState.moveStickEngaged) return;
      if (event.pointerId === GameRuntimeState.movePointerId || event.pointerType === "mouse") {
        moveStick(event);
      }
    });
    window.addEventListener("pointerup", finishControlPadAttackPointer);
    window.addEventListener("pointercancel", cancelControlPadAttackPointer);

    Dom.playArea.addEventListener("pointerdown", event => {
      if (event.target.closest(".overlay")) return;
      if (beginReplayBoardGesture(event)) return;
      beginBoardAttackPointer(event);
    });
    Dom.playArea.addEventListener("pointermove", event => {
      if (moveReplayBoardGesture(event)) return;
      moveBoardAttackPointer(event);
    });
    Dom.playArea.addEventListener("pointerup", event => {
      if (endReplayBoardGesture(event)) return;
      finishBoardAttackPointer(event);
    });
    Dom.playArea.addEventListener("pointercancel", event => {
      if (cancelReplayBoardGesture(event)) return;
      cancelBoardAttackPointer(event);
    });
    Dom.canvas.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse") return;
      if (!GameRuntimeState.running || GameRuntimeState.paused || GameRuntimeState.gameOver || GameReplay.isPlaybackMode()) {
        if (GameRuntimeState.hoverCell) {
          GameRuntimeState.hoverCell = null;
          GameRender.requestPreviewDraw();
        }
        return;
      }
      const nextCell = boardCellFromPointer(event);
      const prevCell = GameRuntimeState.hoverCell;
      if ((!nextCell && prevCell) || (nextCell && (!prevCell || prevCell.q !== nextCell.q || prevCell.r !== nextCell.r))) {
        GameRuntimeState.hoverCell = nextCell;
        GameRender.requestPreviewDraw();
      }
    });
    Dom.canvas.addEventListener("pointerleave", () => {
      if (!GameRuntimeState.hoverCell) return;
      GameRuntimeState.hoverCell = null;
      GameRender.requestPreviewDraw();
    });
    Dom.canvas.addEventListener("contextmenu", event => {
      if (GameRuntimeState.running && !GameRuntimeState.paused && !GameRuntimeState.gameOver && !GameReplay.isPlaybackMode()) {
        event.preventDefault();
      }
    });
    window.addEventListener("pointermove", event => {
      if (moveReplayBoardGesture(event)) return;
      moveBoardAttackPointer(event);
    });
    window.addEventListener("pointerup", event => {
      if (endReplayBoardGesture(event)) return;
      finishBoardAttackPointer(event);
    });
    window.addEventListener("pointercancel", event => {
      if (cancelReplayBoardGesture(event)) return;
      cancelBoardAttackPointer(event);
    });
    window.addEventListener("click", event => {
      const skipButton = event.target?.closest?.("[data-logo-skip]");
      if (!skipButton) return;
      if (skipLogoTransition()) {
        event.preventDefault();
        event.stopPropagation();
      }
    });

    window.addEventListener("keydown", event => {
      if (GameRuntimeState.pendingDirectionKeybind !== null) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape" || event.key === "Esc") setPendingDirectionKeybind(null);
        else commitPendingDirectionKeybind(event.key === " " ? " " : event.key);
        return;
      }
      if (GameReplay.isPlaybackMode()) {
        if (event.key === "Escape" || event.key === "Esc") GameReplay.exitPlayback();
        if (event.key === " " && GameReplay.playback) {
          event.preventDefault();
          GameReplay.togglePlaybackPaused();
        }
        if (event.key === "ArrowLeft" && GameReplay.playback) {
          event.preventDefault();
          GameReplay.switchPlayback(-1);
        }
        if (event.key === "ArrowRight" && GameReplay.playback) {
          event.preventDefault();
          GameReplay.switchPlayback(1);
        }
        return;
      }
      if (!Dom.versionModal.hidden) {
        if (event.key === "Escape" || event.key === "Esc") GameAbout.closeModal();
        return;
      }
      if (!Dom.settingsContent.hidden || !Dom.gmContent.hidden || !Dom.networkContent.hidden) {
        if (event.key === "Escape" || event.key === "Esc") {
          setSettingsOpen(false);
          setGmOpen(false);
          setNetworkOpen(false);
        }
        if (!Dom.settingsContent.hidden && event.key === "ArrowRight") {
          event.preventDefault();
          setGmOpen(true, { direction: "next", focus: false });
        }
        if (!Dom.gmContent.hidden && event.key === "ArrowLeft") {
          event.preventDefault();
          setSettingsOpen(true, { direction: "prev", focus: false });
        }
        return;
      }
      if (!Dom.rulesModal.hidden) {
        if (event.key === "Escape" || event.key === "Esc") GameUI.closeRulesModal();
        return;
      }
      if (GameUI.isTutorialOpen()) {
        if (event.key === "Escape" || event.key === "Esc") {
          event.preventDefault();
          GameUI.finishTutorial(true);
          return;
        }
        if (event.key === "PageDown" || event.key === "ArrowDown" || event.key === "ArrowRight") {
          event.preventDefault();
          GameUI.moveTutorial(1);
          return;
        }
        if (event.key === "PageUp" || event.key === "ArrowUp" || event.key === "ArrowLeft") {
          event.preventDefault();
          GameUI.moveTutorial(-1);
          return;
        }
      }
      if (!Dom.replayModal.hidden) {
        if (event.key === "Escape" || event.key === "Esc") GameReplay.closeModal();
        return;
      }
      if (GameUI.isLogoTransitionActive()) {
        if ((event.key === "Enter" || event.key === " ") && skipLogoTransition()) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!Dom.portraitLightbox.hidden) {
        if (event.key === "Escape" || event.key === "Esc") GameUI.closePortraitLightbox();
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          GameUI.shiftPortraitLightbox(-1);
        }
        if (event.key === "ArrowRight") {
          event.preventDefault();
          GameUI.shiftPortraitLightbox(1);
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          GameUI.shiftPortraitVariantMode(-1);
        }
        if (event.key === "ArrowDown") {
          event.preventDefault();
          GameUI.shiftPortraitVariantMode(1);
        }
        return;
      }
      if (Dom.mobileInputQuery.matches) return;
      if (event.target && ["INPUT", "SELECT", "TEXTAREA"].includes(event.target.tagName)) return;

      if ((event.key === "Escape" || event.key === "Esc") && GameRuntimeState.attackPointer) {
        event.preventDefault();
        cancelBoardAttackPointer(event);
        showMobileActionToast("已取消施放", { tone: "info", duration: 900 });
        return;
      }

      const pressedKey = event.key === " " ? " " : event.key.toLowerCase();
      if (pressedKey === GameRuntimeState.keybinds.pause) {
        event.preventDefault();
        togglePause();
        return;
      }
      if (pressedKey === GameRuntimeState.keybinds.surrender) {
        event.preventDefault();
        surrenderGame();
        return;
      }
      if (pressedKey === "x" || pressedKey === "y") {
        handleKeyboardAimKeyDown(event, pressedKey === "x" ? "small" : "big", pressedKey);
        return;
      }
      if (pressedKey === GameRuntimeState.keybinds.smallAttack || pressedKey === GameRuntimeState.keybinds.bigAttack) {
        event.preventDefault();
        const profile = pressedKey === GameRuntimeState.keybinds.smallAttack ? "small" : "big";
        launchKeyboardPlayerAttack(profile);
        return;
      }
      if (GameRuntimeState.keyToDir.has(pressedKey)) {
        event.preventDefault();
        setDirection(GameRuntimeState.keyToDir.get(pressedKey));
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        const curDir = GameRuntimeState.dir;
        const movingRightSide = curDir === 1 || curDir === 2 || curDir === 3;
        let targetDir = null;
        if (event.key === "ArrowLeft") targetDir = 5;
        else if (event.key === "ArrowRight") targetDir = 2;
        else if (event.key === "ArrowUp") targetDir = movingRightSide ? 1 : 0;
        else if (event.key === "ArrowDown") targetDir = movingRightSide ? 3 : 4;
        if (targetDir !== null) {
          if (GameRuntimeState.snake.length >= 2 && (targetDir + 3) % 6 === curDir) {
            if (event.key === "ArrowUp") targetDir = targetDir === 1 ? 0 : 1;
            else if (event.key === "ArrowDown") targetDir = targetDir === 3 ? 4 : 3;
          }
          setDirection(targetDir);
        }
        return;
      }
      if ((pressedKey === " " && GameRuntimeState.keybinds.pause !== " ") || (pressedKey === "q" && GameRuntimeState.keybinds.smallAttack !== "q" && GameRuntimeState.keybinds.bigAttack !== "q")) {
        event.preventDefault();
        return;
      }

      const key = event.key.toLowerCase();
      if (key === " ") {
        if (!GameRuntimeState.running || GameRuntimeState.gameOver) {
          beginStartLogoCountdown();
          return;
        }
        GameRuntimeState.paused = !GameRuntimeState.paused;
        setStatus(GameRuntimeState.paused ? "已暫停" : "對戰中：吃食物累積能量，集滿可獲得炸彈。");
        Dom.overlayTitle.textContent = "暫停";
        Dom.overlayText.textContent = "按繼續回到對戰。";
        Dom.startButton.textContent = "繼續";
        GameUI.setOverlayChromeVisible(true);
        Dom.overlay.classList.toggle("show", GameRuntimeState.paused);
        if (!GameRuntimeState.paused) {
          GameRuntimeState.lastPlayerStep = performance.now();
          GameRuntimeState.lastComputerStep = GameRuntimeState.lastPlayerStep;
          GameRuntimeState.lastTimerFrame = GameRuntimeState.lastPlayerStep;
        }
        updateAutoBattleControls();
        return;
      }

      if (key === "q") {
        if (!GameRuntimeState.running || GameRuntimeState.gameOver) {
          if (!autoStartGame()) return;
        }
        if (launchAttack("player", GameRuntimeState.targetCell || GameRuntimeState.snake[0], performance.now())) {
          setStatus("P1 施放炸彈，2 秒後落地。");
        } else {
          setStatus(`大招需要 ${GameConfig.bigAttackBombCost} 枚炸彈，且四種庫存各至少 2。`);
        }
        return;
      }

      if (GameRuntimeState.keyToDir.has(key)) {
        event.preventDefault();
        setDirection(GameRuntimeState.keyToDir.get(key));
        return;
      }
    });

    window.addEventListener("keyup", event => {
      const pressedKey = event.key === " " ? " " : event.key.toLowerCase();
      if (pressedKey === "x" || pressedKey === "y") {
        handleKeyboardAimKeyUp(event, pressedKey);
      }
    });
    window.addEventListener("blur", clearKeyboardAimKeyLocks);
    GamePlatform.lifecycle.onPause(() => {
      clearKeyboardAimKeyLocks();
      if (GameRuntimeState.rafId) {
        cancelAnimationFrame(GameRuntimeState.rafId);
        GameRuntimeState.rafId = 0;
      }
    });
    GamePlatform.lifecycle.onResume(() => {
      if (GameRuntimeState.rafId) return;
      const now = performance.now();
      if (GameRuntimeState.running && !GameRuntimeState.gameOver) {
        GameRuntimeState.lastPlayerStep = now;
        GameRuntimeState.lastComputerStep = now;
        GameRuntimeState.lastTimerFrame = now;
      }
      if (GameRuntimeState.running || GameRuntimeState.gameOverSettlementPending) {
        GameRuntimeState.rafId = requestAnimationFrame(loop);
      } else if (GameRender.isEffectComparisonMode()) {
        GameRuntimeState.rafId = requestAnimationFrame(GameRender.comparisonLoop);
      }
    });
    GamePlatform.lifecycle.onBackButton?.(handlePlatformBackButton);

    Object.assign(GameRenderGame, {
      attackStats,
      attackVisualType,
      axialToPixel,
      bandDistanceFromTotalWidth,
      boardLineThrough,
      cellsNearCells,
      characterForVisualType,
      directionFromSourceToTarget,
      directionScreenAngle,
      hexPath,
      keyOf,
      lobsterFistPath,
      nextWrappedCell,
      opponentHeadTarget,
      ownerDirection,
      pointAlongPath,
      sandwormUndergroundAlpha,
      stableVariantIndex,
      updatePerfOverlay
    });

    Object.assign(GameUI.aiGame, {
      attackHitStunChances,
      attackStats,
      bandShapeFromTotalWidth,
      boardLineThrough,
      canOwnerTurn,
      circleDamageMultiplier,
      damageSnake,
      directionFromSourceToTarget,
      flashAttackButton,
      hexDistance,
      isOwnerDamageImmune,
      isPlayerAutoControlActive,
      keyOf,
      launchAttack,
      lineBandDamageMultiplier,
      nextWrappedCell,
      ownerDirection,
      setStatus,
      stableVariantIndex,
      turnDistance
    });

    Object.assign(GameUI.uiGame, {
      attackVisualType,
      axialToPixel,
      clampInitialBombs,
      clampInitialEnergy,
      clampInitialStock,
      createStartingSnake,
      isPlayerAutoControlActive,
      nextWrappedCell,
      resize,
      setGmOpen,
      setSettingsOpen
    });

    Object.assign(GameUI.replayGame, {
      buildCells,
      clearRelayRestartTimer,
      returnToStartScreen,
      setSettingsLocked,
      setStatus,
      updateAutoBattleControls,
      updateHud,
      updateSettingsActionMode
    });

    Object.assign(GameUI, {
      clearRelayRestartTimer,
      loadSavedCharacterChoices,
      saveCharacterChoices,
      syncCharacterInputs
    });

    window.addEventListener("resize", resize);
      return HexSnakeGame;
    }

    async function runGameBootstrap() {
      await GameUI.loadBalanceConfig();
      await GameAI.loadHighAiStrategyConfig();
      try {
        await GameUI.loadCharacterDatabase();
      } catch (error) {
        GameUI.showCharacterDatabaseError(error);
        return gameBootstrapContract;
      }
      GameUI.buildCharacterOptions();
      GameUI.buildCharacterStage();
      GameUI.buildResourceHud();
      GameUI.buildRulesContent();
      loadSavedGmSettings();
      setGridSize(Dom.gridSizeInput.value);
      setFoodCount(Dom.foodCountInput.value);
      setComputerDifficulty(Dom.computerDifficultyInput.value);
      setInitialSpeed(Dom.initialSpeedInput.value);
      setGmMode(GameRuntimeState.gmMode);
      setInitialLength(Dom.initialLengthInput.value);
      setInitialEnergy(Dom.initialEnergyInput.value);
      setInitialBombs(Dom.initialBombsInput.value);
      Dom.initialStockInputs.forEach(input => setInitialStock(input.dataset.initialStock, input.value));
      updateGmPresetHighlight();
      setSettingsLocked(false);
      applyKeybinds();
      setLeftHandMode(GameStorage.get("hexSnakeLeftHandMode") === "1");
      renderControlProfiles();
      Dom.sfxMuteToggle.checked = GameAudio.muted;
      syncHapticsMode();
      syncLowPowerMode();
      setPerfStatsVisible(GamePresentationState.perfStatsVisible);
      updateAttackButtons();
      setMobileSheetTab("actions");
      resetGame();
      resize();
      if (!Dom.mobileInputQuery.matches && !GameRender.isEffectComparisonMode()) {
        setStatus("鍵盤 W/E/D/X/Z/A 或方向鍵移動，Q 小招、R 大招；滑鼠左鍵小招、右鍵或拖曳大招。");
      }
      GameUI.renderIntroPortraits(false);
      Dom.overlay.classList.add("show");
      if (GameUI.shouldShowTutorial()) GameUI.showTutorial(0);
      GameUI.preloadPortraitsFor("player");
      GameUI.preloadPortraitsFor("computer");
      if (GameRender.isEffectComparisonMode()) {
        Dom.overlay.classList.remove("show");
        Dom.characterStage.hidden = true;
        GameUI.setCharacterStageOverlayMode(false);
        setStatus("Skill effect comparison mode.");
        cancelAnimationFrame(GameRuntimeState.rafId);
        GameRuntimeState.rafId = requestAnimationFrame(GameRender.comparisonLoop);
      }
      if ("requestIdleCallback" in window) {
        requestIdleCallback(GameUI.preloadAllPortraits, { timeout: 1500 });
      } else {
        setTimeout(GameUI.preloadAllPortraits, 250);
      }
      return gameBootstrapContract;
    }

    function bootstrapGame() {
      if (!gameBootstrapPromise) {
        loadGameShell();
        gameBootstrapPromise = runGameBootstrap();
      }
      return gameBootstrapPromise;
    }

    function shouldAutoBootstrapGame() {
      if (window.__HEX_SNAKE_BUNDLED_ESM__) return false;
      if (window.__HEX_SNAKE_BUNDLED_LEGACY__) return true;
      const params = new URLSearchParams(window.location.search);
      return (params.get("hexSnakeLoader") || "module").trim().toLowerCase() === "legacy";
    }

    if (shouldAutoBootstrapGame()) {
      bootstrapGame();
    }

    export {
      HexSnakeGame,
      HexSnakeGame as gameShell,
      bootstrapGame,
      loadGameShell
    };

