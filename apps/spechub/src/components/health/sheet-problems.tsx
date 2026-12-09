import type { WarningGroup, WarningItem } from "@/lib/health/page-data";
import { formatTwDate, formatTwTime } from "@/lib/health/page-data";
import type { ResolvedWarning } from "@/lib/health/load";

/**
 * 請檢查 Sheet — the open warnings, one entry per place to fix.
 *
 * The copy is written for the PM who owns the sheet: what is wrong, which
 * models it hides from the datasheet, and a link straight to the cells.
 */
export function SheetProblems({
  groups,
  resolved,
  readOk,
  now,
}: {
  groups: WarningGroup[];
  resolved: ResolvedWarning[];
  readOk: boolean;
  now: string;
}) {
  return (
    <section className="mt-8">
      <div className="mb-2.5 flex flex-wrap items-baseline gap-2.5">
        <h2 className="text-base font-bold">請檢查 Sheet</h2>
        <span className="text-[13px] text-muted-foreground">這些格子有填資料，但不會出現在 datasheet 上</span>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        {!readOk ? (
          <p className="px-4 py-6 text-sm text-amber-800">讀不到警告清單，請稍後重新整理頁面。</p>
        ) : groups.length === 0 ? (
          <p className="px-4 py-6 text-sm text-emerald-700">✓ 目前沒有要補的地方</p>
        ) : (
          groups.map((g) => (
            <div key={g.line} className="border-b last:border-b-0">
              <div className="flex items-center gap-2.5 px-4 pt-3 pb-1.5">
                <b className="text-sm">{g.line}</b>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {g.items.length} 處・{g.modelCount} 台
                </span>
              </div>
              {g.items.map((item) => (
                <ProblemRow key={itemKey(item)} item={item} />
              ))}
            </div>
          ))
        )}

        <p className="border-t bg-sky-50/50 px-4 py-3 text-[13px] text-muted-foreground">
          <b className="text-foreground">改完之後：</b>
          到下方「產品線」按該線的「立即檢查」確認。資料會在下一次同步（每天 09:00，或請 editor 手動按 Sync）更新，再重產 datasheet 就會出現。
        </p>

        {resolved.length > 0 && (
          <details className="border-t">
            <summary className="cursor-pointer px-4 py-3 text-[13px] text-muted-foreground">
              最近解決（7 天內 {resolved.length} 項）
            </summary>
            {resolved.map((r) => (
              <div key={`${r.product_name}-${r.kind}-${r.key}`} className="flex gap-3 border-t px-4 py-2 text-[13px]">
                <span className="font-bold text-emerald-600">✓</span>
                <span>
                  <b>
                    {r.product_line} / {r.product_name}
                  </b>
                  ・{r.kind === "unlabeled_row" ? `第 ${r.key} 列 A 欄沒有標籤` : `重複分類「${r.key}」`}
                </span>
                <span className="ml-auto text-muted-foreground tabular-nums">
                  {formatTwTime(r.resolved_at, new Date(now)).main} 解決
                </span>
              </div>
            ))}
          </details>
        )}
      </div>
    </section>
  );
}

function itemKey(item: WarningItem): string {
  return item.kind === "unlabeled_row" ? `row-${item.firstRow}` : `dup-${item.category}`;
}

function ProblemRow({ item }: { item: WarningItem }) {
  const isRange = item.kind === "unlabeled_row" && item.lastRow > item.firstRow;
  const tag =
    item.kind === "unlabeled_row"
      ? isRange
        ? `第 ${item.firstRow}–${item.lastRow} 列`
        : `第 ${item.firstRow} 列`
      : "重複分類";

  return (
    <div className="grid grid-cols-[96px_1fr_auto] items-start gap-3.5 border-t border-dashed px-4 py-2.5 first-of-type:border-t-0">
      <span className="rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-center text-xs font-semibold text-amber-800 tabular-nums">
        {tag}
      </span>
      <div className="min-w-0">
        {item.kind === "unlabeled_row" ? (
          <>
            <div className="font-semibold break-words">
              {isRange ? "A 欄是合併儲存格或空白：" : "A 欄沒有標籤："}
              {item.values.map((v) => `「${v}」`).join("")}
            </div>
            <div className="mt-0.5 text-[13px] text-muted-foreground">
              {isRange
                ? "只有最上面一列的名稱會印出來。取消合併、每列填上名稱，或把這幾項換行寫進同一格。"
                : "A 欄空白的列會被跳過。在 A 欄填上規格名稱就會出現；如果是合併儲存格，取消合併或把內容併進上一格。"}
            </div>
          </>
        ) : (
          <>
            <div className="font-semibold">「{item.category}」這個分類出現了不只一次</div>
            <div className="mt-0.5 text-[13px] text-muted-foreground">
              datasheet 會印出兩段。刪掉多出來的那一段。
            </div>
          </>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {item.models.map((m) => (
            <span key={m} className="rounded-full border bg-muted px-2.5 py-px text-xs">
              {m}
            </span>
          ))}
        </div>
        <div className="mt-1.5 text-xs text-muted-foreground/80 tabular-nums">{formatTwDate(item.since)} 起</div>
      </div>
      {item.href ? (
        <a
          href={item.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border bg-background px-3 py-1.5 text-[13px] font-medium whitespace-nowrap hover:bg-muted"
        >
          在試算表開啟 ↗
        </a>
      ) : (
        <span />
      )}
    </div>
  );
}
