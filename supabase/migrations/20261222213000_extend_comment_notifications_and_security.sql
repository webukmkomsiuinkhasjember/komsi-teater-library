alter table public.theatre_member_notifications
  add column if not exists comment_id uuid references public.theatre_comments(id) on delete cascade;

alter table public.theatre_member_notifications
  drop constraint if exists theatre_member_notifications_notification_type_check;
alter table public.theatre_member_notifications
  add constraint theatre_member_notifications_notification_type_check
  check (notification_type in ('script_like','member_follow','script_comment','comment_reply'));

drop policy if exists "Members insert comments" on public.theatre_comments;
drop policy if exists "Public can add comments for review" on public.theatre_comments;
create policy "Public can add comments for review"
on public.theatre_comments for insert to anon, authenticated
with check (
  status = 'pending'
  and exists (
    select 1 from public.theatre_scripts s
    where s.id = theatre_comments.script_id
      and s.is_published = true
      and s.submission_status = 'approved'
  )
  and (
    parent_id is null
    or exists (
      select 1 from public.theatre_comments parent
      where parent.id = theatre_comments.parent_id
        and parent.script_id = theatre_comments.script_id
        and parent.status = 'approved'
    )
  )
  and ((select auth.uid()) is null or author_id = (select auth.uid()))
);

drop policy if exists "Members update own comments" on public.theatre_comments;
create policy "Members update own pending comments"
on public.theatre_comments for update to authenticated
using (author_id = (select auth.uid()) and status = 'pending')
with check (author_id = (select auth.uid()) and status = 'pending');

create or replace function public.notify_theatre_comment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare recipient uuid; kind text;
begin
  if new.author_id is null then return new; end if;
  if new.parent_id is not null then
    select author_id into recipient from public.theatre_comments
    where id = new.parent_id and script_id = new.script_id;
    kind := 'comment_reply';
  else
    select created_by into recipient from public.theatre_scripts where id = new.script_id;
    kind := 'script_comment';
  end if;
  if recipient is not null and recipient <> new.author_id then
    insert into public.theatre_member_notifications
      (recipient_id, actor_id, notification_type, script_id, comment_id)
    values (recipient, new.author_id, kind, new.script_id, new.id);
  end if;
  return new;
end;
$$;
revoke execute on function public.notify_theatre_comment() from public, anon, authenticated;
drop trigger if exists theatre_comment_notification on public.theatre_comments;
create trigger theatre_comment_notification after insert on public.theatre_comments
for each row execute function public.notify_theatre_comment();

create index if not exists theatre_notifications_recipient_created_idx
  on public.theatre_member_notifications(recipient_id, created_at desc);
create index if not exists theatre_comments_script_parent_created_idx
  on public.theatre_comments(script_id, parent_id, created_at);
