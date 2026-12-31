import { getViewportRect } from "./../render.js";
import { RenderAI, RenderConfig, RenderDom, RenderGame, RenderState, RenderUI } from "./context.js";
import { waveValue } from "./primitives.js";
import { drawCircleImpactAt, drawSmallProjectileHead } from "./projectiles-previews.js";
import { drawSmallCastFrame, drawSmallSkillTrail } from "./small-skills.js";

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
      RenderDom.ctx.fillStyle = "#111720";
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
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const r = i % 2 === 0 ? size : size * 0.42;
        const a = -Math.PI / 2 + i * Math.PI / 4;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) RenderDom.ctx.moveTo(px, py);
        else RenderDom.ctx.lineTo(px, py);
      }
      RenderDom.ctx.closePath();
      RenderDom.ctx.fillStyle = hexToRgba(color, alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.restore();
    }

    function drawStatusEffects(now) {
      drawOwnerStatus("computer", now);
      drawOwnerStatus("player", now);
    }

    function drawOwnerStatus(owner, now) {
      const parts = RenderAI.ownerSnake(owner);
      if (!parts || !parts.length) return;
      const head = RenderGame.axialToPixel(parts[0]);
      const character = RenderUI.characterFor(owner);
      const stunned = now < RenderAI.ownerStunUntil(owner);
      const slowed = now < RenderAI.ownerSlowUntil(owner);
      const collisionLocked = RenderAI.ownerCollisionParalysis(owner) > 0 && stunned;
      if (!stunned && !slowed && !collisionLocked) return;

      RenderDom.ctx.save();
      if (slowed) {
        const pulse = waveValue(now / 1400);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(head.x, head.y + RenderState.cellSize * 0.06, RenderState.cellSize * (0.74 + pulse * 0.18), RenderState.cellSize * 0.46, 0, 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba("#93c5fd", 0.54);
        RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.045);
        RenderDom.ctx.setLineDash([RenderState.cellSize * 0.16, RenderState.cellSize * 0.12]);
        RenderDom.ctx.stroke();
        RenderDom.ctx.setLineDash([]);
        for (let i = 1; i < Math.min(parts.length, 4); i += 1) {
          const cell = RenderGame.axialToPixel(parts[i]);
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(cell.x - RenderState.cellSize * 0.26, cell.y - RenderState.cellSize * 0.16);
          RenderDom.ctx.quadraticCurveTo(cell.x, cell.y + RenderState.cellSize * 0.2, cell.x + RenderState.cellSize * 0.26, cell.y - RenderState.cellSize * 0.1);
          RenderDom.ctx.strokeStyle = hexToRgba("#bfdbfe", 0.22);
          RenderDom.ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.035);
          RenderDom.ctx.stroke();
        }
      }

      if (stunned) {
        const spin = now / 620;
        const orbit = RenderState.cellSize * 0.92;
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(head.x, head.y, orbit, 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(character.line, 0.42);
        RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.035);
        RenderDom.ctx.stroke();
        for (let i = 0; i < 5; i += 1) {
          const angle = spin + i * Math.PI * 2 / 5;
          drawStatusStar(
            head.x + Math.cos(angle) * orbit,
            head.y + Math.sin(angle) * orbit * 0.72,
            RenderState.cellSize * 0.14,
            angle,
            i % 2 ? character.accent : character.line,
            0.84
          );
        }
      }

      if (collisionLocked) {
        for (let i = 0; i < 6; i += 1) {
          const angle = i * Math.PI * 2 / 6 + waveValue(now / 420, i * 0.1) * 0.28;
          const inner = RenderState.cellSize * 0.42;
          const outer = RenderState.cellSize * 0.92;
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(head.x + Math.cos(angle) * inner, head.y + Math.sin(angle) * inner);
          RenderDom.ctx.lineTo(head.x + Math.cos(angle + 0.13) * outer, head.y + Math.sin(angle + 0.13) * outer);
          RenderDom.ctx.strokeStyle = hexToRgba("#fef3c7", 0.58);
          RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.04);
          RenderDom.ctx.stroke();
        }
      }
      RenderDom.ctx.restore();
    }

    function drawFoodToken(x, y, tokenTypes) {
      const types = Array.isArray(tokenTypes) ? tokenTypes : [tokenTypes];
      const type = types[0];
      const secondaryType = types[1];
      if (!type) return;
      const size = RenderState.cellSize * 0.62;
      RenderDom.ctx.save();
      RenderDom.ctx.shadowColor = "rgba(0,0,0,0.42)";
      RenderDom.ctx.shadowBlur = 10;
      RenderDom.ctx.shadowOffsetY = 4;
      RenderDom.ctx.fillStyle = type.color;
      RenderDom.ctx.strokeStyle = "#f8fafc";
      RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.09);

      if (type.id === "black") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, size * 0.78, 0, Math.PI * 2);
      } else if (type.id === "protein") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, size * 0.74, 0, Math.PI * 2);
      } else if (type.id === "fat") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x, y - size * 0.82);
        RenderDom.ctx.lineTo(x + size * 0.82, y);
        RenderDom.ctx.lineTo(x, y + size * 0.82);
        RenderDom.ctx.lineTo(x - size * 0.82, y);
        RenderDom.ctx.closePath();
      } else if (type.id === "fiber") {
        RenderDom.ctx.beginPath();
        for (let i = 0; i < 5; i += 1) {
          const angle = -Math.PI / 2 + i * Math.PI * 2 / 5;
          const px = x + Math.cos(angle) * size * 0.82;
          const py = y + Math.sin(angle) * size * 0.82;
          if (i === 0) RenderDom.ctx.moveTo(px, py);
          else RenderDom.ctx.lineTo(px, py);
        }
        RenderDom.ctx.closePath();
      } else {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x, y - size * 0.9);
        RenderDom.ctx.lineTo(x + size * 0.82, y + size * 0.58);
        RenderDom.ctx.lineTo(x - size * 0.82, y + size * 0.58);
        RenderDom.ctx.closePath();
      }

      if (secondaryType) {
        RenderDom.ctx.save();
        RenderDom.ctx.clip();
        RenderDom.ctx.fillStyle = type.color;
        RenderDom.ctx.fillRect(x - size, y - size, size, size * 2);
        RenderDom.ctx.fillStyle = secondaryType.color;
        RenderDom.ctx.fillRect(x, y - size, size, size * 2);
        RenderDom.ctx.restore();
      } else {
        RenderDom.ctx.fill();
      }
      RenderDom.ctx.stroke();
      RenderDom.ctx.shadowColor = "transparent";

      RenderDom.ctx.strokeStyle = "#111720";
      RenderDom.ctx.fillStyle = "#111720";
      RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.08);
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.lineJoin = "round";
      if (type.id === "black") {
        RenderDom.ctx.strokeStyle = "#e5e7eb";
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.07);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x - size * 0.38, y);
        for (let i = 0; i < 6; i += 1) {
          const px = x - size * 0.28 + i * size * 0.12;
          const py = y + (i % 2 === 0 ? -size * 0.16 : size * 0.16);
          RenderDom.ctx.lineTo(px, py);
        }
        RenderDom.ctx.lineTo(x + size * 0.38, y);
        RenderDom.ctx.stroke();
        RenderDom.ctx.fillStyle = "#e5e7eb";
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x - size * 0.38, y, size * 0.1, 0, Math.PI * 2);
        RenderDom.ctx.fill();
      } else if (type.id === "protein") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x - size * 0.32, y - size * 0.08);
        RenderDom.ctx.bezierCurveTo(x - size * 0.18, y - size * 0.36, x + size * 0.22, y - size * 0.36, x + size * 0.34, y - size * 0.04);
        RenderDom.ctx.bezierCurveTo(x + size * 0.14, y + size * 0.1, x - size * 0.12, y + size * 0.24, x - size * 0.3, y + size * 0.36);
        RenderDom.ctx.stroke();
      } else if (type.id === "fat") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, size * 0.2, 0, Math.PI * 2);
        RenderDom.ctx.fill();
      } else if (type.id === "fiber") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x, y + size * 0.44);
        RenderDom.ctx.quadraticCurveTo(x - size * 0.18, y - size * 0.06, x + size * 0.34, y - size * 0.42);
        RenderDom.ctx.moveTo(x - size * 0.02, y + size * 0.1);
        RenderDom.ctx.lineTo(x - size * 0.34, y - size * 0.16);
        RenderDom.ctx.moveTo(x + size * 0.08, y - size * 0.1);
        RenderDom.ctx.lineTo(x + size * 0.38, y + size * 0.02);
        RenderDom.ctx.stroke();
      } else {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x - size * 0.3, y - size * 0.08);
        RenderDom.ctx.lineTo(x, y + size * 0.24);
        RenderDom.ctx.lineTo(x + size * 0.3, y - size * 0.08);
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
    }

    function hexToRgba(hex, alpha) {
      const value = hex.replace("#", "");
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

    function strokeHeadEye(x, y, radius, fill = "#111720") {
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radius, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = fill;
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = "rgba(255,255,255,0.56)";
      RenderDom.ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.028);
      RenderDom.ctx.stroke();
    }

    function drawMirroredPath(points, scaleY = 1) {
      RenderDom.ctx.beginPath();
      points.forEach(([px, py], index) => {
        if (index === 0) RenderDom.ctx.moveTo(px, py * scaleY);
        else RenderDom.ctx.lineTo(px, py * scaleY);
      });
      RenderDom.ctx.stroke();
    }

    function drawSnakeHeadDetail(x, y, palette) {
      const character = palette.character;
      if (!character) return;
      const headSize = RenderState.cellSize * 0.82;
      const angle = RenderConfig.directions[palette.direction ?? 0]?.angle ?? -90;
      const accent = character.accent || palette.headLine;
      const line = character.line || palette.headLine;

      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle * Math.PI / 180);
      drawLocalHex(headSize * 0.94);
      RenderDom.ctx.clip();
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.lineJoin = "round";

      RenderDom.ctx.fillStyle = hexToRgba("#ffffff", palette.owner === "computer" ? 0.1 : 0.16);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.ellipse(headSize * 0.06, -headSize * 0.24, headSize * 0.42, headSize * 0.16, -0.25, 0, Math.PI * 2);
      RenderDom.ctx.fill();

      if (character.id === "dragon") {
        RenderDom.ctx.strokeStyle = line;
        RenderDom.ctx.lineWidth = Math.max(1.6, RenderState.cellSize * 0.055);
        drawMirroredPath([[-headSize * 0.2, -headSize * 0.18], [headSize * 0.1, -headSize * 0.26], [headSize * 0.42, -headSize * 0.08]]);
        drawMirroredPath([[-headSize * 0.2, -headSize * 0.18], [headSize * 0.1, -headSize * 0.26], [headSize * 0.42, -headSize * 0.08]], -1);
        RenderDom.ctx.fillStyle = accent;
        [[-0.18, -0.46], [0.02, -0.42], [-0.18, 0.46], [0.02, 0.42]].forEach(([hx, hy]) => {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(headSize * hx, headSize * hy);
          RenderDom.ctx.lineTo(headSize * (hx + 0.2), headSize * (hy * 0.58));
          RenderDom.ctx.lineTo(headSize * (hx - 0.05), headSize * (hy * 0.22));
          RenderDom.ctx.closePath();
          RenderDom.ctx.fill();
        });
        strokeHeadEye(headSize * 0.22, -headSize * 0.18, Math.max(2, RenderState.cellSize * 0.07));
      } else if (character.id === "sandworm") {
        RenderDom.ctx.strokeStyle = line;
        RenderDom.ctx.lineWidth = Math.max(1.8, RenderState.cellSize * 0.065);
        for (let i = -1; i <= 1; i += 1) {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.ellipse(headSize * (0.08 - i * 0.16), 0, headSize * 0.18, headSize * 0.52, 0, 0, Math.PI * 2);
          RenderDom.ctx.stroke();
        }
        RenderDom.ctx.fillStyle = "#111720";
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(headSize * 0.42, 0, headSize * 0.18, headSize * 0.34, 0, 0, Math.PI * 2);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = accent;
        RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.04);
        [-0.45, -0.15, 0.15, 0.45].forEach(offset => {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(headSize * 0.28, headSize * offset);
          RenderDom.ctx.lineTo(headSize * 0.48, headSize * offset * 0.55);
          RenderDom.ctx.stroke();
        });
      } else if (character.id === "quetzal") {
        RenderDom.ctx.fillStyle = accent;
        [-0.42, -0.2, 0.02, 0.24].forEach((fy, index) => {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(-headSize * 0.36 + index * headSize * 0.08, headSize * fy);
          RenderDom.ctx.lineTo(-headSize * 0.04 + index * headSize * 0.08, headSize * (fy - 0.22));
          RenderDom.ctx.lineTo(headSize * 0.06 + index * headSize * 0.05, headSize * (fy + 0.02));
          RenderDom.ctx.closePath();
          RenderDom.ctx.fill();
        });
        RenderDom.ctx.strokeStyle = line;
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * 0.052);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(-headSize * 0.28, headSize * 0.28);
        RenderDom.ctx.quadraticCurveTo(headSize * 0.12, -headSize * 0.24, headSize * 0.42, -headSize * 0.02);
        RenderDom.ctx.stroke();
        strokeHeadEye(headSize * 0.18, -headSize * 0.16, Math.max(2, RenderState.cellSize * 0.065));
      } else if (character.id === "moray") {
        RenderDom.ctx.strokeStyle = accent;
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.075);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(-headSize * 0.44, headSize * 0.12);
        RenderDom.ctx.quadraticCurveTo(-headSize * 0.02, -headSize * 0.2, headSize * 0.48, -headSize * 0.04);
        RenderDom.ctx.stroke();
        RenderDom.ctx.strokeStyle = line;
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * 0.046);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(headSize * 0.12, headSize * 0.16);
        RenderDom.ctx.lineTo(headSize * 0.48, headSize * 0.16);
        RenderDom.ctx.stroke();
        RenderDom.ctx.fillStyle = "#f8fafc";
        [-0.02, 0.12, 0.26].forEach(tx => {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(headSize * tx, headSize * 0.16);
          RenderDom.ctx.lineTo(headSize * (tx + 0.07), headSize * 0.29);
          RenderDom.ctx.lineTo(headSize * (tx + 0.13), headSize * 0.16);
          RenderDom.ctx.closePath();
          RenderDom.ctx.fill();
        });
        strokeHeadEye(headSize * 0.22, -headSize * 0.16, Math.max(2, RenderState.cellSize * 0.065));
      } else if (character.id === "gu_king") {
        RenderDom.ctx.strokeStyle = accent;
        RenderDom.ctx.lineWidth = Math.max(1.6, RenderState.cellSize * 0.06);
        [-0.36, -0.18, 0, 0.18, 0.36].forEach(offset => {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(-headSize * 0.36, headSize * offset);
          RenderDom.ctx.lineTo(-headSize * 0.5, headSize * (offset + Math.sign(offset || 1) * 0.14));
          RenderDom.ctx.stroke();
        });
        RenderDom.ctx.fillStyle = hexToRgba(accent, 0.84);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(headSize * 0.02, -headSize * 0.36);
        RenderDom.ctx.lineTo(headSize * 0.18, -headSize * 0.16);
        RenderDom.ctx.lineTo(headSize * 0.34, -headSize * 0.36);
        RenderDom.ctx.lineTo(headSize * 0.42, -headSize * 0.1);
        RenderDom.ctx.lineTo(headSize * 0.1, headSize * 0.02);
        RenderDom.ctx.closePath();
        RenderDom.ctx.fill();
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(headSize * 0.02, headSize * 0.36);
        RenderDom.ctx.lineTo(headSize * 0.18, headSize * 0.16);
        RenderDom.ctx.lineTo(headSize * 0.34, headSize * 0.36);
        RenderDom.ctx.lineTo(headSize * 0.42, headSize * 0.1);
        RenderDom.ctx.lineTo(headSize * 0.1, -headSize * 0.02);
        RenderDom.ctx.closePath();
        RenderDom.ctx.fill();
        strokeHeadEye(headSize * 0.2, -headSize * 0.12, Math.max(2, RenderState.cellSize * 0.06), "#0f172a");
        strokeHeadEye(headSize * 0.2, headSize * 0.12, Math.max(2, RenderState.cellSize * 0.06), "#0f172a");
      } else {
        RenderDom.ctx.strokeStyle = line;
        RenderDom.ctx.lineWidth = Math.max(1.7, RenderState.cellSize * 0.062);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(-headSize * 0.16, -headSize * 0.36);
        RenderDom.ctx.quadraticCurveTo(headSize * 0.18, -headSize * 0.34, headSize * 0.38, -headSize * 0.08);
        RenderDom.ctx.stroke();
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(-headSize * 0.16, headSize * 0.36);
        RenderDom.ctx.quadraticCurveTo(headSize * 0.18, headSize * 0.34, headSize * 0.38, headSize * 0.08);
        RenderDom.ctx.stroke();
        RenderDom.ctx.strokeStyle = accent;
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.07);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(-headSize * 0.42, -headSize * 0.18);
        RenderDom.ctx.lineTo(-headSize * 0.1, -headSize * 0.02);
        RenderDom.ctx.lineTo(-headSize * 0.42, headSize * 0.18);
        RenderDom.ctx.stroke();
        strokeHeadEye(headSize * 0.18, -headSize * 0.12, Math.max(2, RenderState.cellSize * 0.06));
        strokeHeadEye(headSize * 0.18, headSize * 0.12, Math.max(2, RenderState.cellSize * 0.06));
      }

      RenderDom.ctx.restore();
    }

    function drawSnake(parts, palette) {
      RenderDom.ctx.save();
      RenderDom.ctx.globalAlpha *= palette.alpha ?? 1;
      parts.forEach((segment, index) => {
        const { x, y } = RenderGame.axialToPixel(segment);
        RenderGame.hexPath(x, y, RenderState.cellSize * (index === 0 ? 0.82 : 0.76));
        RenderDom.ctx.fillStyle = index === 0 ? palette.head : palette.body;
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = index === 0 ? palette.headLine : palette.bodyLine;
        RenderDom.ctx.lineWidth = index === 0 ? 3 : 1.5;
        RenderDom.ctx.stroke();
        drawSnakeOwnerMark(x, y, index, palette);
        if (index === 0) {
          drawSnakeHeadDetail(x, y, palette);
        }
        drawSnakeSegmentDetail(x, y, index, palette);

      });
      RenderDom.ctx.restore();
    }

    function drawSnakeOwnerMark(x, y, index, palette) {
      RenderDom.ctx.save();
      RenderDom.ctx.strokeStyle = palette.ownerColor || palette.headLine;
      RenderDom.ctx.lineWidth = index === 0 ? Math.max(2, RenderState.cellSize * 0.1) : Math.max(1.2, RenderState.cellSize * 0.055);
      RenderDom.ctx.setLineDash(palette.owner === "computer" ? [Math.max(3, RenderState.cellSize * 0.14), Math.max(2, RenderState.cellSize * 0.1)] : []);
      RenderGame.hexPath(x, y, RenderState.cellSize * (index === 0 ? 0.9 : 0.82));
      RenderDom.ctx.stroke();
      RenderDom.ctx.setLineDash([]);
      RenderDom.ctx.restore();
    }

    function drawSnakeSegmentDetail(x, y, index, palette) {
      const character = palette.character;
      if (!character || index === 0) return;
      RenderDom.ctx.save();
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.lineJoin = "round";
      RenderDom.ctx.strokeStyle = index === 0 ? character.accent : hexToRgba(character.line, 0.88);
      RenderDom.ctx.fillStyle = hexToRgba(character.accent, index === 0 ? 0.95 : 0.72);
      RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * 0.055);

      if (palette.owner === "computer") {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, RenderState.cellSize * (index === 0 ? 0.58 : 0.5), Math.PI * 0.18, Math.PI * 0.82);
        RenderDom.ctx.stroke();
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, RenderState.cellSize * (index === 0 ? 0.58 : 0.5), Math.PI * 1.18, Math.PI * 1.82);
        RenderDom.ctx.stroke();
      } else {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x - RenderState.cellSize * 0.42, y);
        RenderDom.ctx.lineTo(x + RenderState.cellSize * 0.42, y);
        RenderDom.ctx.stroke();
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, Math.max(2, RenderState.cellSize * 0.09), 0, Math.PI * 2);
        RenderDom.ctx.fill();
      }

      if (index > 0 && index % 2 === 0) {
        RenderDom.ctx.strokeStyle = hexToRgba("#ffffff", 0.48);
        RenderDom.ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.035);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x - RenderState.cellSize * 0.22, y - RenderState.cellSize * 0.26);
        RenderDom.ctx.lineTo(x + RenderState.cellSize * 0.22, y + RenderState.cellSize * 0.26);
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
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
