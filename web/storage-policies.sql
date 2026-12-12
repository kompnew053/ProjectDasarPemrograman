drop policy if exists "Users upload to their own works folder" on storage.objects;
create policy "Users upload to their own works folder"
on storage.objects
for insert
to authenticated
with check (
    bucket_id = 'works'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "Users can view their own works folder" on storage.objects;
create policy "Users can view their own works folder"
on storage.objects
for select
to authenticated
using (
    bucket_id = 'works'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "Users delete from their own works folder" on storage.objects;
create policy "Users delete from their own works folder"
on storage.objects
for delete
to authenticated
using (
    bucket_id = 'works'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
);

-- Bucket avatars dibuat sebagai bucket publik agar foto profil dapat ditampilkan
-- di galeri publik. Pola folder tetap membatasi perubahan hanya pada pemilik.
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do update set public = true;

drop policy if exists "Anyone can view avatars" on storage.objects;
create policy "Anyone can view avatars"
on storage.objects
for select
to public
using (bucket_id = 'avatars');

drop policy if exists "Users upload to their own avatars folder" on storage.objects;
create policy "Users upload to their own avatars folder"
on storage.objects
for insert
to authenticated
with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "Users update their own avatars" on storage.objects;
create policy "Users update their own avatars"
on storage.objects
for update
to authenticated
using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
)
with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
);

drop policy if exists "Users delete from their own avatars folder" on storage.objects;
create policy "Users delete from their own avatars folder"
on storage.objects
for delete
to authenticated
using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
);
