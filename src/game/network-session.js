import { launchAttack } from "./combat-rules.js";
import { Dom, GameAI, GameConfig, GameNetwork, GamePresentationState, GameReplay, GameRules, GameRuntimeState, GameStorage, GameUI } from "./context.js";
import { autoBattleSpeedLabel, canRestartAfterGameOver, isPlayerAutoControlActive, isRelayModeAvailable, nearestInsideCell, resetAutoBattleStepTimers, returnToStartScreen, setAutoSpeedMenuOpen, setComputerBattleSpeed, setStatus, startGame, updateHud, updateSkillPrepVisibility } from "./match-hud.js";
import { setNetworkOpen } from "./panels-shell.js";
import { cloneInitialStock, normalizeCharacterChoice, resetGmParameters, resolveCharacterChoice, saveCharacterChoices, setComputerDifficulty, setFoodCount, setGmMode, setGridSize, setInitialBombs, setInitialEnergy, setInitialLength, setInitialSpeed, setInitialStock, setSettingsLocked, syncCharacterInputs, updateGmControlState, updateGmPresetHighlight, updateSettingsActionMode } from "./settings-profiles.js";
import { endGame } from "./simulation-input.js";
import { currentLeagueMatch, formatLeagueStandings } from "./spectator-league.js";

    function clearRelayRestartTimer() {
      if (!GameRuntimeState.relayRestartTimer) return;
      clearTimeout(GameRuntimeState.relayRestartTimer);
      GameRuntimeState.relayRestartTimer = null;
    }

    function clearGameOverSettlementTimer() {
      GameRuntimeState.gameOverSettlementPending = false;
      GameRuntimeState.gameOverRelayStartOptions = null;
      GameRuntimeState.gameOverContinuousVisualDeadlineAt = 0;
      GameRuntimeState.gameOverLogoTransitionEndsAt = 0;
      GameRuntimeState.gameOverResultOwner = null;
      GameRuntimeState.gameOverPlayerLost = false;
      GameRuntimeState.gameOverComputerLost = false;
      GameUI.clearLogoTransition();
    }

    function resetRelayScore() {
      GameRuntimeState.relayPlayerWins = 0;
      GameRuntimeState.relayComputerWins = 0;
      GameRuntimeState.relayDraws = 0;
    }

    function setRelayMode(enabled, resetScore = false, persist = true) {
      if (persist) GameRuntimeState.relayModePreference = Boolean(enabled);
      const requestedRelayMode = persist ? GameRuntimeState.relayModePreference : Boolean(enabled);
      GameRuntimeState.relayMode = requestedRelayMode && isRelayModeAvailable();
      Dom.relayModeInput.checked = GameRuntimeState.relayMode;
      if (persist) GameStorage.set("hexSnakeRelayMode", GameRuntimeState.relayModePreference ? "1" : "0");
      if (resetScore) resetRelayScore();
      if (!GameRuntimeState.relayMode) clearRelayRestartTimer();
      updateRelayControls();
    }

    function updateRelayControls() {
      const visible = !GameReplay.isPlaybackMode() && (GameRuntimeState.relayMode || Boolean(GameRuntimeState.spectatorLeague) || (GameRuntimeState.running && !GameRuntimeState.gameOver && isRelayModeAvailable()));
      Dom.relayPanel.hidden = !visible;
      Dom.relayModeInput.checked = GameRuntimeState.relayMode;
      const league = GameRuntimeState.spectatorLeague;
      if (Dom.spectatorLeagueButton) {
        Dom.spectatorLeagueButton.textContent = league && !league.completed ? "聯賽中" : "聯賽";
        Dom.spectatorLeagueButton.classList.toggle("is-active", Boolean(league && !league.completed));
      }
      if (league) {
        const match = currentLeagueMatch(league);
        const nameForId = id => GameUI.characterForId(id)?.name || id;
        const roundText = match ? `聯賽 ${match.index + 1}/${match.total}` : "聯賽完賽";
        Dom.relayScore.textContent = `${roundText} · ${formatLeagueStandings(league, nameForId, 3)}`;
        return;
      }
      Dom.relayScore.innerHTML = `<span class="owner-name is-p1">P1</span> ${GameRuntimeState.relayPlayerWins} 勝 / <span class="owner-name is-p2">P2</span> ${GameRuntimeState.relayComputerWins} 勝 / 平手 ${GameRuntimeState.relayDraws}`;
    }

    function updateAutoBattleControls() {
      const visible = isPlayerAutoControlActive() && GameRuntimeState.running && !GameRuntimeState.gameOver && !GameReplay.isPlaybackMode();
      Dom.autoBattlePanel.hidden = !visible;
      Dom.autoBattleSpeedSelect.textContent = autoBattleSpeedLabel(GameRuntimeState.computerBattleSpeed);
      Dom.autoBattleSpeedSelect.dataset.value = String(GameRuntimeState.computerBattleSpeed);
      Dom.autoBattleSpeedSelect.setAttribute("aria-valuenow", String(GameRuntimeState.computerBattleSpeed));
      Dom.autoBattleSpeedSelect.setAttribute("aria-valuetext", autoBattleSpeedLabel(GameRuntimeState.computerBattleSpeed));
      if (!visible) setAutoSpeedMenuOpen(false);
      Dom.autoPauseButton.textContent = GameRuntimeState.paused ? "▶" : "⏸";
      Dom.autoPauseButton.setAttribute("aria-label", GameRuntimeState.paused ? "播放" : "暫停");
      Dom.autoPauseButton.title = GameRuntimeState.paused ? "播放" : "暫停";
      updateRelayControls();
      updateSkillPrepVisibility();
    }

    function setPlayerAutoMode(active, announce = true) {
      const nextActive = Boolean(active) && GameRuntimeState.running && !GameRuntimeState.gameOver && !GameReplay.isPlaybackMode();
      if (GameRuntimeState.playerAutoMode === nextActive) return;
      GameRuntimeState.playerAutoMode = nextActive;
      if (GameRuntimeState.playerAutoMode) {
        setComputerBattleSpeed(GameStorage.get("hexSnakeAutoBattleSpeed"), false);
        setRelayMode(GameRuntimeState.relayModePreference, false, false);
        resetAutoBattleStepTimers();
        if (announce) setStatus("Auto 已開啟，電腦接手 P1 操作。");
      } else {
        setRelayMode(false, false, false);
        setAutoSpeedMenuOpen(false);
        if (announce) setStatus("Auto 已關閉，回到玩家操作。");
      }
      updateSettingsActionMode();
      updateAutoBattleControls();
      updateHud();
    }

    function setComputerBattleManualOverride(active) {
      if (!GameRuntimeState.computerBattleMode || !GameRuntimeState.running || GameRuntimeState.gameOver || GameReplay.isPlaybackMode()) return;
      GameRuntimeState.computerBattleManualOverride = Boolean(active);
      if (!GameRuntimeState.computerBattleManualOverride) {
        setComputerBattleSpeed(GameStorage.get("hexSnakeAutoBattleSpeed"), false);
        setRelayMode(GameRuntimeState.relayModePreference, false, false);
        resetAutoBattleStepTimers();
        setStatus("Auto 已開啟，電腦接手 P1 操作。");
      } else {
        setRelayMode(false, false, false);
        setAutoSpeedMenuOpen(false);
        setStatus("Auto 已關閉，回到玩家操作。");
      }
      updateSettingsActionMode();
      updateAutoBattleControls();
      updateHud();
    }

    let lastNetworkSnapshotAt = -Infinity;

    function networkAdapter() {
      return GameNetwork || null;
    }

    const networkReadyByRole = {
      host: false,
      guest: false
    };
    const networkLobbyChoices = {
      host: null,
      guest: null
    };
    let networkRoleReveal = false;
    let networkCountdownPending = false;

    function isNetworkRoomActive() {
      return Boolean(networkAdapter()?.isRoomActive?.() || networkAdapter()?.role?.());
    }

    function isNetworkHostActive() {
      const net = networkAdapter();
      return Boolean(net?.isHost?.() && net?.hasPeer?.());
    }

    function isNetworkGuestActive() {
      return Boolean(networkAdapter()?.isGuest?.());
    }

    function localNetworkRole() {
      return networkAdapter()?.role?.() || null;
    }

    function ownerForNetworkRole(role) {
      return role === "guest" ? "computer" : "player";
    }

    function localNetworkOwner() {
      return ownerForNetworkRole(localNetworkRole());
    }

    function peerNetworkRole(role = localNetworkRole()) {
      return role === "guest" ? "host" : "guest";
    }

    function networkOwnerIsLocal(owner) {
      return !isNetworkRoomActive() || owner === localNetworkOwner();
    }

    function cloneNetworkChoiceForRole(role) {
      const owner = ownerForNetworkRole(role);
      const characterChoice = owner === "computer"
        ? GameRuntimeState.computerCharacterChoice
        : GameRuntimeState.playerCharacterChoice;
      const characterId = owner === "computer"
        ? GameRuntimeState.computerCharacterId
        : GameRuntimeState.playerCharacterId;
      return {
        characterChoice,
        characterId: GameUI.hasCharacterId(characterId) ? characterId : null
      };
    }

    function applyNetworkChoice(role, choice = {}) {
      if (role !== "host" && role !== "guest") return;
      const owner = ownerForNetworkRole(role);
      const nextChoice = normalizeCharacterChoice(owner, choice.characterChoice || choice.characterId);
      if (owner === "computer") {
        GameRuntimeState.computerCharacterChoice = nextChoice;
        if (GameUI.hasCharacterId(nextChoice)) {
          GameRuntimeState.computerCharacterId = nextChoice;
          GameUI.clearStartLogoRandomCharacterId("computer");
        }
      } else {
        GameRuntimeState.playerCharacterChoice = nextChoice;
        if (GameUI.hasCharacterId(nextChoice)) {
          GameRuntimeState.playerCharacterId = nextChoice;
          GameUI.clearStartLogoRandomCharacterId("player");
        }
      }
      networkLobbyChoices[role] = {
        characterChoice: nextChoice,
        characterId: GameUI.hasCharacterId(choice.characterId) ? choice.characterId : GameUI.hasCharacterId(nextChoice) ? nextChoice : null
      };
      syncCharacterInputs();
      GameUI.preloadPortraitsFor(owner);
      GameUI.buildCharacterStage();
    }

    function resetNetworkReadyState() {
      networkReadyByRole.host = false;
      networkReadyByRole.guest = false;
      networkCountdownPending = false;
      Dom.startButton.classList.remove("is-network-waiting", "is-network-peer-ready");
    }

    function resetNetworkLobbyState(options = {}) {
      resetNetworkReadyState();
      networkLobbyChoices.host = null;
      networkLobbyChoices.guest = null;
      if (!options.preserveRoleReveal) networkRoleReveal = false;
      if (Dom.networkRevealRolesInput) Dom.networkRevealRolesInput.checked = networkRoleReveal;
      refreshNetworkLobbyPresentation();
    }

    function applyNetworkRealMode() {
      setGmMode(true);
      resetGmParameters();
      GameRuntimeState.gmPresetMode = "real";
      updateGmPresetHighlight();
      updateGmControlState();
    }

    function networkStartSettings() {
      return {
        computerDifficulty: GameRuntimeState.computerDifficulty,
        gridSize: GameRuntimeState.gridSize,
        foodCount: GameRuntimeState.foodCount,
        initialSpeed: GameRuntimeState.initialSpeed,
        gmMode: true,
        initialLength: GameRuntimeState.initialLength,
        initialEnergy: GameRuntimeState.initialEnergy,
        initialBombs: GameRuntimeState.initialBombs,
        initialStock: cloneInitialStock(GameRuntimeState.initialStock),
        gmPresetMode: "real"
      };
    }

    function applyNetworkStartSettings(settings = {}) {
      applyNetworkRealMode();
      setComputerDifficulty(settings.computerDifficulty ?? GameRuntimeState.computerDifficulty);
      setGridSize(settings.gridSize ?? GameRuntimeState.gridSize);
      setFoodCount(settings.foodCount ?? GameRuntimeState.foodCount);
      setInitialSpeed(settings.initialSpeed ?? GameRuntimeState.initialSpeed);
      setInitialLength(settings.initialLength ?? GameRuntimeState.initialLength);
      setInitialEnergy(settings.initialEnergy ?? GameRuntimeState.initialEnergy);
      setInitialBombs(settings.initialBombs ?? GameRuntimeState.initialBombs);
      GameConfig.foodTypes.forEach(type => setInitialStock(type.id, settings.initialStock?.[type.id] ?? GameRuntimeState.initialStock[type.id]));
      GameRuntimeState.gmPresetMode = "real";
      updateGmPresetHighlight();
    }

    function applyNetworkStartCharacters(message = {}) {
      if (GameUI.hasCharacterId(message.playerCharacterId)) {
        GameRuntimeState.playerCharacterId = message.playerCharacterId;
        GameRuntimeState.playerCharacterChoice = message.playerCharacterChoice || message.playerCharacterId;
        GameUI.clearStartLogoRandomCharacterId("player");
      }
      if (GameUI.hasCharacterId(message.computerCharacterId)) {
        GameRuntimeState.computerCharacterId = message.computerCharacterId;
        GameRuntimeState.computerCharacterChoice = message.computerCharacterChoice || message.computerCharacterId;
        GameUI.clearStartLogoRandomCharacterId("computer");
      }
      syncCharacterInputs();
      GameUI.preloadPortraitsFor("player");
      GameUI.preloadPortraitsFor("computer");
      GameUI.buildCharacterStage();
    }

    function applyNetworkStartPayload(message = {}) {
      applyNetworkStartSettings(message.settings || {});
      applyNetworkStartCharacters(message);
      refreshNetworkLobbyPresentation();
    }

    function resolveNetworkCharactersForStart() {
      const hostChoice = networkLobbyChoices.host?.characterChoice || GameRuntimeState.playerCharacterChoice;
      const guestChoice = networkLobbyChoices.guest?.characterChoice || GameRuntimeState.computerCharacterChoice;
      GameRuntimeState.playerCharacterChoice = normalizeCharacterChoice("player", hostChoice);
      GameRuntimeState.computerCharacterChoice = normalizeCharacterChoice("computer", guestChoice);
      GameRuntimeState.playerCharacterId = resolveCharacterChoice("player", GameRuntimeState.playerCharacterChoice);
      GameRuntimeState.computerCharacterId = resolveCharacterChoice("computer", GameRuntimeState.computerCharacterChoice);
      syncCharacterInputs();
      saveCharacterChoices();
      networkLobbyChoices.host = cloneNetworkChoiceForRole("host");
      networkLobbyChoices.guest = cloneNetworkChoiceForRole("guest");
    }

    function currentNetworkStartPayload() {
      applyNetworkRealMode();
      resolveNetworkCharactersForStart();
      return {
        type: "countdown",
        roleReveal: networkRoleReveal,
        settings: networkStartSettings(),
        playerCharacterChoice: GameRuntimeState.playerCharacterChoice,
        computerCharacterChoice: GameRuntimeState.computerCharacterChoice,
        playerCharacterId: GameRuntimeState.playerCharacterId,
        computerCharacterId: GameRuntimeState.computerCharacterId,
        countdownStartedAt: Date.now()
      };
    }

    function sendNetworkLobbyState() {
      const net = networkAdapter();
      const role = localNetworkRole();
      if (!net?.sendGameMessage || (role !== "host" && role !== "guest")) return false;
      networkLobbyChoices[role] = cloneNetworkChoiceForRole(role);
      const payload = {
        type: "lobby",
        ready: Boolean(networkReadyByRole[role]),
        choice: networkLobbyChoices[role]
      };
      if (role === "host") payload.roleReveal = networkRoleReveal;
      return net.sendGameMessage(payload);
    }

    function handleLocalNetworkChoiceChanged(owner) {
      if (!isNetworkRoomActive()) return;
      if (!networkOwnerIsLocal(owner)) {
        syncCharacterInputs();
        refreshNetworkLobbyPresentation();
        return;
      }
      sendNetworkLobbyState();
      refreshNetworkLobbyPresentation();
    }

    function updateNetworkLobbyControls() {
      const active = isNetworkRoomActive();
      const role = localNetworkRole();
      const ownOwner = localNetworkOwner();
      const hardLocked = GameRuntimeState.running || GamePresentationState.startLogoCountdownPending || GameReplay.isPlaybackMode();
      if (Dom.networkRevealRolesInput) {
        Dom.networkRevealRolesInput.checked = networkRoleReveal;
        Dom.networkRevealRolesInput.disabled = active ? role !== "host" || hardLocked : false;
      }
      if (active) {
        Dom.playerCharacterInput.disabled = hardLocked || ownOwner !== "player";
        Dom.computerCharacterInput.disabled = hardLocked || ownOwner !== "computer";
        Dom.computerBattleButton.hidden = true;
      }
      Dom.settingsPageButtons.forEach(button => {
        if (button.dataset.settingsPageButton === "gm") button.disabled = active || hardLocked;
      });
    }

    function updateNetworkStartButton() {
      Dom.startButton.classList.remove("is-network-waiting", "is-network-peer-ready");
      if (!isNetworkRoomActive() || GameRuntimeState.running || GameRuntimeState.gameOver || GameReplay.isPlaybackMode()) return;
      if (GamePresentationState.startLogoCountdownPending || networkCountdownPending || networkAdapter()?.isInGame?.()) {
        Dom.startButton.hidden = true;
        return;
      }
      const role = localNetworkRole();
      if (role !== "host" && role !== "guest") return;
      const peerRole = peerNetworkRole(role);
      const localReady = Boolean(networkReadyByRole[role]);
      const peerReady = Boolean(networkReadyByRole[peerRole]);
      Dom.startButton.hidden = false;
      Dom.startButton.textContent = localReady && !peerReady ? "等待中" : "開始";
      Dom.startButton.classList.toggle("is-network-waiting", localReady && !peerReady);
      Dom.startButton.classList.toggle("is-network-peer-ready", peerReady && !localReady);
    }

    function refreshNetworkLobbyPresentation() {
      const active = isNetworkRoomActive();
      const role = localNetworkRole();
      const ownOwner = ownerForNetworkRole(role);
      const knownChoices = {
        player: !active || ownOwner === "player" || Boolean(networkLobbyChoices.host),
        computer: !active || ownOwner === "computer" || Boolean(networkLobbyChoices.guest)
      };
      GameUI.setNetworkIntroState?.({
        active,
        ownOwner,
        revealOpponent: networkRoleReveal,
        knownChoices
      });
      updateNetworkLobbyControls();
      updateNetworkStartButton();
      updateSettingsActionMode();
    }

    function showNetworkStartPage() {
      if (GameRuntimeState.running || GamePresentationState.startLogoCountdownPending || GameRuntimeState.gameOverSettlementPending || GameReplay.isPlaybackMode()) return;
      if (GameRuntimeState.gameOver && !canRestartAfterGameOver()) return;
      setNetworkOpen(false);
      returnToStartScreen();
      setStatus("LAN room ready. Both players can press Start when ready.");
    }

    function bothNetworkPlayersReady() {
      return Boolean(networkReadyByRole.host && networkReadyByRole.guest);
    }

    function beginNetworkCountdown(message = {}, options = {}) {
      if (GameReplay.isPlaybackMode() || GameRuntimeState.running || GamePresentationState.startLogoCountdownPending || GameUI.isLogoTransitionActive()) return false;
      if (GameRuntimeState.gameOver) return false;
      networkCountdownPending = true;
      networkAdapter()?.setInGame?.(true);
      applyNetworkStartPayload(message);
      GameUI.showCharacterStage({ startLogoCharacters: true, "overlay": true });
      GamePresentationState.startLogoCountdownPending = true;
      setSettingsLocked(true);
      setStatus("LAN 雙方已開始，倒數 3 秒。");
      GameUI.playStartLogoCountdown().then(ready => {
        GamePresentationState.startLogoCountdownPending = false;
        if (!ready || GameRuntimeState.running || GameRuntimeState.gameOver || GameReplay.isPlaybackMode()) {
          if (!GameRuntimeState.running && !GameRuntimeState.gameOver) setSettingsLocked(false);
          return;
        }
        if (options.hostStart) {
          startGame({ networkStart: true });
        } else {
          setStatus("LAN 倒數完成，等待 Host 同步開局。");
        }
        updateNetworkStartButton();
      });
      updateNetworkStartButton();
      return true;
    }

    function maybeBeginNetworkHostCountdown() {
      if (!networkAdapter()?.isHost?.() || !networkAdapter()?.hasPeer?.() || !bothNetworkPlayersReady()) return false;
      if (networkCountdownPending || GameRuntimeState.running || GameRuntimeState.gameOver || GamePresentationState.startLogoCountdownPending) return false;
      const payload = currentNetworkStartPayload();
      broadcastNetworkGameMessage(payload);
      return beginNetworkCountdown(payload, { hostStart: true });
    }

    function toggleNetworkReadyFromStartButton() {
      const net = networkAdapter();
      const role = localNetworkRole();
      if (!isNetworkRoomActive() || role !== "host" && role !== "guest") return false;
      if (!net?.hasPeer?.()) {
        setStatus(role === "host" ? "等待 P2 加入 LAN 房間。" : "等待 Host 準備。");
        return true;
      }
      if (networkCountdownPending || GamePresentationState.startLogoCountdownPending) return true;
      networkReadyByRole[role] = !networkReadyByRole[role];
      sendNetworkLobbyState();
      refreshNetworkLobbyPresentation();
      if (networkReadyByRole[role]) {
        setStatus(networkReadyByRole[peerNetworkRole(role)] ? "雙方都已開始，準備倒數。" : "等待對方按開始。");
      } else {
        setStatus("已取消開始。");
      }
      maybeBeginNetworkHostCountdown();
      return true;
    }

    function localNetworkLossFlags(role = localNetworkRole()) {
      return role === "guest"
        ? { playerLost: false, computerLost: true }
        : { playerLost: true, computerLost: false };
    }

    function remoteNetworkLossFlags(role = peerNetworkRole()) {
      return role === "guest"
        ? { playerLost: false, computerLost: true }
        : { playerLost: true, computerLost: false };
    }

    function isNetworkMatchInProgress() {
      return isNetworkRoomActive() && !GameRuntimeState.gameOver && (
        GameRuntimeState.running ||
        GamePresentationState.startLogoCountdownPending ||
        networkCountdownPending ||
        networkAdapter()?.isInGame?.()
      );
    }

    function clearNetworkCountdownState() {
      networkCountdownPending = false;
      GamePresentationState.startLogoCountdownPending = false;
      Dom.startButton.classList.remove("is-network-waiting", "is-network-peer-ready");
    }

    function settleNetworkForfeit(flags, statusText = "LAN 斷線，依投降結算。") {
      if (GameRuntimeState.gameOver) return false;
      clearNetworkCountdownState();
      networkAdapter()?.setInGame?.(false);
      GameReplay.markSurrendered();
      setStatus(statusText);
      endGame(flags.playerLost, flags.computerLost);
      return true;
    }

    function disconnectNetworkRoom() {
      const net = networkAdapter();
      if (!isNetworkRoomActive()) return false;
      const role = localNetworkRole();
      const activeMatch = isNetworkMatchInProgress();
      if (activeMatch) {
        const flags = localNetworkLossFlags(role);
        if (role === "guest") {
          net?.sendGameMessage?.({ type: "forfeit", role });
        }
        settleNetworkForfeit(flags, "已斷線，依投降結算。");
      }
      net?.leaveRoom?.();
      setNetworkOpen(false);
      resetNetworkLobbyState();
      if (!activeMatch && !GameRuntimeState.running && !GameRuntimeState.gameOver && !GameRuntimeState.gameOverSettlementPending) {
        returnToStartScreen();
      }
      setSettingsLocked(false);
      updateSettingsActionMode();
      return true;
    }

    function safeNetworkCell(value) {
      const q = Number(value?.q);
      const r = Number(value?.r);
      if (!Number.isFinite(q) || !Number.isFinite(r)) return null;
      return nearestInsideCell({ q, r });
    }

    function safeNetworkDirection(value) {
      const direction = Number(value);
      return Number.isInteger(direction) && direction >= 0 && direction < GameConfig.directions.length ? direction : null;
    }

    function safeNetworkAttackOptions(options = {}) {
      const nextOptions = {};
      const aimDirection = safeNetworkDirection(options.aimDirection);
      const aimOrigin = safeNetworkCell(options.aimOrigin);
      if (aimDirection !== null) nextOptions.aimDirection = aimDirection;
      if (aimOrigin) nextOptions.aimOrigin = aimOrigin;
      return nextOptions;
    }

    function sendNetworkInput(input) {
      const net = networkAdapter();
      if (!net?.isGuest?.()) return false;
      net.setInGame?.(true);
      return net.sendInput(input);
    }

    function broadcastNetworkGameMessage(payload) {
      const net = networkAdapter();
      if (!net?.isHost?.()) return false;
      return net.sendGameMessage(payload);
    }

    function broadcastNetworkSnapshot(now = performance.now(), force = false, final = false, result = {}) {
      if (!isNetworkHostActive() || !GameRuntimeState.snake || !GameRuntimeState.computerSnake) return;
      const snapshotIntervalMs = Number(networkAdapter()?.snapshotIntervalMs?.()) || 100;
      if (!force && now - lastNetworkSnapshotAt < snapshotIntervalMs) return;
      lastNetworkSnapshotAt = now;
      networkAdapter()?.setInGame?.(!final);
      broadcastNetworkGameMessage({
        type: final ? "end" : "snapshot",
        force: Boolean(force),
        snapshot: GameReplay.createSnapshot(now, final),
        ...result
      });
    }

    function broadcastNetworkStart(now = performance.now()) {
      if (!isNetworkHostActive()) return;
      lastNetworkSnapshotAt = now;
      networkAdapter()?.setInGame?.(true);
      resetNetworkReadyState();
      broadcastNetworkGameMessage({
        type: "start",
        snapshot: GameReplay.createSnapshot(now, true)
      });
      setStatus("LAN match started. Host controls P1; guest controls P2.");
    }

    function applyNetworkDirectionInput(direction) {
      const nextDirection = safeNetworkDirection(direction);
      if (nextDirection === null || !GameRuntimeState.computerSnake?.length) return false;
      if (!canComputerTurn(nextDirection)) return false;
      GameRuntimeState.computerDir = nextDirection;
      updateHud();
      return true;
    }

    function applyNetworkAttackInput(input = {}) {
      if (!GameRuntimeState.running || GameRuntimeState.paused || GameRuntimeState.gameOver || !GameRuntimeState.computerSnake?.length || !GameRuntimeState.snake?.length) return false;
      const profile = input.profile === "small" ? "small" : "big";
      const direction = safeNetworkDirection(input.direction);
      const options = safeNetworkAttackOptions(input.options);
      if (direction !== null) {
        options.aimDirection = direction;
        options.aimOrigin = { ...GameRuntimeState.computerSnake[0] };
      }
      const target = safeNetworkCell(input.target) || GameRuntimeState.snake[0];
      const launched = launchAttack("computer", target, performance.now(), profile, options);
      if (launched) {
        setStatus(profile === "small" ? "P2 LAN attack fired." : "P2 LAN big attack fired.");
        broadcastNetworkSnapshot(performance.now(), true);
      }
      return launched;
    }

    function applyNetworkInput(input = {}) {
      if (!isNetworkHostActive()) return;
      if (input.kind === "direction") {
        applyNetworkDirectionInput(input.direction);
        return;
      }
      if (input.kind === "attack" || input.kind === "attack-direction") {
        applyNetworkAttackInput(input);
      }
    }

    function applyNetworkSnapshotMessage(message = {}) {
      if (!isNetworkGuestActive() || !message.snapshot) return;
      const final = message.type === "end";
      if (final && GameRuntimeState.gameOver) {
        networkAdapter()?.setInGame?.(false);
        resetNetworkReadyState();
        return;
      }
      networkAdapter()?.setInGame?.(!final);
      clearNetworkCountdownState();
      GameRuntimeState.running = false;
      GameRuntimeState.paused = false;
      GameRuntimeState.gameOver = false;
      GameRuntimeState.computerBattleMode = false;
      GameRuntimeState.playerAutoMode = false;
      GameRuntimeState.computerBattleManualOverride = false;
      GameRuntimeState.relayMode = false;
      setSettingsLocked(!final);
      Dom.overlay.classList.remove("show");
      GameUI.showCharacterStage({ rebuild: false, "overlay": false });
      GameReplay.applySnapshot(message.snapshot, {
        playerCharacterId: message.snapshot.playerCharacterId,
        computerCharacterId: message.snapshot.computerCharacterId,
        settings: { gridSize: message.snapshot.gridSize }
      });
      if (final) {
        const fallbackPlayerLost = (GameRuntimeState.playerHp || 0) <= 0;
        const fallbackComputerLost = (GameRuntimeState.computerHp || 0) <= 0;
        const playerLost = typeof message.playerLost === "boolean" ? message.playerLost : fallbackPlayerLost;
        const computerLost = typeof message.computerLost === "boolean" ? message.computerLost : fallbackComputerLost;
        if (message.surrendered) GameReplay.markSurrendered();
        endGame(playerLost, computerLost);
        resetNetworkReadyState();
        setStatus("LAN match ended.");
        return;
      }
      setStatus(message.type === "start" ? "LAN match started. You control P2." : "LAN match: you control P2.");
    }

    function applyNetworkLobbyMessage(message = {}, fromRole = null) {
      const role = fromRole === "guest" ? "guest" : fromRole === "host" ? "host" : null;
      if (!role) return;
      if (role === "host" && typeof message.roleReveal === "boolean") {
        networkRoleReveal = message.roleReveal;
        if (Dom.networkRevealRolesInput) Dom.networkRevealRolesInput.checked = networkRoleReveal;
      }
      if (typeof message.ready === "boolean") networkReadyByRole[role] = message.ready;
      if (message.choice) applyNetworkChoice(role, message.choice);
      refreshNetworkLobbyPresentation();
      maybeBeginNetworkHostCountdown();
    }

    function handleNetworkStateMessage(message = {}) {
      const lobbyOpen = !GameRuntimeState.running &&
        !GamePresentationState.startLogoCountdownPending &&
        !GameRuntimeState.gameOverSettlementPending &&
        !networkAdapter()?.isInGame?.() &&
        message.lifecycle !== "running";
      if (message.event === "room-created") {
        networkRoleReveal = Boolean(Dom.networkRevealRolesInput?.checked);
        resetNetworkLobbyState({ preserveRoleReveal: true });
        applyNetworkRealMode();
        networkLobbyChoices[localNetworkRole()] = cloneNetworkChoiceForRole(localNetworkRole());
        sendNetworkLobbyState();
      }
      if (message.event === "room-joined") {
        resetNetworkLobbyState();
        applyNetworkRealMode();
        networkLobbyChoices[localNetworkRole()] = cloneNetworkChoiceForRole(localNetworkRole());
        sendNetworkLobbyState();
      }
      if (message.event === "peer-state") {
        if (!networkAdapter()?.hasPeer?.()) networkReadyByRole.guest = false;
        if (lobbyOpen && networkAdapter()?.hasPeer?.()) sendNetworkLobbyState();
        if (lobbyOpen && networkAdapter()?.hasPeer?.()) showNetworkStartPage();
      }
      if (message.event === "peer-joined") {
        networkReadyByRole.guest = false;
        if (lobbyOpen) sendNetworkLobbyState();
        if (lobbyOpen) showNetworkStartPage();
      }
      if (message.event === "room-left") {
        resetNetworkLobbyState();
      }
      refreshNetworkLobbyPresentation();
      if (!GameRuntimeState.running && !GamePresentationState.startLogoCountdownPending && !GameRuntimeState.gameOverSettlementPending) {
        setSettingsLocked(false);
      }
    }

    function handleNetworkDisconnectMessage(message = {}, fromRole = null) {
      const activeMatch = message.wasInGame || isNetworkMatchInProgress();
      const role = message.local ? message.role || localNetworkRole() : message.role || fromRole || peerNetworkRole();
      networkAdapter()?.setInGame?.(false);
      clearNetworkCountdownState();
      if (activeMatch && !GameRuntimeState.gameOver) {
        const flags = message.local ? localNetworkLossFlags(role) : remoteNetworkLossFlags(role);
        settleNetworkForfeit(flags, message.local ? "LAN 連線中斷，依投降結算。" : "對手斷線，依投降結算。");
      }
      setNetworkOpen(false);
      resetNetworkLobbyState();
      if (!activeMatch && !GameRuntimeState.running && !GameRuntimeState.gameOver && !GameRuntimeState.gameOverSettlementPending) {
        returnToStartScreen();
      }
      setSettingsLocked(false);
      updateSettingsActionMode();
    }

    function handleNetworkCountdownMessage(message = {}, fromRole = null) {
      if (!isNetworkGuestActive()) return;
      networkReadyByRole.host = true;
      networkReadyByRole.guest = true;
      if (fromRole === "host" && typeof message.roleReveal === "boolean") networkRoleReveal = message.roleReveal;
      beginNetworkCountdown(message, { hostStart: false });
    }

    function handleNetworkForfeitMessage(message = {}, fromRole = null) {
      if (GameRuntimeState.gameOver) return;
      const role = message.role || fromRole || peerNetworkRole();
      const flags = remoteNetworkLossFlags(role);
      settleNetworkForfeit(flags, "對手斷線，依投降結算。");
    }

    function handleNetworkGameMessage(message = {}, fromRole = null) {
      if (message.type === "network-state") {
        handleNetworkStateMessage(message);
        return;
      }
      if (message.type === "disconnect") {
        handleNetworkDisconnectMessage(message, fromRole);
        return;
      }
      if (message.type === "lobby") {
        applyNetworkLobbyMessage(message, fromRole);
        return;
      }
      if (message.type === "countdown") {
        handleNetworkCountdownMessage(message, fromRole);
        return;
      }
      if (message.type === "forfeit") {
        handleNetworkForfeitMessage(message, fromRole);
        return;
      }
      if (message.type === "input") {
        applyNetworkInput(message.input);
        return;
      }
      if (message.type === "start" || message.type === "snapshot" || message.type === "end") {
        applyNetworkSnapshotMessage(message);
      }
    }

    networkAdapter()?.onGameMessage?.(handleNetworkGameMessage);
    GameUI.onPortraitChoiceChanged = handleLocalNetworkChoiceChanged;

    function sandwormUndergroundAlpha(owner, now) {
      if (GameUI.characterFor(owner).id !== "sandworm") return 1;
      const armorFrom = owner === "player" ? GameRuntimeState.playerSandwormArmorFrom : GameRuntimeState.computerSandwormArmorFrom;
      const armorUntil = owner === "player" ? GameRuntimeState.playerSandwormArmorUntil : GameRuntimeState.computerSandwormArmorUntil;
      const from = owner === "player" ? GameRuntimeState.playerUndergroundFrom : GameRuntimeState.computerUndergroundFrom;
      const until = owner === "player" ? GameRuntimeState.playerUndergroundUntil : GameRuntimeState.computerUndergroundUntil;
      if (from && now >= from && now <= until) return 0;
      if (armorFrom && now >= armorFrom && now <= armorUntil) {
        const fadeTargetAt = from && from > armorFrom ? from : armorFrom + 500;
        if (now < fadeTargetAt) {
          const fadeProgress = Math.max(0, Math.min(1, (now - armorFrom) / Math.max(1, fadeTargetAt - armorFrom)));
          return 1 - fadeProgress * 0.55;
        }
        if (until && now > until) {
          const fadeProgress = Math.max(0, Math.min(1, (now - until) / Math.max(1, armorUntil - until)));
          return 0.45 + fadeProgress * 0.55;
        }
        return 0.45;
      }
      if (!from || now < from || now > until) return 1;
      const fadeMs = 120;
      const fadeIn = Math.min(1, Math.max(0, (now - from) / fadeMs));
      const fadeOut = Math.min(1, Math.max(0, (until - now) / fadeMs));
      return 1 - Math.min(fadeIn, fadeOut);
    }

    function isOwnerSandwormArmored(owner, now) {
      if (GameUI.characterFor(owner).id !== "sandworm") return false;
      const from = owner === "player" ? GameRuntimeState.playerSandwormArmorFrom : GameRuntimeState.computerSandwormArmorFrom;
      const until = owner === "player" ? GameRuntimeState.playerSandwormArmorUntil : GameRuntimeState.computerSandwormArmorUntil;
      return Boolean(from && now >= from && now <= until);
    }

    function isOwnerDamageImmune(owner, now) {
      return GameAI.isOwnerUnderground(owner, now);
    }

    function clearOwnerAbnormalStatus(owner, now) {
      if (owner === "player") {
        GameRuntimeState.playerStunUntil = Math.min(GameRuntimeState.playerStunUntil, now);
        GameRuntimeState.playerSlowUntil = Math.min(GameRuntimeState.playerSlowUntil, now);
        GameRuntimeState.playerCollisionParalysisMs = 0;
        GameRuntimeState.playerVulnerable = false;
      } else {
        GameRuntimeState.computerStunUntil = Math.min(GameRuntimeState.computerStunUntil, now);
        GameRuntimeState.computerSlowUntil = Math.min(GameRuntimeState.computerSlowUntil, now);
        GameRuntimeState.computerCollisionParalysisMs = 0;
        GameRuntimeState.computerVulnerable = false;
      }
    }

    function refreshSandwormProtections(now) {
      ["player", "computer"].forEach(owner => {
        if (isOwnerSandwormArmored(owner, now)) clearOwnerAbnormalStatus(owner, now);
      });
    }

    function canTurn(newDir) {
      return GameRuntimeState.snake.length < 2 || (newDir + 3) % 6 !== GameRuntimeState.dir;
    }

    function canComputerTurn(newDir) {
      return GameRuntimeState.computerSnake.length < 2 || (newDir + 3) % 6 !== GameRuntimeState.computerDir;
    }

    function canOwnerTurn(owner, newDir) {
      if (owner === "player") return GameRuntimeState.snake.length < 2 || (newDir + 3) % 6 !== GameRuntimeState.dir;
      return canComputerTurn(newDir);
    }

    function hexDistance(a, b) {
      return GameRules.hexDistance(a, b);
    }

