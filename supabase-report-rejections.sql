-- MilkSec · 举报驳回时间（在 Supabase SQL Editor 执行一次即可）
-- 用于“近期驳回”：仅展示近 3 天内被驳回的举报。
alter table public.reports add column if not exists rejected_at timestamptz;

-- 已有驳回记录没有时间戳时，先用创建时间回填。
update public.reports
   set rejected_at = created_at
 where status = 3
   and rejected_at is null;

create index if not exists reports_rejected_at_idx
  on public.reports (rejected_at desc)
  where status = 3;
