import { draw, getViewportRect } from "./../render.js";
import { RenderDom, RenderGame, RenderState, RenderUI } from "./context.js";
import { hexToRgba } from "./entities.js";
import { drawElementMotifs, drawElementShard, drawFlameTongue, drawPulseRing, elementColorsFor, paletteColor, waveValue } from "./primitives.js";
import { drawHexBurst } from "./small-skills.js";

    function drawLightningBetween(start, end, progress, color, widthScale = 1, segments = 7) {
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy) || 1;
      const nx = -dy / length;
      const ny = dx / length;
      const ctx = RenderDom.ctx;
      const pts = [];
      for (let i = 0; i <= segments; i += 1) {
        const t = i / segments;
        const jitter = (i === 0 || i === segments) ? 0 : Math.sin((progress * 8 + i * 1.7) * Math.PI) * RenderState.cellSize * 0.18;
        pts.push({
          x: start.x + dx * t + nx * jitter,
          y: start.y + dy * t + ny * jitter
        });
      }
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Pass 1: Wide elemental plasma bloom
      ctx.beginPath();
      for (let i = 0; i < pts.length; i += 1) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
        else ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.strokeStyle = hexToRgba(color, 0.42);
      ctx.lineWidth = Math.max(3.6, RenderState.cellSize * 0.16 * widthScale);
      ctx.stroke();

      // Pass 2: Saturated electric body
      ctx.strokeStyle = hexToRgba(color, 0.96);
      ctx.lineWidth = Math.max(1.8, RenderState.cellSize * 0.075 * widthScale);
      ctx.stroke();

      // Pass 3: Razor-sharp white-hot plasma core
      ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      ctx.lineWidth = Math.max(0.9, RenderState.cellSize * 0.03 * widthScale);
      ctx.stroke();
      ctx.restore();
    }

    function drawFeatherShape(x, y, size, angle, color, line, alpha = 1) {
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(0, -size);
      RenderDom.ctx.quadraticCurveTo(size * 0.58, -size * 0.15, size * 0.12, size);
      RenderDom.ctx.quadraticCurveTo(-size * 0.42, size * 0.12, 0, -size);
      RenderDom.ctx.closePath();
      RenderDom.ctx.fillStyle = hexToRgba(color, 0.62 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(line, 0.96 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.045);
      RenderDom.ctx.stroke();
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(0, -size * 0.72);
      RenderDom.ctx.lineTo(size * 0.02, size * 0.74);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawDustCloud(x, y, radiusPx, progress, color, line) {
      RenderDom.ctx.save();
      for (let i = 0; i < 7; i += 1) {
        const angle = progress * Math.PI * 1.4 + i * Math.PI * 2 / 7;
        const distance = radiusPx * (0.16 + progress * 0.42 + (i % 2) * 0.07);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(
          x + Math.cos(angle) * distance,
          y + Math.sin(angle) * distance * 0.72,
          Math.max(2, RenderState.cellSize * (0.1 + (i % 3) * 0.025)) * (1 - progress * 0.25),
          0,
          Math.PI * 2
        );
        RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? line : color, 0.46 * (1 - progress));
        RenderDom.ctx.fill();
      }
      RenderDom.ctx.restore();
    }

    function drawClawArc(x, y, radiusPx, progress, color, line, mirror = 1) {
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.scale(mirror, 1);
      RenderDom.ctx.rotate(-0.45 + progress * 0.3);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(0, 0, radiusPx * 0.56, -0.82, 0.82);
      RenderDom.ctx.strokeStyle = hexToRgba(color, 0.94 * (1 - progress * 0.38));
      RenderDom.ctx.lineWidth = Math.max(2.5, RenderState.cellSize * 0.16);
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.stroke();
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(radiusPx * 0.32, 0, radiusPx * 0.22, -1.2, 1.2);
      RenderDom.ctx.strokeStyle = hexToRgba(line, 0.92 * (1 - progress * 0.25));
      RenderDom.ctx.lineWidth = Math.max(1.8, RenderState.cellSize * 0.085);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawBugSwarm(x, y, radiusPx, progress, color, line) {
      RenderDom.ctx.save();
      for (let i = 0; i < 10; i += 1) {
        const angle = progress * Math.PI * 4 + i * Math.PI * 2 / 10;
        const distance = radiusPx * (0.18 + ((i * 7) % 5) * 0.08 + progress * 0.2);
        const px = x + Math.cos(angle) * distance;
        const py = y + Math.sin(angle * 1.13) * distance;
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(px, py, RenderState.cellSize * 0.07, RenderState.cellSize * 0.035, angle, 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? color : line, 0.86 * (1 - progress * 0.24));
        RenderDom.ctx.fill();
      }
      RenderDom.ctx.restore();
    }

    function drawSandSpike(x, y, radiusPx, progress, color, line) {
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      for (let i = 0; i < 9; i += 1) {
        const angle = i * Math.PI * 2 / 9 + progress * 0.42;
        const inner = radiusPx * (0.18 + progress * 0.18);
        const outer = radiusPx * (0.48 + waveValue(progress, i * 0.13) * 0.16);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(Math.cos(angle - 0.08) * inner, Math.sin(angle - 0.08) * inner);
        RenderDom.ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        RenderDom.ctx.lineTo(Math.cos(angle + 0.08) * inner, Math.sin(angle + 0.08) * inner);
        RenderDom.ctx.closePath();
        RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? color : line, 0.64 * (1 - progress * 0.12));
        RenderDom.ctx.fill();
      }
      RenderDom.ctx.restore();
    }

    function drawEnergyBeamBurst(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      const pulse = 0.82 + waveValue(progress, 0.16) * 0.24;
      const gradient = RenderDom.ctx.createRadialGradient(x, y, radiusPx * 0.04, x, y, radiusPx * 0.72 * pulse);
      gradient.addColorStop(0, hexToRgba("#ffffff", 0.88 * alpha));
      gradient.addColorStop(0.24, hexToRgba(element.glow, 0.58 * alpha));
      gradient.addColorStop(0.62, hexToRgba(element.deep, 0.22 * alpha));
      gradient.addColorStop(1, hexToRgba(element.primary, 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * 0.72 * pulse, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = gradient;
      RenderDom.ctx.fill();
      for (let i = 0; i < 18; i += 1) {
        const angle = i * Math.PI * 2 / 18 + progress * Math.PI * 1.8;
        const inner = radiusPx * (0.2 + (i % 3) * 0.035);
        const outer = radiusPx * (0.78 + waveValue(progress, i * 0.07) * 0.28);
        drawLightningBetween(
          { x: x + Math.cos(angle) * inner, y: y + Math.sin(angle) * inner },
          { x: x + Math.cos(angle) * outer, y: y + Math.sin(angle) * outer },
          progress + i * 0.05,
          i % 2 ? element.glow : element.secondary,
          1.5,
          5
        );
      }
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * (0.28 + progress * 0.54), 0, Math.PI * 2);
      RenderDom.ctx.strokeStyle = hexToRgba("#ffffff", 0.86 * alpha * (1 - progress * 0.28));
      RenderDom.ctx.lineWidth = Math.max(3, RenderState.cellSize * 0.12);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawDragonBigBurst(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      const flash = Math.max(0, 1 - progress * 1.4);
      const core = radiusPx * (0.3 + waveValue(progress, 0.2) * 0.2);
      const halo = radiusPx * (0.54 + progress * 1.05);
      const gradient = RenderDom.ctx.createRadialGradient(x, y, core * 0.12, x, y, halo);
      gradient.addColorStop(0, hexToRgba("#ffffff", 0.96 * alpha));
      gradient.addColorStop(0.28, hexToRgba("#fff7ed", 0.78 * alpha));
      gradient.addColorStop(0.5, hexToRgba(element.secondary, 0.54 * alpha));
      gradient.addColorStop(0.72, hexToRgba(element.glow, 0.22 * alpha));
      gradient.addColorStop(1, hexToRgba(element.deep, 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, halo, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = gradient;
      RenderDom.ctx.fill();
      for (let ring = 0; ring < 5; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, radiusPx * (0.22 + progress * 1.08 + ring * 0.14), 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(ring % 2 ? element.secondary : "#ffffff", alpha * (0.94 - ring * 0.14) * (1 - progress * 0.28));
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * (0.19 - ring * 0.024));
        RenderDom.ctx.stroke();
      }
      for (let i = 0; i < 34; i += 1) {
        const angle = progress * Math.PI * 5.4 + i * Math.PI * 2 / 34;
        const inner = radiusPx * (0.18 + (i % 4) * 0.035);
        const outer = radiusPx * (0.82 + waveValue(progress, i * 0.05) * 0.5);
        drawLightningBetween(
          { x: x + Math.cos(angle) * inner, y: y + Math.sin(angle) * inner },
          { x: x + Math.cos(angle) * outer, y: y + Math.sin(angle) * outer },
          progress + i * 0.04,
          i % 4 ? (i % 2 ? element.secondary : element.glow) : "#ffffff",
          1.85,
          6
        );
      }
      for (let i = 0; i < 12; i += 1) {
        const angle = i * Math.PI * 2 / 12 - progress * Math.PI;
        drawElementShard(
          x + Math.cos(angle) * radiusPx * (0.46 + progress * 0.24),
          y + Math.sin(angle) * radiusPx * (0.34 + progress * 0.18),
          RenderState.cellSize * 0.34,
          angle,
          i % 2 ? element.secondary : "#ffffff",
          alpha * (1 - progress * 0.24)
        );
      }
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, core, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba("#ffffff", (0.72 + flash * 0.24) * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.restore();
    }

    function drawSuperBlackHole(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      const pull = Math.max(0, Math.min(1, progress));
      for (let ring = 0; ring < 5; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(
          x,
          y,
          radiusPx * (0.34 + ring * 0.14 - pull * 0.08),
          radiusPx * (0.18 + ring * 0.08 - pull * 0.04),
          -pull * Math.PI * 2 + ring * 0.48,
          0,
          Math.PI * 2
        );
        RenderDom.ctx.strokeStyle = hexToRgba(ring % 2 ? element.deep : "#020617", alpha * (0.78 - ring * 0.1));
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * (0.1 - ring * 0.01));
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 22; i += 1) {
        const angle = i * Math.PI * 2 / 22 - pull * Math.PI * 3;
        const outer = radiusPx * (0.9 - pull * 0.42 + (i % 3) * 0.06);
        const inner = radiusPx * (0.2 + pull * 0.08);
        drawLightningBetween(
          { x: x + Math.cos(angle) * outer, y: y + Math.sin(angle) * outer * 0.72 },
          { x: x + Math.cos(angle + 0.32) * inner, y: y + Math.sin(angle + 0.32) * inner * 0.72 },
          progress + i * 0.07,
          i % 2 ? element.secondary : element.glow,
          0.72,
          4
        );
      }
      RenderDom.ctx.globalCompositeOperation = "source-over";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * (0.24 + pull * 0.08), 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba("#000000", 0.94 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(element.glow, 0.7 * alpha);
      RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.08);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawSandBurial(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.ellipse(x, y + radiusPx * 0.1, radiusPx * 1.18, radiusPx * 0.52, 0, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba("#4a2a12", 0.34 * alpha);
      RenderDom.ctx.fill();
      drawDustCloud(x, y, radiusPx * 1.7, progress, element.dust || element.primary, element.deep);
      for (let i = 0; i < 34; i += 1) {
        const angle = i * Math.PI * 2 / 34 + progress * Math.PI * 0.85;
        const spread = radiusPx * (0.22 + (i % 4) * 0.1);
        const height = radiusPx * (0.55 + waveValue(progress, i * 0.09) * 0.95);
        const baseX = x + Math.cos(angle) * spread;
        const baseY = y + Math.sin(angle) * spread * 0.54;
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(baseX - RenderState.cellSize * 0.18, baseY + height * 0.24);
        RenderDom.ctx.quadraticCurveTo(baseX - RenderState.cellSize * 0.28, baseY - height * 0.35, baseX, baseY - height);
        RenderDom.ctx.quadraticCurveTo(baseX + RenderState.cellSize * 0.28, baseY - height * 0.35, baseX + RenderState.cellSize * 0.18, baseY + height * 0.24);
        RenderDom.ctx.closePath();
        RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? element.primary : element.secondary, 0.6 * alpha * (1 - progress * 0.1));
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(i % 3 ? element.glow : "#fff7ed", 0.52 * alpha);
        RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * 0.035);
        RenderDom.ctx.stroke();
      }
      for (let i = 0; i < 26; i += 1) {
        const angle = progress * Math.PI * 1.8 + i * Math.PI * 2 / 26;
        const distance = radiusPx * (0.64 + (i % 5) * 0.12 + progress * 0.28);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.66, RenderState.cellSize * (0.11 + (i % 3) * 0.04), 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? element.dust || element.primary : "#7c2d12", 0.34 * alpha * (1 - progress * 0.32));
        RenderDom.ctx.fill();
      }
      for (let ring = 0; ring < 4; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(x, y + radiusPx * 0.08, radiusPx * (0.36 + ring * 0.22 + progress * 0.28), radiusPx * (0.18 + ring * 0.11), progress * Math.PI + ring * 0.4, 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(ring % 2 ? element.primary : element.glow, 0.52 * alpha * (1 - progress * 0.22));
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.07);
        RenderDom.ctx.stroke();
      }
      drawSandSpike(x, y, radiusPx * 1.35, progress, element.secondary, element.glow);
      RenderDom.ctx.restore();
    }

    const QUETZAL_BLOOM_VARIANTS = [
      [
        { name: "magnolia", silhouette: "bowl", palette: ["#fff7ed", "#fde68a", "#166534"], motion: "open" },
        { name: "phalaenopsis", silhouette: "orchid", palette: ["#f0abfc", "#a855f7", "#fef3c7"], motion: "flutter" },
        { name: "sunflower", silhouette: "sunhead", palette: ["#facc15", "#78350f", "#15803d"], motion: "rotate" },
        { name: "passionflower", silhouette: "filament", palette: ["#c084fc", "#67e8f9", "#fef3c7"], motion: "spark" },
        { name: "maize tassel", silhouette: "tassel", palette: ["#fbbf24", "#a16207", "#65a30d"], motion: "shake" },
        { name: "rafflesia", silhouette: "giant", palette: ["#b91c1c", "#f97316", "#fef2f2"], motion: "pulse" },
        { name: "dandelion", silhouette: "puff", palette: ["#f8fafc", "#fef3c7", "#84cc16"], motion: "scatter" },
        { name: "daisy", silhouette: "daisy", palette: ["#ffffff", "#facc15", "#16a34a"], motion: "open" },
        { name: "tulip", silhouette: "cup", palette: ["#fb7185", "#fda4af", "#15803d"], motion: "sway" },
        { name: "rose", silhouette: "spiral", palette: ["#e11d48", "#fb7185", "#166534"], motion: "unfurl" },
        { name: "lotus", silhouette: "lotus", palette: ["#f9a8d4", "#fef3c7", "#0f766e"], motion: "float" },
        { name: "iris", silhouette: "iris", palette: ["#6366f1", "#facc15", "#14532d"], motion: "fan" },
        { name: "hibiscus", silhouette: "hibiscus", palette: ["#ef4444", "#fef08a", "#166534"], motion: "flare" },
        { name: "hydrangea", silhouette: "cluster", palette: ["#93c5fd", "#dbeafe", "#15803d"], motion: "bob" },
        { name: "lily", silhouette: "starcup", palette: ["#fde68a", "#ffffff", "#16a34a"], motion: "open" },
        { name: "poppy", silhouette: "poppy", palette: ["#dc2626", "#111827", "#65a30d"], motion: "ripple" }
      ],
      [
        { name: "rice", silhouette: "drooping grain", palette: ["#84cc16", "#facc15", "#14532d"], motion: "bow" },
        { name: "wheat", silhouette: "awn spike", palette: ["#d97706", "#fde68a", "#65a30d"], motion: "shake" },
        { name: "maize", silhouette: "corn leaf", palette: ["#16a34a", "#facc15", "#166534"], motion: "fan" },
        { name: "oat", silhouette: "open panicle", palette: ["#a3e635", "#fef3c7", "#4d7c0f"], motion: "bob" },
        { name: "barley", silhouette: "long awn", palette: ["#ca8a04", "#fde68a", "#365314"], motion: "bristle" },
        { name: "millet", silhouette: "bead panicle", palette: ["#65a30d", "#facc15", "#14532d"], motion: "bead" },
        { name: "bamboo", silhouette: "joint cane", palette: ["#15803d", "#bbf7d0", "#14532d"], motion: "joint" },
        { name: "reed", silhouette: "reed plume", palette: ["#84cc16", "#c4b5fd", "#365314"], motion: "plume" },
        { name: "lawn", silhouette: "turf", palette: ["#22c55e", "#86efac", "#166534"], motion: "crawl" },
        { name: "pasture", silhouette: "mixed blade", palette: ["#16a34a", "#bef264", "#14532d"], motion: "gust" },
        { name: "foxtail", silhouette: "foxtail", palette: ["#65a30d", "#d9f99d", "#365314"], motion: "tail" },
        { name: "silvergrass", silhouette: "arching plume", palette: ["#a8a29e", "#f5f5f4", "#365314"], motion: "arc" },
        { name: "lemongrass", silhouette: "knife fan", palette: ["#a3e635", "#fef08a", "#3f6212"], motion: "slice" },
        { name: "sugarcane", silhouette: "thick cane", palette: ["#16a34a", "#fbbf24", "#78350f"], motion: "node" },
        { name: "tussock", silhouette: "mound", palette: ["#4d7c0f", "#a3e635", "#1f2937"], motion: "tuft" },
        { name: "saltgrass", silhouette: "low runner", palette: ["#14b8a6", "#ccfbf1", "#155e75"], motion: "runner" }
      ],
      [
        { name: "ash", silhouette: "compound crown", palette: ["#166534", "#86efac", "#6b4423"], motion: "leaf" },
        { name: "larch", silhouette: "deciduous conifer", palette: ["#65a30d", "#facc15", "#78350f"], motion: "needle" },
        { name: "pine", silhouette: "pine tier", palette: ["#14532d", "#22c55e", "#6b4423"], motion: "tier" },
        { name: "fir", silhouette: "fir spire", palette: ["#064e3b", "#bbf7d0", "#4b2e18"], motion: "spire" },
        { name: "oak", silhouette: "round crown", palette: ["#15803d", "#84cc16", "#78350f"], motion: "breath" },
        { name: "maple", silhouette: "lobed leaf", palette: ["#ef4444", "#f97316", "#78350f"], motion: "spin" },
        { name: "willow", silhouette: "weeping", palette: ["#84cc16", "#bbf7d0", "#6b4423"], motion: "drip" },
        { name: "palm", silhouette: "palm", palette: ["#16a34a", "#bef264", "#854d0e"], motion: "fan" },
        { name: "tree fern", silhouette: "fern crown", palette: ["#22c55e", "#a7f3d0", "#4b2e18"], motion: "frond" },
        { name: "banana", silhouette: "banana leaf", palette: ["#65a30d", "#bef264", "#78350f"], motion: "fold" },
        { name: "bamboo grove", silhouette: "grove", palette: ["#15803d", "#bbf7d0", "#14532d"], motion: "joint" },
        { name: "mangrove", silhouette: "prop root", palette: ["#0f766e", "#67e8f9", "#6b4423"], motion: "root" },
        { name: "baobab", silhouette: "bottle trunk", palette: ["#84cc16", "#d9f99d", "#7c2d12"], motion: "pulse" },
        { name: "banyan", silhouette: "aerial root", palette: ["#166534", "#86efac", "#4b2e18"], motion: "drop" },
        { name: "kapok", silhouette: "cotton pod", palette: ["#16a34a", "#f8fafc", "#854d0e"], motion: "seed" },
        { name: "flame tree", silhouette: "flame crown", palette: ["#ef4444", "#f97316", "#78350f"], motion: "flare" }
      ],
      [
        { name: "button mushroom", silhouette: "agaric", palette: ["#f5f5f4", "#a8a29e", "#7c2d12"], motion: "cap" },
        { name: "fly agaric", silhouette: "spotted cap", palette: ["#dc2626", "#ffffff", "#7c2d12"], motion: "blink" },
        { name: "shiitake", silhouette: "flat cap", palette: ["#78350f", "#d6d3d1", "#4b2e18"], motion: "cap" },
        { name: "enoki", silhouette: "pin cluster", palette: ["#fef3c7", "#ffffff", "#854d0e"], motion: "sprout" },
        { name: "oyster", silhouette: "shelf fan", palette: ["#d6d3d1", "#93c5fd", "#4b2e18"], motion: "fan" },
        { name: "chanterelle", silhouette: "trumpet", palette: ["#f59e0b", "#fde68a", "#7c2d12"], motion: "flare" },
        { name: "milk cap", silhouette: "ring cap", palette: ["#fb923c", "#fef3c7", "#7c2d12"], motion: "ring" },
        { name: "russula", silhouette: "cracked cap", palette: ["#be123c", "#fecdd3", "#4b2e18"], motion: "crack" },
        { name: "bolete", silhouette: "pore cap", palette: ["#92400e", "#facc15", "#4b2e18"], motion: "pore" },
        { name: "morel", silhouette: "honeycomb", palette: ["#a16207", "#fde68a", "#4b2e18"], motion: "cell" },
        { name: "puffball", silhouette: "puffball", palette: ["#f5f5f4", "#bef264", "#78716c"], motion: "spore" },
        { name: "stinkhorn", silhouette: "stinkhorn", palette: ["#f97316", "#4b2e18", "#fef3c7"], motion: "rise" },
        { name: "truffle", silhouette: "truffle", palette: ["#3f2a1d", "#a16207", "#facc15"], motion: "burrow" },
        { name: "coral fungus", silhouette: "coral", palette: ["#fb7185", "#f9a8d4", "#7c2d12"], motion: "branch" },
        { name: "bracket fungus", silhouette: "bracket", palette: ["#b45309", "#fef3c7", "#4b2e18"], motion: "shelf" },
        { name: "jelly fungus", silhouette: "jelly", palette: ["#facc15", "#f0abfc", "#7c2d12"], motion: "wobble" }
      ]
    ];

    let quetzalBloomPreviewUntil = 0;

    function quetzalBloomVariant(category, kind) {
      return QUETZAL_BLOOM_VARIANTS[category]?.[kind] || QUETZAL_BLOOM_VARIANTS[0][0];
    }

    function drawQuetzalGlowDust(x, y, radiusPx, progress, palette, alpha, count = 8) {
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < count; i += 1) {
        const angle = progress * Math.PI * 2 + i * Math.PI * 2 / count;
        const distance = radiusPx * (0.12 + ((i * 5) % 8) * 0.075);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.68, RenderState.cellSize * (0.035 + (i % 3) * 0.014), 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(palette[i % palette.length], alpha * (0.5 + waveValue(progress, i * 0.09) * 0.28));
        RenderDom.ctx.fill();
      }
      RenderDom.ctx.restore();
    }

    function drawQuetzalPetal(cx, cy, size, angle, palette, alpha, style = "oval") {
      RenderDom.ctx.save();
      RenderDom.ctx.translate(cx, cy);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.beginPath();
      if (style === "point") {
        RenderDom.ctx.moveTo(0, -size);
        RenderDom.ctx.lineTo(size * 0.34, size * 0.28);
        RenderDom.ctx.lineTo(0, size * 0.82);
        RenderDom.ctx.lineTo(-size * 0.34, size * 0.28);
      } else if (style === "cup") {
        RenderDom.ctx.moveTo(-size * 0.52, size * 0.2);
        RenderDom.ctx.quadraticCurveTo(0, -size * 1.08, size * 0.52, size * 0.2);
        RenderDom.ctx.quadraticCurveTo(0, size * 0.56, -size * 0.52, size * 0.2);
      } else if (style === "ribbon") {
        RenderDom.ctx.moveTo(0, -size);
        RenderDom.ctx.bezierCurveTo(size * 0.64, -size * 0.5, size * 0.18, size * 0.45, 0, size);
        RenderDom.ctx.bezierCurveTo(-size * 0.48, size * 0.28, -size * 0.38, -size * 0.42, 0, -size);
      } else {
        RenderDom.ctx.ellipse(0, 0, size * 0.36, size * 0.78, 0, 0, Math.PI * 2);
      }
      RenderDom.ctx.closePath();
      RenderDom.ctx.fillStyle = hexToRgba(palette[0], 0.74 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(palette[1], 0.78 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.025);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawQuetzalLeafBlade(x, y, length, angle, palette, alpha, width = 0.28) {
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(0, 0);
      RenderDom.ctx.quadraticCurveTo(length * width, -length * 0.48, 0, -length);
      RenderDom.ctx.quadraticCurveTo(-length * width * 0.72, -length * 0.4, 0, 0);
      RenderDom.ctx.closePath();
      RenderDom.ctx.fillStyle = hexToRgba(palette[0], 0.58 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(palette[1], 0.72 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.028);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawQuetzalFlowerPatch(x, y, radiusPx, progress, character, alpha, kind) {
      const variant = quetzalBloomVariant(0, kind);
      const palette = variant.palette;
      radiusPx *= 1.14;
      const pulse = 0.88 + waveValue(progress, kind * 0.03) * 0.22;
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      const centerY = y + radiusPx * 0.02;
      if (variant.silhouette === "bowl" || variant.silhouette === "cup" || variant.silhouette === "starcup") {
        const petals = variant.silhouette === "starcup" ? 6 : 5;
        for (let i = 0; i < petals; i += 1) {
          const angle = -Math.PI / 2 + (i - (petals - 1) / 2) * 0.36;
          drawQuetzalPetal(x + Math.cos(angle) * radiusPx * 0.12, centerY + Math.sin(angle) * radiusPx * 0.08, radiusPx * 0.32 * pulse, angle + Math.PI / 2, palette, alpha, variant.silhouette === "starcup" ? "point" : "cup");
        }
      } else if (variant.silhouette === "orchid") {
        [0, 1, 2, 3, 4].forEach(i => {
          const angle = -Math.PI / 2 + i * Math.PI * 2 / 5 + progress * 0.12;
          drawQuetzalPetal(x + Math.cos(angle) * radiusPx * 0.12, centerY + Math.sin(angle) * radiusPx * 0.08, radiusPx * (i === 2 ? 0.42 : 0.28), angle, palette, alpha, i === 2 ? "ribbon" : "oval");
        });
      } else if (variant.silhouette === "sunhead" || variant.silhouette === "daisy") {
        const petals = variant.silhouette === "sunhead" ? 18 : 12;
        for (let i = 0; i < petals; i += 1) {
          const angle = i * Math.PI * 2 / petals + progress * 0.22;
          drawQuetzalPetal(x + Math.cos(angle) * radiusPx * 0.28, centerY + Math.sin(angle) * radiusPx * 0.2, radiusPx * 0.18, angle + Math.PI / 2, palette, alpha, "oval");
        }
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, centerY, radiusPx * (variant.silhouette === "sunhead" ? 0.22 : 0.14), 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(palette[1], 0.9 * alpha);
        RenderDom.ctx.fill();
      } else if (variant.silhouette === "filament") {
        for (let i = 0; i < 24; i += 1) {
          const angle = i * Math.PI * 2 / 24 + progress * 0.8;
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(x, centerY);
          RenderDom.ctx.quadraticCurveTo(x + Math.cos(angle) * radiusPx * 0.32, centerY + Math.sin(angle) * radiusPx * 0.22, x + Math.cos(angle) * radiusPx * 0.48, centerY + Math.sin(angle) * radiusPx * 0.34);
          RenderDom.ctx.strokeStyle = hexToRgba(palette[i % 2], 0.64 * alpha);
          RenderDom.ctx.lineWidth = Math.max(1, RenderState.cellSize * 0.025);
          RenderDom.ctx.stroke();
        }
      } else if (variant.silhouette === "tassel") {
        for (let i = 0; i < 9; i += 1) {
          const bx = x + (i - 4) * radiusPx * 0.07;
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(bx, y + radiusPx * 0.28);
          RenderDom.ctx.lineTo(bx + Math.sin(progress * 5 + i) * radiusPx * 0.06, y - radiusPx * (0.18 + (i % 3) * 0.08));
          RenderDom.ctx.strokeStyle = hexToRgba(palette[i % 2], 0.72 * alpha);
          RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * 0.034);
          RenderDom.ctx.stroke();
        }
      } else if (variant.silhouette === "giant") {
        for (let i = 0; i < 5; i += 1) {
          const angle = i * Math.PI * 2 / 5 + progress * 0.08;
          drawQuetzalPetal(x + Math.cos(angle) * radiusPx * 0.2, centerY + Math.sin(angle) * radiusPx * 0.15, radiusPx * 0.44 * pulse, angle + Math.PI / 2, palette, alpha, "cup");
        }
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, centerY, radiusPx * 0.16, 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba("#3f1d1d", 0.88 * alpha);
        RenderDom.ctx.fill();
      } else if (variant.silhouette === "puff") {
        for (let i = 0; i < 28; i += 1) {
          const angle = i * Math.PI * 2 / 28;
          drawLightningBetween({ x, y: centerY }, { x: x + Math.cos(angle) * radiusPx * 0.42, y: centerY + Math.sin(angle) * radiusPx * 0.32 }, progress + i * 0.03, palette[0], 0.18, 2);
        }
      } else if (variant.silhouette === "spiral") {
        for (let i = 0; i < 13; i += 1) {
          const angle = i * 0.72 + progress * 0.28;
          const distance = radiusPx * (0.05 + i * 0.025);
          drawQuetzalPetal(x + Math.cos(angle) * distance, centerY + Math.sin(angle) * distance * 0.72, radiusPx * (0.13 + i * 0.01), angle + Math.PI / 2, palette, alpha, "cup");
        }
      } else if (variant.silhouette === "lotus") {
        for (let row = 0; row < 2; row += 1) {
          for (let i = 0; i < 7 - row; i += 1) {
            const angle = -Math.PI * 0.82 + i * Math.PI * 1.64 / (6 - row);
            drawQuetzalPetal(x + Math.cos(angle) * radiusPx * (0.22 + row * 0.08), centerY + Math.sin(angle) * radiusPx * 0.14, radiusPx * (0.22 + row * 0.04), angle + Math.PI / 2, palette, alpha, "point");
          }
        }
      } else if (variant.silhouette === "iris" || variant.silhouette === "hibiscus" || variant.silhouette === "poppy") {
        const petals = variant.silhouette === "iris" ? 3 : 5;
        for (let i = 0; i < petals; i += 1) {
          const angle = i * Math.PI * 2 / petals - Math.PI / 2 + progress * 0.1;
          drawQuetzalPetal(x + Math.cos(angle) * radiusPx * 0.12, centerY + Math.sin(angle) * radiusPx * 0.08, radiusPx * 0.38, angle + Math.PI / 2, palette, alpha, variant.silhouette === "iris" ? "ribbon" : "oval");
        }
        if (variant.silhouette === "hibiscus") drawLightningBetween({ x, y: centerY }, { x: x + radiusPx * 0.34, y: centerY - radiusPx * 0.08 }, progress, palette[1], 0.28, 4);
      } else if (variant.silhouette === "cluster") {
        for (let i = 0; i < 14; i += 1) {
          const angle = i * Math.PI * 2 / 14;
          const distance = radiusPx * (0.08 + (i % 4) * 0.07);
          for (let p = 0; p < 4; p += 1) drawQuetzalPetal(x + Math.cos(angle) * distance, centerY + Math.sin(angle) * distance * 0.68, radiusPx * 0.07, p * Math.PI / 2 + progress, palette, alpha, "oval");
        }
      }
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, centerY, radiusPx * 0.055, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba(palette[1], 0.9 * alpha);
      RenderDom.ctx.fill();
      drawQuetzalGlowDust(x, y, radiusPx, progress, palette, alpha, variant.motion === "scatter" ? 22 : 12);
      RenderDom.ctx.restore();
      drawQuetzalGrassPatch(x, y + radiusPx * 0.19, radiusPx * 0.64, progress, character, alpha * 0.42, 8 + (kind % 4));
    }

    function drawQuetzalGrassPatch(x, y, radiusPx, progress, character, alpha, kind) {
      const variant = quetzalBloomVariant(1, kind);
      const palette = variant.palette;
      radiusPx *= 1.12;
      const sway = Math.sin(progress * Math.PI * 2 + kind) * radiusPx * 0.08;
      const drawBlade = (baseX, baseY, height, angle, width = 1) => {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(baseX, baseY);
        RenderDom.ctx.quadraticCurveTo(baseX + Math.cos(angle) * radiusPx * 0.18 + sway, baseY - height * 0.54, baseX + Math.cos(angle) * radiusPx * 0.28 + sway, baseY - height);
        RenderDom.ctx.strokeStyle = hexToRgba(palette[0], 0.72 * alpha);
        RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * 0.028 * width);
        RenderDom.ctx.lineCap = "round";
        RenderDom.ctx.stroke();
      };
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      if (variant.silhouette === "joint cane" || variant.silhouette === "thick cane") {
        const canes = variant.silhouette === "thick cane" ? 4 : 7;
        for (let c = 0; c < canes; c += 1) {
          const bx = x + (c - (canes - 1) / 2) * radiusPx * 0.16;
          const top = y - radiusPx * (0.48 + (c % 2) * 0.14);
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(bx, y + radiusPx * 0.34);
          RenderDom.ctx.lineTo(bx + sway * 0.4, top);
          RenderDom.ctx.strokeStyle = hexToRgba(palette[0], 0.82 * alpha);
          RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * (variant.silhouette === "thick cane" ? 0.072 : 0.046));
          RenderDom.ctx.stroke();
          for (let n = 0; n < 4; n += 1) {
            const ny = y + radiusPx * 0.2 - n * radiusPx * 0.18;
            RenderDom.ctx.beginPath();
            RenderDom.ctx.arc(bx + sway * 0.12, ny, RenderState.cellSize * 0.025, 0, Math.PI * 2);
            RenderDom.ctx.fillStyle = hexToRgba(palette[1], 0.64 * alpha);
            RenderDom.ctx.fill();
          }
        }
      } else if (variant.silhouette.includes("spike") || variant.silhouette.includes("grain") || variant.silhouette.includes("awn")) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x, y + radiusPx * 0.36);
        RenderDom.ctx.lineTo(x + sway, y - radiusPx * 0.5);
        RenderDom.ctx.strokeStyle = hexToRgba(palette[2], 0.78 * alpha);
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * 0.035);
        RenderDom.ctx.stroke();
        const grains = variant.silhouette === "long awn" ? 12 : 10;
        for (let i = 0; i < grains; i += 1) {
          const gy = y + radiusPx * 0.18 - i * radiusPx * 0.095;
          const side = i % 2 ? 1 : -1;
          drawQuetzalPetal(x + sway + side * radiusPx * 0.07, gy, radiusPx * 0.075, side * 0.85, palette, alpha, "point");
          if (variant.silhouette === "long awn" || variant.silhouette === "awn spike") drawLightningBetween({ x: x + sway, y: gy }, { x: x + sway + side * radiusPx * 0.32, y: gy - radiusPx * 0.18 }, progress + i * 0.04, palette[1], 0.16, 2);
        }
      } else if (variant.silhouette.includes("panicle") || variant.silhouette === "bead panicle") {
        for (let branch = 0; branch < 11; branch += 1) {
          const angle = -Math.PI / 2 + (branch - 5) * 0.18;
          drawLightningBetween({ x, y: y + radiusPx * 0.24 }, { x: x + Math.cos(angle) * radiusPx * 0.48 + sway, y: y + Math.sin(angle) * radiusPx * 0.56 }, progress + branch * 0.05, palette[0], 0.24, 3);
          if (variant.silhouette === "bead panicle") {
            RenderDom.ctx.beginPath();
            RenderDom.ctx.arc(x + Math.cos(angle) * radiusPx * 0.42 + sway, y + Math.sin(angle) * radiusPx * 0.5, RenderState.cellSize * 0.045, 0, Math.PI * 2);
            RenderDom.ctx.fillStyle = hexToRgba(palette[1], 0.78 * alpha);
            RenderDom.ctx.fill();
          }
        }
      } else if (variant.silhouette.includes("plume") || variant.silhouette === "foxtail" || variant.silhouette === "arching plume") {
        const stemTop = { x: x + sway, y: y - radiusPx * 0.45 };
        drawBlade(x, y + radiusPx * 0.32, radiusPx * 0.75, -Math.PI / 2, 1.4);
        for (let i = 0; i < 24; i += 1) {
          const angle = -Math.PI / 2 + (i - 8) * 0.12;
          RenderDom.ctx.beginPath();
          RenderDom.ctx.ellipse(stemTop.x + Math.cos(angle) * radiusPx * 0.12, stemTop.y + Math.sin(angle) * radiusPx * 0.16, RenderState.cellSize * 0.035, RenderState.cellSize * 0.09, angle, 0, Math.PI * 2);
          RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? palette[1] : palette[0], 0.58 * alpha);
          RenderDom.ctx.fill();
        }
      } else if (variant.silhouette === "low runner") {
        for (let i = 0; i < 8; i += 1) {
          const sx = x - radiusPx * 0.56 + i * radiusPx * 0.16;
          drawLightningBetween({ x: sx, y: y + radiusPx * 0.2 }, { x: sx + radiusPx * 0.22, y: y + radiusPx * 0.16 + Math.sin(progress * 6 + i) * radiusPx * 0.03 }, progress + i * 0.04, palette[0], 0.2, 3);
          drawBlade(sx + radiusPx * 0.1, y + radiusPx * 0.22, radiusPx * 0.28, -Math.PI / 2 + (i % 2 ? 0.4 : -0.4));
        }
      } else {
        const blades = variant.silhouette === "turf" ? 38 : variant.silhouette === "mound" ? 34 : 22;
        for (let i = 0; i < blades; i += 1) {
          const angle = -Math.PI / 2 + (i / Math.max(1, blades - 1) - 0.5) * (variant.silhouette === "knife fan" ? 1.8 : 2.8);
          const bx = x + Math.cos(i * 2.7) * radiusPx * (variant.silhouette === "mound" ? 0.22 : 0.36);
          const by = y + radiusPx * (0.32 - (i % 4) * 0.02);
          drawBlade(bx, by, radiusPx * (0.28 + (i % 5) * 0.05), angle, variant.silhouette === "knife fan" ? 1.6 : 1);
        }
      }
      drawQuetzalGlowDust(x, y, radiusPx, progress, palette, alpha * 0.82, 10);
      RenderDom.ctx.restore();
    }

    function drawQuetzalTreePatch(x, y, radiusPx, progress, character, alpha, kind) {
      const variant = quetzalBloomVariant(2, kind);
      const palette = variant.palette;
      radiusPx *= 1.1;
      const sway = Math.sin(progress * Math.PI * 2 + kind) * radiusPx * 0.035;
      const trunkHeight = radiusPx * (variant.silhouette === "bottle trunk" ? 0.76 : 0.6);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      RenderDom.ctx.beginPath();
      if (variant.silhouette === "bottle trunk") {
        RenderDom.ctx.moveTo(x - radiusPx * 0.18, y + radiusPx * 0.35);
        RenderDom.ctx.quadraticCurveTo(x - radiusPx * 0.32, y - radiusPx * 0.04, x - radiusPx * 0.08, y - trunkHeight);
        RenderDom.ctx.lineTo(x + radiusPx * 0.08, y - trunkHeight);
        RenderDom.ctx.quadraticCurveTo(x + radiusPx * 0.32, y - radiusPx * 0.04, x + radiusPx * 0.18, y + radiusPx * 0.35);
      } else {
        RenderDom.ctx.moveTo(x, y + radiusPx * 0.35);
        RenderDom.ctx.bezierCurveTo(x - radiusPx * 0.08, y, x + radiusPx * 0.08 + sway, y - radiusPx * 0.28, x + sway, y - trunkHeight);
      }
      RenderDom.ctx.strokeStyle = hexToRgba(palette[2], 0.86 * alpha);
      RenderDom.ctx.lineWidth = Math.max(2.2, RenderState.cellSize * (variant.silhouette === "bottle trunk" ? 0.12 : 0.07));
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.lineJoin = "round";
      RenderDom.ctx.stroke();
      const crownY = y - trunkHeight;
      if (variant.silhouette.includes("conifer") || variant.silhouette.includes("pine") || variant.silhouette.includes("fir")) {
        const tiers = variant.silhouette === "fir spire" ? 6 : 5;
        for (let t = 0; t < tiers; t += 1) {
          const cy = crownY + t * radiusPx * 0.14;
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(x + sway, cy - radiusPx * 0.18);
          RenderDom.ctx.lineTo(x - radiusPx * (0.34 - t * 0.035), cy + radiusPx * 0.12);
          RenderDom.ctx.lineTo(x + radiusPx * (0.34 - t * 0.035), cy + radiusPx * 0.12);
          RenderDom.ctx.closePath();
          RenderDom.ctx.fillStyle = hexToRgba(palette[t % 2], 0.66 * alpha);
          RenderDom.ctx.fill();
          RenderDom.ctx.strokeStyle = hexToRgba(palette[1], 0.48 * alpha);
          RenderDom.ctx.stroke();
        }
      } else if (variant.silhouette === "palm" || variant.silhouette === "fern crown" || variant.silhouette === "banana leaf") {
        const fronds = variant.silhouette === "banana leaf" ? 9 : 12;
        for (let i = 0; i < fronds; i += 1) {
          const angle = -Math.PI / 2 + (i - (fronds - 1) / 2) * (variant.silhouette === "banana leaf" ? 0.34 : 0.26);
          drawQuetzalLeafBlade(x + sway, crownY, radiusPx * (variant.silhouette === "banana leaf" ? 0.52 : 0.46), angle, palette, alpha, variant.silhouette === "banana leaf" ? 0.48 : 0.22);
        }
      } else if (variant.silhouette === "weeping") {
        for (let i = 0; i < 20; i += 1) {
          const angle = i * Math.PI * 2 / 20;
          drawLightningBetween({ x: x + Math.cos(angle) * radiusPx * 0.2, y: crownY + Math.sin(angle) * radiusPx * 0.12 }, { x: x + Math.cos(angle) * radiusPx * 0.36, y: crownY + radiusPx * (0.42 + (i % 3) * 0.06) }, progress + i * 0.04, palette[0], 0.18, 3);
        }
      } else if (variant.silhouette === "prop root" || variant.silhouette === "aerial root") {
        for (let i = 0; i < 11; i += 1) {
          const side = i - 5;
          drawLightningBetween({ x: x + side * radiusPx * 0.04, y: y - radiusPx * 0.15 }, { x: x + side * radiusPx * 0.12, y: y + radiusPx * 0.38 }, progress + i * 0.04, palette[2], 0.28, 3);
        }
        for (let i = 0; i < 14; i += 1) drawQuetzalLeafBlade(x + Math.cos(i) * radiusPx * 0.24, crownY + Math.sin(i) * radiusPx * 0.13, radiusPx * 0.24, i, palette, alpha, 0.34);
      } else if (variant.silhouette === "grove") {
        for (let c = 0; c < 8; c += 1) {
          const bx = x + (c - 3.5) * radiusPx * 0.09;
          RenderDom.ctx.beginPath();
          RenderDom.ctx.moveTo(bx, y + radiusPx * 0.34);
          RenderDom.ctx.lineTo(bx + sway, y - radiusPx * (0.42 + (c % 2) * 0.12));
          RenderDom.ctx.strokeStyle = hexToRgba(palette[0], 0.74 * alpha);
          RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * 0.04);
          RenderDom.ctx.stroke();
        }
      } else {
        const leaves = variant.silhouette === "flame crown" ? 24 : 18;
        for (let i = 0; i < leaves; i += 1) {
          const angle = i * Math.PI * 2 / leaves + progress * (variant.silhouette === "lobed leaf" ? 0.4 : 0.1);
          if (variant.silhouette === "lobed leaf") drawElementShard(x + Math.cos(angle) * radiusPx * 0.28, crownY + Math.sin(angle) * radiusPx * 0.18, radiusPx * 0.12, angle, palette[i % 2], alpha);
          else drawQuetzalLeafBlade(x + Math.cos(angle) * radiusPx * 0.24, crownY + Math.sin(angle) * radiusPx * 0.16, radiusPx * 0.18, angle + Math.PI / 2, palette, alpha, 0.42);
        }
      }
      drawQuetzalGlowDust(x, crownY, radiusPx * 0.9, progress, palette, alpha, variant.motion === "seed" ? 18 : 9);
      RenderDom.ctx.restore();
    }

    function drawQuetzalMushroomPatch(x, y, radiusPx, progress, character, alpha, kind) {
      const variant = quetzalBloomVariant(3, kind);
      const palette = variant.palette;
      radiusPx *= 1.14;
      const pulse = 0.92 + waveValue(progress, kind * 0.05) * 0.18;
      const drawStem = (mx, my, height, width = 0.16) => {
        RenderDom.ctx.beginPath();
        if (RenderDom.ctx.roundRect) RenderDom.ctx.roundRect(mx - radiusPx * width * 0.5, my - height, radiusPx * width, height, radiusPx * width * 0.5);
        else RenderDom.ctx.rect(mx - radiusPx * width * 0.5, my - height, radiusPx * width, height);
        RenderDom.ctx.fillStyle = hexToRgba("#d6d3d1", 0.62 * alpha);
        RenderDom.ctx.fill();
      };
      const drawCap = (mx, my, width, height, style = "dome") => {
        RenderDom.ctx.beginPath();
        if (style === "cone") {
          RenderDom.ctx.moveTo(mx - width * 0.5, my);
          RenderDom.ctx.lineTo(mx, my - height);
          RenderDom.ctx.lineTo(mx + width * 0.5, my);
        } else if (style === "flat") {
          RenderDom.ctx.ellipse(mx, my - height * 0.35, width * 0.52, height * 0.28, 0, Math.PI, Math.PI * 2);
          RenderDom.ctx.lineTo(mx + width * 0.46, my);
          RenderDom.ctx.lineTo(mx - width * 0.46, my);
        } else {
          RenderDom.ctx.ellipse(mx, my, width * 0.5, height * 0.42, 0, Math.PI, Math.PI * 2);
          RenderDom.ctx.lineTo(mx + width * 0.5, my);
          RenderDom.ctx.lineTo(mx - width * 0.5, my);
        }
        RenderDom.ctx.closePath();
        RenderDom.ctx.fillStyle = hexToRgba(palette[0], 0.82 * alpha);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(palette[1], 0.7 * alpha);
        RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * 0.03);
        RenderDom.ctx.stroke();
      };
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      if (variant.silhouette === "puffball") {
        for (let i = 0; i < 7; i += 1) {
          const mx = x + Math.cos(i * 1.8) * radiusPx * 0.2;
          const my = y + Math.sin(i * 1.8) * radiusPx * 0.12;
          RenderDom.ctx.beginPath();
          RenderDom.ctx.arc(mx, my, radiusPx * (0.16 + i * 0.025) * pulse, 0, Math.PI * 2);
          RenderDom.ctx.fillStyle = hexToRgba(palette[0], 0.74 * alpha);
          RenderDom.ctx.fill();
          RenderDom.ctx.strokeStyle = hexToRgba(palette[1], 0.46 * alpha);
          RenderDom.ctx.stroke();
        }
        drawQuetzalGlowDust(x, y, radiusPx, progress, palette, alpha, 24);
      } else if (variant.silhouette === "honeycomb") {
        drawStem(x, y + radiusPx * 0.34, radiusPx * 0.45, 0.18);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(x, y - radiusPx * 0.2, radiusPx * 0.26, radiusPx * 0.46, 0, 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(palette[0], 0.82 * alpha);
        RenderDom.ctx.fill();
        for (let i = 0; i < 12; i += 1) {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.arc(x + ((i % 3) - 1) * radiusPx * 0.1, y - radiusPx * (0.48 - Math.floor(i / 3) * 0.16), RenderState.cellSize * 0.035, 0, Math.PI * 2);
          RenderDom.ctx.strokeStyle = hexToRgba(palette[1], 0.64 * alpha);
          RenderDom.ctx.stroke();
        }
      } else if (variant.silhouette === "stinkhorn") {
        drawStem(x, y + radiusPx * 0.34, radiusPx * 0.78 * pulse, 0.18);
        drawCap(x, y - radiusPx * 0.44, radiusPx * 0.28, radiusPx * 0.42, "cone");
      } else if (variant.silhouette === "truffle") {
        for (let i = 0; i < 8; i += 1) {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.ellipse(x + Math.cos(i) * radiusPx * 0.14, y + Math.sin(i * 1.7) * radiusPx * 0.12, radiusPx * 0.2, radiusPx * 0.14, i, 0, Math.PI * 2);
          RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? palette[0] : palette[1], 0.66 * alpha);
          RenderDom.ctx.fill();
        }
      } else if (variant.silhouette === "coral") {
        for (let b = 0; b < 18; b += 1) {
          const angle = -Math.PI / 2 + (b - 8.5) * 0.12;
          drawLightningBetween({ x, y: y + radiusPx * 0.32 }, { x: x + Math.cos(angle) * radiusPx * (0.34 + (b % 3) * 0.05), y: y + Math.sin(angle) * radiusPx * 0.78 }, progress + b * 0.03, palette[b % 2], 0.34, 4);
        }
      } else if (variant.silhouette === "bracket" || variant.silhouette === "shelf fan") {
        for (let s = 0; s < 6; s += 1) {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.ellipse(x - radiusPx * 0.12 + s * radiusPx * 0.08, y - radiusPx * (0.14 - s * 0.08), radiusPx * (0.35 - s * 0.035), radiusPx * 0.13, -0.12, Math.PI, Math.PI * 2);
          RenderDom.ctx.fillStyle = hexToRgba(s % 2 ? palette[1] : palette[0], 0.72 * alpha);
          RenderDom.ctx.fill();
          RenderDom.ctx.strokeStyle = hexToRgba(palette[2], 0.54 * alpha);
          RenderDom.ctx.stroke();
        }
      } else if (variant.silhouette === "jelly") {
        for (let j = 0; j < 8; j += 1) {
          RenderDom.ctx.beginPath();
          RenderDom.ctx.ellipse(x + Math.cos(j * 1.6) * radiusPx * 0.18, y + Math.sin(j) * radiusPx * 0.1, radiusPx * 0.18 * pulse, radiusPx * 0.12, progress + j, 0, Math.PI * 2);
          RenderDom.ctx.fillStyle = hexToRgba(j % 2 ? palette[1] : palette[0], 0.52 * alpha);
          RenderDom.ctx.fill();
        }
      } else {
        const count = variant.silhouette === "pin cluster" ? 14 : 5 + (kind % 4);
        for (let i = 0; i < count; i += 1) {
          const angle = i * Math.PI * 2 / count + kind * 0.21;
          const mx = x + Math.cos(angle) * radiusPx * (variant.silhouette === "pin cluster" ? 0.28 : 0.16);
          const my = y + Math.sin(angle) * radiusPx * 0.22 + radiusPx * 0.24;
          const height = radiusPx * (variant.silhouette === "pin cluster" ? 0.44 + (i % 3) * 0.08 : 0.34);
          drawStem(mx, my, height, variant.silhouette === "pin cluster" ? 0.08 : 0.15);
          const capStyle = variant.silhouette === "spotted cap" || variant.silhouette === "trumpet" ? "cone" : variant.silhouette === "flat cap" || variant.silhouette === "pore cap" ? "flat" : "dome";
          drawCap(mx, my - height, radiusPx * (variant.silhouette === "pin cluster" ? 0.14 : 0.32) * pulse, radiusPx * 0.2, capStyle);
          if (variant.silhouette === "spotted cap" || variant.silhouette === "pore cap" || variant.silhouette === "cracked cap") {
            for (let dot = 0; dot < 5; dot += 1) {
              RenderDom.ctx.beginPath();
              RenderDom.ctx.arc(mx + Math.cos(dot * 1.7) * radiusPx * 0.08, my - height - radiusPx * 0.05 + Math.sin(dot) * radiusPx * 0.04, RenderState.cellSize * 0.025, 0, Math.PI * 2);
              RenderDom.ctx.fillStyle = hexToRgba(palette[1], 0.8 * alpha);
              RenderDom.ctx.fill();
            }
          }
        }
        drawQuetzalGlowDust(x, y, radiusPx, progress, palette, alpha, variant.motion === "pore" ? 18 : 12);
      }
      RenderDom.ctx.restore();
    }

    function drawSwampForestBloom(x, y, radiusPx, progress, character, alpha = 1, variant = 0) {
      const element = elementColorsFor(character);
      const normalizedVariant = Math.abs(Math.floor(variant)) % 64;
      const category = Math.floor(normalizedVariant / 16);
      const kind = normalizedVariant % 16;
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.ellipse(x, y + radiusPx * 0.18, radiusPx * 1.08, radiusPx * 0.58, 0, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba(category === 3 ? "#6b4423" : element.mud || "#6b4423", category === 3 ? 0.48 * alpha : 0.36 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.beginPath();
      RenderDom.ctx.ellipse(x, y + radiusPx * 0.1, radiusPx * 0.88, radiusPx * 0.48, 0, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba(category === 3 ? "#4b2e18" : element.deep, category === 3 ? 0.34 * alpha : 0.24 * alpha);
      RenderDom.ctx.fill();
      const groundPalette = category === 3 ? ["#7c2d12", "#facc15", "#4b2e18"] : [element.primary, element.glow, element.deep];
      for (let sprig = 0; sprig < 12; sprig += 1) {
        const angle = sprig * Math.PI * 2 / 12 + normalizedVariant * 0.19;
        const sx = x + Math.cos(angle) * radiusPx * (0.36 + (sprig % 3) * 0.1);
        const sy = y + Math.sin(angle) * radiusPx * 0.28 + radiusPx * 0.22;
        drawQuetzalLeafBlade(sx, sy, radiusPx * (0.13 + (sprig % 4) * 0.025), angle - Math.PI / 2, groundPalette, alpha * 0.42, 0.32);
      }
      if (category === 0) drawQuetzalFlowerPatch(x, y, radiusPx, progress, character, alpha, kind);
      else if (category === 1) drawQuetzalGrassPatch(x, y, radiusPx, progress, character, alpha, kind);
      else if (category === 2) drawQuetzalTreePatch(x, y, radiusPx, progress, character, alpha, kind);
      else drawQuetzalMushroomPatch(x, y, radiusPx, progress, character, alpha, kind);
      RenderDom.ctx.globalCompositeOperation = "lighter";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * (0.44 + waveValue(progress, normalizedVariant * 0.01) * 0.18), 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba(category === 3 ? "#7c2d12" : element.glow, 0.08 * alpha);
      RenderDom.ctx.fill();
      drawElementMotifs(x, y, radiusPx * 0.74, progress, character, 0.3 * alpha, 6);
      RenderDom.ctx.restore();
    }

    function drawQuetzalBloomPreview(now) {
      if (!quetzalBloomPreviewUntil || now > quetzalBloomPreviewUntil) return;
      const previewCharacter = RenderUI.characterList().find(character => character.id === "quetzal") || RenderUI.characterFor("player");
      const rect = getViewportRect();
      const cols = 8;
      const rows = 8;
      const gapX = rect.width / (cols + 1);
      const gapY = rect.height / (rows + 1);
      const previewSize = Math.min(gapX, gapY) * 0.38;
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      RenderDom.ctx.fillStyle = "rgba(2, 6, 23, 0.62)";
      RenderDom.ctx.fillRect(0, 0, rect.width, rect.height);
      for (let index = 0; index < 64; index += 1) {
        const col = index % cols;
        const row = Math.floor(index / cols);
        const px = gapX * (col + 1);
        const py = gapY * (row + 1);
        drawSwampForestBloom(px, py, previewSize, (now / 2200 + index * 0.013) % 1, previewCharacter, 0.96, index);
      }
      RenderDom.ctx.restore();
    }

    window.previewQuetzalBloomVariants = function previewQuetzalBloomVariants(durationMs = 8000) {
      quetzalBloomPreviewUntil = performance.now() + Math.max(1000, Number(durationMs) || 8000);
      draw();
    };

    function drawRailgunLine(blast, progress, alpha, character) {
      const element = elementColorsFor(character);
      const cells = blast.lineCells || [];
      if (!cells.length) return;
      const start = RenderGame.axialToPixel(cells[0]);
      const end = RenderGame.axialToPixel(cells[cells.length - 1]);
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy) || 1;
      const nx = -dy / length;
      const ny = dx / length;
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let band = 0; band < 7; band += 1) {
        const offset = (band - 3) * RenderState.cellSize * 0.2;
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(start.x + nx * offset, start.y + ny * offset);
        RenderDom.ctx.lineTo(end.x + nx * offset, end.y + ny * offset);
        RenderDom.ctx.strokeStyle = hexToRgba(band === 3 ? element.primary : paletteColor(character, band), alpha * (band === 3 ? 0.98 : 0.48));
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * (band === 3 ? 0.22 : 0.075));
        RenderDom.ctx.lineCap = "round";
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(start.x, start.y);
      RenderDom.ctx.lineTo(end.x, end.y);
      RenderDom.ctx.strokeStyle = hexToRgba("#ffffff", alpha * 0.74);
      RenderDom.ctx.lineWidth = Math.max(1.6, RenderState.cellSize * 0.07);
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.stroke();
      cells.forEach((cell, index) => {
        const point = RenderGame.axialToPixel(cell);
        if (index % 2 === 0) drawPulseRing(point.x, point.y, RenderState.cellSize * (0.78 + progress * 0.55), progress, element.deep, element.glow, 0.9);
        drawLightningBetween(
          { x: point.x - nx * RenderState.cellSize * 0.62, y: point.y - ny * RenderState.cellSize * 0.62 },
          { x: point.x + nx * RenderState.cellSize * 0.62, y: point.y + ny * RenderState.cellSize * 0.62 },
          progress + index * 0.12,
          index % 4 === 0 ? "#ffffff" : index % 2 ? element.violet || element.secondary : element.primary,
          1.18,
          5
        );
      });
      for (let i = 0; i < 26; i += 1) {
        const t = (i + waveValue(progress, i * 0.03)) / 26;
        const point = { x: start.x + dx * t, y: start.y + dy * t };
        const side = i % 2 ? 1 : -1;
        const reach = RenderState.cellSize * (0.62 + (i % 4) * 0.18);
        drawLightningBetween(
          { x: point.x + nx * reach * side, y: point.y + ny * reach * side },
          { x: point.x - nx * reach * side * 0.55, y: point.y - ny * reach * side * 0.55 },
          progress + i * 0.13,
          i % 5 === 0 ? "#ffffff" : i % 2 ? element.violet || element.secondary : element.primary,
          0.98,
          6
        );
      }
      RenderDom.ctx.restore();
    }

    function drawNuclearBloom(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      const flash = Math.max(0, 1 - progress * 1.5);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * (0.34 + progress * 1.08), 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba("#ffffff", 0.46 * flash * alpha);
      RenderDom.ctx.fill();
      for (let ring = 0; ring < 7; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, radiusPx * (0.14 + progress * 0.9 + ring * 0.075), 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(ring % 2 ? element.secondary : element.primary, alpha * (0.78 - ring * 0.085) * (1 - progress * 0.18));
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * (0.15 - ring * 0.012));
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.globalCompositeOperation = "source-over";
      const stemHeight = radiusPx * (0.5 + progress * 0.3);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.ellipse(x, y - stemHeight * 0.45, radiusPx * (0.22 + progress * 0.18), radiusPx * (0.18 + progress * 0.14), 0, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba(element.secondary, 0.34 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.beginPath();
      RenderDom.ctx.roundRect?.(x - radiusPx * 0.16, y - stemHeight * 0.42, radiusPx * 0.32, stemHeight * 0.78, RenderState.cellSize * 0.18);
      if (!RenderDom.ctx.roundRect) RenderDom.ctx.rect(x - radiusPx * 0.16, y - stemHeight * 0.42, radiusPx * 0.32, stemHeight * 0.78);
      RenderDom.ctx.fillStyle = hexToRgba(element.primary, 0.28 * alpha);
      RenderDom.ctx.fill();
      for (let i = 0; i < 34; i += 1) {
        const angle = i * Math.PI * 2 / 34;
        drawFlameTongue(
          x + Math.cos(angle) * radiusPx * (0.24 + progress * 0.5),
          y + Math.sin(angle) * radiusPx * (0.24 + progress * 0.34),
          RenderState.cellSize * 0.42,
          angle,
          i % 2 ? element.primary : element.secondary,
          element.glow,
          0.76 * alpha
        );
      }
      RenderDom.ctx.restore();
    }

    function drawGhostFireBurn(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const fade = Math.max(0, 1 - progress * 0.14);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      const ember = RenderDom.ctx.createRadialGradient(x, y, radiusPx * 0.06, x, y, radiusPx * 1.08);
      ember.addColorStop(0, hexToRgba("#fff7ed", 0.28 * alpha));
      ember.addColorStop(0.32, hexToRgba("#f97316", 0.34 * alpha));
      ember.addColorStop(0.62, hexToRgba("#7f1d1d", 0.38 * alpha));
      ember.addColorStop(1, hexToRgba("#020617", 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * 1.04, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = ember;
      RenderDom.ctx.fill();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let flame = 0; flame < 24; flame += 1) {
        const angle = flame * Math.PI * 2 / 24 + progress * Math.PI * 0.72;
        const orbit = radiusPx * (0.18 + (flame % 6) * 0.085);
        const fx = x + Math.cos(angle) * orbit;
        const fy = y + Math.sin(angle) * orbit * 0.62 - radiusPx * (0.06 + waveValue(progress, flame * 0.04) * 0.18);
        const size = RenderState.cellSize * (0.28 + (flame % 5) * 0.045);
        drawFlameTongue(
          fx,
          fy,
          size,
          angle + Math.PI,
          flame % 3 === 0 ? "#a78bfa" : flame % 3 === 1 ? element.secondary : element.primary,
          flame % 2 ? element.glow : "#fff7ed",
          alpha * fade * (0.54 + (flame % 4) * 0.045)
        );
      }
      for (let smoke = 0; smoke < 18; smoke += 1) {
        const angle = smoke * Math.PI * 2 / 18 - progress * Math.PI * 0.55;
        const distance = radiusPx * (0.24 + (smoke % 5) * 0.09 + progress * 0.08);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(
          x + Math.cos(angle) * distance,
          y + Math.sin(angle) * distance * 0.66 - radiusPx * 0.16,
          RenderState.cellSize * (0.16 + (smoke % 3) * 0.035),
          RenderState.cellSize * (0.09 + (smoke % 3) * 0.024),
          angle,
          0,
          Math.PI * 2
        );
        RenderDom.ctx.fillStyle = hexToRgba(smoke % 2 ? "#7f1d1d" : "#312e81", alpha * fade * 0.2);
        RenderDom.ctx.fill();
      }
      RenderDom.ctx.restore();
    }

    function drawLobsterPalmUltimate(x, y, radiusPx, progress, character, alpha = 1, hand = "right") {
      drawGhostFireBurn(x, y, radiusPx * 1.08, progress, character, alpha * 0.82);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      drawPulseRing(x, y, radiusPx * 0.92, progress, "#7f1d1d", "#fff7ed", 1.15);
      RenderDom.ctx.restore();
      drawBuddhaPalmSeal(x, y - radiusPx * 0.04, radiusPx * 1.08, progress, character, alpha * 1.25, hand);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y - radiusPx * 0.04, radiusPx * (0.46 + waveValue(progress, 0.18) * 0.08), 0, Math.PI * 2);
      RenderDom.ctx.strokeStyle = hexToRgba("#ffffff", 0.62 * alpha);
      RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * 0.075);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawRadiationDust(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      const fade = Math.max(0, 1 - progress);
      const dirty = RenderDom.ctx.createRadialGradient(x, y, radiusPx * 0.08, x, y, radiusPx * (0.95 + progress * 0.16));
      dirty.addColorStop(0, hexToRgba(element.secondary, 0.28 * alpha * fade));
      dirty.addColorStop(0.38, hexToRgba("#7f1d1d", 0.24 * alpha * fade));
      dirty.addColorStop(0.72, hexToRgba("#111827", 0.34 * alpha * fade));
      dirty.addColorStop(1, hexToRgba("#020617", 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * (0.96 + progress * 0.18), 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = dirty;
      RenderDom.ctx.fill();
      for (let ring = 0; ring < 4; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, radiusPx * (0.28 + ring * 0.18 + progress * 0.12), 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(ring % 2 ? "#27272a" : element.secondary, alpha * fade * (0.46 - ring * 0.06));
        RenderDom.ctx.lineWidth = Math.max(1.5, RenderState.cellSize * (0.08 - ring * 0.008));
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 42; i += 1) {
        const angle = i * Math.PI * 2 / 42 + progress * Math.PI * (i % 2 ? 0.8 : -0.6);
        const distance = radiusPx * (0.16 + ((i * 7) % 13) * 0.055 + progress * 0.2);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.72, RenderState.cellSize * (0.045 + (i % 4) * 0.022), 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(i % 3 ? element.secondary : "#fef3c7", alpha * fade * 0.72);
        RenderDom.ctx.fill();
      }
      RenderDom.ctx.restore();
    }

    function drawSpellGlyphRing(x, y, radiusPx, progress, alpha = 1) {
      const glyphs = ["KA", "RA", "LUX", "SOL", "OR", "AUM", "VE", "ZEN", "YU", "HA"];
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(progress * Math.PI * 1.6);
      RenderDom.ctx.textAlign = "center";
      RenderDom.ctx.textBaseline = "middle";
      RenderDom.ctx.font = `${Math.max(9, RenderState.cellSize * 0.24)}px serif`;
      for (let i = 0; i < glyphs.length; i += 1) {
        const angle = i * Math.PI * 2 / glyphs.length;
        const gx = Math.cos(angle) * radiusPx;
        const gy = Math.sin(angle) * radiusPx * 0.72;
        RenderDom.ctx.save();
        RenderDom.ctx.translate(gx, gy);
        RenderDom.ctx.rotate(angle + Math.PI / 2);
        RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? "#fef3c7" : "#ffffff", alpha * (0.58 + waveValue(progress, i * 0.08) * 0.22));
        RenderDom.ctx.fillText(glyphs[i], 0, 0);
        RenderDom.ctx.restore();
      }
      RenderDom.ctx.restore();
    }

    function drawWhiteGoldMagicCircle(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const fade = Math.max(0, 1 - progress * 0.45);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let ring = 0; ring < 5; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(
          x,
          y,
          radiusPx * (0.34 + ring * 0.16 + waveValue(progress, ring * 0.09) * 0.025),
          radiusPx * (0.24 + ring * 0.105),
          progress * Math.PI * (ring % 2 ? -0.85 : 0.85),
          0,
          Math.PI * 2
        );
        RenderDom.ctx.strokeStyle = hexToRgba(ring % 2 ? "#fbbf24" : "#ffffff", alpha * fade * (0.7 - ring * 0.08));
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * (0.07 - ring * 0.006));
        RenderDom.ctx.stroke();
      }
      for (let i = 0; i < 18; i += 1) {
        const angle = i * Math.PI * 2 / 18 + progress * Math.PI * 2.2;
        const inner = radiusPx * 0.24;
        const outer = radiusPx * (0.88 + waveValue(progress, i * 0.06) * 0.1);
        drawLightningBetween(
          { x: x + Math.cos(angle) * inner, y: y + Math.sin(angle) * inner * 0.64 },
          { x: x + Math.cos(angle) * outer, y: y + Math.sin(angle) * outer * 0.64 },
          progress + i * 0.04,
          i % 3 ? "#fef3c7" : element.hot,
          0.42,
          3
        );
      }
      drawSpellGlyphRing(x, y, radiusPx * 0.78, progress, alpha * fade);
      drawSpellGlyphRing(x, y, radiusPx * 1.03, 1 - progress, alpha * fade * 0.72);
      RenderDom.ctx.restore();
    }

    function drawFrostShard(x, y, size, angle, alpha = 1) {
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.rotate(angle);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(0, -size);
      RenderDom.ctx.lineTo(size * 0.28, -size * 0.12);
      RenderDom.ctx.lineTo(size * 0.12, size * 0.82);
      RenderDom.ctx.lineTo(0, size);
      RenderDom.ctx.lineTo(-size * 0.12, size * 0.82);
      RenderDom.ctx.lineTo(-size * 0.28, -size * 0.12);
      RenderDom.ctx.closePath();
      RenderDom.ctx.fillStyle = hexToRgba("#e0f2fe", 0.64 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba("#ffffff", 0.86 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * 0.032);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }

    function drawFrostFreezeBurst(x, y, radiusPx, progress, character, alpha = 1) {
      const freeze = Math.max(0, 1 - progress * 0.18);
      const pulse = 0.9 + waveValue(progress, 0.2) * 0.12;
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      const frost = RenderDom.ctx.createRadialGradient(x, y, radiusPx * 0.04, x, y, radiusPx * 1.15);
      frost.addColorStop(0, hexToRgba("#ffffff", 0.92 * alpha));
      frost.addColorStop(0.28, hexToRgba("#e0f2fe", 0.78 * alpha));
      frost.addColorStop(0.6, hexToRgba("#7dd3fc", 0.38 * alpha));
      frost.addColorStop(1, hexToRgba("#0f172a", 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * (0.94 + progress * 0.22) * pulse, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = frost;
      RenderDom.ctx.fill();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let arm = 0; arm < 12; arm += 1) {
        const angle = arm * Math.PI * 2 / 12 + progress * 0.16;
        const inner = radiusPx * 0.18;
        const outer = radiusPx * (0.68 + waveValue(progress, arm * 0.04) * 0.24);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
        RenderDom.ctx.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
        RenderDom.ctx.strokeStyle = hexToRgba(arm % 2 ? "#bae6fd" : "#ffffff", alpha * freeze * 0.78);
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * (0.045 + (arm % 3) * 0.014));
        RenderDom.ctx.lineCap = "round";
        RenderDom.ctx.stroke();
        drawFrostShard(
          x + Math.cos(angle) * radiusPx * (0.48 + progress * 0.08),
          y + Math.sin(angle) * radiusPx * (0.48 + progress * 0.08),
          RenderState.cellSize * (0.2 + (arm % 3) * 0.035),
          angle,
          alpha * freeze
        );
      }
      for (let ring = 0; ring < 3; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, radiusPx * (0.28 + ring * 0.2 + progress * 0.18), 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(ring % 2 ? "#7dd3fc" : "#ffffff", alpha * freeze * (0.58 - ring * 0.1));
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * (0.06 - ring * 0.008));
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
    }

    function drawFrostMagicCircle(x, y, radiusPx, progress, character, alpha = 1) {
      const fade = Math.max(0, 1 - progress * 0.28);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let ring = 0; ring < 5; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(
          x,
          y,
          radiusPx * (0.34 + ring * 0.15 + waveValue(progress, ring * 0.08) * 0.025),
          radiusPx * (0.22 + ring * 0.095),
          progress * Math.PI * (ring % 2 ? -0.52 : 0.52),
          0,
          Math.PI * 2
        );
        RenderDom.ctx.strokeStyle = hexToRgba(ring % 2 ? "#7dd3fc" : "#e0f2fe", alpha * fade * (0.64 - ring * 0.07));
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * (0.062 - ring * 0.005));
        RenderDom.ctx.stroke();
      }
      for (let i = 0; i < 18; i += 1) {
        const angle = i * Math.PI * 2 / 18 + progress * Math.PI * 0.8;
        const sx = x + Math.cos(angle) * radiusPx * 0.74;
        const sy = y + Math.sin(angle) * radiusPx * 0.52;
        drawFrostShard(sx, sy, RenderState.cellSize * (0.14 + (i % 3) * 0.026), angle + Math.PI, alpha * fade * 0.72);
      }
      for (let wisp = 0; wisp < 24; wisp += 1) {
        const angle = wisp * Math.PI * 2 / 24 + progress * Math.PI * 1.2;
        const base = radiusPx * (0.18 + (wisp % 6) * 0.09);
        const lift = radiusPx * (0.16 + waveValue(progress, wisp * 0.05) * 0.24);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x + Math.cos(angle) * base, y + Math.sin(angle) * base * 0.58);
        RenderDom.ctx.quadraticCurveTo(
          x + Math.cos(angle + 0.28) * (base * 0.8),
          y + Math.sin(angle + 0.28) * base * 0.48 - lift * 0.55,
          x + Math.cos(angle + 0.5) * (base * 0.6),
          y + Math.sin(angle + 0.5) * base * 0.38 - lift
        );
        RenderDom.ctx.strokeStyle = hexToRgba(wisp % 2 ? "#bae6fd" : "#ffffff", alpha * fade * (0.34 + (wisp % 3) * 0.04));
        RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * 0.032);
        RenderDom.ctx.lineCap = "round";
        RenderDom.ctx.stroke();
      }
      drawSpellGlyphRing(x, y, radiusPx * 0.86, progress, alpha * fade * 0.7);
      RenderDom.ctx.restore();
    }

    function drawDragonSpiritRadiance(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const fade = Math.max(0, 1 - progress * 0.28);
      const pulse = 0.9 + waveValue(progress, 0.12) * 0.16;
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      const gradient = RenderDom.ctx.createRadialGradient(x, y, radiusPx * 0.04, x, y, radiusPx * (1.12 + progress * 0.44));
      gradient.addColorStop(0, hexToRgba("#ffffff", 0.96 * alpha));
      gradient.addColorStop(0.25, hexToRgba("#fefce8", 0.72 * alpha));
      gradient.addColorStop(0.52, hexToRgba(element.glow, 0.36 * alpha * fade));
      gradient.addColorStop(1, hexToRgba(element.deep, 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * (1.08 + progress * 0.42) * pulse, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = gradient;
      RenderDom.ctx.fill();
      for (let i = 0; i < 42; i += 1) {
        const angle = i * Math.PI * 2 / 42 + progress * Math.PI * 0.9;
        const inner = radiusPx * (0.16 + (i % 4) * 0.035);
        const outer = radiusPx * (0.95 + waveValue(progress, i * 0.05) * 0.46);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);
        RenderDom.ctx.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);
        RenderDom.ctx.strokeStyle = hexToRgba(i % 3 ? "#ffffff" : "#fbbf24", alpha * fade * (0.58 + (i % 5) * 0.035));
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * (0.045 + (i % 3) * 0.018));
        RenderDom.ctx.lineCap = "round";
        RenderDom.ctx.stroke();
      }
      drawWhiteGoldMagicCircle(x, y, radiusPx * 0.86, progress, character, alpha * 0.88);
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * (0.22 + waveValue(progress, 0.2) * 0.08), 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba("#ffffff", 0.94 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.restore();
    }

    function drawSandTornadoProjectile(x, y, size, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      for (let layer = 0; layer < 5; layer += 1) {
        RenderDom.ctx.beginPath();
        for (let step = 0; step < 34; step += 1) {
          const t = step / 33;
          const turn = progress * Math.PI * 7 + layer * 0.7 + t * Math.PI * 3.6;
          const width = size * (0.12 + t * 0.48) * (1 - layer * 0.075);
          const px = Math.cos(turn) * width;
          const py = size * (0.62 - t * 1.18);
          if (step === 0) RenderDom.ctx.moveTo(x + px, y + py);
          else RenderDom.ctx.lineTo(x + px, y + py);
        }
        RenderDom.ctx.strokeStyle = hexToRgba(layer % 2 ? element.secondary : element.dust || element.primary, alpha * (0.74 - layer * 0.08));
        RenderDom.ctx.lineWidth = Math.max(1.6, RenderState.cellSize * (0.09 - layer * 0.008));
        RenderDom.ctx.lineCap = "round";
        RenderDom.ctx.stroke();
      }
      for (let i = 0; i < 16; i += 1) {
        const angle = progress * Math.PI * 5 + i * Math.PI * 2 / 16;
        const distance = size * (0.12 + (i % 5) * 0.065);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance * 0.72, RenderState.cellSize * (0.045 + (i % 3) * 0.018), 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? element.glow : element.deep, alpha * 0.62);
        RenderDom.ctx.fill();
      }
      RenderDom.ctx.restore();
    }

    function drawFlyingFist(x, y, size, progress, character, mirror = 1, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.scale(1, mirror);
      RenderDom.ctx.lineJoin = "round";
      RenderDom.ctx.lineCap = "round";
      RenderDom.ctx.shadowColor = hexToRgba(element.glow, 0.68);
      RenderDom.ctx.shadowBlur = RenderState.cellSize * 0.18;
      RenderDom.ctx.beginPath();
      RenderDom.ctx.roundRect?.(-size * 0.18, -size * 0.32, size * 0.68, size * 0.64, size * 0.18);
      if (!RenderDom.ctx.roundRect) RenderDom.ctx.rect(-size * 0.18, -size * 0.32, size * 0.68, size * 0.64);
      RenderDom.ctx.fillStyle = hexToRgba(element.primary, 0.92 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(element.deep, 0.96 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.6, RenderState.cellSize * 0.06);
      RenderDom.ctx.stroke();
      for (let i = 0; i < 4; i += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(size * (0.2 + i * 0.13), -size * 0.26, size * 0.15, 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(i % 2 ? element.secondary : element.hot, 0.88 * alpha);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(element.deep, 0.82 * alpha);
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.beginPath();
      RenderDom.ctx.moveTo(-size * 0.2, 0);
      RenderDom.ctx.quadraticCurveTo(-size * 0.54, -size * 0.16, -size * 0.82, -size * 0.04);
      RenderDom.ctx.quadraticCurveTo(-size * 0.5, size * 0.24, -size * 0.12, size * 0.18);
      RenderDom.ctx.fillStyle = hexToRgba(element.secondary, 0.74 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.stroke();
      for (let i = 0; i < 5; i += 1) {
        const trail = size * (0.46 + i * 0.16);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.moveTo(-trail, -size * (0.22 - i * 0.025));
        RenderDom.ctx.quadraticCurveTo(-trail - size * 0.28, 0, -trail, size * (0.2 - i * 0.018));
        RenderDom.ctx.strokeStyle = hexToRgba(i % 2 ? element.secondary : element.glow, alpha * (0.52 - i * 0.06));
        RenderDom.ctx.lineWidth = Math.max(1.2, RenderState.cellSize * (0.05 - i * 0.004));
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
    }

    function drawBuddhaPalmSeal(x, y, radiusPx, progress, character, alpha = 1, hand = "right") {
      const element = elementColorsFor(character);
      const mirror = hand === "left" ? -1 : 1;
      const fade = Math.max(0, 1 - progress * 0.18);
      RenderDom.ctx.save();
      RenderDom.ctx.translate(x, y);
      RenderDom.ctx.scale(mirror, 1);
      RenderDom.ctx.globalCompositeOperation = "lighter";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.ellipse(0, 0, radiusPx * 0.46, radiusPx * 0.72, -0.12, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba("#fff7ed", 0.34 * alpha * fade);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(element.secondary, 0.92 * alpha * fade);
      RenderDom.ctx.lineWidth = Math.max(2.2, RenderState.cellSize * 0.095);
      RenderDom.ctx.stroke();
      for (let finger = 0; finger < 5; finger += 1) {
        const fx = radiusPx * (-0.32 + finger * 0.16);
        const length = radiusPx * (0.44 + (finger === 2 ? 0.2 : finger === 1 || finger === 3 ? 0.12 : 0.02));
        RenderDom.ctx.beginPath();
        RenderDom.ctx.roundRect?.(fx - radiusPx * 0.05, -radiusPx * 0.74 - length * 0.15, radiusPx * 0.1, length, radiusPx * 0.06);
        if (!RenderDom.ctx.roundRect) RenderDom.ctx.rect(fx - radiusPx * 0.05, -radiusPx * 0.74 - length * 0.15, radiusPx * 0.1, length);
        RenderDom.ctx.fillStyle = hexToRgba(finger % 2 ? element.hot : element.glow, 0.32 * alpha * fade);
        RenderDom.ctx.fill();
        RenderDom.ctx.strokeStyle = hexToRgba(element.secondary, 0.82 * alpha * fade);
        RenderDom.ctx.stroke();
      }
      for (let line = 0; line < 5; line += 1) {
        RenderDom.ctx.beginPath();
        const yLine = radiusPx * (-0.28 + line * 0.16);
        RenderDom.ctx.moveTo(-radiusPx * 0.24, yLine);
        RenderDom.ctx.quadraticCurveTo(radiusPx * 0.08, yLine - radiusPx * 0.1, radiusPx * 0.28, yLine + radiusPx * 0.04);
        RenderDom.ctx.strokeStyle = hexToRgba(line % 2 ? element.secondary : "#ffffff", 0.52 * alpha * fade);
        RenderDom.ctx.lineWidth = Math.max(1.1, RenderState.cellSize * 0.035);
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let ring = 0; ring < 4; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(x, y, radiusPx * (0.42 + ring * 0.18 + progress * 0.18), 0, Math.PI * 2);
        RenderDom.ctx.strokeStyle = hexToRgba(ring % 2 ? element.secondary : element.hot, alpha * fade * (0.58 - ring * 0.07));
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * (0.065 - ring * 0.006));
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.restore();
    }

    function drawPoisonVortex(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      const murk = RenderDom.ctx.createRadialGradient(x, y, radiusPx * 0.04, x, y, radiusPx * 1.18);
      murk.addColorStop(0, hexToRgba("#020617", 0.86 * alpha));
      murk.addColorStop(0.36, hexToRgba(element.primary, 0.64 * alpha));
      murk.addColorStop(0.68, hexToRgba(element.bruise || "#312e81", 0.34 * alpha));
      murk.addColorStop(1, hexToRgba("#020617", 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * 1.18, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = murk;
      RenderDom.ctx.fill();
      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let arm = 0; arm < 10; arm += 1) {
        RenderDom.ctx.beginPath();
        for (let step = 0; step < 48; step += 1) {
          const t = step / 47;
          const angle = progress * Math.PI * 6.2 + arm * Math.PI * 2 / 10 + t * Math.PI * 3.5;
          const radius = radiusPx * (0.08 + t * 0.95);
          const px = x + Math.cos(angle) * radius;
          const py = y + Math.sin(angle) * radius * 0.72;
          if (step === 0) RenderDom.ctx.moveTo(px, py);
          else RenderDom.ctx.lineTo(px, py);
        }
        RenderDom.ctx.strokeStyle = hexToRgba(arm % 3 === 0 ? element.secondary : arm % 3 === 1 ? element.glow : element.hot, alpha * 0.62);
        RenderDom.ctx.lineWidth = Math.max(2.2, RenderState.cellSize * 0.13);
        RenderDom.ctx.lineCap = "round";
        RenderDom.ctx.stroke();
      }
      for (let i = 0; i < 48; i += 1) {
        const angle = progress * Math.PI * 7 + i * Math.PI * 2 / 48;
        const distance = radiusPx * (0.14 + ((i * 5) % 11) * 0.068);
        const px = x + Math.cos(angle) * distance;
        const py = y + Math.sin(angle) * distance * 0.7;
        RenderDom.ctx.beginPath();
        RenderDom.ctx.arc(px, py, RenderState.cellSize * (0.09 + (i % 4) * 0.035), 0, Math.PI * 2);
        RenderDom.ctx.fillStyle = hexToRgba(i % 4 === 0 ? element.secondary : i % 4 === 1 ? element.glow : i % 4 === 2 ? element.hot : "#020617", alpha * 0.72);
        RenderDom.ctx.fill();
      }
      drawHexBurst(x, y, radiusPx * 0.9, progress, "#020617", element.secondary);
      RenderDom.ctx.restore();
    }

    function drawDarkGuKingTornado(x, y, radiusPx, progress, character, alpha = 1) {
      const element = elementColorsFor(character);
      const fade = Math.max(0, 1 - progress * 0.2);
      RenderDom.ctx.save();
      RenderDom.ctx.globalCompositeOperation = "source-over";
      const shadow = RenderDom.ctx.createRadialGradient(x, y, radiusPx * 0.06, x, y, radiusPx * 1.34);
      shadow.addColorStop(0, hexToRgba("#000000", 0.92 * alpha));
      shadow.addColorStop(0.36, hexToRgba("#020617", 0.82 * alpha));
      shadow.addColorStop(0.7, hexToRgba("#064e3b", 0.28 * alpha));
      shadow.addColorStop(1, hexToRgba("#000000", 0));
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y, radiusPx * 1.28, 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = shadow;
      RenderDom.ctx.fill();

      for (let layer = 0; layer < 8; layer += 1) {
        RenderDom.ctx.beginPath();
        for (let step = 0; step < 70; step += 1) {
          const t = step / 69;
          const spin = progress * Math.PI * (5.6 + layer * 0.18) + layer * 0.74 + t * Math.PI * 5.4;
          const width = radiusPx * (0.1 + t * 0.7) * (1 - layer * 0.045);
          const px = x + Math.cos(spin) * width;
          const py = y + radiusPx * (0.72 - t * 1.46) + Math.sin(spin) * radiusPx * 0.12;
          if (step === 0) RenderDom.ctx.moveTo(px, py);
          else RenderDom.ctx.lineTo(px, py);
        }
        RenderDom.ctx.strokeStyle = hexToRgba(layer % 3 === 0 ? "#000000" : layer % 3 === 1 ? "#7f1d1d" : "#064e3b", alpha * fade * (0.78 - layer * 0.055));
        RenderDom.ctx.lineWidth = Math.max(2, RenderState.cellSize * (0.16 - layer * 0.011));
        RenderDom.ctx.lineCap = "round";
        RenderDom.ctx.stroke();
      }

      RenderDom.ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 46; i += 1) {
        const angle = progress * Math.PI * (1.5 + (i % 3) * 0.28) + i * Math.PI * 2 / 46;
        const distance = radiusPx * (0.18 + ((i * 7) % 13) * 0.055 + progress * 0.14);
        const puff = RenderState.cellSize * (0.09 + (i % 5) * 0.026);
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(
          x + Math.cos(angle) * distance,
          y + Math.sin(angle) * distance * 0.66 - radiusPx * (0.08 + (i % 4) * 0.025),
          puff * 1.3,
          puff * 0.72,
          angle,
          0,
          Math.PI * 2
        );
        RenderDom.ctx.fillStyle = hexToRgba(i % 3 === 0 ? "#7f1d1d" : i % 3 === 1 ? "#064e3b" : "#111827", alpha * fade * (0.44 + (i % 4) * 0.04));
        RenderDom.ctx.fill();
      }
      for (let ring = 0; ring < 4; ring += 1) {
        RenderDom.ctx.beginPath();
        RenderDom.ctx.ellipse(
          x,
          y + radiusPx * 0.18,
          radiusPx * (0.42 + ring * 0.18 + progress * 0.1),
          radiusPx * (0.18 + ring * 0.07),
          -progress * Math.PI * 1.2 + ring * 0.24,
          0,
          Math.PI * 2
        );
        RenderDom.ctx.strokeStyle = hexToRgba(ring % 2 ? "#7f1d1d" : "#064e3b", alpha * fade * (0.52 - ring * 0.08));
        RenderDom.ctx.lineWidth = Math.max(1.4, RenderState.cellSize * (0.072 - ring * 0.008));
        RenderDom.ctx.stroke();
      }
      RenderDom.ctx.globalCompositeOperation = "source-over";
      RenderDom.ctx.beginPath();
      RenderDom.ctx.arc(x, y - radiusPx * 0.08, radiusPx * (0.22 + waveValue(progress, 0.18) * 0.06), 0, Math.PI * 2);
      RenderDom.ctx.fillStyle = hexToRgba("#000000", 0.78 * alpha);
      RenderDom.ctx.fill();
      RenderDom.ctx.strokeStyle = hexToRgba(element.glow, 0.58 * alpha);
      RenderDom.ctx.lineWidth = Math.max(1.6, RenderState.cellSize * 0.05);
      RenderDom.ctx.stroke();
      RenderDom.ctx.restore();
    }


export {
  QUETZAL_BLOOM_VARIANTS,
  drawBuddhaPalmSeal,
  drawBugSwarm,
  drawClawArc,
  drawDarkGuKingTornado,
  drawDragonBigBurst,
  drawDragonSpiritRadiance,
  drawDustCloud,
  drawEnergyBeamBurst,
  drawFeatherShape,
  drawFlyingFist,
  drawFrostFreezeBurst,
  drawFrostMagicCircle,
  drawFrostShard,
  drawGhostFireBurn,
  drawLightningBetween,
  drawLobsterPalmUltimate,
  drawNuclearBloom,
  drawPoisonVortex,
  drawQuetzalBloomPreview,
  drawQuetzalFlowerPatch,
  drawQuetzalGlowDust,
  drawQuetzalGrassPatch,
  drawQuetzalLeafBlade,
  drawQuetzalMushroomPatch,
  drawQuetzalPetal,
  drawQuetzalTreePatch,
  drawRadiationDust,
  drawRailgunLine,
  drawSandBurial,
  drawSandSpike,
  drawSandTornadoProjectile,
  drawSpellGlyphRing,
  drawSuperBlackHole,
  drawSwampForestBloom,
  drawWhiteGoldMagicCircle,
  quetzalBloomPreviewUntil,
  quetzalBloomVariant
};
