/**
 * Role-based permission matrix for Product SpecHub.
 *
 * Roles:
 *   admin   — full access incl. user management
 *   editor  — MKT (edit content + generate PDFs)
 *   pm      — review/approve content only (no edit, no Ask)
 *   viewer  — read-only + Ask SpecHub (sales / field)
 *
 * Permissions are enumerated explicitly so we can audit at a glance who can
 * do what. Add a permission here, then grep for it in the codebase to find
 * everywhere that gates on it.
 */

export const ROLES = ["admin", "editor", "pm", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin",
  editor: "Editor",
  pm: "PM",
  viewer: "Viewer",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin: "Full access including user management",
  editor: "Edit product content and generate PDFs (MKT)",
  pm: "Review and approve content only",
  viewer: "Read-only access plus Ask SpecHub",
};

/**
 * The full set of actions the app gates on. When adding a new gated action,
 * add it here first, then update PERMISSIONS to set who can do it.
 */
export type Permission =
  // content
  | "product.view"
  | "product.edit"
  | "product.upload_image"
  // sync
  | "sync.run"
  // translation
  | "translation.edit"
  // pdf
  | "pdf.generate"
  // review workflow (Phase 2)
  | "review.approve"
  | "review.self_approve"
  // billing / spend visibility
  | "billing.view"
  // workspace analytics — includes what people typed into Ask
  | "analytics.view"
  // settings
  | "settings.view"
  | "settings.edit_typography"
  | "settings.edit_glossary"
  | "settings.edit_personas"
  | "settings.edit_api_keys"
  | "settings.manage_api_access"
  // user management
  | "users.view"
  | "users.invite"
  | "users.update_role"
  | "users.remove"
  // RAG / knowledge
  | "ask.use"
  | "knowledge.view"
  | "knowledge.edit"
  // competitor battlecard (internal-only)
  | "battlecard.view"
  | "battlecard.edit"
  // project datasheet builder — on-demand project/tender datasheets
  | "project_datasheet.view"
  | "project_datasheet.edit"
  // regional website datasheet check — reads the five WordPress sites
  | "website_check.view"
  // marking a language version 可上架 / 不上架, which is what reminders track
  | "website_check.mark"
  // /health — 規格表健檢: scheduled jobs and sheet problems, plus a
  // read-only 立即檢查 of one line's sheet
  | "health.view"
  // Settings → 規格寫法與必填: the style rules and required specs the
  // health check applies to the sheets
  | "spec_checks.edit";

const PERMISSIONS: Record<Permission, Role[]> = {
  // Everyone can view product / dashboard / preview
  "product.view": ["admin", "editor", "pm", "viewer"],
  "product.edit": ["admin", "editor"],
  "product.upload_image": ["admin", "editor"],

  "sync.run": ["admin", "editor"],

  "translation.edit": ["admin", "editor"],

  "pdf.generate": ["admin", "editor"],

  "review.approve": ["admin", "pm"],
  "review.self_approve": ["admin", "editor"],

  // Company AI spend. Admin-only for the same reason API keys are —
  // it's account-level financial data, not content.
  "billing.view": ["admin"],

  // Workspace analytics shows the questions people typed into Ask, so it is
  // admin-only like the rest of the account-level data.
  "analytics.view": ["admin"],

  // Editor gets settings access for Glossary + Typography. Personas and
  // API Keys remain admin-only because they're cross-cutting config.
  //
  // PM is in for the glossary specifically. Reviewers are the people who
  // disagree with a term choice, and routing every wording change through
  // an engineer is what stops them raising it at all. The glossary only
  // shapes translation suggestions, so it's a safe thing to hand over —
  // typography is not, and stays with admin/editor.
  "settings.view": ["admin", "editor", "pm"],
  "settings.edit_typography": ["admin", "editor"],
  "settings.edit_glossary": ["admin", "editor", "pm"],
  "settings.edit_personas": ["admin"],
  "settings.edit_api_keys": ["admin"],
  "settings.manage_api_access": ["admin"],

  "users.view": ["admin"],
  "users.invite": ["admin"],
  "users.update_role": ["admin"],
  "users.remove": ["admin"],

  // PM is excluded from Ask intentionally — they're a pure review role.
  "ask.use": ["admin", "editor", "viewer"],
  "knowledge.view": ["admin", "editor"],
  "knowledge.edit": ["admin", "editor"],

  // Battlecard is internal competitive intel. PM gets edit here (unlike most
  // content perms) because curating/confirming competitor specs IS a PM job.
  // viewer (sales/field) excluded for now — easy to widen later.
  "battlecard.view": ["admin", "editor", "pm"],
  "battlecard.edit": ["admin", "editor", "pm"],

  // Project Datasheet Builder. Narrower than battlecard on purpose: every project
  // datasheet is a one-off shaped by one conversation with one customer, so
  // it's authored by whoever is having that conversation (MKT) rather than
  // reviewed into existence. PM is out because there is no review workflow to
  // be part of, and viewer (sales/field) is out because a half-finished tender
  // draft that looks like a datasheet is exactly the file you don't want
  // circulating — the finished PDF is what gets handed over.
  "project_datasheet.view": ["admin", "editor"],
  "project_datasheet.edit": ["admin", "editor"],

  // Website datasheet check. Staging drafts and not-yet-pushed files are
  // internal, and the people who act on the result (MKT) are admin/editor.
  // The person who pushes staging to production doesn't use SpecHub at all —
  // they get a Telegram digest instead, so there is no reason to widen this.
  // 規格表健檢. Everyone: the people who fix what it lists are the PMs who
  // own the sheets, and not all of them are on the Telegram group the sync
  // report goes to. Its 立即檢查 reads one line's sheet and updates the
  // warning list, nothing else, and is rate-limited per user.
  "health.view": ["admin", "editor", "pm", "viewer"],
  // The rules the health check applies. PMs own the sheets and editors (MKT)
  // own the wording, so both can change them — same people as the glossary.
  "spec_checks.edit": ["admin", "editor", "pm"],
  "website_check.view": ["admin", "editor"],
  // Marking says "this PDF may go on the sites" — the call of whoever makes
  // and uploads the PDFs (MKT), same people who can see the check.
  "website_check.mark": ["admin", "editor"],
};

/** Check if a role can perform an action. */
export function can(role: Role | null | undefined, permission: Permission): boolean {
  if (!role) return false;
  return PERMISSIONS[permission].includes(role);
}

/** Throw if role can't perform action — for server-side guards. */
export function assertCan(role: Role | null | undefined, permission: Permission): void {
  if (!can(role, permission)) {
    throw new Error(
      `Forbidden: role=${role ?? "anonymous"} cannot perform ${permission}`
    );
  }
}

/** Type guard. */
export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}
