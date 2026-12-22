-- Add indexes for foreign-key lookups used by member feeds, notifications, and archive filtering.
create index if not exists theatre_member_follows_following_id_idx
  on public.theatre_member_follows (following_id);
create index if not exists theatre_member_notifications_actor_id_idx
  on public.theatre_member_notifications (actor_id);
create index if not exists theatre_member_notifications_comment_id_idx
  on public.theatre_member_notifications (comment_id);
create index if not exists theatre_member_notifications_script_id_idx
  on public.theatre_member_notifications (script_id);
create index if not exists theatre_profile_views_visitor_id_idx
  on public.theatre_profile_views (visitor_id);
create index if not exists theatre_script_favorites_user_id_idx
  on public.theatre_script_favorites (user_id);
create index if not exists theatre_script_likes_user_id_idx
  on public.theatre_script_likes (user_id);
create index if not exists theatre_scripts_category_id_idx
  on public.theatre_scripts (category_id);
create index if not exists theatre_scripts_created_by_idx
  on public.theatre_scripts (created_by);
create index if not exists theatre_view_events_script_id_idx
  on public.theatre_view_events (script_id);
