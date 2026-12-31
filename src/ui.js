import {
  createRichTextFormatter,
  foodNameWithColor,
  foodTermMarkup,
  formatRuleNumber,
  formatRulePercent,
  formatRuleSeconds,
  formatTime,
  keywordMarkup,
} from "./ui/text-format.js";
import {
  createLogoTransitionController,
  logoTransitionClassNames,
} from "./ui/logo-transition.js";
import {
  createCombatHudController,
  resultLineForCharacter,
  statusCalloutText,
} from "./ui/combat-hud.js";
import {
  createPortraitsController,
  normalizeNetworkIntroState,
} from "./ui/portraits.js";
import {
  createResultShareController,
  resultShareText,
} from "./ui/result-share.js";
import { createRulesModalController } from "./ui/rules-modal.js";
import { createTutorialController } from "./ui/tutorial.js";

let minGridSize = 6;
const UiRuntime = HexSnakeRuntime;
const UiRootState = HexSnakeState;
const UiRegistry = HexSnakeUI;
const UiControls = HexSnakeControls;
const UiRules = globalThis.HexSnakeRules;
const UiDom = HexSnakeDOM;
const UiAudio = UiRegistry.audio;
const UiGame = UiRegistry.uiGame;
const UiReplay = UiRegistry.replay;
const UiRender = HexSnakeRender;
const UiStorage = UiRuntime.storage;
const UiConfig = UiRootState.config;
const UiGameState = UiRootState.game;
const UiPresentationState = UiRootState.ui;
let maxGridSize = 12;
let minFoodCount = 1;
let maxFoodCount = 4;
let minInitialSpeed = 0.5;
let maxInitialSpeed = 3;
let minInitialLength = 1;
let maxInitialLength = 12;
let attackNeedTotal = 6;
let maxAmmo = 3;
const autoBattleSpeeds = [4, 2, 1.5, 1, 0.75, 0.5, 0.25];
const brandLogoPath = "assets/logos/white-dragon-logo.png";
const logoTransitionDurationMs = 3000;
const logoTransitionMessageDurationMs = 2000;
const logoTransitionPieceMs = 520;
let smallAttackFoodCost = 2;
let smallAttackBombCost = 1;
let bigAttackBombCost = 2;
let smallAttackDamageMultiplier = 1;
let bigAttackDamageMultiplier = 1;
let baseAttackDelayMs = 2000;
let baseAttackCooldownMs = 2400;
let baseStepMs = 460;
let blastDurationMs = 520;
let baseBlastHexRadius = 2;
let proteinRangeBonusPerPoint = 0.05;
let maxAttackSpeedBonus = 1;
let maxMoveBonus = 0.8;
let maxDamageBonus = 2;
let attackSpeedBonusPerPoint = 0.05;
let moveBonusPerPoint = 0.04;
let damageBonusPerPoint = 0.1;
let maxFoodStock = 20;
let foodEnergy = 2;
let blackFoodEnergy = 3;
let singleColorStockGain = 2;
let dualColorStockGain = 1;
let preferredFoodWeight = 0.4;
let otherFoodWeight = 0.2;
let balancedDualChance = 0.5;
let blackSpecialChance = 1 / 3;
let favoriteFoodBonusChance = 0.5;
let balancedFoodBonusChance = 0.2;
let blackFoodBonusChance = 1 / 3;
let blackFoodDoubleBonusChance = 1 / 15;
let collisionStunMs = 2000;
let collisionSlowMs = 1000;
let attackStunMs = 500;
let attackSlowMs = 500;
let baseAttackStunChance = 0.3;
let attackStunChanceBonusPerPoint = 0.01;
let maxAttackStunChanceBonus = 0.2;
let bodyHitStunChance = 0.15;
let bodyHitStunChanceBonusPerPoint = 0.01;
let bodyHitMaxStunChanceBonus = 0.2;
let headHitStunChance = 0.3;
let headHitStunChanceBonusPerPoint = 0.02;
let headHitMaxStunChanceBonus = 0.4;
let attackUltimateBalance = {};
let maxCollisionParalysisMs = 8000;
let rangeDamageFalloffEnabled = false;
let targetMaxHex = 6;
let maxMatchMs = 240000;
let hpPerSnakeUnit = 10;
let gameOverRestartDelayMs = 700;
const gameOverContinuousVisualMaxWaitMs = 1000;
let smallAttackDelayScale = 0.31;
let smallAttackCooldownScale = 0.29;
let sandwormRevealBeforeImpactMs = 200;
const sandwormUndergroundWindowMs = 500;
let defaultSettings = {
  gridSize: 10,
  foodCount: 4,
  computerDifficulty: "medium",
  initialSpeed: 1,
  gmMode: false,
  initialLength: 3,
  initialEnergy: 0,
  initialBombs: 0,
  initialStock: {
    protein: 0,
    fat: 0,
    fiber: 0,
    carb: 0,
  },
  playerCharacterId: "dragon",
  computerCharacterId: "moray",
};
const randomCharacterChoiceId = "__random__";
let gridSize = 10;
let radius = gridSize - 1;
let foodCount = 4;
let computerDifficulty = "medium";
let initialSpeed = 1;
let gmMode = false;
let initialLength = 3;
let initialEnergy = 0;
let initialBombs = 0;
let initialStock = { protein: 0, fat: 0, fiber: 0, carb: 0 };
let gmPresetMode = "real";
let playerCharacterId = "dragon";
let computerCharacterId = "moray";
let playerCharacterChoice = "dragon";
let computerCharacterChoice = "moray";
let pendingDirectionKeybind = null;
function applyBalanceConfig(config) {
  if (!config || typeof config !== "object") return;
  minGridSize = config.limits?.gridSize?.min ?? minGridSize;
  maxGridSize = config.limits?.gridSize?.max ?? maxGridSize;
  minFoodCount = config.limits?.foodCount?.min ?? minFoodCount;
  maxFoodCount = config.limits?.foodCount?.max ?? maxFoodCount;
  minInitialSpeed = config.limits?.initialSpeed?.min ?? minInitialSpeed;
  maxInitialSpeed = config.limits?.initialSpeed?.max ?? maxInitialSpeed;
  minInitialLength = config.limits?.initialLength?.min ?? minInitialLength;
  maxInitialLength = config.limits?.initialLength?.max ?? maxInitialLength;
  attackNeedTotal = config.resources?.attackNeedTotal ?? attackNeedTotal;
  maxAmmo = config.resources?.maxAmmo ?? maxAmmo;
  maxFoodStock = config.resources?.maxFoodStock ?? maxFoodStock;
  maxInitialLength = Math.max(maxInitialLength, maxFoodStock);
  foodEnergy = config.resources?.foodEnergy ?? foodEnergy;
  blackFoodEnergy = config.resources?.blackFoodEnergy ?? blackFoodEnergy;
  singleColorStockGain =
    config.resources?.singleColorStockGain ?? singleColorStockGain;
  dualColorStockGain =
    config.resources?.dualColorStockGain ?? dualColorStockGain;
  favoriteFoodBonusChance =
    config.resources?.favoriteFoodBonusChance ?? favoriteFoodBonusChance;
  balancedFoodBonusChance =
    config.resources?.balancedFoodBonusChance ?? balancedFoodBonusChance;
  blackFoodBonusChance =
    config.resources?.blackFoodBonusChance ?? blackFoodBonusChance;
  blackFoodDoubleBonusChance =
    config.resources?.blackFoodDoubleBonusChance ?? blackFoodDoubleBonusChance;
  baseStepMs = config.movement?.baseStepMs ?? baseStepMs;
  moveBonusPerPoint = config.movement?.moveBonusPerPoint ?? moveBonusPerPoint;
  maxMoveBonus = config.movement?.maxMoveBonus ?? maxMoveBonus;
  targetMaxHex = config.movement?.targetMaxHex ?? targetMaxHex;
  smallAttackFoodCost =
    config.attack?.smallAttackFoodCost ?? smallAttackFoodCost;
  smallAttackBombCost =
    config.attack?.smallAttackBombCost ?? smallAttackBombCost;
  smallAttackDelayScale =
    config.attack?.smallAttackDelayScale ?? smallAttackDelayScale;
  smallAttackCooldownScale =
    config.attack?.smallAttackCooldownScale ?? smallAttackCooldownScale;
  sandwormRevealBeforeImpactMs =
    config.attack?.sandwormRevealBeforeImpactMs ?? sandwormRevealBeforeImpactMs;
  bigAttackBombCost = config.attack?.bigAttackBombCost ?? bigAttackBombCost;
  smallAttackDamageMultiplier =
    config.attack?.smallAttackDamageMultiplier ?? smallAttackDamageMultiplier;
  bigAttackDamageMultiplier =
    config.attack?.bigAttackDamageMultiplier ?? bigAttackDamageMultiplier;
  baseAttackDelayMs = config.attack?.baseAttackDelayMs ?? baseAttackDelayMs;
  baseAttackCooldownMs =
    config.attack?.baseAttackCooldownMs ?? baseAttackCooldownMs;
  baseBlastHexRadius = config.attack?.baseBlastHexRadius ?? baseBlastHexRadius;
  proteinRangeBonusPerPoint =
    config.attack?.proteinRangeBonusPerPoint ?? proteinRangeBonusPerPoint;
  blastDurationMs = config.attack?.blastDurationMs ?? blastDurationMs;
  attackSpeedBonusPerPoint =
    config.attack?.attackSpeedBonusPerPoint ?? attackSpeedBonusPerPoint;
  maxAttackSpeedBonus =
    config.attack?.maxAttackSpeedBonus ?? maxAttackSpeedBonus;
  damageBonusPerPoint =
    config.attack?.damageBonusPerPoint ?? damageBonusPerPoint;
  maxDamageBonus = config.attack?.maxDamageBonus ?? maxDamageBonus;
  baseAttackStunChance =
    config.attack?.baseAttackStunChance ?? baseAttackStunChance;
  attackStunChanceBonusPerPoint =
    config.attack?.attackStunChanceBonusPerPoint ??
    attackStunChanceBonusPerPoint;
  maxAttackStunChanceBonus =
    config.attack?.maxAttackStunChanceBonus ?? maxAttackStunChanceBonus;
  bodyHitStunChance = config.attack?.bodyHitStunChance ?? bodyHitStunChance;
  bodyHitStunChanceBonusPerPoint =
    config.attack?.bodyHitStunChanceBonusPerPoint ??
    bodyHitStunChanceBonusPerPoint;
  bodyHitMaxStunChanceBonus =
    config.attack?.bodyHitMaxStunChanceBonus ?? bodyHitMaxStunChanceBonus;
  headHitStunChance = config.attack?.headHitStunChance ?? headHitStunChance;
  headHitStunChanceBonusPerPoint =
    config.attack?.headHitStunChanceBonusPerPoint ??
    headHitStunChanceBonusPerPoint;
  headHitMaxStunChanceBonus =
    config.attack?.headHitMaxStunChanceBonus ?? headHitMaxStunChanceBonus;
  attackStunMs = config.attack?.attackStunMs ?? attackStunMs;
  attackSlowMs = config.attack?.attackSlowMs ?? attackSlowMs;
  rangeDamageFalloffEnabled =
    config.attack?.rangeDamageFalloffEnabled ?? rangeDamageFalloffEnabled;
  attackUltimateBalance = config.attack?.ultimates || attackUltimateBalance;
  collisionStunMs = config.collision?.collisionStunMs ?? collisionStunMs;
  collisionSlowMs = config.collision?.collisionSlowMs ?? collisionSlowMs;
  maxCollisionParalysisMs =
    config.collision?.maxCollisionParalysisMs ?? maxCollisionParalysisMs;
  hpPerSnakeUnit = config.health?.hpPerSnakeUnit ?? hpPerSnakeUnit;
  preferredFoodWeight = config.foodWeights?.preferred ?? preferredFoodWeight;
  otherFoodWeight = config.foodWeights?.other ?? otherFoodWeight;
  balancedDualChance =
    config.foodWeights?.balancedDualChance ?? balancedDualChance;
  blackSpecialChance =
    config.foodWeights?.blackSpecialChance ?? blackSpecialChance;
  maxMatchMs = config.simulation?.maxMatchMs ?? maxMatchMs;
  defaultSettings = {
    ...defaultSettings,
    ...(config.defaults || {}),
    initialStock: {
      ...defaultSettings.initialStock,
      ...(config.defaults?.initialStock || {}),
    },
  };
  gridSize = defaultSettings.gridSize;
  radius = gridSize - 1;
  foodCount = defaultSettings.foodCount;
  computerDifficulty = defaultSettings.computerDifficulty;
  initialSpeed = defaultSettings.initialSpeed;
  gmMode = defaultSettings.gmMode;
  initialLength = defaultSettings.initialLength;
  initialEnergy = defaultSettings.initialEnergy;
  initialBombs = defaultSettings.initialBombs;
  initialStock = { ...defaultSettings.initialStock };
  playerCharacterId = defaultSettings.playerCharacterId;
  computerCharacterId = defaultSettings.computerCharacterId;
  playerCharacterChoice = playerCharacterId;
  computerCharacterChoice = computerCharacterId;
  UiDom.gridSizeInput.min = minGridSize;
  UiDom.gridSizeInput.max = maxGridSize;
  UiDom.gridSizeInput.value = defaultSettings.gridSize;
  UiDom.foodCountInput.min = minFoodCount;
  UiDom.foodCountInput.max = maxFoodCount;
  UiDom.foodCountInput.value = defaultSettings.foodCount;
  UiDom.initialSpeedInput.min = minInitialSpeed;
  UiDom.initialSpeedInput.max = maxInitialSpeed;
  UiDom.initialSpeedInput.value = defaultSettings.initialSpeed;
  UiDom.initialLengthInput.min = minInitialLength;
  UiDom.initialLengthInput.max = maxInitialLength;
  UiDom.initialLengthInput.value = defaultSettings.initialLength;
  UiDom.initialEnergyInput.max = attackNeedTotal;
  UiDom.initialEnergyInput.value = defaultSettings.initialEnergy;
  UiDom.initialBombsInput.max = maxAmmo;
  UiDom.initialBombsInput.value = defaultSettings.initialBombs;
  UiDom.initialStockInputs.forEach((input) => {
    input.max = maxFoodStock;
    input.value = defaultSettings.initialStock[input.dataset.initialStock] || 0;
  });
  UiDom.computerDifficultyInput.value = defaultSettings.computerDifficulty;
  refreshTutorialSlides();
}

