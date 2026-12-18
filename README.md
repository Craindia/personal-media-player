# 個人多媒體播放器 1.0

**基本功能完善**

這是一個可部署在自己電腦上的私人音樂與影片庫。把音檔或影片匯入主機後，可以在手機、平板或另一台電腦的瀏覽器播放。所有裝置使用同一份媒體庫，新增曲目、修改資料或調整收藏後，開著的頁面會自動更新。

播放器支援 MP3、WAV、FLAC、MP4、M4V、TS、M2TS，可用作品、社團、系列和聲優整理收藏。常用功能包含封面設定、單首與批次編輯、影片全螢幕和防窺視。

## 如何使用

「匯入與編輯」也支援 JPG／JPEG、PNG、UTF-8 TXT 和 PDF。匯入後可和音樂、影片一起分類到作品卡片。點進作品再選擇檔案即可預覽。PDF 也可開新分頁，四種格式都可下載原檔。

### 匯入檔案與建立作品

1. 打開底部的「匯入與編輯」，按「選擇檔案」，或在電腦上把檔案拖到匯入區。每批最多 20 個檔案，應用程式沒有設定單檔大小上限。
2. 播放器會讀取檔案內可辨識的標題、聲優、專輯、封面與音軌編號。缺少標題時會使用檔名。新匯入的 MP4 或 M4V 若有影片畫面且沒有內嵌封面，會自動擷取一張畫面當作封面，之後仍可手動更換。
3. 匯入完成後，在分類視窗依序選擇或新增「社團 → 系列 → 作品名稱」，可一次將這批曲目加入同一個作品。按「稍後分類」可先把曲目留在音樂庫。
4. 到「音樂庫 → 作品」，點作品卡片查看曲目。曲目依碟片與音軌編號排列，音軌 0 排在最前面。未編號的曲目依名稱按數字順序排列，例如「章節 2」在「章節 10」前。

### 編輯曲目與封面

- **單首編輯**：在「匯入與編輯 → 編輯工具 → 單首編輯」選擇曲目，即可修改標題、聲優、專輯與封面。封面可拖曳或選擇檔案。
- **批次編輯**：在編輯工具切換到「批次編輯」，點選作品、「全部歌曲」或「我的最愛（單曲）」卡片。卡片區最多顯示三排，可往下捲動。
  1. 勾選要套用的「聲優」或「專輯」欄位。勾選後留空會清除該欄位。
  2. 歌曲封面可保留、整批更換或移除。展開「逐首修改歌曲標題」可在同一份表單改多首歌名。
  3. 按儲存後會一次套用。未選擇修改的欄位保留原值。
- **作品封面**：在電腦上把 JPEG、PNG 或 WebP 拖到作品卡片，即可設定封面。每張圖片最多 10 MiB。作品內沒有獨立封面的曲目會使用作品封面。社團、系列與聲優卡片也支援拖曳設定封面。

編輯內容保存在音樂庫，原始音檔和影片保持原樣。

### 收藏、管理與播放

- **立即收聽**顯示最近聽過的作品、最近新增和我的最愛。點作品封面的愛心可切換收藏。長按單首曲目可開啟曲目選單，加入收藏或播放清單。
- **播放清單管理**位於「匯入與編輯」右上方，可新增、編輯分類及刪除作品。也可長按作品卡片開啟刪除選單。確認刪除作品後，作品和其中的曲目會永久移除，其他清單裡的相同曲目也會移除。
- **播放與手勢**：點曲目開始播放，點底部播放列展開完整播放器。兩種播放器均可左滑切到下一首、右滑回上一首。音樂庫也可左右滑切換分類。
- **影片**：點選 MP4、M4V、TS 或 M2TS 可開啟影片，點右下角圖示切換全螢幕。點影片可顯示底部控制列。TS 和 M2TS 匯入時會建立 H.264／AAC 的 MP4 播放版本並擷取封面。較長的影片需要轉檔時間，原始檔仍可下載。
- **防窺視**：在「設定」開啟後，作品與曲目封面會暫時換成兔子圖案，系統媒體控制也會使用兔子封面。關閉後恢復原封面。設定保存在目前的瀏覽器。
- **下載**：可從曲目選單下載原始檔案。「音樂庫 → 下載」目前保留，播放器尚無內建離線媒體庫。

## 安裝與部署

