import { HexSnakeRenderHooks, RenderConfig, RenderDom, RenderGame, RenderHooks, RenderPlatform, RenderState, RenderUI } from "./render/context.js";
import { drawEffectComparisonBoard, drawFoodToken, drawSnake, drawStatusEffects, hexToRgba, isEffectComparisonMode } from "./render/entities.js";
import { boardShakeOffset, drawElementalBackdrop, elementColorsFor, triggerBoardShake, visualLoadScale } from "./render/primitives.js";
import { drawBlasts, drawDirectionalAttackPreview, drawHazards, drawProjectiles, drawTarget, requestPreviewDraw } from "./render/projectiles-previews.js";
import { drawQuetzalBloomPreview } from "./render/ultimate-effects.js";
import {
  drawScreenPostFx,
  emitBlastVfx,
  emitDamagePopup,
  emitFoodBurst,
  getImpactCameraScale,
  recordSnakeStep,
  resetVfx,
  triggerHitImpact,
  triggerUltimateCutin,
  updateAndDrawFloatingTexts,
  updateAndDrawParticles,
  updateAndDrawTileGlows
} from "./render/vfx-engine.js";

    function comparisonLoop(now) {
      if (RenderPlatform.lifecycle.isPaused()) {
        RenderState.rafId = 0;
        return;
      }
      const frameStats = RenderPlatform.display.recordFrame(now || performance.now());
      if (typeof RenderGame.updatePerfOverlay === "function") RenderGame.updatePerfOverlay(frameStats);
      drawEffectComparisonBoard(now);
      RenderState.rafId = requestAnimationFrame(comparisonLoop);
    }

    let staticBoardCache = {
      canvas: null,
      key: "",
      arenaRadius: 0
    };

    function getViewportRect() {
      if (RenderState.viewportWidth > 0 && RenderState.viewportHeight > 0) {
        return { width: RenderState.viewportWidth, height: RenderState.viewportHeight };
      }
      const rect = RenderDom.playArea.getBoundingClientRect();
      RenderState.viewportWidth = rect.width;
      RenderState.viewportHeight = rect.height;
      return rect;
    }

    function traceHexPath(ctx, cx, cy, r) {
      ctx.beginPath();
      for (let corner = 0; corner < 6; corner += 1) {
        const angle = (Math.PI / 180) * (60 * corner - 30);
        const px = cx + r * Math.cos(angle);
        const py = cy + r * Math.sin(angle);
        if (corner === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    function ensureStaticBoardCache(width, height) {
      const dpr = RenderState.viewportDpr || RenderPlatform.display.devicePixelRatio();
      const cacheKey = `${Math.round(width)}x${Math.round(height)}@${dpr}:${RenderState.radius}:${RenderState.cellSize}:${RenderState.cells.length}`;
      if (staticBoardCache.canvas && staticBoardCache.key === cacheKey) {
        return staticBoardCache;
      }
      const offscreen = staticBoardCache.canvas || document.createElement("canvas");
      offscreen.width = Math.max(1, Math.floor(width * dpr));
      offscreen.height = Math.max(1, Math.floor(height * dpr));
      const octx = offscreen.getContext("2d");
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.clearRect(0, 0, width, height);

      const cs = RenderState.cellSize;
      const cellRadius = cs * 0.94;
      const innerRadius = cs * 0.85;
      let maxDist = 0;

      // Measure arena outer extent for ambient plinth & bevel lighting
      for (let i = 0; i < RenderState.cells.length; i += 1) {
        const p = RenderGame.axialToPixel(RenderState.cells[i]);
        const d = Math.hypot(p.x - RenderState.center.x, p.y - RenderState.center.y);
        if (d > maxDist) maxDist = d;
      }
      const arenaRadius = maxDist + cs * 1.15;

      // Deep carved stone altar shadow plinth beneath all tiles
      octx.save();
      const plinthGrad = octx.createRadialGradient(
        RenderState.center.x,
        RenderState.center.y,
        arenaRadius * 0.12,
        RenderState.center.x,
        RenderState.center.y,
        arenaRadius * 1.12
      );
      plinthGrad.addColorStop(0, "rgba(15, 23, 42, 0.72)");
      plinthGrad.addColorStop(0.75, "rgba(7, 11, 20, 0.86)");
      plinthGrad.addColorStop(1, "rgba(4, 7, 14, 0)");
      octx.fillStyle = plinthGrad;
      octx.beginPath();
      octx.arc(RenderState.center.x, RenderState.center.y, arenaRadius * 1.12, 0, Math.PI * 2);
      octx.fill();
      octx.restore();

      // Render each hex tile as a 3D beveled obsidian-rune stone tile
      for (let i = 0; i < RenderState.cells.length; i += 1) {
        const cell = RenderState.cells[i];
        const { x, y } = RenderGame.axialToPixel(cell);
        const distNorm = Math.min(1, Math.hypot(x - RenderState.center.x, y - RenderState.center.y) / Math.max(1, maxDist));
        const isAlt = (cell.q - cell.r + RenderState.radius) % 2 !== 0;
        const isCenter = cell.q === 0 && cell.r === 0;
        const isRingEdge = Math.max(Math.abs(cell.q), Math.abs(cell.r), Math.abs(cell.q + cell.r)) === RenderState.radius;

        // 1. Dark recessed mortar bed
        traceHexPath(octx, x, y, cellRadius);
        octx.fillStyle = "#0b101b";
        octx.fill();

        // 2. Beveled stone face with top-left directional sheen & center warmth
        traceHexPath(octx, x, y, innerRadius);
        const tileGrad = octx.createLinearGradient(x - innerRadius * 0.8, y - innerRadius * 0.9, x + innerRadius * 0.8, y + innerRadius * 0.9);
        if (isCenter) {
          tileGrad.addColorStop(0, "#38465e");
          tileGrad.addColorStop(0.5, "#263247");
          tileGrad.addColorStop(1, "#182131");
        } else if (isAlt) {
          tileGrad.addColorStop(0, distNorm < 0.5 ? "#334157" : "#2b374b");
          tileGrad.addColorStop(0.55, "#222c3d");
          tileGrad.addColorStop(1, "#161d2b");
        } else {
          tileGrad.addColorStop(0, distNorm < 0.5 ? "#2c384c" : "#253042");
          tileGrad.addColorStop(0.55, "#1d2636");
          tileGrad.addColorStop(1, "#131926");
        }
        octx.fillStyle = tileGrad;
        octx.fill();

        // 3. Crisp top-left chamfer highlight & bottom-right shadow edge
        octx.save();
        octx.lineWidth = Math.max(1, cs * 0.042);
        octx.beginPath();
        for (let c = 3; c <= 6; c += 1) {
          const angle = (Math.PI / 180) * (60 * (c % 6) - 30);
          const px = x + innerRadius * Math.cos(angle);
          const py = y + innerRadius * Math.sin(angle);
          if (c === 3) octx.moveTo(px, py);
          else octx.lineTo(px, py);
        }
        octx.strokeStyle = isCenter
          ? "rgba(253, 224, 71, 0.34)"
          : isRingEdge
            ? "rgba(148, 163, 184, 0.24)"
            : "rgba(186, 230, 253, 0.14)";
        octx.stroke();

        octx.beginPath();
        for (let c = 0; c <= 3; c += 1) {
          const angle = (Math.PI / 180) * (60 * c - 30);
          const px = x + innerRadius * Math.cos(angle);
          const py = y + innerRadius * Math.sin(angle);
          if (c === 0) octx.moveTo(px, py);
          else octx.lineTo(px, py);
        }
        octx.strokeStyle = "rgba(2, 6, 14, 0.52)";
        octx.stroke();
        octx.restore();

        // 4. Subtle carved arcane filigree on center & rhythmic runic tiles
        if (isCenter) {
          octx.save();
          traceHexPath(octx, x, y, innerRadius * 0.58);
          octx.strokeStyle = "rgba(250, 204, 21, 0.28)";
          octx.lineWidth = Math.max(1, cs * 0.036);
          octx.stroke();
          octx.beginPath();
          octx.arc(x, y, innerRadius * 0.24, 0, Math.PI * 2);
          octx.strokeStyle = "rgba(254, 240, 138, 0.26)";
          octx.stroke();
          octx.restore();
        } else if ((Math.abs(cell.q) + Math.abs(cell.r)) % 3 === 0) {
          octx.save();
          traceHexPath(octx, x, y, innerRadius * 0.54);
          octx.strokeStyle = "rgba(148, 163, 184, 0.075)";
          octx.lineWidth = 1;
          octx.stroke();
          octx.restore();
        }

        // 5. Outer rim subtle golden/steel inlay on perimeter cells
        if (isRingEdge) {
          traceHexPath(octx, x, y, cellRadius);
          octx.strokeStyle = "rgba(251, 191, 36, 0.16)";
          octx.lineWidth = Math.max(1, cs * 0.032);
          octx.stroke();
        } else {
          traceHexPath(octx, x, y, cellRadius);
          octx.strokeStyle = "rgba(55, 66, 83, 0.42)";
          octx.lineWidth = 0.85;
          octx.stroke();
        }
      }

      staticBoardCache = { canvas: offscreen, key: cacheKey, arenaRadius };
      return staticBoardCache;
    }

    function drawArenaAltarFrame(now, arenaRadius) {
      if (!arenaRadius || !RenderState.cells.length) return;
      const ctx = RenderDom.ctx;
      const cx = RenderState.center.x;
      const cy = RenderState.center.y;
      const p1Char = RenderUI.characterFor("player");
      const p2Char = RenderUI.characterFor("computer");
      const p1El = elementColorsFor(p1Char || {});
      const p2El = elementColorsFor(p2Char || {});
      const pulse = 0.5 + 0.5 * Math.sin(now / 1400);
      const rot1 = now / 28000;
      const rot2 = -now / 21000;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Outer celestial runic ring
      ctx.beginPath();
      ctx.arc(cx, cy, arenaRadius * 1.03, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.12 + pulse * 0.08})`;
      ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.05);
      ctx.stroke();

      // Secondary counter-rotating dashed arcane compass ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot1);
      ctx.beginPath();
      ctx.arc(0, 0, arenaRadius * 1.065, 0, Math.PI * 2);
      ctx.setLineDash([12, 18, 4, 18]);
      ctx.strokeStyle = hexToRgba(p1El.glow || "#fde68a", 0.14 + pulse * 0.06);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);

      // 12 compass rune ticks
      for (let i = 0; i < 12; i += 1) {
        const a = (Math.PI * 2 * i) / 12;
        const inner = arenaRadius * (i % 2 === 0 ? 1.01 : 1.035);
        const outer = arenaRadius * (i % 2 === 0 ? 1.095 : 1.075);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
        ctx.strokeStyle = i % 2 === 0
          ? hexToRgba(p1El.secondary || "#fbbf24", 0.24 + pulse * 0.1)
          : hexToRgba(p2El.secondary || "#a78bfa", 0.2 + pulse * 0.08);
        ctx.lineWidth = i % 2 === 0 ? 2 : 1.2;
        ctx.stroke();
      }
      ctx.restore();

      // Counter-rotating subtle hexagonal sacred geometry halo
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot2);
      traceHexPath(ctx, 0, 0, arenaRadius * 1.055);
      ctx.strokeStyle = hexToRgba(p2El.glow || "#c4b5fd", 0.09 + pulse * 0.05);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      // Floating ambient luminous dust motes across the arena
      const moteCount = Math.max(8, Math.floor(18 * visualLoadScale()));
      for (let i = 0; i < moteCount; i += 1) {
        const angle = (i * 2.39996) + now / (9500 + (i % 5) * 1800) * (i % 2 ? 1 : -1);
        const dist = arenaRadius * (0.28 + ((i * 37) % 100) / 130);
        const mx = cx + Math.cos(angle) * dist;
        const my = cy + Math.sin(angle) * dist * 0.92 - ((now / 40 + i * 23) % 28);
        const mAlpha = (0.14 + 0.16 * Math.sin(now / 700 + i * 1.7));
        const mColor = i % 2 === 0 ? (p1El.glow || "#fde68a") : (p2El.glow || "#c4b5fd");
        ctx.beginPath();
        ctx.arc(mx, my, 1.3 + (i % 3) * 0.65, 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(mColor, Math.max(0.04, mAlpha));
        ctx.fill();
      }

      ctx.restore();
    }

    function draw() {
      if (isEffectComparisonMode()) {
        drawEffectComparisonBoard(performance.now());
        return;
      }
      const now = performance.now();
      const rect = getViewportRect();
      const ctx = RenderDom.ctx;
      ctx.clearRect(0, 0, rect.width, rect.height);

      // Rich deep twilight arena backdrop gradient
      const bgGrad = ctx.createRadialGradient(
        RenderState.center.x || rect.width * 0.5,
        RenderState.center.y || rect.height * 0.5,
        Math.min(rect.width, rect.height) * 0.08,
        RenderState.center.x || rect.width * 0.5,
        RenderState.center.y || rect.height * 0.5,
        Math.max(rect.width, rect.height) * 0.78
      );
      bgGrad.addColorStop(0, "#162033");
      bgGrad.addColorStop(0.55, "#0f1624");
      bgGrad.addColorStop(1, "#080c15");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, rect.width, rect.height);

      const shake = boardShakeOffset(now);
      const impactScale = getImpactCameraScale(now);
      const camCenterX = RenderState.center.x || rect.width * 0.5;
      const camCenterY = RenderState.center.y || rect.height * 0.5;
      ctx.save();
      if (impactScale !== 1) {
        ctx.translate(camCenterX, camCenterY);
        ctx.scale(impactScale, impactScale);
        ctx.translate(-camCenterX, -camCenterY);
      }
      ctx.translate(shake.x, shake.y);
      drawElementalBackdrop(now);

      const boardCache = ensureStaticBoardCache(rect.width, rect.height);
      drawArenaAltarFrame(now, boardCache.arenaRadius);
      ctx.drawImage(boardCache.canvas, 0, 0, rect.width, rect.height);

      // Dynamic tile floor rune glows (footsteps, food bursts, skill impacts)
      updateAndDrawTileGlows(now);

      RenderState.foods.forEach(food => {
        const type = RenderUI.foodTypeIds(food).map(typeId => RenderConfig.foodTypeById.get(typeId)).filter(Boolean);
        const { x, y } = RenderGame.axialToPixel(food);
        drawFoodToken(x, y, type, now, food);
      });

      drawProjectiles();
      drawDirectionalAttackPreview(now);
      drawTarget(now);
      drawHazards();
      drawQuetzalBloomPreview(now);
      drawBlasts();

      if (RenderState.computerSnake) {
        const computerCharacter = RenderUI.characterFor("computer");
        drawSnake(RenderState.computerSnake, {
          head: computerCharacter.color,
          body: computerCharacter.body,
          headLine: computerCharacter.line,
          bodyLine: RenderConfig.colors.computerBodyLine,
          ownerColor: RenderConfig.colors.computerHead,
          ownerLine: RenderConfig.colors.computerHeadLine,
          character: computerCharacter,
          owner: "computer",
          direction: RenderState.computerDir,
          alpha: RenderGame.sandwormUndergroundAlpha("computer", now)
        }, now);
      }

      if (RenderState.snake) {
        const playerCharacter = RenderUI.characterFor("player");
        drawSnake(RenderState.snake, {
          head: playerCharacter.color,
          body: playerCharacter.body,
          headLine: playerCharacter.line,
          bodyLine: RenderConfig.colors.bodyLine,
          ownerColor: RenderConfig.colors.head,
          ownerLine: RenderConfig.colors.headLine,
          character: playerCharacter,
          owner: "player",
          direction: RenderState.dir,
          alpha: RenderGame.sandwormUndergroundAlpha("player", now)
        }, now);
      }

      drawStatusEffects(now);
      updateAndDrawParticles(now);
      updateAndDrawFloatingTexts(now);
      ctx.restore();

      // Post-FX (vignette, ultimate elemental screen flash & impact speedlines)
      drawScreenPostFx(now, rect);
    }


    Object.assign(RenderHooks, {
      comparisonLoop,
      draw,
      emitBlastVfx,
      emitDamagePopup,
      emitFoodBurst,
      isEffectComparisonMode,
      recordSnakeStep,
      requestPreviewDraw,
      resetVfx,
      triggerBoardShake,
      triggerHitImpact,
      triggerUltimateCutin
    });

export {
  HexSnakeRenderHooks,
  HexSnakeRenderHooks as renderHooks,
  draw,
  getViewportRect
};