async function loadBalanceConfig() {
  try {
    const response = await fetch("data/balance.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    applyBalanceConfig(await response.json());
  } catch (error) {
    console.warn(`Using built-in balance defaults: ${error.message}`);
  }
}

const directions = [
  { q: 0, r: -1, angle: -90, key: "w", label: "左上" },
  { q: 1, r: -1, angle: -30, key: "e", label: "右上" },
  { q: 1, r: 0, angle: 30, key: "d", label: "右方" },
  { q: 0, r: 1, angle: 90, key: "x", label: "右下" },
  { q: -1, r: 1, angle: 150, key: "z", label: "左下" },
  { q: -1, r: 0, angle: -150, key: "a", label: "左方" },
];
const foodTypes = [
  {
    id: "protein",
    label: "蛋白",
    name: "蛋白",
    colorName: "紅色",
    foodName: "蛋白",
    effect: "提升爆炸半徑，外圈按距離遞減傷害",
    color: "#ef4444",
    line: "#fecaca",
  },
  {
    id: "fat",
    label: "脂肪",
    name: "脂肪",
    colorName: "黃色",
    foodName: "脂肪",
    effect: "提升攻擊傷害倍率",
    color: "#facc15",
    line: "#fef08a",
  },
  {
    id: "fiber",
    label: "纖維",
    name: "纖維",
    colorName: "綠色",
    foodName: "纖維",
    effect: "提升移動速度並縮短招式冷卻",
    color: "#22c55e",
    line: "#bbf7d0",
  },
  {
    id: "carb",
    label: "碳水",
    name: "碳水",
    colorName: "藍色",
    foodName: "碳水",
    effect: "加快攻擊施展速度，並提高命中暈眩機率",
    color: "#3b82f6",
    line: "#bfdbfe",
  },
];
const blackFoodType = {
  id: "black",
  label: "迷幻菇",
  name: "迷幻菇",
  colorName: "黑色",
  foodName: "迷幻菇",
  effect: "特殊食物；吃下後隨機補一種自然食物庫存，並獲得額外能量",
  color: "#050505",
  line: "#e5e7eb",
};
const dualFoodName = "蟠桃(雙色)";
const foodTypeById = new Map(
  [...foodTypes, blackFoodType].map((type) => [type.id, type]),
);
const stockFoodTypeIds = foodTypes.map((type) => type.id);
const foodLabels = {
  balanced: "均衡",
  protein: "蛋白",
  fat: "脂肪",
  fiber: "纖維",
  carb: "碳水",
  black: "迷幻菇",
};

const {
  compactFoodTerms,
  formatInlineText,
  formatRichText,
} = createRichTextFormatter({
  foodTypes,
  blackFoodType,
  dualFoodName,
});

function stockWith(typeId, amount = maxFoodStock) {
  return Object.fromEntries(
    foodTypes.map((type) => [type.id, type.id === typeId ? amount : 0]),
  );
}

function foodEffectDescription(type) {
  if (!type) return "";
  if (type.id === "protein") {
    const maxRadius =
      baseBlastHexRadius *
      (1 + Math.min(1, maxFoodStock * proteinRangeBonusPerPoint));
    return `爆炸半徑由 ${formatRuleNumber(baseBlastHexRadius)} 成長到最多 ${formatRuleNumber(maxRadius)}，外圈按距離遞減傷害。`;
  }
  if (type.id === "fat") {
    const baseDamage = damageMultiplier(stockWith("fat", 0));
    const maxDamage = damageMultiplier(stockWith("fat"));
    return `基礎傷害倍率由 ${formatRuleNumber(baseDamage)} 提升到最多 ${formatRuleNumber(maxDamage)}；小招與大招再套用各自招式倍率。`;
  }
  if (type.id === "fiber") {
    const maxMove = moveMultiplier(stockWith("fiber"));
    const maxCooldown = attackCooldownMultiplier(stockWith("fiber"));
    return `移動速度最多 ${formatRuleNumber(maxMove)}x，招式冷卻最多縮短到約 ${formatRulePercent(1 / maxCooldown)}。`;
  }
  if (type.id === "carb") {
    const maxCast = attackSpeedMultiplier(stockWith("carb"));
    const maxBodyStun = Math.min(
      1,
      bodyHitStunChance +
        Math.min(
          bodyHitMaxStunChanceBonus,
          maxFoodStock * bodyHitStunChanceBonusPerPoint,
        ),
    );
    const maxHeadStun = Math.min(
      1,
      headHitStunChance +
        Math.min(
          headHitMaxStunChanceBonus,
          maxFoodStock * headHitStunChanceBonusPerPoint,
        ),
    );
    return `施展速度最多 ${formatRuleNumber(maxCast)}x；身體命中暈眩率最高 ${formatRulePercent(maxBodyStun)}，頭部命中最高 ${formatRulePercent(maxHeadStun)}。`;
  }
  if (type.id === "black") {
    return `特殊食物；吃下後隨機一種自然食物庫存 +1，並獲得 ${blackFoodEnergy} 點能量。`;
  }
  return type.effect || "";
}

let characters = [];
let characterById = new Map();

function hasCharacterCatalog() {
  return characters.length > 0;
}

function hasCharacterId(characterId) {
  return characterById.has(characterId);
}

function characterForId(characterId) {
  return characterById.get(characterId) || null;
}

function characterList() {
  return characters;
}

function setCharacterCatalog(nextCharacters) {
  characters = Array.isArray(nextCharacters) ? nextCharacters : [];
  characterById = new Map(
    characters.map((character) => [character.id, character]),
  );
}

function characterFallbackId(owner) {
  const character =
    owner === "computer"
      ? characters[Math.min(1, characters.length - 1)]
      : characters[0];
  return character?.id || "";
}

function isRandomCharacterChoiceId(value) {
  return value === randomCharacterChoiceId;
}

function isSelectableCharacterChoiceId(value) {
  return isRandomCharacterChoiceId(value) || hasCharacterId(value);
}

Object.assign(UiRegistry, {
  characterFallbackId,
  characterForId,
  characterList,
  hasCharacterCatalog,
  hasCharacterId,
  isRandomCharacterChoiceId,
  isSelectableCharacterChoiceId,
  randomCharacterChoiceId,
  setCharacterCatalog,
});

const colors = {
  cell: "#2a3445",
  cellAlt: "#303c4d",
  cellLine: "#3a4658",
  head: "#f59e0b",
  body: "#d97706",
  headLine: "#ffedd5",
  bodyLine: "#7c2d12",
  computerHead: "#a78bfa",
  computerBody: "#7c3aed",
  computerHeadLine: "#ede9fe",
  computerBodyLine: "#4c1d95",
  eye: "#10160f",
  target: "#fde68a",
  blast: "#fb923c",
};
let keyToDir = new Map(directions.map((dir, index) => [dir.key, index]));
const defaultKeybinds = {
  smallAttack: "q",
  bigAttack: "r",
  pause: " ",
  surrender: "t",
  directions: directions.map((direction) => direction.key),
};

Object.defineProperties(UiConfig, {
  autoBattleSpeeds: {
    get: () => autoBattleSpeeds,
  },
  attackNeedTotal: {
    get: () => attackNeedTotal,
  },
  attackUltimateBalance: {
    get: () => attackUltimateBalance,
  },
  attackSlowMs: {
    get: () => attackSlowMs,
  },
  attackStunMs: {
    get: () => attackStunMs,
  },
  baseAttackDelayMs: {
    get: () => baseAttackDelayMs,
  },
  baseAttackStunChance: {
    get: () => baseAttackStunChance,
  },
  baseBlastHexRadius: {
    get: () => baseBlastHexRadius,
  },
  baseStepMs: {
    get: () => baseStepMs,
  },
  balancedDualChance: {
    get: () => balancedDualChance,
  },
  blackSpecialChance: {
    get: () => blackSpecialChance,
  },
  blastDurationMs: {
    get: () => blastDurationMs,
  },
  bodyHitMaxStunChanceBonus: {
    get: () => bodyHitMaxStunChanceBonus,
  },
  bodyHitStunChance: {
    get: () => bodyHitStunChance,
  },
  bodyHitStunChanceBonusPerPoint: {
    get: () => bodyHitStunChanceBonusPerPoint,
  },
  collisionSlowMs: {
    get: () => collisionSlowMs,
  },
  collisionStunMs: {
    get: () => collisionStunMs,
  },
  defaultKeybinds: {
    get: () => defaultKeybinds,
  },
  defaultSettings: {
    get: () => defaultSettings,
  },
  colors: {
    get: () => colors,
  },
  directions: {
    get: () => directions,
  },
  foodTypeById: {
    get: () => foodTypeById,
  },
  blackFoodEnergy: {
    get: () => blackFoodEnergy,
  },
  dualColorStockGain: {
    get: () => dualColorStockGain,
  },
  foodEnergy: {
    get: () => foodEnergy,
  },
  foodTypes: {
    get: () => foodTypes,
  },
  foodLabels: {
    get: () => foodLabels,
  },
  gameOverContinuousVisualMaxWaitMs: {
    get: () => gameOverContinuousVisualMaxWaitMs,
  },
  gameOverRestartDelayMs: {
    get: () => gameOverRestartDelayMs,
  },
  hudFrameIntervalMs: {
    get: () => hudFrameIntervalMs,
  },
  headHitMaxStunChanceBonus: {
    get: () => headHitMaxStunChanceBonus,
  },
  headHitStunChance: {
    get: () => headHitStunChance,
  },
  headHitStunChanceBonusPerPoint: {
    get: () => headHitStunChanceBonusPerPoint,
  },
  hpPerSnakeUnit: {
    get: () => hpPerSnakeUnit,
  },
  keyboardTargetModeLabels: {
    get: () => keyboardTargetModeLabels,
  },
  keyboardTargetModes: {
    get: () => keyboardTargetModes,
  },
  maxFoodCount: {
    get: () => maxFoodCount,
  },
  maxFoodStock: {
    get: () => maxFoodStock,
  },
  maxAmmo: {
    get: () => maxAmmo,
  },
  maxCollisionParalysisMs: {
    get: () => maxCollisionParalysisMs,
  },
  maxGridSize: {
    get: () => maxGridSize,
  },
  maxInitialLength: {
    get: () => maxInitialLength,
  },
  maxInitialSpeed: {
    get: () => maxInitialSpeed,
  },
  maxMatchMs: {
    get: () => maxMatchMs,
  },
  minFoodCount: {
    get: () => minFoodCount,
  },
  minGridSize: {
    get: () => minGridSize,
  },
  minInitialLength: {
    get: () => minInitialLength,
  },
  minInitialSpeed: {
    get: () => minInitialSpeed,
  },
  otherFoodWeight: {
    get: () => otherFoodWeight,
  },
  preferredFoodWeight: {
    get: () => preferredFoodWeight,
  },
  bigAttackBombCost: {
    get: () => bigAttackBombCost,
  },
  smallAttackBombCost: {
    get: () => smallAttackBombCost,
  },
  smallAttackDelayScale: {
    get: () => smallAttackDelayScale,
  },
  smallAttackFoodCost: {
    get: () => smallAttackFoodCost,
  },
  sandwormRevealBeforeImpactMs: {
    get: () => sandwormRevealBeforeImpactMs,
  },
  singleColorStockGain: {
    get: () => singleColorStockGain,
  },
});

let keybinds = UiControls.loadKeybinds();
let selectedAttackProfile = "small";
const keyboardTargetModes = ["head", "centroid", "food"];
const keyboardTargetModeLabels = {
  head: "目標頭部",
  centroid: "目標身體",
  food: "目標最近食物",
};
let keyboardAttackAim = {
  small: { targetModeIndex: 0, direction: 0 },
  big: { targetModeIndex: 0, direction: 0 },
};
let keyboardAttackPreview = null;
let keyboardAttackPreviewTimer = null;
let keyboardAimHeldKeys = new Set();
let cells = [];
let resourceEls = new Map();

let cellSize = 28;
let center = { x: 0, y: 0 };
let snake;
let computerSnake;
let foods = [];
let projectiles = [];
let blasts = [];
let hazards = [];
const elementalSpriteCache = new Map();

Object.defineProperties(UiGameState, {
  elementalSpriteCache: {
    get: () => elementalSpriteCache,
  },
});

let boardShakeUntil = 0;
let boardShakeStartedAt = 0;
let boardShakeStrength = 0;
let boardShakeFrequency = 1;
let boardShakeStyle = "impact";
let dir;
let nextDir;
let computerDir;
let computerScore;
let score;
let playerHp;
let computerHp;
let playerStock;
let computerStock;
let playerAmmo;
let computerAmmo;
let playerAmmoCharge;
let computerAmmoCharge;
let playerEnergyFlashUntil = 0;
let computerEnergyFlashUntil = 0;
let playerBombFlashUntil = 0;
let computerBombFlashUntil = 0;
let best = Number(UiStorage.get("hexSnakeBest") || 0);
let bestTotalMs = Number(UiStorage.get("hexSnakeBestTotalMs") || 0);
let totalElapsedMs = 0;
let lastFeedElapsedMs = 0;
let running = false;
let paused = false;
let computerBattleMode = false;
let playerAutoMode = false;
let computerBattleManualOverride = false;
let computerBattleSpeed = UiControls.normalizeAutoBattleSpeed(
  UiStorage.get("hexSnakeAutoBattleSpeed"),
);
let relayModePreference = UiStorage.get("hexSnakeRelayMode") === "1";
let relayMode = false;
let relayPlayerWins = 0;
let relayComputerWins = 0;
let relayDraws = 0;
let relayRestartTimer = null;
let gameOverRelayStartOptions = null;
let gameOverSettlementPending = false;
let gameOverContinuousVisualDeadlineAt = 0;
let gameOverLogoTransitionEndsAt = 0;
let gameOverResultOwner = null;
let gameOverPlayerLost = false;
let gameOverComputerLost = false;
let gameOver = false;

Object.defineProperties(UiGameState, {
  running: {
    get: () => running,
    set: (value) => {
      running = Boolean(value);
    },
  },
  paused: {
    get: () => paused,
    set: (value) => {
      paused = Boolean(value);
    },
  },
  gameOver: {
    get: () => gameOver,
    set: (value) => {
      gameOver = Boolean(value);
    },
  },
  computerBattleMode: {
    get: () => computerBattleMode,
    set: (value) => {
      computerBattleMode = Boolean(value);
    },
  },
  playerAutoMode: {
    get: () => playerAutoMode,
    set: (value) => {
      playerAutoMode = Boolean(value);
    },
  },
  computerBattleManualOverride: {
    get: () => computerBattleManualOverride,
    set: (value) => {
      computerBattleManualOverride = Boolean(value);
    },
  },
  computerBattleSpeed: {
    get: () => computerBattleSpeed,
    set: (value) => {
      computerBattleSpeed = value;
    },
  },
  relayModePreference: {
    get: () => relayModePreference,
    set: (value) => {
      relayModePreference = Boolean(value);
    },
  },
  relayMode: {
    get: () => relayMode,
    set: (value) => {
      relayMode = Boolean(value);
    },
  },
  relayPlayerWins: {
    get: () => relayPlayerWins,
    set: (value) => {
      relayPlayerWins = value;
    },
  },
  relayComputerWins: {
    get: () => relayComputerWins,
    set: (value) => {
      relayComputerWins = value;
    },
  },
  relayDraws: {
    get: () => relayDraws,
    set: (value) => {
      relayDraws = value;
    },
  },
  relayRestartTimer: {
    get: () => relayRestartTimer,
    set: (value) => {
      relayRestartTimer = value;
    },
  },
  gameOverRelayStartOptions: {
    get: () => gameOverRelayStartOptions,
    set: (value) => {
      gameOverRelayStartOptions = value;
    },
  },
  gameOverSettlementPending: {
    get: () => gameOverSettlementPending,
    set: (value) => {
      gameOverSettlementPending = Boolean(value);
    },
  },
  gameOverContinuousVisualDeadlineAt: {
    get: () => gameOverContinuousVisualDeadlineAt,
    set: (value) => {
      gameOverContinuousVisualDeadlineAt = value;
    },
  },
  gameOverLogoTransitionEndsAt: {
    get: () => gameOverLogoTransitionEndsAt,
    set: (value) => {
      gameOverLogoTransitionEndsAt = value;
    },
  },
  gameOverResultOwner: {
    get: () => gameOverResultOwner,
    set: (value) => {
      gameOverResultOwner = value;
    },
  },
  gameOverPlayerLost: {
    get: () => gameOverPlayerLost,
    set: (value) => {
      gameOverPlayerLost = Boolean(value);
    },
  },
  gameOverComputerLost: {
    get: () => gameOverComputerLost,
    set: (value) => {
      gameOverComputerLost = Boolean(value);
    },
  },
  gridSize: {
    get: () => gridSize,
    set: (value) => {
      gridSize = value;
    },
  },
  radius: {
    get: () => radius,
    set: (value) => {
      radius = value;
    },
  },
  foodCount: {
    get: () => foodCount,
    set: (value) => {
      foodCount = value;
    },
  },
  cells: {
    get: () => cells,
    set: (value) => {
      cells = Array.isArray(value) ? value : [];
    },
  },
  resourceEls: {
    get: () => resourceEls,
    set: (value) => {
      resourceEls = value instanceof Map ? value : new Map();
    },
  },
  cellSize: {
    get: () => cellSize,
    set: (value) => {
      cellSize = value;
    },
  },
  center: {
    get: () => center,
    set: (value) => {
      center = value && typeof value === "object" ? value : { x: 0, y: 0 };
    },
  },
  boardShakeUntil: {
    get: () => boardShakeUntil,
    set: (value) => {
      boardShakeUntil = value;
    },
  },
  boardShakeStartedAt: {
    get: () => boardShakeStartedAt,
    set: (value) => {
      boardShakeStartedAt = value;
    },
  },
  boardShakeStrength: {
    get: () => boardShakeStrength,
    set: (value) => {
      boardShakeStrength = value;
    },
  },
  boardShakeFrequency: {
    get: () => boardShakeFrequency,
    set: (value) => {
      boardShakeFrequency = value;
    },
  },
  boardShakeStyle: {
    get: () => boardShakeStyle,
    set: (value) => {
      boardShakeStyle = value || "impact";
    },
  },
  initialSpeed: {
    get: () => initialSpeed,
    set: (value) => {
      initialSpeed = value;
    },
  },
  gmMode: {
    get: () => gmMode,
    set: (value) => {
      gmMode = Boolean(value);
    },
  },
  initialLength: {
    get: () => initialLength,
    set: (value) => {
      initialLength = value;
    },
  },
  initialEnergy: {
    get: () => initialEnergy,
    set: (value) => {
      initialEnergy = value;
    },
  },
  initialBombs: {
    get: () => initialBombs,
    set: (value) => {
      initialBombs = value;
    },
  },
  initialStock: {
    get: () => initialStock,
    set: (value) => {
      initialStock = value && typeof value === "object" ? value : {};
    },
  },
  gmPresetMode: {
    get: () => gmPresetMode,
    set: (value) => {
      gmPresetMode = value;
    },
  },
  keybinds: {
    get: () => keybinds,
    set: (value) => {
      keybinds = value;
    },
  },
  selectedAttackProfile: {
    get: () => selectedAttackProfile,
    set: (value) => {
      selectedAttackProfile = value;
    },
  },
  keyToDir: {
    get: () => keyToDir,
    set: (value) => {
      keyToDir = value instanceof Map ? value : new Map();
    },
  },
  keyboardAttackAim: {
    get: () => keyboardAttackAim,
    set: (value) => {
      keyboardAttackAim = value;
    },
  },
  keyboardAttackPreview: {
    get: () => keyboardAttackPreview,
    set: (value) => {
      keyboardAttackPreview = value;
    },
  },
  keyboardAimHeldKeys: {
    get: () => keyboardAimHeldKeys,
    set: (value) => {
      keyboardAimHeldKeys = value instanceof Set ? value : new Set();
    },
  },
  pendingDirectionKeybind: {
    get: () => pendingDirectionKeybind,
    set: (value) => {
      pendingDirectionKeybind = value;
    },
  },
  targetMaxHex: {
    get: () => targetMaxHex,
    set: (value) => {
      targetMaxHex = value;
    },
  },
  playerCharacterChoice: {
    get: () => playerCharacterChoice,
    set: (value) => {
      playerCharacterChoice = value;
    },
  },
  computerCharacterChoice: {
    get: () => computerCharacterChoice,
    set: (value) => {
      computerCharacterChoice = value;
    },
  },
  playerCharacterId: {
    get: () => playerCharacterId,
    set: (value) => {
      playerCharacterId = value;
    },
  },
  computerCharacterId: {
    get: () => computerCharacterId,
    set: (value) => {
      computerCharacterId = value;
    },
  },
  computerDifficulty: {
    get: () => computerDifficulty,
    set: (value) => {
      computerDifficulty = value;
    },
  },
  dir: {
    get: () => dir,
    set: (value) => {
      dir = value;
    },
  },
  nextDir: {
    get: () => nextDir,
    set: (value) => {
      nextDir = value;
    },
  },
  computerDir: {
    get: () => computerDir,
    set: (value) => {
      computerDir = value;
    },
  },
  playerEnergyFlashUntil: {
    get: () => playerEnergyFlashUntil,
    set: (value) => {
      playerEnergyFlashUntil = value;
    },
  },
  computerEnergyFlashUntil: {
    get: () => computerEnergyFlashUntil,
    set: (value) => {
      computerEnergyFlashUntil = value;
    },
  },
  playerBombFlashUntil: {
    get: () => playerBombFlashUntil,
    set: (value) => {
      playerBombFlashUntil = value;
    },
  },
  computerBombFlashUntil: {
    get: () => computerBombFlashUntil,
    set: (value) => {
      computerBombFlashUntil = value;
    },
  },
  snake: {
    get: () => snake,
    set: (value) => {
      snake = value;
    },
  },
  computerSnake: {
    get: () => computerSnake,
    set: (value) => {
      computerSnake = value;
    },
  },
  foods: {
    get: () => foods,
    set: (value) => {
      foods = Array.isArray(value) ? value : [];
    },
  },
  projectiles: {
    get: () => projectiles,
    set: (value) => {
      projectiles = Array.isArray(value) ? value : [];
    },
  },
  blasts: {
    get: () => blasts,
    set: (value) => {
      blasts = Array.isArray(value) ? value : [];
    },
  },
  hazards: {
    get: () => hazards,
    set: (value) => {
      hazards = Array.isArray(value) ? value : [];
    },
  },
  playerHp: {
    get: () => playerHp,
    set: (value) => {
      playerHp = value;
    },
  },
  computerHp: {
    get: () => computerHp,
    set: (value) => {
      computerHp = value;
    },
  },
  playerStock: {
    get: () => playerStock,
    set: (value) => {
      playerStock = value;
    },
  },
  computerStock: {
    get: () => computerStock,
    set: (value) => {
      computerStock = value;
    },
  },
  playerAmmo: {
    get: () => playerAmmo,
    set: (value) => {
      playerAmmo = value;
    },
  },
  computerAmmo: {
    get: () => computerAmmo,
    set: (value) => {
      computerAmmo = value;
    },
  },
  playerAmmoCharge: {
    get: () => playerAmmoCharge,
    set: (value) => {
      playerAmmoCharge = value;
    },
  },
  computerAmmoCharge: {
    get: () => computerAmmoCharge,
    set: (value) => {
      computerAmmoCharge = value;
    },
  },
});

let lastResultShareData = null;
let resultShareInProgress = false;
let lastPlayerStep = 0;
let lastComputerStep = 0;
let playerStunUntil = 0;
let playerSlowUntil = 0;
let playerCollisionParalysisMs = 0;
let playerVulnerable = false;
let computerStunUntil = 0;
let computerSlowUntil = 0;
let computerCollisionParalysisMs = 0;
let computerVulnerable = false;
let playerUndergroundFrom = 0;
let playerUndergroundUntil = 0;
let computerUndergroundFrom = 0;
let computerUndergroundUntil = 0;
let playerSandwormArmorFrom = 0;
let playerSandwormArmorUntil = 0;
let computerSandwormArmorFrom = 0;
let computerSandwormArmorUntil = 0;

Object.defineProperties(UiGameState, {
  playerStunUntil: {
    get: () => playerStunUntil,
    set: (value) => {
      playerStunUntil = value;
    },
  },
  playerSlowUntil: {
    get: () => playerSlowUntil,
    set: (value) => {
      playerSlowUntil = value;
    },
  },
  playerCollisionParalysisMs: {
    get: () => playerCollisionParalysisMs,
    set: (value) => {
      playerCollisionParalysisMs = value;
    },
  },
  playerVulnerable: {
    get: () => playerVulnerable,
    set: (value) => {
      playerVulnerable = Boolean(value);
    },
  },
  computerStunUntil: {
    get: () => computerStunUntil,
    set: (value) => {
      computerStunUntil = value;
    },
  },
  computerSlowUntil: {
    get: () => computerSlowUntil,
    set: (value) => {
      computerSlowUntil = value;
    },
  },
  computerCollisionParalysisMs: {
    get: () => computerCollisionParalysisMs,
    set: (value) => {
      computerCollisionParalysisMs = value;
    },
  },
  computerVulnerable: {
    get: () => computerVulnerable,
    set: (value) => {
      computerVulnerable = Boolean(value);
    },
  },
  playerUndergroundFrom: {
    get: () => playerUndergroundFrom,
    set: (value) => {
      playerUndergroundFrom = value;
    },
  },
  playerUndergroundUntil: {
    get: () => playerUndergroundUntil,
    set: (value) => {
      playerUndergroundUntil = value;
    },
  },
  computerUndergroundFrom: {
    get: () => computerUndergroundFrom,
    set: (value) => {
      computerUndergroundFrom = value;
    },
  },
  computerUndergroundUntil: {
    get: () => computerUndergroundUntil,
    set: (value) => {
      computerUndergroundUntil = value;
    },
  },
  playerSandwormArmorFrom: {
    get: () => playerSandwormArmorFrom,
    set: (value) => {
      playerSandwormArmorFrom = value;
    },
  },
  playerSandwormArmorUntil: {
    get: () => playerSandwormArmorUntil,
    set: (value) => {
      playerSandwormArmorUntil = value;
    },
  },
  computerSandwormArmorFrom: {
    get: () => computerSandwormArmorFrom,
    set: (value) => {
      computerSandwormArmorFrom = value;
    },
  },
  computerSandwormArmorUntil: {
    get: () => computerSandwormArmorUntil,
    set: (value) => {
      computerSandwormArmorUntil = value;
    },
  },
});

let lastVisiblePlayerSnake = [];
let lastVisibleComputerSnake = [];
let lastVisiblePlayerDir = 0;
let lastVisibleComputerDir = 3;
let playerFoodTargetKey = null;
let computerFoodTargetKey = null;
let playerFoodTargetAt = 0;
let computerFoodTargetAt = 0;
let lastPlayerFoodAt = 0;
let lastComputerFoodAt = 0;
const deadEndMinSpace = 5;
let lastTimerFrame = 0;
const hudFrameIntervalMs = 100;
const replayRecordCheckIntervalMs = 100;
let lastHudFrameAt = -Infinity;
let lastReplayRecordCheckAt = -Infinity;

Object.defineProperties(UiConfig, {
  deadEndMinSpace: {
    get: () => deadEndMinSpace,
  },
});

Object.defineProperties(UiGameState, {
  best: {
    get: () => best,
    set: (value) => {
      best = value;
    },
  },
  bestTotalMs: {
    get: () => bestTotalMs,
    set: (value) => {
      bestTotalMs = value;
    },
  },
  score: {
    get: () => score,
    set: (value) => {
      score = value;
    },
  },
  computerScore: {
    get: () => computerScore,
    set: (value) => {
      computerScore = value;
    },
  },
  totalElapsedMs: {
    get: () => totalElapsedMs,
    set: (value) => {
      totalElapsedMs = value;
    },
  },
  lastFeedElapsedMs: {
    get: () => lastFeedElapsedMs,
    set: (value) => {
      lastFeedElapsedMs = value;
    },
  },
  lastTimerFrame: {
    get: () => lastTimerFrame,
    set: (value) => {
      lastTimerFrame = value;
    },
  },
  lastHudFrameAt: {
    get: () => lastHudFrameAt,
    set: (value) => {
      lastHudFrameAt = value;
    },
  },
  lastPlayerStep: {
    get: () => lastPlayerStep,
    set: (value) => {
      lastPlayerStep = value;
    },
  },
  lastComputerStep: {
    get: () => lastComputerStep,
    set: (value) => {
      lastComputerStep = value;
    },
  },
  lastVisiblePlayerSnake: {
    get: () => lastVisiblePlayerSnake,
    set: (value) => {
      lastVisiblePlayerSnake = Array.isArray(value) ? value : [];
    },
  },
  lastVisibleComputerSnake: {
    get: () => lastVisibleComputerSnake,
    set: (value) => {
      lastVisibleComputerSnake = Array.isArray(value) ? value : [];
    },
  },
  lastVisiblePlayerDir: {
    get: () => lastVisiblePlayerDir,
    set: (value) => {
      lastVisiblePlayerDir = value;
    },
  },
  lastVisibleComputerDir: {
    get: () => lastVisibleComputerDir,
    set: (value) => {
      lastVisibleComputerDir = value;
    },
  },
  playerFoodTargetKey: {
    get: () => playerFoodTargetKey,
    set: (value) => {
      playerFoodTargetKey = value;
    },
  },
  computerFoodTargetKey: {
    get: () => computerFoodTargetKey,
    set: (value) => {
      computerFoodTargetKey = value;
    },
  },
  playerFoodTargetAt: {
    get: () => playerFoodTargetAt,
    set: (value) => {
      playerFoodTargetAt = value;
    },
  },
  computerFoodTargetAt: {
    get: () => computerFoodTargetAt,
    set: (value) => {
      computerFoodTargetAt = value;
    },
  },
  lastPlayerFoodAt: {
    get: () => lastPlayerFoodAt,
    set: (value) => {
      lastPlayerFoodAt = value;
    },
  },
  lastComputerFoodAt: {
    get: () => lastComputerFoodAt,
    set: (value) => {
      lastComputerFoodAt = value;
    },
  },
});

let lastPlayerAttackMs = resetAttackCooldownTracker();
let lastComputerAttackMs = resetAttackCooldownTracker();

Object.defineProperties(UiGameState, {
  lastPlayerAttackMs: {
    get: () => lastPlayerAttackMs,
    set: (value) => {
      lastPlayerAttackMs = value;
    },
  },
  lastComputerAttackMs: {
    get: () => lastComputerAttackMs,
    set: (value) => {
      lastComputerAttackMs = value;
    },
  },
});

let rafId = 0;
let previewDrawRafId = 0;
let movePointerId = null;
let targetPointerId = null;
let moveStickLocked = false;
let moveStickEngaged = false;
let moveStickHoldTimer = null;
let movePointerStartedAt = 0;
let movePointerStartX = 0;
let movePointerStartY = 0;
let movePointerMoved = false;
let attackPointer = null;
let attackButtonPointerId = null;
let controlAttackPointer = null;
let targetCell = null;
let targetActive = false;
let directionalPreviewCacheKey = null;
let directionalPreviewCache = null;
let moduleHoldTimer = null;
let attackPointerLongPressTimer = null;
let portraitPoseTimers = {};
let attackCalloutTimers = {};
let lockedFighterCallouts = new Set();
let selectedPortraitOwner = "player";
let highlightedAttackProfile = null;
let attackHighlightReleaseTimer = null;
let moveStickReboundTimer = null;

Object.defineProperties(UiGameState, {
  keyboardAttackPreviewTimer: {
    get: () => keyboardAttackPreviewTimer,
    set: (value) => {
      keyboardAttackPreviewTimer = value;
    },
  },
  moduleHoldTimer: {
    get: () => moduleHoldTimer,
    set: (value) => {
      moduleHoldTimer = value;
    },
  },
  moveStickHoldTimer: {
    get: () => moveStickHoldTimer,
    set: (value) => {
      moveStickHoldTimer = value;
    },
  },
  moveStickReboundTimer: {
    get: () => moveStickReboundTimer,
    set: (value) => {
      moveStickReboundTimer = value;
    },
  },
  attackPointerLongPressTimer: {
    get: () => attackPointerLongPressTimer,
    set: (value) => {
      attackPointerLongPressTimer = value;
    },
  },
  attackHighlightReleaseTimer: {
    get: () => attackHighlightReleaseTimer,
    set: (value) => {
      attackHighlightReleaseTimer = value;
    },
  },
  highlightedAttackProfile: {
    get: () => highlightedAttackProfile,
    set: (value) => {
      highlightedAttackProfile = value;
    },
  },
  previewDrawRafId: {
    get: () => previewDrawRafId,
    set: (value) => {
      previewDrawRafId = value;
    },
  },
  directionalPreviewCacheKey: {
    get: () => directionalPreviewCacheKey,
    set: (value) => {
      directionalPreviewCacheKey = value;
    },
  },
  directionalPreviewCache: {
    get: () => directionalPreviewCache,
    set: (value) => {
      directionalPreviewCache = value;
    },
  },
  attackPointer: {
    get: () => attackPointer,
    set: (value) => {
      attackPointer = value;
    },
  },
  attackButtonPointerId: {
    get: () => attackButtonPointerId,
    set: (value) => {
      attackButtonPointerId = value;
    },
  },
  controlAttackPointer: {
    get: () => controlAttackPointer,
    set: (value) => {
      controlAttackPointer = value;
    },
  },
  portraitPoseTimers: {
    get: () => portraitPoseTimers,
    set: (value) => {
      portraitPoseTimers = value && typeof value === "object" ? value : {};
    },
  },
  attackCalloutTimers: {
    get: () => attackCalloutTimers,
    set: (value) => {
      attackCalloutTimers = value && typeof value === "object" ? value : {};
    },
  },
  movePointerId: {
    get: () => movePointerId,
    set: (value) => {
      movePointerId = value;
    },
  },
  targetPointerId: {
    get: () => targetPointerId,
    set: (value) => {
      targetPointerId = value;
    },
  },
  moveStickLocked: {
    get: () => moveStickLocked,
    set: (value) => {
      moveStickLocked = Boolean(value);
    },
  },
  moveStickEngaged: {
    get: () => moveStickEngaged,
    set: (value) => {
      moveStickEngaged = Boolean(value);
    },
  },
  movePointerStartedAt: {
    get: () => movePointerStartedAt,
    set: (value) => {
      movePointerStartedAt = value;
    },
  },
  movePointerStartX: {
    get: () => movePointerStartX,
    set: (value) => {
      movePointerStartX = value;
    },
  },
  movePointerStartY: {
    get: () => movePointerStartY,
    set: (value) => {
      movePointerStartY = value;
    },
  },
  movePointerMoved: {
    get: () => movePointerMoved,
    set: (value) => {
      movePointerMoved = Boolean(value);
    },
  },
  targetCell: {
    get: () => targetCell,
    set: (value) => {
      targetCell = value;
    },
  },
  targetActive: {
    get: () => targetActive,
    set: (value) => {
      targetActive = Boolean(value);
    },
  },
});

let introDetailsOpen = false;
const perfStatsKey = "hexSnakePerfStats";
let perfStatsVisible = UiStorage.get(perfStatsKey) === "1";
let tutorialSwipeStartX = null;
let tutorialSwipeStartY = null;
let tutorialSwipePointerId = null;
let tutorialSwipeDidMove = false;
let portraitLightboxOwner = "player";
let portraitSwipeStartX = null;
let portraitSwipeStartY = null;
let portraitSwipeOwner = null;
let portraitInfoSwipeStartX = null;
let portraitInfoSwipeStartY = null;
let portraitIntroDidSwipe = false;
let portraitLightboxDidSwipe = false;
let networkIntroState = {
  active: false,
  ownOwner: "player",
  revealOpponent: false,
  knownChoices: {
    player: true,
    computer: true,
  },
};
const portraitVariantModes = ["human", "beast", "chibi"];
const defaultPortraitVariantMode = "human";
const portraitVariantLabels = {
  human: "擬人版",
  beast: "幻獸版",
  chibi: "Q獸版",
};
const storedPortraitVariant = UiStorage.get("hexSnakePortraitVariant");
let portraitVariantMode = portraitVariantModes.includes(storedPortraitVariant)
  ? storedPortraitVariant
  : storedPortraitVariant === "full"
    ? "human"
    : defaultPortraitVariantMode;
let restartUnlockAt = 0;
let startLogoCountdownPending = false;

Object.defineProperties(UiGameState, {
  rafId: {
    get: () => rafId,
    set: (value) => {
      rafId = value;
    },
  },
  restartUnlockAt: {
    get: () => restartUnlockAt,
    set: (value) => {
      restartUnlockAt = value;
    },
  },
});

Object.defineProperties(UiPresentationState, {
  portraitVariantMode: {
    get: () => portraitVariantMode,
  },
  portraitVariantModes: {
    get: () => portraitVariantModes,
  },
  defaultPortraitVariantMode: {
    get: () => defaultPortraitVariantMode,
  },
  introDetailsOpen: {
    get: () => introDetailsOpen,
    set: (value) => {
      introDetailsOpen = Boolean(value);
    },
  },
  networkIntroState: {
    get: () => networkIntroState,
  },
  perfStatsKey: {
    get: () => perfStatsKey,
  },
  perfStatsVisible: {
    get: () => perfStatsVisible,
    set: (value) => {
      perfStatsVisible = Boolean(value);
    },
  },
  lastResultShareData: {
    get: () => lastResultShareData,
    set: (value) => {
      lastResultShareData = value || null;
    },
  },
  resultShareInProgress: {
    get: () => resultShareInProgress,
    set: (value) => {
      resultShareInProgress = Boolean(value);
    },
  },
  replayRecordCheckIntervalMs: {
    get: () => replayRecordCheckIntervalMs,
  },
  lastReplayRecordCheckAt: {
    get: () => lastReplayRecordCheckAt,
    set: (value) => {
      lastReplayRecordCheckAt = value;
    },
  },
  selectedPortraitOwner: {
    get: () => selectedPortraitOwner,
    set: (value) => {
      selectedPortraitOwner = value === "computer" ? "computer" : "player";
    },
  },
  tutorialSwipeStartX: {
    get: () => tutorialSwipeStartX,
    set: (value) => {
      tutorialSwipeStartX = value;
    },
  },
  tutorialSwipeStartY: {
    get: () => tutorialSwipeStartY,
    set: (value) => {
      tutorialSwipeStartY = value;
    },
  },
  tutorialSwipePointerId: {
    get: () => tutorialSwipePointerId,
    set: (value) => {
      tutorialSwipePointerId = value;
    },
  },
  tutorialSwipeDidMove: {
    get: () => tutorialSwipeDidMove,
    set: (value) => {
      tutorialSwipeDidMove = Boolean(value);
    },
  },
  portraitSwipeStartX: {
    get: () => portraitSwipeStartX,
    set: (value) => {
      portraitSwipeStartX = value;
    },
  },
  portraitSwipeStartY: {
    get: () => portraitSwipeStartY,
    set: (value) => {
      portraitSwipeStartY = value;
    },
  },
  portraitSwipeOwner: {
    get: () => portraitSwipeOwner,
    set: (value) => {
      portraitSwipeOwner =
        value === "computer" || value === "player" ? value : null;
    },
  },
  portraitInfoSwipeStartX: {
    get: () => portraitInfoSwipeStartX,
    set: (value) => {
      portraitInfoSwipeStartX = value;
    },
  },
  portraitInfoSwipeStartY: {
    get: () => portraitInfoSwipeStartY,
    set: (value) => {
      portraitInfoSwipeStartY = value;
    },
  },
  portraitIntroDidSwipe: {
    get: () => portraitIntroDidSwipe,
    set: (value) => {
      portraitIntroDidSwipe = Boolean(value);
    },
  },
  portraitLightboxDidSwipe: {
    get: () => portraitLightboxDidSwipe,
    set: (value) => {
      portraitLightboxDidSwipe = Boolean(value);
    },
  },
  startLogoCountdownPending: {
    get: () => startLogoCountdownPending,
    set: (value) => {
      startLogoCountdownPending = Boolean(value);
    },
  },
  logoTransitionDurationMs: {
    get: () => logoTransitionDurationMs,
  },
});

function fighterArt(
  character,
  pose = "idle",
  portrait = false,
  variant = "medium",
) {
  const imageClass = `fighter-avatar-image${portrait ? " portrait" : ""}`;
  const loadMode = portrait || pose === "attack" ? "eager" : "lazy";
  const initialSize = variant === "small" ? "sm" : "md";
  const src = portrait
    ? UiRegistry.portraitUrl(character, pose, initialSize)
    : UiRegistry.avatarUrl(character, initialSize);
  const srcset = portrait
    ? UiRegistry.portraitSrcset(character, pose)
    : UiRegistry.avatarSrcset(character);
  return `
        <img
          class="${imageClass}"
          src="${src}"
          srcset="${srcset}"
          sizes="${UiRegistry.portraitSizesAttribute(variant)}"
          alt="${character.name}"
          decoding="async"
          loading="${loadMode}"
          data-pose="${pose}"
          data-character-id="${character.id}"
          data-portrait-variant="${portraitVariantMode}"
        >
      `;
}

function fighterPortraitImage(character, pose = "idle") {
  return `
        <img
          class="fighter-avatar-image portrait"
          src="${UiRegistry.avatarUrl(character, "sm")}"
          srcset="${UiRegistry.avatarSrcset(character)}"
          sizes="72px"
          alt="${character.name}"
          decoding="async"
          loading="eager"
          data-pose="${pose}"
          data-character-id="${character.id}"
          data-portrait-variant="${portraitVariantMode}"
          data-avatar-kind="avatar"
          data-duel-avatar="true"
        >
      `;
}

function setImageAttributeIfChanged(image, name, value) {
  if (image.getAttribute(name) !== value) image.setAttribute(name, value);
}

function updateFighterPortraitImage(module, character, pose = "idle") {
  let image = module.querySelector(
    ".fighter-avatar-image[data-duel-avatar='true']",
  );
  if (!image) {
    module.innerHTML = fighterPortraitImage(character, pose);
    return;
  }
  const src = UiRegistry.avatarUrl(character, "sm");
  const srcset = UiRegistry.avatarSrcset(character);
  setImageAttributeIfChanged(image, "src", src);
  setImageAttributeIfChanged(image, "srcset", srcset);
  setImageAttributeIfChanged(image, "sizes", "72px");
  setImageAttributeIfChanged(image, "alt", character.name);
  image.dataset.pose = pose;
  image.dataset.characterId = character.id;
  image.dataset.portraitVariant = portraitVariantMode;
  image.classList.toggle("is-attacking", pose === "attack");
}

function characterStyle(character, owner = null) {
  const ownerVars = owner
    ? `--owner-color:${UiRegistry.ownerMeta(owner).color};--owner-line:${UiRegistry.ownerMeta(owner).line};`
    : "";
  return `--fighter-color:${character.color};--fighter-line:${character.line};--fighter-accent:${character.accent};${ownerVars}`;
}

const commonSmallMoveGuide =
  "小招是所有角色共用的基本爆破：按小招鍵或點「小招」時，會依 X 鍵選擇的小招目標施放；在棋盤短點一下則以手勢位置輔助瞄準。";
const characterMoveGuides = {
  dragon: {
    big: "按大招鍵或點「大招」會依 Y 鍵選擇的大招目標快速施放；也可在棋盤長按指定落點。白龍會在目標格降下<strong>靈息爆發</strong>，命中後留下<strong>持續 5 秒</strong>的靈息傷害區。",
    tip: "長按棋盤可把落點放在敵方必經路線；第一波爆發傷害更高，持續區域能逼迫對手轉向。",
  },
  sandworm: {
    big: "按大招鍵或點「大招」會依 Y 鍵選擇的大招目標快速施放；也可在棋盤長按指定突襲格。沙蟲會<strong>潛地延遲突襲</strong>，正中頭部會直接擊倒，正中身體會麻痺並中斷招式；擦邊仍依一般頭部/身體暈眩率判定。",
    tip: "長按棋盤可預判敵方頭部下一步；施放後接近命中時會短暫潛地，可用來躲開危險。",
  },
  quetzal: {
    big: "按大招鍵、點「大招」，或在棋盤長按都會施放；羽蛇會沿自身蛇身留下<strong>持續 3 秒</strong>的<strong>藤沼區域</strong>，不需要指定落點，蛋白（紅色）庫存越高外擴傷害越完整，藤沼傷害不會造成暈眩。",
    tip: "適合在敵方靠近你身體或追逐時施放，用身體路徑封鎖空間。",
  },
  moray: {
    big: "在棋盤拖曳可指定電擊起點與方向，放開施放；按大招鍵或點「大招」則依 Y 鍵選擇的大招方向施放。電鰻會打出貫穿棋盤的<strong>8 段直線電擊</strong>，頭部與身體受到相同傷害，頭部命中的暈眩率較高且多段可堆疊。",
    tip: "棋盤拖曳時，拖曳方向比落點更重要；沿敵方身體長軸掃線最容易命中多段。",
  },
  lobster: {
    big: "在棋盤拖曳可指定出拳方向，放開施放；按大招鍵或點「大招」則依 Y 鍵選擇的大招方向施放。智蝦會從頭部打出<strong>兩波追蹤連拳</strong>，第二波會從當下頭部重新出拳並重新追蹤轉折；拳路遇到第一個敵方蛇身會<strong>停下並爆發</strong>，小拳命中可能附加易傷，使下一次受到的傷害加倍。",
    tip: "拖曳方向從自己頭部出拳；對準敵方頭部或彎折蛇身，兩波連拳更容易打滿。",
  },
  gu_king: {
    big: "按大招鍵或點「大招」會依 Y 鍵選擇的大招目標快速施放；也可在棋盤長按指定毒爆中心。蠱王會連續落下<strong>三段毒爆</strong>，後續每波會往傷害最大的相鄰格推進一格。",
    tip: "長按棋盤可瞄準敵方必經格或被迫轉向的位置，讓三段毒爆覆蓋逃跑路線。",
  },
};

function moveGuideFor(character) {
  return (
    characterMoveGuides[character.id] || {
      big: "按大招鍵或點「大招」會依 Y 鍵選擇的大招目標快速施放；也可在棋盤長按或拖曳觸發<strong>角色大招</strong>。",
      tip: "觀察敵方路線後再決定快速施放或手動指定，命中率會更高。",
    }
  );
}

function characterStoryMarkup(character) {
  const motto = character.motto
    ? `<p class="portrait-motto">「${character.motto}」</p>`
    : "";
  const moves =
    character.smallMove && character.bigMove
      ? `<div class="portrait-moves" aria-label="${character.name}招式與食補效果"><span>小招：${character.smallMove}</span><span>大招：${character.bigMove}</span><span>食補效果：${formatRichText(character.detail)}</span></div>`
      : "";
  const story = (character.story || [])
    .map((paragraph) => `<p>${paragraph}</p>`)
    .join("");
  return `${motto}${moves}${story}`;
}

function formatIntroMotto(motto, options = {}) {
  const text = String(motto || "")
    .trim()
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n+\s*/g, "\n");
  if (options.singleLine) {
    return `<span class="intro-avatar-motto-line">「${text}」</span>`;
  }
  const punctuation = /[，。！？；：、,.!?;:]/u;
  const segments = [];
  let segment = "";
  for (const char of text) {
    if (char === "\n") {
      if (segment.trim()) segments.push(segment.trim());
      segment = "";
      continue;
    }
    segment += char;
    if (punctuation.test(char)) {
      segments.push(segment.trim());
      segment = "";
    }
  }
  if (segment.trim()) segments.push(segment.trim());
  const units = segments.length ? segments : [text];
  const measure = (value) => [...String(value || "").replace(/\s+/g, "")]
    .length;
  const splitUnit = (unit) => {
    const chars = [...String(unit || "").trim()];
    if (chars.length <= 1) return [chars.join("")];
    const center = Math.ceil(chars.length / 2);
    let splitAt = center;
    while (splitAt < chars.length && punctuation.test(chars[splitAt])) {
      splitAt += 1;
    }
    if (splitAt >= chars.length) splitAt = center;
    return [
      chars.slice(0, splitAt).join("").trim(),
      chars.slice(splitAt).join("").trim(),
    ];
  };
  const lines =
    units.length <= 1
      ? splitUnit(units[0] || "")
      : (() => {
          let bestIndex = 1;
          let bestScore = Infinity;
          for (let index = 1; index < units.length; index += 1) {
            const first = units.slice(0, index).join("");
            const second = units.slice(index).join("");
            const score = Math.abs(measure(first) - measure(second));
            if (score < bestScore) {
              bestScore = score;
              bestIndex = index;
            }
          }
          return [
            units.slice(0, bestIndex).join(""),
            units.slice(bestIndex).join(""),
          ];
        })();
  return lines
    .filter(line => String(line || "").trim())
    .map((line, index) => {
      const prefix = index === 0 ? "「" : "　";
      const suffix = index === lines.length - 1 ? "」" : "　";
      return `<span class="intro-avatar-motto-line">${prefix}${line}${suffix}</span>`;
    })
    .join("");
}

