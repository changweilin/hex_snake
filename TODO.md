# Hex Snake — Active TODO & Project Memory

> 唯一進度與待辦入口（更新：2026-12-31）。已完成項目與歷史紀錄請查 `git log`，不再累加於此檔。

## P0 — 上架阻塞

- [ ] **Google Play Internal Testing**：建立 Play Console internal testing，補齊資料安全、內容分級、截圖與商店欄位，上傳 signed release AAB（細項見 `store/release-checklist.md`）。
- [ ] **iOS Build / TestFlight**（blocked：需 macOS / Xcode / Apple signing 環境）：執行 Xcode build、provisioning 與 TestFlight 驗證。

## P1 — 上架前驗收與條件式待辦

- [ ] **LAN / Wi-Fi 雙真機長測（人工驗收）**：兩台實機長時間測試 reconnect / rejoin 與 guest snapshot 穩定性（自動化已由 `npm run test:network` 覆蓋）。
- [ ] **AI 策略重訓門檻（條件式）**：僅在要推新 AI 策略時重訓；須先解決 `dragon` 負 delta 與 `gu_king` qualified 不足，並通過 `npm run evaluate:strategy-gate`（不直接套用舊版未過關輸出；流程見 `skills/hex-snake-balance/SKILL.md` / `doc/strategy-optimization-sop.md`）。

## P2 — 核心架構、UI 與測試重構

- [x] **記憶與文件精簡**：建立本檔為單一 TODO 入口，提供 `tools/cleanup-obsolete.ps1` 清理過期 SKILL／文件／根目錄 log，並將唯一保留的 `skills/hex-snake-balance/SKILL.md` 對齊最新驗證與 SOP 指令。
- [x] **渲染與演算法快取（第一至五階段）**：`src/render.js` 全數移除每幀 `getBoundingClientRect()` 並實作靜態六角棋盤離屏快取；`src/rules-core.js`、`src/ai.js` 與 `tools/sim-core.js` 同步將 `nearbyOne` 改為 $O(6N)$、`occupiedSignature`／`reachableSpace`／`shortestFoodDistance` 升級為零配置整數 BFS + `Uint32Array` bitset／epoch，且將 `advanceMovementSnake` 與 `terminalMobilityPenalty` 升級為寫入時複製（Copy-on-Write）與 2 條安全路線提前終止。
- [x] **測試流程與 CI 對齊（第一至五階段）**：建立 `tools/test-harness.js`、`tools/check-static.js`、`tools/run-e2e.js`，並行化 `release:check`（Stage 1 改以單一 `check:static` 取代 5 次 npm 冷啟動）、同步升級 `.github/workflows/deploy.yml`，並為 `tools/run-tests.js` 補齊 `--heavy-only`（`test:heavy`）、`--filter=` 與耗時統計。
- [x] **UI 觸控操作精簡與視覺層級升級（第一至五階段）**：修復重複 ID、全數統一繁中標籤（含工具列 `連線`／`託管`）、觸控端隱藏 `Y`/`X` 改 56px 雙圓鍵、設定／GM 升級為「一般／GM」膠囊分頁鈕，並強化 `#startButton` 主 CTA、工具列微互動回饋與數值欄位等寬防抖動（`tabular-nums`）。
- [x] **真實 ES Module 打包與巨石拆檔（第一批）**：導入 `esbuild`（`package.json` `devDependencies`）正式接管 `build.js` 的 JS（`src/main-module.js` → `dist/assets/app.bundle.js` + 真實 VLQ sourcemap）與 CSS（`dist/src/styles.css`）打包，支援 `--mobile` 平台 alias；`src/main.js` 改用原生 ES Module 載入（移除 `Blob` 拼接hack）；修復 `src/game.js` 潛在裸變數 `computerDifficultyInput`；拆解 `src/styles.css`（7 個模組於 `src/styles/`）、`src/render.js`（4045→151 行，6 個模組於 `src/render/`）與 `src/game.js`（6619→1616 行，7 個模組於 `src/game/`）；同步更新 `check-assets.js`、`check-app-readiness.js`、`module-loader-smoke-test.js`、`run-e2e.js`。
- [x] **巨石拆檔收尾**：已完成 `src/ui.js` 全部高內聚 UI 模組拆分（共 7 支子模組於 `src/ui/`：`text-format.js`、`logo-transition.js`、`tutorial.js`、`rules-modal.js`、`result-share.js`、`portraits.js`、`combat-hud.js`），並已淘汰 3 支過渡期 `audit-*` 腳本；所有 `game`／`render`／`ui`／`styles` 核心巨石均已完成模組化。

## P3 — 產品延伸（上架穩定後再做）

- [x] Replay 匯出／匯入與對局摘要分享（每筆重播支援 JSON 匯出，收藏頁支援驗證後匯入 JSON，並納入 smoke test 檢查）。
- [x] 每日挑戰（daily seed，固定每日雙方角色／難度／棋盤／食物／初速，記錄每日勝場與最高分，結束自動還原玩家原本設定）。
- [x] AI vs AI 觀戰聯賽（於自動對弈列提供「聯賽」全角色循環賽排程、即時積分榜與冠軍結算，並由 `npm run test:features` 自動化驗證）。
- [x] Phase 3 WebRTC DataChannel（`src/network/webrtc-transport.js` 傳輸轉接層、`server.js` `webrtc-signal` 房內信令轉發與 `src/network.js` 自動低延遲通道升級／WebSocket 無縫回退皆已完成並納入 `test:features` 與 `test:network`）。

## 常用驗證指令

```powershell
# 靜態與編碼檢查（並行）
node tools/check-static.js

# 單元與連線測試
npm.cmd run test:quick
npm.cmd run test:network

# 完整發布驗證（build 後並行跑全部檢查）
npm.cmd run release:check
```
