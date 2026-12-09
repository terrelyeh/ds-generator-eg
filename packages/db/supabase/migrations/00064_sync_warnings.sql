-- Sheet problems sync noticed, kept until the sheet no longer has them.
--
-- Since #129 / #135 sync reports two kinds of sheet mistake — a spec section
-- printed twice, and a value in a row whose column A is empty — but only as a
-- Telegram message and a toast for whoever pressed Sync. Not everyone is on
-- Telegram, and a toast is gone in fifteen seconds, so a problem nobody acted
-- on that day simply stopped existing. The health page reads this table.
--
-- One row per (model, kind, key) — the same problem seen again updates its
-- row rather than adding one:
--   kind 'duplicate_section'  key = the repeated category
--   kind 'unlabeled_row'      key = the 1-based sheet row number
--
-- Resolved, not deleted: when sync reads a model and the problem is gone,
-- resolved_at is stamped, so the page can show what was fixed recently. If
-- it comes back, the same row reopens (resolved_at null, first_seen_at reset).
--
-- Only rows for models sync actually READ are touched. Smart Sync skips an
-- unchanged sheet, and an unread sheet tells us nothing about whether a
-- problem was fixed — so a skipped line's warnings stay as they were.
--
-- Written by /api/sync and read by the health page, both through the service
-- role behind the app's login gate.

create table if not exists public.sync_warnings (
  id             bigint generated always as identity primary key,
  product_line   text not null,
  product_name   text not null,
  kind           text not null check (kind in ('duplicate_section', 'unlabeled_row')),
  key            text not null,
  -- The line a person reads, as sent to Telegram.
  message        text not null,
  first_seen_at  timestamptz not null default now(),
  last_seen_at   timestamptz not null default now(),
  resolved_at    timestamptz,
  unique (product_name, kind, key)
);

create index if not exists sync_warnings_open_idx
  on public.sync_warnings (product_line)
  where resolved_at is null;

comment on table public.sync_warnings is
  'Sheet problems found by sync (duplicate sections, unlabeled rows). Open while resolved_at is null.';

alter table public.sync_warnings enable row level security;
-- No policies: service_role bypasses RLS, everyone else gets nothing.
revoke all on table public.sync_warnings from anon, authenticated;
grant all on table public.sync_warnings to service_role;