const {
  clearLogoTransitionTimers,
  clearLogoTransition,
  isLogoTransitionActive,
  logoTransitionDirection,
  showLogoTransition,
  playStartLogoCountdown,
} = createLogoTransitionController({
  uiDom: UiDom,
  brandLogoPath,
  logoTransitionDurationMs,
  logoTransitionMessageDurationMs,
  logoTransitionPieceMs,
});

function foodIconMarkup(typeOrId, extraClass = "") {
  const type =
    typeof typeOrId === "string" ? foodTypeById.get(typeOrId) : typeOrId;
  if (!type) return "";
  return `<span class="food-icon is-${type.id} ${extraClass}" style="--food-color:${type.color};--food-line:${type.line};" aria-hidden="true"></span>`;
}

function foodIconGroupMarkup(typeIds, label) {
  const ids = Array.isArray(typeIds) ? typeIds : [typeIds];
  const icons = ids.map((id) => foodIconMarkup(id)).join("");
  return `<span class="food-icon-group" aria-label="${label}">${icons}</span>`;
}

const {
  weightedFoodIconMarkup,
  characterFoodLabelForRules,
  buildRulesContent,
  openRulesModal,
  closeRulesModal,
} = createRulesModalController({
  rulesDom: UiDom,
  uiGame: UiGame,
  uiRegistry: UiRegistry,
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
  getCharacters: () => characters,
  getDefaultSettings: () => defaultSettings,
  getPortraitVariantMode: () => portraitVariantMode,
});

