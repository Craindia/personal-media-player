# 多媒體播放器－專案開發規格 V0.1

## 1. 專案目標

開發一套供個人使用的跨平台多媒體播放器。

- 將 Windows 電腦中的音檔拖曳匯入軟體。
- 手機端可以取得電腦端匯入的音樂。
- 支援 iPhone，不需要透過 App Store 或 Google Play 發布。
- 支援本地及遠端串流播放。
- 未來支援離線下載，電腦關機時仍可播放已下載的音樂。

目前優先開發音樂播放功能，保留未來擴充影片等其他媒體的可能性。

## 2. 技術架構

| 項目 | 技術 |
| --- | --- |
| 電腦端 | React + Electron |
| 手機端 | React + Vite + PWA |
| 後端 | Node.js + Express |
| 資料庫 | SQLite |
| 音檔儲存 | 本地 File System |
| 音檔資訊解析 | music-metadata |
| 音訊播放 | HTML5 Audio API |
| 鎖定畫面控制 | Media Session API |
| 遠端私人連線 | Tailscale |
| 容器化部署 | Docker Compose |
| 媒體轉碼（選用） | FFmpeg |

## 3. 系統設計原則

- 採用 Monorepo 架構。
- 電腦端與手機端共用後端 API。
- 原始音檔儲存在本地硬碟，不直接存入資料庫。
- 資料庫負責記錄歌曲資訊、檔案路徑、播放清單等資料。
- 音訊串流 API 必須支援 HTTP Range Requests。
- 遠端存取優先使用 Tailscale，不直接公開後端服務。
- 手機端優先採用 PWA，若 iOS 背景播放限制無法滿足需求，再評估原生 App。

## 4. 專案目錄規劃

```text
personal-media-player/
├── apps/
│   ├── desktop/
│   ├── mobile/
│   └── server/
├── packages/
│   ├── ui/
│   ├── api/
│   └── player/
├── storage/
│   ├── music/
│   ├── covers/
│   └── database/
├── docker-compose.yml
├── package.json
├── .env.example
├── .gitignore
└── README.md
```

## 5. 第一階段 MVP

- 拖曳匯入音檔。
- 批次匯入音檔。
- 解析歌曲名稱、歌手、專輯及封面。
- 音樂庫同步。
- 歌曲搜尋。
- 播放與暫停。
- 上一首與下一首。
- 播放進度控制。
- 手機響應式介面。
- PWA 安裝。
- iPhone 背景播放與鎖定畫面控制測試。

## 6. 第二階段功能

- 擴充批次匯入至 MP3、WAV 和 FLAC，儲存原始音訊並讀取內嵌的標題、參與演出者、專輯及封面。檔案格式須與副檔名相符。
- 自訂播放清單依社團、系列、作品名稱及作品內容分層瀏覽，既有清單可重新分類。
- 將音檔匯入及編輯工具集中在獨立分頁，切換分頁時保留播放。
- 遠端串流播放。
- Electron Windows 桌面軟體打包，透過現有 Docker 後端使用共用音樂庫。

本階段取消隨機與循環播放、最愛歌曲、手機離線下載與播放器帳號登入。遠端存取沿用 Tailscale。

## 7. 第三階段功能

- 歌詞顯示。
- 音樂等化器 EQ。
- 播放紀錄及統計。
- 自動監控本地音樂資料夾。
- 其他媒體格式支援（待確認）。

## 8. 初步 API 規格

| Method | Endpoint | 功能 |
| --- | --- | --- |
| GET | /api/songs | 取得歌曲清單 |
| GET | /api/songs/:id | 取得歌曲資訊 |
| POST | /api/songs/upload | 匯入音檔 |
| PATCH | /api/songs/:id | 修改歌曲資訊 |
| DELETE | /api/songs/:id | 刪除歌曲 |
| GET | /api/songs/:id/stream | 串流播放 |
| GET | /api/songs/:id/download | 下載音檔 |
| GET | /api/songs/:id/cover | 取得專輯封面 |

## 9. 開發順序

1. 初始化專案與開發環境。
2. 建立 Express 後端。
3. 建立 SQLite 資料庫。
4. 實作音檔匯入與資訊解析。
5. 實作音訊串流 API。
6. 建立 React 響應式播放器。
7. 進行 iPhone 實機測試。
8. 加入 PWA 支援。
9. 建立 Tailscale 遠端連線。
10. 製作 Electron 電腦版。

## 10. 第一階段驗收標準

將 Windows 電腦中的 MP3 音檔匯入管理介面後，iPhone 能取得歌曲資訊並直接播放，且不需要透過 App Store 安裝。

## 11. Codex 開發指示

- 使用繁體中文進行溝通與說明。
- Git commit 訊息使用繁體中文。
- 採用模組化架構，避免所有功能集中於單一檔案。
- 不將原始音檔、資料庫實體檔案及敏感環境變數提交至 Git。
- 每完成一個開發階段，提供測試方法及驗收標準。
- 維護 README.md 及專案開發進度文件。
- 將上述內容作為初步規格，而非不可修改的最終規格。

## iPhone 主畫面播放小工具

原生 iPhone 播放器透過既有 Tailscale HTTPS 媒體庫播放音訊。中型主畫面小工具提供上一首、播放、暫停及下一首。首版透過 AltStore Classic 安裝於個人 iPhone，免費簽署需定期更新。
