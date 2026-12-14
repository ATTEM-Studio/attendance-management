alter table public.attendance
  add column if not exists extra_reason_category text,
  add column if not exists extra_reason_detail text,
  add column if not exists extra_break_confirmed boolean not null default false,
  add column if not exists extra_review_status text,
  add column if not exists extra_review_note text,
  add column if not exists extra_reviewed_at timestamptz;

alter table public.attendance
  drop constraint if exists attendance_extra_reason_category_check,
  add constraint attendance_extra_reason_category_check
  check (
    extra_reason_category is null or
    extra_reason_category in ('substitute','baking','closing','event','urgent','other')
  );

alter table public.attendance
  drop constraint if exists attendance_extra_review_status_check,
  add constraint attendance_extra_review_status_check
  check (
    extra_review_status is null or
    extra_review_status in ('pending','approved','rejected','legacy')
  );

update public.attendance
set extra_review_status='legacy'
where session_type='extra'
  and extra_review_status is null;

create index if not exists attendance_extra_review_idx
  on public.attendance (extra_review_status, work_date desc)
  where session_type='extra';
