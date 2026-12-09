-- Rules the health check applies to what the sheets say, beyond "will it print".
--
-- 00064 stores two kinds of sheet mistake that make a datasheet print wrong.
-- This adds what a PM or editor decides is wrong, kept as data so they can
-- change it in Settings without a deploy:
--
--   spec_style_rules  a wrong spelling and its fix ("Filitering" → "Filtering",
--                     "ºC" → "°C"). A finding is a suggestion: it does not
--                     count on the navbar badge.
--   required_specs    a category (or one row in it) every model on a line must
--                     have — "every Switch has Compliance". A missing one must
--                     be fixed. Rows start disabled: the Switch rows below are
--                     switched on once TPM has filled the sheets in, so 28
--                     models do not light up on day one.
--
-- and two more warning kinds sync finds on its own:
--
--   hidden_column / hidden_row  a column or row hidden in Detail Specs or the
--                     overview tab. Sync reads hidden cells like any other, so
--                     they print — but the person checking the sheet cannot
--                     see them (ECW200 was half-written and hidden, and still
--                     published).
--
-- Both tables: service role only, behind the app's login gate, like 00064.
-- Safe to run twice (if not exists / on conflict do nothing / drop … if exists).

create table if not exists public.spec_style_rules (
  id          bigint generated always as identity primary key,
  -- The text that is wrong, and what it should be.
  pattern     text not null check (length(btrim(pattern)) > 0),
  replacement text not null,
  -- 'text': case-sensitive, anywhere (symbols: º, "° C").
  -- 'word': case-insensitive, whole word only (typos: Filitering).
  match_mode  text not null default 'word' check (match_mode in ('text', 'word')),
  note        text,
  enabled     boolean not null default true,
  updated_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (pattern, match_mode)
);

create table if not exists public.required_specs (
  id              bigint generated always as identity primary key,
  product_line_id uuid not null references public.product_lines(id) on delete cascade,
  category        text not null check (length(btrim(category)) > 0),
  -- null: the category itself must exist, with any rows in it.
  label           text,
  enabled         boolean not null default false,
  note            text,
  updated_by      text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique nulls not distinct (product_line_id, category, label)
);

alter table public.sync_warnings drop constraint if exists sync_warnings_kind_check;
alter table public.sync_warnings add constraint sync_warnings_kind_check
  check (kind in ('duplicate_section', 'unlabeled_row', 'hidden_column', 'hidden_row', 'missing_required', 'style'));

comment on table public.spec_style_rules is
  'Wrong spellings the health check flags as suggestions. Edited in Settings by admin/editor/pm.';
comment on table public.required_specs is
  'Spec categories/rows a product line must have. Disabled rows are kept but not checked.';

alter table public.spec_style_rules enable row level security;
alter table public.required_specs enable row level security;
revoke all on table public.spec_style_rules from anon, authenticated;
revoke all on table public.required_specs from anon, authenticated;
grant all on table public.spec_style_rules to service_role;
grant all on table public.required_specs to service_role;

-- The first rules, each checked against the live sheets on 2026-12-10.
insert into public.spec_style_rules (pattern, replacement, match_mode, note) values
  ('º',           '°',          'text', 'º 是西文序數符號，不是度數符號；兩個看起來幾乎一樣，PDF 上粗細高度不同'),
  ('Fº',          '°F',         'text', '符號和 F 的順序顛倒'),
  ('° C',         '°C',         'text', '度數符號和 C 之間不留空格'),
  ('Filitering',  'Filtering',  'word', null),
  ('Intergrated', 'Integrated', 'word', null),
  ('Hisotry',     'History',    'word', null),
  ('Rackmout',    'Rackmount',  'word', null),
  ('Stardard',    'Standard',   'word', null),
  ('Complaint',   'Compliant',  'word', 'Compliant with IEEE …（符合），不是 complaint（抱怨）'),
  ('wire-less',   'wireless',   'word', null)
on conflict (pattern, match_mode) do nothing;

-- TPM: every Switch has a Compliance section. Off until the sheets have one.
insert into public.required_specs (product_line_id, category, label, enabled, note)
select id, 'Compliance', null, false, 'TPM 需求：Switch 都要有 Compliance。等 TPM 補完資料再打開'
from public.product_lines where name in ('Cloud Switch', 'Cloud L3 Switch')
on conflict (product_line_id, category, label) do nothing;
