# 專案協作指引

- 使用繁體中文溝通、撰寫專案說明與 Git commit 訊息。
- 以 `PROJECT_SPEC.md` 為初步規格，以 `DEVELOPMENT_PLAN.md` 為階段與進度紀錄。若實作需要調整規格，記錄原因與影響，並同步更新相關文件。
- 按目前階段開發。每完成一個階段，更新 `README.md` 和 `DEVELOPMENT_PLAN.md`，列出測試方式、實際結果及驗收標準。
- 保持模組邊界。Electron 放在 `apps/desktop`，響應式 Web 與 PWA 放在 `apps/mobile`，Express、SQLite 與檔案儲存放在 `apps/server`。共用介面、API 客戶端及播放邏輯依序放在 `packages/ui`、`packages/api`、`packages/player`。
- 電腦端和手機端使用同一套 API。SQLite 保存中繼資料與儲存路徑，音檔和封面保存於檔案系統。修改串流邏輯時驗證完整回應、部分回應及無效範圍。
- 原始音檔、實體資料庫及敏感環境變數不得提交至 Git。測試使用可合法分享的測試資料，環境變數範例只放非敏感值。
- 私人遠端連線採 Tailscale。iPhone 的背景播放與鎖屏控制以實機結果為準，記錄 iOS 版本和測試情境。
