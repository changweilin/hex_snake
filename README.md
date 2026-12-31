# Hex Snake

## 1) 專案標題與簡介 (Title & Description)

`Hex Snake` 是一個在 HTML/CSS/JavaScript 打底下的網頁遊戲專案，核心玩法是「**六角格蜂巢棋盤**」上的蛇對戰。

遊戲支援：

- 角色選擇、角色對話／立繪資產動態載入
- 人機對戰（P1 vs P2）、技能訓練、每日挑戰（固定每日種子）與 AI 觀戰聯賽
- 進階控制設定（方向鍵綁定、特殊技能按鍵、左手模式、設定配置檔）
- 食物／資源系統、攻擊蓄力與冷卻機制、生命值與回合統計
- 回放系統、重播封存、JSON 重播匯出／匯入、設定與戰績快取（`localStorage` / Capacitor Preferences）
- LAN / Wi-Fi 房間連線、QR Code 邀請、Host / Guest 對戰與本機 WebSocket relay
- AI 策略資料與模擬調參工作流（`tools/`）

前端入口為 `index.html`，開發模式由 `src/main.js` 載入原生 ES Module（`src/main-module.js`），正式建置由 `build.js` 透過 `esbuild` 打包為 `dist/assets/app.bundle.js`（附 VLQ sourcemap）與 `dist/src/styles.css`。

專案進度、發布控管與待辦事項統一維護於 [`TODO.md`](TODO.md)。

## 2) 核心功能特性 (Features)

### 遊戲體驗

- 六角格地圖的蛇行進與食物收集
- P1/P2 狀態列（生命條、加速倍率、勝利指標、最佳紀錄）
- 小技/大技與攻擊冷卻提示
- 角色能力、勝負台詞、立繪切換流程

### 角色與資源系統

- `data/characters.json` 定義角色（名稱、外觀、技能、故事與結果台詞）
- `data/balance.json` 定義難度參數、速度、食物、傷害、攻擊與生命回補邏輯
- 遊戲啟動/重開時會套用預設角色與平衡參數

### AI 與模擬工具

- `tools/` 提供策略優化、模擬、對戰、回放與 QA 的腳本
- 支援快速測試：`npm run test:quick`、`npm run test:smoke`
- 支援完整模擬與策略實驗：`npm run simulate`、`npm run optimize:strategy`、`npm run simulate:ai-cross`、`npm run evaluate:strategy-gate`

### 建置與部署

- `npm run build` 會將執行期資源複製至 `dist/`
- 打包過程會：
  - 僅納入執行期需要的 `src/data/assets` 資源
  - 產生 `dist/build-asset-manifest.json`
  - 可透過 `HEX_SNAKE_DIST_BUDGET_MB` 控制 `dist/` 大小上限
- `.github/workflows/deploy.yml` 提供 GitHub Pages 部署流程

## 3) 系統需求與安裝步驟 (Prerequisites & Installation)

### 系統需求

- Node.js 18+（建議 20）
- npm
- PowerShell（Windows）或 Bash（Linux/macOS）

### 安裝步驟

```powershell
cd C:\Users\user\Documents\app\hex_snake
npm install
```

```bash
cd /path/to/hex_snake
npm install
```

> 使用既有 `package-lock.json` 的環境可改用 `npm ci`（更貼近 CI 行為）。

## 4) 快速上手與使用範例 (Quick Start / Usage)

### 開發模式（立即啟動）

```bash
npm run dev
```

- 預設網址：`http://localhost:6287`
- 預設主機：`0.0.0.0`
- 可指定埠號：

```bash
PORT=3000 npm run dev
```

```powershell
$env:PORT=3000
npm run dev
```

### 本機打包與測試靜態版

```bash
npm run build
npm start
```

`npm start` 會以 `dist/` 作為靜態根目錄（`--dist`）。

### Android App 建置與簽章

```bash
npm run android:build:debug
npm run android:bundle:release
```

- debug APK：`android/app/build/outputs/apk/debug/app-debug.apk`
- release AAB：`android/app/build/outputs/bundle/release/app-release.aab`

正式上傳 Google Play 前，需提供 Android upload keystore。可複製 `android/signing.properties.example` 為 `android/signing.properties`，或在 CI 設定下列環境變數：

