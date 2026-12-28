begin;
-- Estilo do estádio do clube: a partida jogada usa o do time da casa. Escolhido na Diretoria.
alter table public.clubs add column if not exists stadium_style text not null default 'padrao'
  constraint clubs_stadium_style_ok check (stadium_style in ('padrao', 'olimpico', 'argentino'));

create or replace function public.set_stadium_style(p_club uuid, p_style text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare v_nome text;
begin
  if not has_club_role(p_club, array['presidente','diretor']) then raise exception 'Só presidente ou diretor escolhem o estádio'; end if;
  v_nome := case p_style when 'padrao' then 'Padrão' when 'olimpico' then 'Olímpico' when 'argentino' then 'Argentino' end;
  if v_nome is null then raise exception 'Estádio desconhecido'; end if;
  update clubs set stadium_style = p_style where id = p_club and stadium_style <> p_style;
  if found then perform log_history(p_club, my_player_id(), 'clube_editado', 'Estilo do estádio: ' || v_nome); end if;
end $$;
revoke all on function public.set_stadium_style(uuid, text) from public, anon;
grant execute on function public.set_stadium_style(uuid, text) to authenticated;
commit;
