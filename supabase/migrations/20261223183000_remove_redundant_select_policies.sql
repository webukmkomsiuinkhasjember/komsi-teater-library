-- Remove redundant SELECT policies without changing effective access.
-- profiles: public SELECT already grants read access to profile cards, including own profile.
drop policy if exists "Users can read own profile" on public.profiles;

-- favorites: the ALL policy already grants SELECT with the exact same user_id predicate.
drop policy if exists "Members read own favorites" on public.theatre_script_favorites;
