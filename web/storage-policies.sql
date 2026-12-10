create policy "Users upload to their own works folder"
on storage.objects
for insert
to authenticated
with check (
    bucket_id = 'works'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Users can view their own works folder"
on storage.objects
for select
to authenticated
using (
    bucket_id = 'works'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
);

create policy "Users delete from their own works folder"
on storage.objects
for delete
to authenticated
using (
    bucket_id = 'works'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
);
