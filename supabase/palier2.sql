-- =====================================================================
--  TAC (Tous au Charbon) : base de données, PALIER 2 (séances et XP)
--  À lancer APRÈS palier1.sql (il doit déjà avoir tourné une fois).
--  À coller en une fois dans Supabase > SQL Editor > New query > Run.
--  Relancer ce script met à jour sans rien perdre.
--
--  Ce que crée ce script :
--    activities      chaque séance faite (guidée, version courte ou saisie libre),
--                    avec la durée, le ressenti (1 à 5) et les XP gagnés
--    checkins        la forme du jour (fatigue de 1 à 5), une fois par jour
--    member_status   le mode « en vrac » (indisponible) : le coach voit
--                    seulement « indispo », jamais la raison (elle n'est pas demandée)
--    + dans teams    l'exigence choisie par le coach (tranquille, serieux, ambition),
--                    les jours d'entraînement, le jour de match habituel
--                    et le jour de match de la semaine en cours
--
--  Le barème XP est calculé ICI, dans la base, pas dans l'appli :
--  personne ne peut se donner des XP en bricolant son téléphone.
--    - séance complète                                  : +50 XP
--    - version courte, ou saisie libre de moins de 20 min : +30 XP
--    - plafond selon l'exigence choisie par le coach (semaine = lundi → dimanche,
--      heure de Paris). Au-delà, la séance est notée mais rapporte 0 XP :
--        tranquille : 1 séance payée par jour, 3 par semaine (objectif 2)
--        serieux    : 1 par jour, 4 par semaine (objectif 3)
--        ambition   : 2 par jour, 6 par semaine (objectif 4 à 5)
--    - niveaux sans fin : pour passer au niveau suivant il faut 100 + 25 × niveau XP
--      (niveau 1 → 2 : 125 XP, niveau 2 → 3 : 150 XP, etc.)
--  Pour changer le barème : modifier les chiffres dans log_activity (partie 2)
--  et dans js/app.js (cherche XP_RULES), puis relancer ce script.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. LES TABLES
-- ---------------------------------------------------------------------

create table if not exists public.activities (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('guidee','courte','libre')),
  session_key  text check (session_key is null or session_key ~ '^[A-Za-z0-9_-]{1,20}$'),  -- ex. C3 (séance du catalogue)
  pillar       text not null check (pillar in ('cardio','renfo','mobilite')),
  title        text not null check (char_length(trim(title)) between 1 and 60),
  minutes      integer not null check (minutes between 1 and 300),
  distance_km  numeric(5,2) check (distance_km is null or distance_km between 0 and 100),
  ressenti     integer not null check (ressenti between 1 and 5),  -- 1 = facile, 5 = j'ai cru mourir
  xp           integer not null default 0 check (xp >= 0),
  xp_note      text check (xp_note in ('plafond_jour','plafond_semaine')),
  done_at      timestamptz not null default now()
);
create index if not exists activities_team_user_idx on public.activities (team_id, user_id, done_at desc);

create table if not exists public.checkins (
  team_id     uuid not null references public.teams (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  day         date not null,
  fatigue     integer not null check (fatigue between 1 and 5),   -- 1 = frais, 5 = épuisé
  created_at  timestamptz not null default now(),
  primary key (team_id, user_id, day)
);

create table if not exists public.member_status (
  team_id            uuid not null references public.teams (id) on delete cascade,
  user_id            uuid not null references auth.users (id) on delete cascade,
  unavailable_since  timestamptz,           -- rempli = « en vrac », vide = disponible
  updated_at         timestamptz not null default now(),
  primary key (team_id, user_id)
);


-- Réglages de l'équipe, choisis par le coach (jours : 1 = lundi … 7 = dimanche)
alter table public.teams add column if not exists exigence text not null default 'tranquille'
  check (exigence in ('tranquille','serieux','ambition'));
alter table public.teams add column if not exists training_days smallint[] not null default '{1,3}';
alter table public.teams add column if not exists match_day smallint check (match_day between 1 and 7);
alter table public.teams add column if not exists week_match_monday date;     -- semaine où le coach a changé le jour de match
alter table public.teams add column if not exists week_match_day smallint check (week_match_day between 1 and 7);  -- vide = pas de match
alter table public.teams add column if not exists settings_at timestamptz;    -- vide = le coach n'a pas encore réglé son calendrier


-- ---------------------------------------------------------------------
-- 2. LES FONCTIONS (appelées par l'appli)
-- ---------------------------------------------------------------------

-- Le niveau qui correspond à un total d'XP (niveau 1 au départ)
create or replace function public.tac_level(p_xp integer)
returns integer language plpgsql immutable set search_path = '' as $$
declare
  v_lvl  integer := 1;
  v_rest integer := greatest(coalesce(p_xp, 0), 0);
begin
  while v_rest >= 100 + 25 * v_lvl loop
    v_rest := v_rest - (100 + 25 * v_lvl);
    v_lvl := v_lvl + 1;
  end loop;
  return v_lvl;
end;
$$;

-- Enregistre une séance et calcule les XP (barème en tête du fichier).
-- Renvoie : XP gagnés, raison si 0, total, niveau avant / après, séances de la semaine.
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

  select count(*) filter (where (done_at at time zone 'Europe/Paris')::date = v_today),
         count(*) filter (where (done_at at time zone 'Europe/Paris') >= v_week)
    into v_day_n, v_week_n
    from public.activities
   where team_id = p_team and user_id = v_uid and xp > 0
     and done_at > now() - interval '8 days';

  select coalesce(sum(xp), 0) into v_before
    from public.activities where team_id = p_team and user_id = v_uid;

  -- Les plafonds dépendent de l'exigence choisie par le coach
  select exigence into v_exig from public.teams where id = p_team;
  v_max_d := case v_exig when 'ambition' then 2 else 1 end;
  v_max_w := case v_exig when 'ambition' then 6 when 'serieux' then 4 else 3 end;

  -- Le barème
  v_xp := case
            when p_kind = 'guidee' then 50
            when p_kind = 'libre' and p_minutes >= 20 then 50
            else 30
          end;
  if v_week_n >= v_max_w then v_xp := 0; v_note := 'plafond_semaine';
  elsif v_day_n >= v_max_d then v_xp := 0; v_note := 'plafond_jour';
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
    'week_count', v_week_n + case when v_xp > 0 then 1 else 0 end);
end;
$$;

-- XP et niveau de chaque membre de l'équipe (pour le Vestiaire et l'espace coach).
-- Ne donne que des totaux : le détail des séances reste entre le joueur et son coach.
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

