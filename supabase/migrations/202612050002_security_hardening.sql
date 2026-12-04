-- Apply after 202612050001_studylocker.sql. Safe upgrade for existing data.
-- Deploy the matching API changes together with this migration.
begin;
alter table public.materials
 add column upload_authorized_at timestamptz,
 add column cleanup_not_before timestamptz not null default now(),
 add column verified_at timestamptz;
-- Previously issued upload tokens were renewable. Drain their full lifetime,
-- with an hour of margin, before any existing file can be physically deleted.
update public.materials set
 cleanup_not_before=clock_timestamp()+interval '3 hours',
 upload_authorized_at=clock_timestamp(),
 verified_at=case when state='ready' then created_at else null end
where kind='file';
create index materials_cleanup_queue on public.materials(state,cleanup_not_before,id);

-- Users cannot mint Storage tokens directly, even if another permissive policy
-- is accidentally added later. Only the API's server client may sign URLs.
drop policy material_upload on storage.objects;
drop policy material_read on storage.objects;
create policy studylocker_api_only on storage.objects as restrictive for all to authenticated
 using (bucket_id<>'study-materials') with check (bucket_id<>'study-materials');
revoke execute on function public.sl_storage_allowed(text,boolean) from authenticated;

create table public.sl_rate_limits (
 owner_id text not null,
 bucket text not null,
 window_start timestamptz not null,
 hits integer not null,
 primary key(owner_id,bucket)
);
alter table public.sl_rate_limits enable row level security;
revoke all on public.sl_rate_limits from public,anon,authenticated;
grant all on public.sl_rate_limits to service_role;

-- Atomic counters survive serverless instances. This helper is not callable
-- by end users; exposed functions supply the verified actor and fixed limits.
create function public.sl_take_rate_slot(p_owner text,p_bucket text,p_limit integer)
returns void language plpgsql security definer set search_path='' as $$
declare current_window timestamptz:=date_trunc('minute',clock_timestamp()); total integer;
begin
 insert into public.sl_rate_limits(owner_id,bucket,window_start,hits)
 values(p_owner,p_bucket,current_window,1)
 on conflict(owner_id,bucket) do update set
 window_start=current_window,
 hits=case when sl_rate_limits.window_start=current_window then sl_rate_limits.hits+1 else 1 end
 returning hits into total;
 if total>p_limit then raise exception 'RATE_LIMITED'; end if;
end $$;
create function public.sl_check_request() returns void language plpgsql security definer set search_path='' as $$
begin perform public.sl_take_rate_slot(public.sl_actor(),'api',120); end $$;

create or replace function public.sl_usage() returns bigint language sql stable security definer set search_path='' as $$
 select coalesce(sum(case when m.kind='file' and m.verified_at is null then 20971520 else m.size_bytes end),0)::bigint
 from public.materials m join public.lockers l on l.id=m.locker_id where l.owner_id=public.sl_actor();
$$;

create or replace function public.sl_locker(p_action text,p_id uuid default null,p_name text default null,p_expiry timestamptz default null)
returns public.lockers language plpgsql security definer set search_path='' as $$
declare actor text:=public.sl_actor(); item public.lockers;
begin
 perform pg_advisory_xact_lock(hashtextextended(actor,0));
 if p_action='create' then
  if (select count(*) from public.lockers where owner_id=actor)>=50 then raise exception 'LOCKER_LIMIT'; end if;
  perform public.sl_take_rate_slot(actor,'create_locker',10);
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

create or replace function public.sl_material(p_action text,p_locker uuid default null,p_id uuid default null,p_name text default null,p_label text default null,p_url text default null,p_size bigint default null,p_mime text default null)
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
 if p_action in ('upload','link') then
  if (select count(*) from public.materials m join public.lockers l on l.id=m.locker_id where l.owner_id=actor)>=500 then raise exception 'MATERIAL_LIMIT'; end if;
  if (select count(*) from public.materials where locker_id=parent.id)>=200 then raise exception 'LOCKER_MATERIAL_LIMIT'; end if;
  perform public.sl_take_rate_slot(actor,'create_material',60);
 end if;
 if p_action='upload' then
  if p_size is null or p_size<1 or p_size>20971520 then raise exception 'INVALID_FILE'; end if;
  extension:=lower(substring(p_name from '\.([^.]+)$'));
  if not ((extension='pdf' and p_mime='application/pdf') or (extension='doc' and p_mime='application/msword') or (extension='docx' and p_mime='application/vnd.openxmlformats-officedocument.wordprocessingml.document') or (extension in ('jpg','jpeg') and p_mime='image/jpeg') or (extension='png' and p_mime='image/png') or (extension='webp' and p_mime='image/webp')) then raise exception 'INVALID_FILE'; end if;
  used:=public.sl_usage();
  if used+20971520>104857600 then raise exception 'STORAGE_FULL'; end if;
  insert into public.materials(locker_id,kind,name,label,mime_type,size_bytes,storage_path,state,cleanup_not_before)
  values(parent.id,'file',trim(p_name),p_label,p_mime,p_size,actor||'/'||parent.id||'/'||gen_random_uuid()||'.'||extension,'pending',clock_timestamp()+interval '3 hours') returning * into item;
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
   if object_metadata->>'size' is distinct from item.size_bytes::text or object_metadata->>'mimetype' is distinct from item.mime_type then
    -- Caller receives an error and explicitly cancels; the worker also removes abandoned pending uploads.
    raise exception 'UPLOAD_MISMATCH';
   end if;
   update public.materials set state='ready',verified_at=clock_timestamp() where id=p_id returning * into item;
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