以下以一台 Windows 電腦作為主機。Docker Desktop 負責建置和執行網站，Tailscale Serve 提供同一個私人網路內的 HTTPS 網址。

### 1. 準備所需軟體

| 軟體 | 版本與用途 | 官方下載或安裝說明 |
| --- | --- | --- |
| Git for Windows | 2.56.1.windows.2 為本專案驗證環境版本，用來 clone 與更新專案 | [Git for Windows](https://git-scm.com/install/win) |
| WSL 2 | Docker Desktop 的 Windows WSL 後端需 WSL 2.1.5 以上 | [Microsoft WSL 安裝指南](https://learn.microsoft.com/zh-tw/windows/wsl/install) |
| Docker Desktop | 驗證環境為 Docker Desktop 4.99.0，內含 Docker Engine 29.9.3 與 Docker Compose 5.7.0。安裝官方目前支援的穩定版即可 | [Docker Desktop Windows 下載與系統需求](https://docs.docker.com/desktop/setup/install/windows-install/) |
| Tailscale | Windows 主機以 1.106.4 驗證；主機與觀看裝置可安裝各平台目前的穩定版 | [Windows](https://tailscale.com/download/windows) · [iPhone／iPad](https://tailscale.com/download/ios) · [其他平台](https://tailscale.com/download) |

若 Windows 尚未安裝 WSL，開啟系統管理員 PowerShell，執行下列指令。若 Windows 要求重新啟動，重開後再安裝 Docker Desktop。

```powershell
wsl --install
wsl --update
wsl --version
```

啟動 Docker Desktop，使用 WSL 2 後端與 Linux 容器。確認 `git --version`、`docker --version`、`docker compose version` 均可執行。使用 Docker 部署時，Node.js 24 已包含在容器內。

### 2. Clone 專案

使用 PowerShell 切到你想存放專案的位置，再執行以下指令。如果 GitHub 要求登入，使用具有專案存取權的帳號。

```powershell
git clone https://github.com/Craindia/personal-media-player.git
cd personal-media-player
```

接下來的 Docker 指令都在包含 `docker-compose.yml` 的專案根目錄執行。

### 3. 啟動 Docker 並確認主機可開啟

```powershell
docker compose up -d --build --wait
docker compose ps
curl.exe -fsS http://127.0.0.1:3001/api/health
```

第一次會下載基底映像並建置網站。看到 `player` 為 `healthy`，且健康檢查回傳 `{"status":"ok"}` 後，可從 Windows 主機開啟[本機播放器](http://127.0.0.1:3001/)。

Docker 將服務綁在主機的 `127.0.0.1:3001`。音檔和影片保存在專案的 `storage/music/`，封面在 `storage/covers/`，曲目、作品與收藏資料保存在 `storage/database/library.sqlite`。重建容器會沿用這份資料。需要備份時，先執行 `docker compose stop`，複製整個 `storage/` 後再執行 `docker compose up -d`。

### 4. 用 Tailscale 建立私人 HTTPS 網址

1. 在 Windows 主機和手機或另一台電腦開啟 Tailscale，登入並確認兩台裝置都連上同一個私人 tailnet。
2. 在 Windows 主機的 PowerShell 執行：

   ```powershell
   tailscale serve --bg http://127.0.0.1:3001
   tailscale serve status
   ```

   若找不到 `tailscale` 指令，可改用下列完整路徑：

   ```powershell
   & 'C:\Program Files\Tailscale\tailscale.exe' serve --bg http://127.0.0.1:3001
   & 'C:\Program Files\Tailscale\tailscale.exe' serve status
   ```

3. 首次使用若出現啟用 HTTPS 的連結，依終端機指示完成設定，再重跑 `tailscale serve status`。確認輸出顯示 tailnet 內可用的 `https://…ts.net` 網址，以及後端指向 `http://127.0.0.1:3001`。這套部署使用的是私人 Serve 入口。 [Tailscale Serve 官方文件](https://tailscale.com/docs/reference/tailscale-cli/serve)

### 5. 在手機或另一台電腦開啟並驗證同步

1. 在第二台裝置保持 Tailscale 已連線，用瀏覽器開啟上一節顯示的 HTTPS 網址。兩台裝置都先開著播放器。
2. 在 Windows 主機匯入一首測試曲目，並加入測試作品。讓第二台裝置停留在「音樂庫 → 作品」，確認作品自動出現，再點進去播放與拖曳進度。
3. 在第二台裝置點作品的愛心。回到 Windows 主機確認收藏狀態也自動更新。若另一台裝置稍早離線，重新連線或讓頁面回到前景後會再次同步。
4. 在 iPhone 上，可用 Safari 開啟同一個 HTTPS 網址，從分享選單按「加入主畫面」。若出現「以網頁 App 開啟」，將它開啟後再按「新增」。 [Apple iPhone 使用手冊](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/ios)

跨網路播放時，Windows 主機須保持開機，Docker Desktop、播放器容器與 Tailscale 也須持續執行。各裝置共用主機的音樂庫和收藏資料，播放進度各自控制，防窺視開關依瀏覽器設定。

### 更新與排查

```powershell
git pull
docker compose up -d --build --wait
```

- 本機開不起來時，確認 Docker Desktop 正在執行，並用 `docker compose ps` 和 `docker compose logs --tail 100 player` 檢查容器。
- 本機可開、手機無法連線時，確認使用 `tailscale serve status` 顯示的 HTTPS 網址，且兩台裝置已連上同一個 tailnet。手機端應開主機的 Tailscale 網址，因為 `127.0.0.1` 只能指向開啟網址的裝置本身。

## 專案文件與測試

- [專案規格](PROJECT_SPEC.md)
- [開發階段與進度](DEVELOPMENT_PLAN.md)
- [協作指引](AGENTS.md)

如需在 Windows 本機開發或執行整合測試，可安裝 Node.js 24.x 或 26.x，然後在專案根目錄執行下列指令。開發模式可分別在兩個 PowerShell 視窗執行 `npm run dev:server` 與 `npm run dev:mobile`。 [Node.js 官方下載](https://nodejs.org/en/download)

```powershell
npm ci
npm test --workspace @personal-media-player/server
npm run build:mobile
```

## iPhone 主畫面小工具（測試版）

原生 iPhone 播放器透過現有 Tailscale HTTPS 位址讀取音訊媒體庫。中型小工具提供上一首、播放、暫停和下一首。首次開啟播放器時，請先輸入伺服器網址、更新媒體庫並選一首音訊試播。此版本使用媒體庫 API 回傳的音訊順序。

1. 在 GitHub Actions 手動執行「iPhone 小工具建置」，下載解壓縮後的 `PersonalMediaPlayer.ipa`。也可在有 Xcode 與 XcodeGen 的 macOS 執行 `bash apps/ios/build-ipa.sh`。
2. 依 AltStore Classic 的 Windows 指南準備 iTunes 與 iCloud。用 USB 連接並解鎖 iPhone，信任電腦，在 iTunes 啟用 Wi‑Fi 同步。由 Windows 系統匣的 AltServer 選擇 **Install AltStore**，用自己的免費 Apple 帳號完成登入，依 iPhone 提示信任開發者並啟用開發者模式。 [AltStore Windows 安裝指南](https://faq.altstore.io/altstore-classic/how-to-install-altstore-windows)
3. 在 iPhone 的 AltStore 開啟 **My Apps**，用 **＋** 選取 IPA。若詢問如何處理擴充功能，請保留 Widget 擴充功能。開啟播放器完成連線，再到 iPhone 主畫面新增「個人媒體播放器」小工具。
4. 讓 AltServer 隨 Windows 登入啟動，並開啟 iPhone 的背景 App 重新整理。iPhone 與 Windows 在同一個 Wi‑Fi 時，AltStore 會嘗試在免費簽署的七天期限前續簽。若期限沒有更新，可在 AltStore 的 **My Apps** 按 **Refresh All**，必要時可接 USB。 [AltServer 續簽說明](https://faq.altstore.io/altstore-classic/altserver)

## 從網址匯入影片

在「匯入與編輯 → 從網址匯入影片」貼上 YouTube、Twitch 或 Bilibili 的單部影片網址。Twitch 支援回放與精華。按「讀取影片資料」後，可沿用或修改平台提供的作者，再選擇既有系列或輸入新系列。按「確認匯入」才會下載。完成後到「影片庫 → 作者 → 系列」開啟影片列表。

Docker 映像包含 yt-dlp 與 FFmpeg，更新部署時執行 `docker compose up -d --build`。直接在本機啟動 Node.js 後端時，請另外安裝 yt-dlp 與 FFmpeg，並將它們加入 PATH。也可用 `YT_DLP_PATH` 指定 yt-dlp 執行檔。 [yt-dlp 官方專案](https://github.com/yt-dlp/yt-dlp)

## 音樂庫與影片庫

底部導航提供「音樂庫」與「影片庫」。從「影片庫」點作者卡片，再點系列卡片即可播放影片。手動選取或拖入影片時，可選擇或新增作者與系列，同一批影片會加入同一個系列。既有影片可在「匯入與編輯」補上中繼資料。

在影片庫將一張 JPEG、PNG 或 WebP 拖到作者卡片或系列卡片，即可套用封面。作者與系列各自保存封面，每張最多 10 MiB。開啟防窺視時，卡片顯示預設圖案。

網址影片按「確認匯入」後會在背景排隊下載，可繼續操作播放器、預覽其他網址或匯入本機檔案。「從網址匯入影片」下方顯示進度，超過三筆時可展開。伺服器同時下載兩部，排隊中的影片顯示 0%。重新整理網頁後仍可查看進度，重啟伺服器會中止尚未完成的工作。

若網址來源提供時間軸章節，匯入時會保存章節名稱和起始時間。播放影片後，在完整播放器下方展開「章節」，點選要跳轉的段落。

網址匯入會保存原網址和來源影片說明。在完整播放器展開「影片資訊」可查看換行、開啟連結，或點時間戳跳轉。若舊影片仍有原網址但缺少資訊欄，伺服器啟動時會補抓。也可以在影片選單選「從原網址補抓影片資訊」，貼上網址補抓說明。

舊影片可從影片選單選「從原網址補抓影片資訊」，貼上網址後按「補抓資訊欄與章節」。已保存的影片可繼續播放，補抓的章節會出現在完整播放器下方。

橫向全螢幕播放時，點一下影片顯示控制列，再按「章節」。選擇章節會跳轉到對應時間並收合清單，影片維持全螢幕。

「設定 → 背景播放」預設關閉。開啟後，切到其他分頁或鎖定螢幕時，播放器會在瀏覽器允許的情況下繼續播放聲音。開關會記在目前瀏覽器，手機和電腦可各自設定。

開啟背景播放後，影片使用獨立的純音軌。首次播放時伺服器會從既有影片建立音軌並快取，返回前景時畫面會同步到音訊位置。

全螢幕控制列顯示後，四秒內沒有操作會淡出。點畫面空白處可切換控制列顯示。章節可從控制列開啟，也可從畫面右側向內滑動開啟。

網址匯入會嘗試保存原作者字幕與平台自動產生的字幕。全螢幕短按右上 CC 可開關字幕，首次開啟依序選繁體中文、簡體中文，兩者都缺少時顯示語言選單。長按 CC 可選擇其他語言或同語言的自動字幕。舊影片可用影片選單的「從原網址補抓字幕」更新。

貼上 YouTube 播放清單分享連結時，先讀取清單，畫面會帶入清單作者和名稱作為影片庫作者與系列。兩欄可修改，確認後會將整份清單排入背景下載，並保留清單中的影片順序。

影片庫的作者和系列卡片支援長按或右鍵開啟刪除選單。確認畫面會列出將永久刪除的影片數量。

## YouTube 會員影片

本人有觀看權限時，可在 Windows 將僅包含 youtube.com 的 Netscape 格式 cookies 存到 `%LOCALAPPDATA%\PersonalMediaPlayer\YouTube\cookies.txt`。第一次啟動會員匯入模式用 `docker compose -f docker-compose.yml -f docker-compose.youtube.yml up -d --build`。檔案放好或更新後，下一次 YouTube 預覽就會讀取它。主機檔案唯讀掛載，yt-dlp 的工作副本僅在記憶體內，呼叫完成後即清除。 [yt-dlp 的 YouTube 登入指引](https://github.com/yt-dlp/yt-dlp/wiki/Extractors#exporting-youtube-cookies)

音樂庫與影片庫的分類卡片支援長按或右鍵重新命名。作品卡片會同步更新播放清單名稱。社團與系列改名會更新對應的播放清單分類，既有封面也會隨卡片移動。

在影片庫長按或右鍵點選系列卡片，開啟「重新命名」，即可修改系列名稱，也能輸入新作者或選擇既有作者，將整個系列移到該作者底下。選定作者後，可用「合併至既有系列」選擇該作者的目標系列。確認合併後，影片會移到目標系列，原系列卡片會消失。若目標系列已有自訂封面，會保留該封面。