const {
  buildTutorialSlides,
  refreshTutorialSlides,
  renderTutorialSlide,
  showTutorial,
  finishTutorial,
  shouldShowTutorial,
  isTutorialOpen,
  moveTutorial,
} = createTutorialController({
  uiDom: UiDom,
  uiControls: UiControls,
  uiGame: UiGame,
  uiRender: UiRender,
  uiStorage: UiStorage,
  uiGameState: UiGameState,
  rulesModal: UiDom.rulesModal,
  foodTypes,
  blackFoodType,
  dualFoodName,
  formatRichText,
  foodIconGroupMarkup,
  foodEffectDescription,
  getBalanceValues: () => ({
    maxMatchMs,
    hpPerSnakeUnit,
    bodyHitStunChance,
    headHitStunChance,
    collisionStunMs,
    collisionSlowMs,
    maxCollisionParalysisMs,
    attackNeedTotal,
    maxAmmo,
    smallAttackFoodCost,
    smallAttackBombCost,
    bigAttackBombCost,
    blastDurationMs,
    dualColorStockGain,
    foodEnergy,
    singleColorStockGain,
    maxFoodStock,
  }),
  getKeybinds: () => keybinds,
  getDefaultSettings: () => defaultSettings,
  getInitialStock: () => initialStock,
  attackFoodCost,
  foodHealAmount,
  blastRadius,
  closeRulesModal,
  setCharacterStageOverlayMode: (active) => setCharacterStageOverlayMode(active),
  renderIntroPortraits: (showDetails) => renderIntroPortraits(showDetails),
});