-- A reservation can authorize one upload token only. The privileged API passes
-- the owner obtained from its verified Clerk session, never from request JSON.
create function public.sl_authorize_upload(p_id uuid,p_owner text)
returns public.materials language plpgsql security definer set search_path='' as $$
declare item public.materials; parent public.lockers;
begin
 select l.* into parent from public.lockers l join public.materials m on m.locker_id=l.id
 where m.id=p_id and l.owner_id=p_owner for update of l;
 if not found then raise exception 'NOT_FOUND'; end if;
 if parent.trashed_at is not null or parent.expires_at<=clock_timestamp() or parent.cleanup_claimed_at is not null then raise exception 'LOCKER_EXPIRED'; end if;
 select * into item from public.materials where id=p_id for update;
 if item.kind<>'file' or item.state<>'pending' or item.upload_authorized_at is not null then raise exception 'INVALID_ACTION'; end if;
 update public.materials set upload_authorized_at=clock_timestamp(),cleanup_not_before=clock_timestamp()+interval '3 hours'
 where id=p_id returning * into item;
 return item;
end $$;

create or replace function public.sl_cleanup_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare claimed jsonb;
begin
 with due as (
  select id from public.lockers where coalesce(trashed_at,expires_at)+interval '48 hours'<=now()
  order by expires_at limit 20 for update skip locked
 ), updated as (
  update public.lockers set cleanup_claimed_at=coalesce(cleanup_claimed_at,now()) where id in(select id from due) returning id
 ) select coalesce(jsonb_agg(id),'[]'::jsonb) into claimed from updated;
 update public.materials set state='deleting' where state='pending' and cleanup_not_before<=clock_timestamp();
 return jsonb_build_object('lockers',claimed);
end $$;

-- Small batches are selected in SQL and consumed by deleting finalized rows.
-- The next call advances even when PostgREST imposes a smaller response cap.
create function public.sl_cleanup_batch(p_locker uuid) returns setof public.materials
language sql security definer set search_path='' as $$
 select m.* from public.materials m join public.lockers l on l.id=m.locker_id
 where l.id=p_locker and l.cleanup_claimed_at is not null and m.cleanup_not_before<=clock_timestamp()
 order by m.id limit 50;
$$;
create function public.sl_cleanup_batch_finish(p_locker uuid,p_ids uuid[]) returns integer
language plpgsql security definer set search_path='' as $$
declare removed integer;
begin
 if cardinality(p_ids)>50 then raise exception 'INVALID_ACTION'; end if;
 delete from public.materials m using public.lockers l
 where m.locker_id=l.id and l.id=p_locker and l.cleanup_claimed_at is not null
 and m.id=any(p_ids) and m.cleanup_not_before<=clock_timestamp()
 and not exists(select 1 from storage.objects o where o.bucket_id='study-materials' and o.name=m.storage_path);
 get diagnostics removed=row_count;
 return removed;
end $$;
create function public.sl_cleanup_queue() returns setof public.materials
language sql security definer set search_path='' as $$
 select * from public.materials where state='deleting' and cleanup_not_before<=clock_timestamp() order by id limit 50;
$$;
create or replace function public.sl_cleanup_finish(p_locker uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.lockers where id=p_locker and cleanup_claimed_at is not null)
 and not exists(select 1 from public.materials where locker_id=p_locker)
 then delete from public.lockers where id=p_locker; return true; end if;
 return false;
end $$;
create or replace function public.sl_material_cleanup_finish(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 delete from public.materials m where m.id=p_id and m.state='deleting' and m.cleanup_not_before<=clock_timestamp()
 and not exists(select 1 from storage.objects o where o.name=m.storage_path and o.bucket_id='study-materials');
 return found;
end $$;
revoke execute on function public.sl_take_rate_slot(text,text,integer),public.sl_check_request(),public.sl_authorize_upload(uuid,text),public.sl_cleanup_batch(uuid),public.sl_cleanup_batch_finish(uuid,uuid[]),public.sl_cleanup_queue() from public,anon,authenticated;
grant execute on function public.sl_check_request() to authenticated;
grant execute on function public.sl_authorize_upload(uuid,text),public.sl_cleanup_batch(uuid),public.sl_cleanup_batch_finish(uuid,uuid[]),public.sl_cleanup_queue() to service_role;
commit;
