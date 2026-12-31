import { RenderConfig, RenderDom, RenderGame, RenderPlatform, RenderState, RenderUI } from "./context.js";
import { elementColorsFor, visualLoadScale } from "./primitives.js";

function rgbaFromHex(hex, alpha) {
  if (!hex || typeof hex !== "string") return `rgba(255,255,255,${alpha})`;
  const value = hex.replace("#", "");
  if (value.length !== 6) return `rgba(255,255,255,${alpha})`;
  const bigint = Number.parseInt(value, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

const particles = [];
const shockRings = [];
const floatingTexts = [];
const tileGlows = new Map();
const hitFlashUntil = { player: 0, computer: 0 };
const hitFlashColor = { player: "#ffffff", computer: "#ffffff" };
const prevSnakeSnapshots = {
  player: { parts: null, stepAt: 0 },
  computer: { parts: null, stepAt: 0 }
};

let screenFlash = {
  startedAt: 0,
  duration: 0,
  color: "#ffffff",
  accent: "#fbbf24",
  strength: 0,
  speedlines: false
};

let hitImpactState = {
  hitstopUntil: 0,
  hitstopFrozenAt: 0,
  zoomStartedAt: 0,
  zoomDuration: 0,
  zoomStrength: 0
};

const portraitImageCache = new Map();
let ultimateCutin = null;

const COMBO_WINDOW_MS = 5500;
const comboState = {
  player: { count: 0, totalDamage: 0, lastHitAt: 0, popAt: 0 },
  computer: { count: 0, totalDamage: 0, lastHitAt: 0, popAt: 0 }
};

let lastVfxTick = 0;
let lastTrailEmitAt = { player: 0, computer: 0 };

function maxParticleBudget() {
  return Math.max(48, Math.floor(240 * visualLoadScale()));
}

function resetVfx() {
  particles.length = 0;
  shockRings.length = 0;
  floatingTexts.length = 0;
  tileGlows.clear();
  hitFlashUntil.player = 0;
  hitFlashUntil.computer = 0;
  prevSnakeSnapshots.player = { parts: null, stepAt: 0 };
  prevSnakeSnapshots.computer = { parts: null, stepAt: 0 };
  screenFlash.strength = 0;
  screenFlash.duration = 0;
  hitImpactState.hitstopUntil = 0;
  hitImpactState.hitstopFrozenAt = 0;
  hitImpactState.zoomStrength = 0;
  hitImpactState.zoomDuration = 0;
  ultimateCutin = null;
  comboState.player = { count: 0, totalDamage: 0, lastHitAt: 0, popAt: 0 };
  comboState.computer = { count: 0, totalDamage: 0, lastHitAt: 0, popAt: 0 };
  lastVfxTick = 0;
}

function getCutinPortraitImage(character) {
  if (!character) return null;
  const url = typeof RenderUI.portraitUrl === "function"
    ? RenderUI.portraitUrl(character, "big", "md")
    : (character.portraits?.big?.md || character.avatar || "");
  if (!url) return null;
  const cached = portraitImageCache.get(url);
  if (cached) return cached;
  if (typeof Image === "undefined") return null;
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  portraitImageCache.set(url, img);
  return img;
}

function triggerUltimateCutin(owner, character, now = performance.now()) {
  if (!character) return;
  const element = elementColorsFor(character);
  const portrait = getCutinPortraitImage(character);
  ultimateCutin = {
    owner: owner === "computer" ? "computer" : "player",
    character,
    element,
    portrait,
    moveName: character.bigMove || character.name || "ULTIMATE",
    charName: character.name || "",
    startedAt: now,
    duration: 1180
  };
  triggerScreenFlash(element.primary, element.hot || "#ffffff", 0.28, 340, true, now);
}

function recordComboHit(attackerOwner, amount, now = performance.now()) {
  if (attackerOwner !== "player" && attackerOwner !== "computer") return;
  if (!amount || amount <= 0) return;
  const state = comboState[attackerOwner];
  if (now - state.lastHitAt > COMBO_WINDOW_MS) {
    state.count = 0;
    state.totalDamage = 0;
  }
  state.count += 1;
  state.totalDamage += amount;
  state.lastHitAt = now;
  state.popAt = now;
}

function pushParticle(p) {
  const cap = maxParticleBudget();
  if (particles.length >= cap) {
    particles.shift();
  }
  particles.push(p);
}

function recordSnakeStep(owner, prevParts, now = performance.now()) {
  if (!owner || !Array.isArray(prevParts)) return;
  prevSnakeSnapshots[owner] = {
    parts: prevParts.map(cell => ({ q: cell.q, r: cell.r })),
    stepAt: now
  };
  if (prevParts[0]) {
    const character = RenderUI.characterFor(owner);
    const element = elementColorsFor(character || {});
    addTileGlow(prevParts[0], element.primary, 0.34, 620, now);
  }
}

function triggerHitImpact(options = {}, now = performance.now()) {
  if (RenderPlatform.display?.lowPowerMode?.()) return;
  const isUltimate = Boolean(options.isUltimate);
  const isCrit = Boolean(options.isCrit);
  const isKill = Boolean(options.isKill);
  const hitstopMs = isKill ? 85 : isUltimate ? 64 : isCrit ? 48 : 30;
  const zoomStrength = isKill ? 0.038 : isUltimate ? 0.028 : isCrit ? 0.022 : 0.013;
  const zoomDuration = isKill ? 260 : isUltimate ? 220 : 150;
  if (now + hitstopMs > hitImpactState.hitstopUntil) {
    hitImpactState.hitstopFrozenAt = now < hitImpactState.hitstopUntil ? hitImpactState.hitstopFrozenAt : now;
    hitImpactState.hitstopUntil = now + hitstopMs;
  }
  if (zoomStrength >= hitImpactState.zoomStrength || now >= hitImpactState.zoomStartedAt + hitImpactState.zoomDuration) {
    hitImpactState.zoomStartedAt = now;
    hitImpactState.zoomDuration = zoomDuration;
    hitImpactState.zoomStrength = zoomStrength;
  }
  if (isCrit || isUltimate || isKill) {
    triggerScreenFlash(
      options.color || (isCrit ? "#facc15" : "#fb923c"),
      "#ffffff",
      isKill ? 0.34 : isUltimate ? 0.24 : 0.16,
      isKill ? 300 : 210,
      isKill || isUltimate,
      now
    );
  }
}

function getImpactCameraScale(now = performance.now()) {
  if (!hitImpactState.zoomStrength || !hitImpactState.zoomDuration) return 1;
  const t = (now - hitImpactState.zoomStartedAt) / hitImpactState.zoomDuration;
  if (t >= 1 || t < 0) {
    hitImpactState.zoomStrength = 0;
    return 1;
  }
  const punch = t < 0.22 ? t / 0.22 : Math.pow(1 - (t - 0.22) / 0.78, 1.8);
  return 1 + hitImpactState.zoomStrength * punch;
}

function getInterpolatedSnakePoints(owner, parts, now = performance.now()) {
  if (!Array.isArray(parts) || !parts.length) return [];
  const effectiveNow = now < hitImpactState.hitstopUntil ? hitImpactState.hitstopFrozenAt : now;
  const snap = prevSnakeSnapshots[owner];
  const lastStep = owner === "player" ? RenderState.lastPlayerStep : RenderState.lastComputerStep;
  const interval = Math.max(40, typeof RenderUI.moveIntervalFor === "function" ? RenderUI.moveIntervalFor(owner, effectiveNow) : 180);
  const pausedOrStopped = !RenderState.running || RenderState.paused;
  const rawT = pausedOrStopped || !lastStep ? 1 : Math.min(1, Math.max(0, (effectiveNow - lastStep) / interval));
  // Subtle ease-out for crisp yet silky slithering
  const t = rawT < 1 ? 1 - Math.pow(1 - rawT, 1.35) : 1;
  const wrapThreshold = Math.max(24, RenderState.cellSize * 2.35);

  const prev = snap?.parts;
  const canInterp = Boolean(prev && prev.length && Math.abs((snap.stepAt || 0) - (lastStep || 0)) < interval * 2.5);

  return parts.map((seg, idx) => {
    const currPx = RenderGame.axialToPixel(seg);
    if (!canInterp || t >= 0.999) {
      return { x: currPx.x, y: currPx.y, cell: seg, wrapped: false };
    }
    const prevCell = prev[idx] || prev[prev.length - 1];
    if (!prevCell) {
      return { x: currPx.x, y: currPx.y, cell: seg, wrapped: false };
    }
    const prevPx = RenderGame.axialToPixel(prevCell);
    const dist = Math.hypot(currPx.x - prevPx.x, currPx.y - prevPx.y);
    if (dist > wrapThreshold || dist < 0.01) {
      return { x: currPx.x, y: currPx.y, cell: seg, wrapped: dist > wrapThreshold };
    }
    return {
      x: prevPx.x + (currPx.x - prevPx.x) * t,
      y: prevPx.y + (currPx.y - prevPx.y) * t,
      cell: seg,
      wrapped: false
    };
  });
}

function addTileGlow(cell, color, intensity = 0.5, duration = 700, now = performance.now()) {
  if (!cell) return;
  const key = `${cell.q},${cell.r}`;
  const existing = tileGlows.get(key);
  if (existing && existing.endAt > now && existing.intensity > intensity) return;
  if (tileGlows.size > 90 && !existing) {
    const oldestKey = tileGlows.keys().next().value;
    if (oldestKey !== undefined) tileGlows.delete(oldestKey);
  }
  tileGlows.set(key, {
    q: cell.q,
    r: cell.r,
    color,
    intensity,
    startedAt: now,
    endAt: now + duration
  });
}

function triggerScreenFlash(color, accent, strength = 0.35, duration = 420, speedlines = false, now = performance.now()) {
  if (now < screenFlash.startedAt + screenFlash.duration && screenFlash.strength > strength) return;
  screenFlash = {
    startedAt: now,
    duration,
    color,
    accent,
    strength,
    speedlines
  };
}

function emitFoodBurst(cell, foodTypes, owner, healAmount = 0, now = performance.now()) {
  if (!cell) return;
  const pos = RenderGame.axialToPixel(cell);
  const types = Array.isArray(foodTypes) ? foodTypes : [foodTypes].filter(Boolean);
  const primary = types[0]?.color || "#fbbf24";
  const secondary = types[1]?.color || "#ffffff";
  const cs = Math.max(12, RenderState.cellSize || 24);

  addTileGlow(cell, primary, 0.78, 760, now);

  shockRings.push({
    x: pos.x,
    y: pos.y,
    startR: cs * 0.22,
    endR: cs * 1.48,
    color: primary,
    coreColor: "#ffffff",
    lineWidth: Math.max(2, cs * 0.1),
    startedAt: now,
    duration: 380
  });

  const count = Math.max(6, Math.floor(14 * visualLoadScale()));
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
    const speed = cs * (1.8 + Math.random() * 2.9);
    pushParticle({
      x: pos.x,
      y: pos.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - cs * 0.4,
      drag: 0.91,
      gravity: cs * 0.6,
      size: Math.max(2, cs * (0.09 + Math.random() * 0.08)),
      color: i % 3 === 0 ? "#ffffff" : i % 2 === 0 ? primary : secondary,
      shape: i % 3 === 0 ? "star" : "spark",
      startedAt: now,
      duration: 360 + Math.random() * 220
    });
  }

  if (healAmount > 0 && owner === "player") {
    floatingTexts.push({
      x: pos.x,
      y: pos.y - cs * 0.35,
      text: `+${Math.round(healAmount)}`,
      subText: "",
      color: "#6ee7b7",
      strokeColor: "#064e3b",
      glowColor: "#34d399",
      scale: 0.82,
      startedAt: now,
      duration: 720,
      rise: cs * 1.25
    });
  }
}

function emitDamagePopup(owner, amount, options = {}, now = performance.now()) {
  if (!amount || amount <= 0) return;
  const attacker = options.attacker || (owner === "player" ? "computer" : "player");
  recordComboHit(attacker, amount, now);
  const parts = owner === "player" ? RenderState.snake : RenderState.computerSnake;
  const anchorCell = options.cell || parts?.[0];
  if (!anchorCell) return;
  const pos = RenderGame.axialToPixel(anchorCell);
  const cs = Math.max(12, RenderState.cellSize || 24);
  const isCrit = Boolean(options.isCrit || options.vulnerable);
  const isUltimate = Boolean(options.isUltimate);
  const isBigNumber = amount >= 18 || isCrit || isUltimate;

  hitFlashUntil[owner] = Math.max(hitFlashUntil[owner] || 0, now + (isUltimate ? 260 : 185));
  hitFlashColor[owner] = isCrit ? "#fde047" : "#ffffff";

  const jitterX = (Math.random() - 0.5) * cs * 0.7;
  const jitterY = (Math.random() - 0.5) * cs * 0.35;

  floatingTexts.push({
    x: pos.x + jitterX,
    y: pos.y - cs * 0.55 + jitterY,
    text: `-${Math.round(amount)}`,
    subText: isCrit ? "BREAK!" : isUltimate ? "ULT" : "",
    color: isCrit ? "#fef08a" : isUltimate ? "#fed7aa" : owner === "player" ? "#fca5a5" : "#fde68a",
    strokeColor: isCrit ? "#991b1b" : isUltimate ? "#7c2d12" : "#0f172a",
    glowColor: isCrit ? "#ef4444" : isUltimate ? "#f97316" : "#fbbf24",
    scale: isCrit ? 1.38 : isUltimate ? 1.28 : isBigNumber ? 1.12 : 0.96,
    startedAt: now,
    duration: isCrit || isUltimate ? 1050 : 840,
    rise: cs * (isCrit || isUltimate ? 2.1 : 1.55)
  });

  const burstCount = Math.max(6, Math.floor((isUltimate ? 18 : 10) * visualLoadScale()));
  shockRings.push({
    x: pos.x,
    y: pos.y,
    startR: cs * 0.18,
    endR: cs * (isCrit ? 1.85 : isUltimate ? 1.7 : 1.25),
    color: isCrit ? "#facc15" : isUltimate ? "#fb923c" : "#fb7185",
    coreColor: "#ffffff",
    lineWidth: Math.max(2.2, cs * (isCrit || isUltimate ? 0.14 : 0.095)),
    startedAt: now,
    duration: isCrit || isUltimate ? 340 : 240
  });
  for (let i = 0; i < burstCount; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = cs * (2.2 + Math.random() * 4.2);
    pushParticle({
      x: pos.x,
      y: pos.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      drag: 0.89,
      gravity: cs * 0.3,
      size: Math.max(2, cs * (0.09 + Math.random() * 0.09)),
      color: i % 3 === 0 ? "#ffffff" : isCrit ? "#facc15" : "#fb7185",
      shape: "streak",
      startedAt: now,
      duration: 280 + Math.random() * 240
    });
  }
}

function emitBlastVfx(blast, character, now = performance.now()) {
  if (!blast || !character) return;
  const element = elementColorsFor(character);
  const cs = Math.max(12, RenderState.cellSize || 24);
  const visualType = blast.visualType || "";
  const isUltimate = visualType.endsWith("-big") || visualType.endsWith("-burst") || visualType.endsWith("-radiation");

  const centerCell = blast.target || blast.lineCells?.[Math.floor((blast.lineCells?.length || 1) / 2)];
  if (!centerCell) return;
  const center = RenderGame.axialToPixel(centerCell);
  const radiusPx = cs * Math.max(1.2, (blast.radius || blast.width || 1.4) * 1.45);

  addTileGlow(centerCell, element.primary, isUltimate ? 0.92 : 0.65, isUltimate ? 1150 : 720, now);

  if (Array.isArray(blast.lineCells)) {
    blast.lineCells.forEach((cell, idx) => {
      if (idx % 2 === 0) addTileGlow(cell, element.secondary, 0.72, 850, now);
    });
  }

  shockRings.push({
    x: center.x,
    y: center.y,
    startR: cs * 0.3,
    endR: radiusPx * (isUltimate ? 1.42 : 1.05),
    color: element.secondary,
    coreColor: "#ffffff",
    lineWidth: Math.max(2.4, cs * (isUltimate ? 0.16 : 0.1)),
    startedAt: now,
    duration: isUltimate ? 560 : 380
  });

  if (isUltimate) {
    shockRings.push({
      x: center.x,
      y: center.y,
      startR: cs * 0.15,
      endR: radiusPx * 1.72,
      color: element.glow,
      coreColor: element.hot,
      lineWidth: Math.max(1.6, cs * 0.08),
      startedAt: now + 70,
      duration: 640
    });
    triggerScreenFlash(element.primary, element.glow, visualType.endsWith("-burst") ? 0.42 : 0.3, 460, true, now);
  }

  const count = Math.max(10, Math.floor((isUltimate ? 34 : 16) * visualLoadScale()));
  const shapeByChar = {
    dragon: "diamond",
    sandworm: "debris",
    quetzal: "petal",
    moray: "streak",
    lobster: "ember",
    gu_king: "orb"
  };
  const primaryShape = shapeByChar[character.id] || "spark";

  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const speed = cs * (isUltimate ? 3.2 + Math.random() * 6.4 : 2.0 + Math.random() * 3.8);
    pushParticle({
      x: center.x + Math.cos(angle) * cs * 0.25,
      y: center.y + Math.sin(angle) * cs * 0.25,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      drag: isUltimate ? 0.92 : 0.9,
      gravity: character.id === "lobster" ? -cs * 1.2 : character.id === "sandworm" ? cs * 1.6 : 0,
      size: Math.max(2.2, cs * (isUltimate ? 0.13 + Math.random() * 0.14 : 0.09 + Math.random() * 0.08)),
      color: i % 4 === 0 ? "#ffffff" : element.palette[i % element.palette.length],
      shape: i % 3 === 0 ? "streak" : primaryShape,
      startedAt: now,
      duration: (isUltimate ? 520 : 340) + Math.random() * 320
    });
  }
}

