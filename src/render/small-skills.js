import { RenderDom, RenderState } from "./context.js";
import { drawLocalHex, hexToRgba } from "./entities.js";
import { drawElementAura, drawElementMotifs, drawFlameTongue, drawPulseRing, elementColorsFor, paletteColor, waveValue } from "./primitives.js";
import { drawClawArc, drawFeatherShape, drawLightningBetween, drawSandSpike, drawSwampForestBloom } from "./ultimate-effects.js";

    function drawSmallSkillOrb(x, y, size, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const pulse = 0.92 + waveValue(progress, 0.18) * 0.14;
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.globalCompositeOperation = "lighter";
      const glow = RenderDom.ctx.createRadialGradient(0, 0, size * 0.08, 0, 0, size * 1.15);
      glow.addColorStop(0, hexToRgba(element.hot, 0.72 * alpha));
      glow.addColorStop(0.45, hexToRgba(element.primary, 0.34 * alpha));
      glow.addColorStop(1, hexToRgba(element.deep, 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(0, 0, size * 1.1, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = glow;
      RenderDom.ctx.fill();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(0, 0, size * 0.48 * pulse, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba(element.hot, 0.9 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(element.secondary, 0.95 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * 0.05);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawSmallSkillScale(x, y, size, angle, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(0, -size);
      RenderDom.ctx.quadraticCurveTo(size * 0.55, -size * 0.2, size * 0.18, size * 0.82);
      RenderDom.ctx.quadraticCurveTo(-size * 0.48, size * 0.18, 0, -size);
      RenderDom.ctx.closePath();
      RenderDom.ctx.fillStyle = hexToRgba(element.primary, 0.64 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(element.glow, 0.86 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * 0.032);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawSmallSkillRuneRing(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(progress * Math.PI * 0.72);
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let ring = 0; ring < 2; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(0, 0, radiusPx * (0.48 + ring * 0.2), 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(ring ? element.secondary : element.glow, (0.46 - ring * 0.1) * alpha);
        RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * (0.035 + ring * 0.012));
        RenderDom.ctx.stroke();
      }
      for (let i = 0; i < 6; i += 1) {
        const angle = i * Math.PI * 2 / 6;
        const px = Math.cos(angle) * radiusPx * 0.66;
        const py = Math.sin(angle) * radiusPx * 0.66;
        RenderDom.ctx.save();
        RenderDom.ctx.translate(px, py);
        RenderDom.ctx.rotate(angle + Math.PI / 2);
        drawLocalHex(RenderState.cellSize * 0.11);
        RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? element.primary : element.hot, 0.28 * alpha);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(i % 2 ? element.glow : element.secondary, 0.78 * alpha);
        RenderDom.ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.024);
        RenderDom.ctx.stroke();
        RenderDom.ctx.restore();
      }
      RenderDom.ctx.restore();
    }

    function drawSmallSkillGroundCracks(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.lineJoin = "round";
      for (let i = 0; i < 7; i += 1) {
        const angle = i * Math.PI * 2 / 7 + 0.18;
        const inner = radiusPx * (0.12 + progress * 0.08);
        const mid = radiusPx * (0.34 + (i % 2) * 0.08);
        const outer = radiusPx * (0.58 + progress * 0.28);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner * 0.72);
        RenderDom.ctx.lineTo(x + Math.cos(angle + 0.12) * mid, y + Math.sin(angle + 0.12) * mid * 0.72);
        RenderDom.ctx.lineTo(x + Math.cos(angle - 0.08) * outer, y + Math.sin(angle - 0.08) * outer * 0.72);
        RenderDom.ctx.strokeStyle = hexToRgba(i % 2 ? element.secondary : element.deep, alpha * (0.68 - progress * 0.24));
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * 0.045);
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
    }

    function drawSmallSkillWaterRibbon(x, y, size, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let band = -1; band <= 1; band += 1) {
        RenderDom.ctx.beginPath();
        for (let step = 0; step <= 22; step += 1) {
          const t = step / 22;
          const px = -size * 0.82 + t * size * 1.64;
          const py = Math.sin(t * Math.PI * 2 + progress * Math.PI * 2 + band * 0.7) * size * 0.13 + band * size * 0.16;
          if (step === 0) RenderDom.ctx.moveTo(x + px, y + py);
          else RenderDom.ctx.lineTo(x + px, y + py);
        }
        RenderDom.ctx.strokeStyle = hexToRgba(band ? element.secondary : element.hot, alpha * (band ? 0.5 : 0.7));
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * (band ? 0.04 : 0.06));
        RenderDom.ctx.lineCap = "round";
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
    }

    function drawSmallSkillClawEmblem(x, y, size, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const strike = Math.pow(waveValue(progress, 0.18), 1.8);
      const lift = size * (0.56 - strike * 0.52);
      const squash = 1 + strike * 0.16;
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(-0.08 + Math.sin(progress * Math.PI * 2) * 0.045);
      RenderDom.ctx.globalCompositeOperation = "source-over";
      RenderDom.ctx.shadowColor = hexToRgba(element.glow, 0.54 * alpha);
      RenderDom.ctx.shadowBlur = RenderState.cellSize * 0.16;

      RenderDom.ctx.save();
      RenderDom.ctx.translate(0, lift);
      RenderDom.ctx.scale(1.02, squash);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(-size * 0.52, -size * 0.42);
      RenderDom.ctx.quadraticCurveTo(-size * 0.72, -size * 0.08, -size * 0.42, size * 0.34);
      RenderDom.ctx.quadraticCurveTo(-size * 0.16, size * 0.76, size * 0.28, size * 0.58);
      RenderDom.ctx.quadraticCurveTo(size * 0.72, size * 0.4, size * 0.74, -size * 0.08);
      RenderDom.ctx.quadraticCurveTo(size * 0.68, -size * 0.48, size * 0.28, -size * 0.66);
      RenderDom.ctx.quadraticCurveTo(size * 0.04, -size * 0.26, -size * 0.18, -size * 0.02);
      RenderDom.ctx.quadraticCurveTo(-size * 0.28, -size * 0.28, -size * 0.52, -size * 0.42);
      RenderDom.ctx.closePath();
      RenderDom.ctx.fillStyle = hexToRgba(element.primary, 0.9 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(element.hot, 0.94 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.8, RenderState.cellSize * 0.062);
      RenderDom.ctx.stroke();

      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(-size * 0.2, -size * 0.1);
      RenderDom.ctx.quadraticCurveTo(size * 0.04, -size * 0.22, size * 0.34, -size * 0.16);
      RenderDom.ctx.strokeStyle = hexToRgba(element.deep, 0.44 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.035);
      RenderDom.ctx.stroke();
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(-size * 0.18, size * 0.2);
      RenderDom.ctx.quadraticCurveTo(size * 0.08, size * 0.3, size * 0.42, size * 0.14);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();

      RenderDom.ctx.beginPath();
      RenderDom.ctx.roundRect?.(-size * 0.16, -size * 0.95 + lift, size * 0.32, size * 0.48, size * 0.1);
      if (!RenderDom.ctx.roundRect) RenderDom.ctx.rect(-size * 0.16, -size * 0.95 + lift, size * 0.32, size * 0.48);
      RenderDom.ctx.fillStyle = hexToRgba(element.deep, 0.82 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(element.glow, 0.72 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.04);
      RenderDom.ctx.stroke();

      if (strike > 0.55) {
        RenderDom.ctx.globalCompositeOperation = "lighter";
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(0, size * 0.62, size * (0.46 + strike * 0.24), size * (0.12 + strike * 0.04), 0, 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(element.hot, alpha * 0.72);
        RenderDom.ctx.lineWidth = Math.max(1.6, RenderState.cellSize * 0.055);
        RenderDom.ctx.stroke();
        for (let crack = 0; crack < 7; crack += 1) {
          const angle = -Math.PI * 0.88 + crack * Math.PI * 1.76 / 6;
          const inner = size * 0.16;
          const outer = size * (0.44 + (crack % 3) * 0.08);
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(Math.cos(angle) * inner, size * 0.62 + Math.sin(angle) * inner * 0.36);
          RenderDom.ctx.lineTo(Math.cos(angle) * outer, size * 0.62 + Math.sin(angle) * outer * 0.42);
          RenderDom.ctx.strokeStyle = hexToRgba(crack % 2 ? element.secondary : "#ffffff", alpha * (0.62 - crack * 0.035));
          RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * 0.032);
          RenderDom.ctx.lineCap = "round";
          RenderDom.ctx.stroke();
        }
      }
      RenderDom.ctx.restore();
    }

    function drawSmallSkillPoisonSigil(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(-progress * Math.PI * 0.9);
      RenderDom.ctx.globalCompositeOperation = "lighter";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(0, 0, radiusPx * 0.42, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba("#020617", 0.72 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(element.glow, 0.82 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.6, RenderState.cellSize * 0.05);
      RenderDom.ctx.stroke();
      for (let i = 0; i < 6; i += 1) {
        const angle = i * Math.PI / 3;
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(Math.cos(angle) * radiusPx * 0.22, Math.sin(angle) * radiusPx * 0.22);
        RenderDom.ctx.quadraticCurveTo(
          Math.cos(angle + 0.34) * radiusPx * 0.46,
          Math.sin(angle + 0.34) * radiusPx * 0.46,
          Math.cos(angle + 0.68) * radiusPx * 0.74,
          Math.sin(angle + 0.68) * radiusPx * 0.54
        );
        RenderDom.ctx.strokeStyle = hexToRgba(i % 2 ? element.secondary : element.hot, 0.68 * alpha);
        RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * 0.034);
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
    }

    function drawSmallSkillIcon(x, y, size, progress, character, angle = 0, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      if (character.id === "dragon") {
        drawSmallSkillOrb(0, 0, size * 0.78, progress, character, alpha);
        for (let i = 0; i < 5; i += 1) {
          const scaleAngle = i * Math.PI * 2 / 5 + progress * Math.PI * 1.2;
          drawSmallSkillScale(Math.cos(scaleAngle) * size * 0.58, Math.sin(scaleAngle) * size * 0.42, size * 0.2, scaleAngle, character, 0.78 * alpha);
        }
      } else if (character.id === "sandworm") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(size * 0.72, 0);
        RenderDom.ctx.lineTo(size * 0.12, -size * 0.4);
        RenderDom.ctx.lineTo(-size * 0.64, -size * 0.22);
        RenderDom.ctx.lineTo(-size * 0.26, 0);
        RenderDom.ctx.lineTo(-size * 0.64, size * 0.22);
        RenderDom.ctx.lineTo(size * 0.12, size * 0.4);
        RenderDom.ctx.closePath();
        RenderDom.ctx.fillStyle = hexToRgba(element.primary, 0.88 * alpha);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(element.deep, 0.94 * alpha);
        RenderDom.ctx.lineWidth = Math.max(1.5, RenderState.cellSize * 0.052);
        RenderDom.ctx.stroke();
        drawSmallSkillGroundCracks(0, 0, size * 0.8, progress, character, 0.74 * alpha);
      } else if (character.id === "quetzal") {
        drawFeatherShape(0, 0, size * 0.72, Math.PI / 2, element.primary, element.glow, 0.92 * alpha);
        [-1, 1].forEach(mirror => drawFeatherShape(-size * 0.18, mirror * size * 0.28, size * 0.42, Math.PI / 2 + mirror * 0.52, element.secondary, element.hot, 0.72 * alpha));
      } else if (character.id === "moray") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(0, 0, size * 0.62, size * 0.34, 0, 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(element.deep, 0.88 * alpha);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(element.hot, 0.94 * alpha);
        RenderDom.ctx.lineWidth = Math.max(1.6, RenderState.cellSize * 0.055);
        RenderDom.ctx.stroke();
        drawSmallSkillWaterRibbon(0, 0, size * 0.9, progress, character, alpha);
      } else if (character.id === "lobster") {
        drawSmallSkillClawEmblem(0, 0, size * 1.05, progress, character, alpha);
      } else if (character.id === "gu_king") {
        drawSmallSkillPoisonSigil(0, 0, size * 0.92, progress, character, alpha);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(size * 0.2, -size * 0.12, size * 0.12, 0, Math.PI * 2);
        RenderDom.ctx.arc(size * 0.18, size * 0.14, size * 0.08, 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(element.hot, 0.86 * alpha);
        RenderDom.ctx.fill();
      } else {
        drawSmallSkillOrb(0, 0, size * 0.72, progress, character, alpha);
      }
      RenderDom.ctx.restore();
    }

    function drawSmallCastFrame(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const pulse = 0.82 + waveValue(progress, 0.16) * 0.18;
      drawElementAura(x, y, radiusPx * 0.78, progress, character, 0.34 * alpha);
      drawSmallSkillRuneRing(x, y, radiusPx * pulse, progress, character, 0.74 * alpha);
      drawSmallSkillIcon(x, y, radiusPx * 0.46, progress, character, -Math.PI / 2 + progress * 0.28, alpha);
      if (character.id === "sandworm") {
        drawSmallSkillGroundCracks(x, y + radiusPx * 0.08, radiusPx * 0.72, progress, character, 0.52 * alpha);
      } else if (character.id === "moray") {
        drawSmallSkillWaterRibbon(x, y, radiusPx * 0.72, progress, character, 0.72 * alpha);
      } else if (character.id === "lobster") {
        drawClawArc(x - radiusPx * 0.12, y, radiusPx * 0.86, progress * 0.7, element.secondary, element.glow, 1);
        drawClawArc(x + radiusPx * 0.12, y, radiusPx * 0.86, progress * 0.7, element.secondary, element.glow, -1);
      } else if (character.id === "gu_king") {
        drawSmallSkillPoisonSigil(x, y, radiusPx * 0.78, progress, character, 0.6 * alpha);
      }
    }

    function drawSmallImpactFrame(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const fade = Math.max(0, 1 - progress * 0.18);
      drawElementAura(x, y, radiusPx * 0.96, progress, character, 0.54 * alpha);
      drawPulseRing(x, y, radiusPx * 0.86, progress, element.primary, element.glow, 0.82);
      drawSmallSkillRuneRing(x, y, radiusPx * (0.58 + progress * 0.24), 1 - progress, character, 0.72 * alpha * fade);
      if (character.id === "dragon") {
        drawSmallSkillOrb(x, y, radiusPx * 0.42, progress, character, alpha);
        for (let i = 0; i < 8; i += 1) {
          const angle = i * Math.PI * 2 / 8 + progress * Math.PI * 0.8;
          drawSmallSkillScale(x + Math.cos(angle) * radiusPx * 0.52, y + Math.sin(angle) * radiusPx * 0.38, RenderState.cellSize * 0.18, angle, character, 0.7 * alpha);
        }
      } else if (character.id === "sandworm") {
        drawSandSpike(x, y, radiusPx * 0.88, progress, element.secondary, element.glow);
        drawSmallSkillGroundCracks(x, y + radiusPx * 0.08, radiusPx, progress, character, 0.8 * alpha);
      } else if (character.id === "quetzal") {
        drawSwampForestBloom(x, y, radiusPx * 0.66, progress, character, 0.72 * alpha, 2);
        for (let i = 0; i < 7; i += 1) {
          const angle = i * Math.PI * 2 / 7 + progress * 0.55;
          drawFeatherShape(x + Math.cos(angle) * radiusPx * 0.5, y + Math.sin(angle) * radiusPx * 0.36, RenderState.cellSize * 0.22, angle + Math.PI / 2, element.primary, element.hot, 0.68 * alpha);
        }
      } else if (character.id === "moray") {
        drawSmallSkillWaterRibbon(x, y, radiusPx * 0.92, progress, character, alpha);
        for (let i = 0; i < 5; i += 1) {
          const angle = i * Math.PI * 2 / 5 + progress * Math.PI;
          drawLightningBetween(
            { x: x + Math.cos(angle) * radiusPx * 0.26, y: y + Math.sin(angle) * radiusPx * 0.18 },
            { x: x + Math.cos(angle) * radiusPx * 0.72, y: y + Math.sin(angle) * radiusPx * 0.48 },
            progress + i * 0.1,
            i % 2 ? element.secondary : element.hot,
            0.42,
            3
          );
        }
      } else if (character.id === "lobster") {
        drawSmallSkillClawEmblem(x, y, radiusPx * 0.78, progress, character, alpha);
        drawPulseRing(x, y, radiusPx * 0.62, progress, element.deep, element.hot, 0.72);
      } else if (character.id === "gu_king") {
        drawSmallSkillPoisonSigil(x, y, radiusPx * 0.78, progress, character, alpha);
        for (let i = 0; i < 9; i += 1) {
          const angle = i * Math.PI * 2 / 9 - progress * Math.PI * 1.4;
          RenderDom.ctx.beginPath();
          RenderDom.ctx.arc(x + Math.cos(angle) * radiusPx * 0.56, y + Math.sin(angle) * radiusPx * 0.4, RenderState.cellSize * (0.06 + (i % 3) * 0.02), 0, Math.PI * 2);
          RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? element.glow : element.secondary, 0.58 * alpha);
          RenderDom.ctx.fill();
        }
      } else {
        drawSmallSkillIcon(x, y, radiusPx * 0.44, progress, character, 0, alpha);
      }
    }

    function drawSmallSkillTrail(start, end, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy) || 1;
      const ux = dx / length;
      const uy = dy / length;
      const nx = -uy;
      const ny = ux;
      const headX = start.x + dx * progress;
      const headY = start.y + dy * progress;
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 5; i += 1) {
        const back = RenderState.cellSize * (0.32 + i * 0.22);
        const width = RenderState.cellSize * (0.1 + i * 0.035);
        const fade = alpha * (0.45 - i * 0.065) * Math.min(1, progress * 2.2);
        const tx = headX - ux * back;
        const ty = headY - uy * back;
        RenderDom.ctx.beginPath();
        if (character.id === "sandworm") {
          RenderDom.ctx.ellipse(tx, ty + RenderState.cellSize * 0.08, width * 1.35, width * 0.62, Math.atan2(uy, ux), 0, Math.PI * 2);
          RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? element.secondary : element.dust || element.primary, fade);
          RenderDom.ctx.fill();
        } else if (character.id === "quetzal") {
          drawFeatherShape(tx + nx * width * 0.5, ty + ny * width * 0.5, RenderState.cellSize * (0.13 + i * 0.012), Math.atan2(uy, ux) + Math.PI / 2, i % 2 ? element.secondary : element.primary, element.glow, fade * 1.5);
        } else if (character.id === "lobster") {
          drawFlameTongue(tx, ty, RenderState.cellSize * (0.16 + i * 0.018), Math.atan2(uy, ux) - Math.PI / 2, i % 2 ? element.secondary : element.primary, element.hot, fade * 1.25);
        } else if (character.id === "gu_king") {
          RenderDom.ctx.arc(tx + nx * Math.sin(i) * width, ty + ny * Math.sin(i) * width, RenderState.cellSize * (0.055 + i * 0.008), 0, Math.PI * 2);
          RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? element.glow : element.secondary, fade * 1.25);
          RenderDom.ctx.fill();
        } else {
          RenderDom.ctx.moveTo(tx - nx * width, ty - ny * width);
          RenderDom.ctx.quadraticCurveTo(tx - ux * RenderState.cellSize * 0.16, ty - uy * RenderState.cellSize * 0.16, tx + nx * width, ty + ny * width);
          RenderDom.ctx.strokeStyle = hexToRgba(character.id === "moray" && i % 2 ? element.hot : i % 2 ? element.secondary : element.glow, fade);
          RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * (0.042 - i * 0.004));
          RenderDom.ctx.lineCap = "round";
          RenderDom.ctx.stroke();
        }
      }
      RenderDom.ctx.restore();
    }

    function drawUltimateImpactFrame(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const pulse = 0.94 + waveValue(progress, 0.24) * 0.16;
      drawElementAura(x, y, radiusPx * 1.36 * pulse, progress, character, 1.08 * alpha);
      drawPulseRing(x, y, radiusPx * 1.22, progress, element.deep, element.glow, 1.65);
      drawPulseRing(x, y, radiusPx * (0.82 + progress * 0.3), 1 - progress, element.primary, "#ffffff", 1.15);
      drawElementMotifs(x, y, radiusPx * 1.18, progress, character, 1.08 * alpha, 24);
      for (let i = 0; i < 22; i += 1) {
        const angle = progress * Math.PI * 4.6 + i * Math.PI * 2 / 22;
        const inner = radiusPx * 0.34;
        const outer = radiusPx * (1.06 + waveValue(progress, i * 0.05) * 0.28);
        drawLightningBetween(
          { x: x + Math.cos(angle) * inner, y: y + Math.sin(angle) * inner * 0.74 },
          { x: x + Math.cos(angle + 0.18) * outer, y: y + Math.sin(angle + 0.18) * outer * 0.74 },
          progress + i * 0.04,
          i % 4 === 0 ? "#ffffff" : paletteColor(character, i),
          1.15,
          5
        );
      }
    }

    function drawHexBurst(x, y, radiusPx, progress, color, line) {
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(progress * Math.PI * 2);
      for (let ring = 0; ring < 3; ring += 1) {
        const size = radiusPx * (0.28 + progress * 0.42 + ring * 0.16);
        drawLocalHex(size);
        RenderDom.ctx.strokeStyle = hexToRgba(ring ? line : color, (1 - progress) * (ring ? 0.58 : 0.88));
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * (ring ? 0.045 : 0.072));
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
    }


export {
  drawHexBurst,
  drawSmallCastFrame,
  drawSmallImpactFrame,
  drawSmallSkillClawEmblem,
  drawSmallSkillGroundCracks,
  drawSmallSkillIcon,
  drawSmallSkillOrb,
  drawSmallSkillPoisonSigil,
  drawSmallSkillRuneRing,
  drawSmallSkillScale,
  drawSmallSkillTrail,
  drawSmallSkillWaterRibbon,
  drawUltimateImpactFrame
};