function setNetworkRoleReveal(value) {
  networkRoleReveal = value;
}

function setNetworkCountdownPending(value) {
  networkCountdownPending = value;
}


export {
  applyNetworkAttackInput,
  applyNetworkChoice,
  applyNetworkDirectionInput,
  applyNetworkInput,
  applyNetworkLobbyMessage,
  applyNetworkRealMode,
  applyNetworkSnapshotMessage,
  applyNetworkStartCharacters,
  applyNetworkStartPayload,
  applyNetworkStartSettings,
  beginNetworkCountdown,
  bothNetworkPlayersReady,
  broadcastNetworkGameMessage,
  broadcastNetworkSnapshot,
  broadcastNetworkStart,
  canComputerTurn,
  canOwnerTurn,
  canTurn,
  clearGameOverSettlementTimer,
  clearNetworkCountdownState,
  clearOwnerAbnormalStatus,
  clearRelayRestartTimer,
  cloneNetworkChoiceForRole,
  currentNetworkStartPayload,
  disconnectNetworkRoom,
  handleLocalNetworkChoiceChanged,
  handleNetworkCountdownMessage,
  handleNetworkDisconnectMessage,
  handleNetworkForfeitMessage,
  handleNetworkGameMessage,
  handleNetworkStateMessage,
  hexDistance,
  isNetworkGuestActive,
  isNetworkHostActive,
  isNetworkMatchInProgress,
  isNetworkRoomActive,
  isOwnerDamageImmune,
  isOwnerSandwormArmored,
  lastNetworkSnapshotAt,
  localNetworkLossFlags,
  localNetworkOwner,
  localNetworkRole,
  maybeBeginNetworkHostCountdown,
  networkAdapter,
  networkCountdownPending,
  networkLobbyChoices,
  networkOwnerIsLocal,
  networkReadyByRole,
  networkRoleReveal,
  networkStartSettings,
  ownerForNetworkRole,
  peerNetworkRole,
  refreshNetworkLobbyPresentation,
  refreshSandwormProtections,
  remoteNetworkLossFlags,
  resetNetworkLobbyState,
  resetNetworkReadyState,
  resetRelayScore,
  resolveNetworkCharactersForStart,
  safeNetworkAttackOptions,
  safeNetworkCell,
  safeNetworkDirection,
  sandwormUndergroundAlpha,
  sendNetworkInput,
  sendNetworkLobbyState,
  setComputerBattleManualOverride,
  setNetworkCountdownPending,
  setNetworkRoleReveal,
  setPlayerAutoMode,
  setRelayMode,
  settleNetworkForfeit,
  showNetworkStartPage,
  toggleNetworkReadyFromStartButton,
  updateAutoBattleControls,
  updateNetworkLobbyControls,
  updateNetworkStartButton,
  updateRelayControls
};
