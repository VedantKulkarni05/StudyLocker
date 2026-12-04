-- Run in a dedicated Supabase project after enabling Clerk Third-party Auth.
create extension if not exists pgcrypto;

create table public.lockers (
 id uuid primary key default gen_random_uuid(),
 owner_id text not null,
 name text not null check (length(trim(name)) between 1 and 80),
 expires_at timestamptz not null,
 trashed_at timestamptz,
 cleanup_claimed_at timestamptz,
 created_at timestamptz not null default now()
);
create index lockers_owner on public.lockers(owner_id);
create index lockers_expiry on public.lockers(expires_at);

create table public.materials (
 id uuid primary key default gen_random_uuid(),
 locker_id uuid not null references public.lockers(id) on delete cascade,
 kind text not null check (kind in ('file','link')),
 name text not null check (length(trim(name)) between 1 and 180),
 label text check (label in ('Notes','PYQ','Cheatsheet','Revision','Important')),
 url text,
 storage_path text unique,
 mime_type text,
 size_bytes bigint not null default 0 check (size_bytes between 0 and 20971520),
 state text not null default 'ready' check (state in ('pending','ready','deleting')),
 created_at timestamptz not null default now(),
 check ((kind='file' and storage_path is not null and size_bytes>0 and mime_type is not null and url is null)
     or (kind='link' and url ~* '^https?://' and storage_path is null and size_bytes=0))
);
create index materials_locker on public.materials(locker_id);

alter table public.lockers enable row level security;
alter table public.materials enable row level security;
create policy locker_owner_read on public.lockers for select to authenticated using (owner_id=(select auth.jwt()->>'sub'));
create policy material_owner_read on public.materials for select to authenticated using (
 state='ready' and exists(select 1 from public.lockers l where l.id=locker_id and l.owner_id=(select auth.jwt()->>'sub') and l.trashed_at is null and l.expires_at>now() and l.cleanup_claimed_at is null)
);
revoke all on public.lockers,public.materials from anon,authenticated;
grant select on public.lockers,public.materials to authenticated;
grant all on public.lockers,public.materials to service_role;

create function public.sl_actor() returns text language plpgsql stable security definer set search_path='' as $$
declare actor text:=auth.jwt()->>'sub';
begin
 if actor is null or actor='' then raise exception 'UNAUTHORIZED'; end if;
 return actor;
end $$;

create function public.sl_locker(p_action text,p_id uuid default null,p_name text default null,p_expiry timestamptz default null)
returns public.lockers language plpgsql security definer set search_path='' as $$
declare actor text:=public.sl_actor(); item public.lockers;
begin
 if p_action='create' then
  if p_expiry is null or p_expiry<=now() then raise exception 'INVALID_EXPIRY'; end if;
  insert into public.lockers(owner_id,name,expires_at) values(actor,trim(p_name),p_expiry) returning * into item;
  return item;
 end if;
 select * into item from public.lockers where id=p_id and owner_id=actor for update;
 if not found then raise exception 'NOT_FOUND'; end if;
 if item.cleanup_claimed_at is not null then raise exception 'CLEANUP_STARTED'; end if;
 if p_action='restore' then
  if item.trashed_at is null and item.expires_at>now() then raise exception 'NOT_IN_TRASH'; end if;
  if coalesce(item.trashed_at,item.expires_at)+interval '48 hours'<=now() then raise exception 'RECOVERY_ENDED'; end if;
  if p_expiry is null or p_expiry<=now() then raise exception 'INVALID_EXPIRY'; end if;
  update public.lockers set trashed_at=null,expires_at=p_expiry where id=p_id returning * into item;
  return item;
 end if;
 if item.trashed_at is not null or item.expires_at<=now() then raise exception 'LOCKER_EXPIRED'; end if;
 if p_action='trash' then
  update public.lockers set trashed_at=now() where id=p_id returning * into item;
 elsif p_action='rename' then
  update public.lockers set name=trim(p_name) where id=p_id returning * into item;
 elsif p_action='extend' then
  if p_expiry is null or p_expiry<=item.expires_at then raise exception 'INVALID_EXPIRY'; end if;
  update public.lockers set expires_at=p_expiry where id=p_id returning * into item;
 else raise exception 'INVALID_ACTION';
 end if;
 return item;
