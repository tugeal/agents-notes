-- ============================================================
-- Agent Notes: update 1 (Version History, Restore, and Logs)
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- It only ADDS things. It never deletes or changes your clients,
-- notes, users or uploaded files. It is safe to run again.
-- ============================================================

-- 1. New tables ------------------------------------------------

-- Every saved version of every note (a full copy each time).
-- note_id has no link to the notes table on purpose, so the history
-- stays even after a note is deleted.
create table if not exists public.note_versions (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null,
  client_id uuid,
  version int not null,
  action text not null check (action in ('baseline', 'created', 'edited', 'restored', 'deleted')),
  restored_from int,
  title text,
  special_notes text,
  blocks jsonb not null default '[]'::jsonb,
  changed_by uuid,
  changed_by_name text,
  changed_at timestamptz not null default now(),
  unique (note_id, version)
);
create index if not exists note_versions_note_idx on public.note_versions (note_id, version desc);

-- The activity feed that admins see under Logs.
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  user_id uuid,
  user_name text,
  action text not null,
  entity text not null check (entity in ('note', 'client', 'user')),
  entity_id uuid,
  title text,
  client_name text,
  detail text,
  version int
);
create index if not exists activity_log_at_idx on public.activity_log (at desc);

-- 2. A starting version for every note that already exists -------
-- (History starts today. Earlier edits cannot be recovered, so each
-- note begins with its current content and its current "last updated" stamp.)

insert into public.note_versions
  (note_id, client_id, version, action, title, special_notes, blocks, changed_by, changed_by_name, changed_at)
select n.id, n.client_id, 1, 'baseline', n.title, n.special_notes, n.blocks, n.updated_by, n.updated_by_name, n.updated_at
from public.notes n
where not exists (select 1 from public.note_versions v where v.note_id = n.id);

-- 3. Friendly names for roles (used in the logs) -----------------

create or replace function public.role_label(r text)
returns text
language sql
immutable
as $$
  select case r when 'admin' then 'Admin' when 'editor' then 'Can Edit' when 'viewer' then 'View Only' else 'No Access' end
$$;

-- 3b. Only change "Last Updated By" when something really changed ---
-- (Saving a note without changing anything no longer moves the stamp,
-- so the stamp always matches the Version History.)

create or replace function public.stamp_note()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and old.title is not distinct from new.title
     and old.special_notes is not distinct from new.special_notes
     and old.blocks is not distinct from new.blocks then
    new.updated_by := old.updated_by;
    new.updated_by_name := old.updated_by_name;
    new.updated_at := old.updated_at;
    return new;
  end if;
  new.updated_by := auth.uid();
  new.updated_by_name := (select full_name from public.profiles where id = auth.uid());
  new.updated_at := now();
  return new;
end;
$$;

-- 4. Record every change to a note -------------------------------

create or replace function public.record_note_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v int;
  who uuid := auth.uid();
  who_name text;
  cname text;
  act text;
  what text[] := '{}';
  rest int;
begin
  select full_name into who_name from public.profiles where id = who;

  if tg_op = 'DELETE' then
    select coalesce(max(version), 0) + 1 into v from public.note_versions where note_id = old.id;
    insert into public.note_versions
      (note_id, client_id, version, action, title, special_notes, blocks, changed_by, changed_by_name)
    values (old.id, old.client_id, v, 'deleted', old.title, old.special_notes, old.blocks, who, who_name);
    -- When a whole client is deleted, only the client shows in the logs (not every note).
    if pg_trigger_depth() = 1 then
      select name into cname from public.clients where id = old.client_id;
      insert into public.activity_log (user_id, user_name, action, entity, entity_id, title, client_name, version)
      values (who, who_name, 'deleted', 'note', old.id, old.title, cname, v);
    end if;
    return old;
  end if;

  select coalesce(max(version), 0) + 1 into v from public.note_versions where note_id = new.id;
  select name into cname from public.clients where id = new.client_id;

  if tg_op = 'INSERT' then
    act := 'created';
  else
    -- A save that changes nothing does not create a version.
    if old.title is not distinct from new.title
       and old.special_notes is not distinct from new.special_notes
       and old.blocks is not distinct from new.blocks then
      return new;
    end if;
    rest := nullif(current_setting('app.restore_of', true), '')::int;
    act := case when rest is null then 'edited' else 'restored' end;
    if old.title is distinct from new.title then what := what || 'title'; end if;
    if old.special_notes is distinct from new.special_notes then what := what || 'agent special notes'; end if;
    if old.blocks is distinct from new.blocks then what := what || 'saved replies'; end if;
  end if;

  insert into public.note_versions
    (note_id, client_id, version, action, restored_from, title, special_notes, blocks, changed_by, changed_by_name)
  values (new.id, new.client_id, v, act, rest, new.title, new.special_notes, new.blocks, who, who_name);

  insert into public.activity_log (user_id, user_name, action, entity, entity_id, title, client_name, detail, version)
  values (
    who, who_name,
    case act when 'created' then 'added' else act end,
    'note', new.id, new.title, cname,
    case
      when act = 'restored' then 'Restored version ' || rest
      when act = 'edited' then 'Changed ' || array_to_string(what, ', ')
      else null
    end,
    v
  );
  return new;
