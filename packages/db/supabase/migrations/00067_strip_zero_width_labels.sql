-- Strip invisible zero-width characters from spec labels, and move the label
-- translations stored under them.
--
-- Cloud AP's Detail Specs label "LED Indicators" carries a U+200B (zero-width
-- space) on all 29 models. Sync copied it into spec_items.label, and the ja /
-- zh-TW label translations were saved under the same invisible key — so a PM
-- who deleted the character from the sheet would silently break both
-- translations. From this release sync strips these characters from column A
-- (stripZeroWidth in lib/google/sheets.ts); this migration brings the stored
-- data in line, so the next sync reads the same labels it already has (no
-- 29 "removed / added" change notices) and the translations keep matching.
--
-- Characters: U+200B zero-width space, U+200C non-joiner, U+200D joiner,
-- U+2060 word joiner, U+FEFF byte-order mark. Values are not touched: they
-- are only printed, never matched.
--
-- Production on 2026-12-10: 29 spec_items labels, 2 spec_label_translations
-- keys (Cloud AP ja, zh-TW), nothing in categories, values, comparisons or the
-- glossary. Idempotent: a second run finds nothing to change.

-- A translation moves to the clean key only when that key is free. Both
-- copies existing would mean two translations for one label; that is left
-- as it is for a person to choose (none exist today).
update public.spec_label_translations t
set original_label = regexp_replace(t.original_label, E'[​‌‍⁠﻿]', '', 'g')
where t.original_label ~ E'[​‌‍⁠﻿]'
  and not exists (
    select 1
    from public.spec_label_translations c
    where c.product_line_id = t.product_line_id
      and c.locale = t.locale
      and c.label_type = t.label_type
      and c.original_label = regexp_replace(t.original_label, E'[​‌‍⁠﻿]', '', 'g')
  );

update public.spec_items
set label = regexp_replace(label, E'[​‌‍⁠﻿]', '', 'g')
where label ~ E'[​‌‍⁠﻿]';

update public.spec_sections
set category = regexp_replace(category, E'[​‌‍⁠﻿]', '', 'g')
where category ~ E'[​‌‍⁠﻿]';