const {
  updateMatchHistorySharePanel,
  setResultShareStatus,
  updateResultSharePanel,
  setLastResultShareData,
} = createResultShareController({
  uiDom: UiDom,
  uiReplay: UiReplay,
  getLastResultShareData: () => lastResultShareData,
  setLastResultShareDataValue: (value) => {
    lastResultShareData = value;
  },
  getResultShareInProgress: () => resultShareInProgress,
  isGameOver: () => gameOver,
});

const {
  setOverlayChromeVisible,
  setIntroLobbyChrome,
  setIntroDetailsChrome,
  setCharacterStageOverlayMode,
  buildCharacterStage,
  showCharacterStage,
  hideCharacterStage,
  renderWinnerPortrait,
  setNetworkIntroState,
  isNetworkOpponentOwner,
  shouldHideNetworkOwner,
  networkHiddenPortraitMarkup,
  renderIntroPortraits,
  selectPortraitOwner,
  setPortraitCharacterForOwner,
  setSelectedPortraitCharacter,
  applyPortraitCharacter,
  applySelectedPortraitCharacter,
  renderPortraitLightbox,
  updatePortraitVariantButtons,
  rerenderPortraitSurfaces,
  setPortraitVariantMode,
  togglePortraitVariantMode,
  shiftPortraitVariantMode,
  openPortraitLightbox,
  shiftPortraitLightbox,
  closePortraitLightbox,
} = createPortraitsController({
  uiDom: UiDom,
  uiRegistry: UiRegistry,
  uiGame: UiGame,
  uiAudio: UiAudio,
  uiStorage: UiStorage,
  randomCharacterChoiceId,
  portraitVariantModes,
  portraitVariantLabels,
  defaultPortraitVariantMode,
  characterStyle,
  fighterPortraitImage,
  fighterArt,
  formatIntroMotto,
  characterStoryMarkup,
  isLogoTransitionActive,
  updateResultSharePanel,
  getCharacters: () => characters,
  getCharacterById: () => characterById,
  isRunning: () => running,
  isGameOver: () => gameOver,
  getIntroDetailsOpen: () => introDetailsOpen,
  setIntroDetailsOpen: (value) => {
    introDetailsOpen = value;
  },
  getSelectedPortraitOwner: () => selectedPortraitOwner,
  setSelectedPortraitOwner: (value) => {
    selectedPortraitOwner = value;
  },
  getPortraitLightboxOwner: () => portraitLightboxOwner,
  setPortraitLightboxOwner: (value) => {
    portraitLightboxOwner = value;
  },
  getPortraitVariantMode: () => portraitVariantMode,
  setPortraitVariantModeValue: (value) => {
    portraitVariantMode = value;
  },
  getNetworkIntroState: () => networkIntroState,
  setNetworkIntroStateValue: (value) => {
    networkIntroState = value;
  },
  setPlayerChoice: (characterId) => {
    playerCharacterChoice = characterId;
    if (characterId !== randomCharacterChoiceId) playerCharacterId = characterId;
  },
  setComputerChoice: (characterId) => {
    computerCharacterChoice = characterId;
    if (characterId !== randomCharacterChoiceId)
      computerCharacterId = characterId;
  },
});

