# 待補素材 / 待 PM 處理

> 從 CLAUDE.md 搬出來（2026-08-12）。這是**庫存清單，不是寫程式的指引** —— 內容每
> 週都在變，而且讀了不會改變你怎麼寫程式碼。真正影響實作的規則留在 CLAUDE.md。
>
> 缺圖會讓該語系的 PDF 生不出來（gate 在 `canGenerate`），所以「某台產不出 PDF」
> 先查這裡再查程式。

1. **PM 待補圖** — **Cloud PDU 4 台全缺**（`_product` / `_hardware`;DS Images 空的）;
   **Station AP 3 台全缺**（`_product` / `_hardware` + antenna:**三台都是
   `_Port1/_Port2 × H/E-plane`**——Station 線不分頻段,ENS621EXT 雖是 dual-radio
   也一樣走 port）;
   **EOC 6 台全缺**（`_product` / `_hardware` ×2 / antenna ×4）;
   **AI Server S21 / S11 全缺**（SE110 / SE210 / S41 已完整）;
   **Orin Box 缺 7 張 `series_*`**。⚠️ 檔名**單底線**（S41 曾因 `S41__product.png`
   雙底線靜默同步不到,改名後才進來）。
2. **EOC 日文版待 PM 在翻譯頁 Confirm** — 6 台都已翻好但還是 Draft,Confirm 前
   生不出正式 PDF。內容/架構圖/字型都已就緒。
3. **EOC sheet 有筆錯誤待 PM 修** — EOC600/610/620 的第一條 feature 寫
   "supports up to 16 devices in PtMP",但規格表 Max Subscribers = **4**
   （那句是從 EOC655 複製的）。會印在 datasheet 第 2 頁。
4. **Cloud AP 素材缺口** — 27 台裡 21 台在 Drive 沒有 datasheet 用圖 → 英文版 PDF 生不出來
   （日/中文版不受影響,各語系有自己的 hardware image）。其他線各缺 1–3 台。
5. **Data Center sheet 待 PM 修**（2026-09-11 查）——`Plantinum`、`Upgarde` 兩個錯字
   **2026-12-09 掃描時已改好**;AI Server **B22**（S41 Target Workloads）結尾多一個 `"` 尚未確認。
   另外 Edge Appliance 的 Environment / System Management / Central Management /
   Compliance 四列目前整列空白 = parser 眼中的分類標題,現在沒事只因下面沒有規格;
   **只填其中幾列時,空格要填 `-`**,否則空白列會變成多出來的一條灰色分類帶。
6. **規格表健檢上待 PM 補的地方**（2026-12-09 掃描,`/health` 看即時狀態）——A 欄空白的列,
   值不會進資料庫、datasheet 上就少那一段:
   - **Cloud L3 Switch** ECS8830F／ECS8854F／ECS6824F／ECS8528F:**A132** 要填
     `Regulatory Compliance`（Compliance 整段沒印出來,跟 ECS5828P 同一個問題）
   - **Cloud PDU** 4 台:**A22–A25** 是合併儲存格,Physical Interfaces 只印出第一項
   - **Station AP** 3 台:**A8–A10** 合併儲存格,第 10 列的 reset 按鈕說明沒印出來
   - **ECS5828P**:Sheet 已補（A50）、資料庫已有 Compliance,**PDF 還要重產**

   **版型問題**（2026-12-10 全線立即檢查,健檢頁「版型」頁籤）:
   - 🔴 **Cloud AI-NVS**:Detail Specs 最前面多插了「Display」欄,「Model #」跑到 B 欄 →
     **整條線同步失敗中**（資料停在 11/10）。把那一欄移到最後面或刪掉
   - **Broadband EOC**:A 欄寫「Technical/Hardware Specifications」→ Model Name、Model # 被當成
     「General」分類印出。改成「Technical Specifications」後 Force re-sync、重產 6 份 PDF
   - **Station AP**:「Model #(Number)」改成「Model #」（現在靠第 3 列的備援剛好讀得到）
   - **Cloud AP**:ECW502L 在 Web Overview 出現在 W、X 兩欄,刪掉一欄
   - **Cloud VPN Firewall**:「Cloud site-Comparison」A1 空白（型號欄沒有表頭）→ 這個分頁**從來沒同步進來過**
     （DB 0 筆）。A1 填「Model」;另外分頁內容是 AP 型號（ECW115…）,要 PM 確認是不是貼錯分頁、或設定的 gid 指錯
   - **Orin Box**:產品線設定的 `[For DS] Overview & Features`、`[For DS] Technical Specifications` 兩個分頁
     在規格表裡都不見了 → 系列 datasheet 的封面文案與規格表停在 2026-08-15。找回分頁（或新建後到產品線設定更新 gid）
   - 提醒（不算數字）:ECW502P、ECC520、ECC520Z、ECC600、ECS1528、ES1024 只在 Detail Specs

   **必填規格**:Cloud Switch／L3 的 Compliance 必填已建好但**關著**（2026-12-10 覆蓋率 Switch 1/23、
   L3 0/6）,等 TPM 補完資料再到「設定 → 規格寫法與必填」打開。