function emitProjectileTrailParticle(x, y, character, isBig = false, now = performance.now()) {
  if (!character) return;
  if (Math.random() > (isBig ? 0.72 : 0.45) * visualLoadScale()) return;
  const element = elementColorsFor(character);
  const cs = Math.max(12, RenderState.cellSize || 24);
  const angle = Math.random() * Math.PI * 2;
  const speed = cs * (0.4 + Math.random() * 1.2);
  pushParticle({
    x: x + (Math.random() - 0.5) * cs * 0.22,
    y: y + (Math.random() - 0.5) * cs * 0.22,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    drag: 0.93,
    gravity: character.id === "lobster" ? -cs * 0.8 : 0,
    size: Math.max(1.8, cs * (isBig ? 0.11 : 0.075)),
    color: Math.random() < 0.35 ? "#ffffff" : element.glow,
    shape: isBig ? "star" : "spark",
    startedAt: now,
    duration: 240 + Math.random() * 180
  });
}

function emitSnakeAmbientSpark(headPoint, character, owner, isCharged, now = performance.now()) {
  if (!headPoint || !character || !RenderState.running || RenderState.paused) return;
  const minGap = isCharged ? 75 : 165;
  if (now - (lastTrailEmitAt[owner] || 0) < minGap) return;
  if (Math.random() > visualLoadScale()) return;
  lastTrailEmitAt[owner] = now;
  const element = elementColorsFor(character);
  const cs = Math.max(12, RenderState.cellSize || 24);
  const angle = Math.random() * Math.PI * 2;
  pushParticle({
    x: headPoint.x + Math.cos(angle) * cs * 0.42,
    y: headPoint.y + Math.sin(angle) * cs * 0.42,
    vx: Math.cos(angle) * cs * 0.35,
    vy: -cs * (0.4 + Math.random() * 0.6),
    drag: 0.95,
    gravity: -cs * 0.2,
    size: Math.max(1.6, cs * (isCharged ? 0.095 : 0.065)),
    color: isCharged ? element.hot : element.glow,
    shape: isCharged ? "star" : "orb",
    startedAt: now,
    duration: 380 + Math.random() * 240
  });
}