end;
$$;

drop trigger if exists notes_record on public.notes;
create trigger notes_record
  after insert or update or delete on public.notes
  for each row execute function public.record_note_change();

-- 5. Record client changes ---------------------------------------

create or replace function public.record_client_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  who uuid := auth.uid();
  who_name text;
  n int;
begin
  select full_name into who_name from public.profiles where id = who;

  if tg_op = 'INSERT' then
    insert into public.activity_log (user_id, user_name, action, entity, entity_id, title)
    values (who, who_name, 'added', 'client', new.id, new.name);
    return new;
  elsif tg_op = 'UPDATE' then
    if old.name is distinct from new.name then
      insert into public.activity_log (user_id, user_name, action, entity, entity_id, title, detail)
      values (who, who_name, 'renamed', 'client', new.id, new.name, 'Renamed from ' || old.name);
    end if;
    return new;
  else
    select count(*) into n from public.notes where client_id = old.id;
    insert into public.activity_log (user_id, user_name, action, entity, entity_id, title, detail)
    values (
      who, who_name, 'deleted', 'client', old.id, old.name,
      case when n > 0 then 'Deleted along with ' || n || case when n = 1 then ' note' else ' notes' end end
    );
    return old;
  end if;
end;
$$;

drop trigger if exists clients_log_write on public.clients;
create trigger clients_log_write
  after insert or update on public.clients
  for each row execute function public.record_client_change();

drop trigger if exists clients_log_delete on public.clients;
create trigger clients_log_delete
  before delete on public.clients
  for each row execute function public.record_client_change();

-- 6. Record access changes and new sign-ups ----------------------

create or replace function public.record_role_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  who uuid := auth.uid();
  who_name text;
begin
  if old.role is distinct from new.role then
    select full_name into who_name from public.profiles where id = who;
    insert into public.activity_log (user_id, user_name, action, entity, entity_id, title, detail)
    values (
      who, who_name, 'access changed', 'user', new.id,
      coalesce(nullif(new.full_name, ''), new.email),
      'From ' || public.role_label(old.role) || ' to ' || public.role_label(new.role)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_role_log on public.profiles;
create trigger profiles_role_log
  after update of role on public.profiles
  for each row execute function public.record_role_change();

-- Same as before (first account becomes admin), now with a log entry.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  nm text := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1));
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id, new.email, nm,
    case when (select count(*) from public.profiles) = 0 then 'admin' else 'none' end
  );
  insert into public.activity_log (user_id, user_name, action, entity, entity_id, title)
  values (new.id, nm, 'signed up', 'user', new.id, nm);
  return new;
end;
$$;

-- 7. Restore an older version -------------------------------------
-- Puts the note back to how it was in that version. The note's current
-- content is not lost: the restore is saved as a new version.

create or replace function public.restore_note_version(p_note uuid, p_version int)
returns public.notes
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.note_versions;
  r public.notes;
begin
  if public.my_role() is null or public.my_role() not in ('admin', 'editor') then
    raise exception 'You do not have permission to restore versions.' using errcode = '42501';
  end if;

  select * into v from public.note_versions where note_id = p_note and version = p_version;
  if not found or v.action = 'deleted' then
    raise exception 'That version cannot be restored.';
  end if;

  perform set_config('app.restore_of', p_version::text, true);

  update public.notes
     set title = v.title, special_notes = coalesce(v.special_notes, ''), blocks = v.blocks
   where id = p_note
   returning * into r;

  if not found then
    raise exception 'This note no longer exists.';
  end if;
  return r;
end;
$$;

revoke all on function public.restore_note_version(uuid, int) from public;
grant execute on function public.restore_note_version(uuid, int) to authenticated;

-- 8. Who can see what ---------------------------------------------
-- Version history: admins and people with Can Edit.
-- Logs: admins only.
-- Nobody can add, change or delete these rows from the app, only the database itself can.

alter table public.note_versions enable row level security;
alter table public.activity_log enable row level security;

revoke all on public.note_versions, public.activity_log from anon, authenticated;
grant select on public.note_versions, public.activity_log to authenticated;

drop policy if exists "versions read" on public.note_versions;
create policy "versions read" on public.note_versions for select to authenticated
  using (public.my_role() in ('admin', 'editor'));

drop policy if exists "activity read" on public.activity_log;
create policy "activity read" on public.activity_log for select to authenticated
  using (public.my_role() = 'admin');
