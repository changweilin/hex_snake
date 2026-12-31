export function resultLineForCharacter(character, pose) {
  return (
    character?.resultLines?.[pose] || (pose === "victory" ? "輕鬆~" : "不可能!")
  );
}

export function statusCalloutText(text) {
  return String(text || "")
    .split(/[！!]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) =>
      item.startsWith("(") && item.endsWith(")") ? item : `(${item})`,
    )
    .join("");
}

export function createCombatHudController({
  uiDom,
  uiRegistry,
  colors,
  foodTypes,
  portraitPoseTimers,
  attackCalloutTimers,
  lockedFighterCallouts,
  updateFighterPortraitImage,
  isGameOver,
  setResourceEls,
}) {
  function setFighterPose(owner, pose, duration = 0) {
    const module = uiDom.characterStage.querySelector(
      `[data-module="${owner}"]`,
    );
    if (!module) return;
    const character = uiRegistry.characterFor(owner);
    updateFighterPortraitImage(module, character, pose);
    clearTimeout(portraitPoseTimers[owner]);
    if (duration > 0) {
      portraitPoseTimers[owner] = setTimeout(() => {
        if (!isGameOver()) setFighterPose(owner, "idle");
      }, duration);
    }
  }

  function showFighterCallout(owner, text, options = {}) {
    const callout = uiDom.characterStage.querySelector(
      `[data-attack-callout="${owner}"]`,
    );
    if (!callout || !text) return;
    const kind = options.kind || "attack";
    const duration = options.duration ?? 1200;
    const locked = options.locked || duration === null;
    if (lockedFighterCallouts.has(owner) && !locked && !options.force) return;
    callout.textContent = text;
    callout.classList.remove(
      "is-attack",
      "is-status",
      "is-interrupt",
      "is-victory",
      "is-defeat",
    );
    callout.classList.add(`is-${kind}`);
    callout.classList.add("is-visible");
    clearTimeout(attackCalloutTimers[owner]);
    if (locked) {
      lockedFighterCallouts.add(owner);
      return;
    }
    lockedFighterCallouts.delete(owner);
    attackCalloutTimers[owner] = setTimeout(() => {
      if (lockedFighterCallouts.has(owner)) return;
      callout.classList.remove(
        "is-visible",
        "is-attack",
        "is-status",
        "is-interrupt",
        "is-victory",
        "is-defeat",
      );
    }, duration);
  }

  function showAttackCallout(owner, profile) {
    const character = uiRegistry.characterFor(owner);
    showFighterCallout(
      owner,
      profile === "small" ? character.smallMove : character.bigMove,
    );
  }

  function showStatusCallout(owner, text, options = {}) {
    showFighterCallout(owner, statusCalloutText(text), {
      kind: options.interrupted ? "interrupt" : "status",
      duration: options.duration ?? 1350,
    });
  }

  function showResultCallout(owner, pose) {
    showFighterCallout(
      owner,
      resultLineForCharacter(uiRegistry.characterFor(owner), pose),
      {
        kind: pose === "victory" ? "victory" : "defeat",
        duration: null,
        locked: true,
      },
    );
  }

  function clearFighterCallouts() {
    lockedFighterCallouts.clear();
  }

  function buildResourceHud() {
    uiDom.resourceBoard.innerHTML = "";
    const resourceEls = new Map();
    setResourceEls(resourceEls);
    [
      { owner: "player", title: "P1", color: colors.head },
      { owner: "computer", title: "P2", color: colors.computerHead },
    ].forEach((group) => {
      const panel = document.createElement("div");
      panel.className = "resource-panel";
      panel.dataset.owner = group.owner;
      panel.innerHTML = `
          <div class="resource-title">
            <span class="resource-owner"><span class="owner-name ${group.owner === "player" ? "is-p1" : "is-p2"}">${group.title}</span></span>
            <span class="resource-counters" data-total="${group.owner}">
              <span class="resource-chip" data-resource="energy" data-energy-chip="${group.owner}" title="能量">
                <span class="resource-icon energy-icon" aria-hidden="true"></span>
                <span class="resource-chip-track" data-energy-track="${group.owner}" role="meter" aria-label="能量" aria-valuemin="0">
                  <span class="resource-chip-fill" data-energy-fill="${group.owner}"></span>
                </span>
                <span class="resource-chip-value" data-energy-value="${group.owner}">0/0</span>
              </span>
              <span class="resource-chip" data-resource="bomb" data-bomb-chip="${group.owner}" title="炸彈">
                <span class="resource-icon missile-icon" aria-hidden="true"></span>
                <span class="resource-chip-track" data-bomb-track="${group.owner}" role="meter" aria-label="炸彈" aria-valuemin="0">
                  <span class="resource-chip-fill" data-bomb-fill="${group.owner}"></span>
                </span>
                <span class="resource-chip-value" data-bomb-value="${group.owner}">0/0</span>
              </span>
            </span>
          </div>
        `;
      foodTypes.forEach((type) => {
        const row = document.createElement("div");
        row.className = "resource-row";
        row.style.setProperty("--food-color", type.color);
        row.style.setProperty("--food-line", type.line);
        row.innerHTML = `
            <span class="resource-label">${type.label}</span>
            <span class="resource-track"><span class="resource-fill" data-fill="${group.owner}-${type.id}"></span></span>
            <span class="resource-count" data-count="${group.owner}-${type.id}">0</span>
          `;
        panel.append(row);
      });
      uiDom.resourceBoard.append(panel);
    });
    uiDom.resourceBoard
      .querySelectorAll("[data-count], [data-fill]")
      .forEach((el) => {
        if (el.dataset.count) resourceEls.set(`${el.dataset.count}-count`, el);
        if (el.dataset.fill) resourceEls.set(`${el.dataset.fill}-fill`, el);
      });
    uiDom.resourceBoard
      .querySelectorAll(
        "[data-energy-chip], [data-energy-track], [data-energy-fill], [data-energy-value], [data-bomb-chip], [data-bomb-track], [data-bomb-fill], [data-bomb-value]",
      )
      .forEach((el) => {
        const entry = Object.entries(el.dataset)[0];
        if (!entry) return;
        const [key, owner] = entry;
        resourceEls.set(`${owner}-${key}`, el);
      });
  }

  return {
    setFighterPose,
    showFighterCallout,
    showAttackCallout,
    showStatusCallout,
    showResultCallout,
    clearFighterCallouts,
    buildResourceHud,
  };
}
