"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { MATCH_MODES, type MatchMode } from "@/lib/sync/style-modes";

interface Rule {
  id: number;
  pattern: string;
  replacement: string;
  match_mode: MatchMode;
  note: string | null;
  enabled: boolean;
  updated_by: string | null;
}

interface Required {
  id: number;
  product_line_id: string;
  category: string;
  label: string | null;
  note: string | null;
  enabled: boolean;
}

interface Line {
  id: string;
  name: string;
}

const MODE_LABEL: Record<MatchMode, string> = {
  word: "整個字（不分大小寫）",
  word_case: "整個字（分大小寫）",
  text: "字元（分大小寫）",
  pattern: "格式（正規表示式）",
};

const modeOptions = MATCH_MODES.map((m) => (
  <option key={m} value={m}>
    {MODE_LABEL[m]}
  </option>
));

/**
 * Settings → 規格寫法與必填. Each change saves on its own (add, switch,
 * edit, delete). The two add forms and a rule open for editing hold typed
 * text, so they count as unsaved. Findings update on the line's next sync
 * or 立即檢查.
 */
export function SpecChecksEditor() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [required, setRequired] = useState<Required[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const [rPattern, setRPattern] = useState("");
  const [rReplacement, setRReplacement] = useState("");
  const [rMode, setRMode] = useState<Rule["match_mode"]>("word");
  const [rNote, setRNote] = useState("");

  const [qLine, setQLine] = useState("");
  const [qCategory, setQCategory] = useState("");
  const [qLabel, setQLabel] = useState("");
  const [qNote, setQNote] = useState("");

  // One rule open for editing at a time; its draft lives here until saved.
  const [editId, setEditId] = useState<number | null>(null);
  const [ePattern, setEPattern] = useState("");
  const [eReplacement, setEReplacement] = useState("");
  const [eMode, setEMode] = useState<Rule["match_mode"]>("word");
  const [eNote, setENote] = useState("");

  const editing = editId === null ? undefined : rules.find((r) => r.id === editId);
  const editDirty =
    !!editing &&
    (ePattern !== editing.pattern ||
      eReplacement !== editing.replacement ||
      eMode !== editing.match_mode ||
      eNote !== (editing.note ?? ""));

  useUnsavedChanges(
    [rPattern, rReplacement, rNote, qCategory, qLabel, qNote].some((v) => v.trim() !== "") || editDirty,
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/spec-checks");
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "讀取失敗");
      setRules(body.rules);
      setRequired(body.required);
      setLines(body.lines);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "讀取失敗");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function send(method: "POST" | "PATCH" | "DELETE", payload: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    try {
      const res = await fetch("/api/spec-checks", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(body.error ?? "儲存失敗");
        return false;
      }
      await load();
      return true;
    } catch {
      toast.error("連不到伺服器");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addRule() {
    const ok = await send("POST", { type: "rule", pattern: rPattern, replacement: rReplacement, match_mode: rMode, note: rNote });
    if (ok) {
      setRPattern("");
      setRReplacement("");
      setRNote("");
      toast.success("已新增寫法規則");
    }
  }

  async function addRequired() {
    const ok = await send("POST", { type: "required", product_line_id: qLine, category: qCategory, label: qLabel, note: qNote });
    if (ok) {
      setQCategory("");
      setQLabel("");
      setQNote("");
      toast.success("已新增必填規格（預設關閉，確認後再打開）");
    }
  }

  function startEdit(r: Rule) {
    setEditId(r.id);
    setEPattern(r.pattern);
    setEReplacement(r.replacement);
    setEMode(r.match_mode);
    setENote(r.note ?? "");
    setConfirmDelete(null);
  }

  async function saveEdit() {
    if (editId === null) return;
    const ok = await send("PATCH", {
      type: "rule",
      id: editId,
      pattern: ePattern,
      replacement: eReplacement,
      match_mode: eMode,
      note: eNote,
    });
    if (ok) {
      setEditId(null);
      toast.success("已更新寫法規則");
    }
  }

  async function remove(type: "rule" | "required", id: number) {
    const key = `${type}-${id}`;
    if (confirmDelete !== key) {
      setConfirmDelete(key);
      return;
    }
    setConfirmDelete(null);
    if (await send("DELETE", { type, id })) toast.success("已刪除");
  }

  const lineName = (id: string) => lines.find((l) => l.id === id)?.name ?? "（已刪除的產品線）";
  const input = "h-8 rounded-md border bg-background px-2 text-sm";

  return (
    <div className="space-y-8">
      <div>
        <Link href="/settings" className="text-sm text-muted-foreground hover:text-foreground">
          ← Settings
        </Link>
        <h1 className="mt-2 font-heading text-2xl font-extrabold tracking-tight">規格寫法與必填</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          規格表健檢會照這兩張表檢查每台的規格。改完要等該產品線下一次同步，或在
          <Link href="/health" className="mx-1 underline">
            規格表健檢
          </Link>
          按「立即檢查」才會更新結果。
        </p>
      </div>

      <section>
        <h2 className="text-base font-bold">寫法對照表</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          規格表裡出現「錯誤寫法」就提醒改成「正確寫法」。列在健檢頁的「寫法建議」，不算進導覽列的數字。
        </p>
        <div className="mt-3 overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2">錯誤寫法</th>
                <th className="px-3 py-2">正確寫法</th>
                <th className="px-3 py-2">比對方式</th>
                <th className="px-3 py-2">說明</th>
                <th className="px-3 py-2">啟用</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-3 py-4 text-muted-foreground">
                    讀取中…
                  </td>
                </tr>
              ) : (
                rules.map((r) =>
                  editId === r.id ? (
                    <tr key={r.id} className="border-t bg-amber-50/40">
                      <td className="px-3 py-2">
                        <input
                          className={`${input} w-32 font-mono`}
                          aria-label="錯誤寫法"
                          value={ePattern}
                          onChange={(e) => setEPattern(e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          className={`${input} w-32 font-mono`}
                          aria-label="正確寫法"
                          value={eReplacement}
                          onChange={(e) => setEReplacement(e.target.value)}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <select
                          className={input}
                          aria-label="比對方式"
                          value={eMode}
                          onChange={(e) => setEMode(e.target.value as Rule["match_mode"])}
                        >
                          {modeOptions}
                        </select>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          className={`${input} w-full`}
                          aria-label="說明"
                          placeholder="（選填）"
                          value={eNote}
                          onChange={(e) => setENote(e.target.value)}
                        />
                      </td>
                      <td />
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <Button size="sm" disabled={busy || !ePattern.trim() || !editDirty} onClick={() => void saveEdit()}>
                          儲存
                        </Button>
                        <Button variant="ghost" size="sm" disabled={busy} onClick={() => setEditId(null)}>
                          取消
                        </Button>
                      </td>
                    </tr>
                  ) : (
                  <tr key={r.id} className={`border-t ${r.enabled ? "" : "text-muted-foreground"}`}>
                    <td className="px-3 py-2 font-mono whitespace-pre">{r.pattern}</td>
                    <td className="px-3 py-2 font-mono whitespace-pre">{r.replacement}</td>
                    <td className="px-3 py-2 text-xs">{MODE_LABEL[r.match_mode]}</td>
                    <td className="px-3 py-2 text-xs">{r.note}</td>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`啟用 ${r.pattern}`}
                        checked={r.enabled}
                        disabled={busy}
                        onChange={(e) => void send("PATCH", { type: "rule", id: r.id, enabled: e.target.checked })}
                      />
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <Button variant="ghost" size="sm" disabled={busy || editDirty} onClick={() => startEdit(r)}>
                        編輯
                      </Button>
                      <Button variant="ghost" size="sm" disabled={busy} onClick={() => void remove("rule", r.id)}>
                        {confirmDelete === `rule-${r.id}` ? "確定刪除？" : "刪除"}
                      </Button>
                    </td>
                  </tr>
                  ),
                )
              )}
              <tr className="border-t bg-muted/20">
                <td className="px-3 py-2">
                  <input className={`${input} w-32 font-mono`} placeholder="Filitering" value={rPattern} onChange={(e) => setRPattern(e.target.value)} />
                </td>
                <td className="px-3 py-2">
                  <input className={`${input} w-32 font-mono`} placeholder="Filtering" value={rReplacement} onChange={(e) => setRReplacement(e.target.value)} />
                </td>
                <td className="px-3 py-2">
                  <select className={input} value={rMode} onChange={(e) => setRMode(e.target.value as Rule["match_mode"])}>
                    {modeOptions}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <input className={`${input} w-full`} placeholder="（選填）" value={rNote} onChange={(e) => setRNote(e.target.value)} />
                </td>
                <td />
                <td className="px-3 py-2 text-right">
                  <Button size="sm" disabled={busy || !rPattern.trim()} onClick={() => void addRule()}>
                    新增
                  </Button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          「整個字（不分大小寫）」適合錯字（Filitering 不會誤抓到別的字裡）；「整個字（分大小寫）」適合只錯在大小寫的字，例如 Ibs、IPSec；「字元」適合符號，例如 º、多出來的空格。
          「格式」用正規表示式比對一類寫法，例如 <code className="font-mono">\d+mm\b</code> 會抓到 120mm、50mm；這時「正確寫法」欄寫要怎麼改（例如「數字和 mm 之間空一格」），健檢會列出實際抓到的文字。
        </p>
      </section>

      <section>
        <h2 className="text-base font-bold">必填規格</h2>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          這條產品線的每台都要有的分類（或分類裡的某一列）。少了算「必須修」，會算進導覽列的數字。Status 是 Pending 的型號不檢查。新增時預設關閉，確認規格表都補好再打開。
        </p>
        <div className="mt-3 overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2">產品線</th>
                <th className="px-3 py-2">分類</th>
                <th className="px-3 py-2">規格列</th>
                <th className="px-3 py-2">說明</th>
                <th className="px-3 py-2">啟用</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {!loading &&
                required.map((q) => (
                  <tr key={q.id} className={`border-t ${q.enabled ? "" : "text-muted-foreground"}`}>
                    <td className="px-3 py-2">{lineName(q.product_line_id)}</td>
                    <td className="px-3 py-2">{q.category}</td>
                    <td className="px-3 py-2">{q.label ?? <span className="text-muted-foreground">（整個分類）</span>}</td>
                    <td className="px-3 py-2 text-xs">{q.note}</td>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`啟用 ${lineName(q.product_line_id)} ${q.category}`}
                        checked={q.enabled}
                        disabled={busy}
                        onChange={(e) => void send("PATCH", { type: "required", id: q.id, enabled: e.target.checked })}
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button variant="ghost" size="sm" disabled={busy} onClick={() => void remove("required", q.id)}>
                        {confirmDelete === `required-${q.id}` ? "確定刪除？" : "刪除"}
                      </Button>
                    </td>
                  </tr>
                ))}
              <tr className="border-t bg-muted/20">
                <td className="px-3 py-2">
                  <select className={input} value={qLine} onChange={(e) => setQLine(e.target.value)}>
                    <option value="">選產品線</option>
                    {lines.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <input className={`${input} w-36`} placeholder="Compliance" value={qCategory} onChange={(e) => setQCategory(e.target.value)} />
                </td>
                <td className="px-3 py-2">
                  <input className={`${input} w-44`} placeholder="（空白 = 整個分類）" value={qLabel} onChange={(e) => setQLabel(e.target.value)} />
                </td>
                <td className="px-3 py-2">
                  <input className={`${input} w-full`} placeholder="（選填）" value={qNote} onChange={(e) => setQNote(e.target.value)} />
                </td>
                <td />
                <td className="px-3 py-2 text-right">
                  <Button size="sm" disabled={busy || !qLine || !qCategory.trim()} onClick={() => void addRequired()}>
                    新增
                  </Button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">分類和規格列的名稱要跟規格表 A 欄一樣（不分大小寫）。</p>
      </section>
    </div>
  );
}
