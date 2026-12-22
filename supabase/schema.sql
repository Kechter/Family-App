-- =============================================================================
-- Family-App Supabase Database Schema
-- Idempotent, Security-Hardened Schema for Profiles, Wichteln & Family Events
-- Project: yoenyfrwlilcbhklfucr
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Table: public.profiles
-- User profiles linked directly to Supabase auth.users
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  username text not null,
  role text not null default 'member' check (role in ('admin', 'member')),
  birthday date,
  avatar_color text default '#9E2A2B',
  wishlist text default '',
  updated_at timestamptz default now()
);

-- -----------------------------------------------------------------------------
-- 2. Auth Triggers: Auto-Confirm & New User Registration
-- Security hardened: search_path = '' and NEVER trusts client-supplied role metadata.
-- The very first user inserted into public.profiles automatically becomes 'admin';
-- all subsequent users become 'member'.
-- -----------------------------------------------------------------------------
create or replace function public.auto_confirm_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.email_confirmed_at := coalesce(new.email_confirmed_at, now());
  return new;
end;
$$;

revoke all on function public.auto_confirm_user() from public, anon, authenticated;

drop trigger if exists before_auth_user_created on auth.users;
create trigger before_auth_user_created
  before insert on auth.users
  for each row execute function public.auto_confirm_user();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_role text;
begin
  if not exists (select 1 from public.profiles) then
    assigned_role := 'admin';
  else
    assigned_role := 'member';
  end if;

  insert into public.profiles (id, email, username, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data->>'username'), ''), split_part(new.email, '@', 1)),
    assigned_role
  )
  on conflict (id) do update set
    email = excluded.email,
    username = coalesce(nullif(public.profiles.username, ''), excluded.username);

  insert into public.wichtel_participants (round_id, user_id)
  select r.id, new.id
  from public.wichtel_rounds r
  where r.status = 'open'
  on conflict (round_id, user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 3. Table: public.wichtel_rounds
-- Annual Secret Santa (Wichteln) rounds with budget, dates, colors & exclusions
-- -----------------------------------------------------------------------------
create table if not exists public.wichtel_rounds (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  year int not null,
  budget text default '',
  event_date date,
  status text not null default 'open' check (status in ('open', 'drawn', 'archived')),
  colors jsonb not null default '[]'::jsonb,
  exclusions jsonb not null default '[]'::jsonb,
  created_at timestamptz default now()
);

-- -----------------------------------------------------------------------------
-- 4. Table: public.wichtel_participants
-- Participants in a Wichtel round, including wishlist and secret partner draw
-- -----------------------------------------------------------------------------
create table if not exists public.wichtel_participants (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.wichtel_rounds(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  wishlist_note text default '',
  assigned_partner_id uuid references public.profiles(id) on delete set null,
  assigned_color_name text,
  assigned_color_hex text,
  revealed boolean not null default false,
  unique(round_id, user_id)
);

-- -----------------------------------------------------------------------------
-- 5. Table: public.family_events
-- Shared family calendar events with RSVP attendance
-- -----------------------------------------------------------------------------
create table if not exists public.family_events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text default '',
  event_date date not null,
  event_time text default '',
  location text default '',
  category text not null default 'gathering' check (category in ('christmas', 'birthday', 'gathering', 'vacation', 'other')),
  created_by uuid references public.profiles(id) on delete set null,
  attendees jsonb not null default '{}'::jsonb,
  created_at timestamptz default now()
);

-- -----------------------------------------------------------------------------
-- 6. Foreign-Key & Query Performance Indexes
-- -----------------------------------------------------------------------------
create index if not exists idx_wichtel_participants_round_id
  on public.wichtel_participants(round_id);

create index if not exists idx_wichtel_participants_user_id
  on public.wichtel_participants(user_id);

create index if not exists idx_wichtel_participants_partner_id
  on public.wichtel_participants(assigned_partner_id);

create index if not exists idx_family_events_created_by
  on public.family_events(created_by);

create index if not exists idx_family_events_event_date
  on public.family_events(event_date);

-- -----------------------------------------------------------------------------
-- 7. Grants & Row Level Security (RLS)
-- -----------------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.wichtel_rounds to authenticated;
grant select, insert, update, delete on public.wichtel_participants to authenticated;
grant select, insert, update, delete on public.family_events to authenticated;

alter table public.profiles enable row level security;
alter table public.wichtel_rounds enable row level security;
alter table public.wichtel_participants enable row level security;
alter table public.family_events enable row level security;

-- Policies for public.profiles
drop policy if exists "Authenticated users can select profiles" on public.profiles;
create policy "Authenticated users can select profiles"
  on public.profiles for select to authenticated
  using ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can insert profiles" on public.profiles;
create policy "Authenticated users can insert profiles"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id and role = 'member');