-- Le coach règle son équipe : exigence, jours d'entraînement, jour de match habituel
create or replace function public.set_team_settings(p_team uuid, p_exigence text, p_training_days smallint[], p_match_day smallint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if p_exigence not in ('tranquille','serieux','ambition') then raise exception 'EXIGENCE_INVALIDE'; end if;
  if exists (select 1 from unnest(coalesce(p_training_days, '{}')) d where d not between 1 and 7) then raise exception 'JOUR_INVALIDE'; end if;
  update public.teams
     set exigence = p_exigence,
         training_days = (select coalesce(array_agg(distinct d order by d), '{}') from unnest(coalesce(p_training_days, '{}')) d),
         match_day = p_match_day,
         settings_at = now()
   where id = p_team;
end;
$$;

-- « Match ce week-end » : le coach donne le jour de match de la semaine en cours
-- (p_day vide = pas de match cette semaine). La semaine suivante, on revient au jour habituel.
create or replace function public.set_week_match(p_team uuid, p_day smallint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if p_day is not null and p_day not between 1 and 7 then raise exception 'JOUR_INVALIDE'; end if;
  update public.teams
     set week_match_monday = date_trunc('week', now() at time zone 'Europe/Paris')::date,
         week_match_day = p_day
   where id = p_team;
end;
$$;

-- La forme du jour (fatigue 1 à 5). Une seule par jour : la dernière réponse compte.
create or replace function public.checkin(p_team uuid, p_fatigue integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'PAS_CONNECTE'; end if;
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  if p_fatigue is null or p_fatigue not between 1 and 5 then raise exception 'FATIGUE_INVALIDE'; end if;
  insert into public.checkins (team_id, user_id, day, fatigue)
  values (p_team, auth.uid(), (now() at time zone 'Europe/Paris')::date, p_fatigue)
  on conflict (team_id, user_id, day) do update set fatigue = excluded.fatigue, created_at = now();
end;
$$;

-- « Je suis en vrac » (p_on = true) ou « Je suis de retour » (p_on = false)
create or replace function public.set_unavailable(p_team uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'PAS_CONNECTE'; end if;
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  insert into public.member_status (team_id, user_id, unavailable_since, updated_at)
  values (p_team, auth.uid(), case when p_on then now() end, now())
  on conflict (team_id, user_id) do update
    set unavailable_since = case when p_on then coalesce(public.member_status.unavailable_since, now()) end,
        updated_at = now();
end;
$$;


-- ---------------------------------------------------------------------
-- 3. QUI A LE DROIT DE QUOI (droits d'accès + règles RLS)
-- ---------------------------------------------------------------------

revoke all on public.activities, public.checkins, public.member_status from anon, authenticated;
-- Lire : oui (filtré par les règles plus bas). Écrire : seulement via les fonctions.
grant select on public.activities, public.checkins, public.member_status to authenticated;
-- Effacer une séance notée par erreur (la sienne uniquement)
grant delete on public.activities to authenticated;

revoke execute on function
  public.tac_level(integer),
  public.log_activity(uuid, text, text, text, text, integer, numeric, integer),
  public.team_levels(uuid), public.checkin(uuid, integer), public.set_unavailable(uuid, boolean),
  public.set_team_settings(uuid, text, smallint[], smallint), public.set_week_match(uuid, smallint)
  from public, anon;
grant execute on function
  public.tac_level(integer),
  public.log_activity(uuid, text, text, text, text, integer, numeric, integer),
  public.team_levels(uuid), public.checkin(uuid, integer), public.set_unavailable(uuid, boolean),
  public.set_team_settings(uuid, text, smallint[], smallint), public.set_week_match(uuid, smallint)
  to authenticated;

alter table public.activities    enable row level security;
alter table public.checkins      enable row level security;
alter table public.member_status enable row level security;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('activities','checkins','member_status')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- ACTIVITIES : mes séances + celles de mes joueurs si je suis coach de l'équipe
create policy "séances: moi ou mon coach" on public.activities for select to authenticated
  using (user_id = auth.uid() or public.is_team_coach(team_id));
create policy "séances: effacer la mienne" on public.activities for delete to authenticated
  using (user_id = auth.uid());

-- CHECKINS : ma forme du jour + celle de mes joueurs si je suis coach
create policy "forme: moi ou mon coach" on public.checkins for select to authenticated
  using (user_id = auth.uid() or public.is_team_coach(team_id));

-- MEMBER_STATUS : « en vrac » visible par moi et mon coach seulement (jamais les coéquipiers)
create policy "dispo: moi ou mon coach" on public.member_status for select to authenticated
  using (user_id = auth.uid() or public.is_team_coach(team_id));

-- Fin du palier 2. Si tout s'est bien passé, Supabase affiche "Success. No rows returned".
