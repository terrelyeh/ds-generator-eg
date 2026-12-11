# Product SpecHub

EnGenius 產品規格管理與 Datasheet 自動化系統。從 Google Sheets 同步產品資料，提供規格比較、變更追蹤，並生成可列印的 PDF Datasheet。

## Features

### Dashboard
- **多產品線 / 多 Solution** tab 切換 —— Cloud（8 條線）、Accessories ▸ Transceiver、
  Data Center（Edge Network Appliance / AI Server）、Broadband Outdoor ▸ Broadband EOC、
  Edge AI Box ▸ Orin Box
- **Solution sidebar**（可收合）— 支援多 Solution 架構擴展
- 產品清單：Model、版本、OV/FT/Prod/HW 就緒狀態、Radio Pattern（AP）。
  有兩張硬體圖的產品線（Data Center）顯示 HW1 / HW2 兩欄
- **Per-line Sync** — 只同步當前產品線，toast 顯示詳細同步結果
- 產品線 tab 有獨立 URL（reload 不跳回第一個 tab）
- **Product Status**：Active / Upcoming / Pending 篩選與 badge 顯示

### 規格表健檢（`/health`）
- 導覽列「規格表健檢」，**所有登入的人都看得到**；旁邊的數字是還沒補的地方有幾處（同一列影響好幾台算一處）
- 分頁籤看，數字是還沒補的地方（橘色＝必須修，藍色＝提醒）；網址帶 `?tab=` 可以直接分享某個頁籤
- **版型**：規格表沒照固定格式——分頁不見、A 欄的「Model #」「Technical Specifications」跑掉、同一台出現在兩欄、讀到的台數突然變少。Comparison、Cloud Comparison 和 EOC／Orin Box 的 `[For DS]` 分頁也會檢查：分頁不見或表頭跑掉時，那一頁會停在上次的內容，健檢頁會列出來。型號列找不到時那條線不會同步，免得讀到錯的欄位。Detail Specs 有、Overview 沒有的型號列為提醒
- **漏印／印錯**：重複分類、A 欄沒有名稱的列、**被隱藏的欄或列**（隱藏了照樣會印在 datasheet 上）
- **必填**：缺少設定頁指定的必填規格
- **寫法建議**：照設定頁的寫法對照表（錯字、`ºC` 這類符號、「120mm」這類格式）列出不符的地方，格式規則會附上實際抓到的文字。只是建議，不算進導覽列的數字，也不發 Telegram
- 每個問題都寫哪裡有問題、怎麼改、影響哪幾台，「在試算表開啟」直接跳到那幾格；7 天內解決的在「最近解決」
- 能改規則的人（admin、editor、PM）在頁面右上角有「規格寫法與必填」的連結
- **排程工作**：每日同步、EnGenie 重新索引、官網檢查、健康檢查本身——上次跑完是什麼時候、有沒有成功、是不是太久沒跑
- **產品線**：每條線上次同步的時間，以及「立即檢查」——只讀規格表、不改產品資料，PM 改完 Sheet 可以馬上確認改對了（一次一條線；資料要等下一次同步才會更新）

### 規格寫法與必填（設定）
- **寫法對照表**：「錯誤寫法 → 正確寫法」，四種比對方式：整個字（錯字，不分大小寫）、整個字分大小寫（只錯在大小寫，例如 Ibs、IPSec）、字元（符號、空格）、格式（正規表示式，例如所有「數字緊接 mm」；健檢會列出實際抓到的文字）
- **必填規格**：每條產品線每台都要有的分類或規格列；新增時預設關閉，確認規格表補好再打開
- 既有規則可以按「編輯」直接改寫法、比對方式和說明
- PM 和 editor 都可以改；結果在下一次同步或「立即檢查」後更新。規格表健檢頁右上角有連結可以直接過來

### Product Detail
- **Sticky header** — 下拉時 Model 名稱、版本、按鈕固定在頂部
- Overview & Key Features（從 Google Sheets 同步）
- 完整規格表（分類 header + zebra striping）
- **圖片雙向管理** — 上傳到 Supabase + 自動同步到 Google Drive，自動重新命名。
  只收 PNG / JPEG / WebP（單檔上限 20 MB）
