import { NextResponse } from "next/server";
import { createAdminClient } from "@eg/db/admin";
import { gate, getCurrentUser } from "@eg/auth/session";
import { isMatchMode, patternError } from "@/lib/sync/style-modes";

/**
 * Settings → 規格寫法與必填: the rules the health check applies to the sheets
 * (migration 00065). Admin, editor and PM.
 *
 *   GET                                       rules, required specs, lines
 *   POST   { type: "rule", pattern, replacement, match_mode, note? }
 *   POST   { type: "required", product_line_id, category, label?, note? }
 *   PATCH  { type, id, ...fields }            edit / enable / disable
 *   DELETE { type, id }
 *
 * A change shows on the health page after the line's next sync or 立即檢查:
 * findings are stored per sheet read, not recomputed here.
 */
export const dynamic = "force-dynamic";

const TABLE = { rule: "spec_style_rules", required: "required_specs" } as const;
type Kind = keyof typeof TABLE;

const isKind = (v: unknown): v is Kind => v === "rule" || v === "required";
const str = (v: unknown) => (typeof v === "string" ? v : "");
const optStr = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

export async function GET() {
  const denied = await gate("spec_checks.edit");
  if (denied) return denied;
  const supabase = createAdminClient();
  const [rules, required, lines] = await Promise.all([
    supabase.from("spec_style_rules").select("*").order("id"),
    supabase.from("required_specs").select("*").order("id"),
    supabase.from("product_lines").select("id, name").order("name"),
  ]);
  if (rules.error || required.error || lines.error) {
    return NextResponse.json({ error: "讀取失敗，請重新整理" }, { status: 500 });
  }
  return NextResponse.json({ rules: rules.data, required: required.data, lines: lines.data });
}

/** Validated fields for an insert or an update. `partial` allows missing keys. */
function fields(type: Kind, body: Record<string, unknown>, partial: boolean): Record<string, unknown> | string {
  const out: Record<string, unknown> = {};
  const has = (k: string) => k in body;
  if (type === "rule") {
    if (!partial || has("pattern")) {
      // Not trimmed: "° C" is a rule about a space.
      const pattern = str(body.pattern);
      if (!pattern.trim()) return "要填「錯誤寫法」";
      out.pattern = pattern;
    }
    if (!partial || has("replacement")) out.replacement = str(body.replacement);
    if (!partial || has("match_mode")) {
      const mode = body.match_mode ?? "word";
      if (!isMatchMode(mode)) return "比對方式只能是 text、word、word_case 或 pattern";
      out.match_mode = mode;
    }
    // A format rule must compile. On a PATCH that sends only one of the two,
    // the caller checks the stored other half (see PATCH).
    if (out.match_mode === "pattern" && typeof out.pattern === "string") {
      const bad = patternError(out.pattern);
      if (bad) return bad;
    }
  } else {
    if (!partial || has("product_line_id")) {
      const id = str(body.product_line_id);
      if (!id) return "要選產品線";
      out.product_line_id = id;
    }
    if (!partial || has("category")) {
      const category = str(body.category).trim();
      if (!category) return "要填分類名稱";
      out.category = category;
    }
    if (!partial || has("label")) out.label = optStr(body.label);
  }
  if (!partial || has("note")) out.note = optStr(body.note);
  if (has("enabled")) {
    if (typeof body.enabled !== "boolean") return "enabled 要是 true 或 false";
    out.enabled = body.enabled;
  }
  return out;
}

/** The gate, then who is editing — recorded as updated_by. */
async function editor(): Promise<{ denied: NextResponse } | { email: string }> {
  const denied = await gate("spec_checks.edit");
  if (denied) return { denied };
  const user = await getCurrentUser();
  return user ? { email: user.email } : { denied: NextResponse.json({ error: "請重新登入" }, { status: 401 }) };
}

const conflict = (err: { code?: string } | null) => err?.code === "23505";

export async function POST(request: Request) {
  const a = await editor();
  if ("denied" in a) return a.denied;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !isKind(body.type)) return NextResponse.json({ error: "type 要是 rule 或 required" }, { status: 400 });
  const f = fields(body.type, body, false);
  if (typeof f === "string") return NextResponse.json({ error: f }, { status: 400 });

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from(TABLE[body.type])
    .insert({ ...f, updated_by: a.email } as never)
    .select("*")
    .single();
  if (error) {
    return NextResponse.json(
      { error: conflict(error) ? "已經有一樣的規則了" : "新增失敗" },
      { status: conflict(error) ? 409 : 500 },
    );
  }
  return NextResponse.json({ ok: true, row: data });
}

export async function PATCH(request: Request) {
  const a = await editor();
  if ("denied" in a) return a.denied;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !isKind(body.type) || typeof body.id !== "number") {
    return NextResponse.json({ error: "要有 type 和 id" }, { status: 400 });
  }
  const f = fields(body.type, body, true);
  if (typeof f === "string") return NextResponse.json({ error: f }, { status: 400 });

  const supabase = createAdminClient();
  // Only the pattern, or only the mode, changed: check the pair as it will be stored.
  if (body.type === "rule" && ("pattern" in f) !== ("match_mode" in f)) {
    const { data: cur } = await supabase.from("spec_style_rules").select("pattern, match_mode").eq("id", body.id).maybeSingle();
    if (cur) {
      const pattern = (f.pattern as string | undefined) ?? cur.pattern;
      const mode = (f.match_mode as string | undefined) ?? cur.match_mode;
      const bad = mode === "pattern" ? patternError(pattern) : null;
      if (bad) return NextResponse.json({ error: bad }, { status: 400 });
    }
  }
  const { data, error } = await supabase
    .from(TABLE[body.type])
    .update({ ...f, updated_by: a.email, updated_at: new Date().toISOString() } as never)
    .eq("id", body.id)
    .select("*")
    .maybeSingle();
  if (error) {
    return NextResponse.json(
      { error: conflict(error) ? "已經有一樣的規則了" : "儲存失敗" },
      { status: conflict(error) ? 409 : 500 },
    );
  }
  if (!data) return NextResponse.json({ error: "找不到這條規則，可能已被刪除" }, { status: 404 });
  return NextResponse.json({ ok: true, row: data });
}

export async function DELETE(request: Request) {
  const denied = await gate("spec_checks.edit");
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !isKind(body.type) || typeof body.id !== "number") {
    return NextResponse.json({ error: "要有 type 和 id" }, { status: 400 });
  }
  const supabase = createAdminClient();
  const { error } = await supabase.from(TABLE[body.type]).delete().eq("id", body.id);
  if (error) return NextResponse.json({ error: "刪除失敗" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
