-- =====================================================================
-- TAC : version 6.2 (XP des autres sports, textes de la mobilité)
-- À coller dans Supabase > SQL Editor > New query, puis Run.
-- À lancer après palier6.sql et palier6-1.sql. Peut être relancé sans risque.
-- Aucune donnée n'est modifiée : les XP déjà gagnés ne bougent pas.
--
-- Sport fait hors de l'appli, selon la durée :
--    moins de 20 min : 30 XP     de 20 à 44 min  : 50 XP
--    de 45 à 74 min  : 60 XP     75 min et plus  : 70 XP
-- Les plafonds par jour et par semaine restent les mêmes. La mobilité aussi (20, 10, puis 0).
-- Pour changer le barème : ici, ET dans XP_LIBRE (js/app.js), qui l'affiche.
-- =====================================================================

create or replace function public.tac_xp_libre(p_minutes integer)
returns integer language sql immutable set search_path = '' as $$
  select case when p_minutes >= 75 then 70 when p_minutes >= 45 then 60 when p_minutes >= 20 then 50 else 30 end;
$$;
revoke execute on function public.tac_xp_libre(integer) from public, anon, authenticated;

-- Même fonction que dans palier6.sql. Un seul changement : la ligne « libre ».
create or replace function public.log_activity(
  p_team uuid, p_kind text, p_session text, p_pillar text, p_title text,
  p_minutes integer, p_distance numeric, p_ressenti integer)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_uid    uuid := auth.uid();
  v_now    timestamp := now() at time zone 'Europe/Paris';      -- l'heure de Paris
  v_week   timestamp := date_trunc('week', v_now);               -- lundi 0 h
  v_today  date := v_now::date;
  v_day_n  integer;
  v_week_n integer;
  v_mob_n  integer;
  v_before integer;
  v_xp     integer;
  v_note   text := null;
  v_exig   text;
  v_max_d  integer;
  v_max_w  integer;
begin
  if v_uid is null then raise exception 'PAS_CONNECTE'; end if;
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  if p_kind not in ('guidee','courte','libre') then raise exception 'SEANCE_INVALIDE'; end if;
  if p_minutes is null or p_minutes < 1 or p_minutes > 300 then raise exception 'DUREE_INVALIDE'; end if;
  if p_kind = 'libre' and p_minutes < 5 then raise exception 'DUREE_INVALIDE'; end if;

  -- Double appui sur le bouton : la même séance dans les 2 dernières minutes est ignorée
  if exists (select 1 from public.activities
             where team_id = p_team and user_id = v_uid and kind = p_kind
               and coalesce(session_key, '') = coalesce(p_session, '')
               and title = trim(p_title)
               and done_at > now() - interval '2 minutes') then
    raise exception 'DOUBLON';
  end if;

  -- Séances renfo/cardio payées aujourd'hui et cette semaine (la mobilité n'entre pas dans le plafond)
  select count(*) filter (where (done_at at time zone 'Europe/Paris')::date = v_today and pillar <> 'mobilite'),
         count(*) filter (where (done_at at time zone 'Europe/Paris') >= v_week and pillar <> 'mobilite'),
         count(*) filter (where (done_at at time zone 'Europe/Paris')::date = v_today and pillar = 'mobilite')
    into v_day_n, v_week_n, v_mob_n
    from public.activities
   where team_id = p_team and user_id = v_uid and xp > 0
     and done_at > now() - interval '8 days';

  v_before := public.tac_xp_total(p_team, v_uid);

  if p_pillar = 'mobilite' then
    -- Prendre soin de son corps : 20 XP la 1re du jour, 10 la 2e, puis 0
    v_xp := case v_mob_n when 0 then 20 when 1 then 10 else 0 end;
    if v_xp = 0 then v_note := 'plafond_mobilite'; end if;
  else
    -- Les plafonds renfo/cardio dépendent de l'exigence choisie par le coach
    select exigence into v_exig from public.teams where id = p_team;
    v_max_d := case v_exig when 'ambition' then 2 else 1 end;
    v_max_w := case v_exig when 'ambition' then 6 when 'serieux' then 4 else 3 end;

    v_xp := case
              when p_kind = 'guidee' then 50
              when p_kind = 'libre' then public.tac_xp_libre(p_minutes)
              else 30
            end;
    if v_week_n >= v_max_w then v_xp := 0; v_note := 'plafond_semaine';
    elsif v_day_n >= v_max_d then v_xp := 0; v_note := 'plafond_jour';
    end if;
  end if;

  insert into public.activities (team_id, user_id, kind, session_key, pillar, title,
                                 minutes, distance_km, ressenti, xp, xp_note)
  values (p_team, v_uid, p_kind, nullif(trim(coalesce(p_session, '')), ''), p_pillar,
          left(trim(p_title), 60), p_minutes, p_distance, p_ressenti, v_xp, v_note);

  return json_build_object(
    'xp', v_xp,
    'note', v_note,
    'total', v_before + v_xp,
    'level_before', public.tac_level(v_before),
    'level_after', public.tac_level(v_before + v_xp),
    'week_count', v_week_n + case when v_xp > 0 and p_pillar <> 'mobilite' then 1 else 0 end);
