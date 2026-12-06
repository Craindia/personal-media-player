# 個人多媒體播放器

從 Windows 匯入音樂，並以 iPhone 的 Safari 或主畫面 Web App 播放。第一階段的本地音樂 MVP 已完成 iPhone 實機驗收。

- [專案規格](PROJECT_SPEC.md)
- [開發階段與進度](DEVELOPMENT_PLAN.md)
- [協作指引](AGENTS.md)

根目錄以 npm workspaces 管理 `apps/*` 與 `packages/*`。本機開發使用 Node.js 24.x 或 26.x 與隨附的 npm。可用 `node --version` 與 `npm --version` 確認目前使用的版本。

## 使用播放器

底部浮動導覽提供「立即收聽」、「媒體庫」、「匯入與編輯」和「設定」。「立即收聽」依序顯示最近聽過的作品、最近新增和我的最愛，三區皆可橫向滑動。分別按作品最近開啟、作品內最近匯入曲目及作品或其曲目最近收藏的順序排列。媒體庫頂端依序為「作品」、「社團」、「聲優」、「我的最愛」和「下載」。「作品」以卡片顯示所有作品，點卡片即可查看曲目。「下載」目前為空。若要儲存原始音檔，可從曲目選單選擇「下載原始音檔」。切換分頁時，底部播放控制會保留。「設定」目前預留。

點作品卡片封面右下角的愛心，可收藏或取消收藏整個作品。「媒體庫 → 我的最愛」分別顯示收藏的作品和單曲。「立即收聽」的我的最愛則會收錄直接收藏的作品，以及有收藏曲目的作品。

長按或右鍵點選作品卡片，可開啟編輯選單。選擇「刪除」並確認後，會永久刪除作品與其中的歌曲。這些歌曲也會從其他播放清單和我的最愛移除。

「匯入與編輯」右上方可進入「播放清單管理」，集中查看曲目數量和總長度，並新增、編輯分類或刪除作品清單。

設定作品卡片封面後，其中沒有獨立封面的曲目會以作品封面顯示。日後更換作品封面時，這些曲目的顯示也會同步更新。

在「設定」開啟「防窺視」，作品卡片、曲目封面、封面編輯預覽與系統媒體控制都會暫時使用預設兔子圖案。此開關儲存在目前的瀏覽器，關閉後會恢復顯示。

在觸控裝置上，於底部播放列或完整播放器左滑可播放下一首，右滑可播放上一首。在媒體庫內左右滑會依作品、社團、聲優、我的最愛、下載的順序切換分頁。

「聲優」依曲目的聲優資料顯示一人一卡。同一首曲目有多位聲優時，音樂庫會將作品列在每位聲優名下。點聲優卡片可查看已分類且有該聲優參與的作品。拖曳圖片到聲優卡片可直接新增或替換封面。

底部播放列顯示封面縮圖、目前曲名與作品名稱，右側可播放或暫停。超出顯示空間的曲名或作品名稱會各自水平滾動。點歌曲區可展開完整播放器，使用大封面、進度條、切歌及前後跳轉 20 秒。手機可按住封面往下拖曳收合，電腦可按左上方收合按鈕。展開與收合時會保留曲目和進度。有影像的 MP4 或 M4V 可點影片右下角的「全螢幕」，退出後會回到完整播放器並接續進度。進入全螢幕後，影片底部會顯示簡易控制列與退出圖示約兩秒。點一下影片可再次顯示或收起控制。手機可從影片中央朝畫面下緣滑動，退出全螢幕。

### Windows 桌面版

啟動 Docker Desktop 並確認播放器容器正在執行，再執行 `PersonalMediaPlayer-Setup-0.1.0-x64.msi`。安裝後可從開始功能表開啟 Personal Media Player。桌面版透過 `http://127.0.0.1:3001/` 使用同一份音樂庫，iPhone 仍透過既有 Tailscale 網址連線。

在專案根目錄執行 `npm ci` 與 `npm run build:desktop`，可在 `apps/desktop/release/` 產生 Windows x64 安裝檔。使用 `npm run dev:desktop` 可直接開啟開發版桌面視窗，驗證是否能讀取現有音樂庫、選檔和播放。

目前的安裝檔未簽章。若 Windows 的 Smart App Control 封鎖程式，正式發行須使用受信任的程式碼簽章。打包設定略過本機政策封鎖的 WiX ICE 自動驗證，實際安裝與啟動需另行驗收。

設定受信任的簽章憑證或簽章服務後，在專案根目錄執行 `npm run build:desktop:signed`。簽章版會輸出至 `apps/desktop/release/signed/`，無法簽章時建置會失敗。安裝前以 PowerShell 的 `Get-AuthenticodeSignature` 分別檢查 MSI 與 `win-unpacked/Personal Media Player.exe`，確認兩者的狀態皆為 `Valid`。簽章憑證、私密金鑰及登入資料應透過簽章工具或安全的本機設定提供。

### Windows 瀏覽器開發模式

