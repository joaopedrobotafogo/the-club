-- Projetos novos da Supabase não dão acesso automático às tabelas pela API.
-- Leitura liberada para logados (a RLS de cada tabela continua decidindo o que cada um vê).
grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
-- Escritas diretas que o app faz (o resto passa pelas funções do jogo)
grant insert on locker_messages to authenticated;
grant update on profiles to authenticated;
alter default privileges in schema public grant select on tables to authenticated;
