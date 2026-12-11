# Next Steps — 按領域

CLAUDE.md 只留「現在就該做、而且會影響下一個 session 怎麼寫程式」的那幾條。
這裡是其餘的待辦，按領域分。**做完一條就從這裡刪掉**——這份是工作清單不是歷史紀錄。

**產品線 / 版型**：
1. **待補素材 / 待 PM 處理的項目**（缺圖、EOC 日文待 Confirm、EOC sheet 的
   「16 devices」錯誤、Cloud AP 素材缺口）→ 見
   [`docs/pending-assets.md`](docs/pending-assets.md)。
   ⚠️ 圖檔名是**單底線**（`S41__product.png` 雙底線曾靜默同步不到）。

**規格寫法規則（2026-12-11 參照表草稿,待 PM 拍板）**：
參照表網頁（Artifact「規格與術語寫法參照表草稿」）A 數字與單位、B 符號、C 大小寫、D 名詞、E 規格分層、F 錯字。
拍板後的建議做法,依序:
1. **讀參照表留言、整理定案清單給 Terrel 確認**,再把規則寫進設定頁（`spec_style_rules`）。寫入正式資料庫前
   先用正式資料試跑、確認沒誤報。A–D 51 條的分法:
   - **現有比對方式就能加（29 條）**:D 類多數名詞（WiFi→Wi-Fi、RJ-45→RJ45、IPSec→IPsec、POE→PoE、
     Engenius→EnGenius…）、B1 ×、B4 ~、B6「802.3 af」。只錯在大小寫的用 `word_case`。
   - **要 `pattern`（00068）才能檢查（17 條）**:A 類 12 條、B2、B3、B5、C1、C3。2026-12-11 試跑（116 台,
     抓到的都是真的違規;已排除 802.3x、802.11k、0.97k 這類誤報）:
     | 規則 | pattern | 台數 |
     |---|---|---|
     | A1 mm | `(?<![\w.])\d+(?:\.\d+)?mm\b` | 36 |
     | A2 GHz | `\d+(?:\.\d+)?GHz\b` | 49 |
     | A3 MHz | `\dMHz\b` | 13 |
     | A4 Mbps | `\dMbps\b` | 20 |
     | A5 Gbps（待拍板,多數不空格） | `\d Gbps\b` | 20 |
     | A6 dBi | `\ddBi\b` | 17 |
     | A7 dBm | `\ddBm\b` | 8 |
     | A8 g／kg（待拍板） | `\d+(?:\.\d+)? g\b`、`\dkg\b` | 21、8 |
     | A9 nm／mA | `\d (?:nm\|mA)\b` | 6 |
     | A10 W／V／A | `\d (?:W\|V\|A)\b` | 2 |
     | A11 °C／°F | `\d °[CF]` | 1 |
     | A12 m／ft | `(?<![\w.,])\d+(?:[.,]\d+)?(?:m\|ft)\b` | 14 |
     | B2 2x2:2（待拍板） | `\b\d(?:x ?\| x)\d:\d\b` | 6 |
     | B3 1x Name（待拍板） | `(?<![\w.])\d+x ?[A-Z][a-z]+` | 40 |
     | B5 Ports 1- 8 | `[Pp]orts? \d+(?: -\|- )\d+` | 3 |
     | C1 16k | `(?<![\w.])\d+k\b` | 15 |
     | C3 Two (2)（待拍板） | `[A-Za-z] \(\d+\)` | 19 |
     A 類數字多:規則上線那天健檢會一次多出很多「寫法建議」（不算徽章）,先跟 PM 說好。
   - **只能靠人或 AI（5 條）**:C2、D9、D10、D12、D15 → 放在「規格文件規則.md」給 PM 用 AI 檢查。
   - F 錯字:F1、F7 已在檢查;F2 Ibs、F6 1xPower、F8 ®® 可以直接加。F3–F5 漏換行檢查不到。
     試跑另外發現 Cloud Switch 3 台重量寫成「0.97k g」「1.05k g」「2.64k g」,要請 PM 改成 kg。
