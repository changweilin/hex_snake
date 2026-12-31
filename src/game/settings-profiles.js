import { Dom, GameAudio, GameConfig, GamePlatform, GamePresentationState, GameReplay, GameRules, GameRuntimeState, GameStorage, GameUI, keyLabel, normalizeKey } from "./context.js";
import { isPlayerAutoControlActive, resetGame, resize, roundAxial, setStatus } from "./match-hud.js";
import { isNetworkMatchInProgress, isNetworkRoomActive, updateNetworkLobbyControls } from "./network-session.js";
import { setGmOpen, setNetworkOpen, setSettingsOpen } from "./panels-shell.js";
import { updateTargetModeIndicator } from "./simulation-input.js";

    function saveKeybinds() {
      GameStorage.setJson("hexSnakeKeybinds", GameRuntimeState.keybinds);
    }

    const controlProfilesKey = "hexSnakeControlProfilesV1";
    const selectedControlProfileKey = "hexSnakeSelectedControlProfileV1";
    const controlProfileLimit = 8;
    const skillTrainingResourceRefillMs = 5000;
    let controlProfiles = loadControlProfiles();
    let selectedControlProfileId = String(GameStorage.get(selectedControlProfileKey) || "").slice(0, 48);

    function cloneKeybinds(value = GameRuntimeState.keybinds) {
      return {
        smallAttack: normalizeKey(value.smallAttack, GameConfig.defaultKeybinds.smallAttack),
        bigAttack: normalizeKey(value.bigAttack, GameConfig.defaultKeybinds.bigAttack),
        pause: normalizeKey(value.pause, GameConfig.defaultKeybinds.pause),
        surrender: normalizeKey(value.surrender, GameConfig.defaultKeybinds.surrender),
        directions: GameConfig.defaultKeybinds.directions.map((fallback, index) => normalizeKey(value.directions?.[index], fallback))
      };
    }

    function cloneKeyboardAttackAim(value = GameRuntimeState.keyboardAttackAim) {
      return {
        small: {
          targetModeIndex: Math.max(0, Number(value.small?.targetModeIndex) || 0) % GameConfig.keyboardTargetModes.length,
          direction: Math.max(0, Number(value.small?.direction) || 0) % GameConfig.directions.length
        },
        big: {
          targetModeIndex: Math.max(0, Number(value.big?.targetModeIndex) || 0) % GameConfig.keyboardTargetModes.length,
          direction: Math.max(0, Number(value.big?.direction) || 0) % GameConfig.directions.length
        }
      };
    }

    function cloneInitialStock(value = GameRuntimeState.initialStock) {
      return GameConfig.foodTypes.reduce((stock, type) => {
        stock[type.id] = clampInitialStock(value?.[type.id] ?? GameConfig.defaultSettings.initialStock[type.id] ?? 0);
        return stock;
      }, {});
    }

    function normalizeCharacterChoice(owner, value) {
      const fallback = owner === "computer" ? GameConfig.defaultSettings.computerCharacterId : GameConfig.defaultSettings.playerCharacterId;
      const choice = String(value || fallback).slice(0, 64);
      if (GameUI.isRandomCharacterChoiceId(choice)) return choice;
      if (!GameUI.hasCharacterCatalog()) return choice || fallback;
      return GameUI.hasCharacterId(choice) ? choice : fallback;
    }

    function normalizeGmPresetMode(value) {
      return Object.prototype.hasOwnProperty.call(Dom.gmPresetButtons, value) ? value : null;
    }

    function cloneGameSettings(value = {}) {
      const presetMode = Object.prototype.hasOwnProperty.call(value, "gmPresetMode") ? value.gmPresetMode : GameRuntimeState.gmPresetMode;
      return {
        computerDifficulty: ["novice", "low", "medium", "high", "extreme"].includes(value.computerDifficulty) ? value.computerDifficulty : GameRuntimeState.computerDifficulty,
        playerCharacterChoice: normalizeCharacterChoice("player", value.playerCharacterChoice ?? GameRuntimeState.playerCharacterChoice),
        computerCharacterChoice: normalizeCharacterChoice("computer", value.computerCharacterChoice ?? GameRuntimeState.computerCharacterChoice),
        gmMode: Boolean(value.gmMode ?? GameRuntimeState.gmMode),
        gmPresetMode: normalizeGmPresetMode(presetMode),
        gridSize: clampGridSize(value.gridSize ?? GameRuntimeState.gridSize),
        foodCount: clampFoodCount(value.foodCount ?? GameRuntimeState.foodCount),
        initialSpeed: clampInitialSpeed(value.initialSpeed ?? GameRuntimeState.initialSpeed),
        initialLength: clampInitialLength(value.initialLength ?? GameRuntimeState.initialLength),
        initialEnergy: clampInitialEnergy(value.initialEnergy ?? GameRuntimeState.initialEnergy),
        initialBombs: clampInitialBombs(value.initialBombs ?? GameRuntimeState.initialBombs),
        initialStock: cloneInitialStock(value.initialStock ?? GameRuntimeState.initialStock)
      };
    }

    function cloneProfilePreferences(value = {}) {
      return {
        sfxMuted: Boolean(value.sfxMuted ?? GameAudio.muted),
        lowPowerMode: Boolean(value.lowPowerMode ?? GamePlatform.display.lowPowerMode()),
        "perfStatsVisible": Boolean(value.perfStatsVisible ?? GamePresentationState.perfStatsVisible)
      };
    }

    function controlProfileConfig() {
      return {
        keybinds: cloneKeybinds(),
        leftHandMode: Boolean(Dom.leftHandModeInput.checked),
        keyboardAttackAim: cloneKeyboardAttackAim(),
        gameSettings: cloneGameSettings(),
        preferences: cloneProfilePreferences()
      };
    }

    function normalizeControlProfile(profile, index = 0) {
      if (!profile || typeof profile !== "object") return null;
      const name = String(profile.name || "").trim().slice(0, 16);
      if (!name) return null;
      return {
        id: String(profile.id || `control-${Date.now().toString(36)}-${index}`).slice(0, 48),
        name,
        updatedAt: String(profile.updatedAt || new Date().toISOString()),
        config: {
          keybinds: cloneKeybinds(profile.config?.keybinds),
          leftHandMode: Boolean(profile.config?.leftHandMode),
          keyboardAttackAim: cloneKeyboardAttackAim(profile.config?.keyboardAttackAim),
          gameSettings: profile.config?.gameSettings ? cloneGameSettings(profile.config.gameSettings) : null,
          preferences: profile.config?.preferences ? cloneProfilePreferences(profile.config.preferences) : null
        }
      };
    }

    function loadControlProfiles() {
      const saved = GameStorage.getJson(controlProfilesKey, []);
      if (!Array.isArray(saved)) return [];
      return saved
        .map(normalizeControlProfile)
        .filter(Boolean)
        .slice(0, controlProfileLimit);
    }

    function saveControlProfiles() {
      GameStorage.setJson(controlProfilesKey, controlProfiles);
    }

    function saveSelectedControlProfileId() {
      if (selectedControlProfileId) GameStorage.set(selectedControlProfileKey, selectedControlProfileId);
      else GameStorage.remove(selectedControlProfileKey);
    }

    function selectedControlProfile() {
      return controlProfiles.find(profile => profile.id === selectedControlProfileId) || null;
    }

    function resolvedControlProfileId(preferredId = selectedControlProfileId, fallbackToFirst = false) {
      if (controlProfiles.some(profile => profile.id === preferredId)) return preferredId;
      return fallbackToFirst ? controlProfiles[0]?.id || "" : "";
    }

    function setControlProfileStatus(text = "", state = "") {
      Dom.controlProfileStatus.textContent = text;
      Dom.controlProfileStatus.hidden = !text;
      if (state) Dom.controlProfileStatus.dataset.state = state;
      else delete Dom.controlProfileStatus.dataset.state;
    }

    function renderControlProfiles(message = "", state = "") {
      const previousId = selectedControlProfileId;
      Dom.controlProfileSelect.innerHTML = "";
      const empty = document.createElement("option");
      empty.value = "";
      empty.textContent = controlProfiles.length ? "選擇配置" : "尚無配置";
      Dom.controlProfileSelect.append(empty);
      controlProfiles.forEach(profile => {
        const option = document.createElement("option");
        option.value = profile.id;
        option.textContent = profile.name;
        Dom.controlProfileSelect.append(option);
      });
      selectedControlProfileId = resolvedControlProfileId(previousId);
      if (selectedControlProfileId !== previousId) saveSelectedControlProfileId();
      Dom.controlProfileSelect.value = selectedControlProfileId;
      const selected = selectedControlProfile();
      if (selected && !Dom.controlProfileNameInput.value.trim()) Dom.controlProfileNameInput.value = selected.name;
      Dom.controlProfileApplyButton.disabled = !selectedControlProfileId || GameRuntimeState.running;
      Dom.controlProfileDeleteButton.disabled = !selectedControlProfileId || GameRuntimeState.running;
      Dom.controlProfileSaveButton.disabled = GameRuntimeState.running;
      Dom.controlProfileNameInput.disabled = GameRuntimeState.running;
      Dom.controlProfileSelect.disabled = GameRuntimeState.running || !controlProfiles.length;
      setControlProfileStatus(message, state);
    }

    function uniqueControlProfileName() {
      let index = controlProfiles.length + 1;
      let name = `配置 ${index}`;
      while (controlProfiles.some(profile => profile.name === name)) {
        index += 1;
        name = `配置 ${index}`;
      }
      return name;
    }

    function applyProfileCharacterChoices(settings) {
      GameRuntimeState.playerCharacterChoice = normalizeCharacterChoice("player", settings.playerCharacterChoice);
      GameRuntimeState.computerCharacterChoice = normalizeCharacterChoice("computer", settings.computerCharacterChoice);
      if (GameUI.isRandomCharacterChoiceId(GameRuntimeState.playerCharacterChoice)) {
        GameUI.ensureStartLogoRandomCharacterId("player");
      } else {
        GameRuntimeState.playerCharacterId = GameUI.hasCharacterId(GameRuntimeState.playerCharacterChoice) ? GameRuntimeState.playerCharacterChoice : GameConfig.defaultSettings.playerCharacterId;
        GameUI.clearStartLogoRandomCharacterId("player");
      }
      if (GameUI.isRandomCharacterChoiceId(GameRuntimeState.computerCharacterChoice)) {
        GameUI.ensureStartLogoRandomCharacterId("computer");
      } else {
        GameRuntimeState.computerCharacterId = GameUI.hasCharacterId(GameRuntimeState.computerCharacterChoice) ? GameRuntimeState.computerCharacterChoice : GameConfig.defaultSettings.computerCharacterId;
        GameUI.clearStartLogoRandomCharacterId("computer");
      }
      syncCharacterInputs();
      saveCharacterChoices();
      GameUI.preloadPortraitsFor("player");
      GameUI.preloadPortraitsFor("computer");
      GameUI.buildCharacterStage();
    }

    function applyProfileGameSettings(settings) {
      if (!settings) return;
      const nextSettings = cloneGameSettings(settings);
      setComputerDifficulty(nextSettings.computerDifficulty);
      applyProfileCharacterChoices(nextSettings);
      setGmMode(nextSettings.gmMode);
      setGridSize(nextSettings.gridSize);
      setFoodCount(nextSettings.foodCount);
      setInitialSpeed(nextSettings.initialSpeed);
      setInitialLength(nextSettings.initialLength);
      setInitialEnergy(nextSettings.initialEnergy);
      setInitialBombs(nextSettings.initialBombs);
      GameConfig.foodTypes.forEach(type => setInitialStock(type.id, nextSettings.initialStock[type.id]));
      GameRuntimeState.gmPresetMode = normalizeGmPresetMode(nextSettings.gmPresetMode);
      updateGmPresetHighlight();
      saveGmSettings();
    }

    function applyProfilePreferences(preferences) {
      if (!preferences) return;
      const nextPreferences = cloneProfilePreferences(preferences);
      GameAudio.setMuted(nextPreferences.sfxMuted);
      setLowPowerPreference(nextPreferences.lowPowerMode);
      setPerfStatsVisible(nextPreferences.perfStatsVisible);
    }

    function saveCurrentControlProfile() {
      if (GameRuntimeState.running) return;
      const name = (Dom.controlProfileNameInput.value.trim() || selectedControlProfile()?.name || uniqueControlProfileName()).slice(0, 16);
      const now = new Date().toISOString();
      const existingIndex = controlProfiles.findIndex(profile => profile.id === selectedControlProfileId);
      const nextProfile = {
        id: existingIndex >= 0 ? controlProfiles[existingIndex].id : `control-${Date.now().toString(36)}`,
        name,
        updatedAt: now,
        config: controlProfileConfig()
      };
      if (existingIndex >= 0) controlProfiles[existingIndex] = nextProfile;
      else controlProfiles.unshift(nextProfile);
      controlProfiles = controlProfiles.slice(0, controlProfileLimit);
      selectedControlProfileId = nextProfile.id;
      Dom.controlProfileNameInput.value = name;
      saveControlProfiles();
      saveSelectedControlProfileId();
      renderControlProfiles("配置檔已儲存。", "success");
    }

    function applySelectedControlProfile() {
      if (GameRuntimeState.running) return;
      const profile = selectedControlProfile();
      if (!profile) return renderControlProfiles("請先選擇配置檔。", "error");
      GameRuntimeState.keybinds = cloneKeybinds(profile.config.keybinds);
      saveKeybinds();
      applyKeybinds();
      setLeftHandMode(profile.config.leftHandMode);
      GameRuntimeState.keyboardAttackAim = cloneKeyboardAttackAim(profile.config.keyboardAttackAim);
      updateTargetModeIndicator();
      const appliesGameSettings = Boolean(profile.config.gameSettings);
      applyProfileGameSettings(profile.config.gameSettings);
      applyProfilePreferences(profile.config.preferences);
      Dom.controlProfileNameInput.value = profile.name;
      saveSelectedControlProfileId();
      if (appliesGameSettings) {
        resetGame();
        resize();
        GameUI.renderIntroPortraits(true);
      }
      renderControlProfiles("配置檔已套用。", "success");
    }

    function deleteSelectedControlProfile() {
      if (GameRuntimeState.running) return;
      if (!selectedControlProfileId) return;
      controlProfiles = controlProfiles.filter(profile => profile.id !== selectedControlProfileId);
      selectedControlProfileId = resolvedControlProfileId("", true);
      saveControlProfiles();
      saveSelectedControlProfileId();
      Dom.controlProfileNameInput.value = "";
      renderControlProfiles("配置檔已刪除。", "success");
    }

    function loadSavedCharacterChoices() {
      const savedPlayer = GameStorage.get("hexSnakePlayerCharacterId");
      const savedComputer = GameStorage.get("hexSnakeComputerCharacterId");
      if (GameUI.isSelectableCharacterChoiceId(savedPlayer)) GameRuntimeState.playerCharacterChoice = savedPlayer;
      if (GameUI.isSelectableCharacterChoiceId(savedComputer)) GameRuntimeState.computerCharacterChoice = savedComputer;
      GameRuntimeState.playerCharacterId = GameUI.hasCharacterId(GameRuntimeState.playerCharacterChoice) ? GameRuntimeState.playerCharacterChoice : GameUI.characterFallbackId("player");
      GameRuntimeState.computerCharacterId = GameUI.hasCharacterId(GameRuntimeState.computerCharacterChoice) ? GameRuntimeState.computerCharacterChoice : GameUI.characterFallbackId("computer");
    }

    function saveCharacterChoices() {
      GameStorage.set("hexSnakePlayerCharacterId", GameRuntimeState.playerCharacterChoice);
      GameStorage.set("hexSnakeComputerCharacterId", GameRuntimeState.computerCharacterChoice);
    }

    function syncCharacterInputs() {
      Dom.playerCharacterInput.value = GameRuntimeState.playerCharacterChoice;
      Dom.computerCharacterInput.value = GameRuntimeState.computerCharacterChoice;
    }

    function resolveCharacterChoice(owner, choice) {
      const fallbackId = GameUI.characterFallbackId(owner);
      if (GameUI.isRandomCharacterChoiceId(choice)) return GameUI.consumeStartLogoRandomCharacterId(owner) || GameUI.randomCharacter().id;
      return GameUI.hasCharacterId(choice) ? choice : fallbackId;
    }

    function resolveCharacterChoicesForStart() {
      GameRuntimeState.playerCharacterChoice = GameUI.isSelectableCharacterChoiceId(Dom.playerCharacterInput.value)
        ? Dom.playerCharacterInput.value
        : GameConfig.defaultSettings.playerCharacterId;
      GameRuntimeState.computerCharacterChoice = GameUI.isSelectableCharacterChoiceId(Dom.computerCharacterInput.value)
        ? Dom.computerCharacterInput.value
        : GameConfig.defaultSettings.computerCharacterId;
      GameRuntimeState.playerCharacterId = resolveCharacterChoice("player", GameRuntimeState.playerCharacterChoice);
      GameRuntimeState.computerCharacterId = resolveCharacterChoice("computer", GameRuntimeState.computerCharacterChoice);
      syncCharacterInputs();
      saveCharacterChoices();
    }

    function applyKeybinds() {
      GameConfig.directions.forEach((direction, index) => {
        direction.key = GameRuntimeState.keybinds.directions[index];
      });
      GameRuntimeState.keyToDir = new Map(GameConfig.directions.map((direction, index) => [direction.key, index]));
      Dom.keyEls.forEach(el => {
        const direction = GameConfig.directions[Number(el.dataset.dir)];
        if (direction) el.textContent = keyLabel(direction.key);
      });
      Dom.hexDirButtons.forEach(button => {
        const direction = GameConfig.directions[Number(button.dataset.dir)];
        const label = button.querySelector("span") || button;
        if (direction) label.textContent = keyLabel(direction.key);
      });
      Dom.settingsDirButtons.forEach(button => {
        const direction = GameConfig.directions[Number(button.dataset.dir)];
        const label = button.querySelector("span") || button;
        if (direction) label.textContent = keyLabel(direction.key);
        button.classList.toggle("is-awaiting-key", Number(button.dataset.dir) === GameRuntimeState.pendingDirectionKeybind);
        button.setAttribute("aria-pressed", String(Number(button.dataset.dir) === GameRuntimeState.pendingDirectionKeybind));
      });
      document.querySelector("#smallAttackKey").value = keyLabel(GameRuntimeState.keybinds.smallAttack);
      document.querySelector("#bigAttackKey").value = keyLabel(GameRuntimeState.keybinds.bigAttack);
      document.querySelector("#pauseKey").value = keyLabel(GameRuntimeState.keybinds.pause);
      document.querySelector("#surrenderKey").value = keyLabel(GameRuntimeState.keybinds.surrender);
      const smallKeyText = keyLabel(GameRuntimeState.keybinds.smallAttack);
      const bigKeyText = keyLabel(GameRuntimeState.keybinds.bigAttack);
      const pauseKeyText = keyLabel(GameRuntimeState.keybinds.pause);
      if (Dom.smallAttackKeyBadge) Dom.smallAttackKeyBadge.textContent = smallKeyText;
      if (Dom.bigAttackKeyBadge) Dom.bigAttackKeyBadge.textContent = bigKeyText;
      if (Dom.smallAttackButton) Dom.smallAttackButton.title = `施放小招（${smallKeyText} / 棋盤左鍵）`;
      if (Dom.bigAttackButton) Dom.bigAttackButton.title = `施放大招（${bigKeyText} / 棋盤右鍵或拖曳）`;
      Dom.desktopKeybar?.querySelectorAll("[data-keybind-label]").forEach(el => {
        const slot = el.dataset.keybindLabel;
        if (slot === "smallAttack") el.textContent = smallKeyText;
        else if (slot === "bigAttack") el.textContent = bigKeyText;
        else if (slot === "pause") el.textContent = pauseKeyText;
      });
      document.querySelectorAll("[data-keybind-dir]").forEach(input => {
        input.value = keyLabel(GameRuntimeState.keybinds.directions[Number(input.dataset.keybindDir)]);
      });
    }

    function setPendingDirectionKeybind(direction) {
      GameRuntimeState.pendingDirectionKeybind = Number.isInteger(direction) && direction >= 0 && direction < GameConfig.directions.length ? direction : null;
      Dom.settingsDirHint.textContent = GameRuntimeState.pendingDirectionKeybind === null
        ? "點一個方向後按鍵盤設定快捷鍵"
        : `按鍵盤設定 ${GameConfig.directions[GameRuntimeState.pendingDirectionKeybind].label} 快捷鍵`;
      applyKeybinds();
    }

    function commitPendingDirectionKeybind(key) {
      if (GameRuntimeState.pendingDirectionKeybind === null) return false;
      GameRuntimeState.keybinds.directions[GameRuntimeState.pendingDirectionKeybind] = normalizeKey(key, GameRuntimeState.keybinds.directions[GameRuntimeState.pendingDirectionKeybind]);
      saveKeybinds();
      setPendingDirectionKeybind(null);
      return true;
    }

    function triggerTouchFeedback(event, strength = 8) {
      if (event?.pointerType === "mouse") return;
      GamePlatform.haptics.vibrate(strength);
    }

    function setAttackButtonHighlight(profile = null) {
      if (GameRuntimeState.attackHighlightReleaseTimer) {
        clearTimeout(GameRuntimeState.attackHighlightReleaseTimer);
        GameRuntimeState.attackHighlightReleaseTimer = null;
      }
      GameRuntimeState.highlightedAttackProfile = ["small", "big", "smallAim", "bigAim"].includes(profile) ? profile : null;
      updateAttackButtons();
    }

    function releaseAttackButtonHighlight(delayMs = 90) {
      if (GameRuntimeState.attackHighlightReleaseTimer) clearTimeout(GameRuntimeState.attackHighlightReleaseTimer);
      GameRuntimeState.attackHighlightReleaseTimer = setTimeout(() => {
        GameRuntimeState.attackHighlightReleaseTimer = null;
        GameRuntimeState.highlightedAttackProfile = null;
        updateAttackButtons();
      }, delayMs);
    }

    function flashAttackButton(profile, delayMs = 120) {
      setAttackButtonHighlight(profile);
      releaseAttackButtonHighlight(delayMs);
    }

    function flashAttackButtonDenied(profile) {
      const button = profile === "big" ? Dom.bigAttackButton : Dom.smallAttackButton;
      if (!button) return;
      button.classList.remove("is-denied");
      void button.offsetWidth;
      button.classList.add("is-denied");
      setTimeout(() => button.classList.remove("is-denied"), 280);
    }

    function syncHapticsMode() {
      const enabled = GamePlatform.haptics?.isEnabled ? GamePlatform.haptics.isEnabled() : true;
      if (Dom.hapticsToggle) Dom.hapticsToggle.checked = enabled;
      return enabled;
    }

    function setHapticsEnabled(enabled) {
      const next = GamePlatform.haptics?.setEnabled ? GamePlatform.haptics.setEnabled(Boolean(enabled)) : Boolean(enabled);
      syncHapticsMode();
      if (next) GamePlatform.haptics?.pattern?.("tap");
      return next;
    }

    function updateAttackButtons() {
      Dom.smallAttackButton.classList.toggle("is-selected", GameRuntimeState.highlightedAttackProfile === "small");
      Dom.bigAttackButton.classList.toggle("is-selected", GameRuntimeState.highlightedAttackProfile === "big");
      Dom.keyboardSmallAimButton.classList.toggle("is-selected", GameRuntimeState.highlightedAttackProfile === "smallAim");
      Dom.keyboardBigAimButton.classList.toggle("is-selected", GameRuntimeState.highlightedAttackProfile === "bigAim");
      Dom.targetModeSmallIndicator.classList.toggle("is-active", GameRuntimeState.highlightedAttackProfile === "smallAim");
      Dom.targetModeBigIndicator.classList.toggle("is-active", GameRuntimeState.highlightedAttackProfile === "bigAim");
      Dom.smallAttackButton.classList.toggle("secondary", GameRuntimeState.highlightedAttackProfile !== "small");
      Dom.bigAttackButton.classList.toggle("secondary", GameRuntimeState.highlightedAttackProfile !== "big");
      updateTargetModeIndicator();
    }

    function selectAttackProfile(profile) {
      GameRuntimeState.selectedAttackProfile = profile === "big" ? "big" : "small";
      updateAttackButtons();
      const moveName = GameRuntimeState.selectedAttackProfile === "big" ? GameUI.characterFor("player").bigMove : GameUI.characterFor("player").smallMove;
      setStatus(`已選擇 ${moveName}。點棋盤即可攻擊。`);
    }

    function setLeftHandMode(enabled) {
      const active = Boolean(enabled);
      Dom.controlRow.classList.toggle("left-handed", active);
      Dom.leftHandModeInput.checked = active;
      GameStorage.set("hexSnakeLeftHandMode", active ? "1" : "0");
    }

    function syncLowPowerMode() {
      const active = GamePlatform.display.lowPowerMode();
      Dom.lowPowerModeInput.checked = active;
      document.body.classList.toggle("is-low-power", active);
      updatePerfOverlay();
      return active;
    }

    function setLowPowerPreference(enabled) {
      GamePlatform.display.setLowPowerMode(enabled);
      syncLowPowerMode();
      resize();
    }

    function setPerfStatsVisible(enabled) {
      GamePresentationState.perfStatsVisible = Boolean(enabled);
      Dom.perfStatsToggle.checked = GamePresentationState.perfStatsVisible;
      Dom.perfOverlay.hidden = !GamePresentationState.perfStatsVisible;
      GameStorage.set(GamePresentationState.perfStatsKey, GamePresentationState.perfStatsVisible ? "1" : "0");
      updatePerfOverlay();
    }

    function updatePerfOverlay(stats = GamePlatform.display.frameStats) {
      if (!Dom.perfOverlay) return;
      if (!GamePresentationState.perfStatsVisible) {
        Dom.perfOverlay.hidden = true;
        return;
      }
      Dom.perfOverlay.hidden = false;
      Dom.perfOverlay.classList.toggle("is-low-power", GamePlatform.display.lowPowerMode());
      const fps = Number.isFinite(stats.fps) ? Math.round(stats.fps) : 0;
      const frameMs = Number.isFinite(stats.frameMs) ? stats.frameMs.toFixed(1) : "0.0";
      Dom.perfFps.textContent = `${fps} FPS`;
      Dom.perfFrameMs.textContent = `${frameMs} ms`;
    }

    function clampGridSize(value) {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed)) return GameRuntimeState.gridSize;
      return Math.min(GameConfig.maxGridSize, Math.max(GameConfig.minGridSize, parsed));
    }

    function clampFoodCount(value) {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed)) return GameRuntimeState.foodCount;
      return Math.min(GameConfig.maxFoodCount, Math.max(GameConfig.minFoodCount, parsed));
    }

    function clampInitialSpeed(value) {
      const parsed = Number.parseFloat(value);
      if (!Number.isFinite(parsed)) return GameRuntimeState.initialSpeed;
      return Math.min(GameConfig.maxInitialSpeed, Math.max(GameConfig.minInitialSpeed, parsed));
    }

    function clampInitialLength(value) {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed)) return GameRuntimeState.initialLength;
      return Math.min(GameConfig.maxInitialLength, Math.max(GameConfig.minInitialLength, parsed));
    }

    function clampInitialStock(value) {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed)) return 0;
      return Math.min(GameConfig.maxFoodStock, Math.max(0, parsed));
    }

    function clampInitialEnergy(value) {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed)) return 0;
      return Math.min(GameConfig.attackNeedTotal, Math.max(0, parsed));
    }

    function clampInitialBombs(value) {
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed)) return 0;
      return Math.min(GameConfig.maxAmmo, Math.max(0, parsed));
    }

    function buildCells() {
      const nextCells = [];
      for (let q = -GameRuntimeState.radius; q <= GameRuntimeState.radius; q += 1) {
        const r1 = Math.max(-GameRuntimeState.radius, -q - GameRuntimeState.radius);
        const r2 = Math.min(GameRuntimeState.radius, -q + GameRuntimeState.radius);
        for (let r = r1; r <= r2; r += 1) {
          nextCells.push({ q, r });
        }
      }
      GameRuntimeState.cells = nextCells;
    }

    function setGridSize(value) {
      GameRuntimeState.gridSize = clampGridSize(value);
      GameRuntimeState.radius = GameRuntimeState.gridSize - 1;
      Dom.gridSizeInput.value = GameRuntimeState.gridSize;
      buildCells();
    }

    function setFoodCount(value) {
      GameRuntimeState.foodCount = clampFoodCount(value);
      Dom.foodCountInput.value = GameRuntimeState.foodCount;
    }

    function setComputerDifficulty(value) {
      GameRuntimeState.computerDifficulty = ["novice", "low", "medium", "high", "extreme"].includes(value) ? value : "medium";
      Dom.computerDifficultyInput.value = GameRuntimeState.computerDifficulty;
    }

    function restoreTrainingComputerDifficulty() {
      const previousDifficulty = GameRuntimeState.trainingPreviousComputerDifficulty;
      if (previousDifficulty) setComputerDifficulty(previousDifficulty);
      GameRuntimeState.trainingPreviousComputerDifficulty = null;
    }

    function setInitialSpeed(value) {
      GameRuntimeState.initialSpeed = clampInitialSpeed(value);
      Dom.initialSpeedInput.value = GameRuntimeState.initialSpeed;
    }

    function setInitialLength(value) {
      GameRuntimeState.initialLength = clampInitialLength(value);
      Dom.initialLengthInput.value = GameRuntimeState.initialLength;
    }

    function setInitialEnergy(value) {
      GameRuntimeState.initialEnergy = clampInitialEnergy(value);
      Dom.initialEnergyInput.value = GameRuntimeState.initialEnergy;
    }

    function setInitialBombs(value) {
      GameRuntimeState.initialBombs = clampInitialBombs(value);
      Dom.initialBombsInput.value = GameRuntimeState.initialBombs;
    }

    function setInitialStock(typeId, value) {
      if (!Object.prototype.hasOwnProperty.call(GameRuntimeState.initialStock, typeId)) return;
      GameRuntimeState.initialStock[typeId] = clampInitialStock(value);
      const input = Dom.initialStockInputs.find(stockInput => stockInput.dataset.initialStock === typeId);
      if (input) input.value = GameRuntimeState.initialStock[typeId];
    }

    function updateGmPresetHighlight() {
      Object.entries(Dom.gmPresetButtons).forEach(([mode, button]) => {
        const selected = GameRuntimeState.gmPresetMode === mode;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", selected ? "true" : "false");
      });
    }

    function saveGmSettings() {
      GameStorage.setJson("hexSnakeGmSettings", {
        gridSize: GameRuntimeState.gridSize,
        foodCount: GameRuntimeState.foodCount,
        computerDifficulty: GameRuntimeState.computerDifficulty,
        initialSpeed: GameRuntimeState.initialSpeed,
        gmMode: GameRuntimeState.gmMode,
        initialLength: GameRuntimeState.initialLength,
        initialEnergy: GameRuntimeState.initialEnergy,
        initialBombs: GameRuntimeState.initialBombs,
        initialStock: GameRuntimeState.initialStock,
        gmPresetMode: GameRuntimeState.gmPresetMode
      });
    }

    function applyGmSettingsChanged(options = {}) {
      GameRuntimeState.gmPresetMode = options.presetMode ?? null;
      updateGmPresetHighlight();
      saveGmSettings();
    }

    function loadSavedGmSettings() {
      try {
        const saved = GameStorage.getJson("hexSnakeGmSettings", null);
        if (!saved || typeof saved !== "object") {
          updateGmPresetHighlight();
          return;
        }
        setGridSize(saved.gridSize ?? GameConfig.defaultSettings.gridSize);
        setFoodCount(saved.foodCount ?? GameConfig.defaultSettings.foodCount);
        setComputerDifficulty(saved.computerDifficulty ?? GameConfig.defaultSettings.computerDifficulty);
        setInitialSpeed(saved.initialSpeed ?? GameConfig.defaultSettings.initialSpeed);
        setGmMode(saved.gmMode ?? GameConfig.defaultSettings.gmMode);
        setInitialLength(saved.initialLength ?? GameConfig.defaultSettings.initialLength);
        setInitialEnergy(saved.initialEnergy ?? GameConfig.defaultSettings.initialEnergy);
        setInitialBombs(saved.initialBombs ?? GameConfig.defaultSettings.initialBombs);
        GameConfig.foodTypes.forEach(type => setInitialStock(type.id, saved.initialStock?.[type.id] ?? GameConfig.defaultSettings.initialStock[type.id]));
        GameRuntimeState.gmPresetMode = Object.prototype.hasOwnProperty.call(Dom.gmPresetButtons, saved.gmPresetMode) ? saved.gmPresetMode : null;
        updateGmPresetHighlight();
      } catch {
        GameRuntimeState.gmPresetMode = "real";
        updateGmPresetHighlight();
      }
    }

    function setGmMode(active) {
      GameRuntimeState.gmMode = Boolean(active);
      Dom.settingsToggle.classList.toggle("is-gm-active", GameRuntimeState.gmMode);
      updateSettingsActionMode();
      updateGmControlState();
    }

    function updateGmControlState() {
      const disabled = GameRuntimeState.running || isNetworkRoomActive();
      Dom.initialLengthInput.disabled = disabled;
      Dom.initialEnergyInput.disabled = disabled;
      Dom.initialBombsInput.disabled = disabled;
      Dom.initialStockInputs.forEach(input => {
        input.disabled = disabled;
      });
    }

    function resetGmParameters() {
      setGridSize(GameConfig.defaultSettings.gridSize);
      setFoodCount(GameConfig.defaultSettings.foodCount);
      setInitialSpeed(GameConfig.defaultSettings.initialSpeed);
      setInitialLength(GameConfig.defaultSettings.initialLength);
      setInitialEnergy(GameConfig.defaultSettings.initialEnergy);
      setInitialBombs(GameConfig.defaultSettings.initialBombs);
      GameConfig.foodTypes.forEach(type => setInitialStock(type.id, GameConfig.defaultSettings.initialStock[type.id]));
    }

    function refreshGmPreview() {
      resetGame();
      resize();
      if (Dom.overlay.classList.contains("show")) {
        GameUI.renderIntroPortraits(false);
      }
    }

    function applyUltimateModePreset() {
      setGmMode(true);
      const presetStock = 4;
      setInitialBombs(GameConfig.maxAmmo);
      setInitialEnergy(GameConfig.attackNeedTotal);
      setInitialLength(presetStock);
      GameConfig.foodTypes.forEach(type => setInitialStock(type.id, presetStock));
    }

    function applyMidGameModePreset() {
      setGmMode(true);
      const presetStock = Math.floor(GameConfig.maxFoodStock / 2);
      setInitialBombs(GameConfig.maxAmmo);
      setInitialEnergy(GameConfig.attackNeedTotal);
      setInitialLength(presetStock);
      GameConfig.foodTypes.forEach(type => setInitialStock(type.id, presetStock));
    }

    function applyLateGameModePreset() {
      setGmMode(true);
      const presetStock = GameConfig.maxFoodStock;
      setInitialBombs(GameConfig.maxAmmo);
      setInitialEnergy(GameConfig.attackNeedTotal);
      setInitialLength(presetStock);
      GameConfig.foodTypes.forEach(type => setInitialStock(type.id, presetStock));
    }

    function setGmSettingsLocked(locked) {
      const gmLocked = locked || isNetworkRoomActive();
      Dom.gridSizeInput.disabled = gmLocked;
      Dom.foodCountInput.disabled = gmLocked;
      Dom.initialSpeedInput.disabled = gmLocked;
      Dom.initialLengthInput.disabled = gmLocked;
      Dom.initialEnergyInput.disabled = gmLocked;
      Dom.initialBombsInput.disabled = gmLocked;
      Dom.initialStockInputs.forEach(input => {
        input.disabled = gmLocked;
      });
      Dom.networkToggle.disabled = locked && !isNetworkRoomActive();
      Dom.realModeButton.disabled = gmLocked;
      Dom.midGameModeButton.disabled = gmLocked;
      Dom.ultimateModeButton.disabled = gmLocked;
      Dom.lateGameModeButton.disabled = gmLocked;
    }

    function networkConnectionLabel() {
      const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      const type = connection?.type;
      // Wired/ethernet shows LAN; otherwise (wifi, or desktop browsers that do
      // not expose connection.type) default to Wi-Fi, the primary play scenario.
      if (type === "ethernet" || type === "wimax") return "LAN";
      return "Wi-Fi";
    }

    function updateSettingsActionMode() {
      const showSurrender = (GameRuntimeState.running || isNetworkMatchInProgress()) && !GameRuntimeState.gameOver && !GameReplay.isPlaybackMode();
      const networkRoomActive = isNetworkRoomActive();
      const connectionLabel = networkConnectionLabel();
      if (showSurrender) {
        setSettingsOpen(false);
        setGmOpen(false);
        setNetworkOpen(false);
      }
      Dom.settingsToggle.hidden = showSurrender;
      Dom.surrenderButton.hidden = !showSurrender;
      Dom.surrenderButton.disabled = !showSurrender;
      Dom.mobileSheetTabs?.parentElement?.classList.toggle("is-match-active", showSurrender);
      const surrenderLabel = GameRuntimeState.trainingMode ? "離開" : "投降";
      Dom.surrenderButton.title = surrenderLabel;
      Dom.surrenderButton.setAttribute("aria-label", surrenderLabel);
      Dom.surrenderButton.querySelector(".settings-action-label").textContent = surrenderLabel;
      Dom.networkToggle.classList.toggle("is-auto", showSurrender && !networkRoomActive);
      Dom.networkToggle.classList.toggle("is-disconnect", networkRoomActive);
      Dom.networkToggle.classList.toggle("is-active", networkRoomActive || (showSurrender ? isPlayerAutoControlActive() : !Dom.networkContent.hidden));
      Dom.gmLetter.textContent = networkRoomActive ? connectionLabel : showSurrender ? "託管" : "連線";
      Dom.networkToggle.querySelector(".settings-action-label").textContent = networkRoomActive ? connectionLabel : showSurrender ? "託管" : "連線";
      Dom.networkToggle.title = networkRoomActive ? `斷線（${connectionLabel}）` : showSurrender ? "自動託管" : "區域連線";
      Dom.networkToggle.setAttribute("aria-label", networkRoomActive ? `已連線（${connectionLabel}），點擊斷線` : showSurrender ? "自動託管" : "區域連線");
      Dom.networkToggle.setAttribute("aria-expanded", showSurrender ? "false" : Dom.networkToggle.getAttribute("aria-expanded"));
      Dom.networkToggle.disabled = networkRoomActive ? false : showSurrender ? false : Dom.networkToggle.disabled;
    }

    function setSettingsLocked(locked) {
      if (locked) {
        setSettingsOpen(false);
        setGmOpen(false);
        setNetworkOpen(false);
      }
      Dom.settingsToggle.disabled = locked;
      Dom.settingsReplayButton.disabled = locked;
      Dom.statsButton.disabled = locked;
      Dom.versionInfoButton.disabled = locked;
      Dom.controlProfileNameInput.disabled = locked;
      Dom.controlProfileSelect.disabled = locked || !controlProfiles.length;
      Dom.controlProfileSaveButton.disabled = locked;
      Dom.controlProfileApplyButton.disabled = locked || !selectedControlProfileId;
      Dom.controlProfileDeleteButton.disabled = locked || !selectedControlProfileId;
      Dom.computerDifficultyInput.disabled = locked;
      Dom.playerCharacterInput.disabled = locked;
      Dom.computerCharacterInput.disabled = locked;
      setGmSettingsLocked(locked);
      updateNetworkLobbyControls();
      updateSettingsActionMode();
    }

    function keyOf(cell) {
      return GameRules.keyOf(cell);
    }

    function stableVariantIndex(cell, salt = 0, count = 1) {
      const q = Math.imul(cell.q + 97, 73856093);
      const r = Math.imul(cell.r - 53, 19349663);
      const mixed = (q ^ r ^ Math.imul(salt + 31, 83492791)) >>> 0;
      return mixed % Math.max(1, count);
    }

    function isInside(cell) {
      return GameRules.isInside(cell, GameRuntimeState.radius);
    }

    function axialToPixel(cell) {
      return {
        x: GameRuntimeState.center.x + GameRuntimeState.cellSize * Math.sqrt(3) * (cell.q + cell.r / 2),
        y: GameRuntimeState.center.y + GameRuntimeState.cellSize * 1.5 * cell.r
      };
    }

    function pixelToAxial(x, y) {
      const px = x - GameRuntimeState.center.x;
      const py = y - GameRuntimeState.center.y;
      const q = (Math.sqrt(3) / 3 * px - 1 / 3 * py) / GameRuntimeState.cellSize;
      const r = (2 / 3 * py) / GameRuntimeState.cellSize;
      return roundAxial(q, r);
    }

