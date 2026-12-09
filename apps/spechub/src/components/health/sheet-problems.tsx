import type { WarningGroup, WarningItem } from "@/lib/health/page-data";
import { formatTwDate, formatTwTime } from "@/lib/health/page-data";
import type { ResolvedWarning } from "@/lib/health/load";

/**
 * 請檢查 Sheet — the open must-fix warnings, one entry per place to fix —
 * and 寫法建議 below it, the style-rule findings that are not counted.
 *
 * The copy is written for the PM who owns the sheet: what is wrong, which
 * models it affects, and a link straight to the cells.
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
        <span className="text-[13px] text-muted-foreground">datasheet 會漏印、印錯，或缺了必填的規格</span>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        {!readOk ? (
          <p className="px-4 py-6 text-sm text-amber-800">讀不到警告清單，請稍後重新整理頁面。</p>
        ) : groups.length === 0 ? (
          <p className="px-4 py-6 text-sm text-emerald-700">✓ 目前沒有要補的地方</p>
        ) : (
          groups.map((g) => <LineBlock key={g.line} group={g} unit="處" />)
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
                  ・{resolvedLabel(r)}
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

/** 寫法建議 — style-rule findings. Listed, not counted on the badge. */
export function StyleSuggestions({ groups, readOk }: { groups: WarningGroup[]; readOk: boolean }) {
  if (!readOk) return null;
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <section className="mt-8">
      <div className="mb-2.5 flex flex-wrap items-baseline gap-2.5">
        <h2 className="text-base font-bold">寫法建議</h2>
        <span className="text-[13px] text-muted-foreground">
          照「設定 → 規格寫法與必填」的對照表檢查，不算進導覽列的數字
        </span>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        {total === 0 ? (
          <p className="px-4 py-6 text-sm text-emerald-700">✓ 沒有不符合對照表的寫法</p>
        ) : (
          groups.map((g) => <LineBlock key={g.line} group={g} unit="條" />)
        )}
      </div>
    </section>
  );
}

function LineBlock({ group, unit }: { group: WarningGroup; unit: string }) {
  return (
    <div className="border-b last:border-b-0">
      <div className="flex items-center gap-2.5 px-4 pt-3 pb-1.5">
        <b className="text-sm">{group.line}</b>
        <span className="text-xs text-muted-foreground tabular-nums">
          {group.items.length} {unit}・{group.modelCount} 台
        </span>
      </div>
      {group.items.map((item) => (
        <ProblemRow key={itemKey(item)} item={item} />
      ))}
    </div>
  );
}

function resolvedLabel(r: ResolvedWarning): string {
  const ref = r.key.slice(r.key.indexOf(":") + 1);
  switch (r.kind) {
    case "unlabeled_row":
      return `第 ${r.key} 列 A 欄沒有標籤`;
    case "duplicate_section":
      return `重複分類「${r.key}」`;
    case "hidden_column":
      return `${ref} 欄不再隱藏`;
    case "hidden_row":
      return `第 ${ref} 列不再隱藏`;
    case "missing_required":
      return `已補上「${r.key}」`;
    case "style":
      return r.message.split("（")[0];
    default:
      return r.message;
  }
}

function itemKey(item: WarningItem): string {
  switch (item.kind) {
    case "unlabeled_row":
      return `row-${item.firstRow}`;
    case "duplicate_section":
      return `dup-${item.category}`;
    case "hidden_column":
      return `hcol-${item.tab}-${item.column}`;
    case "hidden_row":
      return `hrow-${item.tab}-${item.firstRow}`;
    case "missing_required":
      return `req-${item.requirement}`;
    case "style":
      return `style-${item.title}`;
  }
}

const rowRange = (first: number, last: number) => (last > first ? `第 ${first}–${last} 列` : `第 ${first} 列`);

function itemTag(item: WarningItem): string {
  switch (item.kind) {
    case "unlabeled_row":
      return rowRange(item.firstRow, item.lastRow);
    case "duplicate_section":
      return "重複分類";
    case "hidden_column":
      return `${item.column} 欄隱藏`;
    case "hidden_row":
      return `${rowRange(item.firstRow, item.lastRow)}隱藏`;
    case "missing_required":
      return "缺必填";
    case "style":
      return "寫法";
  }
}

function ItemBody({ item }: { item: WarningItem }) {
  switch (item.kind) {
    case "unlabeled_row": {
      const isRange = item.lastRow > item.firstRow;
      return (
        <>
          <div className="font-semibold break-words">
            {isRange ? "A 欄是合併儲存格或空白：" : "A 欄沒有標籤："}
            {item.values.map((v) => `「${v}」`).join("")}
          </div>
          <Hint>
            {isRange
              ? "只有最上面一列的名稱會印出來。取消合併、每列填上名稱，或把這幾項換行寫進同一格。"
              : "A 欄空白的列會被跳過。在 A 欄填上規格名稱就會出現；如果是合併儲存格，取消合併或把內容併進上一格。"}
          </Hint>
        </>
      );
    }
    case "duplicate_section":
      return (
        <>
          <div className="font-semibold">「{item.category}」這個分類出現了不只一次</div>
          <Hint>datasheet 會印出兩段。刪掉多出來的那一段。</Hint>
        </>
      );
    case "hidden_column":
      return (
        <>
          <div className="font-semibold">「{item.tabTitle}」的 {item.column} 欄被隱藏了</div>
          <Hint>
            隱藏的欄照樣會同步、印在 datasheet 上，只是檢查的人看不到。取消隱藏並檢查內容；這台還沒要推出的話，把 Status 改成 Pending 或刪掉這一欄。
          </Hint>
        </>
      );
    case "hidden_row":
      return (
        <>
          <div className="font-semibold break-words">
            「{item.tabTitle}」有列被隱藏：{item.labels.map((v) => `「${v}」`).join("")}
          </div>
          <Hint>隱藏的列照樣會印在 datasheet 上。取消隱藏並檢查內容；不要印的話，把這一列刪掉或把值改成「-」。</Hint>
        </>
      );
    case "missing_required":
      return (
        <>
          <div className="font-semibold">缺少必填規格：「{item.requirement}」</div>
          <Hint>這條產品線設定了每台都要有這一項（設定 → 規格寫法與必填）。在規格表補上分類標題和內容。</Hint>
        </>
      );
    case "style":
      return (
        <>
          <div className="font-semibold break-words">{item.title}</div>
          {item.where.length > 0 && <Hint>出現在：{item.where.join("、")}</Hint>}
        </>
      );
  }
}

function Hint({ children }: { children: React.ReactNode }) {
  return <div className="mt-0.5 text-[13px] text-muted-foreground">{children}</div>;
}

function ProblemRow({ item }: { item: WarningItem }) {
  const suggestion = item.kind === "style";
  return (
    <div className="grid grid-cols-[96px_1fr_auto] items-start gap-3.5 border-t border-dashed px-4 py-2.5 first-of-type:border-t-0">
      <span
        className={`rounded-md border px-2 py-0.5 text-center text-xs font-semibold tabular-nums ${
          suggestion ? "border-sky-200 bg-sky-50 text-sky-800" : "border-amber-300 bg-amber-50 text-amber-800"
        }`}
      >
        {itemTag(item)}
      </span>
      <div className="min-w-0">
        <ItemBody item={item} />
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
