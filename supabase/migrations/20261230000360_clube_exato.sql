-- Casamento de clube da planilha exato (Botafogo, Botafogo-SP e Botafogo-PB são clubes diferentes) — aplicado no banco em 16/12.
create or replace function club_ok(p_sheet text, p_db text) returns boolean language sql immutable as $$
select norm_txt(replace(p_db, '-', ' ')) = case norm_txt(replace(p_sheet, '-', ' '))
when 'athletico pr' then 'athletico paranaense' when 'atletico mg' then 'atletico mineiro' when 'atletico go' then 'atletico goianiense'
when 'america mg' then 'america mineiro' when 'sport' then 'sport recife' when 'operario pr' then 'operario ferroviario'
when 'athletic' then 'athletic club' else norm_txt(replace(p_sheet, '-', ' ')) end $$;
-- apply_calibracao e sheet_fuzzy passaram a usar "club_ok(s.club, c.name)" no lugar do like pelo nome do clube.
