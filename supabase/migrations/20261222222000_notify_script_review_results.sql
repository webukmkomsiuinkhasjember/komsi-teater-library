alter table public.theatre_member_notifications
  drop constraint if exists theatre_member_notifications_notification_type_check;
alter table public.theatre_member_notifications
  add constraint theatre_member_notifications_notification_type_check
  check (notification_type in ('script_like','member_follow','script_comment','comment_reply','submission_approved','submission_rejected'));

create or replace function public.notify_theatre_submission_status()
returns trigger language plpgsql security definer set search_path = public
as $$
declare kind text;
begin
  if new.created_by is null or new.submission_status is not distinct from old.submission_status then return new; end if;
  if new.submission_status = 'approved' then kind := 'submission_approved';
  elsif new.submission_status = 'rejected' then kind := 'submission_rejected';
  else return new; end if;
  if (select auth.uid()) is distinct from new.created_by then
    insert into public.theatre_member_notifications(recipient_id,actor_id,notification_type,script_id)
    values(new.created_by,(select auth.uid()),kind,new.id);
  end if;
  return new;
end;
$$;
revoke execute on function public.notify_theatre_submission_status() from public, anon, authenticated;
drop trigger if exists theatre_submission_status_notification on public.theatre_scripts;
create trigger theatre_submission_status_notification after update of submission_status on public.theatre_scripts
for each row execute function public.notify_theatre_submission_status();