function getHitFlashIntensity(owner, now = performance.now()) {
  const until = hitFlashUntil[owner] || 0;
  if (now >= until) return 0;
  return Math.min(1, (until - now) / 200);
}

function getHitFlashColor(owner) {
  return hitFlashColor[owner] || "#ffffff";
}

function updateAndDrawTileGlows(now = performance.now()) {
  if (!tileGlows.size) return;
  const ctx = RenderDom.ctx;
  const cellRadius = RenderState.cellSize * 0.91;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const [key, glow] of tileGlows.entries()) {
    if (now >= glow.endAt) {
      tileGlows.delete(key);
      continue;
    }
    const t = Math.min(1, Math.max(0, (now - glow.startedAt) / Math.max(1, glow.endAt - glow.startedAt)));
    const fade = Math.pow(1 - t, 1.45) * glow.intensity;
    const { x, y } = RenderGame.axialToPixel(glow);
    RenderGame.hexPath(x, y, cellRadius);
    const grad = ctx.createRadialGradient(x, y, cellRadius * 0.08, x, y, cellRadius);
    grad.addColorStop(0, rgbaFromHex(glow.color, fade * 0.42));
    grad.addColorStop(0.7, rgbaFromHex(glow.color, fade * 0.16));
    grad.addColorStop(1, rgbaFromHex(glow.color, 0));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = rgbaFromHex(glow.color, fade * 0.58);
    ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.045);
    ctx.stroke();
  }
  ctx.restore();
}

