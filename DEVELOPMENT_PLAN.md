# 開發階段與進度

## 階段 0｜初始化

- 已完成目錄盤點、Git 初始化、規格與協作指引、npm workspace 骨架及儲存目錄。
- 本機盤點確認 Git 2.56.1 可用。初次盤點時 nvm 的 Node.js 與 npm shim 無法運作，後續找到可直接執行的 Node.js 26.13.1。Docker、Tailscale 與 FFmpeg 在命令搜尋路徑中未找到。
- 採用 npm workspaces，支援 Node.js 24.x 和 26.x。Docker Compose 排入第二階段。
- 初期由 Windows 瀏覽器開啟同一套響應式介面來匯入音檔，讓 Windows 到 iPhone 的播放流程可先驗收。Electron 外殼與打包依規格於第二階段完成。
- 測試方法為檢查工作區結構、各套件 manifest 與 Git 忽略規則。啟用 Node.js 後，在根目錄執行 `node --version`、`npm --version` 與 `npm ls --workspaces`。
- 已用 `npm ls --workspaces --depth=0` 確認六個 workspace，並用 `git check-ignore` 驗證儲存資料與敏感設定的忽略規則。

## 階段 1｜本地音樂 MVP（已驗收）

- 後端已建立。使用 Node.js 內建 SQLite 模組，實作 MP3 批次匯入、ID3 與封面解析、查詢搜尋、串流和封面 API。上傳暫定每批 20 檔、每檔 50 MiB。
- 已直接使用本機 nvm 安裝目錄中的 Node.js 26.13.1 安裝依賴。整合測試以合成 MP3 資料驗證批次結果、標籤、封面、搜尋、重啟持久化及 HTTP Range。執行方式見 README。
- 已建立 React 響應式音樂庫與播放器，支援拖放、選檔、搜尋、播放和暫停、前後切歌與調整進度。Vite 使用同來源代理轉送 API，螢幕尺寸較窄時會將時間軸移到下一列。
- 前端正式建置通過。在 Windows Chrome 以暫存音樂庫驗證選檔、拖放、搜尋、播放、暫停、切歌、進度控制及 390px 寬度下無水平溢出。
- 使用者已回報 iPhone 同網路音樂庫同步測試成功。
- 已加入主畫面安裝資訊、圖示與 Media Session 播放控制。正式建置可由 Express 同來源提供前端及音樂 API。
- 正式建置及後端整合測試通過。透過 Express 驗證 manifest 和 PNG 圖示，在 Windows Chrome 驗證 Media Session 曲目資訊、播放暫停、切歌與跳轉。
- 2026-12-04，使用者回報已完成 iPhone 實機驗收。本次回報未包含 iOS 版本或逐項測試結果，驗收步驟見 README。

1. 建立 Express、SQLite 結構與遷移，設定音檔、封面及資料庫儲存位置。
2. 實作批次拖曳匯入、標籤和封面解析、音樂庫查詢及搜尋。手機及 Windows 讀取同一份伺服器音樂庫。
3. 實作音訊串流和 HTTP Range，建立共用 API 客戶端及 React 播放介面。
4. 在 iPhone Safari 測試播放與跳轉，再加入 PWA 安裝及 Media Session 控制，在可從 iPhone 信任的 HTTPS 環境驗證。

測試方法為在 Windows 批次匯入有封面、缺少標籤及無效檔案的測試資料，確認匯入結果與搜尋。驗證串流的完整回應 `200`、有效範圍 `206` 及無法滿足的範圍 `416`。在同一網路用 iPhone 測試播放、暫停、切歌、進度、加入主畫面、背景播放及鎖屏控制，記錄 iOS 版本和實測限制。

驗收標準為 Windows 匯入 MP3 後，iPhone 可取得歌曲資訊、搜尋及直接播放，並可透過主畫面開啟。背景播放與鎖屏控制須有實機測試紀錄。

## 階段 2｜私人遠端、離線和桌面發行

優先驗收跨網路音樂庫同步。以 Tailscale Serve 將私有 HTTPS 網址轉送至 Windows 本機 Express，沿用同來源網頁、API 及串流。播放器回到前景或重新連網時會重新取得歌曲清單。

前端建置和後端整合測試已通過。測試確認即使設定對外監聽位址，tailnet 啟動模式仍只使用 `127.0.0.1`，並保留原有的音訊 Range 回應。

Windows 與 iPhone 已加入同一個 tailnet，且已啟用私人 HTTPS Serve。從 Windows 透過 HTTPS 驗證播放器首頁、歌曲清單及 HTTP Range 音訊回應 `206`。

跨網路驗收方法為在 Windows 匯入 MP3，讓 iPhone 關閉 Wi-Fi 並透過 4G/5G 與 Tailscale 開啟 HTTPS 網址，確認新歌出現，並能播放及跳轉。Windows 後端需保持執行。2026-12-05，使用者回報跨網路流程確認無問題。

加入隨機與循環播放、播放清單、最愛、登入驗證、Tailscale 私人遠端串流、手機離線下載及 Electron 打包。已在 Windows 以 Docker Compose 部署，沿用本機儲存目錄與 Tailscale 私人 HTTPS。已驗證容器建置、健康檢查、重啟、HTTPS 首頁及歌曲 API，容器內兩項後端整合測試通過。啟動方式及部署驗收標準見 README。

測試方法為測試不同網路上的登入與串流、切換飛航模式並關閉主機後播放已下載歌曲、重啟後檢查播放清單與最愛，以及在 Windows 安裝桌面成品後匯入音檔。驗收標準為上述流程正常，且後端未公開暴露。

## 階段 3｜進階音樂功能與媒體擴充

依序評估歌詞、EQ、播放紀錄及統計、本地資料夾監控和其他媒體格式。實作前確認格式與資料來源。

測試方法為以固定測試資料比對歌詞顯示和播放統計，在支援裝置驗證 EQ，並測試資料夾新增與變更。驗收標準為本階段選定的功能達成個別規格，既有匯入和串流流程通過回歸測試。
