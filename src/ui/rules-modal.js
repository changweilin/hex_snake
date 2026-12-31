import { foodNameWithColor } from "./text-format.js";

export function createRulesModalController({
  rulesDom,
  uiGame,
  uiRegistry,
  foodTypes,
  foodTypeById,
  foodLabels,
  blackFoodType,
  dualFoodName,
  brandLogoPath,
  formatRichText,
  foodIconGroupMarkup,
  moveGuideFor,
  characterStyle,
  getCharacters,
  getDefaultSettings,
  getPortraitVariantMode,
}) {
  function weightedFoodIconMarkup(character) {
    if (character?.specialFood === "black") {
      return foodIconGroupMarkup(
        "black",
        `加權產出${foodNameWithColor(blackFoodType)}`,
      );
    }
    if (character?.food === "balanced") {
      return foodIconGroupMarkup(
        foodTypes.map((type) => type.id),
        `均衡產出四種食物，並可能補出${dualFoodName}`,
      );
    }
    const type = foodTypeById.get(character?.food);
    return foodIconGroupMarkup(
      character?.food,
      `加權產出${type ? foodNameWithColor(type) : character.foodLabel}`,
    );
  }

  function characterFoodLabelForRules(character) {
    if (character?.specialFood === "black")
      return foodNameWithColor(blackFoodType);
    if (character?.food === "balanced")
      return `${foodLabels.balanced}／${dualFoodName}`;
    const type = foodTypeById.get(character?.food);
    return type
      ? foodNameWithColor(type)
      : character?.foodLabel || foodLabels.balanced;
  }

  function buildRulesContent() {
    const characters = getCharacters();
    const defaultSettings = getDefaultSettings();
    const portraitVariantMode = getPortraitVariantMode();
    const characterLegend = characters
      .map((character) => {
        const guide = moveGuideFor(character);
        return `
          <li style="${characterStyle(character)}">
            <span class="rules-character-avatar" aria-hidden="true">
              <img
                src="${uiRegistry.avatarUrl(character, "sm")}"
                srcset="${uiRegistry.avatarSrcset(character)}"
                sizes="58px"
                alt=""
                decoding="async"
                loading="lazy"
                data-character-id="${character.id}"
                data-portrait-variant="${portraitVariantMode}"
              >
            </span>
            <span class="rules-character-body">
              <span class="rules-character-title">
                <b>${character.name}</b>
                <span class="rules-character-role">${formatRichText(characterFoodLabelForRules(character))}專精</span>
              </span>
              <span class="rule-move-line"><b>角色大招：</b>${formatRichText(guide.big)}</span>
              <span class="rule-move-line"><b>實戰重點：</b>${formatRichText(guide.tip)}</span>
              <span class="rule-food-effect"><b>食補效果：</b>${weightedFoodIconMarkup(character)}<span>${formatRichText(character.detail)}</span></span>
            </span>
          </li>
        `;
      })
      .join("");
    rulesDom.rulesContent.innerHTML = `
        <section class="rules-block rules-tutorial-callout" data-open-tutorial role="button" tabindex="0" aria-label="開啟基礎規則教學">
          <h3>基礎規則教學</h3>
          <p>${formatRichText("想先用圖片快速看懂最新的進食策略、移動、資源與招式操作，可以點擊這裡重新開啟教學頁。")}</p>
        </section>
        <section class="rules-block">
          <h3>進階對戰</h3>
          <ul class="rules-list">
            <li><b>按鍵自訂</b>：${formatRichText("小招、大招、暫停、投降與六方向鍵都可在開局設定中修改；若方向鍵與 X / Y 目標鍵相同，X / Y 目標鍵會優先作用。")}</li>
            <li><b>開局設定</b>：${formatRichText(`一般對戰使用預設蛇長 ${defaultSettings.initialLength}、速度 ${defaultSettings.initialSpeed}x；開局前可選擇角色、電腦難度與自動對戰。`)}</li>
          </ul>
        </section>
        <section class="rules-block">
          <h3>角色大招</h3>
          <ul class="rules-character-list">
            ${characterLegend}
          </ul>
        </section>
        <section class="rules-block rules-about-me" aria-labelledby="rulesAboutTitle">
          <div class="rules-about-heading">
            <img class="rules-about-logo" src="${brandLogoPath}" alt="" decoding="async" loading="lazy">
            <div class="rules-about-copy">
              <h3 id="rulesAboutTitle">About Me</h3>
              <strong class="rules-about-name">Chang Wei Lin</strong>
            </div>
          </div>
          <p class="rules-about-line">我愛星空至深，無懼黑夜。</p>
          <blockquote class="rules-about-quote">
            <p>We have loved the stars too fondly to fear the dark.</p>
            <cite>— &lt;The Old Astronomer&gt; Sarah Williams</cite>
          </blockquote>
          <div class="rules-about-links" aria-label="About Me links">
            <a class="rules-about-link" href="https://github.com/changweilin" target="_blank" rel="noopener noreferrer" aria-label="Chang Wei Lin GitHub">
              <span class="rules-about-icon" aria-hidden="true">GH</span>
              <span>GitHub</span>
            </a>
            <a class="rules-about-link" href="https://www.linkedin.com/in/wei-lin-chang-ba38049a/" target="_blank" rel="noopener noreferrer" aria-label="Chang Wei Lin LinkedIn">
              <span class="rules-about-icon" aria-hidden="true">in</span>
              <span>LinkedIn</span>
            </a>
            <a class="rules-about-link" href="https://changweilin.github.io/demo_link/" target="_blank" rel="noopener noreferrer" aria-label="Chang Wei Lin demo link">
              <span class="rules-about-icon" aria-hidden="true">D</span>
              <span>Demo</span>
            </a>
          </div>
        </section>
      `;
  }

  function openRulesModal() {
    uiGame.setSettingsOpen(false);
    uiGame.setGmOpen(false);
    rulesDom.rulesModal.hidden = false;
    rulesDom.rulesButton.setAttribute("aria-expanded", "true");
    rulesDom.rulesCloseButton.focus();
  }

  function closeRulesModal() {
    rulesDom.rulesModal.hidden = true;
    rulesDom.rulesButton.setAttribute("aria-expanded", "false");
    rulesDom.rulesButton.focus();
  }

  return {
    weightedFoodIconMarkup,
    characterFoodLabelForRules,
    buildRulesContent,
    openRulesModal,
    closeRulesModal,
  };
}
