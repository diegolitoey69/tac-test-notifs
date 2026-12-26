-- =====================================================================
--  TAC (Tous au Charbon) : base de données, VERSION 6.1 (présence)
--  À lancer APRÈS palier1.sql à palier6.sql.
--  À coller en une fois dans Supabase > SQL Editor > New query > Run.
--  Relancer ce script met à jour sans rien perdre.
--
--  IMPORTANT : si tu relances un jour palier4, relance palier6-1 juste après
--  (il remplace tac_is_match et tac_day_type pour tenir compte des dates annulées).
--
--  Les rendez-vous ne se saisissent pas : ils viennent des jours d'entraînement
--  et du calendrier des matchs. Ce que crée ce script :
--    teams (colonnes)   heures d'entraînement et de match, heures du résumé du coach.
--    rdv_dates          les exceptions, date par date : une heure à part, ou « annulé ».
--    presences          la réponse de chacun : oui, blesse (vient quand même), non.
--                       « venu » = la correction du coach après coup.
--    rdv_passes         les rendez-vous qui ont vraiment eu lieu (pour les taux).
--    team_presence()    tout ce que l'appli affiche. Les taux sont réservés au coach.
--    tac_presence_tick()  toutes les 5 minutes : prépare les notifs de présence.
--
--  Les notifs (elles partent avec le réveil du palier 4) :
--    Joueur - dimanche 11 h : « Tu viens cette semaine ? » s'il manque une réponse ;
--           - la veille à 19 h : seulement ceux qui n'ont pas répondu.
--    Coach  - résumé : le jour même pour un entraînement, la veille pour un match.
--  Date annulée : dans la cloche seulement, sans sonner.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Les tables
-- ---------------------------------------------------------------------
-- Heures habituelles : { "1": "20:30", "3": "20:30" } (1 = lundi … 7 = dimanche)
alter table public.teams add column if not exists training_times jsonb not null default '{}';
alter table public.teams add column if not exists match_time time;
alter table public.teams add column if not exists resume_entrainement time not null default '12:00';  -- le jour même
alter table public.teams add column if not exists resume_match time not null default '20:00';         -- la veille
-- On compte les présences à partir du lendemain de l'installation
alter table public.teams add column if not exists presence_depuis date not null default ((now() at time zone 'Europe/Paris')::date + 1);

create table if not exists public.rdv_dates (
  team_id  uuid not null references public.teams (id) on delete cascade,
  day      date not null,
  heure    time,                               -- vide = l'heure habituelle
  annule   boolean not null default false,
  primary key (team_id, day)
);

create table if not exists public.presences (
  team_id     uuid not null references public.teams (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  day         date not null,
  reponse     text check (reponse in ('oui','blesse','non')),   -- vide = pas répondu (mais corrigé par le coach)
  venu        boolean,                                          -- vide = le coach n'a rien corrigé
  updated_at  timestamptz not null default now(),
  primary key (team_id, user_id, day)
);
create index if not exists presences_day_idx on public.presences (team_id, day);

create table if not exists public.rdv_passes (
  team_id  uuid not null references public.teams (id) on delete cascade,
  day      date not null,
  kind     text not null check (kind in ('match','entrainement')),
  heure    time,
  primary key (team_id, day)
);

-- Aucun accès direct : l'appli passe par les fonctions plus bas.
alter table public.rdv_dates  enable row level security;
alter table public.presences  enable row level security;
alter table public.rdv_passes enable row level security;
revoke all on public.rdv_dates, public.presences, public.rdv_passes from anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Les rendez-vous, calculés depuis le calendrier
-- ---------------------------------------------------------------------
-- Un seul rendez-vous par jour : si un match tombe un jour d'entraînement, c'est le match.
create or replace function public.tac_rdv(p_team uuid, p_from date, p_to date)
returns table (day date, kind text, heure time, annule boolean)
language sql stable security definer set search_path = '' as $$
  select x.d, x.k,
         coalesce(o.heure, case when x.k = 'match' then t.match_time else (t.training_times ->> x.dow::text)::time end),
         coalesce(o.annule, false)
    from public.teams t
    cross join lateral (
      select g::date as d, extract(isodow from g)::int as dow,
             case when public.tac_match_day(t.id, date_trunc('week', g)::date) = extract(isodow from g)::int then 'match'
                  when extract(isodow from g)::smallint = any (t.training_days) then 'entrainement' end as k
        from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g) x
    left join public.rdv_dates o on o.team_id = t.id and o.day = x.d
   where t.id = p_team and t.settings_at is not null and x.k is not null
   order by x.d;
$$;

-- Le moment où ça commence (les réponses se ferment). Sans heure connue : à minuit, en fin de journée.
create or replace function public.tac_rdv_debut(p_day date, p_heure time)
returns timestamptz language sql stable set search_path = '' as $$
  select (case when p_heure is null then (p_day + 1)::timestamp else p_day + p_heure end) at time zone 'Europe/Paris';
$$;

-- Garde la trace des rendez-vous commencés, même si les jours d'entraînement changent plus tard
create or replace function public.tac_rdv_garder(p_team uuid, p_now timestamptz)
returns void language sql security definer set search_path = '' as $$
  insert into public.rdv_passes (team_id, day, kind, heure)
  select t.id, r.day, r.kind, r.heure
    from public.teams t
    cross join lateral public.tac_rdv(t.id, (p_now at time zone 'Europe/Paris')::date - 3, (p_now at time zone 'Europe/Paris')::date) r
   where t.id = p_team and r.day >= t.presence_depuis and not r.annule and public.tac_rdv_debut(r.day, r.heure) <= p_now
  on conflict do nothing;
$$;

-- Une date annulée redevient un jour normal : l'appli y propose une vraie séance
create or replace function public.tac_annule(p_team uuid, p_day date)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.rdv_dates where team_id = p_team and day = p_day and annule);
$$;

