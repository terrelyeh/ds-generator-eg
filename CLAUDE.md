# CLAUDE.md — Monorepo Root

> Monorepo 拆分**全部完成（Phase 1–5）**，藍圖見
> [apps/spechub/docs/monorepo-split-plan.md](apps/spechub/docs/monorepo-split-plan.md)。
> app 搬入 `apps/spechub`、`@eg/db`+`@eg/auth` 抽出、`apps/engenie` 析出
> （Vercel 專案 `engenie-eg`）、CLAUDE.md 分家；**Phase 5 cutover 已 merge 進 `main`
> （2026-06-13），兩個 prod 都在拆分後架構**。剩手動收尾：藍圖 §6 登入驗收、repo rename。

## 結構

```
├── apps/
│   ├── spechub/        # Product SpecHub — datasheet/文件生成（Vercel: ds-generator-eg, port 3000）
│   └── engenie/        # EnGenie — Knowledge RAG + Ask（Vercel: engenie-eg, port 3100）
├── packages/
│   ├── db/             # @eg/db — supabase server/client/admin + settings accessor + **errors（throwIfDbError/logIfDbError）** + DB types + supabase/migrations（唯一來源）
│   ├── auth/           # @eg/auth — session.ts(gate/RBAC/requireCron) + permissions.ts + page-guards.ts + **safe-next.ts（登入後導向驗證）**
│   │                   #   + **pages/（登入、no-access、redirecting 三頁）+ routes.ts（callback、sign-out）——兩個 app 的 /auth/* 都是一行 re-export**
│   ├── google/         # @eg/google — service account 的 `getGoogleAuth()`（token 快取共用；Sheets/Drive/Docs helper 仍各 app 自己）
│   └── llm/            # @eg/llm — OpenRouter chat client（chat completions 統一入口；**embedding 不走這裡**）
│                       #   + features.ts = 花費歸戶的功能標籤對照表（OpenRouter `user` 欄位）
│                       #   + catalog.ts = 模型 id 對 OpenRouter 清單的檢查（/settings/models 存檔時用）
├── extensions/
│   └── engenie-sidepanel/  # Chrome 側邊欄 extension：iframe EnGenie 的 /embed/<slug>（純靜態、無 build、不是 npm workspace）
└── package.json        # npm workspaces：apps/*, packages/*
```

跨 app 接點（sync→reindex 觸發、spechub widget、LLM keys 歸 engenie、
產品表唯讀約定）詳見兩個 app 的 CLAUDE.md「Monorepo 接點 / 跨 app 接點」章節。

- packages 直接輸出 `.ts`（package.json `exports` map），app 端用 `transpilePackages` 編譯；import 形式：`@eg/db/server|client|admin|settings|errors|rate-limit|heartbeat|types`、`@eg/auth/session|permissions|page-guards|safe-next|pages|routes`、`@eg/google/auth`
- **新增任何 OpenRouter 呼叫點時必須帶 `feature`**（`chatComplete`/`streamComplete` 的必填選項，
  查 `packages/llm/src/features.ts` 的對照表 → 送進 OpenRouter 的 `user` 欄位做花費歸戶）。
  漏標不會有任何症狀——畫面正常、測試全過，花費只是靜靜落進 `unmapped`。
  所以有一支雙向檢查：`npm run check:feature-tags`（每個呼叫點都有標、每個標籤都有人用、
  **串流那支也送 `user`**、沒有人繞過共用函式自己打 endpoint）。標籤字串是對外契約，
  **改名不會改到舊資料**，儀表板上會裂成兩列。
- **所有護欄都在 CI 上跑**（`.github/workflows/guards.yml`,PR 和 push main 都會跑）。
  在那之前它們只是「記得跑才會叫」——**需要有人記得的護欄,只保護已經知道的人**。
  2026-09-04 起 CI 分成兩個 job:`checks`(兩個 app 的 tsc + lint + `npm test`)和
  `guards`(下面這幾支無症狀漂移的檢查)。`checks` 以前不存在,而 Next 16 的 `next build`
  不再跑 ESLint,所以 lint 紅了也擋不住任何東西。
