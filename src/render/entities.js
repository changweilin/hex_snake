import { getViewportRect } from "./../render.js";
import { RenderAI, RenderConfig, RenderDom, RenderGame, RenderState, RenderUI } from "./context.js";
import { elementColorsFor, waveValue } from "./primitives.js";
import { drawCircleImpactAt, drawSmallProjectileHead } from "./projectiles-previews.js";
import { drawSmallCastFrame, drawSmallSkillTrail } from "./small-skills.js";
import {
  emitSnakeAmbientSpark,
  getHitFlashColor,
  getHitFlashIntensity,
  getInterpolatedSnakePoints
} from "./vfx-engine.js";

    function isEffectComparisonMode() {
      return new URLSearchParams(window.location.search).has("effectCompare");
    }

    function comparisonBigVisualType(character) {
      if (character.id === "dragon") return "dragon-spirit-big";
      if (character.id === "lobster") return "lobster-palm-big";
      return `${character.id}-big`;
    }

    function drawEffectComparisonBoard(now = performance.now()) {
      const rect = getViewportRect();
      const progress = (now % 1400) / 1400;
      const oldCellSize = RenderState.cellSize;
      const rowCount = Math.max(1, RenderUI.characterList().length);
      const compactComparison = rect.width < 560;
      const headerHeight = compactComparison ? 54 : Math.min(64, Math.max(50, rect.height * 0.09));
      const rowHeight = (rect.height - headerHeight - 16) / rowCount;
      const labelWidth = compactComparison ? Math.min(96, rect.width * 0.25) : Math.min(150, rect.width * 0.2);
      const smallX = labelWidth + (rect.width - labelWidth) * 0.28;
      const bigX = labelWidth + (rect.width - labelWidth) * 0.72;
      RenderState.cellSize = Math.max(11, Math.min(28, rowHeight * 0.18, rect.width * 0.018));

      RenderDom.ctx.clearRect(0, 0, rect.width, rect.height);
      RenderDom.ctx.fillStyle = "#0b1120";
      RenderDom.ctx.fillRect(0, 0, rect.width, rect.height);
      RenderDom.ctx.fillStyle = "#e5e7eb";
      RenderDom.ctx.textAlign = "left";
      RenderDom.ctx.textBaseline = "middle";
      RenderDom.ctx.font = `${compactComparison ? "700 18px" : "700 18px"} system-ui, -apple-system, BlinkMacSystemFont, sans-serif`;
      RenderDom.ctx.fillText("Skill Effect Comparison", 18, compactComparison ? headerHeight * 0.36 : headerHeight * 0.38);
      if (!compactComparison) {
        RenderDom.ctx.font = "600 12px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
        RenderDom.ctx.fillStyle = "#cbd5e1";
        RenderDom.ctx.fillText("Small: cast + projectile + impact", 18, headerHeight * 0.72);
      }
      RenderDom.ctx.textAlign = "center";
      RenderDom.ctx.fillStyle = "#fde68a";
      RenderDom.ctx.fillText("Small", smallX, headerHeight - 12);
      RenderDom.ctx.fillStyle = "#fca5a5";
      RenderDom.ctx.fillText("Ultimate", bigX, headerHeight - 12);

      RenderUI.characterList().forEach((character, index) => {
        const y = headerHeight + rowHeight * (index + 0.5);
        const radiusPx = Math.max(22, rowHeight * 0.2);
        RenderDom.ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
        RenderDom.ctx.lineWidth = 1;
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(12, headerHeight + rowHeight * index);
        RenderDom.ctx.lineTo(rect.width - 12, headerHeight + rowHeight * index);
        RenderDom.ctx.stroke();

        RenderDom.ctx.textAlign = "left";
        RenderDom.ctx.fillStyle = "#e5e7eb";
        RenderDom.ctx.font = "700 13px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
        RenderDom.ctx.fillText(character.id, 18, y - 10);
        RenderDom.ctx.fillStyle = character.accent || character.line || "#cbd5e1";
        RenderDom.ctx.font = "600 11px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
        RenderDom.ctx.fillText(character.smallMove || "small", 18, y + 10);

        RenderDom.ctx.save();
        RenderDom.ctx.beginPath();
        RenderDom.ctx.rect(labelWidth, headerHeight + rowHeight * index + 1, rect.width - labelWidth - 12, rowHeight - 2);
        RenderDom.ctx.clip();
        const smallProjectile = {
          owner: "player",
          profile: "small",
          kind: "circle",
          radius: 2,
          visualType: `${character.id}-small`
        };
        const castPoint = { x: smallX - radiusPx * 1.0, y };
        const headPoint = { x: smallX - radiusPx * 0.44, y: y - Math.sin(progress * Math.PI) * radiusPx * 0.12 };
        drawSmallCastFrame(castPoint.x, castPoint.y, radiusPx * 0.78, progress, character, 0.9);
        drawSmallSkillTrail(castPoint, headPoint, Math.max(0.2, progress), character, 0.8);
        drawSmallProjectileHead(headPoint.x, headPoint.y, smallProjectile, progress, character, 0);
        drawCircleImpactAt(smallX + radiusPx * 0.7, y, radiusPx * 0.74, progress, 0.92, character, `${character.id}-small`);

        const bigType = comparisonBigVisualType(character);
        drawCircleImpactAt(bigX, y, radiusPx * 1.06, progress, 0.96, character, bigType);
        RenderDom.ctx.restore();
        RenderDom.ctx.textAlign = "center";
        RenderDom.ctx.fillStyle = "rgba(248, 250, 252, 0.78)";
        RenderDom.ctx.font = "600 10px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
        RenderDom.ctx.fillText(bigType.replace(`${character.id}-`, ""), bigX, y + rowHeight * 0.33);
      });
      RenderState.cellSize = oldCellSize;
    }

    function drawStatusStar(x, y, size, angle, color, alpha) {
      const ctx = RenderDom.ctx;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const r = i % 2 === 0 ? size : size * 0.38;
        const a = -Math.PI / 2 + i * Math.PI / 4;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = hexToRgba(color, alpha);
      ctx.fill();
      ctx.strokeStyle = hexToRgba("#ffffff", alpha * 0.75);
      ctx.lineWidth = Math.max(0.8, size * 0.14);
      ctx.stroke();
      ctx.restore();
    }

    function drawStatusEffects(now) {
      drawOwnerStatus("computer", now);
      drawOwnerStatus("player", now);
    }

    function drawOwnerStatus(owner, now) {
      const parts = RenderAI.ownerSnake(owner);
      if (!parts || !parts.length) return;
      const interpPoints = getInterpolatedSnakePoints(owner, parts, now);
      const head = interpPoints[0] || RenderGame.axialToPixel(parts[0]);
      const character = RenderUI.characterFor(owner);
      const stunned = now < RenderAI.ownerStunUntil(owner);
      const slowed = now < RenderAI.ownerSlowUntil(owner);
      const collisionLocked = RenderAI.ownerCollisionParalysis(owner) > 0 && stunned;
      if (!stunned && !slowed && !collisionLocked) return;

      const ctx = RenderDom.ctx;
      const cs = RenderState.cellSize;
      ctx.save();
      if (slowed) {
        const pulse = waveValue(now / 1200);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.beginPath();
        ctx.ellipse(head.x, head.y + cs * 0.08, cs * (0.78 + pulse * 0.2), cs * 0.48, 0, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba("#7dd3fc", 0.68);
        ctx.lineWidth = Math.max(1.4, cs * 0.052);
        ctx.setLineDash([cs * 0.18, cs * 0.12]);
        ctx.lineDashOffset = -now / 45;
        ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 1; i < Math.min(interpPoints.length, 5); i += 1) {
          const pt = interpPoints[i];
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, cs * 0.46, 0, Math.PI * 2);
          ctx.strokeStyle = hexToRgba("#bae6fd", 0.26 * (1 - i * 0.15));
          ctx.lineWidth = Math.max(1, cs * 0.036);
          ctx.stroke();
        }
        ctx.restore();
      }

      if (stunned) {
        const spin = now / 520;
        const orbit = cs * 0.96;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.beginPath();
        ctx.ellipse(head.x, head.y - cs * 0.14, orbit, orbit * 0.56, 0, 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba("#fef08a", 0.52);
        ctx.lineWidth = Math.max(1.4, cs * 0.042);
        ctx.stroke();
        for (let i = 0; i < 5; i += 1) {
          const angle = spin + i * Math.PI * 2 / 5;
          drawStatusStar(
            head.x + Math.cos(angle) * orbit,
            head.y - cs * 0.14 + Math.sin(angle) * orbit * 0.56,
            cs * 0.17,
            angle * 2,
            i % 2 ? "#facc15" : "#ffffff",
            0.94
          );
        }
        ctx.restore();
      }

      if (collisionLocked) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < 6; i += 1) {
          const angle = i * Math.PI * 2 / 6 + waveValue(now / 360, i * 0.1) * 0.34;
          const inner = cs * 0.38;
          const outer = cs * 0.98;
          ctx.beginPath();
          ctx.moveTo(head.x + Math.cos(angle) * inner, head.y + Math.sin(angle) * inner);
          ctx.lineTo(head.x + Math.cos(angle + 0.15) * outer, head.y + Math.sin(angle + 0.15) * outer);
          ctx.strokeStyle = hexToRgba("#fef3c7", 0.72);
          ctx.lineWidth = Math.max(1.4, cs * 0.048);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    function traceFoodShape(ctx, typeId, x, y, size) {
      ctx.beginPath();
      if (typeId === "black") {
        ctx.arc(x, y, size * 0.8, 0, Math.PI * 2);
      } else if (typeId === "protein") {
        ctx.arc(x, y, size * 0.76, 0, Math.PI * 2);
      } else if (typeId === "fat") {
        ctx.moveTo(x, y - size * 0.86);
        ctx.lineTo(x + size * 0.84, y);
        ctx.lineTo(x, y + size * 0.86);
        ctx.lineTo(x - size * 0.84, y);
        ctx.closePath();
      } else if (typeId === "fiber") {
        for (let i = 0; i < 5; i += 1) {
          const angle = -Math.PI / 2 + i * Math.PI * 2 / 5;
          const px = x + Math.cos(angle) * size * 0.84;
          const py = y + Math.sin(angle) * size * 0.84;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else {
        ctx.moveTo(x, y - size * 0.92);
        ctx.lineTo(x + size * 0.84, y + size * 0.6);
        ctx.lineTo(x - size * 0.84, y + size * 0.6);
        ctx.closePath();
      }
    }

    function drawFoodToken(x, y, tokenTypes, now = performance.now(), food = null) {
      const types = Array.isArray(tokenTypes) ? tokenTypes : [tokenTypes];
      const type = types[0];
      const secondaryType = types[1];
      if (!type) return;

      const ctx = RenderDom.ctx;
      const cs = RenderState.cellSize;
      const size = cs * 0.64;
      const seedPhase = food ? ((food.q * 1.7 + food.r * 2.3) % 6.28) : (x * 0.03 + y * 0.02);
      const bob = Math.sin(now / 420 + seedPhase) * cs * 0.068;
      const pulse = 0.5 + 0.5 * Math.sin(now / 520 + seedPhase);
      const fy = y + bob;

      ctx.save();

      // 1. Soft pulsing ground shadow on the hex stone
      ctx.beginPath();
      ctx.ellipse(x, y + size * 0.62, size * (0.64 - bob / (cs * 0.45) * 0.08), size * 0.25, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(2, 6, 15, 0.52)";
      ctx.fill();

      // 2. Outer elemental runestone aura glow (Tower-of-Saviors jewel radiance)
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const auraGrad = ctx.createRadialGradient(x, fy, size * 0.14, x, fy, size * (1.24 + pulse * 0.18));
      auraGrad.addColorStop(0, hexToRgba(type.color, 0.34 + pulse * 0.14));
      if (secondaryType) {
        auraGrad.addColorStop(0.52, hexToRgba(secondaryType.color, 0.2 + pulse * 0.08));
      } else {
        auraGrad.addColorStop(0.55, hexToRgba(type.color, 0.14));
      }
      auraGrad.addColorStop(1, hexToRgba(type.color, 0));
      ctx.beginPath();
      ctx.arc(x, fy, size * (1.24 + pulse * 0.18), 0, Math.PI * 2);
      ctx.fillStyle = auraGrad;
      ctx.fill();
      ctx.restore();

      // 3. Faceted crystal runestone body
      traceFoodShape(ctx, type.id, x, fy, size);

      if (secondaryType) {
        ctx.save();
        ctx.clip();
        const leftGrad = ctx.createRadialGradient(x - size * 0.28, fy - size * 0.28, size * 0.06, x - size * 0.1, fy, size * 1.05);
        leftGrad.addColorStop(0, "#ffffff");
        leftGrad.addColorStop(0.32, type.color);
        leftGrad.addColorStop(1, "#0f172a");
        ctx.fillStyle = leftGrad;
        ctx.fillRect(x - size, fy - size, size, size * 2);

        const rightGrad = ctx.createRadialGradient(x + size * 0.24, fy - size * 0.28, size * 0.06, x + size * 0.1, fy, size * 1.05);
        rightGrad.addColorStop(0, "#ffffff");
        rightGrad.addColorStop(0.32, secondaryType.color);
        rightGrad.addColorStop(1, "#0f172a");
        ctx.fillStyle = rightGrad;
        ctx.fillRect(x, fy - size, size, size * 2);

        // Luminous golden prism seam between dual-color halves
        ctx.beginPath();
        ctx.moveTo(x, fy - size);
        ctx.lineTo(x, fy + size);
        ctx.strokeStyle = "rgba(254, 240, 138, 0.9)";
        ctx.lineWidth = Math.max(1.5, cs * 0.055);
        ctx.stroke();
        ctx.restore();
      } else {
        const gemGrad = ctx.createRadialGradient(
          x - size * 0.26,
          fy - size * 0.3,
          size * 0.06,
          x,
          fy + size * 0.08,
          size * 1.02
        );
        if (type.id === "black") {
          gemGrad.addColorStop(0, "#64748b");
          gemGrad.addColorStop(0.36, "#1e293b");
          gemGrad.addColorStop(0.82, "#090d16");
          gemGrad.addColorStop(1, "#020617");
        } else {
          gemGrad.addColorStop(0, "#ffffff");
          gemGrad.addColorStop(0.24, type.color);
          gemGrad.addColorStop(0.78, type.color);
          gemGrad.addColorStop(1, "#0f172a");
        }
        ctx.fillStyle = gemGrad;
        ctx.fill();
      }

      // 4. Inner crystal specular facet highlight
      ctx.save();
      traceFoodShape(ctx, type.id, x, fy, size * 0.88);
      ctx.clip();
      const gloss = ctx.createLinearGradient(x - size * 0.5, fy - size * 0.8, x + size * 0.3, fy + size * 0.15);
      gloss.addColorStop(0, "rgba(255, 255, 255, 0.54)");
      gloss.addColorStop(0.45, "rgba(255, 255, 255, 0.12)");
      gloss.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = gloss;
      ctx.beginPath();
      ctx.ellipse(x - size * 0.14, fy - size * 0.34, size * 0.62, size * 0.34, -0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 5. Crisp metallic jewel rim
      traceFoodShape(ctx, type.id, x, fy, size);
      ctx.strokeStyle = secondaryType ? "#fef08a" : (type.id === "black" ? "#c084fc" : "#f8fafc");
      ctx.lineWidth = Math.max(1.8, cs * 0.082);
      ctx.stroke();

      // 6. Luminous etched inner emblem (crisp dark halo + bright core)
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const drawGlyphPath = () => {
        if (type.id === "black") {
          ctx.beginPath();
          ctx.moveTo(x - size * 0.38, fy);
          for (let i = 0; i < 6; i += 1) {
            const px = x - size * 0.28 + i * size * 0.12;
            const py = fy + (i % 2 === 0 ? -size * 0.16 : size * 0.16);
            ctx.lineTo(px, py);
          }
          ctx.lineTo(x + size * 0.38, fy);
        } else if (type.id === "protein") {
          ctx.beginPath();
          ctx.moveTo(x - size * 0.32, fy - size * 0.08);
          ctx.bezierCurveTo(x - size * 0.18, fy - size * 0.36, x + size * 0.22, fy - size * 0.36, x + size * 0.34, fy - size * 0.04);
          ctx.bezierCurveTo(x + size * 0.14, fy + size * 0.1, x - size * 0.12, fy + size * 0.24, x - size * 0.3, fy + size * 0.36);
        } else if (type.id === "fat") {
          ctx.beginPath();
          ctx.arc(x, fy, size * 0.2, 0, Math.PI * 2);
        } else if (type.id === "fiber") {
          ctx.beginPath();
          ctx.moveTo(x, fy + size * 0.42);
          ctx.quadraticCurveTo(x - size * 0.18, fy - size * 0.06, x + size * 0.32, fy - size * 0.4);
          ctx.moveTo(x - size * 0.02, fy + size * 0.1);
          ctx.lineTo(x - size * 0.32, fy - size * 0.15);
          ctx.moveTo(x + size * 0.08, fy - size * 0.1);
          ctx.lineTo(x + size * 0.36, fy + size * 0.02);
        } else {
          ctx.beginPath();
          ctx.moveTo(x - size * 0.3, fy - size * 0.08);
          ctx.lineTo(x, fy + size * 0.24);
          ctx.lineTo(x + size * 0.3, fy - size * 0.08);
        }
      };

      if (type.id === "fat") {
        drawGlyphPath();
        ctx.fillStyle = "#111720";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.65)";
        ctx.lineWidth = Math.max(1.1, cs * 0.036);
        ctx.stroke();
      } else {
        drawGlyphPath();
        ctx.strokeStyle = type.id === "black" ? "rgba(192,132,252,0.55)" : "rgba(15,23,42,0.88)";
        ctx.lineWidth = Math.max(3, cs * 0.12);
        ctx.stroke();

        drawGlyphPath();
        ctx.strokeStyle = type.id === "black" ? "#f3e8ff" : "#ffffff";
        ctx.lineWidth = Math.max(1.5, cs * 0.056);
        ctx.stroke();

        if (type.id === "black") {
          ctx.fillStyle = "#e9d5ff";
          ctx.beginPath();
          ctx.arc(x - size * 0.38, fy, size * 0.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // 7. Twinkling 4-point star glint on crystal edge
      const glintScale = 0.55 + pulse * 0.65;
      const gx = x + size * 0.44;
      const gy = fy - size * 0.44;
      const gs = Math.max(2, cs * 0.13 * glintScale);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.beginPath();
      ctx.moveTo(gx, gy - gs);
      ctx.lineTo(gx + gs * 0.24, gy - gs * 0.24);
      ctx.lineTo(gx + gs, gy);
      ctx.lineTo(gx + gs * 0.24, gy + gs * 0.24);
      ctx.lineTo(gx, gy + gs);
      ctx.lineTo(gx - gs * 0.24, gy + gs * 0.24);
      ctx.lineTo(gx - gs, gy);
      ctx.lineTo(gx - gs * 0.24, gy - gs * 0.24);
      ctx.closePath();
      ctx.fill();

      // Orbiting twin motes for dual-color Peaches
      if (secondaryType) {
        const orbitA = now / 480 + seedPhase;
        [0, Math.PI].forEach((offset, idx) => {
          const ox = x + Math.cos(orbitA + offset) * size * 0.96;
          const oy = fy + Math.sin(orbitA + offset) * size * 0.62;
          ctx.beginPath();
          ctx.arc(ox, oy, Math.max(1.8, cs * 0.075), 0, Math.PI * 2);
          ctx.fillStyle = hexToRgba(idx === 0 ? type.color : secondaryType.color, 0.92);
          ctx.fill();
        });
      }
      ctx.restore();

      ctx.restore();
    }

    function hexToRgba(hex, alpha) {
      if (!hex || typeof hex !== "string") return `rgba(255,255,255,${alpha})`;
      const value = hex.replace("#", "");
      if (value.length !== 6) return `rgba(255,255,255,${alpha})`;
      const bigint = Number.parseInt(value, 16);
      const r = (bigint >> 16) & 255;
      const g = (bigint >> 8) & 255;
      const b = bigint & 255;
      return `rgba(${r},${g},${b},${alpha})`;
    }

    function drawLocalHex(size) {
      RenderDom.ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const angle = Math.PI / 180 * (60 * i - 30);
        const px = size * Math.cos(angle);
        const py = size * Math.sin(angle);
        if (i === 0) RenderDom.ctx.moveTo(px, py);
        else RenderDom.ctx.lineTo(px, py);
      }
      RenderDom.ctx.closePath();
    }

    function strokeHeadEye(x, y, radius, fill = "#111720", glowColor = "#fef08a") {
      const ctx = RenderDom.ctx;
      ctx.save();
      ctx.shadowColor = hexToRgba(glowColor, 0.85);
      ctx.shadowBlur = radius * 1.9;
      ctx.beginPath();
      ctx.arc(x, y, radius * 1.08, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.84)";
      ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.032);
      ctx.stroke();
      ctx.shadowBlur = 0;
      // Bright specular eye glint
      ctx.beginPath();
      ctx.arc(x + radius * 0.28, y - radius * 0.26, Math.max(0.9, radius * 0.34), 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();
    }

    function drawMirroredPath(points, scaleY = 1) {
      RenderDom.ctx.beginPath();
      points.forEach(([px, py], index) => {
        if (index === 0) RenderDom.ctx.moveTo(px, py * scaleY);
        else RenderDom.ctx.lineTo(px, py * scaleY);
      });
      RenderDom.ctx.stroke();
    }

    function drawSnakeHeadDetail(x, y, palette, now = performance.now()) {
      const character = palette.character;
      if (!character) return;
      const ctx = RenderDom.ctx;
      const cs = RenderState.cellSize;
      const headSize = cs * 0.86;
      const angle = RenderConfig.directions[palette.direction ?? 0]?.angle ?? -90;
      const accent = character.accent || palette.headLine;
      const line = character.line || palette.headLine;
      const element = elementColorsFor(character);
      const breath = 0.5 + 0.5 * Math.sin(now / 380);

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle * Math.PI / 180);
      drawLocalHex(headSize * 0.96);
      ctx.clip();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // 3D glossy cranial highlight
      ctx.fillStyle = hexToRgba("#ffffff", palette.owner === "computer" ? 0.14 : 0.22);
      ctx.beginPath();
      ctx.ellipse(headSize * 0.08, -headSize * 0.24, headSize * 0.46, headSize * 0.18, -0.25, 0, Math.PI * 2);
      ctx.fill();

      if (character.id === "dragon") {
        ctx.strokeStyle = line;
        ctx.lineWidth = Math.max(1.8, cs * 0.06);
        drawMirroredPath([[-headSize * 0.24, -headSize * 0.2], [headSize * 0.12, -headSize * 0.28], [headSize * 0.46, -headSize * 0.08]]);
        drawMirroredPath([[-headSize * 0.24, -headSize * 0.2], [headSize * 0.12, -headSize * 0.28], [headSize * 0.46, -headSize * 0.08]], -1);
        ctx.fillStyle = accent;
        [[-0.2, -0.48], [0.02, -0.44], [-0.2, 0.48], [0.02, 0.44]].forEach(([hx, hy]) => {
          ctx.beginPath();
          ctx.moveTo(headSize * hx, headSize * hy);
          ctx.lineTo(headSize * (hx + 0.22), headSize * (hy * 0.56));
          ctx.lineTo(headSize * (hx - 0.06), headSize * (hy * 0.2));
          ctx.closePath();
          ctx.fill();
        });
        strokeHeadEye(headSize * 0.24, -headSize * 0.19, Math.max(2.2, cs * 0.078), "#0ea5e9", "#fde68a");
        strokeHeadEye(headSize * 0.24, headSize * 0.19, Math.max(2.2, cs * 0.078), "#0ea5e9", "#fde68a");
      } else if (character.id === "sandworm") {
        ctx.strokeStyle = line;
        ctx.lineWidth = Math.max(1.8, cs * 0.065);
        for (let i = -1; i <= 1; i += 1) {
          ctx.beginPath();
          ctx.ellipse(headSize * (0.08 - i * 0.16), 0, headSize * 0.18, headSize * 0.54, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = "#090d16";
        ctx.beginPath();
        ctx.ellipse(headSize * 0.42, 0, headSize * (0.19 + breath * 0.03), headSize * (0.36 + breath * 0.04), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(1.4, cs * 0.048);
        [-0.45, -0.15, 0.15, 0.45].forEach(offset => {
          ctx.beginPath();
          ctx.moveTo(headSize * 0.26, headSize * offset);
          ctx.lineTo(headSize * 0.5, headSize * offset * 0.52);
          ctx.stroke();
        });
      } else if (character.id === "quetzal") {
        ctx.fillStyle = accent;
        [-0.42, -0.2, 0.02, 0.24].forEach((fy, index) => {
          ctx.beginPath();
          ctx.moveTo(-headSize * 0.36 + index * headSize * 0.08, headSize * fy);
          ctx.lineTo(-headSize * 0.04 + index * headSize * 0.08, headSize * (fy - 0.24));
          ctx.lineTo(headSize * 0.08 + index * headSize * 0.05, headSize * (fy + 0.02));
          ctx.closePath();
          ctx.fill();
        });
        ctx.strokeStyle = line;
        ctx.lineWidth = Math.max(1.6, cs * 0.056);
        ctx.beginPath();
        ctx.moveTo(-headSize * 0.28, headSize * 0.28);
        ctx.quadraticCurveTo(headSize * 0.12, -headSize * 0.24, headSize * 0.44, -headSize * 0.02);
        ctx.stroke();
        strokeHeadEye(headSize * 0.2, -headSize * 0.17, Math.max(2.2, cs * 0.072), "#10b981", "#fef08a");
        strokeHeadEye(headSize * 0.2, headSize * 0.17, Math.max(2.2, cs * 0.072), "#10b981", "#fef08a");
      } else if (character.id === "moray") {
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(2.2, cs * 0.078);
        ctx.beginPath();
        ctx.moveTo(-headSize * 0.44, headSize * 0.12);
        ctx.quadraticCurveTo(-headSize * 0.02, -headSize * 0.22, headSize * 0.5, -headSize * 0.04);
        ctx.stroke();
        ctx.strokeStyle = line;
        ctx.lineWidth = Math.max(1.4, cs * 0.046);
        ctx.beginPath();
        ctx.moveTo(headSize * 0.12, headSize * 0.16);
        ctx.lineTo(headSize * 0.5, headSize * 0.16);
        ctx.stroke();
        ctx.fillStyle = "#f8fafc";
        [-0.02, 0.12, 0.26].forEach(tx => {
          ctx.beginPath();
          ctx.moveTo(headSize * tx, headSize * 0.16);
          ctx.lineTo(headSize * (tx + 0.07), headSize * 0.31);
          ctx.lineTo(headSize * (tx + 0.13), headSize * 0.16);
          ctx.closePath();
          ctx.fill();
        });
        strokeHeadEye(headSize * 0.23, -headSize * 0.17, Math.max(2.2, cs * 0.072), "#38bdf8", "#93c5fd");
      } else if (character.id === "gu_king") {
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(1.7, cs * 0.062);
        [-0.36, -0.18, 0, 0.18, 0.36].forEach(offset => {
          ctx.beginPath();
          ctx.moveTo(-headSize * 0.36, headSize * offset);
          ctx.lineTo(-headSize * 0.52, headSize * (offset + Math.sign(offset || 1) * 0.14));
          ctx.stroke();
        });
        ctx.fillStyle = hexToRgba(accent, 0.88);
        ctx.beginPath();
        ctx.moveTo(headSize * 0.02, -headSize * 0.36);
        ctx.lineTo(headSize * 0.18, -headSize * 0.16);
        ctx.lineTo(headSize * 0.34, -headSize * 0.36);
        ctx.lineTo(headSize * 0.44, -headSize * 0.1);
        ctx.lineTo(headSize * 0.1, headSize * 0.02);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(headSize * 0.02, headSize * 0.36);
        ctx.lineTo(headSize * 0.18, headSize * 0.16);
        ctx.lineTo(headSize * 0.34, headSize * 0.36);
        ctx.lineTo(headSize * 0.44, headSize * 0.1);
        ctx.lineTo(headSize * 0.1, -headSize * 0.02);
        ctx.closePath();
        ctx.fill();
        strokeHeadEye(headSize * 0.22, -headSize * 0.14, Math.max(2.2, cs * 0.068), "#dc2626", "#a855f7");
        strokeHeadEye(headSize * 0.22, headSize * 0.14, Math.max(2.2, cs * 0.068), "#dc2626", "#a855f7");
      } else {
        ctx.strokeStyle = line;
        ctx.lineWidth = Math.max(1.8, cs * 0.065);
        ctx.beginPath();
        ctx.moveTo(-headSize * 0.16, -headSize * 0.36);
        ctx.quadraticCurveTo(headSize * 0.18, -headSize * 0.34, headSize * 0.4, -headSize * 0.08);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-headSize * 0.16, headSize * 0.36);
        ctx.quadraticCurveTo(headSize * 0.18, headSize * 0.34, headSize * 0.4, headSize * 0.08);
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.lineWidth = Math.max(2.2, cs * 0.072);
        ctx.beginPath();
        ctx.moveTo(-headSize * 0.44, -headSize * 0.18);
        ctx.lineTo(-headSize * 0.1, -headSize * 0.02);
        ctx.lineTo(-headSize * 0.44, headSize * 0.18);
        ctx.stroke();
        strokeHeadEye(headSize * 0.2, -headSize * 0.13, Math.max(2.2, cs * 0.068), "#f97316", element.glow);
        strokeHeadEye(headSize * 0.2, headSize * 0.13, Math.max(2.2, cs * 0.068), "#f97316", element.glow);
      }

      ctx.restore();
    }

    function drawHeadChargeCrown(x, y, character, owner, canBig, canSmall, now) {
      if (!canBig && !canSmall) return;
      const ctx = RenderDom.ctx;
      const cs = RenderState.cellSize;
      const element = elementColorsFor(character || {});
      const pulse = 0.5 + 0.5 * Math.sin(now / (canBig ? 220 : 380));
      const rot = now / (canBig ? 900 : 1600) * (owner === "computer" ? -1 : 1);
      const r = cs * (canBig ? 1.06 + pulse * 0.1 : 0.96 + pulse * 0.06);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(x, y);
      ctx.rotate(rot);

      // Rotating arcane charge ring
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.setLineDash(canBig ? [cs * 0.34, cs * 0.16] : [cs * 0.22, cs * 0.24]);
      ctx.strokeStyle = hexToRgba(canBig ? "#fef08a" : element.glow, canBig ? 0.65 + pulse * 0.25 : 0.42 + pulse * 0.16);
      ctx.lineWidth = Math.max(1.6, cs * (canBig ? 0.075 : 0.048));
      ctx.stroke();
      ctx.setLineDash([]);

      if (canBig) {
        // 4 blazing cardinal star tips for Ultimate Ready!
        for (let i = 0; i < 4; i += 1) {
          const a = i * Math.PI / 2;
          const sx = Math.cos(a) * r;
          const sy = Math.sin(a) * r;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(2.2, cs * 0.09), 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
        }
      }
      ctx.restore();
    }

    function drawSnake(parts, palette, now = performance.now()) {
      if (!Array.isArray(parts) || !parts.length) return;
      const ctx = RenderDom.ctx;
      const cs = RenderState.cellSize;
      const points = getInterpolatedSnakePoints(palette.owner, parts, now);
      if (!points.length) return;

      const character = palette.character || {};
      const element = elementColorsFor(character);
      const wrapBreakDist = cs * 2.35;
      const hitFlash = getHitFlashIntensity(palette.owner, now);
      const canBig = typeof RenderUI.canAttack === "function" && RenderUI.canAttack(palette.owner, "big");
      const canSmall = typeof RenderUI.canAttack === "function" && RenderUI.canAttack(palette.owner, "small");

      emitSnakeAmbientSpark(points[0], character, palette.owner, canBig, now);

      ctx.save();
      ctx.globalAlpha *= palette.alpha ?? 1;

      // 1. Ground contact shadow spine beneath the whole living serpent
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 0; i < points.length - 1; i += 1) {
        const a = points[i];
        const b = points[i + 1];
        if (Math.hypot(b.x - a.x, b.y - a.y) > wrapBreakDist) continue;
        const t = i / Math.max(1, points.length - 1);
        const w = cs * (1.28 - t * 0.54);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y + cs * 0.14);
        ctx.lineTo(b.x, b.y + cs * 0.14);
        ctx.strokeStyle = "rgba(2, 6, 15, 0.44)";
        ctx.lineWidth = w;
        ctx.stroke();
      }
      ctx.restore();

      // 2. Continuous armored/organic serpent spine connecting non-wrapped segments
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = points.length - 2; i >= 0; i -= 1) {
        const a = points[i];
        const b = points[i + 1];
        if (Math.hypot(b.x - a.x, b.y - a.y) > wrapBreakDist) continue;
        const t = i / Math.max(1, points.length - 1);
        const spineW = cs * (1.16 - t * 0.52);

        // Dark outer scale border
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = hexToRgba(palette.bodyLine || element.deep, 0.85);
        ctx.lineWidth = spineW + Math.max(2, cs * 0.1);
        ctx.stroke();

        // Rich body fill connector
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = palette.body;
        ctx.lineWidth = spineW;
        ctx.stroke();

        // Glowing central elemental meridian flowing from tail -> head
        const wavePhase = ((now / 720) + t * 2.4) % 1;
        const energyAlpha = (0.22 + 0.46 * Math.pow(Math.sin(wavePhase * Math.PI), 2)) * (canBig ? 1.35 : 1);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = hexToRgba(canBig ? element.hot : element.glow, Math.min(0.88, energyAlpha));
        ctx.lineWidth = Math.max(1.6, spineW * 0.24);
        ctx.stroke();
      }
      ctx.restore();

      // 3. Individual sculpted 3D scale segments (drawn tail -> head so head overlaps cleanly)
      for (let index = points.length - 1; index >= 0; index -= 1) {
        const pt = points[index];
        const x = pt.x;
        const y = pt.y;
        const tailT = index / Math.max(1, points.length - 1);
        const segScale = index === 0
          ? 0.87
          : Math.max(0.48, 0.78 - tailT * 0.26);
        const segR = cs * segScale;

        // Subtle head aura glow beneath head
        if (index === 0) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const headGlow = ctx.createRadialGradient(x, y, segR * 0.12, x, y, segR * (canBig ? 1.65 : 1.32));
          headGlow.addColorStop(0, hexToRgba(canBig ? element.hot : element.glow, canBig ? 0.46 : 0.26));
          headGlow.addColorStop(0.58, hexToRgba(palette.ownerColor || element.primary, 0.16));
          headGlow.addColorStop(1, hexToRgba(element.deep, 0));
          ctx.beginPath();
          ctx.arc(x, y, segR * (canBig ? 1.65 : 1.32), 0, Math.PI * 2);
          ctx.fillStyle = headGlow;
          ctx.fill();
          ctx.restore();
        }

        // 3D beveled hex segment body
        RenderGame.hexPath(x, y, segR);
        const baseColor = index === 0 ? palette.head : palette.body;
        const segGrad = ctx.createRadialGradient(
          x - segR * 0.28,
          y - segR * 0.3,
          segR * 0.08,
          x,
          y + segR * 0.1,
          segR * 1.08
        );
        segGrad.addColorStop(0, hexToRgba("#ffffff", index === 0 ? 0.42 : 0.22));
        segGrad.addColorStop(0.28, baseColor);
        segGrad.addColorStop(0.86, baseColor);
        segGrad.addColorStop(1, "rgba(7, 11, 20, 0.78)");
        ctx.fillStyle = baseColor;
        ctx.fill();
        ctx.fillStyle = segGrad;
        ctx.fill();

        // Segment rim stroke
        ctx.strokeStyle = index === 0 ? palette.headLine : palette.bodyLine;
        ctx.lineWidth = index === 0 ? Math.max(2.4, cs * 0.1) : Math.max(1.3, cs * 0.055);
        ctx.stroke();

        // Traveling elemental pulse glint on each segment
        if (index > 0) {
          const pulseWave = Math.sin((now / 260) + index * 0.65);
          if (pulseWave > 0.35) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            RenderGame.hexPath(x, y, segR * 0.68);
            ctx.fillStyle = hexToRgba(canBig ? element.hot : element.glow, (pulseWave - 0.35) * (canBig ? 0.45 : 0.25));
            ctx.fill();
            ctx.restore();
          }
        }

        drawSnakeOwnerMark(x, y, index, palette, segR);
        if (index === 0) {
          drawSnakeHeadDetail(x, y, palette, now);
          drawHeadChargeCrown(x, y, character, palette.owner, canBig, canSmall, now);
        } else {
          drawSnakeSegmentDetail(x, y, index, palette, segR);
        }

        // Hit-flash overlay when damaged
        if (hitFlash > 0.02) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          RenderGame.hexPath(x, y, segR * 1.04);
          ctx.fillStyle = hexToRgba(getHitFlashColor(palette.owner), hitFlash * 0.72);
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.restore();
    }

    function drawSnakeOwnerMark(x, y, index, palette, segR = null) {
      const cs = RenderState.cellSize;
      const r = segR ? segR * (index === 0 ? 1.09 : 1.06) : cs * (index === 0 ? 0.9 : 0.82);
      RenderDom.ctx.save();
      RenderDom.ctx.strokeStyle = hexToRgba(palette.ownerColor || palette.headLine, index === 0 ? 0.95 : 0.62);
      RenderDom.ctx.lineWidth = index === 0 ? Math.max(2.2, cs * 0.1) : Math.max(1.1, cs * 0.048);
      RenderDom.ctx.setLineDash(palette.owner === "computer" ? [Math.max(3, cs * 0.14), Math.max(2, cs * 0.1)] : []);
      RenderGame.hexPath(x, y, r);
      RenderDom.ctx.stroke();
      RenderDom.ctx.setLineDash([]);
      RenderDom.ctx.restore();
    }

    function drawSnakeSegmentDetail(x, y, index, palette, segR = null) {
      const character = palette.character;
      if (!character || index === 0) return;
      const ctx = RenderDom.ctx;
      const cs = RenderState.cellSize;
      const scale = segR ? segR / (cs * 0.76) : 1;
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = hexToRgba(character.line, 0.86);
      ctx.fillStyle = hexToRgba(character.accent, 0.82);
      ctx.lineWidth = Math.max(1.2, cs * 0.05 * scale);

      if (palette.owner === "computer") {
        ctx.beginPath();
        ctx.arc(x, y, cs * 0.48 * scale, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, cs * 0.48 * scale, Math.PI * 1.18, Math.PI * 1.82);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(x - cs * 0.38 * scale, y);
        ctx.lineTo(x + cs * 0.38 * scale, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.8, cs * 0.095 * scale), 0, Math.PI * 2);
        ctx.fill();
      }

      if (index % 2 === 0) {
        ctx.strokeStyle = hexToRgba("#ffffff", 0.42);
        ctx.lineWidth = Math.max(0.9, cs * 0.032 * scale);
        ctx.beginPath();
        ctx.moveTo(x - cs * 0.2 * scale, y - cs * 0.24 * scale);
        ctx.lineTo(x + cs * 0.2 * scale, y + cs * 0.24 * scale);
        ctx.stroke();
      }
      ctx.restore();
    }

export {
  comparisonBigVisualType,
  drawEffectComparisonBoard,
  drawFoodToken,
  drawLocalHex,
  drawMirroredPath,
  drawOwnerStatus,
  drawSnake,
  drawSnakeHeadDetail,
  drawSnakeOwnerMark,
  drawSnakeSegmentDetail,
  drawStatusEffects,
  drawStatusStar,
  hexToRgba,
  isEffectComparisonMode,
  strokeHeadEye
};
