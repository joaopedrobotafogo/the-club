-- Upload com "substituir" precisa enxergar o arquivo antigo
create policy "escudo: todos leem" on storage.objects for select to authenticated using (bucket_id = 'crests');
