import { createAdminClient } from "@eg/db/admin";
import { requirePagePermission } from "@eg/auth/page-guards";
import { loadHealthPage } from "@/lib/health/load";
import { countPlaces, formatTwTime, jobStatuses } from "@/lib/health/page-data";
import { SheetProblems, StyleSuggestions } from "@/components/health/sheet-problems";
import { JobTable } from "@/components/health/job-table";
import { LineCheckTable } from "@/components/health/line-check-table";

export const dynamic = "force-dynamic";

export default async function HealthPage() {
  await requirePagePermission("health.view");
  const now = new Date();
  const data = await loadHealthPage(createAdminClient());

  const jobs = jobStatuses(data.heartbeats, now);
  const jobsOk = jobs.filter((j) => j.state === "ok").length;
  const places = countPlaces(data.groups);
  const affectedModels = data.groups.reduce((n, g) => n + g.modelCount, 0);
  const healthHb = data.heartbeats.find((h) => h.job === "health");
  const docs = healthHb?.detail?.match(/(\d+) docs/)?.[1];
  const alerts = Number(healthHb?.detail?.match(/(\d+) alert/)?.[1] ?? 0);

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-8">
      <h1 className="font-heading text-2xl font-extrabold tracking-tight">規格表健檢</h1>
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

      <SheetProblems groups={data.groups} resolved={data.resolved} readOk={data.warningsReadOk} now={now.toISOString()} />
      <StyleSuggestions groups={data.suggestions} readOk={data.warningsReadOk} />
      <JobTable jobs={jobs} now={now.toISOString()} />
      <LineCheckTable
        lines={data.lines
          .filter((l) => l.sheet_id && l.detail_specs_gid)
          .map((l) => ({ name: l.name, lastSyncedAt: l.last_synced_at }))}
        now={now.toISOString()}
      />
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
