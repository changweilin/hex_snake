const RenderRuntime = HexSnakeRuntime;
const RenderRootState = HexSnakeState;
const RenderConfig = RenderRootState.config;
const RenderDom = HexSnakeDOM;
const RenderState = RenderRootState.game;
const RenderUI = HexSnakeUI;
const RenderAI = RenderUI.ai;
const RenderGame = HexSnakeRenderGame;
const RenderHooks = HexSnakeRender;
const HexSnakeRenderHooks = RenderHooks;
const RenderPlatform = RenderRuntime.platform;
const RenderReplay = RenderUI.replay;

export {
  RenderRuntime,
  RenderRootState,
  RenderConfig,
  RenderDom,
  RenderState,
  RenderUI,
  RenderAI,
  RenderGame,
  RenderHooks,
  HexSnakeRenderHooks,
  RenderPlatform,
  RenderReplay
};
