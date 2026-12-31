import { getViewportRect } from "./../render.js";
import { RenderDom, RenderGame, RenderPlatform, RenderState, RenderUI } from "./context.js";
import { hexToRgba } from "./entities.js";
import { drawDustCloud, drawFeatherShape, drawLightningBetween } from "./ultimate-effects.js";

    function waveValue(progress, offset = 0) {
      return (Math.sin((progress + offset) * Math.PI * 2) + 1) / 2;
    }

    function triggerBoardShake(visualType = "", now = performance.now(), options = {}) {
      const isSmallHit = options?.profile === "smallHit" || options === "smallHit";
      if (!isSmallHit && !visualType.endsWith("-big") && !visualType.endsWith("-burst")) return;
      const characterId = visualType.split("-")[0];
      if (isSmallHit) {
        const preset = { strength: 2.1, duration: 155, frequency: 2.6, style: "impact" };
        if (now < RenderState.boardShakeUntil && RenderState.boardShakeStrength > preset.strength) return;
        RenderState.boardShakeStartedAt = now;
        RenderState.boardShakeUntil = Math.max(RenderState.boardShakeUntil, now + preset.duration);
        RenderState.boardShakeStrength = Math.max(RenderState.boardShakeStrength, preset.strength);
        RenderState.boardShakeFrequency = preset.frequency;
        RenderState.boardShakeStyle = preset.style;
        return;
      }
      const presets = {
        dragon: { strength: visualType.endsWith("-burst") ? 9.6 : 6.2, duration: visualType.endsWith("-burst") ? 760 : 520, frequency: 1.2, style: "impact" },
        moray: { strength: 5.8, duration: 700, frequency: 5.6, style: "electric" },
        lobster: { strength: 10.8, duration: 860, frequency: 1.05, style: "impact" },
        gu_king: { strength: 6.2, duration: 860, frequency: 2.8, style: "vortex" },
        sandworm: { strength: 8.8, duration: 820, frequency: 1.55, style: "rumble" },
        quetzal: { strength: 5.4, duration: 820, frequency: 1.8, style: "growth" }
      };
      const preset = presets[characterId] || { strength: 4.6, duration: 520, frequency: 1.4, style: "impact" };
      RenderState.boardShakeStartedAt = now;
      RenderState.boardShakeUntil = Math.max(RenderState.boardShakeUntil, now + preset.duration);
      RenderState.boardShakeStrength = Math.max(RenderState.boardShakeStrength, preset.strength);
      RenderState.boardShakeFrequency = preset.frequency;
      RenderState.boardShakeStyle = preset.style;
    }

    function boardShakeOffset(now) {
      if (now >= RenderState.boardShakeUntil || !RenderState.boardShakeStrength) {
        RenderState.boardShakeStrength = 0;
        return { x: 0, y: 0 };
      }
      const duration = Math.max(1, RenderState.boardShakeUntil - RenderState.boardShakeStartedAt);
      const progress = Math.min(1, Math.max(0, (now - RenderState.boardShakeStartedAt) / duration));
      const decay = Math.pow(1 - progress, RenderState.boardShakeStyle === "electric" ? 0.62 : 1.15);
      const t = now / 34 * RenderState.boardShakeFrequency;
      if (RenderState.boardShakeStyle === "electric") {
        return {
          x: Math.sin(t * 3.1) * RenderState.boardShakeStrength * decay,
          y: Math.sign(Math.sin(t * 7.3)) * RenderState.boardShakeStrength * 0.42 * decay
        };
      }
      if (RenderState.boardShakeStyle === "vortex") {
        return {
          x: Math.cos(t * 1.7 + progress * Math.PI * 4) * RenderState.boardShakeStrength * decay,
          y: Math.sin(t * 1.3 + progress * Math.PI * 4) * RenderState.boardShakeStrength * 0.74 * decay
        };
      }
      if (RenderState.boardShakeStyle === "growth") {
        return {
          x: Math.sin(t * 1.4) * RenderState.boardShakeStrength * 0.44 * decay,
          y: -Math.abs(Math.cos(t * 1.8)) * RenderState.boardShakeStrength * decay
        };
      }
      return {
        x: Math.sin(t * 2.4) * RenderState.boardShakeStrength * decay,
        y: Math.cos(t * 1.7) * RenderState.boardShakeStrength * 0.72 * decay
      };
    }

    function elementColorsFor(character) {
      if (character.id === "dragon") return { primary: "#f8fafc", secondary: "#fbbf24", glow: "#fde68a", hot: "#ffffff", deep: "#bae6fd", palette: ["#ffffff", "#f8fafc", "#fef3c7", "#fbbf24", "#bae6fd"] };
      if (character.id === "sandworm") return { primary: "#facc15", secondary: "#92400e", glow: "#fef08a", hot: "#fde68a", deep: "#78350f", dust: "#d6a35c", palette: ["#fef08a", "#facc15", "#d97706", "#92400e", "#4a2a12"] };
      if (character.id === "quetzal") return { primary: "#22c55e", secondary: "#67e8f9", glow: "#bbf7d0", hot: "#f0fdfa", deep: "#15803d", mud: "#6b4423", palette: ["#f0fdfa", "#bbf7d0", "#22c55e", "#67e8f9", "#6b4423"] };
      if (character.id === "moray") return { primary: "#1d4ed8", secondary: "#60a5fa", glow: "#bfdbfe", hot: "#ffffff", deep: "#172554", violet: "#8b5cf6", palette: ["#1d4ed8", "#2563eb", "#60a5fa", "#ffffff", "#93c5fd", "#8b5cf6", "#7c3aed"] };
      if (character.id === "lobster") return { primary: "#ef4444", secondary: "#f97316", glow: "#fecaca", hot: "#fff7ed", deep: "#7f1d1d", palette: ["#fff7ed", "#fecaca", "#f97316", "#ef4444", "#7f1d1d"] };
      if (character.id === "gu_king") return { primary: "#050505", secondary: "#7f1d1d", glow: "#064e3b", hot: "#6d28d9", deep: "#020617", bruise: "#312e81", palette: ["#050505", "#7f1d1d", "#064e3b", "#312e81", "#1f2937"] };
      return { primary: character.accent || character.color, secondary: character.line, glow: character.line, hot: "#ffffff", deep: character.color, palette: ["#ffffff", character.accent || character.color, character.line, character.color] };
    }

    function paletteColor(character, index) {
      const element = elementColorsFor(character);
      return element.palette[index % element.palette.length];
    }

    function clamp01(value) {
      return Math.max(0, Math.min(1, value));
    }

    function stableUnitSeed(...parts) {
      let hash = 2166136261;
      parts.join("|").split("").forEach(char => {
        hash ^= char.charCodeAt(0);
        hash = Math.imul(hash, 16777619);
      });
      return (hash >>> 0) / 4294967295;
    }

    function spriteMotifsFor(character) {
      if (character.id === "dragon") return ["cloud", "crystal", "rune", "scale"];
      if (character.id === "sandworm") return ["dust", "crack", "stone", "spiral"];
      if (character.id === "quetzal") return ["leaf", "petal", "vine", "feather"];
      if (character.id === "moray") return ["water", "spark", "bubble", "current"];
      if (character.id === "lobster") return ["flame", "ember", "palm", "smoke"];
      if (character.id === "gu_king") return ["poison", "insect", "sigil", "miasma"];
      return ["spark", "rune", "mist"];
    }

    function visualLoadScale() {
      const mobileScale = RenderDom.mobileInputQuery.matches ? 0.72 : 1;
      const boardScale = RenderState.cells.length > 240 ? 0.82 : 1;
      return mobileScale * boardScale * RenderPlatform.display.visualLoadScale();
    }

    function effectVisualPlanFor(visualType = "", phase = "impact", character = null) {
      const id = typeof visualType === "string" ? visualType.split("-")[0] : character?.id;
      const isSmall = typeof visualType === "string" && visualType.endsWith("-small");
      const base = {
        textureAlpha: isSmall ? 0.38 : 0.58,
        perCell: isSmall ? 0.9 : 1.35,
        maxParticles: isSmall ? 42 : 88,
        density: isSmall ? 10 : 18,
        size: isSmall ? 0.72 : 0.96,
        spin: 0.72,
        drift: 0.28,
        ellipse: 0.82,
        persistent: phase === "hazard"
      };
      if (id === "moray") return { ...base, textureAlpha: phase === "line" ? 0.72 : 0.6, perCell: 1.8, maxParticles: 118, density: 18, size: 0.9, spin: 1.15, drift: 0.2 };
      if (id === "quetzal") return { ...base, textureAlpha: phase === "hazard" ? 0.66 : 0.6, perCell: phase === "hazard" ? 1.52 : 1.25, maxParticles: phase === "hazard" ? 145 : 96, density: 20, size: 0.94, spin: 0.38, drift: 0.16, persistent: phase === "hazard" };
      if (id === "sandworm") return { ...base, textureAlpha: phase === "warning" ? 0.72 : 0.62, perCell: 1.28, maxParticles: 96, density: 22, size: 0.98, spin: 0.45, drift: 0.08, ellipse: 0.54 };
      if (id === "dragon" || visualType.startsWith("dragon-spirit")) return { ...base, textureAlpha: phase === "path" ? 0.54 : 0.66, perCell: 1.25, maxParticles: 108, density: 24, size: 1.04, spin: 0.82, drift: 0.24 };
      if (id === "lobster" || visualType.startsWith("lobster-palm")) return { ...base, textureAlpha: phase === "radiation" ? 0.58 : 0.68, perCell: 1.42, maxParticles: 124, density: 22, size: 1.02, spin: 0.76, drift: 0.18 };
      if (id === "gu_king") return { ...base, textureAlpha: 0.72, perCell: 1.56, maxParticles: 132, density: 26, size: 0.98, spin: 1.7, drift: 0.12 };
      return base;
    }

    function createElementalSprite(character, motif) {
      const key = `${character.id}:${motif}`;
      if (RenderState.elementalSpriteCache.has(key)) return RenderState.elementalSpriteCache.get(key);
      const sprite = document.createElement("canvas");
      const size = 96;
      sprite.width = size;
      sprite.height = size;
      const sctx = sprite.getContext("2d");
      const cx = size / 2;
      const cy = size / 2;
      const element = elementColorsFor(character);
      const color = element.primary;
      const secondary = element.secondary;
      const glow = element.glow;
      sctx.lineCap = "round";
      sctx.lineJoin = "round";
      const gradient = sctx.createRadialGradient(cx, cy, 2, cx, cy, size * 0.46);
      gradient.addColorStop(0, hexToRgba(glow, 0.52));
      gradient.addColorStop(0.52, hexToRgba(color, 0.22));
      gradient.addColorStop(1, hexToRgba(element.deep, 0));
      sctx.fillStyle = gradient;
      sctx.beginPath();
      sctx.arc(cx, cy, size * 0.45, 0, Math.PI * 2);
      sctx.fill();

      sctx.strokeStyle = hexToRgba(secondary, 0.9);
      sctx.fillStyle = hexToRgba(color, 0.82);
      sctx.lineWidth = 5;
      if (motif === "leaf" || motif === "feather") {
        sctx.beginPath();
        sctx.moveTo(cx, cy + 34);
        sctx.bezierCurveTo(cx - 34, cy + 8, cx - 24, cy - 32, cx, cy - 38);
        sctx.bezierCurveTo(cx + 28, cy - 24, cx + 30, cy + 14, cx, cy + 34);
        sctx.fill();
        sctx.stroke();
        sctx.strokeStyle = hexToRgba(glow, 0.78);
        sctx.lineWidth = 3;
        sctx.beginPath();
        sctx.moveTo(cx, cy + 28);
        sctx.lineTo(cx + 6, cy - 28);
        sctx.stroke();
      } else if (motif === "petal") {
        for (let i = 0; i < 5; i += 1) {
          const angle = -Math.PI / 2 + i * Math.PI * 2 / 5;
          sctx.save();
          sctx.translate(cx + Math.cos(angle) * 11, cy + Math.sin(angle) * 10);
          sctx.rotate(angle);
          sctx.beginPath();
          sctx.ellipse(0, -16, 10, 25, 0, 0, Math.PI * 2);
          sctx.fill();
          sctx.stroke();
          sctx.restore();
        }
      } else if (motif === "crystal" || motif === "stone" || motif === "scale") {
        sctx.beginPath();
        sctx.moveTo(cx, cy - 38);
        sctx.lineTo(cx + 28, cy - 8);
        sctx.lineTo(cx + 15, cy + 36);
        sctx.lineTo(cx - 18, cy + 30);
        sctx.lineTo(cx - 30, cy - 7);
        sctx.closePath();
        sctx.fill();
        sctx.stroke();
        sctx.strokeStyle = hexToRgba(glow, 0.78);
        sctx.lineWidth = 3;
        sctx.beginPath();
        sctx.moveTo(cx, cy - 32);
        sctx.lineTo(cx - 4, cy + 24);
        sctx.lineTo(cx + 20, cy - 7);
        sctx.stroke();
      } else if (motif === "flame" || motif === "ember") {
        sctx.fillStyle = hexToRgba(secondary, 0.86);
        sctx.beginPath();
        sctx.moveTo(cx, cy + 36);
        sctx.bezierCurveTo(cx - 32, cy + 8, cx - 4, cy - 18, cx - 6, cy - 40);
        sctx.bezierCurveTo(cx + 26, cy - 8, cx + 32, cy + 15, cx, cy + 36);
        sctx.fill();
        sctx.fillStyle = hexToRgba(glow, 0.76);
        sctx.beginPath();
        sctx.moveTo(cx + 2, cy + 24);
        sctx.bezierCurveTo(cx - 10, cy + 4, cx + 7, cy - 8, cx + 6, cy - 26);
        sctx.bezierCurveTo(cx + 22, cy - 2, cx + 20, cy + 14, cx + 2, cy + 24);
        sctx.fill();
      } else if (motif === "water" || motif === "current" || motif === "cloud" || motif === "smoke" || motif === "miasma") {
        sctx.strokeStyle = hexToRgba(glow, 0.8);
        sctx.lineWidth = 7;
        for (let i = 0; i < 3; i += 1) {
          const y = cy - 18 + i * 18;
          sctx.beginPath();
          sctx.moveTo(cx - 34, y);
          sctx.bezierCurveTo(cx - 16, y - 18, cx + 10, y + 18, cx + 34, y - 2);
          sctx.stroke();
        }
      } else if (motif === "crack" || motif === "spark") {
        sctx.strokeStyle = hexToRgba(glow, 0.94);
        sctx.lineWidth = 6;
        sctx.beginPath();
        sctx.moveTo(cx - 18, cy - 35);
        sctx.lineTo(cx + 4, cy - 8);
        sctx.lineTo(cx - 8, cy - 4);
        sctx.lineTo(cx + 20, cy + 35);
        sctx.stroke();
      } else if (motif === "insect") {
        sctx.fillStyle = hexToRgba(secondary, 0.84);
        sctx.beginPath();
        sctx.ellipse(cx, cy, 13, 24, 0, 0, Math.PI * 2);
        sctx.fill();
        sctx.stroke();
        for (let i = -1; i <= 1; i += 1) {
          sctx.beginPath();
          sctx.moveTo(cx - 8, cy + i * 9);
          sctx.lineTo(cx - 32, cy + i * 15);
          sctx.moveTo(cx + 8, cy + i * 9);
          sctx.lineTo(cx + 32, cy + i * 15);
          sctx.stroke();
        }
      } else {
        sctx.strokeStyle = hexToRgba(glow, 0.84);
        sctx.lineWidth = 5;
        sctx.beginPath();
        sctx.arc(cx, cy, 28, 0, Math.PI * 2);
        sctx.stroke();
        sctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const angle = i * Math.PI * 2 / 6;
          const px = cx + Math.cos(angle) * 31;
          const py = cy + Math.sin(angle) * 31;
          if (i === 0) sctx.moveTo(px, py);
          else sctx.lineTo(px, py);
        }
        sctx.closePath();
        sctx.stroke();
      }
      RenderState.elementalSpriteCache.set(key, sprite);
      return sprite;
    }

    function drawElementSprite(x, y, size, angle, character, motif, alpha = 1, blend = "lighter") {
      const sprite = createElementalSprite(character, motif);
      RenderDom.ctx.save();
      RenderDom.ctx.globalAlpha *= alpha;
      RenderDom.ctx.globalCompositeOperation = blend;
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
      RenderDom.ctx.restore();
    }

    function drawElementTextureParticles(cellsForEffect, character, progress, alpha = 1, options = {}) {
      if (!cellsForEffect?.length) return;
      const motifs = spriteMotifsFor(character);
      const perCell = options.perCell ?? 1.25;
      const maxParticles = Math.max(8, Math.floor((options.maxParticles ?? 96) * visualLoadScale()));
      const count = Math.min(maxParticles, Math.max(8, Math.floor(cellsForEffect.length * perCell)));
      const seed = options.seed ?? 0;
      for (let i = 0; i < count; i += 1) {
        const cell = cellsForEffect[Math.floor(stableUnitSeed(seed, i, "cell") * cellsForEffect.length) % cellsForEffect.length];
        const base = RenderGame.axialToPixel(cell);
        const jitterRadius = RenderState.cellSize * (options.jitter ?? 0.72);
        const jitterAngle = stableUnitSeed(seed, i, "angle") * Math.PI * 2;
        const drift = (progress - 0.5) * RenderState.cellSize * (options.drift ?? 0.34);
        const x = base.x + Math.cos(jitterAngle) * jitterRadius * stableUnitSeed(seed, i, "jx");
        const y = base.y + Math.sin(jitterAngle) * jitterRadius * stableUnitSeed(seed, i, "jy") - drift;
        const motif = motifs[(i + Math.floor(stableUnitSeed(seed, i, "motif") * motifs.length)) % motifs.length];
        const pulse = 0.76 + waveValue(progress, stableUnitSeed(seed, i, "pulse")) * 0.42;
        const size = RenderState.cellSize * (options.size ?? 0.86) * (0.68 + stableUnitSeed(seed, i, "size") * 0.72) * pulse;
        const fade = options.persistent ? 1 : Math.sin(clamp01(progress) * Math.PI);
        drawElementSprite(x, y, size, jitterAngle + progress * Math.PI * (options.spin ?? 0.7), character, motif, alpha * fade * (0.34 + stableUnitSeed(seed, i, "alpha") * 0.5));
      }
    }

    function drawElementCellTextureWash(cellsForEffect, character, progress, alpha = 1, options = {}) {
      if (!cellsForEffect?.length) return;
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = options.blend || "lighter";
      cellsForEffect.forEach((cell, index) => {
        const { x, y } = RenderGame.axialToPixel(cell);
        const local = (progress + index * 0.037) % 1;
        const radiusPx = RenderState.cellSize * (options.radiusScale ?? 0.96);
        const gradient = RenderDom.ctx.createRadialGradient(x, y, radiusPx * 0.08, x, y, radiusPx);
        gradient.addColorStop(0, hexToRgba(element.glow, 0.2 * alpha));
        gradient.addColorStop(0.46, hexToRgba(element.primary, 0.15 * alpha));
        gradient.addColorStop(1, hexToRgba(element.deep, 0));
        RenderGame.hexPath(x, y, RenderState.cellSize * 0.96);
        RenderDom.ctx.fillStyle = gradient;
        RenderDom.ctx.fill();
        if (index % 2 === 0) {
          const motif = spriteMotifsFor(character)[RenderGame.stableVariantIndex(cell, index + Math.floor(local * 100), spriteMotifsFor(character).length)];
          const angle = local * Math.PI * 2 + index;
          drawElementSprite(x, y, RenderState.cellSize * 1.24, angle, character, motif, alpha * 0.2, "source-over");
        }
      });
      RenderDom.ctx.restore();
      drawElementTextureParticles(cellsForEffect, character, progress, alpha, options);
    }

    function drawElementCircleTexture(x, y, radiusPx, progress, character, alpha = 1, options = {}) {
      const motifs = spriteMotifsFor(character);
      const maxParticles = Math.max(16, Math.floor((options.maxParticles ?? 120) * visualLoadScale()));
      const count = Math.min(maxParticles, Math.max(16, Math.floor(radiusPx / Math.max(1, RenderState.cellSize) * (options.density ?? 18))));
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      const gradient = RenderDom.ctx.createRadialGradient(x, y, radiusPx * 0.05, x, y, radiusPx * 1.12);
      gradient.addColorStop(0, hexToRgba(element.hot, 0.14 * alpha));
      gradient.addColorStop(0.45, hexToRgba(element.primary, 0.1 * alpha));
      gradient.addColorStop(1, hexToRgba(element.deep, 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * 1.12, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = gradient;
      RenderDom.ctx.fill();
      RenderDom.ctx.restore();
      for (let i = 0; i < count; i += 1) {
        const seed = options.seed ?? character.id;
        const angle = stableUnitSeed(seed, i, "circle-angle") * Math.PI * 2 + progress * Math.PI * (options.spin ?? 0.9);
        const distance = radiusPx * Math.sqrt(stableUnitSeed(seed, i, "circle-distance")) * (0.18 + 0.92 * clamp01(progress + 0.12));
        const orbit = angle + Math.sin(progress * Math.PI * 2 + i) * 0.22;
        const px = x + Math.cos(orbit) * distance;
        const py = y + Math.sin(orbit) * distance * (options.ellipse ?? 0.82);
        const motif = motifs[i % motifs.length];
        const size = RenderState.cellSize * (options.size ?? 1.05) * (0.72 + stableUnitSeed(seed, i, "circle-size") * 0.88);
        const fade = Math.sin(clamp01(progress) * Math.PI);
        drawElementSprite(px, py, size, orbit + progress * Math.PI * 2, character, motif, alpha * fade * (0.32 + stableUnitSeed(seed, i, "circle-alpha") * 0.58));
      }
    }

    function drawPathTextureTrail(source, pathCells, progress, character, options = {}) {
      const cellsOnPath = [source, ...(pathCells || [])].filter(Boolean);
      if (cellsOnPath.length < 2) return;
      const visibleCount = Math.max(2, Math.ceil(cellsOnPath.length * clamp01(progress)));
      const visibleCells = cellsOnPath.slice(0, visibleCount);
      const plan = effectVisualPlanFor(options.visualType || character.id, "path", character);
      drawElementCellTextureWash(visibleCells, character, progress, plan.textureAlpha * (options.alpha ?? 1), {
        seed: `${options.visualType || character.id}:${options.seed || 0}:path`,
        maxParticles: Math.min(plan.maxParticles, 72),
        perCell: plan.perCell,
        size: plan.size,
        spin: plan.spin,
        drift: plan.drift
      });
    }

    function drawElementalBackdrop(now) {
      if (!RenderUI.characterList().length || !RenderState.cells.length) return;
      const activeCharacters = [RenderUI.characterFor("player"), RenderUI.characterFor("computer")].filter(Boolean);
      const rect = getViewportRect();
      const maxRadius = Math.max(rect.width, rect.height);
      activeCharacters.forEach((character, ownerIndex) => {
        const element = elementColorsFor(character);
        const phase = now / (ownerIndex ? 6800 : 7600);
        RenderDom.ctx.save();
        RenderDom.ctx.globalCompositeOperation = "lighter";
        const gradient = RenderDom.ctx.createRadialGradient(
          RenderState.center.x + Math.cos(phase) * maxRadius * 0.16,
          RenderState.center.y + Math.sin(phase * 0.7) * maxRadius * 0.12,
          maxRadius * 0.05,
          RenderState.center.x,
          RenderState.center.y,
          maxRadius * 0.58
        );
        gradient.addColorStop(0, hexToRgba(element.glow, ownerIndex ? 0.055 : 0.07));
        gradient.addColorStop(0.55, hexToRgba(element.primary, ownerIndex ? 0.04 : 0.05));
        gradient.addColorStop(1, hexToRgba(element.deep, 0));
        RenderDom.ctx.fillStyle = gradient;
        RenderDom.ctx.fillRect(0, 0, rect.width, rect.height);
        RenderDom.ctx.restore();

        const motifs = spriteMotifsFor(character);
        for (let i = 0; i < 18; i += 1) {
          const angle = stableUnitSeed(character.id, i, "backdrop-angle") * Math.PI * 2 + phase * (ownerIndex ? -0.45 : 0.38);
          const distance = maxRadius * (0.12 + stableUnitSeed(character.id, i, "backdrop-distance") * 0.36);
          const x = RenderState.center.x + Math.cos(angle) * distance;
          const y = RenderState.center.y + Math.sin(angle * 1.17) * distance * 0.64;
          const size = RenderState.cellSize * (1.1 + stableUnitSeed(character.id, i, "backdrop-size") * 1.7);
          drawElementSprite(x, y, size, angle, character, motifs[i % motifs.length], 0.055, "source-over");
        }
      });
    }

    function drawElementAura(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const pulse = 0.84 + waveValue(progress, 0.17) * 0.28;
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      const gradient = RenderDom.ctx.createRadialGradient(x, y, radiusPx * 0.05, x, y, radiusPx * pulse);
      gradient.addColorStop(0, hexToRgba(element.hot, 0.2 * alpha));
      gradient.addColorStop(0.34, hexToRgba(element.primary, 0.16 * alpha));
      gradient.addColorStop(0.68, hexToRgba(element.deep, 0.08 * alpha));
      gradient.addColorStop(1, hexToRgba(element.glow, 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * pulse, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = gradient;
      RenderDom.ctx.fill();
      for (let ring = 0; ring < 3; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, radiusPx * (0.38 + ring * 0.19 + progress * 0.12), 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(element.palette[ring], alpha * (0.34 - ring * 0.07));
        RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * (0.04 + ring * 0.012));
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
    }

    function drawFlameTongue(x, y, size, angle, color, line, alpha = 1) {
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(0, -size);
      RenderDom.ctx.bezierCurveTo(size * 0.46, -size * 0.42, size * 0.28, size * 0.32, 0, size * 0.86);
      RenderDom.ctx.bezierCurveTo(-size * 0.42, size * 0.28, -size * 0.34, -size * 0.36, 0, -size);
      RenderDom.ctx.closePath();
      RenderDom.ctx.fillStyle = hexToRgba(color, 0.58 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(line, 0.86 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.04);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawElementSigil(x, y, size, angle, color, alpha = 1) {
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.strokeStyle = hexToRgba(color, 0.82 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.044);
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.lineJoin = "round";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(-size * 0.44, -size * 0.08);
      RenderDom.ctx.lineTo(-size * 0.12, -size * 0.36);
      RenderDom.ctx.lineTo(size * 0.18, -size * 0.08);
      RenderDom.ctx.lineTo(size * 0.46, -size * 0.32);
      RenderDom.ctx.moveTo(-size * 0.28, size * 0.28);
      RenderDom.ctx.lineTo(size * 0.36, size * 0.28);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawElementShard(x, y, size, angle, color, alpha = 1) {
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(0, -size);
      RenderDom.ctx.lineTo(size * 0.3, 0);
      RenderDom.ctx.lineTo(0, size);
      RenderDom.ctx.lineTo(-size * 0.3, 0);
      RenderDom.ctx.closePath();
      RenderDom.ctx.fillStyle = hexToRgba(color, 0.46 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(color, 0.94 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.038);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawElementMotifs(x, y, radiusPx, progress, character, alpha = 1, density = 7) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < density; i += 1) {
        const orbit = radiusPx * (0.28 + (i % 4) * 0.16);
        const angle = progress * Math.PI * (character.id === "moray" ? 4.8 : 1.6) + i * Math.PI * 2 / density;
        const px = x + Math.cos(angle) * orbit;
        const py = y + Math.sin(angle) * orbit * 0.78;
        const motifAlpha = alpha * (0.74 + waveValue(progress, i * 0.11) * 0.38);
        const color = paletteColor(character, i);
        const nextColor = paletteColor(character, i + 1);
        if (character.id === "dragon") {
          drawElementShard(px, py, RenderState.cellSize * 0.24, angle, color, motifAlpha);
        } else if (character.id === "sandworm") {
          drawDustCloud(px, py, RenderState.cellSize * 0.48, progress + i * 0.07, color, nextColor);
        } else if (character.id === "quetzal") {
          drawFeatherShape(px, py, RenderState.cellSize * 0.3, angle + Math.PI / 2, color, nextColor, motifAlpha);
        } else if (character.id === "moray") {
          drawLightningBetween(
            { x: px - Math.cos(angle) * RenderState.cellSize * 0.34, y: py - Math.sin(angle) * RenderState.cellSize * 0.34 },
            { x: px + Math.cos(angle) * RenderState.cellSize * 0.34, y: py + Math.sin(angle) * RenderState.cellSize * 0.34 },
            progress + i * 0.09,
            color,
            0.88,
            4
          );
        } else if (character.id === "lobster") {
          drawFlameTongue(px, py, RenderState.cellSize * 0.34, angle, color, nextColor, motifAlpha);
        } else if (character.id === "gu_king") {
          drawElementSigil(px, py, RenderState.cellSize * 0.3, angle, color, motifAlpha);
        }
      }
      RenderDom.ctx.restore();
    }

    function drawElementWake(start, end, progress, character) {
      const element = elementColorsFor(character);
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy) || 1;
      const nx = -dy / length;
      const ny = dx / length;
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 7; i += 1) {
        const t = Math.max(0, progress - i * 0.08);
        const px = start.x + dx * t;
        const py = start.y + dy * t;
        const spread = RenderState.cellSize * (0.1 + i * 0.06);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(px - nx * spread, py - ny * spread);
        RenderDom.ctx.quadraticCurveTo(
          px - dx * 0.12 + nx * spread * 0.4,
          py - dy * 0.12 + ny * spread * 0.4,
          px + nx * spread,
          py + ny * spread
        );
        RenderDom.ctx.strokeStyle = hexToRgba(element.palette[i % element.palette.length], 0.42 * (1 - i * 0.1));
        RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * (0.055 - i * 0.003));
        RenderDom.ctx.lineCap = "round";
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
    }

    function drawPulseRing(x, y, radiusPx, progress, fill, stroke, lineScale = 1) {
      const alpha = Math.pow(Math.max(0, 1 - progress), 1.15);
      const easeR = radiusPx * (0.48 + (1 - Math.pow(1 - progress, 1.8)) * 0.56);
      const ctx = RenderDom.ctx;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Soft radial shockwave fill
      const ringGrad = ctx.createRadialGradient(x, y, easeR * 0.52, x, y, easeR);
      ringGrad.addColorStop(0, hexToRgba(fill, 0));
      ringGrad.addColorStop(0.78, hexToRgba(fill, 0.2 * alpha));
      ringGrad.addColorStop(1, hexToRgba(stroke, 0.36 * alpha));
      ctx.beginPath();
      ctx.arc(x, y, easeR, 0, Math.PI * 2);
      ctx.fillStyle = ringGrad;
      ctx.fill();

      // Outer bloom ring
      ctx.beginPath();
      ctx.arc(x, y, easeR, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(stroke, 0.38 * alpha);
      ctx.lineWidth = Math.max(4, RenderState.cellSize * 0.19 * lineScale);
      ctx.stroke();

      // Crisp main ring
      ctx.strokeStyle = hexToRgba(stroke, 0.96 * alpha);
      ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.095 * lineScale);
      ctx.stroke();

      // Incandescent inner shockwave thread
      ctx.beginPath();
      ctx.arc(x, y, easeR * 0.94, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba("#ffffff", 0.68 * alpha);
      ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.036 * lineScale);
      ctx.stroke();

      // Inner secondary ripple
      ctx.beginPath();
      ctx.arc(x, y, radiusPx * (0.26 + progress * 0.32), 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba("#ffffff", 0.42 * alpha);
      ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.038 * lineScale);
      ctx.stroke();
      ctx.restore();
    }

    function isUltimateVisualType(type = "") {
      return type.endsWith("-big") || type.endsWith("-burst") || type.endsWith("-radiation");
    }


export {
  boardShakeOffset,
  clamp01,
  createElementalSprite,
  drawElementAura,
  drawElementCellTextureWash,
  drawElementCircleTexture,
  drawElementMotifs,
  drawElementShard,
  drawElementSigil,
  drawElementSprite,
  drawElementTextureParticles,
  drawElementWake,
  drawElementalBackdrop,
  drawFlameTongue,
  drawPathTextureTrail,
  drawPulseRing,
  effectVisualPlanFor,
  elementColorsFor,
  isUltimateVisualType,
  paletteColor,
  spriteMotifsFor,
  stableUnitSeed,
  triggerBoardShake,
  visualLoadScale,
  waveValue
};