const {
  setFighterPose,
  showFighterCallout,
  showAttackCallout,
  showStatusCallout,
  showResultCallout,
  clearFighterCallouts,
  buildResourceHud,
} = createCombatHudController({
  uiDom: UiDom,
  uiRegistry: UiRegistry,
  colors,
  foodTypes,
  portraitPoseTimers,
  attackCalloutTimers,
  lockedFighterCallouts,
  updateFighterPortraitImage,
  isGameOver: () => gameOver,
  setResourceEls: (nextMap) => {
    resourceEls = nextMap;
  },
});

Object.assign(UiRegistry, {
  applyPortraitCharacter,
  buildCharacterStage,
  buildResourceHud,
  buildRulesContent,
  clearLogoTransition,
  closePortraitLightbox,
  closeRulesModal,
  finishTutorial,
  characterFallbackId,
  characterForId,
  characterList,
  hasCharacterCatalog,
  hasCharacterId,
  hideCharacterStage,
  isLogoTransitionActive,
  isRandomCharacterChoiceId,
  isSelectableCharacterChoiceId,
  isTutorialOpen,
  logoTransitionDirection,
  moveTutorial,
  openPortraitLightbox,
  openRulesModal,
  playStartLogoCountdown,
  renderIntroPortraits,
  renderWinnerPortrait,
  randomCharacterChoiceId,
  selectPortraitOwner,
  setCharacterCatalog,
  setCharacterStageOverlayMode,
  setFighterPose,
  setLastResultShareData,
  setNetworkIntroState,
  setOverlayChromeVisible,
  setResultShareStatus,
  shiftPortraitLightbox,
  shiftPortraitVariantMode,
  shouldShowTutorial,
  showAttackCallout,
  showCharacterStage,
  showLogoTransition,
  showResultCallout,
  showStatusCallout,
  showTutorial,
  clearFighterCallouts,
  updateMatchHistorySharePanel,
  updateResultSharePanel,
});

