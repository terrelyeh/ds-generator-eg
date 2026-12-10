import Link from "next/link";
import { createAdminClient } from "@eg/db/admin";
import { requirePagePermission } from "@eg/auth/page-guards";
import { can } from "@eg/auth/permissions";
import { loadHealthPage } from "@/lib/health/load";
import { countPlaces, formatTwTime, jobStatuses } from "@/lib/health/page-data";
import { ProblemList, ResolvedList } from "@/components/health/sheet-problems";
import { HealthTabs, type HealthTab } from "@/components/health/health-tabs";
import { JobTable } from "@/components/health/job-table";
import { LineCheckTable } from "@/components/health/line-check-table";

export const dynamic = "force-dynamic";

export default async function HealthPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requirePagePermission("health.view");
  const canEditRules = can(user?.role, "spec_checks.edit");
  const { tab: requestedTab } = await searchParams;
  const now = new Date();
  const data = await loadHealthPage(createAdminClient());

  const jobs = jobStatuses(data.heartbeats, now);
  const jobsOk = jobs.filter((j) => j.state === "ok").length;
  const places = countPlaces(data.groups);
  const affectedModels = data.groups.reduce((n, g) => n + g.modelCount, 0);
  const healthHb = data.heartbeats.find((h) => h.job === "health");
  const c = data.categories;
  const n = (groups: { items: unknown[] }[]) => groups.reduce((sum, g) => sum + g.items.length, 0);
  const rulesLink = (text: string) =>
    canEditRules ? (
      <Link href="/settings/spec-checks" className="underline underline-offset-2 hover:text-foreground">
        {text}
      </Link>
    ) : (
      text
    );
  const tabs: HealthTab[] = [
    {
      value: "layout",
      label: "版型",
      count: n(c.layout.mustFix),
      suggestions: n(c.layout.suggestions),
      content: (
        <ProblemList
          {...c.layout}
          readOk={data.warningsReadOk}
          intro="規格表有固定的格式（分頁、A 欄的「Model #」「Model Name」「Technical Specifications」、一台一欄）。格式跑掉時，同步可能整條線讀不到，或讀到錯的欄位。"
          empty="每條產品線的規格表都照固定格式"
        />
      ),
    },
    {
      value: "content",
      label: "漏印／印錯",
      count: n(c.content.mustFix),
      content: (
        <ProblemList
          {...c.content}
          readOk={data.warningsReadOk}
          intro="規格表有填，datasheet 卻會漏印或印錯的地方：A 欄沒有名稱的列、重複的分類、被隱藏但照樣會印的欄或列。"
          empty="目前沒有會漏印或印錯的地方"
        />
      ),
    },
    {
      value: "required",
      label: "必填",
      count: n(c.required.mustFix),
      content: (
        <ProblemList
          {...c.required}
          readOk={data.warningsReadOk}
          intro={<>每條產品線每台都要有的規格，在{rulesLink("「設定 → 規格寫法與必填」")}設定。Status 是 Pending 的型號不檢查。</>}
          empty="打開的必填規格都有填"
        />
      ),
    },
    {
      value: "style",
      label: "寫法建議",
      suggestions: n(c.style.suggestions),
      content: (
        <ProblemList
          {...c.style}
          readOk={data.warningsReadOk}
          intro={<>照{rulesLink("「設定 → 規格寫法與必填」")}的對照表檢查錯字和符號。只是建議，不算進導覽列的數字。</>}
          empty="沒有不符合對照表的寫法"
        />
      ),
    },
    {
      value: "lines",
      label: "產品線",
      content: (
        <LineCheckTable
          lines={data.lines
            .filter((l) => l.sheet_id && l.detail_specs_gid)
            .map((l) => ({ name: l.name, lastSyncedAt: l.last_synced_at }))}
          now={now.toISOString()}
        />
      ),
    },
    {
      value: "jobs",
      label: "排程",
      count: jobs.length - jobsOk,
      content: <JobTable jobs={jobs} now={now.toISOString()} />,
    },
    {
      value: "resolved",
      label: "最近解決",
      content: <ResolvedList resolved={data.resolved} now={now.toISOString()} />,
    },
  ];
  // Open where the work is: the first category with something to fix.
  const firstWithProblems = tabs.find((t) => ["layout", "content", "required"].includes(t.value) && t.count)?.value ?? "layout";
  const docs = healthHb?.detail?.match(/(\d+) docs/)?.[1];
  const alerts = Number(healthHb?.detail?.match(/(\d+) alert/)?.[1] ?? 0);

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-heading text-2xl font-extrabold tracking-tight">規格表健檢</h1>
        {canEditRules && (
          <Link href="/settings/spec-checks" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
            規格寫法與必填 →
          </Link>
        )}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        排程有沒有照常跑、規格表有沒有要 PM 補的地方。每次同步或按「立即檢查」後更新。
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <SummaryTile
          tone={jobsOk === jobs.length ? "ok" : "warn"}
          label="排程工作"
          value={`${jobsOk} / ${jobs.length}`}
          note={jobsOk === jobs.length ? "正常" : "有狀況"}
        />
        <SummaryTile
          tone={!data.warningsReadOk ? "warn" : places === 0 ? "ok" : "warn"}
          label="請檢查 Sheet"
          value={!data.warningsReadOk ? "讀取失敗" : places === 0 ? "沒有問題" : `${places} 處`}
          note={places > 0 ? `${data.groups.length} 條產品線・${affectedModels} 台` : undefined}
        />
        <SummaryTile
          tone={healthHb?.ok && alerts === 0 ? "ok" : "warn"}
          label="每日健康檢查"
          value={!healthHb ? "沒有紀錄" : alerts === 0 ? "正常" : `${alerts} 個警示`}
          note={[docs ? `${Number(docs).toLocaleString("en-US")} 份文件` : null, healthHb ? formatTwTime(healthHb.last_run_at, now).main : null]
            .filter(Boolean)
            .join("・")}
        />
      </div>

      <HealthTabs tabs={tabs} initial={requestedTab ?? firstWithProblems} />
    </div>
  );
}

function SummaryTile({ tone, label, value, note }: { tone: "ok" | "warn"; label: string; value: string; note?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3.5">
      <span
        className={`size-2.5 shrink-0 rounded-full ${tone === "ok" ? "bg-emerald-600 ring-4 ring-emerald-50" : "bg-amber-500 ring-4 ring-amber-50"}`}
        aria-hidden
      />
      <div>
        <div className="text-[13px] text-muted-foreground">{label}</div>
        <div className="text-lg font-bold tabular-nums">
          {value}
          {note && <span className="ml-1.5 text-[13px] font-medium text-muted-foreground">{note}</span>}
        </div>
      </div>
    </div>
  );
}
