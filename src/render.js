import { HexSnakeRenderHooks, RenderConfig, RenderDom, RenderGame, RenderHooks, RenderPlatform, RenderState, RenderUI } from "./render/context.js";
import { drawEffectComparisonBoard, drawFoodToken, drawSnake, drawStatusEffects, isEffectComparisonMode } from "./render/entities.js";
import { boardShakeOffset, drawElementalBackdrop, triggerBoardShake } from "./render/primitives.js";
import { drawBlasts, drawDirectionalAttackPreview, drawHazards, drawProjectiles, drawTarget, requestPreviewDraw } from "./render/projectiles-previews.js";
import { drawQuetzalBloomPreview } from "./render/ultimate-effects.js";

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
      key: ""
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

    function ensureStaticBoardCache(width, height) {
      const dpr = RenderState.viewportDpr || RenderPlatform.display.devicePixelRatio();
      const cacheKey = `${Math.round(width)}x${Math.round(height)}@${dpr}:${RenderState.radius}:${RenderState.cellSize}:${RenderState.cells.length}`;
      if (staticBoardCache.canvas && staticBoardCache.key === cacheKey) {
        return staticBoardCache.canvas;
      }
      const offscreen = staticBoardCache.canvas || document.createElement("canvas");
      offscreen.width = Math.max(1, Math.floor(width * dpr));
      offscreen.height = Math.max(1, Math.floor(height * dpr));
      const octx = offscreen.getContext("2d");
      octx.setTransform(dpr, 0, 0, dpr, 0, 0);
      octx.clearRect(0, 0, width, height);
      const cellRadius = RenderState.cellSize * 0.94;
      for (let i = 0; i < RenderState.cells.length; i += 1) {
        const cell = RenderState.cells[i];
        const { x, y } = RenderGame.axialToPixel(cell);
        const shade = (cell.q - cell.r + RenderState.radius) % 2 === 0 ? RenderConfig.colors.cell : RenderConfig.colors.cellAlt;
        octx.beginPath();
        for (let corner = 0; corner < 6; corner += 1) {
          const angle = (Math.PI / 180) * (60 * corner - 30);
          const px = x + cellRadius * Math.cos(angle);
          const py = y + cellRadius * Math.sin(angle);
          if (corner === 0) octx.moveTo(px, py);
          else octx.lineTo(px, py);
        }
        octx.closePath();
        octx.fillStyle = shade;
        octx.fill();
        octx.strokeStyle = RenderConfig.colors.cellLine;
        octx.lineWidth = 1;
        octx.stroke();
      }
      staticBoardCache = { canvas: offscreen, key: cacheKey };
      return offscreen;
    }

    function draw() {
      if (isEffectComparisonMode()) {
        drawEffectComparisonBoard(performance.now());
        return;
      }
      const now = performance.now();
      const rect = getViewportRect();
      RenderDom.ctx.clearRect(0, 0, rect.width, rect.height);
      RenderDom.ctx.fillStyle = "#111720";
      RenderDom.ctx.fillRect(0, 0, rect.width, rect.height);
      const shake = boardShakeOffset(now);
      RenderDom.ctx.save();
      RenderDom.ctx.translate(shake.x, shake.y);
      drawElementalBackdrop(now);

      const boardCanvas = ensureStaticBoardCache(rect.width, rect.height);
      RenderDom.ctx.drawImage(boardCanvas, 0, 0, rect.width, rect.height);

      RenderState.foods.forEach(food => {
        const type = RenderUI.foodTypeIds(food).map(typeId => RenderConfig.foodTypeById.get(typeId)).filter(Boolean);
        const { x, y } = RenderGame.axialToPixel(food);
        drawFoodToken(x, y, type);
      });

      drawProjectiles();
      drawDirectionalAttackPreview(now);
      drawTarget();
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
        });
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
        });
      }

      drawStatusEffects(now);
      RenderDom.ctx.restore();
    }


    Object.assign(RenderHooks, {
      comparisonLoop,
      draw,
      isEffectComparisonMode,
      requestPreviewDraw,
      triggerBoardShake
    });

export {
  HexSnakeRenderHooks,
  HexSnakeRenderHooks as renderHooks,
  draw,
  getViewportRect
};