function emptyStock() {
  return UiRules.emptyStock(UiConfig);
}

function startingStock() {
  if (!gmMode) return emptyStock();
  return Object.fromEntries(
    foodTypes.map((type) => [
      type.id,
      UiGame.clampInitialStock(initialStock[type.id]),
    ]),
  );
}

function startingEnergy() {
  return gmMode
    ? UiGame.clampInitialEnergy(initialEnergy)
    : defaultSettings.initialEnergy;
}

function startingBombs() {
  return gmMode
    ? UiGame.clampInitialBombs(initialBombs)
    : defaultSettings.initialBombs;
}

function foodBonus(stock, typeId, perPoint, maxBonus) {
  return UiRules.foodBonus(stock, typeId, perPoint, maxBonus);
}

function moveMultiplier(stock) {
  return UiRules.moveMultiplier(stock, UiConfig);
}

function movementSpeed(stock) {
  const foodSpeedBonus = moveMultiplier(stock) - 1;
  return gmMode
    ? initialSpeed + foodSpeedBonus
    : initialSpeed * moveMultiplier(stock);
}

function damageMultiplier(stock) {
  return UiRules.damageMultiplier(stock, UiConfig);
}

function attackDamageMultiplier(profile = "big") {
  return UiRules.attackDamageMultiplier(profile, UiConfig);
}

