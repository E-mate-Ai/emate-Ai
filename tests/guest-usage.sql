-- Run after the guest usage migration in a disposable Postgres database.
begin;
set local role service_role;
do $$
declare
  guest uuid := gen_random_uuid();
  first_request uuid := gen_random_uuid();
  second_request uuid := gen_random_uuid();
begin
  assert public.guest_chat_credit(guest,first_request,'reserve',1)=0;
  assert public.guest_chat_credit(guest,second_request,'reserve',1)=-1;
  perform public.guest_chat_credit(guest,first_request,'release',1);
  assert public.guest_chat_credit(guest,second_request,'reserve',1)=0;
  perform public.guest_chat_credit(guest,second_request,'commit',1);
  perform public.guest_chat_credit(guest,second_request,'commit',1);
  perform public.guest_chat_credit(guest,second_request,'release',1);
  assert public.guest_chat_credit(guest,first_request,'reserve',1)=-1;
  assert public.guest_chat_credit(gen_random_uuid(),first_request,'reserve',1)=0;
end;
$$;
rollback;