end;
$$;

-- Même fonction que dans palier4.sql. Seuls 2 textes de mobilité changent (plus d'« étirements »).
create or replace function public.tac_textes(p_kind text)
returns text[] language sql immutable as $$
  select case p_kind
    when 'rappel_titre' then array['🏀 C''est l''heure, {p} !', '🔥 Séance du jour', '⏱️ {p}, 20 minutes ?', '💪 Allez {p} !']
    when 'rappel' then array[
      'Ta séance t''attend. Le canapé, lui, peut attendre.',
      '20 minutes et c''est plié. Go !',
      'Les playoffs se gagnent maintenant. Enfin presque.',
      'Une petite séance et tu dors comme un bébé.',
      'Ton coach regarde. Bon, pas vraiment. Mais vas-y quand même.',
      'Pas d''excuse ce soir : même pas besoin de matos.']
    when 'relance_titre' then array['🛋️ {p}, ça fait 3 jours…', '👀 On t''a perdu, {p} ?', '📣 Allô {p} ?']
    when 'relance' then array[
      'Le canapé commence à prendre ta forme. Une petite séance ?',
      'Même 10 minutes, ça compte. On reprend ?',
      'Pas grave, ça arrive. Le meilleur moment pour reprendre, c''est maintenant.',
      'Ton niveau s''ennuie. Viens le faire monter.']
    when 'veille_titre' then array['🏀 Demain, c''est match !', '⚡ Veille de match, {p}']
    when 'veille' then array[
      '10 minutes d''activation ce soir, et demain t''es une fusée.',
      'On active, on ne se crame pas. Petite séance spéciale veille de match.']
    when 'lendemain_titre' then array['🧊 Lendemain de match', '😮‍💨 Récup du jour, {p}']
    when 'lendemain' then array[
      '15 minutes de récup et tes jambes te disent merci.',
      'Le canapé n''est pas une récup. Viens bouger doucement.']
    when 'objectif_titre' then array['✅ Objectif plié, {p} !', '🏆 Semaine validée']
    when 'objectif' then array[
      'Ton objectif de la semaine est fait. Un peu de mobilité pour le style ?',
      'Semaine validée. Respect. La mobilité rapporte encore des XP.']
    when 'mobilite_titre' then array['🧘 Pause mobilité', '🧘 {p}, 8 minutes ?', '🦵 Tes chevilles t''appellent']
    when 'mobilite' then array[
      'Quelques minutes de mobilité : +20 XP et un corps qui bouge mieux.',
      'Prendre soin de son corps, c''est aussi s''entraîner. Go mobilité.',
      'Mobilité du jour pas encore faite. Les vieux du club te remercieront.',
      'Un peu de réflexes et de mouvement ? Ça paie, et ça fait du bien.']
    else array['TAC'] end;
$$;

-- L'appli voit les nouveautés tout de suite
notify pgrst, 'reload schema';

-- Fin de la version 6.2. Supabase affiche cette ligne :
select '✅ Version 6.2 installée : 1 h de sport rapporte ' || public.tac_xp_libre(60) || ' XP.' as "État de la version 6.2";
