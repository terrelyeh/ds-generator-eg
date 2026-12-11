-- Two more ways for a spec_style_rules row to match (00065 had 'text' and 'word').
--
--   word_case  a whole word, exact case. 'word' ignores case, which is right
--              for typos but wrong when only the case is the mistake:
--              "Ibs" (capital I) must not flag "lbs", "IPSec" must not flag
--              "IPsec".
--   pattern    a regular expression (JavaScript, case-sensitive), for format
--              rules a list of misspellings cannot cover: "120mm" should be
--              "120 mm" for every number. `replacement` then holds the
--              instruction ("數字和 mm 之間空一格"), and the health check
--              quotes the text it matched. The Settings API refuses a pattern
--              that does not compile or that matches an empty string.
--
-- No rows are added here: format rules wait for the PMs to sign off the
-- style guide. Safe to run twice.

alter table public.spec_style_rules drop constraint if exists spec_style_rules_match_mode_check;
alter table public.spec_style_rules add constraint spec_style_rules_match_mode_check
  check (match_mode in ('text', 'word', 'word_case', 'pattern'));
