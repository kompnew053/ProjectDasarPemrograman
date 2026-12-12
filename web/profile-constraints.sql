-- Nama tampilan boleh sama untuk pengguna berbeda.
-- Hanya username yang tetap menjadi identitas unik galeri.
do $$
declare
    constraint_record record;
begin
    for constraint_record in
        select constraint_name
        from information_schema.table_constraints
        where table_schema = 'public'
          and table_name = 'gallery_profiles'
          and constraint_type = 'UNIQUE'
          and constraint_name in (
              select constraint_name
              from information_schema.constraint_column_usage
              where table_schema = 'public'
                and table_name = 'gallery_profiles'
                and column_name = 'display_name'
          )
    loop
        execute format(
            'alter table public.gallery_profiles drop constraint %I',
            constraint_record.constraint_name
        );
    end loop;
end $$;

-- Pastikan username tetap unik.
create unique index if not exists gallery_profiles_username_key
    on public.gallery_profiles(username);

-- Foto profil disimpan sebagai path pada bucket avatars.
alter table public.gallery_profiles
    add column if not exists avatar_path text;

-- Deskripsi / bio artist ditampilkan di header galeri.
alter table public.gallery_profiles
    add column if not exists bio text;

notify pgrst, 'reload schema';