drop policy if exists "Authenticated users can update profiles" on public.profiles;
create policy "Authenticated users can update profiles"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function public.prevent_profile_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role is distinct from old.role and (select auth.uid()) is not null then
    new.role := old.role;
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_profile_role_escalation() from public, anon, authenticated;

drop trigger if exists before_profile_role_update on public.profiles;
create trigger before_profile_role_update
  before update on public.profiles
  for each row execute function public.prevent_profile_role_escalation();

-- Policies for public.wichtel_rounds
drop policy if exists "Authenticated users can select wichtel_rounds" on public.wichtel_rounds;
create policy "Authenticated users can select wichtel_rounds"
  on public.wichtel_rounds for select to authenticated
  using ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can insert wichtel_rounds" on public.wichtel_rounds;
drop policy if exists "Admins can insert wichtel_rounds" on public.wichtel_rounds;
create policy "Admins can insert wichtel_rounds"
  on public.wichtel_rounds for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Authenticated users can update wichtel_rounds" on public.wichtel_rounds;
drop policy if exists "Admins can update wichtel_rounds" on public.wichtel_rounds;
create policy "Admins can update wichtel_rounds"
  on public.wichtel_rounds for update to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Authenticated users can delete wichtel_rounds" on public.wichtel_rounds;
drop policy if exists "Admins can delete wichtel_rounds" on public.wichtel_rounds;
create policy "Admins can delete wichtel_rounds"
  on public.wichtel_rounds for delete to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- Policies for public.wichtel_participants
drop policy if exists "Authenticated users can select wichtel_participants" on public.wichtel_participants;
drop policy if exists "Users can select own wichtel_participant or admin" on public.wichtel_participants;
create policy "Users can select own wichtel_participant or admin"
  on public.wichtel_participants for select to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Authenticated users can insert wichtel_participants" on public.wichtel_participants;
drop policy if exists "Admins can insert wichtel_participants" on public.wichtel_participants;
create policy "Admins can insert wichtel_participants"
  on public.wichtel_participants for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Authenticated users can update wichtel_participants" on public.wichtel_participants;
drop policy if exists "Users can update own wichtel_participant or admin" on public.wichtel_participants;
create policy "Users can update own wichtel_participant or admin"
  on public.wichtel_participants for update to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "Authenticated users can delete wichtel_participants" on public.wichtel_participants;
drop policy if exists "Admins can delete wichtel_participants" on public.wichtel_participants;
create policy "Admins can delete wichtel_participants"
  on public.wichtel_participants for delete to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- Prevent non-admins from tampering with secret draw columns on their own row
create or replace function public.prevent_wichtel_assignment_tampering()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_is_admin boolean;
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  ) into caller_is_admin;

  if not caller_is_admin then
    new.round_id := old.round_id;
    new.user_id := old.user_id;
    new.assigned_partner_id := old.assigned_partner_id;
    new.assigned_color_name := old.assigned_color_name;
    new.assigned_color_hex := old.assigned_color_hex;
  end if;

  return new;
end;
$$;

revoke all on function public.prevent_wichtel_assignment_tampering() from public, anon, authenticated;

drop trigger if exists before_wichtel_participant_update on public.wichtel_participants;
create trigger before_wichtel_participant_update
  before update on public.wichtel_participants
  for each row execute function public.prevent_wichtel_assignment_tampering();

-- Safe participant summary RPC (never exposes assigned_partner_id or assigned_color_*)
create or replace function public.get_wichtel_participants_summary(p_round_id uuid)
returns table (
  id uuid,
  round_id uuid,
  user_id uuid,
  wishlist_note text,
  revealed boolean
)
language sql
security definer
set search_path = ''
as $$
  select wp.id, wp.round_id, wp.user_id, wp.wishlist_note, wp.revealed
  from public.wichtel_participants wp
  where wp.round_id = p_round_id
    and (select auth.uid()) is not null;
$$;

revoke all on function public.get_wichtel_participants_summary(uuid) from public, anon;
grant execute on function public.get_wichtel_participants_summary(uuid) to authenticated;

-- Policies for public.family_events
drop policy if exists "Authenticated users can select family_events" on public.family_events;
create policy "Authenticated users can select family_events"
  on public.family_events for select to authenticated
  using ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can insert family_events" on public.family_events;
