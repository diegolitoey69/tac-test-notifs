-- =====================================================================
-- TAC : version 6.3 (le Charbonneur de la semaine, les badges d'une semaine)
-- À coller dans Supabase > SQL Editor > New query, puis Run.
-- À lancer après palier6-2.sql. Peut être relancé sans risque.
-- Aucun XP, aucun badge et aucune séance ne changent.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. « TAC de la semaine » devient « Charbonneur de la semaine »
--    Même fonction que dans palier5.sql, seuls les 2 textes changent.
--    Le code interne reste « tac_semaine ».
-- ---------------------------------------------------------------------
create or replace function public.tac_groupe_tick()
returns void language plpgsql security definer set search_path = '' as $$
declare v_mon date := date_trunc('week', now() at time zone 'Europe/Paris')::date; r record; v_id bigint;
begin
  perform public.tac_clore_defis(null);
  for r in
    select t.id as team_id, w.user_id, w.xp
      from public.teams t cross join lateral public.tac_classement(t.id, v_mon - 7) w
     where w.rang = 1 and w.xp > 0
       and not exists (select 1 from public.feed_events e where e.team_id = t.id and e.cle = 'tac_semaine:' || (v_mon - 7))
  loop
    insert into public.feed_events (team_id, user_id, kind, cle, title, data)
    values (r.team_id, r.user_id, 'tac_semaine', 'tac_semaine:' || (v_mon - 7), 'Charbonneur de la semaine', jsonb_build_object('xp', r.xp))
    on conflict (team_id, cle) do nothing returning id into v_id;
    if v_id is not null then
      insert into public.notifications (user_id, team_id, kind, cle, title, body, url, push_status)
      values (r.user_id, r.team_id, 'tac_semaine', 'tac_semaine:' || (v_mon - 7), '👑 Tu es le Charbonneur de la semaine',
              r.xp || ' XP la semaine dernière, personne n''a fait mieux. Couronne à garder jusqu''à lundi.', '#/classement', 'silence')
      on conflict (user_id, cle) where cle is not null do nothing;
    end if;
  end loop;
end;
$$;
revoke execute on function public.tac_groupe_tick() from public, anon, authenticated;

-- Les annonces déjà envoyées prennent aussi le nouveau nom
update public.feed_events   set title = 'Charbonneur de la semaine' where kind = 'tac_semaine' and title = 'TAC de la semaine';
update public.notifications set title = '👑 Tu es le Charbonneur de la semaine' where kind = 'tac_semaine' and title = '👑 Tu es le TAC de la semaine';

-- ---------------------------------------------------------------------
-- 2. Les badges d'une semaine : qui a eu quoi
--    Ouvert depuis le fil. Réservé aux membres de l'équipe.
-- ---------------------------------------------------------------------
create or replace function public.team_badges(p_team uuid, p_monday date)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  return (select coalesce(json_agg(json_build_object('user_id', w.user_id, 'badge', w.badge)), '[]')
            from public.weekly_badges w
            join public.team_members m on m.team_id = w.team_id and m.user_id = w.user_id
           where w.team_id = p_team and w.monday = p_monday);
end;
$$;
revoke execute on function public.team_badges(uuid, date) from public, anon, authenticated;
grant execute on function public.team_badges(uuid, date) to authenticated;

-- L'appli voit les nouveautés tout de suite
notify pgrst, 'reload schema';

-- Fin de la version 6.3. Supabase affiche cette ligne :
select '✅ Version 6.3 installée : place au Charbonneur de la semaine.' as "État de la version 6.3";