end $$;

create function public.sl_usage() returns bigint language sql stable security definer set search_path='' as $$
 select coalesce(sum(m.size_bytes),0)::bigint from public.materials m join public.lockers l on l.id=m.locker_id where l.owner_id=public.sl_actor();
$$;

create function public.sl_summary() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('locker_id',l.id,'material_count',(select count(*) from public.materials m where m.locker_id=l.id and m.state='ready'),'size_bytes',(select coalesce(sum(m.size_bytes),0) from public.materials m where m.locker_id=l.id))), '[]'::jsonb)
 from public.lockers l where l.owner_id=public.sl_actor();
$$;

create function public.sl_material(p_action text,p_locker uuid default null,p_id uuid default null,p_name text default null,p_label text default null,p_url text default null,p_size bigint default null,p_mime text default null)
returns public.materials language plpgsql security definer set search_path='' as $$
declare actor text:=public.sl_actor(); parent public.lockers; item public.materials; used bigint; extension text; object_metadata jsonb;
begin
 -- Serialize quota reservations per account, including simultaneous uploads to different lockers.
 perform pg_advisory_xact_lock(hashtextextended(actor,0));
 if p_action in ('upload','link') then
  select * into parent from public.lockers where id=p_locker and owner_id=actor for update;
 else
  select l.* into parent from public.lockers l join public.materials m on m.locker_id=l.id where m.id=p_id and l.owner_id=actor for update of l;
 end if;
 if not found then raise exception 'NOT_FOUND'; end if;
 if parent.trashed_at is not null or parent.expires_at<=now() or parent.cleanup_claimed_at is not null then raise exception 'LOCKER_EXPIRED'; end if;
 if p_label is not null and p_label not in ('Notes','PYQ','Cheatsheet','Revision','Important') then raise exception 'INVALID_LABEL'; end if;
 if p_action='upload' then
  if p_size is null or p_size<1 or p_size>20971520 then raise exception 'INVALID_FILE'; end if;
  extension:=lower(substring(p_name from '\.([^.]+)$'));
  if not ((extension='pdf' and p_mime='application/pdf') or (extension='doc' and p_mime='application/msword') or (extension='docx' and p_mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document') or (extension in ('jpg','jpeg') and p_mime='image/jpeg') or (extension='png' and p_mime='image/png') or (extension='webp' and p_mime='image/webp')) then raise exception 'INVALID_FILE'; end if;
  used:=public.sl_usage();
  if used+p_size>104857600 then raise exception 'STORAGE_FULL'; end if;
  insert into public.materials(locker_id,kind,name,label,mime_type,size_bytes,storage_path,state)
  values(parent.id,'file',trim(p_name),p_label,p_mime,p_size,actor||'/'||parent.id||'/'||gen_random_uuid()||'.'||extension,'pending') returning * into item;
 elsif p_action='link' then
  if p_url is null or p_url !~* '^https?://[^[:space:]]+$' or length(p_url)>4096 then raise exception 'INVALID_URL'; end if;
  insert into public.materials(locker_id,kind,name,label,url) values(parent.id,'link',trim(p_name),p_label,p_url) returning * into item;
 else
  select * into item from public.materials where id=p_id for update;
  if p_action='complete' then
   if item.state='ready' then return item; end if;
   if item.state<>'pending' then raise exception 'INVALID_ACTION'; end if;
   select metadata into object_metadata from storage.objects where bucket_id='study-materials' and name=item.storage_path;
   if object_metadata is null then raise exception 'UPLOAD_MISSING'; end if;
   if (object_metadata->>'size')::bigint<>item.size_bytes or object_metadata->>'mimetype'<>item.mime_type then
    -- Caller receives an error and explicitly cancels; the worker also removes abandoned pending uploads.
    raise exception 'UPLOAD_MISMATCH';
   end if;
   update public.materials set state='ready' where id=p_id returning * into item;
  elsif p_action='remove' then
   update public.materials set state='deleting' where id=p_id returning * into item;
  elsif p_action='update' then
   if item.state<>'ready' then raise exception 'INVALID_ACTION'; end if;
   if item.kind='link' and (p_url is null or p_url !~* '^https?://[^[:space:]]+$' or length(p_url)>4096) then raise exception 'INVALID_URL'; end if;
   update public.materials set name=coalesce(trim(p_name),name),label=p_label,url=case when kind='link' then p_url else null end where id=p_id returning * into item;
  else raise exception 'INVALID_ACTION';
  end if;
 end if;
 return item;
end $$;

-- Private bucket. Files never have public URLs.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('study-materials','study-materials',false,20971520,array['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/jpeg','image/png','image/webp']);

create function public.sl_storage_allowed(p_path text,p_upload boolean) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.materials m join public.lockers l on l.id=m.locker_id
 where m.storage_path=p_path and l.owner_id=(auth.jwt()->>'sub') and l.trashed_at is null and l.expires_at>now() and l.cleanup_claimed_at is null
 and ((p_upload and m.state='pending') or (not p_upload and m.state='ready')));
$$;
create policy material_upload on storage.objects for insert to authenticated with check(bucket_id='study-materials' and public.sl_storage_allowed(name,true));
create policy material_read on storage.objects for select to authenticated using(bucket_id='study-materials' and public.sl_storage_allowed(name,false));

create function public.sl_cleanup_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare claimed jsonb;
begin
 with due as (
  select id from public.lockers where coalesce(trashed_at,expires_at)+interval '48 hours'<=now() order by expires_at limit 20 for update skip locked
 ), updated as (
  update public.lockers set cleanup_claimed_at=coalesce(cleanup_claimed_at,now()) where id in(select id from due) returning id
 ) select coalesce(jsonb_agg(id),'[]'::jsonb) into claimed from updated;
 -- Signed upload URLs last two hours. Wait three hours before abandoning a pending reservation.
 update public.materials set state='deleting' where state='pending' and created_at<now()-interval '3 hours';
 return jsonb_build_object('lockers',claimed);
end $$;

create function public.sl_cleanup_finish(p_locker uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.lockers where id=p_locker and cleanup_claimed_at is not null) and not exists(
  select 1 from public.materials m join storage.objects o on o.name=m.storage_path and o.bucket_id='study-materials' where m.locker_id=p_locker
 ) then delete from public.lockers where id=p_locker; return true; end if;
 return false;
end $$;

create function public.sl_material_cleanup_finish(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 -- Keep a deletion tombstone until any previously issued upload URL has expired.
 -- Otherwise a late upload could recreate a removed object with no metadata row.
 if exists(select 1 from public.materials where id=p_id and created_at>now()-interval '3 hours') then return false; end if;
 if not exists(select 1 from public.materials m join storage.objects o on o.name=m.storage_path and o.bucket_id='study-materials' where m.id=p_id)
 then delete from public.materials where id=p_id and state='deleting'; return found; end if;
 return false;
end $$;

-- Postgres grants function execution to PUBLIC by default: lock down every new function explicitly.
revoke execute on function public.sl_actor(),public.sl_locker(text,uuid,text,timestamptz),public.sl_usage(),public.sl_summary(),public.sl_material(text,uuid,uuid,text,text,text,bigint,text),public.sl_storage_allowed(text,boolean),public.sl_cleanup_claim(),public.sl_cleanup_finish(uuid),public.sl_material_cleanup_finish(uuid) from public,anon,authenticated;
grant execute on function public.sl_locker(text,uuid,text,timestamptz),public.sl_usage(),public.sl_summary(),public.sl_material(text,uuid,uuid,text,text,text,bigint,text),public.sl_storage_allowed(text,boolean) to authenticated;
grant execute on function public.sl_cleanup_claim(),public.sl_cleanup_finish(uuid),public.sl_material_cleanup_finish(uuid) to service_role;