- **Radio Pattern**（AP 專用）— 2.4G/5G/6G H-plane & E-plane 圖片 placeholder + 上傳
- **圖片自動去白邊** — 上傳/同步的 PNG 會自動裁掉透明畫布，避免產品在 datasheet 上顯得過小
- **QR URL 預覽** — Detail 頁顯示這個 model 印在 PDF 上的 QR Code 將指向哪個連結，含 Copy / Test
  按鈕（admin/editor only）。無 QSG 的產品線（Transceiver、Data Center）顯示 Contact URL
- **Regenerate / New Version** 兩種 PDF 生成模式
- 版本紀錄與 PDF 下載
- Generate PDF 前置條件檢查（需 Product Image + Overview + Features + Hardware Image；**Transceiver 無 Hardware Image，不檢查**）

### Spec Comparison
- 跨 model 規格比較表（支援 24+ model 橫向滾動），規格依分類分組，分類可收合
- Spec 欄固定在左邊、長名稱自動換行；「有此功能」顯示成勾勾，值不同的列前面有琥珀色小點
- 全域搜尋、Column（型號）顯示/隱藏、**Only differences**（只看各型號不一樣的規格）
- **釘選規格**：滑鼠移到任一列點圖釘，該列移到最上方的黃色 PINNED 區、捲動時一直看得到；最多 8 列，釘選狀態寫在網址裡，可以直接分享連結
- **匯出 Excel**：匯出畫面上目前的內容（含搜尋、隱藏型號、只顯示差異、釘選），首列與 Spec 欄凍結

### Competitor Battlecard（內部競品比較）
- **EnGenius 機型 vs 競品 並排比較表**，供業務/PM 內部參考（Cloud AP / Camera / Switch / L3 Switch）
- **依錨點機型分頁**切換，每張表把自家機型對上各競品（Ubiquiti / Cisco Meraki / TP-Link 等）
- **Tier 分級（T1/T2/T3）是「相對於某台自家機型」** — 同一台競品對不同自家機型可標不同 tier
- **半自動填規格、PM 確認制**：競品規格由 AI 抓取，先以「草稿」（琥珀色）呈現、附來源連結，PM 核對後 **Save & Confirm** 才生效（亦可「一鍵確認整表」）
  - **↻ sync**：抓競品**官方 datasheet** 更新
  - **🔍 web**：**全網搜尋**只補目前空白的規格（補官方 datasheet 沒有的）
- **競品管理**：可自行新增競品品牌 / 型號 / 對戰機型 / tier / datasheet 連結，改 tier 或移除
- 純內部使用，不會印在對外 datasheet 上

### 官網 Datasheet 查詢與上架提醒
- **五個區域官網（EU / JP / TW / APAC / IN）的 datasheet 現在是哪一版**，正式站和測試站都查，對照 SpecHub 的版本
- **產品頁「官網」分頁**：一個區塊「語言版本 → 上架的站台」——每個語言版本一列，右邊是這一版要上的站（英文版上 EU / APAC / IN、日文版上 JP、繁中版上 TW）。
  最上面一行寫「N 件事要處理」，分頁上的數字就是這個；檔名、上傳時間等明細收在下面
- **可上架標記**：產出確認沒問題後，在分頁按「標記可上架」，之後每日檢查才會追蹤、提醒；確定不上官網的版本按「不上架」。
  已標記的版本要 Regenerate 時會先跳確認框，列出哪幾站要換檔，並建議改出新版本
- **官網查詢頁**（`/website`）：依型號（一次查好幾個，不在 SpecHub 的型號也能查）、依站台（可複選站台、選類別和 Wi-Fi 世代），
  以及 **上架追蹤**——各站要處理幾件、待推送幾件、上次推送日期；標記版本在各站的進度；還沒標記的最新版本可以一次勾選標記
- **每個工作日 09:30 自動檢查**，有待辦才發 Telegram：推送提醒發給負責推送的小群組（哪站可以推、哪站要先等），
  上架提醒發給行銷群組（還沒上測試站、站上是舊檔、還有幾份沒標記）
