import { formatTwTime, type JobStatus } from "@/lib/health/page-data";

const STATE: Record<JobStatus["state"], { label: string; className: string }> = {
  ok: { label: "● 正常", className: "bg-emerald-50 text-emerald-700" },
  failed: { label: "● 回報失敗", className: "bg-red-50 text-red-700" },
  stale: { label: "● 太久沒跑", className: "bg-amber-50 text-amber-800" },
  missing: { label: "● 沒有紀錄", className: "bg-amber-50 text-amber-800" },
};

export function JobTable({ jobs, now }: { jobs: JobStatus[]; now: string }) {
  const at = new Date(now);
  return (
    <section className="mt-8">
      <div className="mb-2.5 flex flex-wrap items-baseline gap-2.5">
        <h2 className="text-base font-bold">排程工作</h2>
        <span className="text-[13px] text-muted-foreground">每天 10:00 自動檢查一次，有問題會發 Telegram</span>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
              <th className="w-[32%] px-4 py-2.5 font-semibold">工作</th>
              <th className="w-[18%] px-4 py-2.5 font-semibold">上次跑完</th>
              <th className="w-[14%] px-4 py-2.5 font-semibold">狀態</th>
              <th className="px-4 py-2.5 font-semibold">結果</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((j) => {
              const t = formatTwTime(j.lastRunAt, at);
              return (
                <tr key={j.job} className="border-b align-top last:border-b-0">
                  <td className="px-4 py-2.5">
                    {j.label}
                    <div className="text-xs text-muted-foreground">{j.schedule}</div>
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                    {t.main}
                    {t.ago && <div className="text-xs text-muted-foreground/80">{t.ago}</div>}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${STATE[j.state].className}`}>
                      {STATE[j.state].label}
                    </span>
                  </td>
                  {/* The jobs write this line themselves, in English. */}
                  <td className="px-4 py-2.5 text-xs text-muted-foreground tabular-nums">{j.detail ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
