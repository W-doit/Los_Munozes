-- Políticas solo para el bucket de fotos de Los Muñozes.
-- No modifica el bucket progress-photos de la otra app.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'los-munozes-fotos',
  'los-munozes-fotos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "munozes fotos read" on storage.objects;
drop policy if exists "munozes fotos insert" on storage.objects;
drop policy if exists "munozes fotos update" on storage.objects;

create policy "munozes fotos read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'los-munozes-fotos');

create policy "munozes fotos insert"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id = 'los-munozes-fotos');

create policy "munozes fotos update"
  on storage.objects for update
  to anon, authenticated
  using (bucket_id = 'los-munozes-fotos')
  with check (bucket_id = 'los-munozes-fotos');