2. **重新產生規則網頁與「規格文件規則.md」正式版**（拿掉待拍板與盤點欄位），以設定頁為唯一來源。
3. **改規格表:依類型分工**（健檢照新規則跑,改完看健檢歸零;Slack 公告可以幫忙寫,由 Terrel 貼）:
   - **機械式寫法 → AI 批次改規格值**（A 單位空格、B 符號、D 名詞、F 錯字）:每條線先產「改前 → 改後」清單給該線 PM 看,
     確認後直接改 Google Sheet（Sheet 是來源,改完同步一次）。**改 Sheet 是正式資料,每條線動手前等 Terrel 點頭。**
     **只改規格值、不改規格標籤**:ja / zh-TW 標籤翻譯用標籤原文當 key（見 7d 的零寬字元同一個坑）,改標籤會讓翻譯對不上;
     標籤改名（例如 E14 溫度）留到 E 一起做,連翻譯 key 一起搬。
   - **要判斷的 → PM 改**（C2 句中小寫、D9、D12、D15,以及健檢標出但不確定的）:要看上下文,AI 改錯的代價比省下的時間大。
   - 改完的線要 **Regenerate PDF**,官網上的檔案也要重新上傳（同 7b）。
4. **E 規格分層另外排,一條線一條線改**（先 Cloud AP）:AI 先列該線的分類調整方案、試跑列出受影響的 PDF、翻譯、必填規則,PM 確認後再改;
   健檢加「分類順序與名稱是否符合骨架、分類至少 2 項」的檢查（新功能,另開 PR）。

**Datasheet 系統**：
5. **多國語言擴展到其他產品線** — 需為 AP/Switch/NVS/VPN FW 建立 product-line prompt
   （`translate/prompts/product-lines/`,目前只有 Cloud Camera 有）
6. **翻譯 feedback 偵測** — Save 時偵測使用者修改，建議加入詞庫
7. **第 3 張 Hardware 圖** — `hardware_image_2` 已上線（DC 線用）,若要 front/rear/bottom
   三張需再加一欄 + upload API 型別
7b. **渲染端改動需重產 PDF 才生效** — 2026-08-12~13 的字型/字級/分區間距/logo 全是渲染端,
   已產出的 ~90 份 PDF 仍是舊版,挑產品線 Regenerate 才會套用。**CJK 字級收斂尚未做**
   （`scale.ts` 只涵蓋 en/es;ja/zh-TW 在 `app_settings`、刻意較大,要不要一起收斂是獨立決定）。
   2026-09-11 Data Center 規格表改版（#79 / #82:分組灰帶、型號改成一般列）同理,
   5 份 DC PDF 要 Regenerate 才是新版。
   2026-09-16 的**規格備註**（#99/#100）也一樣:ESG320 / ESG510 / ESG610 / ESG620 的備註已經進系統
   （2026-09-18 起 ja / zh-TW 也有,5 列,已在 prod 的 print preview 驗過兩條備註都印得出來）,
   但要 Regenerate 才會印在 PDF 上,官網上的檔案還要重新上傳。
7c. **（可選）Storage 舊版清理多看一層 `Archive/`** — `pruneSupersededPdfs()` 只檢查產 PDF 時寫入的
   `DS_<model>/` 資料夾。PM 把舊版移進裡面的 `Archive/` 時,Drive 其實有備份,但會被當成「沒有」而保留
   （ESG320 v1.5,722 kB）。要清就讓 Drive 檢查多列一層子資料夾。見 pitfall #82
7d. **Cloud AP 的「LED Indicators」標籤帶零寬空白（`\u200b`）** — 29 台都有,ja / zh-TW 的標籤翻譯也是用
   帶零寬字元的原文當 key 存的,所以**不能叫 PM 在 Sheet 刪掉**（刪了翻譯就對不上）。要在程式端處理:
   同步時去掉零寬字元,並一次把既有翻譯的 key 改掉。
**系統**：
8. **Auto invite email** — admin 邀請後自動通知（Resend / Supabase email）
8a. **標案編輯器有一顆 outline 按鈕沒有外框** — `components/project/project-editor.tsx:538` 直接用了
   `buttonVariants({ variant: "outline" })` 沒經過 `cn()`,跟 #117 修掉的 Glossary 同一個問題（見 CLAUDE.md Conventions）。
   一行的事,當時刻意沒順手改別的頁面

**官網 Datasheet 查詢**（1a + 1b 都已上線,設計見 [`website-datasheet-check.md`](website-datasheet-check.md)）：
8b. **上傳者名字** — 目前只有 WordPress user id,要多查 `/wp/v2/users`
8c. **未標記的清理** — 1b 上線時有 77 份最新版沒有可上架／不上架標記,用「只勾綠字」的按鈕標掉一批,
   剩下的要行銷判斷。**沒歸零之前,行銷群組每個工作日都會收到那一行提醒**。
   數量看「上架追蹤」頁籤（那裡的定義才是準的;2026-09-18 直接查 DB 粗算是 92 份最新版、40 份已標記,
   比上線時多是因為之後又產了新版,而新版本身是未標記的）

