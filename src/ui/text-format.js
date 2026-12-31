const INLINE_KEYWORD_TERMS = [
  "HP 歸零",
  "虛擬搖桿區",
  "資源圖表",
  "食物庫存",
  "能量與炸彈",
  "角色大招",
  "實戰重點",
  "食補效果",
  "按鍵自訂",
  "開局設定",
  "六方向鍵",
  "鍵盤Q",
  "鍵盤R",
  "短按",
  "長按",
  "拖曳",
  "庫存",
  "能量",
  "炸彈",
  "暈眩",
  "小招",
  "大招",
  "落敗",
].sort((a, b) => b.length - a.length);

export function foodNameWithColor(type) {
  return type?.colorName
    ? `${type.name}（${type.colorName}）`
    : type?.name || "";
}

export function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function foodTermMarkup(typeId, label) {
  return `<strong class="inline-food-term is-${typeId}">${label}</strong>`;
}

export function keywordMarkup(label) {
  return `<strong class="inline-keyword">${label}</strong>`;
}

export function formatRuleNumber(value, fractionDigits = 1) {
  if (!Number.isFinite(value)) return "0";
  const rounded = Number(value.toFixed(fractionDigits));
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

export function formatRulePercent(value) {
  return `${Math.round(value * 100)}%`;
}

export function formatRuleSeconds(ms) {
  return `${formatRuleNumber(ms / 1000)} 秒`;
}

export function formatTime(ms) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function createRichTextFormatter({ foodTypes, blackFoodType, dualFoodName }) {
  const inlineFoodTerms = [
    ["dual", dualFoodName],
    ["black", foodNameWithColor(blackFoodType)],
    ["black", blackFoodType.name],
    ...foodTypes.flatMap((type) => [
      [type.id, foodNameWithColor(type)],
      [type.id, type.name],
    ]),
  ].sort((a, b) => b[1].length - a[1].length);

  const inlineTermPattern = new RegExp(
    [...inlineFoodTerms.map(([, label]) => label), ...INLINE_KEYWORD_TERMS]
      .map(escapeRegExp)
      .join("|"),
    "g",
  );
  const inlineFoodTermByLabel = new Map(
    inlineFoodTerms.map(([id, label]) => [label, id]),
  );
  const inlineKeywordSet = new Set(INLINE_KEYWORD_TERMS);

  function compactFoodTerms(text = "") {
    return text
      .replace(/蟠桃(?!\()/g, dualFoodName)
      .replace(/蛋白質/g, "蛋白")
      .replace(/纖維素/g, "纖維");
  }

  function formatInlineText(text = "") {
    if (!text) return "";
    return compactFoodTerms(text).replace(inlineTermPattern, (match) => {
      const foodId = inlineFoodTermByLabel.get(match);
      if (foodId) return foodTermMarkup(foodId, match);
      if (inlineKeywordSet.has(match)) return keywordMarkup(match);
      return match;
    });
  }

  function formatRichText(markup = "") {
    const parts = compactFoodTerms(markup).split(/(<[^>]+>)/g);
    let emphasizedDepth = 0;
    return parts
      .map((part) => {
        if (!part) return "";
        if (part.startsWith("<")) {
          const tag = part.match(/^<\/?\s*([a-z0-9-]+)/i)?.[1]?.toLowerCase();
          const isClosing = /^<\//.test(part);
          if (tag === "strong" || tag === "b") {
            emphasizedDepth += isClosing ? -1 : 1;
            emphasizedDepth = Math.max(0, emphasizedDepth);
          }
          return part;
        }
        return emphasizedDepth > 0 ? part : formatInlineText(part);
      })
      .join("");
  }

  return {
    compactFoodTerms,
    formatInlineText,
    formatRichText,
  };
}