在專案根目錄安裝依賴並啟動後端：

```powershell
npm ci
npm run dev:server
```

保持後端執行，在另一個 PowerShell 視窗切到專案根目錄：

```powershell
npm run dev:mobile
```

開啟 [音樂庫](http://127.0.0.1:5173)。可以拖曳 MP3、WAV、FLAC、MP4 或 M4V，或按「選擇檔案」批次匯入。點歌曲即可播放，底部可暫停、切換上一首或下一首及調整進度。切歌順序以選取歌曲當下的搜尋結果為準。其他裝置匯入、刪除歌曲或修改播放清單時，開著的頁面會自動更新。頁面回到前景或重新連線時也會重新同步。

播放器會讀取音檔內可辨識的標題、參與演出者、專輯與 JPEG、PNG 或 WebP 封面。多位演出者會一起顯示，也可用任一演出者搜尋。缺少標題時使用檔名。WAV 可透過內嵌 ID3 提供封面，檔案缺少封面時會顯示預設圖示。

長按歌曲或按曲目右側的「⋯」，可加入或移出「我的最愛」、加入既有或新建的作品，或確認後刪除歌曲。原「稍後觀看」的歌曲會出現在「我的最愛」。在「社團」依序選擇社團、系列及作品名稱，即可瀏覽該作品內容。原有清單保留於「未分類」，可在電腦點「編輯作品分類」補上社團及系列。從清單移除只影響該清單，刪除歌曲則會從音樂庫及所有清單移除，並刪除對應音檔和封面。

在「匯入與編輯」分頁可匯入音檔，或在編輯工具選擇已匯入的歌曲。從曲目「⋯」選「編輯歌曲資料」可直接前往此分頁。可修改標題、參與演出者、專輯，以及上傳、更換或移除封面。將圖片拖到封面預覽區或選擇檔案，即可預覽。封面支援 JPEG、PNG、WebP，每張最多 10 MiB。儲存後會同步至其他裝置及正在播放的曲目，資料保存於音樂庫，原始音檔內容保持原樣。

在「匯入與編輯」的編輯工具切到「批次編輯」，可選擇一個作品、全部歌曲或「我的最愛（單曲）」。勾選聲優或專輯即可套用整份清單，勾選後留空可清除。歌曲封面可保留、更換或移除，更換時可拖曳圖片或選擇檔案。展開「逐首修改歌曲標題」可一次儲存多首改名。歌曲的資料會同步反映在所有包含該歌曲的清單。

每批匯入成功後可在視窗中依序選擇或新增社團、系列和作品名稱，一次將成功匯入的歌曲加入同一個作品。按「稍後分類」會先把歌曲留在音樂庫。在「社團」分頁依序點社團卡片、系列卡片和作品卡片，即可查看該作品的曲目。將一張 JPEG、PNG 或 WebP 圖片拖到任一層卡片，即會新增或替換封面。每張圖片最多 10 MiB。

媒體庫曲目依碟片與音軌編號排序。同一碟的音軌 0 排在音軌 1 前。沒有音軌編號的曲目排在後面，依名稱的數字順序排列，例如「章節 2」在「章節 10」前。新歌匯入後清單會自動更新。

## 在同一個 Wi-Fi 測試 iPhone

在信任的私人網路上，用 `ipconfig` 找出 Windows Wi-Fi 介面的 IPv4 位址。保留後端視窗，將前端改為監聽該位址。例如 Windows 位址為 `192.168.1.23`：

```powershell
npm run dev:mobile -- --host 192.168.1.23
```

在同一個 Wi-Fi 的 iPhone Safari 開啟 `http://192.168.1.23:5173`，以實際位址替換範例。若 Windows 防火牆詢問，允許私人網路存取。確認能看到 Windows 匯入的歌曲、播放、切歌及調整進度。

## 安裝至 iPhone 主畫面

建議使用正式建置的網址安裝。停止原本的後端後，在 Windows 專案根目錄執行下列指令，並將 IPv4 換成你的 Windows Wi-Fi 位址。

```powershell
npm run build:mobile
$env:HOST = '192.168.1.23'
npm run start:server
```

Express 會同時提供網頁、API 和音訊。保持服務執行，在同一個私人 Wi-Fi 的 iPhone Safari 開啟 `http://192.168.1.23:3000`。若後端有自訂 `PORT`，請一併替換連接埠。使用 Safari 的分享選單選擇「加入主畫面」，若顯示「以網頁 App 開啟」則保持開啟，再按「新增」。安裝後從主畫面圖示開啟。 [Apple iPhone 使用手冊](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)

### iPhone 實機驗收

1. 從主畫面圖示開啟，確認以獨立視窗顯示並取得歌曲清單。
2. 播放一首有標籤和封面的 MP3，返回主畫面，再鎖定 iPhone。確認音樂是否繼續播放。
3. 在鎖定畫面或控制中心確認曲名、歌手、封面及播放或暫停。選擇清單中間一首歌，確認上一首與下一首。如果顯示進度控制，一併測試跳轉。
4. 記錄 iOS 版本、開啟方式，以及哪些控制可用。若內網 HTTP 的結果受限，在 iPhone 信任的同來源 HTTPS 入口重測。

建議用 Tailscale HTTPS 網址驗證鎖屏封面。播放器將目前的歌曲封面等比例置中裁切為 512 × 512 JPEG，提供給系統媒體控制。沒有封面或圖片載入失敗時使用播放器圖示。鎖定畫面與控制中心須分別檢查，並記錄系統版本和開啟方式。

此階段的 Web App 透過 Wi-Fi 串流，播放時 Windows 後端需保持執行。驗收結束後可按 `Ctrl+C` 停止服務，再以 `Remove-Item Env:HOST` 清除目前視窗的設定。

## 跨網路同步與播放

Windows 和 iPhone 安裝 Tailscale，登入並加入同一個私人 tailnet。手機端的播放器仍由 Safari 或主畫面開啟。透過這個入口可以查詢、播放及匯入歌曲，請只讓有權存取音樂庫的 tailnet 成員連線。 [Tailscale 安裝指南](https://tailscale.com/docs/install)

1. 停止原本的後端，在專案根目錄建置並啟動播放器。

   ```powershell
   npm run build:mobile
   npm run start:tailnet
   ```

   啟動後會顯示 `http://127.0.0.1:3000`。這個指令固定監聽 Windows 本機，即使之前設定過內網 `HOST` 也可使用。Windows 上可直接開啟該網址匯入歌曲。

2. 在另一個系統管理員 PowerShell 視窗啟用私人 HTTPS 入口。若後端顯示其他連接埠，請替換 `3000`。第一次啟用若出現同意連結，依提示開啟 tailnet 的 HTTPS 功能。 [Tailscale Serve 指令](https://tailscale.com/docs/reference/tailscale-cli/serve)

   ```powershell
   tailscale serve --bg http://127.0.0.1:3000
   tailscale serve status
   ```

3. 確認輸出顯示僅供 tailnet 存取，並在 iPhone Safari 開啟輸出中的 `https://...ts.net`。若要從主畫面使用，請將這個 HTTPS 網址加入主畫面。
4. 驗收時讓 iPhone 關閉 Wi-Fi，使用 4G/5G 並保持 Tailscale 連線。在 Windows 匯入一首新歌，回到 iPhone 播放器或點「重新整理」，確認新歌出現、可以播放且能跳轉進度。

Windows 需保持開機並執行播放器後端。跨網路同步是從同一份 Windows 音樂庫讀取最新清單；離線下載另列於第二階段。停止 HTTPS 轉送可在系統管理員 PowerShell 執行 `tailscale serve --https=443 off`。 [Tailscale Serve 停用方式](https://tailscale.com/docs/reference/tailscale-cli/serve)

## API 與測試

後端預設監聽 `127.0.0.1:3000`，執行資料保存在 `storage/`。可依 `.env.example` 建立根目錄的 `.env` 來調整主機、連接埠及儲存位置。

```powershell
curl.exe http://127.0.0.1:3000/api/health
curl.exe -F "files=@C:/path/song.mp3" -F "files=@C:/path/another.mp3" http://127.0.0.1:3000/api/songs/upload
curl.exe "http://127.0.0.1:3000/api/songs?q=artist"
npm test --workspace @personal-media-player/server
npm run build:mobile
```

每次可上傳最多 20 個 MP3、WAV、FLAC、MP4 或 M4V，應用程式不設單檔大小上限。從曲目清單點選 MP4 或 M4V 會展開完整播放器，有影像時會顯示影片畫面，無聲影片也可播放。檔案保留原始編碼，播放支援取決於裝置瀏覽器。回應的 `results` 依照上傳順序提供歌曲資訊或錯誤。歌曲資訊包含 `streamUrl`、`mediaType`，有封面時也包含 `coverUrl`。可對串流網址加入 `Range: bytes=0-1023` 檢查部分回應。整合測試涵蓋標籤、封面、重啟持久化及 `200`、`206`、`416` 串流回應。
# -

## 用 Docker Compose 執行正式版

在 Docker Desktop 啟動後，從專案根目錄執行。

```powershell
docker compose up -d --build --wait
docker compose ps
```

容器會建置並提供前端與 API，音檔、封面及 SQLite 使用本機的 `storage/`。Windows 本機入口為 `http://127.0.0.1:3001/`。使用私人遠端連線時，將 Windows 的 Tailscale Serve 指向這個入口。

```powershell
tailscale serve --bg http://127.0.0.1:3001
docker compose exec -T player npm test --workspace @personal-media-player/server
```

驗收時確認容器狀態為 `healthy`、私人 HTTPS 首頁和歌曲 API 可用，並在重啟容器後重新查詢音樂庫。此電腦已驗證建置、容器重啟、HTTPS 首頁與歌曲 API，容器內兩項後端測試通過。
