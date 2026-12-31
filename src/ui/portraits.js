import { logoTransitionClassNames } from "./logo-transition.js";
import { resultLineForCharacter } from "./combat-hud.js";

export function normalizeNetworkIntroState(state = {}) {
  const ownOwner = state.ownOwner === "computer" ? "computer" : "player";
  return {
    active: Boolean(state.active),
    ownOwner,
    revealOpponent: Boolean(state.revealOpponent),
    knownChoices: {
      player: state.knownChoices?.player !== false,
      computer: state.knownChoices?.computer !== false,
    },
  };
}

export function createPortraitsController({
  uiDom,
  uiRegistry,
  uiGame,
  uiAudio,
  uiStorage,
  randomCharacterChoiceId,
  portraitVariantModes,
  portraitVariantLabels,
  defaultPortraitVariantMode,
  characterStyle,
  fighterPortraitImage,
  fighterArt,
  formatIntroMotto,
  characterStoryMarkup,
  isLogoTransitionActive,
  updateResultSharePanel,
  getCharacters,
  getCharacterById,
  isRunning,
  isGameOver,
  getIntroDetailsOpen,
  setIntroDetailsOpen,
  getSelectedPortraitOwner,
  setSelectedPortraitOwner,
  getPortraitLightboxOwner,
  setPortraitLightboxOwner,
  getPortraitVariantMode,
  setPortraitVariantModeValue,
  getNetworkIntroState,
  setNetworkIntroStateValue,
  setPlayerChoice,
  setComputerChoice,
}) {
  function setOverlayChromeVisible(visible) {
    uiDom.overlay.classList.remove(
      "intro-details",
      "tutorial-open",
      "is-session-modal",
      ...logoTransitionClassNames(),
    );
    uiDom.overlayTitle.hidden = !visible;
    uiDom.overlayText.hidden = !visible;
    uiDom.startButton.hidden = !visible;
    const hideModes = !visible || (isRunning() && !isGameOver());
    uiDom.computerBattleButton.hidden = hideModes;
    if (uiDom.dailyChallengeButton) uiDom.dailyChallengeButton.hidden = hideModes;
    uiDom.skillTrainingButton.hidden = hideModes;
    uiDom.replayArchiveButton.hidden = true;
    uiDom.introCloseButton.hidden = true;
    updateResultSharePanel();
  }

  function setIntroLobbyChrome() {
    uiDom.overlay.classList.remove(
      "intro-details",
      "tutorial-open",
      ...logoTransitionClassNames(),
    );
    uiDom.overlay.classList.add("is-session-modal");
    uiDom.overlayTitle.hidden = true;
    uiDom.overlayText.hidden = true;
    uiDom.startButton.hidden = false;
    uiDom.computerBattleButton.hidden = false;
    if (uiDom.dailyChallengeButton) uiDom.dailyChallengeButton.hidden = false;
    uiDom.skillTrainingButton.hidden = false;
    uiDom.replayArchiveButton.hidden = true;
    uiDom.introCloseButton.hidden = true;
    uiDom.startButton.textContent = "開始";
    updateResultSharePanel();
  }

  function setIntroDetailsChrome() {
    uiDom.overlay.classList.add("intro-details");
    uiDom.overlay.classList.remove(
      "tutorial-open",
      "is-session-modal",
      ...logoTransitionClassNames(),
    );
    uiDom.overlayTitle.hidden = true;
    uiDom.overlayText.hidden = true;
    uiDom.startButton.hidden = true;
    uiDom.computerBattleButton.hidden = true;
    if (uiDom.dailyChallengeButton) uiDom.dailyChallengeButton.hidden = true;
    uiDom.skillTrainingButton.hidden = true;
    uiDom.replayArchiveButton.hidden = true;
    uiDom.introCloseButton.hidden = false;
    updateResultSharePanel();
  }

  function setCharacterStageOverlayMode(active) {
    uiDom.characterStage.classList.toggle(
      "is-overlay-visible",
      Boolean(active),
    );
  }

  function buildCharacterStage(options = {}) {
    uiDom.characterStage.innerHTML = ["player", "computer"]
      .map((owner) => {
        const character = options.startLogoCharacters
          ? uiRegistry.startLogoCharacterFor(owner)
          : uiRegistry.characterFor(owner);
        const holdHint = owner === "player" ? ' title="長按施放攻擊"' : "";
        return `
          <div class="fighter-card" data-owner="${owner}" style="${characterStyle(character, owner)}">
            <div class="fighter-module ${owner === "player" ? "is-actionable" : ""}" data-module="${owner}" data-owner-mark="${uiRegistry.ownerMeta(owner).mark}"${holdHint}>
              <div class="fighter-module-clip">
                ${fighterPortraitImage(character, "idle")}
              </div>
            </div>
            <div class="attack-callout" data-attack-callout="${owner}" aria-live="polite"></div>
          </div>
        `;
      })
      .join("");
  }

  function showCharacterStage(options = {}) {
    if (options.rebuild !== false || !uiDom.characterStage.innerHTML) {
      buildCharacterStage(options);
    }
    uiDom.characterStage.hidden = false;
    setCharacterStageOverlayMode(options.overlay);
  }

  function hideCharacterStage() {
    uiDom.characterStage.hidden = true;
    setCharacterStageOverlayMode(false);
  }

  function renderWinnerPortrait(
    owner,
    playerLost = false,
    computerLost = false,
  ) {
    setOverlayChromeVisible(true);
    if (!owner && !playerLost && !computerLost) {
      uiDom.winnerPortrait.hidden = true;
      uiDom.winnerPortrait.innerHTML = "";
      uiDom.characterStage.hidden = false;
      setCharacterStageOverlayMode(false);
      return;
    }
    const playerPose = owner === "player" ? "victory" : "defeat";
    const computerPose = owner === "computer" ? "victory" : "defeat";
    const playerCharacter = uiRegistry.characterFor("player");
    const computerCharacter = uiRegistry.characterFor("computer");
    const playerResult = owner
      ? owner === "player"
        ? "P1 勝利"
        : "P1 敗北"
      : "P1 平手";
    const computerResult = owner
      ? owner === "computer"
        ? "P2 勝利"
        : "P2 敗北"
      : "P2 平手";
    uiDom.overlay.classList.add("is-session-modal");
    uiDom.winnerPortrait.hidden = false;
    hideCharacterStage();
    uiDom.winnerPortrait.innerHTML = `
        <div class="portrait-pair result-pair">
          <div class="result-entry ${owner === "player" ? "is-winner" : ""} ${playerPose === "defeat" ? "is-defeated" : ""}" data-owner="player" data-result-owner="player" title="選擇 P1 角色" style="${characterStyle(playerCharacter, "player")}">
            <div class="fighter-portrait result-portrait ${owner === "player" ? "is-winner" : ""} ${playerPose === "defeat" ? "is-defeated" : ""}" data-owner="player" data-owner-mark="${uiRegistry.ownerMeta("player").mark}">
              <span class="result-badge">${playerResult}</span>
              ${fighterArt(playerCharacter, playerPose, true)}
            </div>
            <span class="result-quote">「${resultLineForCharacter(playerCharacter, playerPose)}」</span>
          </div>
          <div class="result-entry ${owner === "computer" ? "is-winner" : ""} ${computerPose === "defeat" ? "is-defeated" : ""}" data-owner="computer" data-result-owner="computer" title="選擇 P2 角色" style="${characterStyle(computerCharacter, "computer")}">
            <div class="fighter-portrait result-portrait ${owner === "computer" ? "is-winner" : ""} ${computerPose === "defeat" ? "is-defeated" : ""}" data-owner="computer" data-owner-mark="${uiRegistry.ownerMeta("computer").mark}">
              <span class="result-badge">${computerResult}</span>
              ${fighterArt(computerCharacter, computerPose, true)}
            </div>
            <span class="result-quote">「${resultLineForCharacter(computerCharacter, computerPose)}」</span>
          </div>
        </div>
      `;
  }

  function isNetworkOpponentOwner(owner) {
    const net = getNetworkIntroState();
    return net.active && owner !== net.ownOwner;
  }

  function shouldHideNetworkOwner(owner) {
    if (!isNetworkOpponentOwner(owner)) return false;
    const net = getNetworkIntroState();
    return !net.revealOpponent || net.knownChoices[owner] === false;
  }

  function networkHiddenPortraitMarkup(owner) {
    return `
        <div class="fighter-portrait is-random is-network-hidden" data-owner="${owner}" data-owner-mark="${uiRegistry.ownerMeta(owner).mark}" style="${characterStyle({
          color: uiRegistry.ownerMeta(owner).color,
          line: uiRegistry.ownerMeta(owner).line,
          accent: "#fbbf24",
        }, owner)}">
          <span class="fighter-avatar-image random-portrait-mark" aria-hidden="true">?</span>
        </div>
      `;
  }

  function renderIntroPortraits(showDetails = getIntroDetailsOpen()) {
    setIntroDetailsOpen(showDetails);
    const net = getNetworkIntroState();
    if (net.active && getSelectedPortraitOwner() !== net.ownOwner) {
      setSelectedPortraitOwner(net.ownOwner);
    }
    const selectedPortraitOwner = getSelectedPortraitOwner();
    if (showDetails) setIntroDetailsChrome();
    else setIntroLobbyChrome();
    const selectedCharacter = uiRegistry.selectedCharacterFor(
      selectedPortraitOwner,
    );
    uiDom.winnerPortrait.hidden = false;
    hideCharacterStage();
    uiDom.characterStage.innerHTML = "";
    if (!showDetails) {
      uiDom.winnerPortrait.innerHTML = `
          <div class="intro-avatar-gate">
            ${["player", "computer"]
              .map((owner) => {
                const hideNetworkOwner = shouldHideNetworkOwner(owner);
                const networkLocked = isNetworkOpponentOwner(owner);
                const character = hideNetworkOwner
                  ? null
                  : uiRegistry.selectedCharacterFor(owner);
                const isRandomChoice = uiRegistry.isRandomCharacterChoice(owner);
                const logoCharacter = isRandomChoice
                  ? null
                  : uiRegistry.startLogoCharacterFor(owner);
                const label = owner === "player" ? "P1" : "P2";
                const displayName = hideNetworkOwner
                  ? "?"
                  : character
                    ? character.name
                    : "隨機選擇";
                const motto = hideNetworkOwner
                  ? "?"
                  : character?.motto || "開局抽選，答案稍後揭曉。";
                const introAttrs = networkLocked
                  ? `aria-label="${label} 角色由對手選擇" aria-disabled="true"`
                  : `role="button" tabindex="0" data-open-intro="${owner}" aria-label="開啟${label}角色選擇"`;
                return `
                <div class="intro-avatar-button ${networkLocked ? "is-network-locked" : ""}" data-owner="${owner}" style="${characterStyle(
                  character || {
                    color: uiRegistry.ownerMeta(owner).color,
                    line: uiRegistry.ownerMeta(owner).line,
                    accent: "#fbbf24",
                  },
                  owner,
                )}" ${introAttrs}>
                  <div class="portrait-card-controls" data-portrait-swipe-owner="${owner}">
                    ${hideNetworkOwner ? networkHiddenPortraitMarkup(owner) : character ? `<div class="fighter-portrait" data-owner="${owner}" data-owner-mark="${uiRegistry.ownerMeta(owner).mark}">${fighterArt(character, "intro", true, "small")}</div>` : uiRegistry.randomPortraitMarkup(owner)}
                  </div>
                  <div class="portrait-label-controls intro-avatar-label-controls">
                    ${networkLocked ? "" : `<button class="secondary portrait-arrow portrait-label-arrow" type="button" data-portrait-owner="${owner}" data-portrait-shift="-1" aria-label="${uiRegistry.ownerMeta(owner).label} 上一位">‹</button>`}
                    <span class="intro-avatar-label"><span class="owner-name ${owner === "player" ? "is-p1" : "is-p2"}">${uiRegistry.ownerMeta(owner).label}</span> · ${displayName}</span>
                    ${networkLocked ? "" : `<button class="secondary portrait-arrow portrait-label-arrow" type="button" data-portrait-owner="${owner}" data-portrait-shift="1" aria-label="${uiRegistry.ownerMeta(owner).label} 下一位">›</button>`}
                  </div>
                  <p class="intro-avatar-motto ${character && !hideNetworkOwner ? "" : "is-placeholder"}">${formatIntroMotto(motto, { singleLine: !character || hideNetworkOwner })}</p>
                  ${
                    hideNetworkOwner || isRandomChoice
                      ? `<span class="intro-avatar-logo" aria-hidden="true"><span class="random-portrait-mark intro-avatar-logo-mark">?</span></span>`
                      : `<span class="intro-avatar-logo" aria-hidden="true"><img src="${uiRegistry.avatarUrl(logoCharacter, "sm")}" srcset="${uiRegistry.avatarSrcset(logoCharacter)}" sizes="52px" alt="${logoCharacter.name} 頭像" decoding="async" loading="lazy"></span>`
                  }
                </div>
              `;
              })
              .join("")}
          </div>
        `;
      return;
    }
    uiDom.winnerPortrait.innerHTML = `
        <div class="portrait-select" data-portrait-select>
          <div class="portrait-pair">
          ${["player", "computer"]
            .map((owner) => {
              const hideNetworkOwner = shouldHideNetworkOwner(owner);
              const networkLocked = isNetworkOpponentOwner(owner);
              const character = hideNetworkOwner
                ? null
                : uiRegistry.selectedCharacterFor(owner);
              const label = owner === "player" ? "P1" : "P2";
              const displayName = hideNetworkOwner
                ? "?"
                : character
                  ? character.name
                  : "隨機選擇";
              const optionAttrs = networkLocked
                ? `aria-label="${label} 角色由對手選擇" aria-disabled="true"`
                : `role="button" tabindex="0" data-portrait-owner="${owner}"`;
              return `
                <div class="portrait-option ${owner === selectedPortraitOwner ? "is-selected" : ""} ${networkLocked ? "is-network-locked" : ""}" data-owner="${owner}" ${optionAttrs} style="${characterStyle(
                  character || {
                    color: uiRegistry.ownerMeta(owner).color,
                    line: uiRegistry.ownerMeta(owner).line,
                    accent: "#fbbf24",
                  },
                  owner,
                )}">
                <div class="portrait-card-controls" data-portrait-swipe-owner="${owner}">
                  ${hideNetworkOwner ? networkHiddenPortraitMarkup(owner) : character ? `<div class="fighter-portrait" data-owner="${owner}" data-owner-mark="${uiRegistry.ownerMeta(owner).mark}" data-full-portrait="${owner}">${fighterArt(character, "intro", true, "small")}</div>` : uiRegistry.randomPortraitMarkup(owner)}
                </div>
                <div class="portrait-label-controls">
                  ${networkLocked ? "" : `<button class="secondary portrait-arrow portrait-label-arrow" type="button" data-portrait-owner="${owner}" data-portrait-shift="-1" aria-label="${uiRegistry.ownerMeta(owner).label} 上一位">‹</button>`}
                  <span class="portrait-option-label"><span class="owner-name ${owner === "player" ? "is-p1" : "is-p2"}">${uiRegistry.ownerMeta(owner).label}</span> · ${displayName}</span>
                  ${networkLocked ? "" : `<button class="secondary portrait-arrow portrait-label-arrow" type="button" data-portrait-owner="${owner}" data-portrait-shift="1" aria-label="${uiRegistry.ownerMeta(owner).label} 下一位">›</button>`}
                </div>
              </div>
            `;
            })
            .join("")}
          </div>
          <div class="portrait-controls">
            <button class="secondary portrait-arrow" type="button" data-portrait-shift="-1" aria-label="上一位" onclick="applySelectedPortraitCharacter(-1)">‹</button>
            <div class="portrait-copy" style="${characterStyle(
              selectedCharacter || {
                color: uiRegistry.ownerMeta(selectedPortraitOwner).color,
                line: uiRegistry.ownerMeta(selectedPortraitOwner).line,
                accent: "#fbbf24",
              },
              selectedPortraitOwner,
            )}">
              <small><span class="owner-name ${selectedPortraitOwner === "player" ? "is-p1" : "is-p2"}">${selectedPortraitOwner === "player" ? "P1" : "P2"}</span> 角色</small>
              <strong>${selectedCharacter ? selectedCharacter.name : "隨機選擇"}</strong>
              <span>${selectedCharacter ? `${selectedCharacter.foodLabel}專精` : "開始遊戲時抽選角色"}</span>
              <div class="portrait-story">
                ${selectedCharacter ? characterStoryMarkup(selectedCharacter) : ""}
              </div>
            </div>
            <button class="secondary portrait-arrow" type="button" data-portrait-shift="1" aria-label="下一位" onclick="applySelectedPortraitCharacter(1)">›</button>
          </div>
        </div>
      `;
  }

  function setNetworkIntroState(state = {}) {
    setNetworkIntroStateValue(normalizeNetworkIntroState(state));
    if (
      uiDom.overlay.classList.contains("show") &&
      !uiDom.winnerPortrait.hidden &&
      !uiDom.winnerPortrait.querySelector("[data-result-owner]") &&
      !isLogoTransitionActive()
    ) {
      renderIntroPortraits(getIntroDetailsOpen());
    }
  }

  function selectPortraitOwner(owner) {
    setSelectedPortraitOwner(owner === "computer" ? "computer" : "player");
    renderIntroPortraits(true);
  }

  function setPortraitCharacterForOwner(
    owner,
    characterId,
    showDetails = getIntroDetailsOpen(),
  ) {
    const characterById = getCharacterById();
    if (
      characterId !== randomCharacterChoiceId &&
      !characterById.has(characterId)
    )
      return;
    const targetOwner = owner === "computer" ? "computer" : "player";
    setSelectedPortraitOwner(targetOwner);
    if (targetOwner === "player") {
      setPlayerChoice(characterId);
      if (characterId === randomCharacterChoiceId) {
        uiRegistry.ensureStartLogoRandomCharacterId(targetOwner);
      } else {
        uiRegistry.clearStartLogoRandomCharacterId(targetOwner);
      }
    } else {
      setComputerChoice(characterId);
      if (characterId === randomCharacterChoiceId) {
        uiRegistry.ensureStartLogoRandomCharacterId(targetOwner);
      } else {
        uiRegistry.clearStartLogoRandomCharacterId(targetOwner);
      }
    }
    uiRegistry.syncCharacterInputs();
    uiRegistry.saveCharacterChoices();
    if (characterId !== randomCharacterChoiceId)
      uiRegistry.preloadPortraitsFor(targetOwner);
    renderIntroPortraits(showDetails);
    uiGame.resize();
    if (typeof uiRegistry.onPortraitChoiceChanged === "function") {
      uiRegistry.onPortraitChoiceChanged(targetOwner);
    }
    if (characterId !== randomCharacterChoiceId) {
      uiAudio.playCharacter(owner, "select", {
        character: characterById.get(characterId),
        unlock: true,
      });
    }
  }

  function setSelectedPortraitCharacter(characterId) {
    setPortraitCharacterForOwner(getSelectedPortraitOwner(), characterId);
  }

  function applyPortraitCharacter(
    owner,
    delta,
    showDetails = getIntroDetailsOpen(),
  ) {
    const safeOwner = owner === "computer" ? "computer" : "player";
    const currentId = uiRegistry.characterChoiceFor(safeOwner);
    const choices = [
      randomCharacterChoiceId,
      ...getCharacters().map((character) => character.id),
    ];
    const currentIndex = Math.max(0, choices.indexOf(currentId));
    const nextChoice =
      choices[(currentIndex + delta + choices.length) % choices.length];
    setPortraitCharacterForOwner(safeOwner, nextChoice, showDetails);
  }

  function applySelectedPortraitCharacter(delta) {
    applyPortraitCharacter(getSelectedPortraitOwner(), delta);
  }

  function updatePortraitVariantButtons() {
    const portraitVariantMode = getPortraitVariantMode();
    const currentIndex = portraitVariantModes.indexOf(portraitVariantMode);
    uiDom.portraitLightboxVariantButtons.forEach((button) => {
      const delta = button.dataset.portraitLightboxDirection === "up" ? -1 : 1;
      const nextMode =
        portraitVariantModes[
          (currentIndex + delta + portraitVariantModes.length) %
            portraitVariantModes.length
        ];
      button.textContent = `${delta < 0 ? "↑" : "↓"} ${portraitVariantLabels[nextMode] || nextMode}`;
      button.setAttribute(
        "aria-label",
        `${delta < 0 ? "上一種" : "下一種"}立繪版本：${portraitVariantLabels[nextMode] || nextMode}`,
      );
    });
  }

  function renderPortraitLightbox() {
    const portraitLightboxOwner = getPortraitLightboxOwner();
    const portraitVariantMode = getPortraitVariantMode();
    const character = uiRegistry.characterFor(portraitLightboxOwner);
    uiDom.portraitLightboxImage.src = uiRegistry.portraitUrl(
      character,
      "intro",
      "md",
    );
    uiDom.portraitLightboxImage.srcset = uiRegistry.portraitSrcset(
      character,
      "intro",
    );
    uiDom.portraitLightboxImage.sizes = uiRegistry.portraitSizesAttribute("full");
    uiDom.portraitLightboxImage.alt = character.name;
    uiDom.portraitLightboxImage.dataset.characterId = character.id;
    uiDom.portraitLightboxImage.dataset.portraitVariant = portraitVariantMode;
    uiDom.portraitLightboxCaption.textContent = `${uiRegistry.ownerMeta(portraitLightboxOwner).label} / ${character.name} / ${portraitVariantLabels[portraitVariantMode] || portraitVariantMode}`;
    updatePortraitVariantButtons();
  }

  function rerenderPortraitSurfaces() {
    if (isLogoTransitionActive()) return;
    if (!uiDom.characterStage.hidden) buildCharacterStage();
    if (!uiDom.portraitLightbox.hidden) renderPortraitLightbox();
    if (
      uiDom.overlay.classList.contains("show") &&
      !uiDom.winnerPortrait.hidden
    ) {
      const resultPortraits = uiDom.winnerPortrait.querySelectorAll(
        "[data-result-owner]",
      );
      if (resultPortraits.length) {
        const playerResult = uiDom.winnerPortrait.querySelector(
          '[data-result-owner="player"]',
        );
        const computerResult = uiDom.winnerPortrait.querySelector(
          '[data-result-owner="computer"]',
        );
        const winner =
          uiDom.winnerPortrait.querySelector(".result-entry.is-winner")?.dataset
            .resultOwner || null;
        renderWinnerPortrait(
          winner,
          playerResult?.classList.contains("is-defeated"),
          computerResult?.classList.contains("is-defeated"),
        );
      } else {
        renderIntroPortraits(getIntroDetailsOpen());
      }
    }
  }

  function setPortraitVariantMode(mode) {
    const nextMode =
      mode === "full"
        ? "human"
        : portraitVariantModes.includes(mode)
          ? mode
          : defaultPortraitVariantMode;
    if (getPortraitVariantMode() === nextMode) return;
    setPortraitVariantModeValue(nextMode);
    uiStorage.set("hexSnakePortraitVariant", nextMode);
    rerenderPortraitSurfaces();
    uiRegistry.preloadPortraitsFor("player");
    uiRegistry.preloadPortraitsFor("computer");
  }

  function togglePortraitVariantMode() {
    shiftPortraitVariantMode(1);
  }

  function shiftPortraitVariantMode(delta) {
    const currentIndex = Math.max(
      0,
      portraitVariantModes.indexOf(getPortraitVariantMode()),
    );
    setPortraitVariantMode(
      portraitVariantModes[
        (currentIndex + delta + portraitVariantModes.length) %
          portraitVariantModes.length
      ],
    );
  }

  function openPortraitLightbox(owner) {
    const nextOwner = owner === "computer" ? "computer" : "player";
    setPortraitLightboxOwner(nextOwner);
    setSelectedPortraitOwner(nextOwner);
    renderPortraitLightbox();
    uiDom.portraitLightbox.hidden = false;
  }

  function shiftPortraitLightbox(delta) {
    const lightboxOwner = getPortraitLightboxOwner();
    setSelectedPortraitOwner(lightboxOwner);
    const choices = getCharacters().map((character) => character.id);
    const currentId = uiRegistry.characterFor(lightboxOwner).id;
    const currentIndex = Math.max(0, choices.indexOf(currentId));
    const nextChoice =
      choices[(currentIndex + delta + choices.length) % choices.length];
    setSelectedPortraitCharacter(nextChoice);
    renderPortraitLightbox();
  }

  function closePortraitLightbox() {
    uiDom.portraitLightbox.hidden = true;
    uiDom.portraitLightboxImage.removeAttribute("src");
    uiDom.portraitLightboxImage.removeAttribute("srcset");
    uiDom.portraitLightboxImage.removeAttribute("sizes");
    uiDom.portraitLightboxImage.alt = "";
    delete uiDom.portraitLightboxImage.dataset.characterId;
    delete uiDom.portraitLightboxImage.dataset.portraitVariant;
    uiDom.portraitLightboxCaption.textContent = "";
  }

  return {
    setOverlayChromeVisible,
    setIntroLobbyChrome,
    setIntroDetailsChrome,
    setCharacterStageOverlayMode,
    buildCharacterStage,
    showCharacterStage,
    hideCharacterStage,
    renderWinnerPortrait,
    setNetworkIntroState,
    isNetworkOpponentOwner,
    shouldHideNetworkOwner,
    networkHiddenPortraitMarkup,
    renderIntroPortraits,
    selectPortraitOwner,
    setPortraitCharacterForOwner,
    setSelectedPortraitCharacter,
    applyPortraitCharacter,
    applySelectedPortraitCharacter,
    renderPortraitLightbox,
    updatePortraitVariantButtons,
    rerenderPortraitSurfaces,
    setPortraitVariantMode,
    togglePortraitVariantMode,
    shiftPortraitVariantMode,
    openPortraitLightbox,
    shiftPortraitLightbox,
    closePortraitLightbox,
  };
}