function attackDamage(stock, profile = "big") {
  return UiRules.attackDamage(stock, profile, UiConfig);
}

function areaMultiplier(stock) {
  return UiRules.areaMultiplier(stock, UiConfig);
}

function attackSpeedMultiplier(stock) {
  return UiRules.attackSpeedMultiplier(stock, UiConfig);
}

function attackCooldownMultiplier(stock) {
  return UiRules.attackCooldownMultiplier(stock, UiConfig);
}

function attackStunChance(stock, baseChance = baseAttackStunChance) {
  return UiRules.attackStunChance(stock, UiConfig, baseChance);
}

function moveInterval(stock) {
  return baseStepMs / movementSpeed(stock);
}

function moveIntervalFor(owner, now) {
  const stock = owner === "player" ? playerStock : computerStock;
  const slowUntil = owner === "player" ? playerSlowUntil : computerSlowUntil;
  const speedScale = UiGame.isPlayerAutoControlActive() ? computerBattleSpeed : 1;
  return (moveInterval(stock) * (now < slowUntil ? 2 : 1)) / speedScale;
}

function isMovementStunned(owner, now) {
  return now < (owner === "player" ? playerStunUntil : computerStunUntil);
}

function attackDelay(stock) {
  return UiRules.attackDelay(stock, UiConfig);
}

function attackCooldown(stock, profile = "big", characterId = null) {
  return UiRules.attackCooldown(stock, UiConfig, profile, characterId);
}

function attackProfileCooldown(stock, profile = "big", characterId = null) {
  return UiRules.attackProfileCooldown(stock, UiConfig, profile, characterId);
}

function resetAttackCooldownTracker() {
  return { small: -Infinity, big: -Infinity };
}

function normalizedAttackProfile(profile = "big") {
  return profile === "small" ? "small" : "big";
}

function attackCooldownTrackerFor(owner) {
  return owner === "player" ? lastPlayerAttackMs : lastComputerAttackMs;
}

function lastAttackMsFor(owner, profile = "big") {
  const tracker = attackCooldownTrackerFor(owner);
  if (typeof tracker === "number") return tracker;
  const key = normalizedAttackProfile(profile);
  return Number.isFinite(tracker?.[key]) ? tracker[key] : -Infinity;
}

function setLastAttackMsFor(owner, profile = "big", value = performance.now()) {
  const key = normalizedAttackProfile(profile);
  if (owner === "player") {
    if (!lastPlayerAttackMs || typeof lastPlayerAttackMs !== "object")
      lastPlayerAttackMs = resetAttackCooldownTracker();
    lastPlayerAttackMs[key] = value;
    return;
  }
  if (!lastComputerAttackMs || typeof lastComputerAttackMs !== "object")
    lastComputerAttackMs = resetAttackCooldownTracker();
  lastComputerAttackMs[key] = value;
}

function attackCooldownRemainingMs(
  owner,
  profile = "big",
  now = performance.now(),
) {
  const stock = owner === "player" ? playerStock : computerStock;
  const character = UiRegistry.characterFor(owner);
  const cooldownMs = attackProfileCooldown(stock, profile, character?.id);
  return Math.max(0, cooldownMs - (now - lastAttackMsFor(owner, profile)));
}

function blastRadius(stock) {
  return UiRules.blastRadius(stock, UiConfig);
}

function maxHpForSnake(snakeParts = []) {
  return UiRules.maxHpForSnake(snakeParts, UiConfig);
}

function foodHealAmount() {
  return UiRules.foodHealAmount(UiConfig);
}

function attackFoodCost(profile = "big") {
  return UiRules.attackFoodCost(profile, UiConfig);
}

function attackBombCost(profile = "big") {
  return UiRules.attackBombCost(profile, UiConfig);
}

function highestStockFoodType(stock) {
  const typeId = UiRules.highestStockFoodType(stock, UiConfig);
  return foodTypeById.get(typeId) || null;
}

function hasAttackFoodCost(stock, profile = "big") {
  return UiRules.hasAttackFoodCost(stock, profile, UiConfig);
}

function ammoFor(owner) {
  return owner === "player" ? playerAmmo : computerAmmo;
}

function ammoChargeFor(owner) {
  return owner === "player" ? playerAmmoCharge : computerAmmoCharge;
}

function canAttack(owner, profile = "big") {
  const stock = owner === "player" ? playerStock : computerStock;
  return UiRules.canAttackWithResources(stock, ammoFor(owner), profile, UiConfig);
}

function convertFullEnergyToAmmo(owner) {
  if (ammoChargeFor(owner) < attackNeedTotal || ammoFor(owner) >= maxAmmo)
    return false;
  const now = performance.now();
  if (owner === "player") {
    playerAmmo += 1;
    playerAmmoCharge = 0;
    playerEnergyFlashUntil = now + 1700;
    playerBombFlashUntil = now + 1700;
  } else {
    computerAmmo += 1;
    computerAmmoCharge = 0;
    computerEnergyFlashUntil = now + 1700;
    computerBombFlashUntil = now + 1700;
  }
  return true;
}

function consumeAttackCost(owner, stock, profile = "big") {
  const cost = attackFoodCost(profile);
  const bombCost = attackBombCost(profile);
  const hadFullEnergy = ammoChargeFor(owner) >= attackNeedTotal;
  const hadFullBombs = ammoFor(owner) >= maxAmmo;
  if (profile === "small") {
    const highestType = highestStockFoodType(stock);
    if (highestType)
      stock[highestType.id] = Math.max(0, (stock[highestType.id] || 0) - cost);
  } else {
    foodTypes.forEach((type) => {
      stock[type.id] = Math.max(0, stock[type.id] - cost);
    });
  }
  if (bombCost > 0) {
    if (owner === "player") playerAmmo = Math.max(0, playerAmmo - bombCost);
    else computerAmmo = Math.max(0, computerAmmo - bombCost);
    if (hadFullEnergy && hadFullBombs) {
      convertFullEnergyToAmmo(owner);
    }
  }
}

function foodTypeIds(food) {
  if (Array.isArray(food.types) && food.types.length) return food.types;
  return food.type ? [food.type] : [];
}

function runtimeRulesRng() {
  return {
    next: () => Math.random(),
    int: (max) => Math.floor(Math.random() * max),
    item: (items) => items[Math.floor(Math.random() * items.length)],
  };
}

function collectFood(owner, food) {
  const stock = owner === "player" ? playerStock : computerStock;
  const types = foodTypeIds(food);
  const beforeAmmo = ammoFor(owner);
  const beforeCharge = ammoChargeFor(owner);
  const fighter = {
    stock,
    ammo: beforeAmmo,
    ammoCharge: beforeCharge,
    character: UiRegistry.characterFor(owner),
  };
  UiRules.collectFood(fighter, { ...food, types }, UiConfig, runtimeRulesRng());
  const energyGain = types.includes("black") ? blackFoodEnergy : foodEnergy;
  const shouldFlashEnergy = beforeCharge + energyGain >= attackNeedTotal;
  if (owner === "player") {
    playerAmmo = fighter.ammo;
    playerAmmoCharge = fighter.ammoCharge;
    if (shouldFlashEnergy) playerEnergyFlashUntil = performance.now() + 1700;
  } else {
    computerAmmo = fighter.ammo;
    computerAmmoCharge = fighter.ammoCharge;
    if (shouldFlashEnergy) computerEnergyFlashUntil = performance.now() + 1700;
  }
}

Object.assign(UiRegistry, {
  ammoChargeFor,
  ammoFor,
  attackBombCost,
  attackCooldownRemainingMs,
  attackDamage,
  attackDelay,
  attackFoodCost,
  attackProfileCooldown,
  attackStunChance,
  blastRadius,
  canAttack,
  collectFood,
  consumeAttackCost,
  foodBonus,
  foodHealAmount,
  foodTypeIds,
  formatTime,
  highestStockFoodType,
  isMovementStunned,
  lastAttackMsFor,
  loadBalanceConfig,
  maxHpForSnake,
  moveIntervalFor,
  movementSpeed,
  resetAttackCooldownTracker,
  setLastAttackMsFor,
  startingBombs,
  startingEnergy,
  startingStock,
});

const HexSnakeUICore = Object.freeze({
  buildCharacterStage,
  buildResourceHud,
  buildRulesContent,
  formatTime,
  loadBalanceConfig,
  renderIntroPortraits,
  setOverlayChromeVisible
});

export {
  HexSnakeUICore,
  HexSnakeUICore as uiCore
};
