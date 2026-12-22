# Datasheet — Sync / Status / Images

> Extracted from CLAUDE.md 2026-06-09 to keep CLAUDE.md scannable. Read when working on Google Sheets sync, product status, or image sync.

### Google Sheets → Supabase Sync

每個產品線有一個 Google Sheet，包含 Web Overview、Detail Specs、Comparison、Revision Log 頁籤（Revision Log 自 2026-12-10 起不再同步）。

**Web Overview 重要欄位**：
- `Model Name` → `products.full_name`
- `Model Number` → `products.model_name` (primary key)
- `Status` → `products.status`（Active / Upcoming / Pending）
- `Single Overview` → `products.overview`
- `Key Feature Lists` → `products.features` (JSON array, 自動 strip bullet 前綴)
- `Spec Footnote／規格備註` → `products.spec_notes`（選填；一行一條，記號在行首。
  **標籤是中英雙行的一個儲存格**，所以比對用正規化後的子字串，不是精確字串——
  精確比對曾讓 15 條線全部讀不到）

### Product Status

| Sheet 值 | DB 值 | Dashboard |
|---|---|---|
| 留空 / Active | `active` | 正常顯示 |
| Upcoming | `upcoming` | 琥珀色 badge |
| PVT（測試中） | `upcoming` | 琥珀色 badge（同 Upcoming） |
| Pending | `pending` | 紅色 badge（暫不發布，統一狀態） |

Dashboard 預設只顯示 Active，有 Active/All toggle。

### Sync 機制

- Vercel Cron 每天 01:00 UTC (09:00 Taiwan) → `POST /api/sync`
- Smart Sync：Drive `modifiedTime` vs `product_lines.last_synced_at`
- Dashboard Sync 按鈕只同步**當前 tab 的產品線**（`?line=Cloud+Camera`）。⚠️ **預設是 Smart Sync,不帶 `force`**:
  Sheet 沒改過就整條線跳過、`last_synced_at` 也不會動。要強制重讀得從 `Sync ▾` 選 **Force full re-sync**
  （`?force=true&line=…`）。產品頁的 Resync 才是一律帶 `force`
- **規格比對**（`lib/sync/spec-diff.ts` 的 `diffSpecTables()`）:逐項比之外,沒抓到差異時會**依順序比整張表**,
  所以重複分類、分類或列的順序變動都會觸發重寫（pitfall #83）
- **Sheet 問題警告**（`lib/sync/sheet-warnings.ts` 的 `findSheetWarnings()`,同步與 `/api/health/check` 共用）:
  - `duplicate_section` — 同一分類出現兩次以上（`findDuplicateSections()`）,一個分類一筆
  - `unlabeled_row` — A 欄空白、但這台的欄位有值（`lib/google/sheets.ts` 的 `findUnlabeledValueRows()`,
    從 `Model #` 下一列和 `Technical Specifications` 之後較晚的那列開始找;`-` 不算值）。
    parser 對沒標籤的列 `continue`,所以這種值**從來不會進資料庫**,合併儲存格只有最上面那格有字也一樣
  - `hidden_column` / `hidden_row`（`findHiddenCells()`,migration 00065）— Detail Specs 和 overview 分頁裡
    **被隱藏、但照樣會印**的欄／列:型號自己的欄（header 標 EOL 的不算）、有標籤且這台有值（不是 `-`）的列;
    overview 只看 `parseOverviewData` 會讀的列。隱藏旗標跟著原本那次讀取一起拿,不多用額度。key 帶分頁
    （`detail:AE`、`overview:5`）。Comparison 分頁不檢查:那邊的隱藏欄是刻意排除
  - `missing_required` / `style`（`lib/sync/spec-checks.ts`）— 設定頁的必填規格與寫法對照表。Status Pending
    的型號不查必填。`style` 是建議:存進表、上健檢頁,**不送 Telegram、不進 Sync 提示、不算徽章**
  - **A 欄會去掉零寬字元**（`stripZeroWidth`,U+200B/200C/200D/2060/FEFF）:A 欄是 key——標籤翻譯、必填規格、
    版型檢查都靠它精確比對。Cloud AP 的「LED Indicators」曾帶 U+200B,翻譯也被迫存成帶零寬字元的 key
    （migration 00067 已搬正）。**值不清**:值只印不比對。Comparison 分頁走 `sheets-extra.ts` 的 values.get,沒有清
  - `layout` / `duplicate_model` / `not_in_overview`（migration 00066,`loadLineFromSheet()` 回傳的
    `LayoutFinding`）— 只有整條線讀取才檢查:設定的分頁找不到、A 欄沒有「Model #」（在別欄 = 前面多插了一欄）、
    沒有「Technical Specifications」（表頭列會被當成規格印出,Broadband EOC 就是）、Overview 沒有 Model # 列、
    讀到的台數 ≤ 上架中的一半（`countDropWarning`）、同一型號兩欄。**`blocking`**（找不到型號列）時 0 台、
    這條線算失敗、只 reconcile `layout`,其他警告原樣保留。`not_in_overview` 是建議（常是還沒上架的型號）
  - 照存不擋;其餘種類在回應的 `results[].warnings`、Sync 完成的黃色提示、Telegram「⚠️ 請檢查 Sheet」都會列出
