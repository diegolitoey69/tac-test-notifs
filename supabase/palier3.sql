-- =====================================================================
--  TAC (Tous au Charbon) : base de données, PALIER 3 (tableau de bord du coach)
--  À lancer APRÈS palier1.sql et palier2.sql.
--  À coller en une fois dans Supabase > SQL Editor > New query > Run.
--  Relancer ce script met à jour sans rien perdre.
--
--  Ce que crée ce script :
--    coach_notes   les notes privées du coach sur chaque joueur.
--                  Visibles par les coachs de l'équipe SEULEMENT, jamais par le joueur.
--
--    XP mobilité   la mobilité rapporte des XP TOUS LES JOURS, hors plafond :
--                  +20 XP pour la 1re séance de mobilité du jour, +10 pour la 2e,
--                  0 ensuite. Les plafonds renfo/cardio ne changent pas et
--                  ne comptent plus la mobilité.
--
--  Le reste du tableau de bord (séances, forme du jour, « en vrac ») utilise
--  les tables du palier 2, que le coach peut déjà lire.
-- =====================================================================

create table if not exists public.coach_notes (
  team_id     uuid not null references public.teams (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,   -- le joueur
  note        text not null default '' check (char_length(note) <= 2000),
  updated_by  uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (team_id, user_id)
);

-- Le coach enregistre (ou efface, avec un texte vide) sa note sur un joueur
create or replace function public.save_coach_note(p_team uuid, p_user uuid, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if not exists (select 1 from public.team_members where team_id = p_team and user_id = p_user) then
    raise exception 'PAS_DANS_EQUIPE';
  end if;
  insert into public.coach_notes (team_id, user_id, note, updated_by, updated_at)
  values (p_team, p_user, left(coalesce(p_note, ''), 2000), auth.uid(), now())
  on conflict (team_id, user_id)
  do update set note = excluded.note, updated_by = excluded.updated_by, updated_at = now();
end;
$$;

revoke all on public.coach_notes from anon, authenticated;
grant select on public.coach_notes to authenticated;
revoke execute on function public.save_coach_note(uuid, uuid, text) from public, anon;
grant execute on function public.save_coach_note(uuid, uuid, text) to authenticated;

alter table public.coach_notes enable row level security;
drop policy if exists "notes: coachs de l'équipe" on public.coach_notes;
create policy "notes: coachs de l'équipe" on public.coach_notes for select to authenticated
  using (public.is_team_coach(team_id));

-- ---------------------------------------------------------------------
-- XP de la mobilité : tous les jours, hors plafond
-- ---------------------------------------------------------------------
alter table public.activities drop constraint if exists activities_xp_note_check;
alter table public.activities add constraint activities_xp_note_check
  check (xp_note in ('plafond_jour','plafond_semaine','plafond_mobilite'));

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

  select coalesce(sum(xp), 0) into v_before
    from public.activities where team_id = p_team and user_id = v_uid;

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
              when p_kind = 'libre' and p_minutes >= 20 then 50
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

-- (inchangé depuis le palier 2, relancé ici sans risque)
create or replace function public.team_levels(p_team uuid)
returns table (user_id uuid, xp integer, level integer, week_sessions integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  return query
    select m.user_id,
           coalesce(sum(a.xp), 0)::integer,
           public.tac_level(coalesce(sum(a.xp), 0)::integer),
           (count(a.id) filter (where (a.done_at at time zone 'Europe/Paris')
                                      >= date_trunc('week', now() at time zone 'Europe/Paris')))::integer
      from public.team_members m
      left join public.activities a on a.team_id = m.team_id and a.user_id = m.user_id
     where m.team_id = p_team
     group by m.user_id;
end;
$$;

-- Fin du palier 3. Si tout s'est bien passé, Supabase affiche "Success. No rows returned".
