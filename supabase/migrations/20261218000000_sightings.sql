create table public.sightings (
  id uuid primary key,
  uploader_id uuid not null references auth.users(id),
  latitude double precision not null check (latitude between -85 and 85),
  longitude double precision not null check (longitude between -180 and 180),
  photo_path text not null unique,
  story text check (char_length(story) <= 2000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

alter table public.sightings enable row level security;
revoke all on public.sightings from anon, authenticated;
grant select (id, latitude, longitude, photo_path, story, created_at)
  on public.sightings to anon, authenticated;
grant all on public.sightings to service_role;
create policy "Read published sightings" on public.sightings
  for select to anon, authenticated using (deleted_at is null);
create index sightings_public_feed on public.sightings (created_at desc, id desc)
  where deleted_at is null;
create index sightings_by_contributor on public.sightings (uploader_id, created_at desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('cat-staging', 'cat-staging', false, 20971520,
    array['image/jpeg', 'image/png', 'image/webp']),
  ('cat-photos', 'cat-photos', true, 2097152, array['image/jpeg']);

create policy "Stage photos under your own account" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'cat-staging'
    and name ~ '^[a-f0-9-]{36}/[a-f0-9-]{36}$'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );
