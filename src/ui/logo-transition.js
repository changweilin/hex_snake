function logoPoint(radius, degrees) {
  const radians = ((degrees - 90) * Math.PI) / 180;
  return {
    x: 50 + Math.cos(radians) * radius,
    y: 50 + Math.sin(radians) * radius,
  };
}

function logoSectorPath(innerRadius, outerRadius, startDegrees, endDegrees) {
  const outerStart = logoPoint(outerRadius, startDegrees);
  const outerEnd = logoPoint(outerRadius, endDegrees);
  const innerEnd = logoPoint(innerRadius, endDegrees);
  const innerStart = logoPoint(innerRadius, startDegrees);
  const largeArc = endDegrees - startDegrees > 180 ? 1 : 0;
  if (innerRadius <= 0) {
    return [
      `M 50 50`,
      `L ${outerStart.x.toFixed(3)} ${outerStart.y.toFixed(3)}`,
      `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${outerEnd.x.toFixed(3)} ${outerEnd.y.toFixed(3)}`,
      "Z",
    ].join(" ");
  }
  return [
    `M ${outerStart.x.toFixed(3)} ${outerStart.y.toFixed(3)}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${outerEnd.x.toFixed(3)} ${outerEnd.y.toFixed(3)}`,
    `L ${innerEnd.x.toFixed(3)} ${innerEnd.y.toFixed(3)}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${innerStart.x.toFixed(3)} ${innerStart.y.toFixed(3)}`,
    "Z",
  ].join(" ");
}

function escapeLogoTransitionMessage(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function logoTransitionClassNames() {
  return ["logo-transition", "logo-transition-in", "logo-transition-out"];
}

export function createLogoTransitionController({
  uiDom,
  brandLogoPath,
  logoTransitionDurationMs,
  logoTransitionMessageDurationMs,
  logoTransitionPieceMs,
}) {
  let logoTransitionTimer = null;
  let logoCountdownTimer = null;
  let logoTransitionSerial = 0;

  function clearLogoTransitionTimers() {
    if (logoTransitionTimer) {
      clearTimeout(logoTransitionTimer);
      logoTransitionTimer = null;
    }
    if (logoCountdownTimer) {
      clearInterval(logoCountdownTimer);
      logoCountdownTimer = null;
    }
  }

  function clearLogoTransition() {
    clearLogoTransitionTimers();
    uiDom.overlay.classList.remove(...logoTransitionClassNames());
    if (uiDom.winnerPortrait.querySelector("[data-logo-transition]")) {
      uiDom.winnerPortrait.hidden = true;
      uiDom.winnerPortrait.innerHTML = "";
    }
  }

  function isLogoTransitionActive() {
    return (
      uiDom.overlay.classList.contains("logo-transition") ||
      Boolean(logoTransitionTimer)
    );
  }

  function logoTransitionDirection() {
    const node = uiDom.winnerPortrait.querySelector("[data-logo-transition]");
    return node ? node.getAttribute("data-logo-transition") : null;
  }

  function logoSpiralMarkup(direction = "out") {
    const rings = 4;
    const segments = 14;
    const total = rings * segments;
    const maxDelay = Math.max(
      0,
      logoTransitionDurationMs - logoTransitionPieceMs,
    );
    const serial = (logoTransitionSerial += 1);
    const defs = [];
    const pieces = [];
    for (let ring = 0; ring < rings; ring += 1) {
      const innerRadius = ring === 0 ? 0 : 7 + ring * 11;
      const outerRadius = ring === rings - 1 ? 49 : 7 + (ring + 1) * 11;
      for (let segment = 0; segment < segments; segment += 1) {
        const start = (segment * 360) / segments - 1.2;
        const end = ((segment + 1) * 360) / segments + 1.2;
        const id = `logoSpiral${serial}-${ring}-${segment}`;
        const outerFirstOrder =
          (rings - 1 - ring) * segments +
          ((segment + (rings - ring) * 2) % segments);
        const order =
          direction === "in" ? total - 1 - outerFirstOrder : outerFirstOrder;
        const delay =
          total <= 1 ? 0 : Math.round((order * maxDelay) / (total - 1));
        defs.push(
          `<clipPath id="${id}" clipPathUnits="userSpaceOnUse"><path d="${logoSectorPath(innerRadius, outerRadius, start, end)}"></path></clipPath>`,
        );
        pieces.push(
          `<image class="logo-spiral-piece" href="${brandLogoPath}" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid meet" clip-path="url(#${id})" style="--logo-delay:${delay}ms;"></image>`,
        );
      }
    }
    return `
        <svg class="logo-spiral-logo" viewBox="0 0 100 100" role="img" aria-label="Hex Snake LOGO">
          <defs>${defs.join("")}</defs>
          ${pieces.join("")}
        </svg>
      `;
  }

  function logoTransitionMessageMarkup(message = "") {
    const text = String(message || "").trim();
    if (!text) return "";
    const chars = [...text];
    if (!chars.length) return "";
    const delayStep =
      chars.length <= 1
        ? 0
        : Math.max(
            1,
            Math.floor(
              (logoTransitionMessageDurationMs - 1) / (chars.length - 1),
            ),
          );
    return `<div class="logo-transition-message" data-logo-message>${chars
      .map((char, index) => {
        const displayChar =
          char === " " ? "\u00A0" : escapeLogoTransitionMessage(char);
        const delay = Math.round(index * delayStep);
        return `<span class="logo-transition-message-char" style="--logo-message-delay:${delay}ms">${displayChar}</span>`;
      })
      .join("")}</div>`;
  }

  function showLogoTransition(direction = "out", options = {}) {
    clearLogoTransitionTimers();
    const safeDirection = direction === "in" ? "in" : "out";
    uiDom.overlay.classList.remove(
      "intro-details",
      "tutorial-open",
      ...logoTransitionClassNames(),
    );
    uiDom.overlay.classList.add(
      "show",
      "is-session-modal",
      "logo-transition",
      `logo-transition-${safeDirection}`,
    );
    uiDom.overlayTitle.hidden = true;
    uiDom.overlayText.hidden = true;
    uiDom.startButton.hidden = true;
    uiDom.computerBattleButton.hidden = true;
    if (uiDom.dailyChallengeButton) uiDom.dailyChallengeButton.hidden = true;
    uiDom.replayArchiveButton.hidden = true;
    uiDom.introCloseButton.hidden = true;
    uiDom.winnerPortrait.hidden = false;
    uiDom.winnerPortrait.innerHTML = `
        <div class="logo-transition-card" data-logo-transition="${safeDirection}" aria-live="polite">
          <div class="logo-spiral-shell" aria-hidden="true">
            ${logoSpiralMarkup(safeDirection)}
          </div>
          <div class="logo-transition-aux">
            ${options.countdown ? `<div class="logo-countdown" data-logo-countdown>3</div>` : ""}
            ${logoTransitionMessageMarkup(options.message || "")}
            ${safeDirection === "in" ? `<button class="secondary logo-transition-skip" type="button" data-logo-skip>\u8df3\u904e</button>` : ""}
          </div>
        </div>
      `;
  }

  function playStartLogoCountdown() {
    if (isLogoTransitionActive()) return Promise.resolve(false);
    showLogoTransition("out", { countdown: true });
    const countdownEl = uiDom.winnerPortrait.querySelector("[data-logo-countdown]");
    const startedAt = performance.now();
    logoCountdownTimer = setInterval(() => {
      const remaining = Math.max(
        1,
        Math.ceil(
          (logoTransitionDurationMs - (performance.now() - startedAt)) / 1000,
        ),
      );
      if (countdownEl) countdownEl.textContent = String(remaining);
    }, 120);
    return new Promise((resolve) => {
      logoTransitionTimer = setTimeout(() => {
        clearLogoTransition();
        resolve(true);
      }, logoTransitionDurationMs);
    });
  }

  return {
    clearLogoTransitionTimers,
    clearLogoTransition,
    isLogoTransitionActive,
    logoTransitionDirection,
    showLogoTransition,
    playStartLogoCountdown,
  };
}