create policy "Authenticated users can insert family_events"
  on public.family_events for insert to authenticated
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can update family_events" on public.family_events;
create policy "Authenticated users can update family_events"
  on public.family_events for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can delete family_events" on public.family_events;
create policy "Authenticated users can delete family_events"
  on public.family_events for delete to authenticated
  using ((select auth.uid()) is not null);

-- -----------------------------------------------------------------------------
-- 8. Initial Seed Data (only inserted when tables are empty)
-- -----------------------------------------------------------------------------
insert into public.wichtel_rounds (title, year, budget, event_date, status, colors, exclusions)
select
  'Weihnachten 2026',
  2026,
  '',
  '2026-12-24',
  'open',
  '[
    {"name":"Rot","hex":"#dc2626"},
    {"name":"Blau","hex":"#2563eb"},
    {"name":"Grün","hex":"#16a34a"},
    {"name":"Gelb","hex":"#eab308"},
    {"name":"Orange","hex":"#ea580c"},
    {"name":"Lila","hex":"#9333ea"},
    {"name":"Rosa","hex":"#ec4899"},
    {"name":"Türkis","hex":"#0d9488"},
    {"name":"Braun","hex":"#92400e"},
    {"name":"Schwarz","hex":"#18181b"},
    {"name":"Weiß","hex":"#f8fafc"},
    {"name":"Grau","hex":"#64748b"}
  ]'::jsonb,
  '[]'::jsonb
where not exists (select 1 from public.wichtel_rounds);

insert into public.family_events (title, description, event_date, event_time, location, category, attendees)
select * from (
  values
    ('Adventskaffee & Plätzchenbacken', 'Gemeinsames Plätzchenbacken und erster Glühwein in der Küche.', date '2026-11-29', '15:00', 'Zuhause', 'christmas', '{}'::jsonb),
    ('Nikolaus-Spaziergang', 'Kleiner Winterspaziergang mit heißem Kakao danach.', date '2026-12-06', '14:30', 'Stadtwald', 'gathering', '{}'::jsonb),
    ('Heiligabend & Großes Wichteln', 'Bescherung, gemeinsames Essen und Auflösung der Wichtel-Farben!', date '2026-12-24', '18:00', 'Bei der Familie', 'christmas', '{}'::jsonb)
) as seed(title, description, event_date, event_time, location, category, attendees)
where not exists (select 1 from public.family_events);

-- =============================================================================
-- 9. FlashNotes (Admin-Only Study & Outliner Module)
-- Prefixed tables fn_* locked to authenticated admins via RLS
-- =============================================================================

create or replace function public.fn_set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.fn_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  icon text not null default '📘',
  color text not null default '#6366f1',
  exam_date date,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_fn_documents_user_sort
  on public.fn_documents (user_id, sort_order);

drop trigger if exists trg_fn_documents_updated_at on public.fn_documents;
create trigger trg_fn_documents_updated_at
  before update on public.fn_documents
  for each row execute function public.fn_set_updated_at();

create table if not exists public.fn_nodes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.fn_documents(id) on delete cascade,
  parent_id uuid references public.fn_nodes(id) on delete cascade,
  sort_order integer not null default 0,
  content text not null default '',
  is_collapsed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_fn_nodes_doc_parent_sort
  on public.fn_nodes (document_id, parent_id, sort_order);

create index if not exists idx_fn_nodes_user
  on public.fn_nodes (user_id);

create index if not exists idx_fn_nodes_parent
  on public.fn_nodes (parent_id);

drop trigger if exists trg_fn_nodes_updated_at on public.fn_nodes;
create trigger trg_fn_nodes_updated_at
  before update on public.fn_nodes
  for each row execute function public.fn_set_updated_at();

create table if not exists public.fn_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.fn_documents(id) on delete cascade,
  node_id uuid not null references public.fn_nodes(id) on delete cascade,
  card_key text not null,
  due_at timestamptz not null default now(),
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  elapsed_days integer not null default 0,
  scheduled_days integer not null default 0,
  learning_steps integer not null default 0,
  reps integer not null default 0,
  lapses integer not null default 0,
  state smallint not null default 0,
  last_review timestamptz,
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (node_id, card_key)
);

create index if not exists idx_fn_cards_user_doc_due
  on public.fn_cards (user_id, document_id, due_at);

create index if not exists idx_fn_cards_node
  on public.fn_cards (node_id);

