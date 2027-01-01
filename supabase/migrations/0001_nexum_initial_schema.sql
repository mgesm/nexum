-- Nexum Initial Schema (Isolated nexum_* tables inside shared Supabase project)
-- Security guarantees:
-- 1. Strict RLS on every table restricted to (select auth.uid()) = user_id
-- 2. Fixed search_path on trigger function
-- 3. gemini_api_key is NEVER stored in Supabase (local IndexedDB only)

create or replace function public.nexum_set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.nexum_subjects (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  code text,
  type text not null check (type in ('quantitative', 'theoretical')),
  color text not null default '#3B82F6',
  exam_date date not null,
  exam_weight_percent numeric(5,2) not null default 60 check (exam_weight_percent >= 0 and exam_weight_percent <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index idx_nexum_subjects_user_updated
  on public.nexum_subjects(user_id, updated_at);

create trigger trg_nexum_subjects_updated_at
  before insert or update on public.nexum_subjects
  for each row execute function public.nexum_set_updated_at();

alter table public.nexum_subjects enable row level security;

create policy "nexum_subjects_select_own"
  on public.nexum_subjects for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "nexum_subjects_insert_own"
  on public.nexum_subjects for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "nexum_subjects_update_own"
  on public.nexum_subjects for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "nexum_subjects_delete_own"
  on public.nexum_subjects for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.nexum_topics (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.nexum_subjects(id) on delete cascade,
  order_index integer not null default 0,
  title text not null,
  status text not null default 'not_started' check (status in ('not_started', 'reading', 'reviewing', 'mastered')),
  last_reviewed_at timestamptz,
  summary_markdown text not null default '',
  key_formulas jsonb not null default '[]'::jsonb,
  sub_tasks jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index idx_nexum_topics_user_updated
  on public.nexum_topics(user_id, updated_at);
create index idx_nexum_topics_subject_id
  on public.nexum_topics(subject_id);

create trigger trg_nexum_topics_updated_at
  before insert or update on public.nexum_topics
  for each row execute function public.nexum_set_updated_at();

alter table public.nexum_topics enable row level security;

create policy "nexum_topics_select_own"
  on public.nexum_topics for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "nexum_topics_insert_own"
  on public.nexum_topics for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "nexum_topics_update_own"
  on public.nexum_topics for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "nexum_topics_delete_own"
  on public.nexum_topics for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.nexum_flashcards (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.nexum_subjects(id) on delete cascade,
  topic_id uuid not null references public.nexum_topics(id) on delete cascade,
  front text not null,
  back text not null,
  ease_factor numeric(5,2) not null default 2.5,
  interval_days integer not null default 0,
  repetitions integer not null default 0,
  next_review_date date not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index idx_nexum_flashcards_user_updated
  on public.nexum_flashcards(user_id, updated_at);
create index idx_nexum_flashcards_subject_id
  on public.nexum_flashcards(subject_id);
create index idx_nexum_flashcards_topic_id
  on public.nexum_flashcards(topic_id);

create trigger trg_nexum_flashcards_updated_at
  before insert or update on public.nexum_flashcards
  for each row execute function public.nexum_set_updated_at();

alter table public.nexum_flashcards enable row level security;

create policy "nexum_flashcards_select_own"
  on public.nexum_flashcards for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "nexum_flashcards_insert_own"
  on public.nexum_flashcards for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "nexum_flashcards_update_own"
  on public.nexum_flashcards for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "nexum_flashcards_delete_own"
  on public.nexum_flashcards for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.nexum_study_sessions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references public.nexum_subjects(id) on delete cascade,
  topic_id uuid references public.nexum_topics(id) on delete set null,
  duration_minutes integer not null check (duration_minutes >= 0),
  mode text not null check (mode in ('pomodoro_25', 'block_50', 'stopwatch')),
  started_at timestamptz not null,
  completed_at timestamptz not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index idx_nexum_study_sessions_user_updated
  on public.nexum_study_sessions(user_id, updated_at);
create index idx_nexum_study_sessions_subject_id
  on public.nexum_study_sessions(subject_id);
create index idx_nexum_study_sessions_topic_id
  on public.nexum_study_sessions(topic_id);

create trigger trg_nexum_study_sessions_updated_at
  before insert or update on public.nexum_study_sessions
  for each row execute function public.nexum_set_updated_at();

alter table public.nexum_study_sessions enable row level security;

create policy "nexum_study_sessions_select_own"
  on public.nexum_study_sessions for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "nexum_study_sessions_insert_own"
  on public.nexum_study_sessions for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "nexum_study_sessions_update_own"
  on public.nexum_study_sessions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "nexum_study_sessions_delete_own"
  on public.nexum_study_sessions for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.nexum_user_config (
  user_id uuid primary key references auth.users(id) on delete cascade,
  gemini_model text not null default 'gemini-2.5-flash',
  pomodoro_work_min integer not null default 50 check (pomodoro_work_min > 0),
  pomodoro_break_min integer not null default 10 check (pomodoro_break_min >= 0),
  daily_goal_minutes integer not null default 180 check (daily_goal_minutes > 0),
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  updated_at timestamptz not null default now()
);

create trigger trg_nexum_user_config_updated_at
  before insert or update on public.nexum_user_config
  for each row execute function public.nexum_set_updated_at();

alter table public.nexum_user_config enable row level security;

create policy "nexum_user_config_select_own"
  on public.nexum_user_config for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "nexum_user_config_insert_own"
  on public.nexum_user_config for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "nexum_user_config_update_own"
  on public.nexum_user_config for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "nexum_user_config_delete_own"
  on public.nexum_user_config for delete to authenticated
  using ((select auth.uid()) = user_id);

alter publication supabase_realtime add table
  public.nexum_subjects,
  public.nexum_topics,
  public.nexum_flashcards,
  public.nexum_study_sessions,
  public.nexum_user_config;
