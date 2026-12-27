begin;
-- O diretor de futebol também mexe na escalação do clube (Vestiário): salvar, voltar ao automático e ver o botão.
-- Continua só do treinador/presidente: trocas e estilo durante o jogo, conversa do intervalo, funções do time e salários.
do $$
declare f text; d text; a text := 'array[''treinador'']'; n int;
begin
  foreach f in array array['set_club_lineup(text,uuid[],uuid[],text[],jsonb)', 'reset_club_lineup()', 'lineup_view(uuid)'] loop
    d := pg_get_functiondef(f::regprocedure);
    n := (length(d) - length(replace(d, a, ''))) / length(a);
    if n <> 1 then raise exception '% mudou: conferir antes de aplicar', f; end if;
    d := replace(d, a, 'array[''treinador'',''diretor'']');
    execute replace(d, 'Só o treinador pode mudar a escalação', 'Só o treinador, o diretor ou o presidente mudam a escalação');
  end loop;
end $$;
commit;
