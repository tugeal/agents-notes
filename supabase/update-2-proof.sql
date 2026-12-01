-- ============================================================
-- Agent Notes: update 2 (Proof screenshots on notes)
-- Run this once in Supabase: SQL Editor > New query > paste > Run.
-- It only ADDS things. It never deletes or changes your clients,
-- notes, users or uploaded files. It is safe to run again.
-- ============================================================

-- 1. Table: one row per proof screenshot ---------------------------
-- (The picture itself is stored in the private "note-proof" storage area.)

create table if not exists public.note_proofs (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes (id) on delete cascade,
  path text not null,
  added_by uuid,
  added_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists note_proofs_note_idx on public.note_proofs (note_id);

-- 2. Remember who added each proof and when ------------------------

create or replace function public.stamp_proof()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.added_by := auth.uid();
  new.added_by_name := (select full_name from public.profiles where id = auth.uid());
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists proofs_stamp on public.note_proofs;
create trigger proofs_stamp
  before insert on public.note_proofs
  for each row execute function public.stamp_proof();

-- 3. Show proof being added or removed in the admin Logs ------------

create or replace function public.record_proof_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  who uuid := auth.uid();
  who_name text;
  t text;
  cname text;
begin
  select full_name into who_name from public.profiles where id = who;

  if tg_op = 'INSERT' then
    select n.title, c.name into t, cname
      from public.notes n left join public.clients c on c.id = n.client_id
     where n.id = new.note_id;
    insert into public.activity_log (user_id, user_name, action, entity, entity_id, title, client_name, detail)
    values (who, who_name, 'proof added', 'note', new.note_id, t, cname, 'Added a proof screenshot');
    return new;
  else
    -- When a whole note is deleted, its proof goes with it and is not listed separately.
    if pg_trigger_depth() = 1 then
      select n.title, c.name into t, cname
        from public.notes n left join public.clients c on c.id = n.client_id
       where n.id = old.note_id;
      insert into public.activity_log (user_id, user_name, action, entity, entity_id, title, client_name, detail)
      values (who, who_name, 'proof removed', 'note', old.note_id, t, cname, 'Removed a proof screenshot');
    end if;
    return old;
  end if;
end;
$$;

drop trigger if exists proofs_log on public.note_proofs;
create trigger proofs_log
  after insert or delete on public.note_proofs
  for each row execute function public.record_proof_change();

-- 4. Who can see and change proof ----------------------------------
-- Everyone who is approved can SEE proof. Only admins can ADD or REMOVE it.

alter table public.note_proofs enable row level security;

revoke all on public.note_proofs from anon, authenticated;
grant select, insert, delete on public.note_proofs to authenticated;

drop policy if exists "proofs read" on public.note_proofs;
create policy "proofs read" on public.note_proofs for select to authenticated
  using (public.my_role() in ('admin', 'editor', 'viewer'));

drop policy if exists "proofs insert" on public.note_proofs;
create policy "proofs insert" on public.note_proofs for insert to authenticated
  with check (public.my_role() = 'admin');

drop policy if exists "proofs delete" on public.note_proofs;
create policy "proofs delete" on public.note_proofs for delete to authenticated
  using (public.my_role() = 'admin');

-- 5. Private storage for the screenshots ---------------------------
-- Not public: a screenshot can only be opened by someone who is signed in and approved.

insert into storage.buckets (id, name, public)
values ('note-proof', 'note-proof', false)
on conflict (id) do update set public = false;

drop policy if exists "proof files read" on storage.objects;
drop policy if exists "proof files insert" on storage.objects;
drop policy if exists "proof files delete" on storage.objects;

create policy "proof files read" on storage.objects for select to authenticated
  using (bucket_id = 'note-proof' and public.my_role() in ('admin', 'editor', 'viewer'));
create policy "proof files insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'note-proof' and public.my_role() = 'admin');
create policy "proof files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'note-proof' and public.my_role() = 'admin');

-- 6. Live updates: everyone sees new proof without refreshing -------

do $$ begin
  alter publication supabase_realtime add table public.note_proofs;
exception when duplicate_object then null;
end $$;