- 狀態分成**已是最新 / 待推送 / 待上架 / 檔案不同 / 站上較新 / 正式站較新**：
  「檔案不同」是版號一樣但檔案大小跟 SpecHub 的 PDF 不同（多半是 Regenerate 之前的舊檔）；
  「正式站較新」代表有人直接改了正式站，下次從測試站推送會被蓋掉
- **只讀取官網的公開資料，不會修改網站**；只有 Admin / Editor 看得到

### Tender Datasheets（標案 datasheet）
- **給投標用的暫定 datasheet**，做那些目錄裡還沒有產品的案子（`/projects`，admin / editor）
- **兩種起點**：上傳 sourcing 廠商的規格書（PDF / Excel / 貼文字，AI 逐條抄成規格列），
  或**從我們自己既有的型號帶入**（標案要的規格常比公開 datasheet 細）
- **規格表不存檔，是「原始來源 ⊕ 你下的規則」每次算出來的** —— 廠商出新版重抽一次，
  你手動改過的地方不會被洗掉
- **缺漏檢查（gap review）**：掃出「缺／可疑／危險」三類，**不用 AI、每次結果一樣**。
  分界是「這份文件會不會寫錯」而不是「缺多少」——十幾格 TBD 不擋，一個沒有來源的 IP67 會擋。
  真正的產出是**可以直接貼給業務 / RD / ODM 的澄清訊息**
- **應用情境圖可以在圖上標字**：點圖片放標記點、拖曳文字避開設備，字由版型排（不是畫進圖裡），
  所以改得動、之後也能翻譯
- **文案可以用 AI 從規格表起草**：封面（主標、分類、Overview、Features、架構圖說明）
  和情境圖旁邊那幾段。**它只准引用這份文件規格表上有的東西**——每一點會標出依據的規格列，
  沒有規格依據的句子標成橘色要你自己確認，撐不起來的說法會列出來說「缺哪一條」。
  一格一格填進表單，**不會自動存檔**
- **從既有型號帶入時，封面文案一起帶**（主標、副標、分類、Overview、Features），
  **只填空的**——加第二台不會蓋掉你為第一台寫的字
- **出圖存檔**：每按一次列印就存一版當下的完整內容，回頭查得到「客戶手上那份寫了什麼」；
  文件在出圖後又被改過會標出來
- **PRELIMINARY 聲明關不掉**（文字可以改），另有可選的 CONFIDENTIAL 標示
- ⚠️ **這些永遠不會變成產品** —— 不進 sync、不進 RAG、不會出現在 Dashboard。
  拿到案子之後，產品線要在 Google Sheets 正式建一次

### Datasheet PDF
- Cover page：產品圖、Overview、Features（**動態版面** — features 依內容浮動，overview 自動吃剩下空間）
- Technical Specifications（自動分頁，2 欄按高度平衡；同一 category 跨欄不重複 header；規格 value 太長自動切行並加 "(cont.)" 續接）
- **規格備註**（每個型號可多條，2026-09-16 起在 Google Sheet 維護）— PM 在 `Web Overview` 的 `Spec Footnote` 列一行寫一條，
  行首的記號（`*`、`**`）對應規格值後面的同一個記號（例如 `6.8G*`）。印在最後一頁規格表下方，**四種版型都有**；
  分頁會為它預留高度（放不下就多開一頁，不會被裁掉）。日文／繁中在翻譯頁的「規格備註」卡維護，AI 翻譯會保留記號；
  沒填就印英文。產品頁 ▸ Detail ▸ Specifications 最下方可以看到內容與**記號一致性提醒**。
  產品線層級的共用備註仍在（型號沒填時才用）
- **Antennas Patterns**（Cloud AP / Broadband）— 上傳 radio pattern 圖後 PDF 自動新增一頁。
  繪製維度依產品推導：Cloud AP 用頻段（2.4G / 5G / 6G），Broadband CPE 用天線埠（Port1 / Port2），
  各含 H-Plane & E-Plane polar plots
