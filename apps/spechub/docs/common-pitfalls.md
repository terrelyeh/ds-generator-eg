# Common Pitfalls (Archive)

> Pitfalls archived from CLAUDE.md once they became stable / specific to a
> subsystem and unlikely to bite a fresh session. The active / cross-cutting
> ones (#45 Supabase write hygiene, #47 popup blocker, #49+ recent UX +
> pagination calibration) stay inline in CLAUDE.md.
>
> Numbers preserved as historical references. #43 and #44 deleted (were
> exact duplicates of #40 and #39 — same bug, two phrasings).

When working in a new session, **scan inline pitfalls in CLAUDE.md first**
— those are the active / recently-bitten ones. Reach for this file when
working on the older subsystems documented below (RAG ingestion, layout
metrics, auth setup, OAuth flow, Vercel cron, Next.js 16 proxy, Drive
folder rules, PDF Generation locale handling).

---

1. **Google Sheets UNFORMATTED_VALUE 回傳 Excel serial number** — 日期欄位會是 5 位數字（如 45512），需轉換。`parseRevisionDate` 先檢查 8/6 位 compact 格式，最後才檢查 serial number（限定 5 位 + 30000-60000 範圍）

2. **Shared Drive 需要 `supportsAllDrives: true`** — Drive API `files.get` 不加這個參數會 404

3. **Telegram 訊息 4096 字元上限** — 同步多產品時超長訊息要截斷到 4000 字

4. **Brave 瀏覽器 PDF 多空白頁** — Brave 的 print engine 有差異，建議用 Chrome 存 PDF。已加 JS `beforeprint` event 用 body height clamping 盡量緩解

5. **Comparison dynamic category detection** — 判斷邏輯：row 所有 model column 完全空白（連 `-` 都沒有）才算 category。`-` 代表 "不適用"，算有值

6. **Web Overview features 格式** — Sheet 裡的 Key Feature Lists 是純換行分隔文字（非 `* ` bullet 格式），parser 需要處理兩種格式。label 欄位本身可能含換行（如 `"Key Feature Lists \n (條列式功能)"`），用 `includes()` 匹配而非 exact match

7. **Compare table 欄位壓縮** — table 必須用 `min-w-max`（非 `w-full`），否則 24+ model 欄位會被壓縮到容器寬度。搭配 `overflow-auto` 讓表格在卡片內橫向滾動

8. **Table sticky header 需要 `overflow-x-clip`** — base Table 元件的容器用 `overflow-x-clip`（非 `overflow-x-auto`），否則 `position: sticky` 無法穿透 scroll container 生效

9. **Supabase 不認得新建的 table** — `product_translations` 等新表的 query 會被 TypeScript 推斷為 `never`。解法：`supabase.from("product_translations" as "products")` + 手動 `as { data: T | null }` 型別斷言

