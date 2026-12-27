begin;
create table public.app_releases (
 id uuid primary key default gen_random_uuid(),
 platform text not null check(platform in ('windows','macos','android')),
 version text not null check(length(version) between 1 and 64),
 filename text not null, storage_key text not null unique, upload_id text,
 file_size bigint not null check(file_size>0), mime_type text not null,
 sha256 text check(sha256 ~ '^[0-9a-f]{64}$'), verified_at timestamptz,
 release_notes text not null default '' check(length(release_notes)<=8000),
 status text not null default 'uploading' check(status in ('uploading','processing','draft','published','archived','failed')),
 is_latest boolean generated always as (status='published') stored,
 download_count bigint not null default 0, uploaded_by text not null,
 created_at timestamptz not null default now(), uploaded_at timestamptz,
 updated_at timestamptz not null default now(), published_at timestamptz,
 deleted_at timestamptz, purged_at timestamptz, error text,
 lease uuid, lease_until timestamptz,
 check(status not in ('draft','published','archived') or (verified_at is not null and sha256 is not null)),
 check(status <> 'published' or (deleted_at is null and published_at is not null))
);
create unique index app_live on public.app_releases(platform) where status='published';
create index app_queue on public.app_releases(status,lease_until) where purged_at is null;
create table public.release_audit (
 id bigint generated always as identity primary key, release_id uuid not null, actor text not null,
 action text not null, details jsonb not null, created_at timestamptz not null default now()
);
create table public.download_daily (
 day date not null, platform text not null, version text not null, referrer text not null,
 requests bigint not null default 1, primary key(day,platform,version,referrer)
);
create table public.download_limits (visitor text primary key, bucket bigint not null, hits int not null);
create index download_limits_bucket on public.download_limits(bucket);
alter table public.app_releases enable row level security;
alter table public.release_audit enable row level security;
alter table public.download_daily enable row level security;
alter table public.download_limits enable row level security;
revoke all on public.app_releases,public.release_audit,public.download_daily,public.download_limits from public,anon,authenticated;
grant select,insert,update on public.app_releases,public.download_daily,public.download_limits to service_role;
grant delete on public.download_limits to service_role;
grant select,insert on public.release_audit to service_role;
revoke update,delete,truncate on public.release_audit from service_role;

create function public.release_change() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if tg_op='UPDATE' and (new.status,new.deleted_at,new.version,new.release_notes,new.published_at)
 is not distinct from (old.status,old.deleted_at,old.version,old.release_notes,old.published_at) then return new; end if;
 new.updated_at=clock_timestamp();
 insert into release_audit(release_id,actor,action,details)
 values(new.id,coalesce(nullif(current_setting('app.actor',true),''),case when tg_op='INSERT' then new.uploaded_by else 'system' end),
 coalesce(nullif(current_setting('app.operation',true),''),new.status),
 jsonb_build_object('status',new.status,'version',new.version,'platform',new.platform,'sha256',new.sha256));
 return new;
end $$;
create trigger release_log before insert or update on public.app_releases for each row execute function public.release_change();

create function public.manage_release(rid uuid, op text, actor text, changes jsonb default '{}')
returns void language plpgsql set search_path=public,pg_temp as $$
declare r app_releases; p text;
begin
 select platform into strict p from app_releases where id=rid;
 perform pg_advisory_xact_lock(hashtext('release:'||p));
 select * into strict r from app_releases where id=rid and deleted_at is null for update;
 perform set_config('app.actor',actor,true);
 perform set_config('app.operation',op,true);
 if op in ('publish','rollback') and (r.status='archived' or (op='publish' and r.status='draft')) then
   update app_releases set status='archived' where platform=p and status='published';
   update app_releases set status='published',published_at=clock_timestamp() where id=rid;
 elsif op='unpublish' and r.status='published' then
   update app_releases set status='archived' where id=rid;
 elsif op='edit' then
   update app_releases set version=coalesce(changes->>'version',version),release_notes=coalesce(changes->>'releaseNotes',release_notes) where id=rid;
 elsif op='delete' then
   update app_releases set status=case when verified_at is null then 'failed' else 'archived' end,deleted_at=now(),lease=null,lease_until=null where id=rid;
 elsif op='complete' and r.status='uploading' then
   update app_releases set status='processing',sha256=changes->>'sha256',uploaded_at=now(),upload_id=null where id=rid;
 else raise exception 'invalid release transition'; end if;
end $$;

create function public.claim_installer() returns setof public.app_releases language sql set search_path=public,pg_temp as $$
 update app_releases set lease=gen_random_uuid(),lease_until=now()+interval '1 hour'
 where id=(select id from app_releases where purged_at is null and
 (lease_until is null or lease_until<now()) and
 (deleted_at is not null or status='processing' or (status='uploading' and created_at<now()-interval '24 hours'))
 order by lease_until nulls first,created_at for update skip locked limit 1)
 returning *;
$$;

create function public.download_allowed(visitor_id text, ceiling int) returns boolean language plpgsql set search_path=public,pg_temp as $$
declare b bigint:=floor(extract(epoch from now())/60); n int;
begin
 insert into download_limits values(visitor_id,b,1)
 on conflict(visitor) do update set bucket=b,hits=case when download_limits.bucket=b then download_limits.hits+1 else 1 end returning hits into n;
 if random()<0.01 then delete from download_limits where bucket<b-5; end if;
 return n<=ceiling;
end $$;

create function public.record_download(rid uuid, site text) returns boolean language plpgsql set search_path=public,pg_temp as $$
declare r app_releases;
begin
 update app_releases set download_count=download_count+1 where id=rid and status='published' returning * into r;
 if not found then return false; end if;
 insert into download_daily values((now() at time zone 'UTC')::date,r.platform,r.version,left(site,253),1)
 on conflict(day,platform,version,referrer) do update set requests=download_daily.requests+1;
 return true;
end $$;

create function public.download_summary() returns jsonb language sql stable set search_path=public,pg_temp as $$
 with d as (select (now() at time zone 'UTC')::date as today)
 select jsonb_build_object(
 'total',coalesce(sum(requests),0),
 'today',coalesce(sum(requests) filter(where day=today),0),
 'week',coalesce(sum(requests) filter(where day>=date_trunc('week',today::timestamp)),0),
 'month',coalesce(sum(requests) filter(where day>=date_trunc('month',today::timestamp)),0),
 'platforms',(select jsonb_object_agg(platform,n) from (select platform,sum(requests) n from download_daily group by platform) x),
 'versions',(select jsonb_object_agg(label,n) from (select platform||' '||version label,sum(requests) n from download_daily group by 1) x),
 'referrers',(select jsonb_object_agg(referrer,n) from (select referrer,sum(requests) n from download_daily group by 1 order by 2 desc limit 20) x),
 'daily',(select jsonb_object_agg(day,n) from (select day,sum(requests) n from download_daily,d where day>=today-29 group by day) x)
 ) from download_daily,d;
$$;

revoke execute on function public.manage_release(uuid,text,text,jsonb),public.claim_installer(),public.download_allowed(text,int),public.record_download(uuid,text),public.download_summary(),public.release_change() from public,anon,authenticated;
grant execute on function public.manage_release(uuid,text,text,jsonb),public.claim_installer(),public.download_allowed(text,int),public.record_download(uuid,text),public.download_summary() to service_role;
commit;