- Hardware Overview + QR Code footer（QR URL 解析優先序：per-product → per-product-line template → 預設短連結）
- **依產品線 5 種版型變體**：
  - **Cloud 藍色**（預設）/ Unmanaged·Extender **灰色**
  - **Transceiver 綠色**（Accessories）— 封面照片置中 + Overview 滿版、**無 Hardware 頁**、QR 指向 **Contact Us**（無 QSG）
  - **Data Center 青色 `#09909d`**（Edge Network Appliance / AI Server）— 照片 hero 封面 + 8 個賣點區塊、
    全系列共用的 EDCC 管理平台頁、全寬單機規格表（依 sheet 分段，每段一條灰色標題，第一段 General
    以 Model Name / Model Number 開頭；自動分頁，短的段落不會被拆到兩頁）、Hardware Overview 最多 2 張圖、Contact Us QR。
    封面賣點文案可由 Google Sheet 的 `DS Feature Groups` 列維護（「標籤 | 標題」一行、下面接「- 說明」；標題結尾的冒號可有可無，群組之間空一行）
  - **Broadband 鋼藍**（Broadband Outdoor）— 封面主視覺 + Features & Benefits + 部署應用圖、
    Product Views、Antenna Patterns。**同一套組件同時產「單機」與「整系列」兩種 datasheet**，
    共用同一份線層文案所以不會走鐘；系列版另有跨機型比較表
  - **Edge AI 青色 `#09909d`**（Edge AI Box，與 Data Center 同一個主色）— **只出整系列一份**：封面 + 軟體架構頁 + 人工整理的比較表 +
    各變體 Hardware Overview
- **封面照管理**（Data Center 與 Edge AI Box 兩種版型）— 這兩種版型的封面是滿版照片。
  在 Dashboard 產品線工具列的 **Cover Photo** 面板可以：
  - 上傳最多 **3 張候選**，點縮圖即可切換哪一張印出去（不必刪掉舊的才能看新的）
  - 移除候選（會一併刪掉檔案，所以會先確認）、開原圖、看目前用的是上傳的還是 Drive 同步的
  - 上傳後系統會量文字區的亮度，太亮會**提醒**（不會擋）——照片標題壓在左側，
    所以**主體放左邊、右側留白**給產品渲染圖的構圖最合適
  - 沒有照片時封面會印純色底，datasheet 照常產出（Edge AI 系列版除外，它本來就要求封面照）
- **Regenerate**（覆蓋當前版本）vs **New Version**（版本 +1）
- Preview toolbar + Model page 都有相同的版本控制
- **Drive 自動建資料夾** — 第一次產 zh / ja PDF 時自動建立 `Cloud Camera_zh` / `Cloud Camera_ja` 等 sibling 資料夾（PM 不需要事先手動建）
- **Drive 重複自動清** — Regenerate 時偵測同名舊檔自動覆蓋 + 移到垃圾桶清掉重複版本
- **Toast 通知** — 生成中／完成／失敗都有即時 toast，完成後一鍵「Open PDF」開新分頁
- **未核准的翻譯不能產官方 PDF** — 翻譯還沒通過審核時 Regenerate 按鈕停用；審核者按「退回修改」也會即時把 PDF 權限收回
- **角色限制** — PM / Viewer 收到 preview 連結時看得到內容但**沒有 Regenerate 按鈕**，只有 Editor / Admin 可以產官方 PDF

### Layout Overflow Detection
- **跑版預警** — Dashboard 和 Product Detail 自動偵測 overview/features/spec 會不會超過版面容納範圍，紅燈提示 PM 要精簡
- **逐語言檢查** — 英/日/繁中/西各自用該語言的字級、行高、每行字數估算（CJK 字比較大，同樣內容更可能跑版）
- **Mark as Reviewed OK** — PM 目視確認 PDF 沒問題後可以把紅燈壓綠，確認會和當下內容綁定；之後內容一改確認自動失效、紅燈回來
- **Undo** — 隨時可以取消確認恢復紅燈

