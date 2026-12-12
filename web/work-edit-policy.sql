-- Pemilik karya boleh memperbarui metadata maupun mengganti file_path.
drop policy if exists "Users update their own works" on public.works;

create policy "Users update their own works"
on public.works
for update
to authenticated
using (owner_id = (select auth.uid()))
with check (owner_id = (select auth.uid()));