- **每個 Supabase 寫入都要有人讀 `error`**:`npm run check:db-writes`。
  supabase-js 不 throw,寫入回 `{ data, error }` 兩邊都 resolve,所以沒人讀的 `error`
  是隱形的:路由回 200、toast 說已儲存、資料列不存在(pitfall #45)。
  慣例是 `throwIfDbError(label)(res)` / `logIfDbError(label, res)`,都在 **`@eg/db/errors`**
  (以前只是 generate-pdf 裡的一個區域閉包,所以「慣例」只有那一個檔案在遵守)。
  護欄第一次跑報 32 處、修好誤判後報 **67 處** —— 它把外層的 `if (x.length > 0)` 當成
  「有人在檢查」。真的不需要知道結果的寫入,用 `// db-write-unchecked: <理由>` 明講。
  注意 **`logIfDbError` 回傳 true 代表寫入成功**（沒有錯）——寫成 `if (logIfDbError(…)) return 500` 會把成功當失敗。
- **指南頁裡的 UI 標籤有護欄**：`npm run check:guide-labels`。
  `apps/spechub/public/docs/tender-datasheets.html` 裡包在 `<span data-ui>` 的字串
  是「這幾個字就在畫面上」的宣告,腳本拿去比對 `apps/spechub/src/`。
  **改按鈕/頁籤名字時它會叫**——改名的 PR 本來沒有任何理由去碰那份 HTML,
  已經靜靜過期兩次。只檢查被標記的字串,全篇比對會把每個提到功能的句子都掃進來,
  然後這支護欄就會被忽略。`〈…〉` 代表執行期才知道的值。
  **同一份指南的版型那一節也有護欄**：`npm run check:guide-layouts` 比對
  `PROJECT_LAYOUTS` 與頁面上的 `data-layout` / `data-hex`——改個顏色是一行，
  而那一節連截圖都會過期。
- **有一支每日健康檢查**（spechub `/api/cron/health`,10:00 TW;🔴 **2026-09-16 才真的開始跑** —— 之前 spechub 的 proxy
  沒放行 `/api/cron/*`,Vercel Cron 被導到登入頁,`job_heartbeats` 從沒出現過 `health` 列）。它讀 `job_heartbeats`
  （migration 00054,三支排程各自在跑完時寫一列）、**主動探測向量檢索**、並比對知識庫的
  chunk 數量;有問題發 Telegram。**為什麼不看副作用**:Smart Sync 跳過的線不會更新
  `last_synced_at`、沒變的 chunk 不會被重寫,所以「沒事做」和「沒跑」長得一模一樣——
  那正是每日同步 504 了好幾天沒人發現的原因。**為什麼不看用量**:Ask 本來就好幾天
  沒人問,用量歸零是常態。⚠️ **沒有東西在看這支健康檢查**,所以它每週一會送一則
  「一切正常」——超過一週沒收到,是它自己停了
- migrations 在 `packages/db/supabase/migrations/`（supabase CLI 的 link 狀態 `.temp` 也在旁邊，gitignored——worktree 裡沒有，要從主資料夾複製）
- **套 migration 用 `supabase db query --linked -f supabase/migrations/<檔名>.sql`（從 `packages/db` 跑），不要用 `supabase db push`**。
  `db push` 會先比對正式資料庫的 `supabase_migrations.schema_migrations`,而那張表記的是 69 筆
  **時間戳記版本**（`20260331…`–`20260916060521`）,
  本機檔案卻是 `00064_…` 這種編號——兩邊對不上,CLI 直接拒絕（`DbPushMissingLocalError`）。
  9/16 之後的 migration 多半是直接執行 SQL 套的,紀錄表裡沒有它們;00067、00068（2026-12-11）是用 Supabase MCP 的
  `apply_migration` 套的,紀錄表各多一筆時間戳記版本——看到不用處理,也不代表 `db push` 能用了。**不是帳號問題**:這個目錄用的
  cli-terrel 本來就看得到 DS Generator EG（2026-12-09 用 `sb-who` 確認過）。
  - 因為沒有紀錄表擋著,**同一份 SQL 可能被跑兩次**——寫 migration 一律用 `if not exists`／
    `create or replace`,能重複套用（00064 在本機容器連跑兩次驗證過）
  - 套完自己驗證,例如 `supabase db query --linked "select to_regclass('public.<表>')"`,
    新表再查 RLS 與 grants（`has_table_privilege('anon', …)`）
  - **不要跑 `supabase migration repair`** 去讓 `db push` 能用:那是改正式資料庫的紀錄表,
    為了換一個指令不值得
- ⚠️ **套 migration 的順序取決於依賴方向,不是編號**：拿掉 DB 依賴的（例如 00048 收掉
  RLS policy）要**先部署程式再套**;新增 DB 依賴的（00050 的 RPC、00051 的
  `match_documents_scoped`）要**先套再部署**。搞反的那一半會是靜默的
- **2026-09-03~04 的全專案 code review 與五波修正**（PR #49–#56, migrations 00048–00052）
  —— 三個 Critical 全在 RLS。動 RLS / auth / cron / sync / ingest 之前,
  先讀那幾支 migration 的註解和兩個 app 的 CLAUDE.md 開頭

- 套件管理：**npm workspaces**（root `npm install`；`npm run dev|build|lint` 預設轉發到 spechub，或 `-w <app>` 指定）
- 兩個 app 共用同一個 Supabase（project `xzolvtlqafwkxfuaryec`,**Pro 方案**,2026-10-13 起——Free 的 1 GB Storage 曾衝爆,所有 API 回 402、兩個 app 一起掛,見 spechub pitfall #82）；Vercel 各自一個專案、Root Directory 指到 `apps/<name>`，region 都釘 `hnd1`
- **介面字型是自帶的**（2026-10-07,#121）:Geist / Geist Mono / Plus Jakarta Sans / Inter / Source Serif 4 的
  woff2 放在 `apps/<app>/src/app/fonts/`,用 `next/font/local` 載入。**不要改回 `next/font/google`** ——
  那會讓每次建置都去 Google Fonts 下載,對方慢一下整個 build 就失敗（`Can't resolve
  '@vercel/turbopack-next/internal/font/google/font'`,一週內兩次）。兩個 app 各一份,更新要一起換（見 fonts/README.md）
- **兩個 app 都走 Vercel 原生 Git 整合部署**（2026-08-06 統一）。engenie 曾經因為
  「Vercel 雲端建置對新專案會失敗」而改用 GitHub Actions 建好再上傳（`deploy-engenie.yml`），
  Ignored Build Step 設成永遠跳過。**實測後發現真正的原因是 `apps/engenie` import 了
  `shadcn` 卻沒宣告依賴**（只宣告在 spechub，靠 workspace hoisting 在本機和 CI 蒙過去，
  Vercel 的單 app 安裝抓不到）。補上依賴後 Vercel 自己建得起來，workflow 已刪、
  Ignored Build Step 已改回 Automatic。
  ⚠️ **依賴一定要宣告在「真正 import 它的那個 app」** —— 同一天踩了兩次（`@eg/llm`、`shadcn`），
  兩次都是本機 build 全綠、只有 Vercel 會爆。**本機 build 過不代表依賴宣告對了。**
- **在 git worktree 裡驗證**（worktree 的 `node_modules` 是指回主目錄的 symlink）：
  ① `@eg/*` 會解析到**主目錄**的 packages——改了 `packages/*`，要讓 tsc 看到就暫時在
  `apps/<app>/node_modules/@eg/` 放一條指向 worktree 的 link，驗完拿掉。
  （2026-12-09 的做法:worktree 根目錄建一個真的 `node_modules/`,裡面除了 `@eg` 都 symlink 到主目錄,
  `@eg/{db,auth,google,llm}` 指到 `../../packages/*`。**`git worktree remove` 前先刪掉它**。
  症狀是新加的 Permission 字串 tsc 報不存在——它讀的是主目錄的舊 `permissions.ts`）；
  ② `next dev` 的 Turbopack 拒絕指到 root 外面的 symlink——加 `--webpack`；
  ③ Tailwind v4 以**啟動目錄**為掃描基準——一定要從 `apps/<app>` 裡面啟動，否則新元件的 class
  不會產生，畫面看起來像版型壞掉。
- **進 app 工作前先讀該 app 的 CLAUDE.md**：[apps/spechub/CLAUDE.md](apps/spechub/CLAUDE.md) · [apps/engenie/CLAUDE.md](apps/engenie/CLAUDE.md)
