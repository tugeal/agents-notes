-- ============================================================
-- Agent Notes: database setup
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- It is safe to run again if something goes wrong.
-- ============================================================

-- 1. Tables ---------------------------------------------------

-- One row per person who signs in. "role" decides what they can do:
--   admin  = everything, plus managing users
--   editor = add, change and delete clients and notes
--   viewer = read and copy only
--   none   = signed up but not approved yet (sees nothing)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'none' check (role in ('admin', 'editor', 'viewer', 'none')),
  created_at timestamptz not null default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

-- "blocks" is the ordered list of saved replies:
--   [{"t":"text","v":"Hello!"}, {"t":"img","v":"<link>","p":"<storage path>"}, ...]
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  title text not null,
  special_notes text not null default '',
  blocks jsonb not null default '[]'::jsonb,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notes_client_id_idx on public.notes (client_id);

-- 2. Helper: the role of the person making the request ---------

create or replace function public.my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

-- 3. New sign-ups get a profile. The very first account becomes admin.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    case when (select count(*) from public.profiles) = 0 then 'admin' else 'none' end
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4. Every note remembers who last changed it and when ----------

create or replace function public.stamp_note()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_by := auth.uid();
  new.updated_by_name := (select full_name from public.profiles where id = auth.uid());
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists notes_stamp on public.notes;
create trigger notes_stamp
  before insert or update on public.notes
  for each row execute function public.stamp_note();

-- 5. Permissions (Row Level Security) ---------------------------

alter table public.profiles enable row level security;
alter table public.clients enable row level security;
alter table public.notes enable row level security;

-- Start clean so this script can be run again.
do $$
declare r record;
begin
  for r in
    select policyname, tablename from pg_policies
    where schemaname = 'public' and tablename in ('profiles', 'clients', 'notes')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Profiles: everyone sees their own row; approved people see the team; only admins change roles.
create policy "profiles read" on public.profiles for select to authenticated
  using (id = auth.uid() or public.my_role() in ('admin', 'editor', 'viewer'));
create policy "profiles admin update" on public.profiles for update to authenticated
  using (public.my_role() = 'admin') with check (public.my_role() = 'admin');

-- Clients: approved people read; admins and editors write.
create policy "clients read" on public.clients for select to authenticated
  using (public.my_role() in ('admin', 'editor', 'viewer'));
create policy "clients insert" on public.clients for insert to authenticated
  with check (public.my_role() in ('admin', 'editor'));
create policy "clients update" on public.clients for update to authenticated
  using (public.my_role() in ('admin', 'editor')) with check (public.my_role() in ('admin', 'editor'));
create policy "clients delete" on public.clients for delete to authenticated
  using (public.my_role() in ('admin', 'editor'));

-- Notes: same rules as clients.
create policy "notes read" on public.notes for select to authenticated
  using (public.my_role() in ('admin', 'editor', 'viewer'));
create policy "notes insert" on public.notes for insert to authenticated
  with check (public.my_role() in ('admin', 'editor'));
create policy "notes update" on public.notes for update to authenticated
  using (public.my_role() in ('admin', 'editor')) with check (public.my_role() in ('admin', 'editor'));
create policy "notes delete" on public.notes for delete to authenticated
  using (public.my_role() in ('admin', 'editor'));

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.clients, public.notes to authenticated;

-- 6. Storage for images and videos -------------------------------

-- Public bucket: anyone with a file's link can open it. That is what lets you paste a video link to a customer.
insert into storage.buckets (id, name, public)
values ('note-media', 'note-media', true)
on conflict (id) do update set public = true;

drop policy if exists "note media read" on storage.objects;
drop policy if exists "note media insert" on storage.objects;
drop policy if exists "note media update" on storage.objects;
drop policy if exists "note media delete" on storage.objects;

create policy "note media read" on storage.objects for select to authenticated
  using (bucket_id = 'note-media' and public.my_role() in ('admin', 'editor', 'viewer'));
create policy "note media insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'note-media' and public.my_role() in ('admin', 'editor'));
create policy "note media update" on storage.objects for update to authenticated
  using (bucket_id = 'note-media' and public.my_role() in ('admin', 'editor'))
  with check (bucket_id = 'note-media' and public.my_role() in ('admin', 'editor'));
create policy "note media delete" on storage.objects for delete to authenticated
  using (bucket_id = 'note-media' and public.my_role() in ('admin', 'editor'));

-- 7. Live updates: everyone sees changes without refreshing ------

do $$ begin
  alter publication supabase_realtime add table public.clients;
exception when duplicate_object then null;
end $$;

do $$ begin
  alter publication supabase_realtime add table public.notes;
exception when duplicate_object then null;
end $$;
