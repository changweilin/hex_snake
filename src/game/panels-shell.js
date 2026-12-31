import { Dom, GameAbout, GameReplay, GameRuntimeState, GameUI } from "./context.js";
import { setStatus, skipLogoTransition } from "./match-hud.js";
import { disconnectNetworkRoom, isNetworkRoomActive, networkAdapter, resetNetworkLobbyState, setComputerBattleManualOverride, setPlayerAutoMode } from "./network-session.js";
import { saveGmSettings, setGmMode, setPendingDirectionKeybind, setSettingsLocked, updateSettingsActionMode } from "./settings-profiles.js";
import { currentSettingsPage, setSettingsPageTransition, togglePause, updateSettingsPanelState } from "./simulation-input.js";

    function closeRulesPanelForOverlay() {
      if (Dom.rulesModal.hidden) return;
      Dom.rulesModal.hidden = true;
      Dom.rulesButton.setAttribute("aria-expanded", "false");
    }

    function closeWaitingHostNetworkRoom() {
      const closed = networkAdapter()?.closeWaitingHostRoom?.() === true;
      if (!closed) return false;
      resetNetworkLobbyState();
      setSettingsLocked(false);
      updateSettingsActionMode();
      return true;
    }

    function setSettingsOpen(open, options = {}) {
      const previousPage = currentSettingsPage();
      if (open && !Dom.networkContent.hidden) closeWaitingHostNetworkRoom();
      Dom.settingsContent.hidden = !open;
      if (!open) setPendingDirectionKeybind(null);
      if (open) {
        closeRulesPanelForOverlay();
        Dom.gmContent.hidden = true;
        Dom.networkContent.hidden = true;
        setSettingsPageTransition(Dom.settingsContent, options.direction || (previousPage === "gm" ? "prev" : ""));
        if (options.focus !== false) Dom.settingsCloseButton.focus();
      }
      updateSettingsPanelState();
    }

    function toggleSettings() {
      if (Dom.settingsToggle.disabled || GameRuntimeState.running) return;
      const settingsPagesOpen = !Dom.settingsContent.hidden || !Dom.gmContent.hidden;
      if (settingsPagesOpen) {
        setSettingsOpen(false);
        setGmOpen(false);
        return;
      }
      setSettingsOpen(true);
    }

    function setGmOpen(open, options = {}) {
      const previousPage = currentSettingsPage();
      if (open && isNetworkRoomActive()) {
        Dom.gmContent.hidden = true;
        updateSettingsPanelState();
        setStatus("LAN 連線中鎖定 GM 設定，採用真實模式。");
        return;
      }
      Dom.gmContent.hidden = !open;
      if (open && !GameRuntimeState.running) {
        closeRulesPanelForOverlay();
        Dom.settingsContent.hidden = true;
        Dom.networkContent.hidden = true;
        setPendingDirectionKeybind(null);
        setGmMode(true);
        saveGmSettings();
        setSettingsPageTransition(Dom.gmContent, options.direction || (previousPage === "settings" ? "next" : ""));
        if (options.focus !== false) Dom.gmCloseButton.focus();
      }
      updateSettingsPanelState();
    }

    function setNetworkOpen(open) {
      if (!open && !Dom.networkContent.hidden) closeWaitingHostNetworkRoom();
      Dom.networkContent.hidden = !open;
      if (open) {
        closeRulesPanelForOverlay();
        Dom.settingsContent.hidden = true;
        Dom.gmContent.hidden = true;
        setPendingDirectionKeybind(null);
        Dom.networkCloseButton.focus();
      }
      updateSettingsPanelState();
    }

    function toggleNetworkSettings() {
      if (isNetworkRoomActive()) {
        disconnectNetworkRoom();
        return;
      }
      if (GameRuntimeState.running && !GameRuntimeState.gameOver && !GameReplay.isPlaybackMode()) {
        if (GameRuntimeState.computerBattleMode) setComputerBattleManualOverride(!GameRuntimeState.computerBattleManualOverride);
        else setPlayerAutoMode(!GameRuntimeState.playerAutoMode);
        return;
      }
      if (Dom.networkToggle.disabled || GameRuntimeState.running) return;
      setNetworkOpen(Dom.networkToggle.getAttribute("aria-expanded") !== "true");
    }

    let settingsPageSwipe = null;
    let settingsPageSuppressClickUntil = 0;
    const settingsPageSwipeStartDistance = 12;
    const settingsPageSwipeDistance = 64;

    function isSettingsInteractiveTarget(target) {
      return Boolean(target?.closest?.(
        "a, button, input, label, select, textarea, [contenteditable='true'], [role='button'], [role='tab']"
      ));
    }

    function beginSettingsPageSwipe(event, page) {
      if (event.button !== undefined && event.button !== 0) return;
      settingsPageSwipe = {
        pointerId: event.pointerId,
        page,
        startX: event.clientX,
        startY: event.clientY,
        dragging: false
      };
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // Pointer capture is best effort; the gesture still works without it.
      }
    }

    function moveSettingsPageSwipe(event) {
      if (!settingsPageSwipe || event.pointerId !== settingsPageSwipe.pointerId) return;
      const dx = event.clientX - settingsPageSwipe.startX;
      const dy = event.clientY - settingsPageSwipe.startY;
      if (!settingsPageSwipe.dragging) {
        const horizontal = Math.abs(dx) >= settingsPageSwipeStartDistance && Math.abs(dx) > Math.abs(dy) * 1.15;
        if (!horizontal) return;
        settingsPageSwipe.dragging = true;
      }
      settingsPageSuppressClickUntil = performance.now() + 450;
      event.preventDefault();
      event.stopPropagation();
    }

    function finishSettingsPageSwipe(event) {
      if (!settingsPageSwipe || event.pointerId !== settingsPageSwipe.pointerId) return;
      const swipe = settingsPageSwipe;
      settingsPageSwipe = null;
      const dx = event.clientX - swipe.startX;
      const dy = event.clientY - swipe.startY;
      const shouldSwitch = Math.abs(dx) >= settingsPageSwipeDistance && Math.abs(dx) > Math.abs(dy) * 1.25;
      if (!swipe.dragging && !shouldSwitch) return;
      settingsPageSuppressClickUntil = performance.now() + 450;
      event.preventDefault();
      event.stopPropagation();
      if (!shouldSwitch) return;
      if (swipe.page === "settings" && dx < 0) setGmOpen(true, { direction: "next", focus: false });
      if (swipe.page === "gm" && dx > 0) setSettingsOpen(true, { direction: "prev", focus: false });
    }

    function cancelSettingsPageSwipe(event) {
      if (!settingsPageSwipe || event.pointerId !== settingsPageSwipe.pointerId) return;
      if (settingsPageSwipe.dragging) settingsPageSuppressClickUntil = performance.now() + 450;
      settingsPageSwipe = null;
    }

    function suppressSettingsPageClickAfterDrag(event) {
      if (performance.now() > settingsPageSuppressClickUntil) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
    }

    function handlePlatformBackButton() {
      if (!Dom.rulesModal.hidden) {
        GameUI.closeRulesModal();
        return true;
      }
      if (GameUI.isTutorialOpen()) {
        GameUI.finishTutorial(true);
        return true;
      }
      if (!Dom.replayModal.hidden) {
        GameReplay.closeModal();
        return true;
      }
      if (!Dom.versionModal.hidden) {
        GameAbout.closeModal();
        return true;
      }
      if (!Dom.portraitLightbox.hidden) {
        GameUI.closePortraitLightbox();
        return true;
      }
      if (!Dom.settingsContent.hidden || !Dom.gmContent.hidden || !Dom.networkContent.hidden) {
        setSettingsOpen(false);
        setGmOpen(false);
        setNetworkOpen(false);
        return true;
      }
      if (GameUI.isLogoTransitionActive()) {
        return Boolean(skipLogoTransition());
      }
      if (GameReplay.isPlaybackMode()) {
        GameReplay.exitPlayback();
        return true;
      }
      if (GameRuntimeState.running && !GameRuntimeState.gameOver) {
        if (!GameRuntimeState.paused) {
          togglePause();
          return true;
        }
        return false;
      }
      return false;
    }


export {
  beginSettingsPageSwipe,
  cancelSettingsPageSwipe,
  closeRulesPanelForOverlay,
  closeWaitingHostNetworkRoom,
  finishSettingsPageSwipe,
  handlePlatformBackButton,
  isSettingsInteractiveTarget,
  moveSettingsPageSwipe,
  setGmOpen,
  setNetworkOpen,
  setSettingsOpen,
  settingsPageSuppressClickUntil,
  settingsPageSwipe,
  settingsPageSwipeDistance,
  settingsPageSwipeStartDistance,
  suppressSettingsPageClickAfterDrag,
  toggleNetworkSettings,
  toggleSettings
};