**多語言**：
9. **規格標籤的規則（2026-10-01 起所有版型一致）**:`spec_label_translations` 是**產品線層級**,
   **一條一條算 —— 有翻譯就印當地語言,沒翻或空白就印英文**,分組標題同一套。
   翻一半的產品線會印出中英混合的表,看 `/translations/[line]` 的進度條。
   以前只在網址帶 `?mode=full` 時才載入,而且 Broadband / Data Center 版型根本沒接 —— 兩個都修了（#115）。
   **目前覆蓋**:ja = EOC、Cloud AP、Camera、L3 Switch、Switch、VPN FW、Transceiver;
   zh-TW = 上面除了 EOC 以外 + AI-NVS、PDU、Station AP;es = Cloud Switch。
   **完全沒有標籤翻譯**:AI Server、Edge Network Appliance、Orin Box、Switch Extender、Unmanaged Switch。
   補法:`/translations/[line]` → 選語言 → AI Translate Empty Fields,每條線約 $0.006。
   ⚠️ EOC 的日文 `MTBF` 被翻成 `MBTF`（字母反了）,待 PM 在標籤翻譯頁改。
   **還是只有英文的**:Orin Box（Edge AI 版型整份沒有語系）、所有 **series** 版 datasheet（路由沒有語系參數）。
9b. **VPN Firewall 的語系覆蓋不完整（2026-09-18 補備註時發現）** — ESG510 的 zh-TW、
   ESG610 的 ja 與 zh-TW **根本沒有翻譯列**,所以那三個組合印的是英文。
   刻意沒有直接建列:建一列等於替那台開啟該語系,而 overview / features 還是英文,
   畫面上會變成一個沒做完的語系 —— 要不要開由 PM 決定。
   另外 **ESG320 的 ja 還是 `draft`**,`generate-pdf` 會擋在 `confirmed` 上,要先 Save 定案。
   ⚠️ 補備註這種資料時要顧**記號對稱**:四台的備註是兩條（`*` 效能估計、`**` syslog 轉送）,
   而 `product_lines.spec_footnote_translations` 只翻了第一條 —— 直接沿用會讓規格表裡的 `**` 指向不存在的備註。

10. **`product_translations.translation_mode` 欄位沒有人讀** — 編輯器的 Light/Full
   下拉已於 2026-08-07 移除（它什麼都沒改變）,存檔固定寫 `full`。欄位本身還在,
   要清掉是另一個 migration。預覽網址上的 `?mode=` 也在 2026-10-01 起不讀了（照收,不影響舊連結）。
11. 🔴 **審核流程目前休眠（2026-08-12 Terrel 主動關掉,說是「先」移除）** —— 程式全在,
   但**沒有任何語系被指定**,所以每個語系都是 MKT 一鍵 Confirm。
   **看到 review 相關程式碼不要以為它在跑**;要重開就回 `/settings/users` 點語言旗標。
   ⚠️ **`review_locales` 三種值語意不同**:`NULL` = 可審全部但不指定任何語系（admin 正確預設）;
   `['es']` = 指定 es 需審核且此人只能審 es;`[]` = 不指定任何語系**且此人什麼都不能審**。
   關流程時只清掉「被指定的語系」,**不要把 admin 也設成 `[]`** —— 曾因此讓 ECS1528FP/es
   卡在 `pending_review` 而全公司沒人能核准。
   ⚠️ 決定不做第五個角色（editor+review.approve）:分公司維持只審不改。

**Battlecard**（MVP 已上線,功能詳見 README）：
12. **競品資料補完** — Meraki(CW9164/MR46)行銷頁規格稀疏,待 ↻sync/🔍web 或 PM 補;
   5 維度(MLO/Recommended Users/BSS Coloring/Warranty/MSRP)刻意留白給 PM
13. **擴到其他產品線** — 目前只有 Cloud AP 有 dimension 模板 + matchup;Switch/NVS/VPN FW 待建
   （dashboard toolbar 的 Battlecard 連結目前也只在 Cloud AP 顯示）
（註:使用者 2026-06-16 決定 ↻sync 與 🔍web 維持兩顆手動按鈕,不自動串接）
