import type React from "react";
import type { WarningGroup, WarningItem } from "@/lib/health/page-data";
import { formatTwDate, formatTwTime } from "@/lib/health/page-data";
import type { ResolvedWarning } from "@/lib/health/load";

/**
 * The problems of one health-page tab: must-fix items first, then the
 * suggestions of the same category (tagged blue, not counted on the badge).
 *
 * The copy is written for the PM who owns the sheet: what is wrong, which
 * models it affects, and a link straight to the cells.
 */
export function ProblemList({
  mustFix,
  suggestions,
  readOk,
  intro,
  empty,
}: {
  mustFix: WarningGroup[];
  suggestions: WarningGroup[];
  readOk: boolean;
  intro: React.ReactNode;
  empty: string;
}) {
  const none = mustFix.length === 0 && suggestions.length === 0;
  return (
    <section>
      <p className="mb-3 text-[13px] text-muted-foreground">{intro}</p>
      <div className="overflow-hidden rounded-xl border bg-card">
        {!readOk ? (
          <p className="px-4 py-6 text-sm text-amber-800">讀不到警告清單，請稍後重新整理頁面。</p>
        ) : none ? (
          <p className="px-4 py-6 text-sm text-emerald-700">✓ {empty}</p>
        ) : (
          <>
            {mustFix.map((g) => (
              <LineBlock key={g.line} group={g} unit="處" />
            ))}
            {suggestions.length > 0 && (
              <>
                <div className="border-t bg-sky-50/60 px-4 py-2 text-xs font-semibold text-sky-900">
                  提醒・不算進導覽列的數字
                </div>
                {suggestions.map((g) => (
                  <LineBlock key={`s-${g.line}`} group={g} unit="條" />
                ))}
              </>
            )}
          </>
        )}
        <p className="border-t bg-sky-50/50 px-4 py-3 text-[13px] text-muted-foreground">
          <b className="text-foreground">改完之後：</b>
          到「產品線」頁籤按該線的「立即檢查」確認。資料會在下一次同步（每天 09:00，或請 editor 手動按 Sync）更新，再重產 datasheet 就會出現。
        </p>
      </div>
    </section>
  );
}

/** 最近解決 — what went away in the last 7 days. */
export function ResolvedList({ resolved, now }: { resolved: ResolvedWarning[]; now: string }) {
  return (
    <section>
      <p className="mb-3 text-[13px] text-muted-foreground">7 天內解決的問題。改完的地方在下一次同步或「立即檢查」後會出現在這裡。</p>
      <div className="overflow-hidden rounded-xl border bg-card">
        {resolved.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">這 7 天沒有解決的問題。</p>
        ) : (
          resolved.map((r) => (
            <div key={`${r.product_name}-${r.kind}-${r.key}`} className="flex gap-3 border-t px-4 py-2 text-[13px] first:border-t-0">
              <span className="font-bold text-emerald-600">✓</span>
              <span>
                <b>{r.product_name.startsWith("@") ? `${r.product_line}（版型）` : `${r.product_line} / ${r.product_name}`}</b>
                ・{resolvedLabel(r)}
              </span>
              <span className="ml-auto whitespace-nowrap text-muted-foreground tabular-nums">
                {formatTwTime(r.resolved_at, new Date(now)).main} 解決
              </span>
            </div>
          ))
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
          {group.items.length} {unit}
          {group.modelCount > 0 && `・${group.modelCount} 台`}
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
    case "layout":
      return r.key === "count" ? "讀到的台數恢復正常" : "版型已改回";
    case "duplicate_model":
      return "重複的欄已刪掉";
    case "not_in_overview":
      return "已加進 Overview（或從 Detail Specs 移除）";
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
    case "layout":
      return `layout-${item.key}`;
    case "duplicate_model":
      return `dupmodel-${item.tab}-${item.models[0]}`;
    case "not_in_overview":
      return "unlisted";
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
    case "layout":
      return item.key === "count" ? "台數變少" : item.key.endsWith(":tab") ? "分頁不見" : "版型跑掉";
    case "duplicate_model":
      return "型號重複";
    case "not_in_overview":
      return "沒在 Overview";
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
    case "layout":
    case "duplicate_model":
    case "not_in_overview":
      return <LayoutBody item={item} />;
    case "style":
      return (
        <>
          <div className="font-semibold break-words">{item.title}</div>
          {item.where.length > 0 && <Hint>出現在：{item.where.join("、")}</Hint>}
        </>
      );
  }
}

function LayoutBody({ item }: { item: Extract<WarningItem, { kind: "layout" | "duplicate_model" | "not_in_overview" }> }) {
  switch (item.kind) {
    case "layout":
      return (
        <>
          <div className="font-semibold break-words">{item.message}</div>
          <Hint>
            {/^(detail|overview|count)/.test(item.key)
              ? "版型跑掉時，同步可能整條線都讀不到，或讀到錯的欄位。改回原本的格式後按「立即檢查」。"
              : "這個分頁跑掉時，同步會跳過它，用到它的地方會停在上次同步的內容。改回原本的格式後按「立即檢查」。"}
          </Hint>
        </>
      );
    case "duplicate_model":
      return <div className="font-semibold break-words">{item.message}</div>;
    case "not_in_overview":
      return (
        <>
          <div className="font-semibold">Detail Specs 有、Overview 沒有的型號，這次沒有同步</div>
          <Hint>還沒要上架就不用處理；要上架的話，在 Overview 分頁加上這幾台。</Hint>
        </>
      );
  }
}

function Hint({ children }: { children: React.ReactNode }) {
  return <div className="mt-0.5 text-[13px] text-muted-foreground">{children}</div>;
}

function ProblemRow({ item }: { item: WarningItem }) {
  const suggestion = item.kind === "style" || item.kind === "not_in_overview";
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