create index if not exists idx_fn_cards_document
  on public.fn_cards (document_id);

drop trigger if exists trg_fn_cards_updated_at on public.fn_cards;
create trigger trg_fn_cards_updated_at
  before update on public.fn_cards
  for each row execute function public.fn_set_updated_at();

create table if not exists public.fn_review_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id uuid not null references public.fn_cards(id) on delete cascade,
  rating smallint not null check (rating between 1 and 4),
  study_mode text not null default 'due_ordered',
  state_before smallint not null default 0,
  scheduled_days integer not null default 0,
  elapsed_days integer not null default 0,
  reviewed_at timestamptz not null default now()
);

create index if not exists idx_fn_review_logs_user_reviewed
  on public.fn_review_logs (user_id, reviewed_at desc);

create index if not exists idx_fn_review_logs_card
  on public.fn_review_logs (card_id);

create table if not exists public.fn_user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  request_retention double precision not null default 0.9,
  maximum_interval integer not null default 365,
  enable_fuzz boolean not null default true,
  theme text not null default 'dark',
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_fn_user_settings_updated_at on public.fn_user_settings;
create trigger trg_fn_user_settings_updated_at
  before update on public.fn_user_settings
  for each row execute function public.fn_set_updated_at();

grant select, insert, update, delete on public.fn_documents to authenticated;
grant select, insert, update, delete on public.fn_nodes to authenticated;
grant select, insert, update, delete on public.fn_cards to authenticated;
grant select, insert, update, delete on public.fn_review_logs to authenticated;
grant select, insert, update, delete on public.fn_user_settings to authenticated;

alter table public.fn_documents enable row level security;
alter table public.fn_nodes enable row level security;
alter table public.fn_cards enable row level security;
alter table public.fn_review_logs enable row level security;
alter table public.fn_user_settings enable row level security;

-- fn_documents policies
drop policy if exists "fn_documents_select_admin_own" on public.fn_documents;
create policy "fn_documents_select_admin_own" on public.fn_documents
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_documents_insert_admin_own" on public.fn_documents;
create policy "fn_documents_insert_admin_own" on public.fn_documents
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_documents_update_admin_own" on public.fn_documents;
create policy "fn_documents_update_admin_own" on public.fn_documents
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_documents_delete_admin_own" on public.fn_documents;
create policy "fn_documents_delete_admin_own" on public.fn_documents
  for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- fn_nodes policies
drop policy if exists "fn_nodes_select_admin_own" on public.fn_nodes;
create policy "fn_nodes_select_admin_own" on public.fn_nodes
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_nodes_insert_admin_own" on public.fn_nodes;
create policy "fn_nodes_insert_admin_own" on public.fn_nodes
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_nodes_update_admin_own" on public.fn_nodes;
create policy "fn_nodes_update_admin_own" on public.fn_nodes
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_nodes_delete_admin_own" on public.fn_nodes;
create policy "fn_nodes_delete_admin_own" on public.fn_nodes
  for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- fn_cards policies
drop policy if exists "fn_cards_select_admin_own" on public.fn_cards;
create policy "fn_cards_select_admin_own" on public.fn_cards
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_cards_insert_admin_own" on public.fn_cards;
create policy "fn_cards_insert_admin_own" on public.fn_cards
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_cards_update_admin_own" on public.fn_cards;
create policy "fn_cards_update_admin_own" on public.fn_cards
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_cards_delete_admin_own" on public.fn_cards;
create policy "fn_cards_delete_admin_own" on public.fn_cards
  for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- fn_review_logs policies
drop policy if exists "fn_review_logs_select_admin_own" on public.fn_review_logs;
create policy "fn_review_logs_select_admin_own" on public.fn_review_logs
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_review_logs_insert_admin_own" on public.fn_review_logs;
create policy "fn_review_logs_insert_admin_own" on public.fn_review_logs
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_review_logs_update_admin_own" on public.fn_review_logs;
create policy "fn_review_logs_update_admin_own" on public.fn_review_logs
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_review_logs_delete_admin_own" on public.fn_review_logs;
create policy "fn_review_logs_delete_admin_own" on public.fn_review_logs
  for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- fn_user_settings policies