create or replace function public.tac_is_match(p_team uuid, p_day date)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.tac_match_day(p_team, date_trunc('week', p_day)::date) = extract(isodow from p_day), false)
         and not public.tac_annule(p_team, p_day);
$$;

create or replace function public.tac_day_type(p_team uuid, p_day date)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when public.tac_is_match(p_team, p_day) then 'match'
    when public.tac_is_match(p_team, p_day + 1) then 'veille'
    when public.tac_is_match(p_team, p_day - 1) then 'lendemain'
    when extract(isodow from p_day)::smallint = any (coalesce((select training_days from public.teams where id = p_team), '{}'))
         and not public.tac_annule(p_team, p_day) then 'entrainement'
    else 'libre' end;
$$;

-- ---------------------------------------------------------------------
-- 3. Ce que l'appli peut demander
-- ---------------------------------------------------------------------
-- Je réponds (ou je change d'avis), jusqu'au début
create or replace function public.answer_presence(p_team uuid, p_day date, p_reponse text)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'PAS_CONNECTE'; end if;
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  if p_reponse is null or p_reponse not in ('oui','blesse','non') then raise exception 'REPONSE_INVALIDE'; end if;
  if p_day is null or p_day > (now() at time zone 'Europe/Paris')::date + 28 then raise exception 'RDV_INTROUVABLE'; end if;
  select * into r from public.tac_rdv(p_team, p_day, p_day);
  if not found or r.annule then raise exception 'RDV_INTROUVABLE'; end if;
  if public.tac_rdv_debut(r.day, r.heure) <= now() then raise exception 'RDV_COMMENCE'; end if;
  insert into public.presences (team_id, user_id, day, reponse) values (p_team, auth.uid(), p_day, p_reponse)
  on conflict (team_id, user_id, day) do update set reponse = excluded.reponse, updated_at = now();
end;
$$;

-- Tout ce que l'appli affiche : les 4 semaines à venir et qui a répondu quoi.
-- « coach » (taux et rendez-vous passés) est vide pour un joueur.
create or replace function public.team_presence(p_team uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_jour date := (now() at time zone 'Europe/Paris')::date; v_coach json; v_saison date; v_mois date;
begin
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  if public.is_team_coach(p_team) then
    v_mois := date_trunc('month', v_jour)::date;
    v_saison := make_date(extract(year from v_jour)::int - case when extract(month from v_jour) < 8 then 1 else 0 end, 8, 1);   -- 1er août
    v_coach := json_build_object(
      'taux', (select coalesce(json_object_agg(x.user_id, json_build_object('mois', x.m, 'mois_sur', x.ms, 'saison', x.s, 'saison_sur', x.ss)), '{}') from (
          select m.user_id,
                 count(r.day) filter (where r.day >= v_mois and v.la) as m, count(r.day) filter (where r.day >= v_mois) as ms,
                 count(r.day) filter (where v.la) as s, count(r.day) as ss
            from public.team_members m
            left join public.rdv_passes r on r.team_id = m.team_id and r.day >= v_saison and r.day >= (m.joined_at at time zone 'Europe/Paris')::date
            left join public.presences p on p.team_id = m.team_id and p.user_id = m.user_id and p.day = r.day
            cross join lateral (select coalesce(p.venu, p.reponse in ('oui','blesse'), false) as la) v
           where m.team_id = p_team and m.role = 'player' group by m.user_id) x),
      'passes', (select coalesce(json_agg(json_build_object('day', r.day, 'kind', r.kind, 'heure', left(r.heure::text, 5),
                   'gens', (select coalesce(json_object_agg(p.user_id, json_build_object('rep', p.reponse, 'venu', p.venu)), '{}')
                              from public.presences p where p.team_id = p_team and p.day = r.day)) order by r.day desc), '[]')
                   from (select * from public.rdv_passes where team_id = p_team order by day desc limit 12) r));
  end if;
  return json_build_object(
    'rdvs', (select coalesce(json_agg(json_build_object('day', r.day, 'kind', r.kind, 'heure', left(r.heure::text, 5), 'annule', r.annule,
               'debut', public.tac_rdv_debut(r.day, r.heure),
               'gens', (select coalesce(json_object_agg(p.user_id, p.reponse), '{}') from public.presences p
                         where p.team_id = p_team and p.day = r.day and p.reponse is not null)) order by r.day), '[]')
               from public.tac_rdv(p_team, v_jour, v_jour + 28) r),
    'annules', (select coalesce(json_agg(d.day), '[]') from public.rdv_dates d where d.team_id = p_team and d.annule and d.day >= v_jour - 7),
    'reglages', (select json_build_object('entrainement', t.training_times, 'match', left(t.match_time::text, 5),
                   'resume_entrainement', left(t.resume_entrainement::text, 5), 'resume_match', left(t.resume_match::text, 5))
                   from public.teams t where t.id = p_team),
    'coach', v_coach);
end;
$$;

-- Le coach règle les heures habituelles et l'heure de ses résumés (entre 8 h et 21 h 30)
create or replace function public.set_rdv_reglages(p_team uuid, p_entrainement jsonb, p_match time, p_resume_entrainement time, p_resume_match time)
returns void language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if p_resume_entrainement not between '08:00' and '21:30' or p_resume_match not between '08:00' and '21:30' then raise exception 'HEURE_INVALIDE'; end if;
  begin
    select coalesce(jsonb_object_agg(e.key, left((e.value::time)::text, 5)), '{}') into v
      from jsonb_each_text(coalesce(p_entrainement, '{}')) e where e.key ~ '^[1-7]$' and e.value <> '';
  exception when others then raise exception 'HEURE_INVALIDE';
  end;
  update public.teams set training_times = v, match_time = p_match,
         resume_entrainement = coalesce(p_resume_entrainement, resume_entrainement), resume_match = coalesce(p_resume_match, resume_match)
   where id = p_team;
end;
$$;

-- Une heure à part pour une date (p_heure vide = l'heure habituelle)
create or replace function public.set_rdv_heure(p_team uuid, p_day date, p_heure time)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if p_day < (now() at time zone 'Europe/Paris')::date then raise exception 'DATE_INVALIDE'; end if;
  insert into public.rdv_dates (team_id, day, heure) values (p_team, p_day, p_heure)
  on conflict (team_id, day) do update set heure = excluded.heure;
end;
$$;

-- Annuler (ou remettre) tous les rendez-vous entre deux dates. Une seule date : p_from = p_to.
-- Renvoie le nombre de rendez-vous changés. L'équipe le voit dans la cloche, sans sonnerie.
create or replace function public.set_rdv_annule(p_team uuid, p_from date, p_to date, p_annule boolean)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0; v_jour date := (now() at time zone 'Europe/Paris')::date;
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > p_from + 92 then raise exception 'DATE_INVALIDE'; end if;
  for r in
    -- à venir : le calendrier ; passé : ce qui a été gardé, et ce qui avait été annulé
    select x.day, x.kind, x.heure from public.tac_rdv(p_team, greatest(p_from, v_jour), p_to) x where x.annule <> p_annule
    union all
    select x.day, x.kind, x.heure from public.rdv_passes x where p_annule and x.team_id = p_team and x.day between p_from and least(p_to, v_jour - 1)
  loop
    insert into public.rdv_dates (team_id, day, annule) values (p_team, r.day, p_annule)
    on conflict (team_id, day) do update set annule = excluded.annule;
    if p_annule then
      delete from public.rdv_passes where team_id = p_team and day = r.day;
      delete from public.notifications where team_id = p_team and cle in ('presence_rappel:' || r.day, 'presence_resume:' || r.day);
      if r.day >= v_jour and r.day <= v_jour + 7 then
        insert into public.notifications (user_id, team_id, kind, cle, title, body, url, push_status)
        select m.user_id, p_team, 'presence_annule', 'presence_annule:' || r.day,
               '🚫 ' || case r.kind when 'match' then 'Match' else 'Entraînement' end || ' annulé',
               public.tac_maj(public.tac_jour(r.day)) || ' : on ne se voit pas.', '#/presence', 'silence'
          from public.team_members m where m.team_id = p_team and m.user_id <> auth.uid()
        on conflict (user_id, cle) where cle is not null do nothing;
      end if;
    else
      delete from public.notifications where team_id = p_team and cle = 'presence_annule:' || r.day;
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- Le coach corrige après coup : ce joueur était là, ou pas
create or replace function public.set_venu(p_team uuid, p_user uuid, p_day date, p_venu boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if not exists (select 1 from public.team_members where team_id = p_team and user_id = p_user) then raise exception 'PAS_DANS_EQUIPE'; end if;
  if not exists (select 1 from public.rdv_passes where team_id = p_team and day = p_day) then raise exception 'RDV_INTROUVABLE'; end if;
  insert into public.presences (team_id, user_id, day, venu) values (p_team, p_user, p_day, p_venu)
  on conflict (team_id, user_id, day) do update set venu = excluded.venu;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Les notifs
-- ---------------------------------------------------------------------
-- « lundi 4 janvier »
create or replace function public.tac_jour(p_day date)
returns text language sql immutable set search_path = '' as $$
  select (array['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'])[extract(isodow from p_day)::int] || ' ' ||
         case when extract(day from p_day) = 1 then '1er' else extract(day from p_day)::int::text end || ' ' ||
         (array['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'])[extract(month from p_day)::int];
$$;
-- Une majuscule au début
create or replace function public.tac_maj(p_txt text)
returns text language sql immutable set search_path = '' as $$ select upper(left(p_txt, 1)) || substr(p_txt, 2); $$;
-- « 20 h 30 », « 20 h »
create or replace function public.tac_heure(p_heure time)
returns text language sql immutable set search_path = '' as $$
  select extract(hour from p_heure)::int || ' h' || case when extract(minute from p_heure) > 0 then ' ' || to_char(p_heure, 'MI') else '' end;
$$;

-- « 9 présents · 2 blessés qui viennent · 1 absent · 1 sans réponse (Karim) » : les joueurs seulement
create or replace function public.tac_presence_resume(p_team uuid, p_day date)
returns text language sql stable security definer set search_path = '' as $$
  select o || ' présent' || case when o > 1 then 's' else '' end ||
         case when b > 0 then ' · ' || b || case when b > 1 then ' blessés qui viennent' else ' blessé qui vient' end else '' end ||
         ' · ' || n || ' absent' || case when n > 1 then 's' else '' end ||
         case when s > 0 then ' · ' || s || ' sans réponse (' || case when length(qui) > 100 then left(qui, 97) || '…' else qui end || ')' else ' · tout le monde a répondu' end
    from (select count(*) filter (where p.reponse = 'oui') as o, count(*) filter (where p.reponse = 'blesse') as b,
                 count(*) filter (where p.reponse = 'non') as n, count(*) filter (where p.reponse is null) as s,
                 string_agg(pr.pseudo, ', ' order by pr.pseudo) filter (where p.reponse is null) as qui
            from public.team_members m
            left join public.profiles pr on pr.id = m.user_id
            left join public.presences p on p.team_id = m.team_id and p.user_id = m.user_id and p.day = p_day
           where m.team_id = p_team and m.role = 'player') x;
$$;

-- Le réveil : prépare les notifs. C'est tac_push_pending (palier 4) qui les envoie, selon le mode de chacun.
-- Un joueur en vrac est prévenu aussi : on vient même blessé.
create or replace function public.tac_presence_tick(p_now timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_loc timestamp := p_now at time zone 'Europe/Paris';
  v_day date := v_loc::date; v_time time := v_loc::time;
  t record; r record; v_quand timestamp; v_n integer := 0; v_c integer;
begin
  for t in select * from public.teams loop
    perform public.tac_rdv_garder(t.id, p_now);

    -- Dimanche 11 h : la semaine qui arrive, à ceux à qui il manque une réponse
    if extract(isodow from v_day) = 7 and v_time >= '11:00' and v_time < '13:00' then
      select count(*) filter (where public.tac_notif_add(m.user_id, t.id, 'presence_semaine', 'presence_semaine:' || v_day,
                 '🏀 Tu viens cette semaine ?', public.tac_maj(s.txt) || '. Réponds en 5 secondes.', '#/presence')) into v_c
        from (select string_agg(case x.kind when 'match' then 'match ' else '' end || split_part(public.tac_jour(x.day), ' ', 1), ', ' order by x.day) as txt,
                     array_agg(x.day) as jours
                from public.tac_rdv(t.id, v_day + 1, v_day + 7) x where not x.annule) s
        join public.team_members m on m.team_id = t.id and m.role = 'player'
       where s.txt is not null
         and (select count(*) from public.presences p where p.team_id = t.id and p.user_id = m.user_id and p.day = any (s.jours) and p.reponse is not null) < cardinality(s.jours);
      v_n := v_n + v_c;
    end if;

    -- La veille à 19 h : seulement les sans-réponse
    if v_time >= '19:00' and v_time < '21:00' then
      for r in select * from public.tac_rdv(t.id, v_day + 1, v_day + 1) x where not x.annule loop
        select count(*) filter (where public.tac_notif_add(m.user_id, t.id, 'presence_rappel', 'presence_rappel:' || r.day,
                 case r.kind when 'match' then '🏀 Match demain' else '🏀 Entraînement demain' end || coalesce(' à ' || public.tac_heure(r.heure), ''),
                 'Tu viens ? Il manque ta réponse. Même blessé, viens nous voir.', '#/presence')) into v_c
          from public.team_members m
         where m.team_id = t.id and m.role = 'player'
           and not exists (select 1 from public.presences p where p.team_id = t.id and p.user_id = m.user_id and p.day = r.day and p.reponse is not null);
        v_n := v_n + v_c;
      end loop;
    end if;

    -- Le résumé des coachs : le jour même pour un entraînement, la veille pour un match.
    -- Entraînement trop tôt pour le résumé du jour : il part la veille aussi.
    for r in select * from public.tac_rdv(t.id, v_day, v_day + 1) x where not x.annule loop
      v_quand := case when r.kind = 'entrainement' and (r.heure is null or r.heure > t.resume_entrainement)
                      then r.day + t.resume_entrainement else (r.day - 1) + t.resume_match end;
      if v_loc >= v_quand and v_loc < v_quand + interval '2 hours' and v_time >= '08:00' and v_time < '22:00'
         and exists (select 1 from public.team_members where team_id = t.id and role = 'player') then
        select count(*) filter (where public.tac_notif_add(m.user_id, t.id, 'presence_resume', 'presence_resume:' || r.day,
                 '📋 ' || case r.kind when 'match' then 'Match' else 'Entraînement' end ||
                   case when r.day = v_day then ' aujourd''hui' else ' demain' end || coalesce(', ' || public.tac_heure(r.heure), ''),
                 public.tac_presence_resume(t.id, r.day), '#/coach/presence')) into v_c
          from public.team_members m where m.team_id = t.id and m.role = 'coach';
        v_n := v_n + v_c;
      end if;
    end loop;
  end loop;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Droits
-- ---------------------------------------------------------------------
revoke execute on function
  public.tac_rdv(uuid, date, date), public.tac_rdv_debut(date, time), public.tac_rdv_garder(uuid, timestamptz),
  public.tac_annule(uuid, date), public.tac_is_match(uuid, date), public.tac_day_type(uuid, date),
  public.answer_presence(uuid, date, text), public.team_presence(uuid),
  public.set_rdv_reglages(uuid, jsonb, time, time, time), public.set_rdv_heure(uuid, date, time),
  public.set_rdv_annule(uuid, date, date, boolean), public.set_venu(uuid, uuid, date, boolean),
  public.tac_jour(date), public.tac_maj(text), public.tac_heure(time), public.tac_presence_resume(uuid, date), public.tac_presence_tick(timestamptz)
  from public, anon, authenticated;
grant execute on function
  public.answer_presence(uuid, date, text), public.team_presence(uuid),
  public.set_rdv_reglages(uuid, jsonb, time, time, time), public.set_rdv_heure(uuid, date, time),
  public.set_rdv_annule(uuid, date, date, boolean), public.set_venu(uuid, uuid, date, boolean)
  to authenticated;

-- ---------------------------------------------------------------------
-- 6. On branche le réveil : toutes les 5 minutes, une minute avant l'envoi des notifs
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tac-presence', '4-59/5 * * * *', 'select public.tac_presence_tick()');
  end if;
end $$;

-- L'appli voit les nouveautés tout de suite
notify pgrst, 'reload schema';

-- Fin de la version 6.1. Supabase affiche cette ligne :
select '✅ Présence installée : ' || (select count(*) from public.teams t, public.tac_rdv(t.id, (now() at time zone 'Europe/Paris')::date, (now() at time zone 'Europe/Paris')::date + 28) r)
       || ' rendez-vous dans les 4 semaines à venir.' as "État de la version 6.1";