- **`sync_warnings`（migration 00064）怎麼開／關**（`lib/sync/warning-store.ts`,`planWarningReconcile()` 是純函式）:
  識別是 `(product_name, kind, key)`,key = 分類名、列號、`detail:AE`、`rule:<id>`…。**只 reconcile 這次檢查過的
  kind**（`checkedKinds`）:設定的規則讀不到時,規則類的警告原樣保留。**這次讀到的型號**:找到的開／更新
  （`first_seen_at` 保留）、沒找到的標 `resolved_at`;**沒讀到的型號不動**（Smart Sync 跳過、`?model=` 的同線其他型號）;
  整條線都讀過時,Sheet 已經沒有的型號也一併解決。解決後再出現 = 同一列重開。
  寫入失敗不讓同步失敗,但會在 `lineResult.errors` 多一行。列號移動（上面插了一列）會變成一筆解決＋一筆新開
- Deep diff 含 status 欄位 — status-only 變更也會觸發 upsert
- **圖片同步**：即使內容無變更，若 product_image 或 hardware_image 缺失仍會從 Drive 拉取
- **PNG 自動裁透明邊**（2026-07-23，sharp `.trim()`）：PM 給的去背圖常放在巨大透明畫布上
  （SE110 產品只佔 3800×2850 畫布的 61%×24%，datasheet 上渲染變超小）。下載後自動裁掉
  透明邊再上傳 Storage；**只裁 PNG**（JPG 白邊可能是有意留白，不動）。Drive 原圖不動。
  對所有產品線生效——已緊裁的圖 trim 是 no-op
- `sheet_last_editor` fallback 到 Drive API `displayName`（Service Account 看不到 email）
- **Auto re-index after sync**：sync 完成後，對 `allChanges` 中的每個 `product_name` 呼叫 `ingestProducts({ modelName })`，自動更新 RAG 向量。`content_hash` 去重確保未變更的 chunks 被 skip。失敗隔離不中斷 sync 回應，`response.reindex` 顯示 `{processed, skipped, errors}`

### Image 雙向同步 (locale-aware)

```
Drive 真源 (authoritative)          Supabase (快取)          前端
─────────────────────────            ────────────           ─────
Cloud AP/DS Images/    ──(sync)──▶  images/<model>/...  ──▶  products.product_image
                       ──(sync)──▶                      ──▶  products.hardware_image
Cloud AP_ja/DS Images/ ──(sync)──▶  images/<model>/..._ja ▶  product_translations.hardware_image (locale=ja)
Cloud AP_zh/DS Images/ ──(sync)──▶  images/<model>/..._zh ▶  product_translations.hardware_image (locale=zh-TW)

MKT web upload (任一語言) ──write-through──▶ Supabase + 對應語言的 Drive DS Images
```