function updateAndDrawParticles(now = performance.now()) {
  const dt = lastVfxTick ? Math.min(0.05, Math.max(0.004, (now - lastVfxTick) / 1000)) : 0.016;
  lastVfxTick = now;

  const ctx = RenderDom.ctx;

  // Shockwave rings
  if (shockRings.length) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = shockRings.length - 1; i >= 0; i -= 1) {
      const ring = shockRings[i];
      if (now < ring.startedAt) continue;
      const t = (now - ring.startedAt) / Math.max(1, ring.duration);
      if (t >= 1) {
        shockRings.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - t, 2.4);
      const r = ring.startR + (ring.endR - ring.startR) * ease;
      const alpha = Math.pow(1 - t, 1.35);

      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = rgbaFromHex(ring.color, alpha * 0.85);
      ctx.lineWidth = Math.max(1.5, ring.lineWidth * (1 - t * 0.65));
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ring.x, ring.y, r * 0.96, 0, Math.PI * 2);
      ctx.strokeStyle = rgbaFromHex(ring.coreColor || "#ffffff", alpha * 0.55);
      ctx.lineWidth = Math.max(1, ring.lineWidth * 0.35 * (1 - t * 0.6));
      ctx.stroke();
    }
    ctx.restore();
  }

  // Physics particles
  if (!particles.length) return;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    const t = (now - p.startedAt) / Math.max(1, p.duration);
    if (t >= 1) {
      particles.splice(i, 1);
      continue;
    }
    const dragPow = Math.pow(p.drag || 0.92, dt * 60);
    p.vx *= dragPow;
    p.vy = p.vy * dragPow + (p.gravity || 0) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    const alpha = t < 0.14 ? t / 0.14 : Math.pow(1 - (t - 0.14) / 0.86, 1.3);
    const sz = p.size * (1 - t * 0.45);

    if (p.shape === "streak") {
      const speed = Math.hypot(p.vx, p.vy) || 1;
      const tailLen = Math.min(RenderState.cellSize * 0.85, speed * 0.045 + sz * 2.2);
      const ux = p.vx / speed;
      const uy = p.vy / speed;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - ux * tailLen, p.y - uy * tailLen);
      ctx.strokeStyle = rgbaFromHex(p.color, alpha * 0.92);
      ctx.lineWidth = Math.max(1.2, sz * 0.72);
      ctx.lineCap = "round";
      ctx.stroke();
    } else if (p.shape === "star") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * Math.PI * 1.4);
      ctx.fillStyle = rgbaFromHex(p.color, alpha * 0.95);
      ctx.beginPath();
      ctx.moveTo(0, -sz * 1.65);
      ctx.lineTo(sz * 0.36, -sz * 0.36);
      ctx.lineTo(sz * 1.65, 0);
      ctx.lineTo(sz * 0.36, sz * 0.36);
      ctx.lineTo(0, sz * 1.65);
      ctx.lineTo(-sz * 0.36, sz * 0.36);
      ctx.lineTo(-sz * 1.65, 0);
      ctx.lineTo(-sz * 0.36, -sz * 0.36);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (p.shape === "diamond") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillStyle = rgbaFromHex(p.color, alpha * 0.9);
      ctx.beginPath();
      ctx.moveTo(sz * 1.5, 0);
      ctx.lineTo(0, sz * 0.62);
      ctx.lineTo(-sz * 1.2, 0);
      ctx.lineTo(0, -sz * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (p.shape === "petal") {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(t * Math.PI * 2.2);
      ctx.fillStyle = rgbaFromHex(p.color, alpha * 0.85);
      ctx.beginPath();
      ctx.ellipse(0, 0, sz * 1.35, sz * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.2, sz), 0, Math.PI * 2);
      ctx.fillStyle = rgbaFromHex(p.color, alpha * 0.9);
      ctx.fill();
    }
  }
  ctx.restore();
}