### Multi-Language Datasheet
- **日文 / 繁體中文 / 西班牙文（拉美）** 翻譯支援（可擴展更多語言）
- 選擇性啟用：每個型號獨立決定需不需要多語言版本
- **AI 翻譯**：可選模型（Claude / GPT / Gemini 都經 OpenRouter），翻譯同時改善原文品質
- **自動長度控制**：譯文比原文長是常態，系統會依原文行數算出每條 feature 的字數上限並要求 AI 遵守，避免譯文把 datasheet 封面擠爆
- **翻譯筆記**：AI 翻譯後顯示做了哪些優化的中文說明
- **翻譯詞庫**（Glossary）：公司級術語字典，AI 自動遵循；可分「全公司通用」與「單一產品線」兩層
- **規格表 label 翻譯**：以產品線為單位翻一次，該線所有型號共用。**有翻的那一列就印當地語言，沒翻的印英文**，所有產品線、所有版型都一樣（Orin Box 與系列版 datasheet 目前只有英文）。EOC 規格表最上方的系列標題也在這一頁翻（Section Headers 第一列）
- 每個語言版本號獨立管理，Drive 獨立資料夾
- CJK 排版優化：禁則處理、兩端對齊、per-locale 專用字型
- 語言專屬 Hardware Image 支援（不同語言的標註圖）
- Headline 支援 `**粗體**` 標記，可手動斷行
- Subtitle 可按語言覆寫
- QR Code 標籤和連結可按語言自訂

### Translation Review（翻譯審核）
- **指派審核者即啟用**：在 Users 頁把某人指定為某語言的審核者，該語言的翻譯從此需要審核才能產 PDF；沒有指派審核者的語言維持一鍵完成
- **狀態看得出進度**：`Draft`（還沒送審）→ `待審核`（已送出，等審核者）→ `已通過` / `已退回`。
  按下「儲存並送審」之後畫面會真的改變，按鈕變成「已送審」，不會讓人分不清送出去了沒
- **三種審核動作**：通過 / 退回修改（必須寫明要改什麼）/ 只留言（不改變狀態）
- **意見可以指到位置**：Overview、第幾條 Feature、規格表、整體
- **意見保留歷次紀錄**：來回修改時看得到前幾輪講過什麼
- **一鍵譯成中文**：海外審核者用當地語言寫的意見，台灣同事可即時翻譯
- **審核佇列**（`/translations/queue`）：審核者看待審件、編輯看被退回的（帶最新意見）

### Ask / Knowledge / Search API — 已移至 EnGenie

SpecHub 原本的 **AI 問答（Ask）、知識庫索引管理（Knowledge Base）、部門聊天 workspaces、對外 RAG Search API、各國 WiFi 法規檢視**，已全部析出到獨立的 **[EnGenie](../engenie/README.md)** app（monorepo Phase 3–4）。SpecHub 站內問答現在改用右下角嵌入 EnGenie 的浮動 widget。

→ 功能全貌見 **[EnGenie README](../engenie/README.md)**；RAG / Ask / 知識庫的技術細節見 [apps/engenie/CLAUDE.md](../engenie/CLAUDE.md)。

### Settings
- **版型與字級規範**（`/design/datasheet-type-spec.html`）— 四種 datasheet 版型的字型、
  字級、顏色與 logo 尺寸對照，字級範例以真實 pt 排出。頁上的數字是 build 時從程式碼
  解析出來的（不是人工維護），所以不會跟實際 PDF 說不一樣。**這頁不需登入**，可以直接把連結
  給外部設計師
- **翻譯詞庫**（`/settings/glossary`）— 公司認可翻譯術語，分 Global 和產品線專屬
- **Typography**（`/settings/typography`）— 每個語言獨立的字型、字級、字重設定
  - 涵蓋 **English / Spanish / 日本語 / 繁體中文** 四個語言（適用標準版型的 datasheet）
  - Google Font 選擇器（預設 + 自定義 URL 添加）
  - Split layout：左設定、右即時 Datasheet Preview（可縮放）
- **Tender Datasheets 的 AI 模型**（`/settings/ai-models`）— 標案 datasheet 的兩個 AI 步驟
  （讀取來源規格 / 解析需求）各自挑要用哪個 OpenRouter 模型，改完立刻生效不用重新部署（admin only）
- **Users**（`/settings/users`）— 邀請 / 移除使用者、改 role（admin only）
- **AI Provider Keys / Ask Personas 已移至 [EnGenie](../engenie/README.md)**（settings 首頁有連結卡）；SpecHub 翻譯 runtime 直接讀共用的 `app_settings`

