import { draw } from "./../render.js";
import { RenderAI, RenderConfig, RenderDom, RenderGame, RenderReplay, RenderState, RenderUI } from "./context.js";
import { hexToRgba } from "./entities.js";
import { drawElementAura, drawElementCellTextureWash, drawElementCircleTexture, drawElementMotifs, drawElementWake, drawFlameTongue, drawPathTextureTrail, drawPulseRing, effectVisualPlanFor, elementColorsFor, isUltimateVisualType, paletteColor, waveValue } from "./primitives.js";
import { drawSmallCastFrame, drawSmallImpactFrame, drawSmallSkillIcon, drawSmallSkillTrail, drawUltimateImpactFrame } from "./small-skills.js";
import { drawBuddhaPalmSeal, drawDarkGuKingTornado, drawDragonBigBurst, drawDragonSpiritRadiance, drawEnergyBeamBurst, drawFrostFreezeBurst, drawFrostMagicCircle, drawGhostFireBurn, drawLightningBetween, drawLobsterPalmUltimate, drawNuclearBloom, drawPoisonVortex, drawRadiationDust, drawRailgunLine, drawSandBurial, drawSandTornadoProjectile, drawSuperBlackHole, drawSwampForestBloom } from "./ultimate-effects.js";
import { emitProjectileTrailParticle } from "./vfx-engine.js";

    function drawSmallProjectileHead(x, y, projectile, progress, character, angle = 0) {
      const element = elementColorsFor(character);
      const projectileScale = projectile.kind === "lobsterPalm" ? 1.45 : 1;
      const size = RenderState.cellSize * Math.max(0.48, Math.min(0.86, 0.42 + (projectile.radius || 1) * 0.08)) * projectileScale;
      const pulse = 0.9 + waveValue(progress, 0.2) * 0.16;
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.lineJoin = "round";
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.shadowColor = hexToRgba(element.glow, 0.72);
      RenderDom.ctx.shadowBlur = RenderState.cellSize * 0.22;

      if ((projectile.visualType || "").startsWith("lobster-palm")) {
        drawGhostFireBurn(0, 0, size * 0.92, progress, character, 0.5);
        drawBuddhaPalmSeal(0, 0, size * 0.72, progress, character, 0.92, projectile.hand || "right");
        RenderDom.ctx.restore();
        return;
      }

      if (projectile.profile === "small") {
        drawSmallSkillIcon(0, 0, size * 1.05, progress, character, 0, 1);
        RenderDom.ctx.restore();
        return;
      }

      if (character.id === "dragon") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(size * 0.78, 0);
        RenderDom.ctx.lineTo(-size * 0.22, -size * 0.28);
        RenderDom.ctx.lineTo(-size * 0.06, 0);
        RenderDom.ctx.lineTo(-size * 0.22, size * 0.28);
        RenderDom.ctx.closePath();
        RenderDom.ctx.fillStyle = hexToRgba(element.hot, 0.92);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(element.deep, 0.95);
        RenderDom.ctx.lineWidth = Math.max(1.5, RenderState.cellSize * 0.055);
        RenderDom.ctx.stroke();
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(-size * 0.62, -size * 0.18);
        RenderDom.ctx.lineTo(-size * 0.3, 0);
        RenderDom.ctx.lineTo(-size * 0.62, size * 0.18);
        RenderDom.ctx.strokeStyle = hexToRgba(element.secondary, 0.88);
        RenderDom.ctx.stroke();
      } else if (character.id === "sandworm") {
        drawSandTornadoProjectile(0, 0, size * 1.1, progress, character, 0.98);
      } else if (character.id === "quetzal") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(size * 0.78, 0);
        RenderDom.ctx.lineTo(-size * 0.46, -size * 0.12);
        RenderDom.ctx.lineTo(-size * 0.28, 0);
        RenderDom.ctx.lineTo(-size * 0.46, size * 0.12);
        RenderDom.ctx.closePath();
        RenderDom.ctx.fillStyle = hexToRgba(element.secondary, 0.9);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(element.deep, 0.9);
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * 0.05);
        RenderDom.ctx.stroke();
        [-1, 1].forEach(mirror => {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(-size * 0.2, 0);
          RenderDom.ctx.quadraticCurveTo(-size * 0.54, mirror * size * 0.34, -size * 0.86, mirror * size * 0.16);
          RenderDom.ctx.quadraticCurveTo(-size * 0.54, mirror * size * 0.08, -size * 0.2, 0);
          RenderDom.ctx.fillStyle = hexToRgba(element.primary, 0.74);
          RenderDom.ctx.fill();
          RenderDom.ctx.strokeStyle = hexToRgba(element.glow, 0.84);
          RenderDom.ctx.stroke();
        });
      } else if (character.id === "moray") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(0, 0, size * 0.5 * pulse, size * 0.34 * pulse, 0, 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(element.deep, 0.88);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(element.hot, 0.92);
        RenderDom.ctx.lineWidth = Math.max(1.8, RenderState.cellSize * 0.065);
        RenderDom.ctx.stroke();
        for (let i = 0; i < 3; i += 1) {
          RenderDom.ctx.beginPath();
          const offset = -0.28 + i * 0.28;
          RenderDom.ctx.moveTo(-size * 0.12, size * offset);
          RenderDom.ctx.lineTo(size * 0.1, size * (offset - 0.16));
          RenderDom.ctx.lineTo(size * 0.32, size * offset);
          RenderDom.ctx.strokeStyle = hexToRgba(i % 2 ? element.secondary : element.glow, 0.92);
          RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.044);
          RenderDom.ctx.stroke();
        }
      } else if (character.id === "lobster") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(size * 0.7, 0);
        RenderDom.ctx.lineTo(size * 0.18, -size * 0.3);
        RenderDom.ctx.lineTo(-size * 0.44, -size * 0.22);
        RenderDom.ctx.lineTo(-size * 0.62, 0);
        RenderDom.ctx.lineTo(-size * 0.44, size * 0.22);
        RenderDom.ctx.lineTo(size * 0.18, size * 0.3);
        RenderDom.ctx.closePath();
        RenderDom.ctx.fillStyle = hexToRgba(element.primary, 0.92);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(element.deep, 0.98);
        RenderDom.ctx.lineWidth = Math.max(1.6, RenderState.cellSize * 0.06);
        RenderDom.ctx.stroke();
        [-1, 1].forEach(mirror => {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(size * 0.36, mirror * size * 0.08);
          RenderDom.ctx.quadraticCurveTo(size * 0.62, mirror * size * 0.38, size * 0.86, mirror * size * 0.18);
          RenderDom.ctx.strokeStyle = hexToRgba(element.secondary, 0.95);
          RenderDom.ctx.lineWidth = Math.max(1.8, RenderState.cellSize * 0.07);
          RenderDom.ctx.stroke();
        });
        drawFlameTongue(-size * 0.76, 0, size * 0.3, -Math.PI / 2, element.secondary, element.glow, 0.78);
      } else if (character.id === "gu_king") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(0, 0, size * 0.42 * pulse, 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba("#111827", 0.96);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(element.primary, 0.95);
        RenderDom.ctx.lineWidth = Math.max(1.7, RenderState.cellSize * 0.062);
        RenderDom.ctx.stroke();
        for (let i = 0; i < 6; i += 1) {
          const legAngle = i * Math.PI / 3 + progress * Math.PI;
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(Math.cos(legAngle) * size * 0.24, Math.sin(legAngle) * size * 0.24);
          RenderDom.ctx.lineTo(Math.cos(legAngle) * size * 0.62, Math.sin(legAngle) * size * 0.48);
          RenderDom.ctx.strokeStyle = hexToRgba(i % 2 ? element.glow : element.primary, 0.82);
          RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * 0.038);
          RenderDom.ctx.stroke();
        }
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(size * 0.18, -size * 0.1, size * 0.08, 0, Math.PI * 2);
        RenderDom.ctx.arc(size * 0.18, size * 0.1, size * 0.08, 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(element.hot, 0.92);
        RenderDom.ctx.fill();
      } else {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(0, 0, size * 0.38 * pulse, 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(element.primary, 0.9);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(element.glow, 0.95);
        RenderDom.ctx.lineWidth = Math.max(1.5, RenderState.cellSize * 0.055);
        RenderDom.ctx.stroke();
      }

      RenderDom.ctx.restore();
    }

    function drawProjectileCore(x, y, projectile, progress, character, travelAngle = 0) {
      const radiusPx = RenderState.cellSize * Math.max(0.7, projectile.radius || 1);
      const type = projectile.visualType || RenderGame.attackVisualType(projectile.owner, projectile.profile);
      const isBig = projectile.profile === "big" || isUltimateVisualType(type);
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      drawElementAura(x, y, radiusPx * (isBig ? 1.05 : 0.72), progress, character, isBig ? 0.72 : 0.34);
      if (type.startsWith("lobster-palm") && projectile.kind === "lobsterPalm") {
        drawElementAura(x, y, radiusPx * 0.86, progress, character, 0.42);
        drawSmallProjectileHead(x, y, projectile, progress, character, travelAngle);
        RenderDom.ctx.restore();
        return;
      }
      if (!isBig) {
        drawSmallCastFrame(x, y, radiusPx, progress, character, 0.92);
        drawSmallProjectileHead(x, y, projectile, progress, character, travelAngle);
        RenderDom.ctx.restore();
        return;
      }
      drawUltimateImpactFrame(x, y, radiusPx * 0.9, progress, character, 0.62);
      drawElementMotifs(x, y, radiusPx * 1.08, progress, character, 0.95, 16);
      if (type.startsWith("dragon-spirit")) {
        drawFrostFreezeBurst(x, y, radiusPx * 0.9, progress, character, 0.86);
      } else if (type.startsWith("dragon")) {
        drawEnergyBeamBurst(x, y, radiusPx * 0.78, progress, character, 0.82);
      } else if (type.startsWith("sandworm")) {
        drawSandBurial(x, y, radiusPx * 0.94, progress, character, 0.72);
      } else if (type.startsWith("quetzal")) {
        drawSwampForestBloom(x, y, radiusPx * 0.72, progress, character, 0.72);
      } else if (type.startsWith("moray")) {
        drawPulseRing(x, y, radiusPx * 0.82, progress, character.color, character.line, 1.28);
        for (let i = 0; i < 8; i += 1) {
          const angle = progress * Math.PI * 6 + i * Math.PI * 2 / 8;
          drawLightningBetween(
            { x: x + Math.cos(angle) * radiusPx * 0.16, y: y + Math.sin(angle) * radiusPx * 0.16 },
            { x: x + Math.cos(angle) * radiusPx * 0.64, y: y + Math.sin(angle) * radiusPx * 0.64 },
            progress + i * 0.09,
            paletteColor(character, i),
            1.24,
            5
          );
        }
      } else if (type.startsWith("lobster-palm")) {
        drawGhostFireBurn(x, y, radiusPx * 0.82, progress, character, 0.48);
        drawBuddhaPalmSeal(x, y, radiusPx * 0.92, progress, character, 0.92, projectile.hand || "right");
      } else if (type.startsWith("lobster")) {
        drawNuclearBloom(x, y, radiusPx * 0.74, progress, character, 0.68);
      } else if (type.startsWith("gu_king")) {
        drawDarkGuKingTornado(x, y, radiusPx * 0.92, progress, character, 0.82);
      } else {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, Math.max(5, RenderState.cellSize * 0.16), 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = character.color;
        RenderDom.ctx.fill();
      }
      RenderDom.ctx.restore();
    }

    function cachedEffectCells(effect, cacheKey, sourceCells, width, excludedCells = [], minDistance = 0) {
      if (!effect) return RenderGame.cellsNearCells(sourceCells, width, excludedCells, minDistance);
      if (!effect[cacheKey]) effect[cacheKey] = RenderGame.cellsNearCells(sourceCells, width, excludedCells, minDistance);
      return effect[cacheKey];
    }

    function drawProjectiles() {
      const now = performance.now();
      RenderState.projectiles.forEach(projectile => {
        if (projectile.createdAt && now < projectile.createdAt) return;
        const blastCharacter = RenderGame.characterForVisualType(projectile.owner, projectile.visualType);
        if (projectile.hidden) {
          const progress = Math.min(1, Math.max(0, (now - projectile.createdAt) / (projectile.delay || RenderConfig.baseAttackDelayMs)));
          const timeToImpact = projectile.impactAt - now;
          const target = RenderGame.axialToPixel(projectile.target);
          if ((projectile.visualType || "").startsWith("sandworm")) {
            if (timeToImpact > RenderConfig.sandwormRevealBeforeImpactMs) return;
            const warningProgress = Math.max(0, 1 - timeToImpact / RenderConfig.sandwormRevealBeforeImpactMs);
            const warningRadius = RenderState.cellSize * Math.max(2.4, (projectile.radius || 1) * 4.4);
            const warningPlan = effectVisualPlanFor(projectile.visualType, "warning", blastCharacter);
            drawElementCircleTexture(target.x, target.y, warningRadius, warningProgress, blastCharacter, warningPlan.textureAlpha, {
              seed: `${projectile.visualType}:${projectile.impactAt}:warning`,
              density: warningPlan.density,
              size: warningPlan.size,
              maxParticles: warningPlan.maxParticles,
              spin: warningPlan.spin,
              ellipse: warningPlan.ellipse
            });
            drawUltimateImpactFrame(target.x, target.y, warningRadius * 0.72, warningProgress, blastCharacter, 0.62 + warningProgress * 0.28);
            drawSuperBlackHole(target.x, target.y, warningRadius, warningProgress, blastCharacter, 0.74 + warningProgress * 0.26);
          }
          return;
        }
        if (projectile.kind === "lobsterPalm") {
          const progress = Math.min(1, Math.max(0, (now - projectile.createdAt) / (projectile.delay || RenderConfig.baseAttackDelayMs)));
          const point = RenderGame.pointAlongPath(projectile.source || projectile.target, projectile.pathCells || [projectile.target], progress);
          drawPathTextureTrail(projectile.source || projectile.target, projectile.pathCells || [projectile.target], progress, blastCharacter, {
            visualType: projectile.visualType,
            seed: projectile.createdAt,
            alpha: (projectile.visualType || "").startsWith("lobster-palm") ? 0.88 : 0.72
          });
          drawProjectileCore(point.x, point.y, projectile, progress, blastCharacter, point.angle || 0);
          return;
        }
        if (projectile.kind === "line" || projectile.kind === "lineHazardSetup") {
          const progress = Math.min(1, Math.max(0, (now - projectile.createdAt) / (projectile.delay || RenderConfig.baseAttackDelayMs)));
          const lineTextureCells = cachedEffectCells(projectile, "visualCells", projectile.lineCells, projectile.width, projectile.excludedCells);
          const linePlan = effectVisualPlanFor(projectile.visualType, "line", blastCharacter);
          if ((projectile.visualType || "").startsWith("moray")) {
            drawElementCellTextureWash(lineTextureCells, blastCharacter, progress, linePlan.textureAlpha, {
              seed: `${projectile.visualType}:${projectile.createdAt}`,
              maxParticles: Math.min(linePlan.maxParticles, 72),
              perCell: linePlan.perCell,
              size: linePlan.size,
              spin: linePlan.spin,
              drift: linePlan.drift
            });
            drawRailgunLine(projectile, progress, 0.64 + progress * 0.28, blastCharacter);
            return;
          }
          if ((projectile.visualType || "").startsWith("dragon")) {
            drawElementCellTextureWash(lineTextureCells, blastCharacter, progress, linePlan.textureAlpha, {
              seed: `${projectile.visualType}:${projectile.createdAt}`,
              maxParticles: Math.min(linePlan.maxParticles, 72),
              perCell: linePlan.perCell,
              size: linePlan.size,
              spin: linePlan.spin,
              drift: linePlan.drift
            });
            const start = RenderGame.axialToPixel(projectile.source || projectile.lineCells[0]);
            const end = RenderGame.axialToPixel(projectile.target || projectile.lineCells[projectile.lineCells.length - 1]);
            const x = start.x + (end.x - start.x) * progress;
            const y = start.y + (end.y - start.y) * progress;
            const radiusPx = RenderState.cellSize * Math.max(1.25, (projectile.width || 1) + 1.05);
            drawEnergyBeamBurst(x, y, radiusPx, progress, blastCharacter, 0.94);
            drawPulseRing(x, y, radiusPx * 0.78, progress, blastCharacter.color, blastCharacter.line, 1.2);
            return;
          }
          const alpha = 0.3 + progress * 0.48;
          drawElementCellTextureWash(lineTextureCells, blastCharacter, progress, linePlan.textureAlpha * 0.86, {
            seed: `${projectile.visualType}:${projectile.createdAt}`,
            maxParticles: Math.min(linePlan.maxParticles, 64),
            perCell: linePlan.perCell,
            size: linePlan.size,
            spin: linePlan.spin,
            drift: linePlan.drift
          });
          lineTextureCells.forEach(cell => {
            const { x, y } = RenderGame.axialToPixel(cell);
            drawElementAura(x, y, RenderState.cellSize * 0.7, progress + cell.q * 0.02, blastCharacter, 0.22);
            RenderGame.hexPath(x, y, RenderState.cellSize * 0.88);
            RenderDom.ctx.fillStyle = hexToRgba(blastCharacter.accent || blastCharacter.color, alpha);
            RenderDom.ctx.fill();
            RenderDom.ctx.strokeStyle = hexToRgba(blastCharacter.line, alpha + 0.16);
            RenderDom.ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.035);
            RenderDom.ctx.stroke();
            if (cell.q % 2 === 0) drawElementMotifs(x, y, RenderState.cellSize * 0.62, progress + cell.r * 0.03, blastCharacter, 0.62, 6);
          });
          const visibleCells = projectile.lineCells.slice(0, Math.max(0, Math.floor(projectile.lineCells.length * progress)));
          for (let i = 1; i < visibleCells.length; i += 1) {
            drawLightningBetween(RenderGame.axialToPixel(visibleCells[i - 1]), RenderGame.axialToPixel(visibleCells[i]), progress + i * 0.07, blastCharacter.accent, 1.3, 5);
          }
          return;
        }
        if (projectile.kind === "headCircle") {
          const progress = Math.min(1, Math.max(0, (now - projectile.createdAt) / (projectile.delay || RenderConfig.baseAttackDelayMs)));
          const target = RenderGame.axialToPixel(projectile.followHead ? RenderAI.ownerHead(projectile.owner) : projectile.target);
          const type = projectile.visualType || "";
          const headCirclePlan = effectVisualPlanFor(type, type.startsWith("dragon-spirit") ? "warning" : "radiation", blastCharacter);
          const warningRadius = RenderState.cellSize * Math.max(1.35, projectile.radius || 1) * 1.04;
          drawElementCircleTexture(target.x, target.y, warningRadius, progress, blastCharacter, headCirclePlan.textureAlpha * 0.7, {
            seed: `${projectile.visualType}:${projectile.createdAt}:headCircle`,
            density: headCirclePlan.density,
            size: headCirclePlan.size,
            maxParticles: headCirclePlan.maxParticles,
            spin: headCirclePlan.spin,
            ellipse: headCirclePlan.ellipse
          });
          if (type.startsWith("dragon-spirit")) {
            drawFrostFreezeBurst(target.x, target.y, RenderState.cellSize * Math.max(1.35, projectile.radius || 1) * 1.08, progress, blastCharacter, 0.72 + progress * 0.2);
          } else {
            drawUltimateImpactFrame(target.x, target.y, RenderState.cellSize * Math.max(1.35, projectile.radius || 1) * 1.04, progress, blastCharacter, 0.58 + progress * 0.22);
            drawNuclearBloom(target.x, target.y, RenderState.cellSize * Math.max(1.2, projectile.radius || 1) * 0.96, progress, blastCharacter, 0.36 + progress * 0.32);
            drawPulseRing(target.x, target.y, RenderState.cellSize * Math.max(1.2, projectile.radius || 1) * (0.72 + progress * 0.5), progress, blastCharacter.color, blastCharacter.line, 1.08);
          }
          return;
        }
        const start = RenderGame.axialToPixel(projectile.source || projectile.target);
        const end = RenderGame.axialToPixel(projectile.target);
        const progress = Math.min(1, Math.max(0, (now - projectile.createdAt) / (projectile.delay || RenderConfig.baseAttackDelayMs)));
        const x = start.x + (end.x - start.x) * progress;
        const y = start.y + (end.y - start.y) * progress;
        const isSmallProjectile = projectile.profile === "small";
        const arcHeight = Math.sin(progress * Math.PI) * RenderState.cellSize * (isSmallProjectile ? 0.82 : 1.5);
        const projectilePoint = { x, y: y - arcHeight };
        const travelAngle = Math.atan2(end.y - start.y, end.x - start.x);
        if (!isSmallProjectile) {
          drawLightningBetween(start, projectilePoint, progress, blastCharacter.line, 0.85, 5);
          drawElementWake(start, projectilePoint, progress, blastCharacter);
        } else {
          drawSmallSkillTrail(start, projectilePoint, progress, blastCharacter, 0.88);
        }
        emitProjectileTrailParticle(projectilePoint.x, projectilePoint.y, blastCharacter, !isSmallProjectile, now);
        drawProjectileCore(projectilePoint.x, projectilePoint.y, projectile, progress, blastCharacter, travelAngle);

        // Glowing animated landing zone warning ring
        const landR = RenderState.cellSize * Math.max(0.58, (projectile.radius || 1) * (0.4 + progress * 0.25));
        RenderDom.ctx.save();
        RenderDom.ctx.globalCompositeOperation = "lighter";
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(end.x, end.y, landR, 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(blastCharacter.line, 0.45 + progress * 0.42);
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.062);
        RenderDom.ctx.stroke();
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(end.x, end.y, landR * (1 - progress * 0.62), 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba("#ffffff", 0.35 + progress * 0.35);
        RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.036);
        RenderDom.ctx.stroke();
        RenderDom.ctx.restore();
      });
    }

    function activeAttackPreviewProfile() {
      if (RenderState.controlAttackPointer) return "big";
      if (RenderState.keyboardAttackPreview) return RenderState.keyboardAttackPreview.profile || RenderState.selectedAttackProfile;
      return RenderState.attackPointer?.previewProfile || RenderState.selectedAttackProfile;
    }

    function drawTarget(now = performance.now()) {
      if (
        RenderState.hoverCell
        && RenderState.running
        && !RenderState.paused
        && !RenderState.targetActive
        && !RenderReplay.isPlaybackMode()
      ) {
        const hoverPos = RenderGame.axialToPixel(RenderState.hoverCell);
        const hoverCtx = RenderDom.ctx;
        const hoverPulse = 0.5 + 0.5 * Math.sin(now / 280);
        hoverCtx.save();
        RenderGame.hexPath(hoverPos.x, hoverPos.y, RenderState.cellSize * 0.9);
        hoverCtx.fillStyle = `rgba(250, 204, 21, ${(0.06 + hoverPulse * 0.04).toFixed(3)})`;
        hoverCtx.fill();
        hoverCtx.strokeStyle = `rgba(253, 224, 71, ${(0.42 + hoverPulse * 0.2).toFixed(3)})`;
        hoverCtx.lineWidth = 1.6;
        hoverCtx.stroke();
        hoverCtx.restore();
      }
      if (RenderReplay.isPlaybackMode() && !RenderState.targetActive) return;
      if (!RenderState.targetCell || !RenderState.snake) return;
      const profile = activeAttackPreviewProfile();
      if (!RenderState.targetActive && !RenderUI.canAttack("player", profile)) return;
      if (profile === "big" && RenderUI.characterFor("player").id === "sandworm") return;
      const { x, y } = RenderGame.axialToPixel(RenderState.targetCell);
      const canCast = RenderUI.canAttack("player", profile);
      const previewRadius = Math.max(1, RenderUI.blastRadius(RenderState.playerStock) + (profile === "small" ? -1 : 0));
      const r = RenderState.cellSize * previewRadius * 1.52;
      const pulse = 0.5 + 0.5 * Math.sin(now / 320);
      const rot = now / 1800;
      const ctx = RenderDom.ctx;
      const mainColor = canCast ? "#fde047" : "#94a3b8";
      const fillBase = canCast ? "#f59e0b" : "#94a3b8";

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Soft radial danger-zone fill
      const areaGrad = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
      areaGrad.addColorStop(0, hexToRgba(fillBase, canCast ? 0.18 + pulse * 0.08 : 0.08));
      areaGrad.addColorStop(0.75, hexToRgba(fillBase, canCast ? 0.09 : 0.04));
      areaGrad.addColorStop(1, hexToRgba(mainColor, canCast ? 0.24 : 0.08));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = areaGrad;
      ctx.fill();

      // Rotating outer arcane aiming ring
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = hexToRgba(mainColor, canCast ? 0.72 + pulse * 0.2 : 0.36);
      ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.065);
      ctx.setLineDash([10, 8]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4 cardinal lock-on ticks
      for (let i = 0; i < 4; i += 1) {
        const a = (Math.PI / 2) * i;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (r * 0.86), Math.sin(a) * (r * 0.86));
        ctx.lineTo(Math.cos(a) * (r * 1.08), Math.sin(a) * (r * 1.08));
        ctx.strokeStyle = hexToRgba("#ffffff", canCast ? 0.78 : 0.35);
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();

      // Center pulsing hex reticle
      RenderGame.hexPath(x, y, RenderState.cellSize * (0.56 + pulse * 0.08));
      ctx.strokeStyle = RenderConfig.colors.target;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    function directionalPreviewState() {
      if (!RenderState.snake?.length) return null;
      const character = RenderUI.characterFor("player");
      if (activeAttackPreviewProfile() !== "big" || !RenderAI.bigAttackUsesDrawnDirection(character.id)) return null;
      if (RenderState.keyboardAttackPreview?.profile === "big" && Number.isInteger(RenderState.keyboardAttackPreview.direction)) {
        return {
          character,
          direction: RenderState.keyboardAttackPreview.direction,
          origin: RenderState.keyboardAttackPreview.origin || RenderState.snake[0],
          target: RenderState.keyboardAttackPreview.target || RenderGame.opponentHeadTarget(),
          fromKeyboard: true
        };
      }
      if (RenderState.controlAttackPointer) {
        return {
          character,
          direction: RenderState.controlAttackPointer.direction,
          origin: RenderState.snake[0],
          target: RenderGame.opponentHeadTarget(),
          fromControlPad: true
        };
      }
      if (!RenderState.attackPointer) return null;
      const target = character.id === "moray" && RenderState.attackPointer.moved
        ? RenderState.attackPointer.currentCell
        : RenderGame.opponentHeadTarget();
      const direction = RenderState.attackPointer.moved
        ? RenderGame.directionFromSourceToTarget(RenderState.attackPointer.startCell, RenderState.attackPointer.currentCell, RenderGame.directionFromSourceToTarget(RenderState.snake[0], target, RenderGame.ownerDirection("player")))
        : RenderGame.directionFromSourceToTarget(RenderState.snake[0], target, RenderGame.ownerDirection("player"));
      const origin = character.id === "moray" && RenderState.attackPointer.moved ? target : RenderState.snake[0];
      return {
        character,
        direction,
        origin,
        target,
        dragStart: RenderState.attackPointer.moved ? RenderState.attackPointer.startCell : null,
        dragTarget: RenderState.attackPointer.moved ? RenderState.attackPointer.currentCell : null
      };
    }

    function directionalPreviewPath(origin, direction, character) {
      if (!origin || !Number.isInteger(direction)) return [];
      if (character.id === "moray") return RenderGame.boardLineThrough(origin, direction);
      const targetSnake = RenderState.computerSnake || [];
      const predictedPath = character.id === "lobster"
        ? RenderGame.lobsterFistPath(RenderState.snake[0], direction, targetSnake)
        : [];
      if (predictedPath.length) return predictedPath;
      const path = [];
      let cursor = { q: origin.q, r: origin.r };
      for (let step = 0; step < RenderState.targetMaxHex; step += 1) {
        cursor = RenderGame.nextWrappedCell(cursor, direction);
        path.push({ q: cursor.q, r: cursor.r });
      }
      return path;
    }

    function directionalPreviewKey(preview, character) {
      const originKey = preview.origin ? RenderGame.keyOf(preview.origin) : "none";
      const targetKey = preview.target ? RenderGame.keyOf(preview.target) : "none";
      const dragStartKey = preview.dragStart ? RenderGame.keyOf(preview.dragStart) : "none";
      const dragTargetKey = preview.dragTarget ? RenderGame.keyOf(preview.dragTarget) : "none";
      const playerSnakeKey = RenderState.snake?.map(RenderGame.keyOf).join("|") || "";
      const computerSnakeKey = RenderState.computerSnake?.map(RenderGame.keyOf).join("|") || "";
      const stockKey = RenderConfig.foodTypes.map(type => `${type.id}:${RenderState.playerStock?.[type.id] || 0}`).join("|");
      return [
        character.id,
        preview.direction,
        originKey,
        targetKey,
        dragStartKey,
        dragTargetKey,
        RenderState.radius,
        RenderState.targetMaxHex,
        stockKey,
        playerSnakeKey,
        computerSnakeKey
      ].join(";");
    }

    function directionalPreviewData(preview, character) {
      const cacheKey = directionalPreviewKey(preview, character);
      if (RenderState.directionalPreviewCacheKey === cacheKey && RenderState.directionalPreviewCache) return RenderState.directionalPreviewCache;
      const path = directionalPreviewPath(preview.origin, preview.direction, character);
      const width = character.id === "moray" && path.length
        ? Math.max(0, RenderGame.bandDistanceFromTotalWidth(RenderGame.attackStats(RenderState.playerStock, "small").radius))
        : 0;
      const cellsForPreview = character.id === "moray" && path.length
        ? RenderGame.cellsNearCells(path, width, RenderState.snake)
        : path;
      RenderState.directionalPreviewCacheKey = cacheKey;
      RenderState.directionalPreviewCache = { path, cellsForPreview };
      return RenderState.directionalPreviewCache;
    }

    function directionBetweenCells(source, target, fallbackDirection = 0) {
      if (!source || !target) return fallbackDirection;
      for (let direction = 0; direction < RenderConfig.directions.length; direction += 1) {
        if (RenderGame.keyOf(RenderGame.nextWrappedCell(source, direction)) === RenderGame.keyOf(target)) return direction;
      }
      return fallbackDirection;
    }

    function lobsterFistTurnPathIndex() {
      const maxSteps = Math.max(1, Math.ceil((RenderState.radius * 2 + 1) / 2));
      return Math.ceil(maxSteps / 2);
    }

    function drawDirectionalPreviewArrow(cell, direction, lineColor, canCast) {
      if (!cell || !Number.isInteger(direction)) return;
      const point = RenderGame.axialToPixel(cell);
      const angle = RenderGame.directionScreenAngle(direction);
      RenderDom.ctx.save();
      RenderDom.ctx.translate(point.x, point.y);
      RenderDom.ctx.rotate(angle * Math.PI / 180);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(RenderState.cellSize * 0.5, 0);
      RenderDom.ctx.lineTo(-RenderState.cellSize * 0.2, -RenderState.cellSize * 0.32);
      RenderDom.ctx.lineTo(-RenderState.cellSize * 0.08, 0);
      RenderDom.ctx.lineTo(-RenderState.cellSize * 0.2, RenderState.cellSize * 0.32);
      RenderDom.ctx.closePath();
      RenderDom.ctx.fillStyle = hexToRgba(lineColor, canCast ? 0.9 : 0.56);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba("#ffffff", canCast ? 0.72 : 0.34);
      RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.035);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function requestPreviewDraw() {
      if (RenderState.previewDrawRafId) return;
      RenderState.previewDrawRafId = requestAnimationFrame(() => {
        RenderState.previewDrawRafId = 0;
        draw();
      });
    }

    function drawDirectionalPreviewArrows(preview, path, lineColor, canCast) {
      if (preview.character.id !== "lobster") {
        drawDirectionalPreviewArrow(path[path.length - 1] || preview.target || preview.origin, preview.direction, lineColor, canCast);
        return;
      }
      const turnIndex = lobsterFistTurnPathIndex();
      const firstArrowIndex = Math.min(path.length - 1, Math.max(0, Math.floor(Math.max(1, turnIndex) / 2)));
      drawDirectionalPreviewArrow(path[firstArrowIndex], preview.direction, lineColor, canCast);
      if (turnIndex < path.length) {
        const beforeTurn = turnIndex > 0 ? path[turnIndex - 1] : preview.origin;
        const turnDirection = directionBetweenCells(beforeTurn, path[turnIndex], preview.direction);
        drawDirectionalPreviewArrow(path[turnIndex], turnDirection, lineColor, canCast);
      }
    }

    function drawDragDirectionLine(preview, lineColor, fillColor, canCast, now = performance.now()) {
      if (!["lobster", "moray"].includes(preview.character.id) || !preview.dragStart || !preview.dragTarget) return;
      const start = RenderGame.axialToPixel(preview.dragStart);
      const end = RenderGame.axialToPixel(preview.dragTarget);
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const distance = Math.hypot(dx, dy);
      if (distance < RenderState.cellSize * 0.25) return;
      const pulse = waveValue(now / 680);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(start.x, start.y);
      RenderDom.ctx.lineTo(end.x, end.y);
      RenderDom.ctx.strokeStyle = hexToRgba(lineColor, canCast ? 0.72 + pulse * 0.16 : 0.36);
      RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.07);
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.setLineDash([RenderState.cellSize * 0.18, RenderState.cellSize * 0.14]);
      RenderDom.ctx.lineDashOffset = -now / 38;
      RenderDom.ctx.stroke();
      RenderDom.ctx.setLineDash([]);

      [start, end].forEach((point, index) => {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(point.x, point.y, RenderState.cellSize * (index ? 0.22 : 0.18), 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(fillColor, index ? 0.42 : 0.26);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba("#ffffff", index ? 0.5 : 0.34);
        RenderDom.ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.026);
        RenderDom.ctx.stroke();
      });

      RenderDom.ctx.restore();
    }

    function drawDirectionalAttackPreview(now = performance.now()) {
      const preview = directionalPreviewState();
      if (!preview) return;
      const canCast = RenderUI.canAttack("player", "big");
      const character = preview.character;
      const lineColor = canCast ? (character.line || RenderConfig.colors.target) : "#94a3b8";
      const fillColor = canCast ? (character.accent || character.color || RenderConfig.colors.target) : "#94a3b8";
      const { path, cellsForPreview } = directionalPreviewData(preview, character);
      if (!path.length) return;
      const pulse = waveValue(now / 820);

      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      cellsForPreview.forEach((cell, index) => {
        const { x, y } = RenderGame.axialToPixel(cell);
        const distanceFade = Math.max(0.22, 1 - index / Math.max(6, cellsForPreview.length + 2));
        RenderGame.hexPath(x, y, RenderState.cellSize * (character.id === "moray" ? 0.92 : 0.72));
        RenderDom.ctx.fillStyle = hexToRgba(fillColor, (0.12 + pulse * 0.08) * distanceFade);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(lineColor, (0.38 + pulse * 0.18) * distanceFade);
        RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.035);
        RenderDom.ctx.stroke();
      });

      const sourcePoint = RenderGame.axialToPixel(preview.origin);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(sourcePoint.x, sourcePoint.y);
      path.forEach(cell => {
        const point = RenderGame.axialToPixel(cell);
        RenderDom.ctx.lineTo(point.x, point.y);
      });
      RenderDom.ctx.strokeStyle = hexToRgba(lineColor, canCast ? 0.82 : 0.46);
      RenderDom.ctx.lineWidth = Math.max(3, RenderState.cellSize * 0.1);
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.lineJoin = "round";
      RenderDom.ctx.setLineDash([RenderState.cellSize * 0.36, RenderState.cellSize * 0.2]);
      RenderDom.ctx.lineDashOffset = -now / 48;
      RenderDom.ctx.stroke();
      RenderDom.ctx.setLineDash([]);

      drawDragDirectionLine(preview, lineColor, fillColor, canCast, now);
      drawDirectionalPreviewArrows(preview, path, lineColor, canCast);

      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(sourcePoint.x, sourcePoint.y, RenderState.cellSize * 0.42, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba(fillColor, canCast ? 0.22 : 0.12);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(lineColor, canCast ? 0.86 : 0.42);
      RenderDom.ctx.lineWidth = Math.max(1.5, RenderState.cellSize * 0.05);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawHazards() {
      const now = performance.now();
      RenderState.hazards.forEach(hazard => {
        if (now < hazard.startedAt || now > hazard.endAt) return;
        const progress = (now - hazard.startedAt) / Math.max(1, hazard.endAt - hazard.startedAt);
        const alpha = 0.24 * (1 - progress * 0.55);
        const blastCharacter = RenderGame.characterForVisualType(hazard.owner, hazard.visualType);
        if (hazard.kind === "radiation") {
          const { x, y } = RenderGame.axialToPixel(hazard.target);
          const radiusPx = RenderState.cellSize * Math.max(1, hazard.radius || hazard.width || 1) * 1.52;
          const radiationPlan = effectVisualPlanFor(hazard.visualType, "radiation", blastCharacter);
          drawElementCircleTexture(x, y, radiusPx, progress, blastCharacter, radiationPlan.textureAlpha, {
            seed: `${hazard.visualType}:${hazard.startedAt}`,
            density: radiationPlan.density,
            size: radiationPlan.size,
            maxParticles: Math.min(radiationPlan.maxParticles, 56),
            spin: radiationPlan.spin,
            ellipse: radiationPlan.ellipse
          });
          if ((hazard.visualType || "").startsWith("dragon-spirit")) {
            drawFrostMagicCircle(x, y, radiusPx, progress, blastCharacter, 0.92);
          } else if ((hazard.visualType || "").startsWith("lobster")) {
            drawGhostFireBurn(x, y, radiusPx * 0.92, progress, blastCharacter, 0.86);
          } else {
            drawRadiationDust(x, y, radiusPx, progress, blastCharacter, 0.92);
          }
          return;
        }
        const hazardCells = cachedEffectCells(hazard, "visualCells", hazard.cells, hazard.width, hazard.visualExcludedCells || [], hazard.minDistance || 0);
        const hazardPlan = effectVisualPlanFor(hazard.visualType, "hazard", blastCharacter);
        drawElementCellTextureWash(hazardCells, blastCharacter, progress, hazardPlan.textureAlpha * (1 - progress * 0.18), {
          seed: `${hazard.visualType}:${hazard.startedAt}`,
          persistent: hazardPlan.persistent,
          maxParticles: Math.min(hazardPlan.maxParticles, (hazard.visualType || "").startsWith("quetzal") ? 48 : 56),
          perCell: hazardPlan.perCell,
          size: hazardPlan.size,
          drift: hazardPlan.drift,
          spin: hazardPlan.spin
        });
        hazardCells.forEach(cell => {
          const { x, y } = RenderGame.axialToPixel(cell);
          if ((hazard.visualType || "").startsWith("quetzal")) {
            const variant = RenderGame.stableVariantIndex(cell, hazard.startedAt || 0, 64);
            drawSwampForestBloom(x, y, RenderState.cellSize * 1.34, progress + (cell.q + cell.r) * 0.035, blastCharacter, 0.94 * (1 - progress * 0.08), variant);
            return;
          }
          drawElementAura(x, y, RenderState.cellSize * 0.86, progress + (cell.q - cell.r) * 0.03, blastCharacter, 0.24);
          RenderGame.hexPath(x, y, RenderState.cellSize * 0.9);
          RenderDom.ctx.fillStyle = hexToRgba(blastCharacter.accent || blastCharacter.color, alpha + 0.08);
          RenderDom.ctx.fill();
          RenderDom.ctx.strokeStyle = hexToRgba(blastCharacter.line, alpha + 0.34);
          RenderDom.ctx.lineWidth = Math.max(1.5, RenderState.cellSize * 0.045);
          RenderDom.ctx.stroke();
        });
      });
    }

    function drawLineBlast(blast, progress, alpha, character) {
      const textureCells = cachedEffectCells(blast, "visualCells", blast.lineCells, blast.width, blast.excludedCells);
      const linePlan = effectVisualPlanFor(blast.visualType, "line", character);
      drawElementCellTextureWash(textureCells, character, progress, linePlan.textureAlpha * alpha, {
        seed: `${blast.visualType}:${blast.startedAt}`,
        maxParticles: Math.min(linePlan.maxParticles, 72),
        perCell: linePlan.perCell,
        size: linePlan.size,
        spin: linePlan.spin,
        drift: linePlan.drift
      });
      if ((blast.visualType || "").startsWith("moray")) {
        drawRailgunLine(blast, progress, alpha, character);
        return;
      }
      if ((blast.visualType || "").startsWith("dragon")) {
        const cells = blast.lineCells || [];
        cells.forEach((cell, index) => {
          const { x, y } = RenderGame.axialToPixel(cell);
          drawElementAura(x, y, RenderState.cellSize * 1.04, progress + index * 0.04, character, 0.36 * alpha);
          if (index % 2 === 0) drawPulseRing(x, y, RenderState.cellSize * 0.84, progress, character.color, character.line, 0.86);
        });
        if (cells.length) {
          const head = RenderGame.axialToPixel(cells[Math.min(cells.length - 1, Math.floor(cells.length * (0.58 + progress * 0.42)))]);
          drawEnergyBeamBurst(head.x, head.y, RenderState.cellSize * Math.max(1.9, (blast.width || 1) + 1.2), progress, character, alpha);
        }
        return;
      }
      textureCells.forEach(cell => {
        const { x, y } = RenderGame.axialToPixel(cell);
        drawElementAura(x, y, RenderState.cellSize * 0.86, progress + cell.r * 0.04, character, 0.32 * alpha);
        RenderGame.hexPath(x, y, RenderState.cellSize * 0.94);
        RenderDom.ctx.fillStyle = hexToRgba(character.accent || character.color, 0.5 * alpha);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba("#ffffff", 0.82 * alpha);
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.06);
        RenderDom.ctx.stroke();
      });
    }

    function drawCircleImpactAt(x, y, radiusPx, progress, alpha, character, type, hand = "right") {
      const isBig = isUltimateVisualType(type);
      const element = elementColorsFor(character);
      const visualRadius = radiusPx * (isBig ? 1.18 : 1);
      const circlePlan = effectVisualPlanFor(type, "impact", character);
      drawElementCircleTexture(x, y, visualRadius, progress, character, alpha * circlePlan.textureAlpha * (isBig ? 1 : 0.78), {
        seed: `${type}:${Math.round(x)}:${Math.round(y)}`,
        density: isBig ? circlePlan.density : Math.max(8, circlePlan.density * 0.62),
        size: isBig ? circlePlan.size * 1.12 : circlePlan.size * 0.72,
        maxParticles: isBig ? circlePlan.maxParticles : Math.min(48, circlePlan.maxParticles),
        spin: circlePlan.spin,
        ellipse: circlePlan.ellipse
      });
      if (!isBig) {
        drawSmallImpactFrame(x, y, visualRadius, progress, character, alpha);
        return;
      }
      if (type.startsWith("dragon-spirit")) {
        drawFrostFreezeBurst(x, y, visualRadius * 1.05, progress, character, alpha);
        return;
      }
      if (type.startsWith("lobster-palm")) {
        drawLobsterPalmUltimate(x, y, visualRadius * (type.includes("burst") ? 1.08 : 0.96), progress, character, alpha, hand);
        return;
      }
      if (type.startsWith("gu_king")) {
        drawDarkGuKingTornado(x, y, visualRadius * 1.08, progress, character, alpha);
        return;
      }
      drawUltimateImpactFrame(x, y, visualRadius, progress, character, alpha);
      drawElementAura(x, y, visualRadius * (isBig ? 1.04 : 0.86), progress, character, (isBig ? 0.92 : 0.68) * alpha);
      drawPulseRing(x, y, visualRadius, progress, character.color, character.line, isBig ? 1.35 : 1);
      drawElementMotifs(x, y, visualRadius * (isBig ? 0.94 : 0.82), progress, character, (isBig ? 1.05 : 0.84) * alpha, isBig ? 22 : 14);
      if (type.startsWith("dragon-spirit") && type.includes("burst")) {
        drawDragonSpiritRadiance(x, y, visualRadius * 1.12, progress, character, alpha);
      } else if (type.startsWith("dragon") && type.includes("burst")) {
        drawDragonBigBurst(x, y, visualRadius * 1.15, progress, character, alpha);
      } else if (type.startsWith("dragon")) {
        drawEnergyBeamBurst(x, y, visualRadius * 1.08, progress, character, alpha);
      } else if (type.startsWith("sandworm")) {
        drawSandBurial(x, y, visualRadius * 1.7, progress, character, alpha);
      } else if (type.startsWith("quetzal")) {
        drawSwampForestBloom(x, y, visualRadius * 1.02, progress, character, alpha);
      } else if (type.startsWith("moray")) {
        drawEnergyBeamBurst(x, y, visualRadius * 1.02, progress, character, alpha);
      } else if (type.startsWith("lobster-palm") && type.includes("burst")) {
        drawBuddhaPalmSeal(x, y, visualRadius * 0.95, progress, character, alpha, hand);
      } else if (type.startsWith("lobster-palm")) {
        drawBuddhaPalmSeal(x, y, visualRadius * 0.78, progress, character, alpha, hand);
      } else if (type.startsWith("lobster")) {
        drawNuclearBloom(x, y, visualRadius, progress, character, alpha);
      } else if (type.startsWith("gu_king")) {
        drawPoisonVortex(x, y, visualRadius * 1.34, progress, character, alpha);
        drawPulseRing(x, y, visualRadius * (0.72 + progress * 0.42), progress * 1.4, "#020617", element.secondary, 1.5);
        for (let i = 0; i < 16; i += 1) {
          const angle = progress * Math.PI * 5 + i * Math.PI * 2 / 16;
          const inner = visualRadius * 0.34;
          const outer = visualRadius * (1.06 + (i % 3) * 0.08);
          drawLightningBetween(
            { x: x + Math.cos(angle) * inner, y: y + Math.sin(angle) * inner * 0.72 },
            { x: x + Math.cos(angle + 0.42) * outer, y: y + Math.sin(angle + 0.42) * outer * 0.72 },
            progress + i * 0.08,
            i % 3 === 0 ? element.secondary : i % 3 === 1 ? element.glow : element.hot,
            0.96,
            5
          );
        }
      }
    }

    function drawCircleBlast(blast, progress, alpha, character) {
      const { x, y } = RenderGame.axialToPixel(blast.target);
      const radiusPx = RenderState.cellSize * (blast.radius || RenderConfig.baseBlastHexRadius) * 1.52;
      const type = blast.visualType || RenderGame.attackVisualType(blast.owner, "big");
      drawCircleImpactAt(x, y, radiusPx, progress, alpha, character, type, blast.hand || "right");
    }

    function drawBlasts() {
      const now = performance.now();
      RenderState.blasts.forEach(blast => {
        const progress = Math.min(1, (now - blast.startedAt) / RenderConfig.blastDurationMs);
        const alpha = 1 - progress;
        const blastCharacter = RenderGame.characterForVisualType(blast.owner, blast.visualType);
        if (blast.kind === "line") {
          drawLineBlast(blast, progress, alpha, blastCharacter);
          return;
        }
        drawCircleBlast(blast, progress, alpha, blastCharacter);
      });
    }


export {
  activeAttackPreviewProfile,
  cachedEffectCells,
  directionBetweenCells,
  directionalPreviewData,
  directionalPreviewKey,
  directionalPreviewPath,
  directionalPreviewState,
  drawBlasts,
  drawCircleBlast,
  drawCircleImpactAt,
  drawDirectionalAttackPreview,
  drawDirectionalPreviewArrow,
  drawDirectionalPreviewArrows,
  drawDragDirectionLine,
  drawHazards,
  drawLineBlast,
  drawProjectileCore,
  drawProjectiles,
  drawSmallProjectileHead,
  drawTarget,
  lobsterFistTurnPathIndex,
  requestPreviewDraw
};