```text
HEX_SNAKE_ANDROID_KEYSTORE_FILE
HEX_SNAKE_ANDROID_KEYSTORE_PASSWORD
HEX_SNAKE_ANDROID_KEY_ALIAS
HEX_SNAKE_ANDROID_KEY_PASSWORD
```

`android/signing.properties` 與 keystore 檔案已被 `.gitignore` 排除。需要強制檢查簽章資料時執行：

```bash
npm run android:bundle:signed
```

### 常用指令

```bash
npm run check:static
npm run test:quick
npm run test:features
npm run test:network
npm run test:e2e
npm run release:check
npm run test
npm run test:heavy
npm run simulate
npm run simulate:run
npm run simulate:jobs
npm run simulate:scheduled
npm run tune:balance
npm run tune:ai-strategy
npm run optimize:strategy
npm run reports:dashboard
npm run reports:dashboard:serve
```

### 建議遊玩流程（快速）

1. 執行 `npm run dev`
2. 開啟 `http://localhost:6287`
3. 點擊「開始」、「每日挑戰」、「自動對弈」或「技能訓練」開局
4. 進入設定可調整：
   - 難度
   - 角色
   - 按鍵綁定與控制模式

## 5) 專案架構說明 (Project Structure)

```text
.
├─ index.html              # 遊戲頁面、DOM 結構、載入器入口
├─ server.js               # 本機靜態伺服器（支援 --dist、PORT、HOST）
├─ build.js                # esbuild 正式打包腳本（輸出 dist/、資源清單與大小檢查）
├─ TODO.md                 # 專案進度、待辦與發布主控入口
├─ package.json            # Scripts / 套件依賴定義
├─ package-lock.json
├─ dist/                   # 打包輸出（可選，通常由 CI/發佈使用）
├─ src/                    # 遊戲核心 ES Modules
│  ├─ main.js              # 載入進度與原生 ES Module 啟動器
│  ├─ main-module.js       # 正式建置入口（供 esbuild 打包）
│  ├─ game.js + game/      # 遊戲主控與子模組（對戰、HUD、每日挑戰、觀戰聯賽等）
│  ├─ render.js + render/  # 六角棋盤離屏快取與技能特效渲染模組
│  ├─ ui.js + ui/          # 介面、教學、規則、立繪與結算分享模組
│  ├─ styles.css + styles/ # 模組化樣式（基礎、覆蓋層、戰報、側欄、響應式）
│  ├─ network.js + network/# LAN WebSocket 連線與離線 QR Code 產生器
│  ├─ replay.js + replay/  # 重播錄製、播放與 JSON 匯出／匯入編解碼器
│  ├─ ai.js / rules-core.js# AI 決策與共用六角格核心演算法
│  └─ state.js / dom.js / characters.js / audio.js / stats.js
├─ data/                   # 遊戲資料（JSON）
│  ├─ characters.json
│  ├─ balance.json
│  ├─ high-ai-strategies.json
│  └─ extreme-ai-strategies.json
├─ assets/                 # 視覺素材與音訊
│  ├─ logos/
│  ├─ portraits/
│  ├─ audio/
│  └─ screenshots/
├─ tools/                  # AI 調參、模擬、靜態檢查與回歸測試工具
│  ├─ check-static.js
│  ├─ feature-extensions-test.mjs
│  ├─ run-e2e.js
│  ├─ run-release-check.js
│  ├─ run-tests.js
│  └─ sim-core.js / tune-*.js / ...
├─ doc/                    # 設計規格與策略 SOP 文件
│  ├─ character-move-details.md
│  ├─ character-voice-design.md
│  ├─ deploy-relay-render.md
│  └─ strategy-optimization-sop.md
├─ store/                  # 商店上架草稿、隱私政策與發布檢核表
├─ reports/                # 模擬/訓練結果輸出與歷程快照
├─ .github/
│  └─ workflows/
│     └─ deploy.yml        # GitHub Pages CI/CD
└─ README.md
```

## 6) 授權條款 (License)

本專案採用 **Apache License 2.0**。  
授權重點（簡版）：

- 可自由使用、修改、發佈及商用
- 需保留原始版權與授權聲明
- 修改後須註明變更
- 若有修改並分發衍生作品，需包含相同授權

完整條文請參考官方版本：<https://www.apache.org/licenses/LICENSE-2.0>  
建議在專案根目錄新增 `LICENSE` 檔，並放入 Apache 2.0 全文以完整對外釋出。