drop policy if exists "fn_user_settings_select_admin_own" on public.fn_user_settings;
create policy "fn_user_settings_select_admin_own" on public.fn_user_settings
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_user_settings_insert_admin_own" on public.fn_user_settings;
create policy "fn_user_settings_insert_admin_own" on public.fn_user_settings
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_user_settings_update_admin_own" on public.fn_user_settings;
create policy "fn_user_settings_update_admin_own" on public.fn_user_settings
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_user_settings_delete_admin_own" on public.fn_user_settings;
create policy "fn_user_settings_delete_admin_own" on public.fn_user_settings
  for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- -----------------------------------------------------------------------------
-- 10. Table: public.gym_user_state
-- Admin-only Gym / VolleyForge training state (exercises, templates, sessions,
-- readiness, preferences) stored as JSONB for fast cross-device cloud sync.
-- -----------------------------------------------------------------------------
create table if not exists public.gym_user_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.gym_user_state enable row level security;

drop policy if exists "gym_user_state_select_admin_own" on public.gym_user_state;
create policy "gym_user_state_select_admin_own" on public.gym_user_state
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "gym_user_state_insert_admin_own" on public.gym_user_state;
create policy "gym_user_state_insert_admin_own" on public.gym_user_state
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "gym_user_state_update_admin_own" on public.gym_user_state;
create policy "gym_user_state_update_admin_own" on public.gym_user_state
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "gym_user_state_delete_admin_own" on public.gym_user_state;
create policy "gym_user_state_delete_admin_own" on public.gym_user_state
  for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- -----------------------------------------------------------------------------
-- 11. Table: public.gym_garmin_sync
-- Automated Garmin Connect telemetry (Body Battery, Training Readiness, Sleep,
-- HRV, recent activities) written by GitHub Action & read by admin Gym module.
-- -----------------------------------------------------------------------------
create table if not exists public.gym_garmin_sync (
  user_id uuid primary key references auth.users(id) on delete cascade,
  readiness_score int,
  body_battery int,
  body_battery_high int,
  body_battery_low int,
  sleep_score int,
  sleep_hours numeric(4,2),
  resting_hr int,
  hrv_status text,
  hrv_last_night int,
  recent_activities jsonb not null default '[]'::jsonb,
  synced_at timestamptz not null default now()
);

alter table public.gym_garmin_sync enable row level security;

drop policy if exists "gym_garmin_sync_select_admin_own" on public.gym_garmin_sync;
create policy "gym_garmin_sync_select_admin_own" on public.gym_garmin_sync
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "gym_garmin_sync_upsert_admin_own" on public.gym_garmin_sync;
create policy "gym_garmin_sync_upsert_admin_own" on public.gym_garmin_sync
  for all to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- -----------------------------------------------------------------------------
-- FlashNotes Code Dojo Cloud Sync State
-- -----------------------------------------------------------------------------
create table if not exists public.fn_coding_dojo_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

revoke all on public.fn_coding_dojo_state from public, anon;
grant select, insert, update, delete on public.fn_coding_dojo_state to authenticated;

alter table public.fn_coding_dojo_state enable row level security;

drop policy if exists "fn_coding_dojo_select_own" on public.fn_coding_dojo_state;
create policy "fn_coding_dojo_select_own"
  on public.fn_coding_dojo_state
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_coding_dojo_insert_own" on public.fn_coding_dojo_state;
create policy "fn_coding_dojo_insert_own"
  on public.fn_coding_dojo_state
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_coding_dojo_update_own" on public.fn_coding_dojo_state;
create policy "fn_coding_dojo_update_own"
  on public.fn_coding_dojo_state
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

drop policy if exists "fn_coding_dojo_delete_own" on public.fn_coding_dojo_state;
create policy "fn_coding_dojo_delete_own"
  on public.fn_coding_dojo_state
  for delete
  to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
  );

-- -----------------------------------------------------------------------------
-- 12. Shared Family Planning ("Essen & Einkauf")
-- Meal planning, shared shopping list, and organization tasks with Realtime
-- -----------------------------------------------------------------------------
create or replace function public.family_planning_set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.family_meal_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  course text not null default 'main' check (course in ('starter', 'salad', 'main', 'side', 'dessert', 'drinks', 'other')),
  day_label text not null default '',
  notes text not null default '',
  assigned_to uuid references public.profiles(id) on delete set null,
  status text not null default 'planned' check (status in ('idea', 'planned', 'ready')),
  votes jsonb not null default '[]'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_family_meal_items_updated_at on public.family_meal_items;
create trigger trg_family_meal_items_updated_at
  before update on public.family_meal_items
  for each row execute function public.family_planning_set_updated_at();

create index if not exists idx_family_meal_items_course_created
  on public.family_meal_items(course, created_at);