### Access Control
- **Google OAuth 登入** — 走 Supabase Auth + PKCE flow，不需要密碼
- **Email 白名單** — admin 預先邀請 email，使用者首次登入自動建 profile
- **4 種角色**：
  - **Admin** — 完整存取（含使用者管理 / API Key / Ask Personas 等所有 Settings）
  - **Editor (MKT)** — 編輯內容、Sync、產 PDF、翻譯，**可管理翻譯詞庫 + Typography 設定**
  - **PM** — 純瀏覽（review-only，未來會加 content approval workflow）
  - **Viewer** — 純瀏覽 + Ask SpecHub（業務 / Field 用）
- **三層 enforcement**：API gate（403 by role）、Server page guard（redirect 未授權）、UI hide（按鈕隱藏）
- **使用者管理 UI** — Active Users / Pending Invites tabs、邀請表單、role 下拉、移除按鈕、自我保護（不能改自己 role / 不能移除最後一個 admin）
- **自動 Session refresh** — Supabase access token 1 小時過期由 proxy 透明續期
- **Cron / Service routes 例外** — `/api/sync` 透過 Vercel `x-vercel-cron` header 識別，不需登入

### Concurrency Protection
- **PDF 生成鎖** — 同一 model + locale 同時只能一人生成，DB flag 自動 5 分鐘過期
- **Settings 樂觀鎖** — Typography / API Keys / Glossary 儲存時比對 `updated_at`，衝突回 409

### Unsaved Changes（未存修改提醒）
- 所有「改完要按儲存」的編輯器（翻譯、規格標籤翻譯、字型設定、標案編輯器與型號設定、詞庫、Battlecard 儲存格、圖片標註），以及需求貼上、來源擷取、審核意見、缺口回覆這幾個打字後送出的表單：**有還沒儲存的修改時，點連結離開或關分頁都會先問一次**
- 開新分頁的連結（例如 Preview）、頁內錨點不會問；同一頁好幾個編輯器都有改也只問一次
- ⚠️ 瀏覽器的「上一頁」攔不到（Next.js 沒有可以取消的換頁事件）

### Automated Sync
- 每日 09:00（台灣時間）自動同步 Google Sheets → Supabase
- Smart Sync：比對 Google Drive `modifiedTime`，未變動則跳過
- 自動偵測並補齊缺失的產品圖片
- **從 sheet 移除的產品會被點名** — 同步完成後，若某台產品仍在 SpecHub 上架但已不在
  sheet 上，會列在同步結果與 Telegram 通知裡。**只提醒、不自動下架**，由人決定是要
  退役還是把它加回 sheet
- 變更偵測：field-level + spec-level + status + comparison table deep diff
- **Auto Re-index RAG**：sync 完成後自動重建有變動 product 的向量索引，讓 Ask SpecHub 馬上能回答新內容
- **Resync versions from Drive**（Dashboard `Sync ▾` 選項）— 一鍵重新掃 Drive 把 DB 版號拉到跟實際 PDF 一致，PM 手動動 Drive 後可修正
- Telegram 通知：按產品線分組的精簡摘要格式
- **「請檢查 Sheet」警告** — 規格表裡會讓 datasheet 印錯或漏印的寫法，同步照常完成，但會跳黃色提示，Telegram 報告最上方也會列出來。目前抓兩種：
  - 同一個分類出現兩次（例如不小心複製了一整塊）——datasheet 會印兩次
  - A 欄沒有規格名稱的列（包括合併儲存格的下面幾列）——這一列的內容不會被同步，datasheet 上就少那一段

  警告也會留在「規格表健檢」頁，問題修好後，下一次同步或立即檢查讀到就自動標成已解決
- **Storage 只留最新版 PDF** — 產新版 PDF 後，雲端上同型號同語言的舊版會自動清掉（Drive 上的歷史版本不受影響）

