-- Menambahkan kolom medium/alat dan tag pada tabel works.
alter table public.works
    add column if not exists medium text,
    add column if not exists tags text[] not null default '{}';

notify pgrst, 'reload schema';
