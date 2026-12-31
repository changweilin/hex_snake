import {
  foodNameWithColor,
  foodTermMarkup,
  formatRulePercent,
  formatRuleSeconds,
  formatTime,
} from "./text-format.js";

const TUTORIAL_SEEN_KEY = "hexSnakeTutorialSeen";

export function createTutorialController({
  uiDom,
  uiControls,
  uiGame,
  uiRender,
  uiStorage,
  uiGameState,
  rulesModal,
  foodTypes,
  blackFoodType,
  dualFoodName,
  formatRichText,
  foodIconGroupMarkup,
  foodEffectDescription,
  getBalanceValues,
  getKeybinds,
  getDefaultSettings,
  getInitialStock,
  attackFoodCost,
  foodHealAmount,
  blastRadius,
  closeRulesModal,
  setCharacterStageOverlayMode,
  renderIntroPortraits,
}) {
  let tutorialSlides = [];
  let tutorialStepIndex = 0;
  let tutorialMoveCue = null;

  function buildTutorialSlides() {
    const keybinds = getKeybinds();
    const balance = getBalanceValues();
    const directionKeyText = keybinds.directions
      .map(uiControls.keyLabel)
      .join("/");
    const smallKey = uiControls.keyLabel(keybinds.smallAttack);
    const bigKey = uiControls.keyLabel(keybinds.bigAttack);
    const bigFoodCost = attackFoodCost("big");
    return [
      {
        title: "六角移動",
        visual: "move",
        tag: "移動 + 虛擬搖桿區",
        lead: `目標是在 ${formatTime(balance.maxMatchMs)} 內施展招式，把敵方 <strong>HP 歸零</strong>。`,
        sections: [
          {
            title: "移動方式",
            text: `用<strong>虛擬搖桿區</strong>或 <strong>${directionKeyText}</strong> 選六角方向；蒐集食物，逐步累積出招資源。`,
          },
          {
            title: "進食策略",
            text: `食物以簡稱搭配棋盤顏色標示；先看資源圖表判斷缺哪種庫存、能量或炸彈。HP 上限為（蛇長 + 1）× ${balance.hpPerSnakeUnit}；吃到食物會增加 1 段蛇身並回復 ${foodHealAmount()} 點 HP；${dualFoodName}會補棋盤上顯示的兩種庫存。食物庫存與炸彈決定能不能放招式；兩邊都要顧。`,
          },
          {
            title: "控制效果",
            text: `攻擊命中身體時有 ${formatRulePercent(balance.bodyHitStunChance)} 基礎機率暈眩，命中頭部時有 ${formatRulePercent(balance.headHitStunChance)} 基礎機率暈眩，碳水（藍色）庫存會提高暈眩率；暈眩與麻痺會讓對手短時間無法順利走位，並中斷尚未命中的招式。`,
          },
          {
            title: "撞擊懲罰",
            text: `撞到另一方會停止 ${formatRuleSeconds(balance.collisionStunMs)}，再減速 ${formatRuleSeconds(balance.collisionSlowMs)}；撞到自己懲罰加倍，累積停止時間超過 ${formatRuleSeconds(balance.maxCollisionParalysisMs)} 會落敗。`,
          },
        ],
      },
      {
        title: "資源總覽",
        visual: "resources",
        hideCopy: true,
        tag: "資源圖表 + 食物效果",
        lead: "四種自然食物與特殊食物的效果列在這裡；庫存上限已併在食物效果區塊最後面。",
        points: [
          "蛋白拉大爆炸半徑、脂肪增加傷害、纖維提高移動並縮短冷卻、碳水加快施展並提高暈眩。",
          `能量滿 ${balance.attackNeedTotal} 點轉成炸彈，炸彈最多 ${balance.maxAmmo} 枚，是招式的主要消耗。`,
        ],
      },
      {
        title: "招式操作",
        visual: "small",
        tag: "技能按鍵區",
        lead: "小招適合快速出手，大招適合抓準時機收尾。",
        sections: [
          {
            title: "小招操作",
            text: `按<strong>${smallKey}</strong> 或<strong>小招</strong>按鈕施放；短按棋盤也可施展小招。`,
            cost: `成本：目前最高的食物庫存 ${balance.smallAttackFoodCost} 點，並消耗 ${balance.smallAttackBombCost} 枚炸彈。`,
          },
          {
            title: "大招操作",
            text: `按<strong>${bigKey}</strong> 或<strong>大招</strong>按鈕施放；長按或拖曳棋盤也可施展大招。`,
            cost: `成本：${balance.bigAttackBombCost} 枚炸彈，且蛋白、脂肪、纖維、碳水四種庫存各 ${bigFoodCost} 點。`,
          },
          {
            title: "瞄準細節",
            text: "<strong>X</strong> 控制小招目標，<strong>Y</strong> 控制大招目標，可在敵方頭部、敵方中心、離敵方最近的食物之間循環；方向型大招會改為切換施放方向，或朝拖曳方向施展。",
          },
        ],
      },
    ];
  }

  function refreshTutorialSlides() {
    tutorialSlides = buildTutorialSlides();
    tutorialStepIndex = Math.max(
      0,
      Math.min(tutorialSlides.length - 1, tutorialStepIndex),
    );
  }

  function tutorialCaptureCrop(type) {
    const width = uiDom.canvas.width || 1;
    const height = uiDom.canvas.height || 1;
    const shortSide = Math.min(width, height);
    if (type === "move") {
      return {
        x: Math.max(0, width * 0.5 - shortSide * 0.34),
        y: Math.max(0, height * 0.5 - shortSide * 0.34),
        w: Math.min(width, shortSide * 0.68),
        h: Math.min(height, shortSide * 0.68),
      };
    }
    if (type === "food") {
      return {
        x: Math.max(0, width * 0.5 - shortSide * 0.43),
        y: Math.max(0, height * 0.5 - shortSide * 0.36),
        w: Math.min(width, shortSide * 0.86),
        h: Math.min(height, shortSide * 0.62),
      };
    }
    return {
      x: Math.max(0, width * 0.5 - shortSide * 0.38),
      y: Math.max(0, height * 0.5 - shortSide * 0.38),
      w: Math.min(width, shortSide * 0.76),
      h: Math.min(height, shortSide * 0.76),
    };
  }

  function tutorialMoveFoodCell() {
    const head = uiGameState.snake?.[0] || { q: 0, r: 0 };
    return uiGame.nextWrappedCell(uiGame.nextWrappedCell(head, 1), 1);
  }

  function tutorialCaptureUrl(type) {
    if (!uiDom.canvas.width || !uiDom.canvas.height) return "";
    const now = performance.now();
    const balance = getBalanceValues();
    const defaultSettings = getDefaultSettings();
    const initialStock = getInitialStock();
    const originalBlasts = uiGameState.blasts;
    const originalFoods = uiGameState.foods;
    const originalComputerSnake = uiGameState.computerSnake;
    const originalLastVisibleComputerSnake =
      uiGameState.lastVisibleComputerSnake;
    const originalComputerDir = uiGameState.computerDir;
    const originalPlayerSnake = uiGameState.snake;
    const originalLastVisiblePlayerSnake = uiGameState.lastVisiblePlayerSnake;
    const originalDir = uiGameState.dir;
    try {
      if (type === "move" && uiGameState.snake?.[0]) {
        uiGameState.dir = 1;
        uiGameState.snake = uiGame.createStartingSnake(
          { q: 0, r: 0 },
          uiGameState.dir,
          Math.max(3, defaultSettings.initialLength),
        );
        uiGameState.lastVisiblePlayerSnake = uiGameState.snake.map(
          (segment) => ({ ...segment }),
        );
        uiGameState.computerSnake = [];
        uiGameState.lastVisibleComputerSnake = [];
        uiGameState.blasts = [];
        const targetFood = tutorialMoveFoodCell();
        tutorialMoveCue = {
          head: { ...uiGameState.snake[0] },
          food: { ...targetFood },
        };
        uiGameState.foods = [
          { q: targetFood.q, r: targetFood.r, types: ["fiber"] },
        ];
      } else {
        tutorialMoveCue = null;
      }
      if (type === "small" && uiGameState.computerSnake?.[0]) {
        const hitHead = { q: 0, r: 0 };
        uiGameState.computerDir = 2;
        uiGameState.computerSnake = uiGame.createStartingSnake(
          hitHead,
          uiGameState.computerDir,
          Math.max(4, defaultSettings.initialLength + 1),
        );
        uiGameState.lastVisibleComputerSnake = uiGameState.computerSnake.map(
          (segment) => ({ ...segment }),
        );
        uiGameState.snake = uiGame.createStartingSnake(
          { q: -2, r: 1 },
          1,
          Math.max(3, defaultSettings.initialLength),
        );
        uiGameState.lastVisiblePlayerSnake = uiGameState.snake.map(
          (segment) => ({ ...segment }),
        );
        uiGameState.foods = [];
        uiGameState.blasts = [
          ...uiGameState.blasts,
          {
            kind: "circle",
            target: {
              q: uiGameState.computerSnake[0].q,
              r: uiGameState.computerSnake[0].r,
            },
            owner: "player",
            radius: Math.max(
              3.1,
              blastRadius(uiGameState.playerStock || initialStock) + 1.1,
            ),
            visualType: uiGame.attackVisualType("player", "small"),
            startedAt: now - balance.blastDurationMs * 0.02,
            endAt: now + balance.blastDurationMs * 0.98,
          },
        ];
      }
      uiRender.draw();
      const crop = tutorialCaptureCrop(type);
      const out = document.createElement("canvas");
      const targetWidth = Math.max(1, Math.round(crop.w));
      const targetHeight = Math.max(1, Math.round(crop.h));
      out.width = targetWidth;
      out.height = targetHeight;
      const outCtx = out.getContext("2d");
      outCtx.imageSmoothingEnabled = true;
      outCtx.imageSmoothingQuality = "high";
      outCtx.fillStyle = "#111720";
      outCtx.fillRect(0, 0, targetWidth, targetHeight);
      outCtx.drawImage(
        uiDom.canvas,
        crop.x,
        crop.y,
        crop.w,
        crop.h,
        0,
        0,
        targetWidth,
        targetHeight,
      );
      if (type === "small") {
        const hitPoint = uiGame.axialToPixel({ q: 0, r: 0 });
        const x = hitPoint.x - crop.x;
        const y = hitPoint.y - crop.y;
        const cellSize = uiGameState.cellSize;
        const radiusPx = cellSize * 3.35;
        outCtx.save();
        outCtx.globalCompositeOperation = "screen";
        const gradient = outCtx.createRadialGradient(
          x,
          y,
          cellSize * 0.35,
          x,
          y,
          radiusPx,
        );
        gradient.addColorStop(0, "rgba(255,255,255,0.95)");
        gradient.addColorStop(0.24, "rgba(251,191,36,0.82)");
        gradient.addColorStop(0.58, "rgba(249,115,22,0.44)");
        gradient.addColorStop(1, "rgba(249,115,22,0)");
        outCtx.fillStyle = gradient;
        outCtx.beginPath();
        outCtx.arc(x, y, radiusPx, 0, Math.PI * 2);
        outCtx.fill();
        outCtx.globalCompositeOperation = "source-over";
        outCtx.strokeStyle = "rgba(255,255,255,0.9)";
        outCtx.lineWidth = Math.max(3, cellSize * 0.08);
        [0.54, 0.78, 1].forEach((scale) => {
          outCtx.beginPath();
          outCtx.arc(x, y, radiusPx * scale, 0, Math.PI * 2);
          outCtx.stroke();
        });
        outCtx.strokeStyle = "rgba(251,191,36,0.95)";
        outCtx.lineWidth = Math.max(2, cellSize * 0.06);
        for (let i = 0; i < 12; i += 1) {
          const angle = (i * Math.PI * 2) / 12;
          outCtx.beginPath();
          outCtx.moveTo(
            x + Math.cos(angle) * radiusPx * 0.35,
            y + Math.sin(angle) * radiusPx * 0.35,
          );
          outCtx.lineTo(
            x + Math.cos(angle) * radiusPx * 1.12,
            y + Math.sin(angle) * radiusPx * 1.12,
          );
          outCtx.stroke();
        }
        outCtx.restore();
      }
      return out.toDataURL("image/png");
    } catch (error) {
      console.warn(`Tutorial capture failed: ${error.message}`);
      return "";
    } finally {
      uiGameState.blasts = originalBlasts;
      uiGameState.foods = originalFoods;
      uiGameState.computerSnake = originalComputerSnake;
      uiGameState.lastVisibleComputerSnake = originalLastVisibleComputerSnake;
      uiGameState.computerDir = originalComputerDir;
      uiGameState.snake = originalPlayerSnake;
      uiGameState.lastVisiblePlayerSnake = originalLastVisiblePlayerSnake;
      uiGameState.dir = originalDir;
    }
  }

  function sanitizedTutorialClone(selector) {
    const source = document.querySelector(selector);
    if (!source) return "";
    const clone = source.cloneNode(true);
    clone.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
    clone.removeAttribute("id");
    clone
      .querySelectorAll("button, input, select, textarea")
      .forEach((node) => {
        node.setAttribute("tabindex", "-1");
        node.setAttribute("aria-hidden", "true");
      });
    return clone.outerHTML;
  }

  function tutorialSnapshotMarkup(type) {
    if (type === "move") {
      return `
          <div class="tutorial-ui-snapshot is-joystick" aria-label="虛擬搖桿區截圖">
            <div class="tutorial-snapshot-label"><strong>虛擬搖桿區</strong><span>W/E/D/X/Z/A 六方向</span></div>
            <div class="tutorial-snapshot-frame">${sanitizedTutorialClone("#joyZone")}</div>
          </div>
        `;
    }
    if (type === "resources") {
      return `
          <div class="tutorial-ui-snapshot is-resources" aria-label="資源圖表截圖">
            <div class="tutorial-snapshot-label"><strong>資源圖表</strong><span>庫存、能量、炸彈</span></div>
            <div class="tutorial-snapshot-frame">${sanitizedTutorialClone("#resourceBoard")}</div>
          </div>
        `;
    }
    return `
        <div class="tutorial-ui-snapshot is-skills" aria-label="技能按鍵區截圖">
          <div class="tutorial-snapshot-label"><strong>技能按鍵區</strong><span>X / Y 選目標，小招 / 大招施放</span></div>
          <div class="tutorial-snapshot-frame">${sanitizedTutorialClone(".attack-actions")}</div>
        </div>
      `;
  }

  function tutorialFoodDetailListMarkup() {
    const balance = getBalanceValues();
    const naturalFoodItems = foodTypes
      .map(
        (type) => `
            <li>
              ${foodIconGroupMarkup(type.id, `自然產出${foodNameWithColor(type)}`)}
              <span>${foodTermMarkup(type.id, foodNameWithColor(type))}：${formatRichText(foodEffectDescription(type))}</span>
            </li>
          `,
      )
      .join("");
    return `
          <ul class="tutorial-food-detail-list" aria-label="食物效果細節">
            ${naturalFoodItems}
            <li>
              ${foodIconGroupMarkup(
                foodTypes.map((type) => type.id),
                dualFoodName,
              )}
              <span>${foodTermMarkup("dual", dualFoodName)}：${formatRichText(`補棋盤上顯示的兩種庫存各 ${balance.dualColorStockGain} 點，並獲得 ${balance.foodEnergy} 點能量。`)}</span>
            </li>
            <li>
              ${foodIconGroupMarkup("black", foodNameWithColor(blackFoodType))}
              <span>${foodTermMarkup("black", foodNameWithColor(blackFoodType))}：${formatRichText(`${foodEffectDescription(blackFoodType)}不會自然產出。`)}</span>
            </li>
          </ul>
        `;
  }

  function tutorialResourceGuideMarkup() {
    const balance = getBalanceValues();
    return `
        <div class="tutorial-resource-guide" aria-label="資源說明">
          <div class="tutorial-resource-guide-panel is-food-detail-panel">
            <strong>食物效果</strong>
            ${tutorialFoodDetailListMarkup()}
            <span class="tutorial-food-stock-limit">${formatRichText(`單一食物補同名庫存 ${balance.singleColorStockGain} 點；每種食物庫存最多 ${balance.maxFoodStock} 點。`)}</span>
          </div>
          <div class="tutorial-resource-guide-panel">
            <strong>能量與炸彈</strong>
            <span>${formatRichText(`吃食物會累積能量；能量滿 ${balance.attackNeedTotal} 點轉成炸彈，炸彈最多 ${balance.maxAmmo} 枚。能量與炸彈都滿時，施放消耗炸彈的招式會立刻把滿能量轉為 1 枚炸彈。`)}</span>
          </div>
        </div>
      `;
  }

  function tutorialVisualMarkup(slide) {
    if (slide.visual === "resources") {
      return `
          <figure class="tutorial-visual is-resource-guide" aria-label="${slide.title}資源說明">
            ${tutorialSnapshotMarkup(slide.visual)}
            ${tutorialResourceGuideMarkup()}
          </figure>
        `;
    }
    const captureUrl = tutorialCaptureUrl(slide.visual);
    const snapshot = tutorialSnapshotMarkup(slide.visual);
    const capture = `
        <div class="tutorial-capture-stage">
          ${captureUrl ? `<img src="${captureUrl}" alt="">` : ""}
        </div>
      `;
    return `
        <figure class="tutorial-visual is-capture is-${slide.visual}" aria-label="${slide.title}高清遊戲畫面裁切">
          ${slide.visual === "move" ? `${snapshot}${capture}` : `${capture}${snapshot}`}
        </figure>
      `;
  }

  function renderTutorialSlide() {
    refreshTutorialSlides();
    const slide = tutorialSlides[tutorialStepIndex] || tutorialSlides[0];
    uiDom.winnerPortrait.hidden = false;
    uiDom.winnerPortrait.innerHTML = `
        <div class="tutorial-card" role="group" tabindex="0" aria-label="新手教學 ${tutorialStepIndex + 1} / ${tutorialSlides.length}">
            <div class="tutorial-progress">${tutorialSlides.map((_, index) => `<span class="${index === tutorialStepIndex ? "is-active" : ""}"></span>`).join("")}</div>
          ${tutorialVisualMarkup(slide)}
          ${
            slide.hideCopy
              ? ""
              : `<div class="tutorial-copy">
            <strong class="tutorial-title">${formatRichText(slide.title)}</strong>
            <p class="tutorial-lead">${formatRichText(slide.lead)}</p>
            ${
              slide.sections
                ? `
              ${slide.sections
                .map(
                  (section) => `
                <p class="tutorial-line">
                  <b>${formatRichText(section.title)}</b>
                  <span>${formatRichText(section.text)}</span>
                  ${section.cost ? `<small>${formatRichText(section.cost)}</small>` : ""}
                </p>
              `,
                )
                .join("")}
            `
                : `
              ${slide.points.map((point) => `<p class="tutorial-line"><span>${formatRichText(point)}</span></p>`).join("")}
              ${slide.note ? `<p class="tutorial-line tutorial-note"><span>${formatRichText(slide.note)}</span></p>` : ""}
            `
            }
          </div>`
          }
          <div class="tutorial-actions">
            <button class="secondary" type="button" data-tutorial-action="skip">略過</button>
            <button class="secondary" type="button" data-tutorial-action="prev" ${tutorialStepIndex === 0 ? "disabled" : ""}>上一頁</button>
            <button type="button" data-tutorial-action="${tutorialStepIndex === tutorialSlides.length - 1 ? "done" : "next"}">${tutorialStepIndex === tutorialSlides.length - 1 ? "完成" : "下一頁"}</button>
          </div>
        </div>
      `;
    uiDom.winnerPortrait.querySelector(".tutorial-card")?.focus();
  }

  function setTutorialChrome() {
    uiDom.overlay.classList.remove("intro-details");
    uiDom.overlay.classList.remove("is-session-modal");
    uiDom.overlay.classList.add("tutorial-open");
    uiDom.overlayTitle.hidden = true;
    uiDom.overlayText.hidden = true;
    uiDom.startButton.hidden = true;
    uiDom.computerBattleButton.hidden = true;
    if (uiDom.dailyChallengeButton) uiDom.dailyChallengeButton.hidden = true;
    uiDom.replayArchiveButton.hidden = true;
    uiDom.introCloseButton.hidden = true;
  }

  function showTutorial(startIndex = 0) {
    if (!rulesModal.hidden) closeRulesModal();
    refreshTutorialSlides();
    tutorialStepIndex = Math.max(
      0,
      Math.min(tutorialSlides.length - 1, startIndex),
    );
    setTutorialChrome();
    uiDom.overlay.classList.add("show");
    uiDom.characterStage.hidden = true;
    setCharacterStageOverlayMode(false);
    renderTutorialSlide();
  }

  function finishTutorial(markSeen = true) {
    if (markSeen) uiStorage.set(TUTORIAL_SEEN_KEY, "1");
    uiDom.overlay.classList.remove("tutorial-open");
    renderIntroPortraits(false);
    uiDom.overlay.classList.add("show");
  }

  function shouldShowTutorial() {
    return uiStorage.get(TUTORIAL_SEEN_KEY) !== "1";
  }

  function isTutorialOpen() {
    return (
      uiDom.overlay.classList.contains("show") &&
      uiDom.overlay.classList.contains("tutorial-open")
    );
  }

  function moveTutorial(delta) {
    const nextIndex = Math.max(
      0,
      Math.min(tutorialSlides.length - 1, tutorialStepIndex + delta),
    );
    if (nextIndex === tutorialStepIndex) return false;
    tutorialStepIndex = nextIndex;
    renderTutorialSlide();
    return true;
  }

  refreshTutorialSlides();

  return {
    buildTutorialSlides,
    refreshTutorialSlides,
    renderTutorialSlide,
    showTutorial,
    finishTutorial,
    shouldShowTutorial,
    isTutorialOpen,
    moveTutorial,
  };
}
