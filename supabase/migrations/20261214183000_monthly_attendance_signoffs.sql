create table if not exists public.monthly_employee_signoffs (
  month_key text not null check (month_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  employee_id uuid not null references public.employees(id) on delete cascade,
  signature_data_url text not null,
  review_status text not null check (review_status in ('no_changes','corrected')),
  review_note text,
  snapshot_hash text not null,
  signed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (month_key, employee_id)
);

create table if not exists public.monthly_admin_signoffs (
  month_key text primary key check (month_key ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  signature_data_url text not null,
  snapshot_hash text not null,
  signed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.monthly_employee_signoffs enable row level security;
alter table public.monthly_admin_signoffs enable row level security;

revoke all on table public.monthly_employee_signoffs from anon, authenticated;
revoke all on table public.monthly_admin_signoffs from anon, authenticated;
grant select, insert, update, delete on table public.monthly_employee_signoffs to service_role;
grant select, insert, update, delete on table public.monthly_admin_signoffs to service_role;

create index if not exists monthly_employee_signoffs_employee_idx
  on public.monthly_employee_signoffs(employee_id, month_key desc);
