-- Nexum Migration 0002: UCAM Laurea Guide & Canvas LMS Integration
-- Purely additive on nexum_* tables; zero impact on habtrack tables.

alter table public.nexum_subjects
  add column if not exists laurea_code text,
  add column if not exists canvas_course_id text,
  add column if not exists calendar_ics_url text,
  add column if not exists guide_imported_at timestamptz;

alter table public.nexum_topics
  add column if not exists canvas_module_id text;

create index if not exists idx_nexum_subjects_laurea_code
  on public.nexum_subjects(user_id, laurea_code)
  where laurea_code is not null;

create index if not exists idx_nexum_subjects_canvas_course_id
  on public.nexum_subjects(user_id, canvas_course_id)
  where canvas_course_id is not null;

-- Tabla privada por usuario para guardar el token de 30 días de Canvas y el feed .ics
-- Solo accesible por el propio usuario autenticado vía RLS ((select auth.uid()) = user_id).
create table if not exists public.nexum_canvas_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  canvas_base_url text not null default 'https://canvas.ucam.edu',
  canvas_token text,
  canvas_token_expires_at date,
  calendar_ics_url text,
  updated_at timestamptz not null default now()
);

create trigger trg_nexum_canvas_credentials_updated_at
  before insert or update on public.nexum_canvas_credentials
  for each row execute function public.nexum_set_updated_at();

alter table public.nexum_canvas_credentials enable row level security;

create policy "nexum_canvas_credentials_select_own"
  on public.nexum_canvas_credentials for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "nexum_canvas_credentials_insert_own"
  on public.nexum_canvas_credentials for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "nexum_canvas_credentials_update_own"
  on public.nexum_canvas_credentials for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "nexum_canvas_credentials_delete_own"
  on public.nexum_canvas_credentials for delete to authenticated
  using ((select auth.uid()) = user_id);
