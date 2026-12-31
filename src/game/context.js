const GameControls = HexSnakeControls;
const GameRuntime = HexSnakeRuntime;
const GameRootState = HexSnakeState;
const GameConfig = GameRootState.config;
const GameRuntimeState = GameRootState.game;
const GamePresentationState = GameRootState.ui;
const GameUI = HexSnakeUI;
const GameRules = globalThis.HexSnakeRules;
const GameDom = HexSnakeDOM;
const { keyLabel, normalizeAutoBattleSpeed, normalizeKey } = GameControls;
const Dom = GameDom;
const GameAI = GameUI.ai;
const GameAbout = GameUI.about;
const GameAudio = GameUI.audio;
const GameNetwork = GameUI.network;
const GameReplay = GameUI.replay;
const GameRender = HexSnakeRender;
const GameRenderGame = HexSnakeRenderGame;
const GameStats = GameUI.stats;
const GamePlatform = GameRuntime.platform;
const GameStorage = GameRuntime.storage;

export {
  GameControls,
  GameRuntime,
  GameRootState,
  GameConfig,
  GameRuntimeState,
  GamePresentationState,
  GameUI,
  GameRules,
  GameDom,
  keyLabel,
  normalizeAutoBattleSpeed,
  normalizeKey,
  Dom,
  GameAI,
  GameAbout,
  GameAudio,
  GameNetwork,
  GameReplay,
  GameRender,
  GameRenderGame,
  GameStats,
  GamePlatform,
  GameStorage
};