function updateAndDrawFloatingTexts(now = performance.now()) {
  if (!floatingTexts.length) return;
  const ctx = RenderDom.ctx;
  const baseFont = Math.max(14, Math.min(28, (RenderState.cellSize || 24) * 0.88));
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = floatingTexts.length - 1; i >= 0; i -= 1) {
    const item = floatingTexts[i];
    const t = (now - item.startedAt) / Math.max(1, item.duration);
    if (t >= 1) {
      floatingTexts.splice(i, 1);
      continue;
    }
    // Spring pop-in: 0 -> 1.36 -> 1.0
    const popScale = t < 0.16
      ? 0.45 + (t / 0.16) * 0.92
      : t < 0.32
        ? 1.37 - ((t - 0.16) / 0.16) * 0.37
        : 1.0;
    const alpha = t > 0.68 ? Math.max(0, 1 - (t - 0.68) / 0.32) : 1;
    const yOffset = -item.rise * (1 - Math.pow(1 - t, 2.2));
    const fontSize = Math.round(baseFont * item.scale);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(item.x, item.y + yOffset);
    ctx.scale(popScale, popScale);
    ctx.font = `900 ${fontSize}px "Segoe UI", "Noto Sans TC", system-ui, sans-serif`;
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(3.5, fontSize * 0.22);
    ctx.shadowColor = rgbaFromHex(item.glowColor, 0.72);
    ctx.shadowBlur = 10;
    ctx.strokeStyle = item.strokeColor;
    ctx.strokeText(item.text, 0, 0);

    const grad = ctx.createLinearGradient(0, -fontSize * 0.55, 0, fontSize * 0.55);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.42, item.color);
    grad.addColorStop(1, item.glowColor);
    ctx.fillStyle = grad;
    ctx.fillText(item.text, 0, 0);

    if (item.subText) {
      const subSize = Math.max(9, Math.round(fontSize * 0.44));
      ctx.font = `900 ${subSize}px "Segoe UI", system-ui, sans-serif`;
      ctx.lineWidth = Math.max(2.2, subSize * 0.24);
      ctx.strokeText(item.subText, 0, -fontSize * 0.74);
      ctx.fillStyle = "#fef08a";
      ctx.fillText(item.subText, 0, -fontSize * 0.74);
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawComboCounters(now = performance.now(), rect = { width: 0, height: 0 }) {
  if (!rect.width || !rect.height) return;
  const ctx = RenderDom.ctx;
  const compact = rect.width < 520;

  ["player", "computer"].forEach(owner => {
    const state = comboState[owner];
    if (!state || state.count < 2) return;
    const elapsed = now - state.lastHitAt;
    if (elapsed > COMBO_WINDOW_MS) {
      state.count = 0;
      state.totalDamage = 0;
      return;
    }

    const remainRatio = Math.max(0, 1 - elapsed / COMBO_WINDOW_MS);
    const fadeOut = remainRatio < 0.16 ? remainRatio / 0.16 : 1;
    const popElapsed = now - state.popAt;
    const popT = Math.min(1, popElapsed / 240);
    const popScale = popT < 0.35
      ? 0.72 + (popT / 0.35) * 0.56
      : 1.28 - ((popT - 0.35) / 0.65) * 0.28;

    const tierColor = state.count >= 7
      ? { top: "#ffffff", mid: "#fda4af", bot: "#f43f5e", glow: "#fb7185", stroke: "#4c0519" }
      : state.count >= 4
        ? { top: "#ffffff", mid: "#fdba74", bot: "#f97316", glow: "#fb923c", stroke: "#431407" }
        : { top: "#ffffff", mid: "#fef08a", bot: "#eab308", glow: "#facc15", stroke: "#422006" };

    const isPlayer = owner === "player";
    const anchorX = isPlayer ? (compact ? 18 : 26) : rect.width - (compact ? 18 : 26);
    const anchorY = compact ? 64 : 78;
    const numSize = compact ? 30 : 40;
    const barW = compact ? 86 : 112;

    ctx.save();
    ctx.globalAlpha = fadeOut;
    ctx.translate(anchorX, anchorY);
    ctx.textAlign = isPlayer ? "left" : "right";
    ctx.textBaseline = "alphabetic";

    // Subtle glowing backdrop pill
    const pillX = isPlayer ? -10 : -(barW + 10);
    const pillGrad = ctx.createLinearGradient(pillX, -numSize, pillX + barW + 20, 22);
    pillGrad.addColorStop(0, rgbaFromHex(tierColor.stroke, 0.72));
    pillGrad.addColorStop(1, "rgba(8, 12, 22, 0.22)");
    ctx.fillStyle = pillGrad;
    ctx.beginPath();
    ctx.roundRect?.(pillX, -numSize * 0.92, barW + 20, numSize * 1.48, 10);
    if (!ctx.roundRect) ctx.rect(pillX, -numSize * 0.92, barW + 20, numSize * 1.48);
    ctx.fill();

    // Spring-popping combo number + HITS label
    ctx.save();
    ctx.scale(popScale, popScale);
    ctx.font = `italic 900 ${numSize}px "Segoe UI", system-ui, sans-serif`;
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(4, numSize * 0.16);
    ctx.shadowColor = rgbaFromHex(tierColor.glow, 0.85);
    ctx.shadowBlur = state.count >= 7 ? 16 : 10;
    ctx.strokeStyle = tierColor.stroke;

    const numText = String(state.count);
    ctx.strokeText(numText, 0, 0);
    const numGrad = ctx.createLinearGradient(0, -numSize * 0.85, 0, 4);
    numGrad.addColorStop(0, tierColor.top);
    numGrad.addColorStop(0.45, tierColor.mid);
    numGrad.addColorStop(1, tierColor.bot);
    ctx.fillStyle = numGrad;
    ctx.fillText(numText, 0, 0);

    const numW = ctx.measureText(numText).width;
    const hitLabelX = isPlayer ? numW + 6 : -(numW + 6);
    ctx.font = `900 ${compact ? 11 : 13}px "Segoe UI", system-ui, sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeText("COMBO", hitLabelX, -numSize * 0.14);
    ctx.fillStyle = "#fef9c3";
    ctx.fillText("COMBO", hitLabelX, -numSize * 0.14);
    ctx.restore();

    // Cumulative damage subtext
    ctx.font = `800 ${compact ? 10 : 11}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = "rgba(241, 245, 249, 0.9)";
    ctx.fillText(`${isPlayer ? "P1" : "P2"} · ${Math.round(state.totalDamage)} DMG`, 0, 14);

    // Shrinking combo timer bar
    const trackX = isPlayer ? 0 : -barW;
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.fillRect(trackX, 20, barW, 3.5);
    ctx.fillStyle = tierColor.mid;
    const fillW = barW * remainRatio;
    ctx.fillRect(isPlayer ? trackX : trackX + (barW - fillW), 20, fillW, 3.5);

    ctx.restore();
  });
}

function drawUltimateCutin(now = performance.now(), rect = { width: 0, height: 0 }) {
  if (!ultimateCutin || !rect.width || !rect.height) return;
  const elapsed = now - ultimateCutin.startedAt;
  if (elapsed >= ultimateCutin.duration) {
    ultimateCutin = null;
    return;
  }

  const ctx = RenderDom.ctx;
  const t = elapsed / ultimateCutin.duration;
  const isP1 = ultimateCutin.owner === "player";
  const dir = isP1 ? 1 : -1;
  const el = ultimateCutin.element;

  // Envelope: fast snap-in (0..0.14), steady heroic glide (0.14..0.76), blade-cut exit (0.76..1)
  const enterT = Math.min(1, t / 0.14);
  const enterEase = 1 - Math.pow(1 - enterT, 3);
  const exitT = t > 0.76 ? (t - 0.76) / 0.24 : 0;
  const exitEase = Math.pow(exitT, 2.1);
  const alpha = (1 - exitEase) * Math.min(1, t / 0.06);

  const bandH = Math.max(82, Math.min(138, rect.height * 0.22));
  const centerY = rect.height * (isP1 ? 0.36 : 0.62);
  const tilt = isP1 ? -0.075 : 0.075;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(rect.width * 0.5, centerY);
  ctx.rotate(tilt);

  const halfW = rect.width * 0.68;
  const halfH = bandH * 0.5 * (enterEase * (1 - exitEase * 0.82));

  // 1. Dramatic dark-elemental diagonal ribbon backdrop
  ctx.save();
  ctx.beginPath();
  ctx.rect(-halfW, -halfH, halfW * 2, halfH * 2);
  ctx.clip();

  const ribbonGrad = ctx.createLinearGradient(-halfW * dir, 0, halfW * dir, 0);
  ribbonGrad.addColorStop(0, rgbaFromHex(el.deep || "#0f172a", 0.94));
  ribbonGrad.addColorStop(0.42, rgbaFromHex(el.primary || "#fbbf24", 0.84));
  ribbonGrad.addColorStop(0.78, rgbaFromHex(el.secondary || "#f59e0b", 0.58));
  ribbonGrad.addColorStop(1, "rgba(7, 10, 18, 0.24)");
  ctx.fillStyle = ribbonGrad;
  ctx.fillRect(-halfW, -halfH, halfW * 2, halfH * 2);

  // Kinetic anime speedlines racing across the ribbon
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 16; i += 1) {
    const ly = -halfH + ((i + 0.5) / 16) * (halfH * 2);
    const speedOffset = ((elapsed * (1.2 + (i % 4) * 0.45) + i * 97) % (halfW * 2)) - halfW;
    const len = 70 + (i % 5) * 44;
    ctx.strokeStyle = rgbaFromHex(i % 3 === 0 ? "#ffffff" : el.glow, 0.22 + (i % 3) * 0.1);
    ctx.lineWidth = i % 4 === 0 ? 2.4 : 1.1;
    ctx.beginPath();
    ctx.moveTo(speedOffset * dir, ly);
    ctx.lineTo((speedOffset + len) * dir, ly);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Character portrait gliding dynamically inside the cut-in ribbon
  const portrait = ultimateCutin.portrait;
  const glideX = (-rect.width * 0.24 + (1 - enterEase) * -140 + t * 38) * dir;
  if (portrait && portrait.complete && portrait.naturalWidth > 0) {
    const drawH = bandH * 1.62;
    const drawW = drawH * (portrait.naturalWidth / Math.max(1, portrait.naturalHeight));
    ctx.save();
    ctx.shadowColor = rgbaFromHex(el.hot || "#ffffff", 0.85);
    ctx.shadowBlur = 18;
    ctx.drawImage(portrait, glideX - drawW * 0.5, -drawH * 0.48, drawW, drawH);
    ctx.restore();
  } else {
    // Fallback luminous elemental crest if image is still decoding
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const crestGrad = ctx.createRadialGradient(glideX, 0, 4, glideX, 0, bandH * 0.6);
    crestGrad.addColorStop(0, "#ffffff");
    crestGrad.addColorStop(0.5, rgbaFromHex(el.glow, 0.7));
    crestGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = crestGrad;
    ctx.beginPath();
    ctx.arc(glideX, 0, bandH * 0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Sweeping calligraphic ultimate move title
  const textX = (rect.width * 0.06 + (1 - enterEase) * 90 - t * 18) * dir;
  const titleSize = Math.max(20, Math.min(36, rect.width * 0.048));
  const kickerSize = Math.max(10, Math.round(titleSize * 0.36));

  ctx.textAlign = isP1 ? "left" : "right";
  ctx.textBaseline = "middle";
  const textOriginX = isP1 ? Math.max(-rect.width * 0.08, textX - rect.width * 0.14) : Math.min(rect.width * 0.08, textX + rect.width * 0.14);

  // Kicker: P1 ULTIMATE · 白龍
  ctx.font = `900 ${kickerSize}px "Segoe UI", "Noto Sans TC", system-ui, sans-serif`;
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(2, 6, 14, 0.88)";
  const kickerText = `${isP1 ? "P1" : "P2"} ULTIMATE · ${ultimateCutin.charName}`;
  ctx.strokeText(kickerText, textOriginX, -titleSize * 0.64);
  ctx.fillStyle = "#fef08a";
  ctx.fillText(kickerText, textOriginX, -titleSize * 0.64);

  // Giant Move Name
  ctx.font = `italic 900 ${titleSize}px "Segoe UI", "Noto Sans TC", system-ui, sans-serif`;
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(4.5, titleSize * 0.2);
  ctx.shadowColor = rgbaFromHex(el.glow, 0.92);
  ctx.shadowBlur = 14;
  ctx.strokeStyle = "rgba(5, 8, 18, 0.95)";
  ctx.strokeText(ultimateCutin.moveName, textOriginX, titleSize * 0.18);

  const textGrad = ctx.createLinearGradient(0, -titleSize * 0.35, 0, titleSize * 0.72);
  textGrad.addColorStop(0, "#ffffff");
  textGrad.addColorStop(0.5, el.hot || "#fef9c3");
  textGrad.addColorStop(1, el.secondary || "#fbbf24");
  ctx.fillStyle = textGrad;
  ctx.fillText(ultimateCutin.moveName, textOriginX, titleSize * 0.18);
  ctx.restore();

  // 4. Razor-sharp top & bottom metallic slash borders
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  [-halfH, halfH].forEach(edgeY => {
    ctx.beginPath();
    ctx.moveTo(-halfW, edgeY);
    ctx.lineTo(halfW, edgeY);
    ctx.strokeStyle = rgbaFromHex(el.glow || "#fde68a", 0.92);
    ctx.lineWidth = 3.2;
    ctx.stroke();

    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.3;
    ctx.stroke();
  });

  // Initial incandescent diagonal sword-slash flash (first 260ms)
  if (t < 0.24) {
    const slashT = t / 0.24;
    const slashX = (-halfW + slashT * halfW * 2.1) * dir;
    const slashGrad = ctx.createLinearGradient(slashX - 120 * dir, 0, slashX + 40 * dir, 0);
    slashGrad.addColorStop(0, "rgba(255,255,255,0)");
    slashGrad.addColorStop(0.75, rgbaFromHex(el.hot || "#ffffff", 0.85 * (1 - slashT)));
    slashGrad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = slashGrad;
    ctx.fillRect(-halfW, -halfH * 1.12, halfW * 2, halfH * 2.24);
  }
  ctx.restore();

  ctx.restore();
}

function drawScreenPostFx(now = performance.now(), rect = { width: 0, height: 0 }) {
  if (!rect.width || !rect.height) return;
  const ctx = RenderDom.ctx;
  const cx = rect.width * 0.5;
  const cy = rect.height * 0.5;
  const maxR = Math.hypot(cx, cy);

  // Subtle cinematic arena vignette for high-contrast jewel/VFX pop
  ctx.save();
  const vignette = ctx.createRadialGradient(cx, cy, maxR * 0.46, cx, cy, maxR * 1.04);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(0.76, "rgba(5,9,18,0.12)");
  vignette.addColorStop(1, "rgba(2,6,14,0.46)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, rect.width, rect.height);
  ctx.restore();

  // Critical-HP (<= 30%) crimson heartbeat edge vignette for P1
  if (RenderState.running && !RenderState.paused && RenderState.snake?.length && typeof RenderUI.maxHpForSnake === "function") {
    const maxHp = Math.max(1, RenderUI.maxHpForSnake(RenderState.snake));
    const ratio = (RenderState.playerHp || 0) / maxHp;
    if (ratio > 0 && ratio <= 0.3) {
      const urgency = 1 - ratio / 0.3;
      const beatCycle = (now % 920) / 920;
      const doubleBeat = Math.exp(-Math.pow((beatCycle - 0.14) / 0.08, 2)) + 0.62 * Math.exp(-Math.pow((beatCycle - 0.34) / 0.09, 2));
      const pulseAlpha = (0.12 + urgency * 0.16) * (0.45 + doubleBeat * 0.55);
      ctx.save();
      const critGrad = ctx.createRadialGradient(cx, cy, maxR * 0.42, cx, cy, maxR * 1.02);
      critGrad.addColorStop(0, "rgba(220, 38, 38, 0)");
      critGrad.addColorStop(0.72, `rgba(185, 28, 28, ${pulseAlpha * 0.45})`);
      critGrad.addColorStop(1, `rgba(239, 68, 68, ${pulseAlpha})`);
      ctx.fillStyle = critGrad;
      ctx.fillRect(0, 0, rect.width, rect.height);
      ctx.restore();
    }
  }

  // Ultimate screen-edge elemental flash & anime speedlines
  if (screenFlash.strength && screenFlash.duration) {
    const t = (now - screenFlash.startedAt) / Math.max(1, screenFlash.duration);
    if (t >= 1) {
      screenFlash.strength = 0;
    } else {
      const decay = Math.pow(1 - t, 1.65) * screenFlash.strength;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      const edgeGrad = ctx.createRadialGradient(cx, cy, maxR * 0.24, cx, cy, maxR * 1.02);
      edgeGrad.addColorStop(0, rgbaFromHex(screenFlash.accent, decay * (t < 0.18 ? 0.35 : 0.04)));
      edgeGrad.addColorStop(0.62, rgbaFromHex(screenFlash.color, decay * 0.26));
      edgeGrad.addColorStop(1, rgbaFromHex(screenFlash.color, decay * 0.62));
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, rect.width, rect.height);

      if (screenFlash.speedlines && t < 0.72) {
        const lineAlpha = (1 - t / 0.72) * screenFlash.strength * 0.78;
        const lineCount = Math.max(18, Math.floor(32 * visualLoadScale()));
        ctx.strokeStyle = rgbaFromHex(screenFlash.accent, lineAlpha);
        ctx.lineCap = "round";
        for (let i = 0; i < lineCount; i += 1) {
          const angle = (Math.PI * 2 * i) / lineCount + Math.sin(i * 4.7) * 0.06;
          const innerR = maxR * (0.58 + (i % 3) * 0.08 + t * 0.12);
          const outerR = maxR * 1.08;
          ctx.lineWidth = (i % 3 === 0 ? 2.4 : 1.2);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
          ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  // Combo counters & Ultimate Cut-in overlay
  drawComboCounters(now, rect);
  drawUltimateCutin(now, rect);
}

export {
  addTileGlow,
  drawComboCounters,
  drawScreenPostFx,
  drawUltimateCutin,
  emitBlastVfx,
  emitDamagePopup,
  emitFoodBurst,
  emitProjectileTrailParticle,
  emitSnakeAmbientSpark,
  getHitFlashColor,
  getHitFlashIntensity,
  getImpactCameraScale,
  getInterpolatedSnakePoints,
  recordComboHit,
  recordSnakeStep,
  resetVfx,
  triggerHitImpact,
  triggerScreenFlash,
  triggerUltimateCutin,
  updateAndDrawFloatingTexts,
  updateAndDrawParticles,
  updateAndDrawTileGlows
};