- **檔名**：英文 `{Model}_{type}.{ext}`；語言版 `{Model}_hardware_{locale}.{ext}`（只有 hardware 有語言變體；product 圖和 Radio Pattern 跨語言共用）
- **Drive 資料夾**：每個 product line 有對應的 `<lineName>_<locale>` 兄弟資料夾。語言版的 `DS Images/` 子資料夾如果缺失，`resolveLocaleDsImagesFolder()` 會自動建立。語言版的 product line 資料夾必須 PM 事先建好（`Cloud AP_ja`），不會自動建
- **寫入路徑**：`/api/upload-image` 收到 locale 參數 → `resolveLocaleDsImagesFolder` walk up EN 資料夾 → Model Datasheet root → 找 `<line>_<locale>` → 找 / 建 `DS Images/` 子資料夾 → 上傳
- **同步路徑**：`syncLocalizedHardwareImage()` 在 sync cron 針對每個啟用的 locale 各跑一次，寫入 `product_translations.hardware_image`
- **Locale 代碼**：`ja` 和 `zh`（zh-TW 簡寫），統一用 ISO 639-1 語言代碼。舊的 `_jp` / `_JP` 已在 2026-04-15 透過 `scripts/rename-jp-to-ja.mjs` 全面改名
- Drive 上傳失敗不影響 Supabase（non-blocking）
- **圖片網址帶內容指紋 `?v=<hash>`**（2026-12-22，`lib/image-version.ts`）：Storage 路徑固定、原地覆寫，而且
  `max-age=3600`，所以以前同步成功了，瀏覽器還會顯示舊圖最多一小時。新增寫入圖片的地方一律用 `versionedImageUrl()`。
  舊資料列沒有 `?v=`，下一次重新下載時才補上
- **「Resync Images」一律強制重抓**（同日）：`/api/sync` 的 Smart Sync 用 Drive `modifiedTime` 比 Storage 時間，但上傳到
  Drive 的檔案會保留電腦上的原始修改時間，可能比 Storage 舊而被跳過。單一產品的按鈕不走這個判斷；整條線的同步仍然走


### 2026-09-04：一條線裡的產品並行、Drive 資料夾清單只列一次

以前每一台產品都自己對**同一個** `DS Images` 資料夾做兩次 Drive 呼叫（在垃圾桶嗎？
裡面有什麼？），語系圖再對語系資料夾各列一次，而且全部串行。Cloud AP 是 27 台、17 台有
語系，一次 run 大約做 70 次一模一樣的清單呼叫。

現在：
- `/api/sync` 每次 run 建一個 `DriveListingCache`（`lib/google/drive-images.ts`），
  傳給 `syncProductImages` / `syncLocalizedHardwareImage`。**同一個資料夾一次 run 只列一次。**
  它是 run-scoped 不是模組級 —— 模組級會在 warm instance 上讓下一次 run 看到 PM 上傳之前的清單。
  不傳的呼叫端（upload-image 等）行為完全不變。
- 一條線的產品用 `mapConcurrent`（`lib/concurrency.ts`）以 `PRODUCT_CONCURRENCY = 4` 並行。
  產品之間不共用任何列（各自的 products / spec_sections / change_logs / product_translations），
  所以可以重疊；回報順序仍照 sheet 的順序。
- 兩個模組級的語系資料夾快取改成記 **promise**（`memoInFlight`）——不然並行下前幾台會
  同時 miss、同時自動建資料夾（pitfall #75）。

`PRODUCT_CONCURRENCY` 是舒適值不是上限：主要成本是 Drive 下載、sharp 裁邊、Storage 上傳，
都是等網路；4 讓 sharp 的尖峰記憶體保持在幾百 MB 內。
