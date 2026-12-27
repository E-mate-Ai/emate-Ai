create table public.guest_chat_usage (
  guest_id uuid not null,
  request_id uuid not null,
  created_at timestamptz not null default now(),
  completed boolean not null default false,
  primary key (guest_id, request_id)
);
alter table public.guest_chat_usage enable row level security;
revoke all on public.guest_chat_usage from public, anon, authenticated;
grant select, insert, update, delete on public.guest_chat_usage to service_role;

create function public.guest_chat_credit(g uuid, r uuid, operation text, allowance integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare remaining integer;
begin
  perform pg_advisory_xact_lock(hashtextextended(g::text, 0));
  delete from public.guest_chat_usage where guest_id=g and not completed
    and created_at < now() - interval '10 minutes';
  if operation='reserve' then
    select allowance-count(*) into remaining from public.guest_chat_usage where guest_id=g;
    if remaining<=0 then return -1; end if;
    insert into public.guest_chat_usage(guest_id,request_id) values(g,r);
    return remaining-1;
  elsif operation='commit' then
    update public.guest_chat_usage set completed=true where guest_id=g and request_id=r;
  elsif operation='release' then
    delete from public.guest_chat_usage where guest_id=g and request_id=r and not completed;
  else raise exception 'invalid operation';
  end if;
  return 0;
end;
$$;
revoke all on function public.guest_chat_credit(uuid,uuid,text,integer) from public, anon, authenticated;
grant execute on function public.guest_chat_credit(uuid,uuid,text,integer) to service_role;