create index if not exists idx_family_meal_items_assigned_to
  on public.family_meal_items(assigned_to);

create index if not exists idx_family_meal_items_created_by
  on public.family_meal_items(created_by);

create table if not exists public.family_shopping_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  quantity text not null default '',
  category text not null default 'other' check (category in ('produce', 'meat_fish', 'dairy', 'bakery', 'drinks', 'pantry', 'decor', 'other')),
  notes text not null default '',
  assigned_to uuid references public.profiles(id) on delete set null,
  checked boolean not null default false,
  checked_by uuid references public.profiles(id) on delete set null,
  checked_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_family_shopping_items_checked_category
  on public.family_shopping_items(checked, category, created_at);

create index if not exists idx_family_shopping_items_assigned_to
  on public.family_shopping_items(assigned_to);

create index if not exists idx_family_shopping_items_checked_by
  on public.family_shopping_items(checked_by);

create index if not exists idx_family_shopping_items_created_by
  on public.family_shopping_items(created_by);

create table if not exists public.family_orga_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  notes text not null default '',
  day_label text not null default '',
  assigned_to uuid references public.profiles(id) on delete set null,
  done boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_family_orga_tasks_done_created
  on public.family_orga_tasks(done, created_at);

create index if not exists idx_family_orga_tasks_assigned_to
  on public.family_orga_tasks(assigned_to);

create index if not exists idx_family_orga_tasks_created_by
  on public.family_orga_tasks(created_by);

grant select, insert, update, delete on public.family_meal_items to authenticated;
grant select, insert, update, delete on public.family_shopping_items to authenticated;
grant select, insert, update, delete on public.family_orga_tasks to authenticated;

alter table public.family_meal_items enable row level security;
alter table public.family_shopping_items enable row level security;
alter table public.family_orga_tasks enable row level security;

-- Policies for public.family_meal_items
drop policy if exists "Authenticated users can select family_meal_items" on public.family_meal_items;
create policy "Authenticated users can select family_meal_items"
  on public.family_meal_items for select to authenticated
  using ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can insert family_meal_items" on public.family_meal_items;
create policy "Authenticated users can insert family_meal_items"
  on public.family_meal_items for insert to authenticated
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can update family_meal_items" on public.family_meal_items;
create policy "Authenticated users can update family_meal_items"
  on public.family_meal_items for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can delete family_meal_items" on public.family_meal_items;
create policy "Authenticated users can delete family_meal_items"
  on public.family_meal_items for delete to authenticated
  using ((select auth.uid()) is not null);

-- Policies for public.family_shopping_items
drop policy if exists "Authenticated users can select family_shopping_items" on public.family_shopping_items;
create policy "Authenticated users can select family_shopping_items"
  on public.family_shopping_items for select to authenticated
  using ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can insert family_shopping_items" on public.family_shopping_items;
create policy "Authenticated users can insert family_shopping_items"
  on public.family_shopping_items for insert to authenticated
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can update family_shopping_items" on public.family_shopping_items;
create policy "Authenticated users can update family_shopping_items"
  on public.family_shopping_items for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can delete family_shopping_items" on public.family_shopping_items;
create policy "Authenticated users can delete family_shopping_items"
  on public.family_shopping_items for delete to authenticated
  using ((select auth.uid()) is not null);

-- Policies for public.family_orga_tasks
drop policy if exists "Authenticated users can select family_orga_tasks" on public.family_orga_tasks;
create policy "Authenticated users can select family_orga_tasks"
  on public.family_orga_tasks for select to authenticated
  using ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can insert family_orga_tasks" on public.family_orga_tasks;
create policy "Authenticated users can insert family_orga_tasks"
  on public.family_orga_tasks for insert to authenticated
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can update family_orga_tasks" on public.family_orga_tasks;
create policy "Authenticated users can update family_orga_tasks"
  on public.family_orga_tasks for update to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

drop policy if exists "Authenticated users can delete family_orga_tasks" on public.family_orga_tasks;
create policy "Authenticated users can delete family_orga_tasks"
  on public.family_orga_tasks for delete to authenticated
  using ((select auth.uid()) is not null);

-- Idempotent Supabase Realtime publication registration
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'family_meal_items'
    ) then
      alter publication supabase_realtime add table public.family_meal_items;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'family_shopping_items'
    ) then
      alter publication supabase_realtime add table public.family_shopping_items;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'family_orga_tasks'
    ) then
      alter publication supabase_realtime add table public.family_orga_tasks;
    end if;
  end if;
end $$;