function setSelectedControlProfileId(value) {
  selectedControlProfileId = value;
}


export {
  applyGmSettingsChanged,
  applyKeybinds,
  applyLateGameModePreset,
  applyMidGameModePreset,
  applyProfileCharacterChoices,
  applyProfileGameSettings,
  applyProfilePreferences,
  applySelectedControlProfile,
  applyUltimateModePreset,
  axialToPixel,
  buildCells,
  clampFoodCount,
  clampGridSize,
  clampInitialBombs,
  clampInitialEnergy,
  clampInitialLength,
  clampInitialSpeed,
  clampInitialStock,
  cloneGameSettings,
  cloneInitialStock,
  cloneKeybinds,
  cloneKeyboardAttackAim,
  cloneProfilePreferences,
  commitPendingDirectionKeybind,
  controlProfileConfig,
  controlProfileLimit,
  controlProfiles,
  controlProfilesKey,
  deleteSelectedControlProfile,
  flashAttackButton,
  isInside,
  keyOf,
  loadControlProfiles,
  loadSavedCharacterChoices,
  loadSavedGmSettings,
  networkConnectionLabel,
  normalizeCharacterChoice,
  normalizeControlProfile,
  normalizeGmPresetMode,
  pixelToAxial,
  refreshGmPreview,
  releaseAttackButtonHighlight,
  renderControlProfiles,
  resetGmParameters,
  resolveCharacterChoice,
  resolveCharacterChoicesForStart,
  resolvedControlProfileId,
  restoreTrainingComputerDifficulty,
  saveCharacterChoices,
  saveControlProfiles,
  saveCurrentControlProfile,
  saveGmSettings,
  saveKeybinds,
  saveSelectedControlProfileId,
  selectAttackProfile,
  selectedControlProfile,
  selectedControlProfileId,
  selectedControlProfileKey,
  setAttackButtonHighlight,
  setComputerDifficulty,
  setControlProfileStatus,
  setFoodCount,
  setGmMode,
  setGmSettingsLocked,
  setGridSize,
  setHapticsEnabled,
  setInitialBombs,
  setInitialEnergy,
  setInitialLength,
  setInitialSpeed,
  setInitialStock,
  setLeftHandMode,
  setLowPowerPreference,
  setPendingDirectionKeybind,
  setPerfStatsVisible,
  setSelectedControlProfileId,
  setSettingsLocked,
  skillTrainingResourceRefillMs,
  stableVariantIndex,
  syncCharacterInputs,
  syncHapticsMode,
  syncLowPowerMode,
  flashAttackButtonDenied,
  triggerTouchFeedback,
  uniqueControlProfileName,
  updateAttackButtons,
  updateGmControlState,
  updateGmPresetHighlight,
  updatePerfOverlay,
  updateSettingsActionMode
};