### Documentation
- `/docs/sync` — 資料同步與通知機制說明頁
- `/docs/drive-folder-and-naming-rules.html` — Drive 資料夾結構與命名規則（含 left panel TOC）
- `/docs/rag-system.html` — Ask SpecHub RAG 系統完整說明（含 left panel TOC）
- `/docs/ask-integration.html` — Ask Workspace 部門整合服務介紹（公開、可分享）
- `/docs/widget-demo.html` — 浮動 widget 展示頁（假資料示意，含活的 widget）
- `/docs/api-search.html` — 對外 RAG Search API 串接規格

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) + TypeScript |
| UI | Tailwind CSS v4 + shadcn/ui |
| Table | @tanstack/react-table |
| Database | Supabase (PostgreSQL + Storage) |
| Auth | Supabase Auth + Google OAuth + DB whitelist + 4-role RBAC |
| Data Source | Google Sheets API + Drive API |
| PDF | Puppeteer + Browser Print |
| AI Translation | Claude / GPT-4o / Gemini (multi-provider) |
| RAG / Vector Search | pgvector + OpenAI Embedding + react-markdown |
| Deployment | Vercel + Vercel Cron |
| Notifications | Telegram Bot API |

## Getting Started

```bash
# Install dependencies
npm install

# Set up environment variables
cp .env.example .env.local
# Fill in Supabase, Google, Telegram credentials

# Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to access the dashboard.

## Product Lines

| Product Line | Label | Models | Theme |
|---|---|---|---|
| Cloud AP | Cloud AP | ECW115, ECW526, ECW536, etc. (25) | Blue |
| Cloud Switch | Cloud SW | ECS1112FP, ECS5512FP, etc. (21) | Blue |
| Cloud Camera | Cloud Camera | ECC100, ECC500, etc. (7) | Blue |
| Cloud AI-NVS | Cloud NVS | EVS1002D, EVS1004D, EVS3004U (3) | Blue |
| Cloud VPN Firewall | Cloud VPN FW | ESG320, ESG510, ESG610, ESG620 (4) | Blue |
| Switch Extender | Extender | EXT1105P, EXT1106, EXT1109P (3) | Blue |
| Unmanaged Switch | Unmgd SW | ES105, ES108, ES110FP (3) | Gray |
| Transceiver *(Accessories)* | Transceiver | SFP / QSFP / DAC (13) | **Green** |

Cloud lines above belong to the **EnGenius Cloud** solution; **Transceiver** is the first
line under the **Accessories** solution (green theme, single product image, no hardware page).

**Datasheet 範圍（`ds_scope`）** — 一條產品線可以出「每台一份」、「整系列一份」，或兩者都出。
Broadband EOC 兩種都出且共用同一份線層文案；Orin Box 只出系列版。系列版的版號自成一條流水號。

Future Solutions: EnGenius Fit, Network Management, Legacy

## Deployment

Deployed on Vercel with automatic deploys from `main` branch.

- **Cron Job**: Daily at 01:00 UTC (09:00 Taiwan) via `vercel.json`
- **Manual Sync**: Dashboard per-line "Sync" button

## Environment Variables

| Variable | Description |
|---|---|
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase admin key (bypasses RLS) |
| `SUPABASE_ANON_KEY` | Supabase public key |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Google API service account JSON (base64) |
| `TELEGRAM_BOT_TOKEN` | Telegram bot token for notifications |
| `TELEGRAM_CHAT_ID` | Telegram chat/group ID |
| `CRON_SECRET` | Secret for Vercel Cron authorization |
| `ANTHROPIC_API_KEY` | (Optional) Anthropic API key for Claude translation |
| `OPENAI_API_KEY` | (Optional) OpenAI API key for GPT-4o translation + RAG embeddings |
| `GOOGLE_AI_API_KEY` | (Optional) Google AI API key for Gemini translation + Vision |
| `WIFI_REGHUB_API_KEY` | (Optional) EnGenius WiFi RegHub API key for wifi_regulation source type |
| `API_KEY_ENC_SECRET` | Encrypts stored API keys + (fallback) signs workspace/widget session tokens |
| `WORKSPACE_TOKEN_SECRET` | (Optional) Dedicated signing key for workspace/widget session tokens; falls back to `API_KEY_ENC_SECRET` if unset |

> Optional API keys can also be configured via Settings > API Keys (stored in DB, takes priority over env vars).
