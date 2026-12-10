-- Sheet layout checks: the health page now says when a sheet is no longer in
-- the shape sync reads.
--
-- On 2026-11-10 a PM inserted a "Display" column before column A of Cloud
-- AI-NVS's Detail Specs. "Model #" moved to column B, sync found no models,
-- and reported success: the line's three products have not changed since.
-- Nothing said so. These kinds make it say so:
--
--   kind 'layout'           a tab or header row sync relies on is missing or
--                           moved; or the line read far fewer models than it
--                           has live. Stored against product_name '@<line>'
--                           (one per line; '@' never matches a model number).
--                           key: 'detail:model-row', 'overview:tab', 'count'…
--   kind 'duplicate_model'  a model in two columns of one tab.
--                           key: 'detail' or 'overview'
--   kind 'not_in_overview'  a Detail Specs model the overview tab doesn't
--                           list, so sync skips it. Often on purpose (not
--                           launched yet): a suggestion, not counted.
--                           key: 'overview'
--
-- Only the check constraint changes. Idempotent.

alter table public.sync_warnings drop constraint if exists sync_warnings_kind_check;
alter table public.sync_warnings add constraint sync_warnings_kind_check check (
  kind in (
    'duplicate_section', 'unlabeled_row', 'hidden_column', 'hidden_row',
    'missing_required', 'style',
    'layout', 'duplicate_model', 'not_in_overview'
  )
);