10. **AI 翻譯 JSON 解析** — prompt 要求回 JSON `{ translated, notes }`，但有些 model 會加 markdown code fence。`index.ts` 有 fallback：strip ``` 後 parse，失敗就當 plain text

11. **zh-TW locale 在 Drive 用 zh** — `getLocaleSuffix("zh-TW")` 回傳 `"zh"`，資料夾命名和 PDF 檔名用 `_zh` 不用 `_zh-TW`

12. **Gemini API model 名稱** — 翻譯用 `gemini-2.5-pro`（加 `responseMimeType: "application/json"` 穩定 JSON 輸出）。Ask RAG 用 `gemini-2.5-flash`（預設）或 `gemini-2.5-pro`。注意：`-latest` suffix 已棄用

13. **Preview CSS 動態化** — per-locale 的字級/字重/顏色不再 hardcode 在 CSS，而是從 `app_settings` 讀 `typography_${lang}` JSON，fallback 到 `TYPOGRAPHY_DEFAULTS[lang]`

14. **Gemini 回應解析** — streaming 模式下用 `streamGenerateContent?alt=sse` endpoint，parse SSE events，skip thinking parts

15. **chat_sessions messages 格式** — 存入時直接傳 raw array 給 Supabase JSONB，**不要** `JSON.stringify()`

16. **Spec category detection is pattern-based** — 早期用硬編 whitelist 會漏抓許多 category，現在改成「整列所有 model 欄位皆空（連 `-` 都沒有）」才算 category header。`-` 意思是「不適用」算有值。strikethrough 文字會在 `cellToCleanValue()` 裡被 `textFormatRuns` 過濾掉

17. **Gitbook HTML→text 噪音** — Gitbook chatbot widget、banner、SVG icon alt text "hashtag" 會汙染 chunk。htmlToText 已加清理

18. **Gitbook 圖片 URL** — proxy URL（`/~gitbook/image?url=...&sign=...`）server-side fetch 會 400。需提取原始 `files.gitbook.io` URL，且保持 `%2F` encoding 不被 double-decode

19. **Google Doc export=txt 無 heading** — plain text export 丟失 markdown 結構，需用 numbered section pattern (`\d+\.\s+[A-Z]`) 作為 chunk 分割點

20. **Flex scroll 需要每層 min-h-0** — 巢狀 flex 容器的每一層都需要 `min-h-0` 才能讓子元素 `overflow-y-auto` 生效

21. **Smart image sync** — `syncProductImages` 比對 Drive `modifiedTime` vs Storage `last-modified`，Drive 更新才重新下載

22. **Google Docs markdown export 兩個陷阱** — (a) 標記 escape：`[v1.2]` 變 `\[v1.2\]`，tab-split regex 必須吃 `\\?\[`；(b) 圖片 ref 定義 `[imageN]: <data:image/png;base64,...>` 會把一個空 tab 變成 9MB 內容，`ingest-google-doc.ts` 用 `stripImageRefs()` 過濾

23. **Supabase PostgREST db-max-rows 1000 硬上限** — client 端的 `.limit(50000)` 會被伺服器端 cap 覆蓋，產出**靜默截斷**（不報錯）。需要用 `.range(page*1000, (page+1)*1000-1)` 分頁迴圈抓完整資料集。`/api/documents` GET 就是這樣抓 2987+ rows

24. **Vision API `maxOutputTokens` 預設太小** — 2-4 句描述夠用的預設值（300）會把 12 行 LED table 壓成摘要。`vision.ts` 提到 2000，並在 prompt 裡明確要求 tables 輸出完整 markdown

25. **`text-embedding-3-small` 跨語言 retrieval 偏弱** — 中文 query 抓英文 chunk 時相似度常常低於 threshold。解法是在 `/api/ask/route.ts` 加 literal-match supplementary lookup（model/country regex）+ re-rank，詳見 RAG section

26. **Gitbook vision LED table dilution** — 原本 LED image 描述混在 page 的大 chunk 裡（跟封面、配件、mounting 圖混在一起），embedding 訊號被稀釋。解法：`ingest-gitbook.ts` 偵測 LED table pattern 後額外輸出一個 focused chunk（`chunk_index ≥ 10000`，含 bilingual header），標題乾淨如 `"ECW536 — LED Behavior"`

27. **`CitationTooltip` 連結判斷** — `ask-chat.tsx` 判斷 `source_type !== "product_spec" && (source_url.startsWith("http") || (wifi_regulation && source_url.startsWith("/")))`。新增有內部頁面的 source type 時要更新此條件

28. **Cover layout CJK metrics** — `cover-layout.ts` 的 `LOCALE_METRICS` 必須分開估 `overviewLineHeightPt` 和 `featureLineHeightPt`，因為 features 字比 overview 小（差 1pt）。用同一個 line-height 會 over-allocate features，壓縮 overview 導致假性紅燈。CJK 的 `coverGapPt` 用 10pt（非 20pt）買回空間。改 metrics 後務必用 `scripts/check-locale-layout.ts <model>` 驗證多個 locale

29. **Layout ack 格式** — `products.layout_ack` 目前兩種格式並存：legacy `true`（永遠 valid）和新 `{acked: true, hash: "..."}`（hash-bound）。讀取一律走 `isAckValid(ack, currentHash)` 判斷，別直接 `ack[locale] === true`。Hash 只涵蓋 overview + features（specs 不算，因為 spec overflow 非 per-locale）

30. **空翻譯誤判紅燈** — 啟用 ja 但還沒填 overview/features 時，若 fallback 到 EN 內容 + 用 CJK metrics 量，會假性紅燈。dashboard 和 product detail 兩處都有 `hasAnyTranslation` 守門，未翻譯時完全 skip 該 locale 的 check

31. **PDF 圖片尺寸用 `width` 不用 `max-width`** — `max-width` 只是上限，不會把小圖放大。如果來源圖檔比 CSS 上限小（例如 PM 上傳 150×150 PNG 但 max-width 設 260pt），圖會顯示自然尺寸而不是拉到目標大小。解法：用**顯式 `width: Xpt; height: Xpt`** 強制渲染到指定尺寸，`object-fit: contain` 保持 aspect ratio。Radio pattern PDF 頁就是這樣寫的（`.antenna-image img { width: 158pt; height: 158pt }`）。調過 9 輪才找到這個 root cause — 一有「改 max-width 還是太小」症狀就該想到這個

32. **Profiles RLS 無限遞迴** — Admin policies 寫成 `EXISTS (SELECT 1 FROM profiles WHERE role='admin')` 會導致 SELECT profiles 觸發 policy → policy 內的 SELECT 又觸發 policy → Postgres 回 `42P17 infinite recursion`。解法：抽出 `current_user_is_admin()` SECURITY DEFINER function，function body 的 SELECT bypass RLS。Policies 全部改用 `USING (current_user_is_admin())`。symptom 是「DB 有 row、auth.users 也有，但 getCurrentUser 回 null + redirect 到 no-access」

33. **Edge runtime + Supabase `from()` 不可靠** — Day 1 把 profile lookup 放在 `proxy.ts`（Edge runtime）裡，production 偶發 500。Edge 能跑 `auth.getUser()` 但跑 `.from("profiles").select(...)` 不穩。解法：proxy 只做 session refresh + redirect 沒登入；profile 白名單檢查移到 `(main)/layout.tsx`（Node runtime）。把所有需要 DB 查詢的東西留在 Node runtime

34. **Vercel Preview env vars 跟 Production 是分開的** — Production 設好 `NEXT_PUBLIC_SUPABASE_URL` 等不代表 Preview 也有。Preview deployment 看不到 env var → `createServerClient` 拿到 undefined → 整站 500。解法：env var 設定時要勾 All Environments（CLI: 用 Vercel REST API `POST /v10/projects/.../env` with `target: ["preview"]`），或在 Vercel Dashboard 三個環境都打勾

35. **Supabase OAuth `redirectTo` 嚴格比對** — `redirectTo` URL 帶 query string（如 `?next=/`）會跟 allow-list 的純 URL 比對失敗，Supabase 默默 fallback 到 `site_url` (production)。Preview branch 上的 user 會被 OAuth 完成後丟到 production，超詭異。解法：`redirectTo` 永遠送乾淨的 URL（無 query），post-login `next` 用 sessionStorage 暫存。callback 完成後 server redirect 到 `/auth/redirecting` (client page)，client 讀 sessionStorage 跳目的地

36. **Next.js 16 用 `proxy.ts` 不是 `middleware.ts`** — Next.js 16 把 middleware 改名為 proxy（功能一樣）。檔案在 `src/proxy.ts`，export `async function proxy(request)` 不是 `middleware`。如果同時有 `middleware.ts` 和 `proxy.ts` build 會直接 fail

37. **Vercel cron 認的是 `CRON_SECRET` bearer,不是 `x-vercel-cron` header**（2026-09-04 更正）—— 這一條原本寫著「header 不能從外部 spoof」,而且說 `CRON_SECRET` 沒設也不需要設。兩句都是錯的。
    對 prod 打 `curl -H 'x-vercel-cron: 1' -X POST .../api/cron/reindex-products` 會回 200,同一個請求不帶 header 回 401 —— 那個 header 是任何人都能自己加的字串,Vercel 沒有承諾會把它從外來請求裡剝掉。
    實際狀況是 **兩個 Vercel 專案都有設 `CRON_SECRET`（且同值）**,Vercel Cron 觸發時自己會送 `Authorization: Bearer $CRON_SECRET`,spechub sync 完打 engenie 也是送這個。所以 header 分支從頭到尾沒有在承擔任何工作,只是多開了一扇門。
    `gateOrCron()` 現在只有兩條路:**bearer（constant-time 比對）→ user permission**。

---

## Archive: PDF Generation Pipeline (#38–#44, #46, #48)

> Moved from inline 2026-05-12 — all stable since the
> multi-language datasheet + Drive folder hardening landed (commits
> `55c7b39`、`9e5b406`、`a98d61f`). Keep here for reference when
> touching `uploadPdfToDrive` / `resolveLocaleLineFolder` /
> Puppeteer / Toaster mounting.

38. **`versions` table unique constraint 一定要含 `locale`** — 早期建表用 `UNIQUE (product_id, version)`，沒包 locale。EN v1.0 存在後再 INSERT zh-TW v1.0 撞 duplicate key，`/api/generate-pdf` 又沒檢查 insert error → silent fail。products.current_versions 仍被更新成假裝 zh-TW PDF 存在，UI 顯示 "Regenerate v1.0" 但實際 versions row + Drive 都空。00013 migration 已修，constraint 改 `(product_id, version, locale)`

39. **Drive PDF 上傳要分 EN/locale 用不同 parent + 用 `getLocaleSuffix()`** — `uploadPdfToDrive` 早期 bug：(a) filename 用 raw `locale`（產生 `_zh-TW.pdf`，正確應該是 `_zh.pdf`），(b) 上傳時 parent 永遠用 EN line 資料夾（locale PDF 跑去 nested 在 EN 線下），(c) 沒檢查同名舊檔，每次 Regenerate 累積一份。修法：parent 用 `resolveLocaleLineFolder()`（auto-create sibling locale line folder），filename 用 `getLocaleSuffix(locale)`，list 同名 → 第一個 update 內容、其他 trash

40. **Service account 在 Shared Drive 通常 `canTrash=true canDelete=false`** — `drive.files.delete` 對 PM 擁有的 Shared Drive 內檔案會回 404（其實是 permission denial 偽裝）。要刪檔一律用 `drive.files.update({ trashed: true })`。Trash 是 reversible 的，service account 自己建的檔也適用。`uploadPdfToDrive` 的去重和 `cleanup-misplaced-locale-pdfs.mjs` 都用 trash

41. **Drive locale line folder 自動建** — 從 2026-05-06 起，`resolveLocaleLineFolder()` / `resolveLocaleDsImagesFolder()` 找不到 sibling locale line folder（如 `Cloud Camera_zh`）時會**自動建在 root 底下**，而不是 throw。容忍 PM typo: 先找 canonical (`Cloud Camera_zh`)，沒有再找 `Cloud Camera_zh-TW` / `Cloud Camera_ZH` / `Cloud Camera_jp` (legacy ja 命名)，找到任何一個就用 + warn。都沒找到才建 canonical。改的是雙刃劍：少了 PM friction 但 typo 也不會被發現，所以要看 console.warn

42. **Sheet 同 model 出現多次 → sync ping-pong** — 早期 `loadAllProductsFromSheet` 用 `Map.set()` 在 column loop 裡，最後一個 occurrence 贏；`findModelColumn`（單 model 用）只回第一個。所以全線 sync 跟單 model resync **抓到不同 column**，每隔幾次互相覆寫。修法：兩者都用 first-occurrence + `seenModels` Set 跳過重複，console.warn 提醒 PM 清 Sheet。symptom 是「value 看起來在 NEW/OLD 之間 ping-pong，每次 sync 結果不一致」

46. **Puppeteer 自 fetch 撞自己的 auth gate** — `/api/generate-pdf` 內部呼叫 Puppeteer 抓 `/preview/[model]`。Day 3 加 auth proxy 後，這個 internal request 沒 cookie → 被 redirect 到 `/auth/sign-in` → Puppeteer 把 sign-in 頁印成 PDF。修法：proxy 認 `x-vercel-protection-bypass: $VERCEL_AUTOMATION_BYPASS_SECRET` header（generate-pdf 已經有附給 Puppeteer 用於 Vercel Deployment Protection），同個 secret 兩用

48. **`(print)/layout.tsx` 沒有 Toaster** — 預設只 export children，不 mount Toaster。print-toolbar（在 preview 頁）用 sonner toast 之前要記得在 print layout 也 mount `<Toaster />`，不然 toast 出不來

> Moved from inline 2026-07-24 — stable since the multi-language datasheet
> shipped; only relevant when touching the translation editor or the PDF
> toast flow.

47. **Browser popup blocker 會擋 async-after `window.open`** — 修法：`toast.success(..., { action: { label: "Open PDF", onClick: () => window.open(...) } })` — toast 上的 click 是真實 user gesture

49. **Translation Save & Confirm 不能綁 `dirty`** — Save 條件 = 「有翻譯內容 AND (locale 還是 Draft OR dirty)」；Preview 對 Draft locale 跳 toast；Draft 狀態按鈕 amber + pulse。三層一起做

---

## 從 CLAUDE.md 移入（2026-07-29）

Cloud 封面版面的內部細節,以及在 `product-line-onboarding.md` 已完整說明的一條。

51. **`balanceColumns` 要用「高度」+ `splitOccurred` flag 必設** — 枚舉 split index 挑
    `|leftH - rightH| + overflow_penalty` 最小；fitSection 兩個分支都要 set 旗標，否則好版面被
    count-based 覆寫。

52. **Features 排列 = balanced column-first** — 順序填左欄到接近總高一半，剩下進右欄（保留
    PM 優先順序 + 視覺平衡，不要 height-greedy 交錯）。

53. **新產品線設定容易把 `drive_folder_id` 跟 `ds_images_folder_id` 填反** — drive_folder_id
    是「產品線」資料夾、ds_images_folder_id 是裡面的「DS Images」子資料夾。設定時跟 PM 確認層級。


---

## 66. `max-width`/`max-height` 只封頂、不放大（2026-08-03/05，已修）

> 從 CLAUDE.md 移入 —— 三個受害者（Cloud 封面產品圖、hardware 圖、Cloud AP 天線圖）
> 的程式都已修好，規則本身收錄在 `product-line-onboarding.md`。留全文是因為
> 「留白在無意間當縮放控制」這個現象很難自己想到。

**`max-width`/`max-height` 只封頂、不放大 —— 圖片尺寸會變成「PNG 像素數說了算」**
    （2026-08-03 Cloud 封面產品圖事件）—— 封面本來寫 `max-width:290pt; max-height:100%`,
    於是渲染尺寸 = 該檔的像素數 ×0.75,超過才被壓到 290pt。結果 ECW230 印出 **290×296pt**
    （InDesign 原稿是 193×195）、ECW230S 290×312（原稿 183×184）;而 ECW260 看起來正常
    **純粹是它的檔案剛好夠小**。引爆點是 **pitfall 裡那個為 SE110 加的 `sharp.trim()`**——
    它對每條線每張 PNG 都生效,會同時改寫像素數**和長寬比**（ECW230S: 3800×2138 寬圖 →
    1313×1413 高圖,渲染高度 163pt → 312pt）。**透明邊距一直在無意間當縮放控制**,裁掉後
    就從「太小」盪到「太大」。修法:**框決定尺寸,不是檔案** —— 容器固定成參考稿量到的
    `x 311-587, y 269-464`,img 改 `width/height:100% + object-fit:contain`。
    ⚠️ 同一支還埋了**寫死的 4pt 重疊**:`.overview-section` 到 x306pt,舊容器卻從 x292pt 起,
    只要圖寬到撞上限就一定壓到文字（五台實測都是精準 4.0pt）。**改共用版面 CSS 前先去量
    InDesign 原稿**（`pymupdf` 抽 image bbox）,不要憑感覺調。
    （Transceiver 曾用 `tx-cover` 另一種構圖 opt-out;2026-09-24 起改回跟 Cloud 同版,也走填滿規則。）
    hardware 圖已於 `7edc4b7` 收編（`width:530pt` + `max-height` 只當保險）。

    **（2026-08-05 補：Cloud AP 天線圖是第三個受害者,而且反過來踩）** —— 天線圖寫的是
    `width:158pt; height:158pt`,框有決定尺寸,但**框開得太小又是正方形**:PM 的極座標圖
    旁邊帶 legend,長寬比 1.00–1.42（中位數 1.37）,`object-fit:contain` 一 letterbox 就變
    158×115,而欄寬其實有 **259pt**（`(612 − 2×35 padding − 24 gap) / 2`）。兩層一起,實際
    印出來只有參考稿的三分之一面積。修法同源:`width:100%` 讓欄決定寬度、`height:auto`
    讓來源比例決定高度、`max-height` 收尾。
    ⚠️ **`max-height` 這裡不是純保險,是「不要太滿」的那個旋鈕**:頁高預算其實給到
    2 排 262pt / 三排 160pt,但實際用 **207pt / 150pt**。原因是**方形來源**（ECW215、
    ECW510L）填滿欄寬後高度就衝到 259pt,第二排的 pill 會直接貼在上一排的圖底下 ——
    橫式來源自己只要 187–209pt,所以壓低只咬到那些偏方的圖,剛好就是看起來擠的那幾頁。
    另外 row gap 30pt > column gap 24pt（換排的分隔感要大於換欄）、pill 到圖 14pt。
    算式寫在該段註解裡,動 row gap / label / padding 就要重算。
    另一半是資產面:同樣 850×620 的檔,內容填滿度從 **84% 到 100%** 都有 ——
    **留白等於在偷偷當縮放控制**,所以「同一台機器兩張圖看起來一樣大」根本不成立。
    `/api/upload-image` 的 radio_pattern 現在會 `trimPlotMargin()`（連白底 JPG 也裁,
    和 sync 那支只裁 PNG 透明邊的 `trimTransparentEdges` 分開;Drive 仍存 PM 原檔,
    Storage 存渲染用的裁切版）。既有 72 張已用
    `scripts/trim-radio-pattern-margins.mjs` 補跑（原檔備份在 repo 外的
    `~/dev/DS-system/_archive/radio-pattern-originals-2026-08-05/`）。
    ⚠️ 覆蓋 Storage 後 **CDN 會續發舊 bytes 一段時間** —— 量測前記得
    `page.setCacheEnabled(false)`,否則會以為 backfill 沒生效。

59. **locale 的「可否生成」與「版號」都不能掉回英文**（2026-07-23 ECW260 ja 事件）——
    preview 渲染的是 locale 解析後的內容（`localeHardwareImage || EN`、翻譯後 overview/
    features），但 `canGenerate` 當時檢查英文欄位，導致「日文版齊全但英文硬體圖缺」的
    ECW260 永遠無法生成。**gate 一定要跟 render 讀同一組值**。同一支也踩到:
    ① transceiver 本來就沒有 hardware image，gate 要比照 product-detail 豁免;
    ② `version` 掉回 `product.current_version` 會讓沒產過的 ja 顯示「Regenerate v1.1」——
    locale 版號互相獨立，沒有就是 `0.0`（toolbar 的 never-generated sentinel）。
    另注意 **Model page 的 🌐 語言選單走另一條路徑（只 gate `confirmed`）**，所以會出現
    「preview 擋、Model page 可生成」的不一致。

65. **Drive 目標資料夾進了垃圾桶 → 系統會「成功」但檔案消失**（2026-07-30
    Broadband EOC 事件）—— 垃圾桶裡的資料夾**API 仍可寫入**,所以 generate-pdf
    照樣回報成功,兩份英文版 PDF 靜靜躺在垃圾桶。圖片那邊反而更陰:資料夾被
    連帶刪除時裡面的圖也標記 trashed,`trashed = false` 查詢**回空清單而非報錯**,
    呼叫端會把「列得到但空的」當成「PM 把圖刪了」→ 清空 DB 欄位。
    現在兩條路徑都有防護:`assertFolderUsable`（drive-versions,直接 throw）與
    `folderUnavailable`（drive-images,降級成「沒看到」不動 DB）。
    ⚠️ **`drive_folder_id` / `ds_images_folder_id` 指向的資料夾會被 PM 手動刪掉**
    —— EOC 與 Orin Box 都被 engenius.ad 刪過（新建的線他們不認識）。建線後要跟
    PM 說一聲那個資料夾是系統在用的。

（#59 / #65 於 2026-08-12 自 CLAUDE.md 歸檔：兩者的根因都已在程式裡防住——`canGenerate` 已改讀 locale 解析後的值，Drive 兩條路徑都有 `assertFolderUsable`／`folderUnavailable`。留存是因為「為什麼要這樣寫」不看紀錄推不出來。）

---

> 64 / 67 於 2026-08-13 自 CLAUDE.md 歸檔：根因都已在程式裡防住（`waitForFonts`、
> 讀寫兩端 `alignToSource`），CLAUDE.md 只留可操作的摘要。留全文是因為症狀（本地重現不了、
> UI 看不見的尾巴）不看紀錄推不出來。

64. **CJK 字型：CSS 要指名，產 PDF 前要主動載入**（2026-07-29 EOC610 ja 亂碼）——
    兩件事一起才成立:① Broadband/DC 版型的 `font-family` 只寫 Roboto/Manrope,
    兩者都沒有 CJK 字符;② `/api/generate-pdf` 只等 `networkidle0`。
    **本機 macOS 有 PingFang TC 會自動 fallback,所以這個 bug 在本地永遠重現不了**
    （CDP `CSS.getPlatformFontsForNode` 一問就知道:本機連 Cloud 版型也是走系統字型,
    webfont 從沒真的上場）。Vercel 的 chromium 沒有日文字型 → 缺字直接印成空白
    （PDF 裡是 `\x00`,同事在 Windows 開就是豆腐）。
    **`document.fonts.ready` 不夠** —— 實測 ready 之後 loaded 分片是 **0**;
    Google Fonts 的 CJK 是數百個 unicode-range 分片、排版時才 lazy 抓。
    現在 route 用 `waitForFonts(page)`:蒐集頁面所有 font-family × weight,
    對 `document.body.innerText` 呼叫 `document.fonts.load()` 逼出所有需要的分片,
    再等一次 ready。**新版型組件務必把 locale 的 CJK 字型放進 font-family 最前面**
    （`lib/datasheet/typography.ts` 的 `cjkFontFor`）。

67. **翻譯的 feature 陣列不會跟著英文縮短 —— 多出來的尾巴 UI 看不見卻會印出來**
    （2026-08-03 ECP106 zh-TW 事件）—— PM 7/31 從 sheet 拿掉 2 條 feature（其實是把
    `Safety`/`Integration` 的項目符號拔掉,那兩行本來就是小標題,sync 正確地不再匯入）,
    英文 12 → 10。但 `product_translations.features` 還是 12 條:編輯器的 state 直接
    `existing?.features` 照抄,而畫面是 `englishFeatures.map(...)` 只畫 10 列 →
    **第 11、12 條在 UI 完全看不到,存檔時卻原封不動送回去,datasheet 就印出來**。
    使用者看到的「重複」是巧合:刪掉第 6、10 條後,新的第 9、10 條剛好就是舊第 11、12 條
    的來源句。已在**兩層**對齊（編輯器 `alignToSource()` + `/api/translations/product`
    伺服端截齊,不依賴呼叫端）。**新增「陣列跟著另一個陣列長度走」的欄位時,務必在讀取端
    和寫入端都對齊**;spec_labels 也是同款契約。
    附帶:`Return EXACTLY the same number of lines` 只寫在 prompt 裡,程式沒驗證 ——
    AI 翻譯那條路徑靠 `englishFeatures.map((_, i) => lines[i] ?? "")` 夾取才沒出事。

## 從 CLAUDE.md 移入（2026-08-23）

> 這批不是「已經解決」，是**只在動到特定東西時才需要**：分頁常數、category
> 判斷、圖片欄位、新版型的多語系、加語系。CLAUDE.md 留一行摘要加連結，
> 真要動那一塊時再過來讀全文。
>
> 留在 CLAUDE.md 的三條（#45 / #62 / #69）是**改任何東西都可能踩到**的，所以不搬。

50. **Pagination 常數一定要對齊實際 CSS** — `AVAILABLE_HEIGHT = 792 - TOP_BAR - SPEC_TITLE -
    BOTTOM_MARGIN`；SPEC_TITLE_HEIGHT 62pt、SPEC_BASE_ROW_HEIGHT 23pt、
    **CATEGORY_HEADER_HEIGHT 18pt + SECTION_GAP 12pt**（2026-08-13 拆開:分類條高度與「分區之間」
    的間距是兩回事,SECTION_GAP 不套用在每欄第一個分區,合成一個數字會每欄高估 12pt）；
    **CJK row metrics 更大**（JA 24pt / zh-TW 25pt）；**`SPEC_LABEL_LINE_HEIGHT` 8pt**
    是「值續段」那一列沒有標籤時要扣回去的高度（見下）。`splitIntoPages(sections, locale)` 必須傳
    locale。每改 preview CSS 必須同步檢查這些常數。
    ⚠️ **不要用 CSS 加總去「精算」這些數字** —— baseRowHeight 是量真實 PDF 得到的,不是推導的
    （日文照 CSS 把 padding/標籤/值/框線加起來是 ~28pt,校準值卻是 24）。所以 8pt 這個回饋值
    **故意小於標籤實際佔的高度**:少扣一點 = 估計偏保守 = 浪費一點留白,多扣 = 印出紙外。
    在一個已知會錯的模型上做精算,錯的方向會反過來。
    ⚠️ **規格頁分區間距放在 `.spec-col > div + div`,不是分類條上**（2026-08-13）—— 每個分區是自己的
    wrapper div,所以灰色分類條全都是 `:first-child`,`.spec-category-header:first-child{margin-top:0}`
    會把**所有**分區的上緣間距清成 0（原本 CSS 寫的 6pt 從沒生效過,分類條一直貼著上一區最後一列）。
    最後一列另用 `.spec-row:last-child{border:none}` 去掉懸空的底線。
    ⚠️ **值被切到下一欄時,續段那列不印標籤**（2026-08-20,四個語系一致）—— 一條規格的值塞不進
    左欄時會從換行處切開,頭段留在原標籤下、尾段流到右欄。尾段以前掛 `「原標籤 (cont.)」`,
    在欄首讀起來像「另一條名字結尾是 (cont.) 的規格」而不是上一條的延續,而且會把一個英文字
    塞進 ja/zh-TW 的規格表中間。現在改成 `SpecRow.isValueContinuation`,渲染端**整個不輸出**
    `.spec-label` 那個 div。
    ⚠️ **標籤設成空字串沒有用** —— 空 div 照樣佔一個 line box（日文 8pt × 1.5 ≈ 12pt）,右欄
    頂端會開一塊空白。必須是條件式不渲染。
    ⚠️ **這條規則橫跨 pagination 與 renderer,只改一邊會靜靜錯位** —— 凡是量「分頁後」的列高
    都要走 `estimateRowHeight(row, locale)`（會扣 `SPEC_LABEL_LINE_HEIGHT`）,不是
    `estimateItemHeight(value, locale)`;後者只服務還沒分頁、不可能有續段的呼叫端
    （`layout-check` 的 long_items）。另外值長到跨三欄時,中間那段自己也已經沒有標籤了,
    切點算式要依「這一列實際有沒有標籤」取 base,否則中間段會少算約 8pt。
    ⚠️ **`splitIntoPages` 的 force-fit 分支會塞爆欄位** —— 欄位空但 section 過高時硬塞（防無限迴圈）,
    塞完原本沒人檢查 → 內容印出紙外。已加 `HARD_COLUMN_LIMIT`（= AVAILABLE + 大部分 BOTTOM_MARGIN,
    留 30pt 給頁碼）事後把超出的 section 擠到下一頁;順序要注意:**左欄溢出得連右欄一起擠**,否則規格
    會亂序。`balanceColumns` 的防溢版只在「沒有 section 被切開」時跑,擋不到 force-fit 這條路徑。

60. **`products.product_image` / `hardware_image` 是 `NOT NULL DEFAULT ''`** —— sync 的
    「Drive 檔案已刪 → 清空 DB」分支曾寫入 `null`，觸發 23502 但 supabase-js 只回
    `{error}` 不 throw（pitfall #45 同源），整句 update 靜默失效 —— 連同一句裡的
    `sheet_last_modified/editor` 也一起沒寫進去。要清空請寫 `""`。
    推論法則：**空字串 = 從沒填過**（欄位 default），不是「被清掉」。
    （2026-07-24 補：`/api/upload-image` 的 DELETE 也踩同一坑 —— 刪圖時 Storage/Drive
    有刪、DB 沒清，等於「刪除圖片」功能一直半殘。已一併改成寫 `""`；
    `product_translations.hardware_image` 本身 nullable，那裡維持 `null` 才對。）

61. **「依 category 而異」的判斷不要各元件各寫一份** — 同一個特性散在
    preview/[model]、product-detail、dashboard-content 三處，結果 Data Center 上線後
    ① 內頁 QR 卡片只認 `isTransceiver`，DC 線落到 `qr.engenius.ai/qsg/{model}`（不存在的頁），
    但 datasheet 印的是 Contact Us —— **兩個畫面對同一台機器講不同的話**；
    ② dashboard 的 `isAP` 用 **`category.toLowerCase().includes("ap")`**，
    `"Edge Network Appliances"` 的 **Appli-ap-ances** 命中 → 長出 Radio Pattern 欄位
    （另外兩處都是 `=== "APs"`）。**子字串比對 category 是地雷，一律精確比對**。
    現已集中在 **`lib/datasheet/qr.ts`**（`usesContactUsQr` / `usesTwoHardwareImages`），
    新增這類特性請加在那裡，不要在元件內就地判斷。
    （2026-07-30 補：**Cloud 模板自己的 QR 是最後一個沒收編的**——`preview/[model]/page.tsx`
    還留著本地的 `isTransceiver` 判斷，所以把 category 加進 `CONTACT_US_CATEGORIES`
    只改到產品頁、datasheet 依然印 `/qsg/`。Station Outdoor 上線時就中這招:兩個畫面
    又對同一台機器講不同的話,而且指向一個不存在的頁。已改吃 `usesContactUsQr()`,
    現在加進那個 Set 就真的兩邊都生效。）

63. **新做自訂版型時最容易漏掉多語言**（2026-07-24 EOC610 ja 事件）—— Broadband
    與 Data Center 兩個組件都寫死 `getDict("en")` / `locale="en"`,而且
    `page.tsx` 的翻譯載入區塊原本在**版型分派之後**,那兩個分支 early return
    根本跑不到。症狀:日文 preview 出英文、Generate 產出英文版又卡在英文硬體圖缺。
    新增版型組件時**必收 `locale` + `translation` 兩個 prop**,並且:
    ① 標題走 `dict` 不要寫字串;② 硬體圖優先用該語系的（callout 印在圖裡）;
    ③ `PrintToolbar` 要收真 locale + `translationConfirmed`;④ `canGenerate`
    讀「該語系實際渲染的值」(同 pitfall #59,已歸檔於 [`docs/common-pitfalls.md`](docs/common-pitfalls.md))。

67. **翻譯陣列（features / spec_labels）不會跟著英文縮短,尾巴 UI 看不見卻會印進 PDF** —
    新增「陣列長度跟著另一個陣列走」的欄位時,**讀取端和寫入端都要對齊來源長度**
    （編輯器 `alignToSource()` + `/api/translations/product` 伺服端截齊,不依賴呼叫端）。
    全文（ECP106 zh-TW 事件）見 [`docs/common-pitfalls.md`](docs/common-pitfalls.md)。

66. **圖片尺寸要由「框」決定,不是由檔案的像素數決定** — `max-width`/`max-height`
    只封頂不放大,所以渲染尺寸會變成「PNG 像素數說了算」。封面產品圖、hardware 圖、
    Cloud AP 天線圖三處都中過,而且 `sharp.trim()` 裁掉透明邊後會同時改寫像素數**和長寬比**,
    把「太小」盪成「太大」。**留白一直在無意間當縮放控制。**
    修法一律是 `width/height:100% + object-fit:contain`,框用參考稿量到的尺寸。
    **改共用版面 CSS 前先用 `pymupdf` 量 InDesign 原稿。**
    全文（含三次事故的實測數字與 row/column gap 算式）見
    [`docs/common-pitfalls.md`](docs/common-pitfalls.md)。

64. **CJK 字型要在 CSS 指名、產 PDF 前主動載入** — `font-family` 只寫 Roboto/Manrope
    沒有 CJK 字符,而 `document.fonts.ready` 不夠（Google Fonts CJK 是數百個 lazy
    unicode-range 分片）。route 用 `waitForFonts(page)` 對 `body.innerText` 逼出分片。
    **新版型組件務必把 locale 的 CJK 字型放進 font-family 最前面**（`cjkFontFor`）。
    ⚠️ **本機有 PingFang TC 會 fallback,這 bug 本地永遠重現不了** —— Vercel 缺字印成
    `\x00`。全文（EOC610 ja 事件）見 [`docs/common-pitfalls.md`](docs/common-pitfalls.md)。

68. **「是不是 CJK」不要用「有沒有 TYPOGRAPHY_DEFAULTS」來推導**（2026-08-06 加 es 時發現）——
    `cjkFontFor()` 原本寫 `const defaults = TYPOGRAPHY_DEFAULTS[locale]; if (!defaults) return null;`。
    在只有 ja / zh-TW 的世界裡「有 defaults」和「是 CJK」是同一件事,所以看不出問題。
    加西文時如果照舊 recipe 補上 `TYPOGRAPHY_DEFAULTS.es`,`cjkFontFor("es")` 就會回
    Roboto,被塞到 **Data Center 版型的 Manrope 前面**,整份 DC 西文 datasheet 悄悄換字體。
    **同一類錯誤的第三次**（#61 用子字串比對 category、#63 版型寫死 locale）——
    現在改成明確的 `CJK_LOCALES` set + `isCjkLocale()`,`preview/[model]`、
    `typography-editor`、typography API 三處共用。
    ⚠️ **原本的衍生規則已於 2026-08-10 作廢**。當時寫「拉丁語系不要有 defaults entry、
    不要出現在設定頁」,現在 en / es **兩者都有了** —— 而且是安全的,正因為這條 pitfall
    的修法（明確 set 而非推導)已經就位。真正的規則是:
    **`TYPOGRAPHY_DEFAULTS` 有沒有某語系 ≠ 那個語系是不是 CJK**,兩件事各自判斷。
    設定頁的語系清單現在從 `TYPOGRAPHY_DEFAULTS` 推導,所以「設定頁列出它」⇔
    「算繪端真的會讀它」,不會再出現按了 Save 卻沒作用的面板。
    **行高／內文色／頁尾樣式刻意不進設定頁** —— 那三項跟著文字系統走（拉丁 vs CJK）,
    由 `preview/[model]` 依 `isCjkLocale()` 挑。開放成可依語系設定 = 有人能把西文
    設成 CJK 行距 = 封面破版。


70. **Client component 的 state 用 props 當初值,而伺服器在表單外面寫了同一批欄位 ——
    畫面不更新,而且下一次存檔會把它蓋掉**（2026-08-23,Tender Datasheets 封面文案）。
    `const [headline, setHeadline] = useState(doc.headline ?? "")` **只在掛載那一次讀 props**。
    「從既有型號帶入」在伺服器把封面文案寫進 `project_datasheets`,然後 `router.refresh()`
    讓 server component 帶新的 `doc` 重畫 —— 那幾格還是空的,而資料庫是滿的。
    **「看起來空的」是輕的那一半。** 未存變更的判斷（`initial`）是從 `doc` 算的,所以
    refresh 之後 `initial` 有值、`current` 是空的 → **表單變成 dirty,按儲存就把空值寫回去**,
    蓋掉剛剛才寫進去的文案。intake 接受 `doc_field` 提案時寫同樣那幾格,同一條路。
    修法跟同檔案上方的 `drafts`（型號清單）協調完全一樣 —— 那段當初就是為了
    「加了型號但編輯器還顯示 0 台」加的,**這次是同一個 bug 出現在表單的另一半**：
    記住「伺服器上次給我們看的值」,只在**欄位還等於那個值**（= 人沒動過）時才認領新值,
    並用 functional setter 讀當下的值,免得每個按鍵都變成 effect 的依賴。
    **通則:任何會在表單外面寫同一批欄位的動作（seed、AI 套用、批次工具）,
    都要問一次「表單會不會知道」和「下一次存檔會不會蓋掉」。**

71. **`(main)` 的東西要驗,就把它拆成元件**（#62 的解法,2026-08-24）。
    #62 說 `(main)` 群組的頁面 headless 驗不了（白名單 gate,帶 bypass header 也會 307）。
    可行的作法:把要驗的部分從 page 拆成 `components/` 下的元件,再寫一個**臨時**的
    `src/app/auth/probe/page.tsx` 用假資料渲染它 —— `/auth/` 是 `proxy.ts` 的公開前綴,
    不需要 session。列表表格三種列的形狀、編輯器的 prefill、面板的 patch 形狀都是這樣驗的。
    ⚠️ **probe 頁一定要在 commit 前刪掉**,它在 `/auth/` 底下就是免登入的。
    stub `window.fetch` 可以連 API 都不用碰。**這也是把 UI 從 page 拆出來的第二個理由**
    （第一個是 page 太長）。

## 從 code review 移入（2026-09-04）

72. **「收緊」一個設定也是一種改動,要問「我剛拿掉的東西有誰在依賴」。**
    為了消掉 Supabase linter 的 `function_search_path_mutable` 警告,migration 00048
    把每一支被標記的函式釘成 `set search_path = public`。對 `match_documents` 來說
    那不是「比較嚴」而是**錯的**:`<=>` 是 pgvector 的距離運算子,而 pgvector 裝在
    **`extensions`** schema。把路徑釘成只有 `public`,等於把整個查詢賴以存在的運算子
    拿掉,每一次呼叫都噴:

    ```
    operator does not exist: extensions.vector <=> extensions.vector
    ```

    也就是 **Ask 的檢索、以及每一則 Ask 回答,從那支 migration 上 prod 起就壞了**。
    ⚠️ **沒有任何東西叫。** 路由自己的 catch 把它當成一則訊息回給前端;唯一的線索是
    `llm_usage_events` 不再長出新列（就是 pitfall #68 講的那個健康檢查）。
    它是後來為了別的事手動呼叫函式才撞見的,而剛好那三天沒有人用 Ask,所以沒有實害。
    修法是 `set search_path = public, extensions`（migration 00052）——
    釘住 search_path 仍然是對的,只是要包含函式真正依賴的 schema。

    **同一波裡的第二次**:拿掉 `/api/sync` 的 `export async function GET`,理由完全正確
    （GET 會在點連結時帶 cookie,所以 `/api/sync?force=true` 貼進聊天室就是一鍵全量同步）。
    漏掉的是 **Vercel Cron 就是用 GET 呼叫的** —— 隔天早上的排程回 405,而
    `last_synced_at` 停住看起來就跟 Smart Sync 判定沒變更一模一樣。
    修法是 `requireCron()`（`@eg/auth/session`）:方法留著,但只收 `CRON_SECRET` bearer、
    不收 session。**驗證方式不是查文件而是查紀錄** —— 看 engenie 的 09:30 排程
    在 header 分支被拿掉之後仍然回 200,才確定 Vercel 真的有送 bearer。

    **通則:安全性的收緊和功能改動一樣會壞事,而且更難發現,因為它的失敗形狀是
    「少了什麼」而不是「多了什麼」。每一次收緊都要問一次:我剛拿掉的東西,有誰在用?**

73. **分不清「沒有」和「失敗」的時候,不要動資料;能降級就不要中斷。**
    這一條有三個現場,形狀一樣:
    - **圖片同步**:`folder_listed` 只說「資料夾列得出來」,所以下載 429、Storage 上傳失敗、
      或 `ds_images_folder_id` 指高了一層(列出 0 個檔案),全都被讀成「這張圖被刪了」
      而清掉 `products.product_image`。資料夾指錯的話是**整條產品線**。
      修法 `canClear()`:要求資料夾列得出來、不是空的、而且**這一張**沒有出錯。
    - **Ask workspace**:五個裡四個沒有 passcode,其中 `mkt` / `sales` 掛著部門知識領域,
      而 `/ask/mkt` 不難猜。選項是「全部關掉」「等人決定」或「繼續運作但拿掉私有的那一半」。
      `allowedKnowledgeAreas()` 走第三條:workspace 照常運作、保留產品 scope,
      在有人給它 passcode 之前不從私有那一半回答,並記錄擋掉了哪些。
    - **從 sheet 消失的產品**:偵測並回報（回應 + Telegram）,但**不自動改 status**。
      看到不在就下架,會讓整理 sheet、改型號名、或一次只讀了一半,
      都悄悄把一台在賣的產品從網站上拿掉。

    **通則:破壞性的動作需要一個明確的肯定訊號,不能只靠「沒有看到相反的證據」。**

74. **先寫再刪,不要先刪再寫（ingest 四條 pipeline）。**
    `text_snippet` / `file` / `vertical_guide` / `refined` 都是先 `delete` 掉該來源的
    chunk、再去 embed,而中間隔著一次會 429 的網路呼叫。失敗的時候來源就沒了 ——
    對 text snippet 來說,被刪掉的 chunk 0 上存著原始 markdown,那是**某人打的字唯一的一份**;
    對檔案上傳更糟,檔案已經在 storage 裡而指向它的列不見了,連刪都刪不掉。
    修法在 `lib/rag/replace-chunks.ts`:upsert 的 key 是
    `(source_type, source_id, chunk_index)`,所以 0..n-1 會就地覆蓋,
    **寫完之後才 `trimStaleChunks()` 砍掉變短時多出來的尾巴**。
    失敗的 embed 於是只是「這次沒更新」,而不是「這個來源沒了」。

75. **只記「值」的快取在並行下等於沒有快取,而且會把副作用做好幾次**（2026-09-04）。
    `resolveLocaleDsImagesFolder` / `resolveLocaleLineFolder` 在查完之後才把資料夾 ID
    放進模組級 Map。產品一台一台跑時沒問題;改成四台並行之後,前四台**同時** miss、
    同時走 Drive —— 而這兩支函式找不到資料夾會**自動建一個**,所以會建出四個 `DS Images`。
    修法是記 **promise** 不記值（`memoInFlight`）:第二個呼叫者等第一個的結果,而不是
    自己再做一次。**失敗的 promise 要踢掉**,否則一次暫時的 Drive 錯誤會變成這個 warm
    instance 往後每一次的固定答案。每次 run 的 `DriveListingCache` 也是同一個形狀。
    **通則:把串行改成並行時,每一個「先查快取、沒有就做」都要重看一次,
    特別是「做」有副作用的那些。**


## 從 datasheet 封面照移入（2026-09-08）

## 67. 量一個區域的**平均值**，會把「文字讀不讀得到」這件事藏起來（已修）

**症狀**：使用者回報 Data Center 封面的內文看不清楚。量測卻說沒問題——文字區的
平均亮度換算成白字對比是 **18:1**，低於 3:1 的像素只有 0.5%。數字漂亮，畫面糊。

**原因**：那 0.5% 不是隨機散布的，是**幾條很窄的垂直亮帶**——機櫃的 LED 燈條。
文字剛好橫跨其中一條。平均值把它們稀釋掉了，而人眼看到的是筆畫在亮點上散開。

**通則**：判斷「文字壓在圖上讀不讀得到」要看**尾端**（p99、最差值、低於門檻的比例），
不能看平均。平均只回答「這張圖暗不暗」，那不是同一個問題。
`lib/datasheet/cover-photo-check.ts` 就是照這個寫的——它只回報尾端。

**而且不要只相信量測**：這次是把版型的 hero 區用同一份 CSS、同一張圖、真實 pt 級數
**實際渲染出來**才看見的。量測能抓到眼睛會忽略的，渲染能抓到量測會平均掉的，兩個都要。

**連帶的第二個原因**：`.hero-overview` 當時是 `WT.light`。那是**唯一**有內文壓在
照片上的封面，而 300 是刻度裡最細的一階——在原本的純色漸層底上沒事，換成照片才不行。
**底從色塊換成影像時，壓在上面的字重要重新檢討。**

## 68. 一鍵刪掉的東西，通常是唯一一份（已修）

封面照候選的 `×` 原本是單擊即刪，而且會連 Storage 檔案一起移除。面板第一次被使用者
打開就誤刪了一張。救得回來純粹是因為原始檔還在暫存目錄。

**當時的判斷錯在**：把「移除一個候選」想成輕量操作。但清單上限只有 3 張，被刪的那張
**通常就是任何人手上唯一的一份**。

**通則**：一個動作要不要確認，看的不是它在 UI 上有多小，而是**失敗的代價可不可逆**。
尤其當它和「切換」（安全、可逆）這種操作**並排在同一個面板裡**、目標又只有 16px 的時候。

## 79. 同一列的第二個寫入者漏帶一個欄位，等於把它清成 null（2026-09-18，已修）

規格備註上線隔天 MKT 就回報：**日文版的備註翻譯完、PDF Preview 還是英文**。

翻譯編輯器有兩個按鈕會寫同一列 `product_translations`——**Save 和 Preview**
（預覽畫的是「已存的內容」，所以它也得先存）。Preview 的 payload 是規格備註存在
之前寫的，從來沒有加上 `spec_notes`；而 API 當時把每個欄位都寫一次，
`spec_notes?.trim() || null` 於是把「沒給」讀成「設成 null」。

所以流程變成：翻好日文備註 → 按 Preview → **剛翻的字被刪掉** → 預覽頁讀不到翻譯 →
退回產品的英文備註 → PDF 印英文。整條路上沒有任何錯誤、沒有 log，
編輯器畫面上那段日文還在（state 沒變），重新整理才會發現不見了。
正式資料裡 `product_translations.spec_notes` **每一列都是 null**。

**兩層修法**：
① 編輯器只有**一個 payload builder**（`editorPayload()`），Save 和 Preview 共用——
下一個語系欄位不可能只加到其中一邊。
② API 改成**「body 沒提到的欄位就不寫」**（`lib/translate/product-upsert.ts`）——
這一層才是不會再被忘記的那層：比編輯器早寫好的呼叫端也安全了。
「清空」仍然有效，因為清空是一個**值**不是「沒有」：編輯器一律送出該欄位，空字串存成 null。

**通則**：一張表有兩個以上的寫入者時，「整列覆寫」的語意就是個陷阱——
**新欄位只會加到你當下在看的那個呼叫端**。要嘛只有一個地方組 payload，
要嘛讓 API 分得出「沒給」和「給 null」。
只用 `.update({ 單一欄位 })` 的寫入者（`upload-image` 的 `hardware_image`）本來就安全。

## 80. 凍結的 `<thead>` 裡放好幾列，捲動時底下的列會從列縫透出來（2026-09-21，已修）

比較表把釘選的列放進 `sticky` 的 `<thead>`。每一格都是**不透明**底色，elementsFromPoint
也確認 thead 的格子疊在最上面——但在表格裡往下捲，底下的文字還是會在**每一列的上緣**
淡淡透出來。原因是列高換算成實際像素時，列與列之間有次像素的縫，縫裡沒有任何東西在畫。
藍色版（#111）就已經有，只是淡藍色看不出來，換成黃色才被發現。

**修法**：`<thead>` 本身加 `bg-card`——row group 的底色會把縫填滿。
**驗法**：在表格**內部**捲動後放大截圖看列的交界；只看靜止畫面、或只查 computed
background 都看不出來。

## 81. Tailwind v4 的色彩變數只有「被某個 class 用到」才會輸出（2026-09-21）

想在 arbitrary value 裡寫 `color-mix(in_oklab,var(--color-amber-300)_14%,var(--card))`——
但整個專案沒有任何 class 用到 `amber-300`，Tailwind v4 就不會輸出 `--color-amber-300`，
`var()` 解析失敗，整個 `background-color` 失效 → 格子變**透明**。在凍結位置就是底下的列透出來，
而且不會有任何錯誤。

**做法**：arbitrary value 裡的顏色直接寫 hex（`#fcd34d`），或只引用確定有被用到的變數
（`--card`、`--muted`、`--color-engenius-blue` 這種 `@theme` 裡自己定義的）。

## 80. 專用版型提早 return，共用資料要一條一條接進去——同一個洞補了第二次（2026-10-01，已修）

PM 回報：EOC 的日文規格標籤 76/76 都翻好了，Preview 的 PDF 規格表還是英文。

`preview/[model]/page.tsx` 先載入所有語系資料，再依產品線**分支**：Broadband、Edge AI、Data Center
各自 `return` 一個專用元件，剩下的走預設版型（layout A）。標籤翻譯對照表建好了，
但**只有 layout A 用到**——三個專用元件的 props 裡根本沒有它。之前沒有任何專用版型的產品線
翻過標籤，所以整份 datasheet 是日文、只有規格表是英文這件事，等了好幾個月才第一次被看到。

**這是第二次**：同一個檔案裡已經有一段註解在講上一次——語系的 headline / overview 當時是在
這些分支「之後」才載入，所以兩個專用版型都只有英文。那次修的是**載入的位置**，
沒有人回頭檢查**每一份載入的資料有沒有真的傳下去**。

修法裡第二個要注意的是**順序**：Broadband 用英文標籤辨認列（正規表示式丟掉表內的
Model Number 列、`radioPatternSlots` 讀標籤決定有哪些天線頁），所以翻譯必須在那些規則**之後**；
分頁器又要量實際印出的字（日文換行位置不同），所以必須在分頁**之前**。
現在列的組法搬到 `lib/datasheet/broadband-spec-table.ts`，順序有測試釘住。

**通則**：一個函式在中途分出好幾個提早 `return` 的分支時，**每個分支就是一份獨立的清單**——
在主路徑加了什麼，要一個分支一個分支問「它有沒有拿到」。
新增語系相關的欄位時，用 Broadband 的 EOC 日文版和 Data Center 各看一次，不要只看 Cloud AP。

## 81. 編輯器沒有「離開前提醒」，改了沒存的東西會靜靜消失（2026-10-01，已修）

PM 改了規格標籤翻譯裡一個錯字（`MBTF` → `MTBF`），說「早改好了」，一小時後資料庫裡還是舊的。
那一頁只有按 Save All 才會存，而它只在**切換語言**時提醒未存修改——關分頁、點側欄、
點麵包屑都會直接丟掉，沒有任何提示。當時查了一下，**SpecHub 沒有任何一個編輯器有離開提醒**。

現在有一支共用的 `useUnsavedChanges(dirty)`（`lib/use-unsaved-changes.ts`，判斷規則在
`lib/unsaved-changes.ts` 有測試），12 個地方都接上了。**新的編輯器也要接**。幾個寫法上的坑：

- **`dirty` 要跟 Save 寫進去的東西用同一份計算**。圖片標註編輯器把「Save 會送出的 patch」
  抽成 `pending`，Save 送它、dirty 也拿它比——各算各的，總有一天會出現「按了儲存還說沒存」。
- **跟伺服器回來的資料比，要用 `sameContent()`**，不能用 `JSON.stringify`：jsonb 欄位回來時
  key 會被 Postgres 重新排序，剛存完就會被判成「有修改」。會一直誤報的提醒，大家很快就會無腦按確定。
- **只算「人打的、會被存的」**：缺口回覆的 brief 是產生出來、複製用、從來不存的文字，算進去就是每次都問。
- **hook 不能放在 early return 後面**（型號設定編輯器原本在「讀取中」return 之後才算 dirty，要往前搬）。
- **攔不到瀏覽器的上一頁**：App Router 的上一頁是同一份文件裡的 history 移動，沒有能取消的事件，
  硬去攔 popstate 會跟 Next 自己的路由打架。攔得到的是：點任何 `<a>`（含 next/link，在 window 的
  capture 階段，比 React 掛在 document 上的監聽早）、關分頁、重新整理、在網址列打新網址。


## 82. Storage 只增不減,超過方案上限時整個專案一起停;而 Drive 不是完整的封存（2026-10-12,已修）

每次 Generate 都在 Storage 留一份 PDF,舊版從沒清過。Free 方案上限 1 GB,衝到 1,163 MB 時
Supabase 對 **REST、Storage、Auth 全部回 402** —— 不是「上傳失敗」,是兩個 app 連登入都不行。
而且 **Storage API 也一起被鎖,沒辦法靠刪檔自救**;用 SQL 刪 `storage.objects` 只刪掉紀錄、
不會釋放空間。最後是升級 Pro 才恢復,再清掉 179 份舊版（466 MB）。

清理前以為「Drive 是正本,Storage 刪了沒關係」—— 核對才發現 **53 份舊版只存在 Storage**
（同一天連續重產的中間版,Drive 只留最後一份;另有 7 份同名但大小不同）。那 60 份先封存到
Drive `Model Datasheet/_SpecHub Storage 封存 2026-10-13/` 才刪。

- 現在 `api/generate-pdf` 產完會自動清同型號同語言的舊版（`lib/datasheet/prune-pdfs.ts`）,
  **只刪 Drive 同一資料夾有同名檔的**。PM 把舊版移進 `DS_<model>/Archive/` 的話,那份會被保留
  （ESG320 v1.5 就是這樣）—— 偏保守,不是故障
- **圖片沒有自動清**,`images/` 約 300 MB 會隨同步慢慢長
- 要刪任何「看起來 Drive 也有」的檔案前,**先逐一核對 Drive**,別信「Drive 是正本」這句話

## 83. 用名稱當 Map key 的比對,看不到重複（2026-10-16,已修）

同步的規格比對把資料庫和 Sheet 都轉成 `Map<分類, Map<標籤, 值>>` 再比。PM 在 ESG 的 Sheet 上
短暫複製出兩個 Compliance,剛好被同步存成兩個 section;Sheet 復原後,資料庫那兩個 Compliance
在 Map 裡收成一個、內容又跟 Sheet 一樣 → 判定「沒變」→ 不重寫。**強制同步也沒用**,`force`
只跳過「Sheet 有沒有改過」那關,比對這關照樣說沒變。四台 ESG 的 PDF 就一直印兩個 Compliance。

修法（`lib/sync/spec-diff.ts`）:逐項比對照舊（變更紀錄要好讀）,沒抓到差異時再**依順序比整張表**,
不同就回報一筆 `Spec table layout`。讀資料庫時兩層都要依 `sort_order` 排序,否則每次同步都會
誤判成版面變更 —— 上線前用正式資料對 109 台跑過,只有那四台 ESG 被判定。

**通則:Map / Set 會把重複吃掉。** 拿它來判斷「兩邊一不一樣」時,要另外確認數量和順序。

## 84. Google Sheets 的讀取額度跟正式同步共用（2026-12-09）

本機用同一個服務帳號（`datasheet-sync-723@…`）一口氣掃 15 條線的 Sheet 驗證新規則,撞到
`Quota exceeded … Read requests per minute per user`。那幾分鐘裡 PM 剛好按了 Sync,**同步靜靜失敗**——
`product_lines.last_synced_at` 沒動、資料沒進來,PM 以為同步完成了。

- 每條線 `loadAllProductsFromSheet` ≈ 3 次讀取,但 `includeGridData` 的大分頁很重,實際上掃到第 3、4 條就爆
- 本機腳本要掃多條線:**每條之間至少隔 15–20 秒**,而且先跟使用者確認現在沒人在同步
- `/api/health/check`（立即檢查）因此一次一條線、每人每分鐘 6 次,額度爆了回 429「等一分鐘再試」
- 懷疑同步沒生效時,先看 `product_lines.last_synced_at` 有沒有動,再看資料

## 85. A 欄空白的列會被靜默跳過（2026-12-09,已加警告）

`parseSpecSections` 靠 A 欄知道一格是什麼規格,A 欄空白就 `continue`。ECS5828P 的認證填在
`Compliance` 標題的下一列、A 欄沒字 → 同步成功、PDF 產得出來,就是沒有 Compliance,沒有任何錯誤。
同樣的事還藏在 L3 Switch 4 台（Compliance）、PDU 與 Station AP（**合併儲存格**:API 只在最上面那格回文字,
下面幾列的 A 欄是空的）。

- 現在由 `findUnlabeledValueRows()` 找出來,走「請檢查 Sheet」警告 + `sync_warnings` + `/health`
- **不要**讓 parser 自己「猜」沿用上一列的標籤:Sheet 是唯一來源,同步不替 PM 判斷（跟重複分類同一個原則）
- 第一版從第 1 列就開始找,把 Broadband EOC 標題列上方的系列名稱列（`"", "Outdoor", …`）當成問題——
  **掃描起點要過了 `Model #` 那列**。改規則前先用正式資料掃全部線,看誤報
