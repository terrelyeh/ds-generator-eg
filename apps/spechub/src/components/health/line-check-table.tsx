"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatTwTime, type WarningItem } from "@/lib/health/page-data";

type CheckState =
  | { status: "idle" }
  | { status: "running" }
  | { status: "done"; places: number; suggestions: number; models: number; summary: string; stored: boolean }
  | { status: "error"; message: string };

const rows = (a: number, b: number) => `第 ${a}${b > a ? `–${b}` : ""} 列`;

function summarise(items: WarningItem[]): string {
  return items
    .map((i) => {
      const n = `（${i.models.length} 台）`;
      switch (i.kind) {
        case "unlabeled_row":
          return `${rows(i.firstRow, i.lastRow)}沒有標籤${n}`;
        case "duplicate_section":
          return `「${i.category}」重複${n}`;
        case "hidden_column":
          return `${i.column} 欄隱藏${n}`;
        case "hidden_row":
          return `${rows(i.firstRow, i.lastRow)}隱藏${n}`;
        case "missing_required":
          return `缺「${i.requirement}」${n}`;
        case "style":
          return `${i.title}${n}`;
        case "layout":
          return "版型跑掉";
        case "duplicate_model":
          return `${i.models[0]} 重複`;
        case "not_in_overview":
          return `${i.models.length} 台沒在 Overview`;
      }
    })
    .join("、");
}

/**
 * 產品線 — when each line last synced, and 立即檢查 to read its sheet now.
 * One line at a time on purpose; see /api/health/check.
 */
export function LineCheckTable({ lines, now }: { lines: { name: string; lastSyncedAt: string | null }[]; now: string }) {
  const router = useRouter();
  const [checks, setChecks] = useState<Record<string, CheckState>>({});
  const anyRunning = Object.values(checks).some((c) => c.status === "running");

  async function check(line: string) {
    setChecks((c) => ({ ...c, [line]: { status: "running" } }));
    try {
      const res = await fetch("/api/health/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ line }),
      });
      const body = (await res.json().catch(() => null)) as
        | { error?: string; places?: number; suggestions?: number; models?: number; items?: WarningItem[]; stored?: boolean }
        | null;
      if (!res.ok || !body) {
        const message = body?.error ?? `檢查失敗（${res.status}）`;
        setChecks((c) => ({ ...c, [line]: { status: "error", message } }));
        toast.error(message);
        return;
      }
      setChecks((c) => ({
        ...c,
        [line]: {
          status: "done",
          places: body.places ?? 0,
          suggestions: body.suggestions ?? 0,
          models: body.models ?? 0,
          summary: summarise(body.items ?? []),
          stored: body.stored !== false,
        },
      }));
      if (body.stored === false) toast.warning("檢查完成，但「請檢查 Sheet」清單沒有更新");
      // The warning list above and the navbar badge read the table this
      // just updated.
      router.refresh();
    } catch {
      setChecks((c) => ({ ...c, [line]: { status: "error", message: "連不到伺服器" } }));
    }
  }

  const at = new Date(now);
  return (
    <section>
      <div className="mb-2.5 flex flex-wrap items-baseline gap-2.5">
        <h2 className="text-base font-bold">產品線</h2>
        <span className="text-[13px] text-muted-foreground">
          「立即檢查」只讀規格表、不改產品資料，一次一條線，幾秒完成
        </span>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
              <th className="w-[28%] px-4 py-2.5 font-semibold">產品線</th>
              <th className="w-[20%] px-4 py-2.5 font-semibold">上次同步</th>
              <th className="px-4 py-2.5 font-semibold">立即檢查</th>
              <th className="w-px px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const t = formatTwTime(l.lastSyncedAt, at);
              const c = checks[l.name] ?? { status: "idle" };
              return (
                <tr key={l.name} className="border-b align-middle last:border-b-0">
                  <td className="px-4 py-2.5 font-semibold">{l.name}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">
                    {t.main}
                    {t.ago && <div className="text-xs text-muted-foreground/80">{t.ago}</div>}
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    {c.status === "idle" && <span className="text-muted-foreground">—</span>}
                    {c.status === "running" && (
                      <span className="inline-flex items-center gap-2 text-muted-foreground">
                        <span className="size-3 animate-spin rounded-full border-2 border-border border-t-engenius-blue" />
                        檢查中…
                      </span>
                    )}
                    {c.status === "done" &&
                      (c.places === 0 ? (
                        <span className="text-emerald-700">
                          ✓ 沒有發現問題（{c.models} 台）
                          {c.suggestions > 0 && <span className="text-muted-foreground">・寫法建議 {c.suggestions} 條</span>}
                        </span>
                      ) : (
                        <span className="text-amber-800">
                          ⚠ {c.summary}
                          {c.suggestions > 0 && <span className="text-muted-foreground">・寫法建議 {c.suggestions} 條</span>}
                        </span>
                      ))}
                    {c.status === "error" && <span className="text-red-700">✕ {c.message}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={c.status === "running" || anyRunning}
                      onClick={() => check(l.name)}
                    >
                      {c.status === "running" ? "檢查中" : c.status === "done" ? "再檢查一次" : "立即檢查"}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
