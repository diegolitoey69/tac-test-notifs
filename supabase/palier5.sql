-- =====================================================================
--  TAC (Tous au Charbon) : base de données, PALIER 5 (vie de groupe)
--  À lancer APRÈS palier1.sql, palier2.sql, palier3.sql et palier4.sql.
--  À coller en une fois dans Supabase > SQL Editor > New query > Run.
--  Relancer ce script met à jour sans rien perdre.
--
--  Ce que crée ce script :
--    feed_events        le fil du vestiaire (une ligne = une nouvelle).
--    feed_reactions     les réactions : un emoji et une phrase toute prête
--                       au maximum par personne et par nouvelle.
--    team_challenges    les défis d'équipe lancés par le coach.
--    team_group()       le classement de la semaine + le défi en cours.
--    tac_groupe_tick()  toutes les 15 minutes : annonce le « TAC de la semaine »
--                       et clôt les défis dont la date est passée.
--
--  Règles de discrétion :
--    - Le fil montre : le nom de la séance, sa durée, les XP. RIEN d'autre.
--      Le ressenti et la fatigue restent entre le joueur et son coach.
--    - « En vrac » n'apparaît nulle part (ni fil, ni classement), et un joueur
--      en vrac ne reçoit pas de sonnerie pour les défis.
--    - Une séance effacée par le joueur disparaît aussi du fil.
--    - Un joueur qui quitte l'équipe disparaît du fil.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Les tables
-- ---------------------------------------------------------------------
create table if not exists public.team_challenges (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  key         text not null check (key ~ '^[a-z0-9_-]{1,30}$'),       -- le modèle (js/defis.js)
  title       text not null check (char_length(trim(title)) between 1 and 60),
  metric      text not null check (metric in ('seances','minutes','km','joueurs')),
  pillar      text check (pillar in ('cardio','renfo','mobilite')),   -- null = les 3 piliers
  target      integer not null check (target between 1 and 20000),
  starts_at   timestamptz not null,
  ends_on     date not null,                                          -- dernier jour, compris
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  done_at     timestamptz,                                            -- rempli = défi réussi
  closed_at   timestamptz                                             -- rempli = défi terminé
);
-- Un seul défi ouvert à la fois par équipe
create unique index if not exists team_challenges_ouvert_idx on public.team_challenges (team_id) where closed_at is null;

create table if not exists public.feed_events (
  id            bigserial primary key,
  team_id       uuid not null references public.teams (id) on delete cascade,
  user_id       uuid references auth.users (id) on delete cascade,           -- null = nouvelle de toute l'équipe
  kind          text not null check (kind in ('seance','niveau','arrivee','tac_semaine','defi_lance','defi_reussi','defi_fini')),
  cle           text not null,                                               -- anti-doublon
  activity_id   uuid references public.activities (id) on delete cascade,
  challenge_id  uuid references public.team_challenges (id) on delete cascade,
  title         text,
  data          jsonb not null default '{}',
  created_at    timestamptz not null default now(),
  unique (team_id, cle)
);
create index if not exists feed_events_team_idx on public.feed_events (team_id, created_at desc);
create index if not exists feed_events_activity_idx on public.feed_events (activity_id);
create index if not exists feed_events_challenge_idx on public.feed_events (challenge_id);

create table if not exists public.feed_reactions (
  event_id    bigint not null references public.feed_events (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  famille     text not null check (famille in ('emoji','phrase')),
  code        text not null,
  created_at  timestamptz not null default now(),
  primary key (event_id, user_id, famille)
);

-- Lire : seulement son équipe. Écrire : seulement par les fonctions plus bas.
alter table public.team_challenges enable row level security;
alter table public.feed_events     enable row level security;
alter table public.feed_reactions  enable row level security;
revoke all on public.team_challenges, public.feed_events, public.feed_reactions from anon, authenticated;
grant select on public.team_challenges, public.feed_events, public.feed_reactions to authenticated;

drop policy if exists "défis: l'équipe" on public.team_challenges;
create policy "défis: l'équipe" on public.team_challenges for select to authenticated using (public.is_team_member(team_id));
drop policy if exists "fil: l'équipe" on public.feed_events;
create policy "fil: l'équipe" on public.feed_events for select to authenticated using (public.is_team_member(team_id));
drop policy if exists "réactions: l'équipe" on public.feed_reactions;
create policy "réactions: l'équipe" on public.feed_reactions for select to authenticated
  using (exists (select 1 from public.feed_events e where e.id = event_id and public.is_team_member(e.team_id)));

-- ---------------------------------------------------------------------
-- 2. Les réactions
--    Pour en ajouter une : une ligne ici ET une ligne dans REACTIONS (js/defis.js).
-- ---------------------------------------------------------------------
create or replace function public.tac_reaction(p_code text)
returns table (famille text, texte text) language sql immutable set search_path = '' as $$
  select v.famille, v.texte from (values
    ('feu',      'emoji',  '🔥'),
    ('muscle',   'emoji',  '💪'),
    ('rire',     'emoji',  '😂'),
    ('bravo',    'emoji',  '👏'),
    ('skibidi',  'phrase', '🤰 Skibidi pop pop'),
    ('night',    'phrase', '💤 Night night'),
    ('picore',   'phrase', '🐦 Picore'),
    ('toosmall', 'phrase', '🤏 Too small')
  ) as v(code, famille, texte) where v.code = p_code;
$$;

-- Réagir. Toucher une 2e fois la même réaction l'enlève ; en toucher une autre la remplace.
create or replace function public.react(p_event bigint, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); e public.feed_events; v_fam text; v_n integer; v_txt text; v_ajout boolean := true;
begin
  if v_uid is null then raise exception 'PAS_CONNECTE'; end if;
  select * into e from public.feed_events where id = p_event;
  if e.id is null or not public.is_team_member(e.team_id) then raise exception 'PAS_DANS_EQUIPE'; end if;
  if e.user_id = v_uid then raise exception 'PAS_SOI'; end if;
  select r.famille into v_fam from public.tac_reaction(p_code) r;
  if v_fam is null then raise exception 'REACTION_INCONNUE'; end if;

  delete from public.feed_reactions where event_id = p_event and user_id = v_uid and famille = v_fam and code = p_code;
  if found then v_ajout := false;
  else
    insert into public.feed_reactions (event_id, user_id, famille, code) values (p_event, v_uid, v_fam, p_code)
    on conflict (event_id, user_id, famille) do update set code = excluded.code, created_at = now();
  end if;

  -- La cloche de l'auteur : UNE seule notif par nouvelle, mise à jour, qui ne sonne jamais
  if e.user_id is null then return; end if;
  select count(*), string_agg(coalesce(p.pseudo, '?') || ' ' || t.texte, ' · ' order by r.created_at desc)
    into v_n, v_txt
    from public.feed_reactions r
    cross join lateral public.tac_reaction(r.code) t
    left join public.profiles p on p.id = r.user_id
   where r.event_id = p_event;
  if v_n = 0 then
    delete from public.notifications where user_id = e.user_id and cle = 'reaction:' || p_event;
  elsif v_ajout then
    insert into public.notifications (user_id, team_id, kind, cle, title, body, url, push_status)
    values (e.user_id, e.team_id, 'reaction', 'reaction:' || p_event,
            left('👀 Ça réagit : ' || coalesce(e.title, 'ta nouvelle'), 80), left(v_txt, 240), '#/vestiaire', 'silence')
    on conflict (user_id, cle) where cle is not null do update
      set title = excluded.title, body = excluded.body, created_at = now(), read_at = null;
  else
    update public.notifications set body = left(v_txt, 240) where user_id = e.user_id and cle = 'reaction:' || p_event;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Le défi d'équipe
-- ---------------------------------------------------------------------
-- Ce que chacun a apporté au défi. Des limites par jour, pour que ce soit
-- l'affaire de tous : 2 séances, 120 minutes et 30 km maximum par joueur et par jour.
create or replace function public.tac_challenge_parts(p_challenge uuid)
returns table (user_id uuid, n numeric) language sql stable security definer set search_path = '' as $$
  select j.user_id,
         case when min(j.metric) = 'joueurs' then 1::numeric else sum(j.n) end
    from (
      select a.user_id, c.metric,
             case c.metric when 'minutes' then least(sum(a.minutes), 120)
                           when 'km'      then least(sum(coalesce(a.distance_km, 0)), 30)
                           else least(count(*), 2) end::numeric as n
        from public.team_challenges c
        join public.activities a on a.team_id = c.team_id
        join public.team_members m on m.team_id = a.team_id and m.user_id = a.user_id
       where c.id = p_challenge
         and a.done_at >= c.starts_at
         and (a.done_at at time zone 'Europe/Paris')::date <= c.ends_on
         and (c.pillar is null or a.pillar = c.pillar)
         and (c.metric <> 'km' or a.title = 'Course à pied')
       group by a.user_id, c.metric, (a.done_at at time zone 'Europe/Paris')::date
    ) j
   group by j.user_id
  having sum(j.n) > 0;
$$;

create or replace function public.tac_unite(p_metric text, p_pillar text)
returns text language sql immutable set search_path = '' as $$
  select case p_metric when 'minutes' then 'minutes' when 'km' then 'km en courant' when 'joueurs' then 'joueurs actifs'
         else 'séances' end ||
         case p_pillar when 'cardio' then ' de cardio' when 'renfo' then ' de renfo' when 'mobilite' then ' de mobilité' else '' end;
$$;

-- Prévient l'équipe d'un défi. Sonne en mode « tout » et « essentiel »,
-- sauf la nuit (22 h - 8 h) et sauf pour les joueurs en vrac : cloche seulement.
create or replace function public.tac_defi_notif(p_challenge uuid, p_kind text, p_sauf uuid, p_title text, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_h integer := extract(hour from now() at time zone 'Europe/Paris');
begin
  insert into public.notifications (user_id, team_id, kind, cle, title, body, url, push_status)
  select m.user_id, m.team_id, p_kind, p_kind || ':' || p_challenge, left(p_title, 80), left(p_body, 240), '#/defis',
         case when v_h >= 22 or v_h < 8
                or exists (select 1 from public.member_status s where s.team_id = m.team_id and s.user_id = m.user_id and s.unavailable_since is not null)
              then 'silence' end
    from public.team_challenges c join public.team_members m on m.team_id = c.team_id
   where c.id = p_challenge and m.user_id is distinct from p_sauf
  on conflict (user_id, cle) where cle is not null do nothing;
end;
$$;

create or replace function public.launch_challenge(p_team uuid, p_key text, p_title text, p_metric text, p_pillar text, p_target integer, p_ends_on date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_today date := (now() at time zone 'Europe/Paris')::date;
  v_jours text[] := array['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'];
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if p_ends_on is null or p_ends_on < v_today or p_ends_on > v_today + 35 then raise exception 'DATE_INVALIDE'; end if;
  -- Le défi précédent est réussi ou sa date est passée : on le range
  perform public.tac_clore_defis(p_team);
  update public.team_challenges set closed_at = now() where team_id = p_team and closed_at is null and done_at is not null;
  if exists (select 1 from public.team_challenges where team_id = p_team and closed_at is null) then raise exception 'DEFI_EN_COURS'; end if;

  insert into public.team_challenges (team_id, key, title, metric, pillar, target, starts_at, ends_on, created_by)
  values (p_team, p_key, trim(p_title), p_metric, p_pillar, p_target, now(), p_ends_on, auth.uid())
  returning id into v_id;
  insert into public.feed_events (team_id, user_id, kind, cle, challenge_id, title, data)
  values (p_team, null, 'defi_lance', 'defi_lance:' || v_id, v_id, trim(p_title),
          jsonb_build_object('target', p_target, 'unite', public.tac_unite(p_metric, p_pillar), 'fin', p_ends_on));
  perform public.tac_defi_notif(v_id, 'defi_lance', auth.uid(), '📣 Défi d''équipe : ' || trim(p_title),
          p_target || ' ' || public.tac_unite(p_metric, p_pillar) || ' à nous tous, jusqu''au ' ||
          v_jours[extract(isodow from p_ends_on)::int] || ' ' || to_char(p_ends_on, 'DD/MM') || '. Au charbon !');
  return v_id;
end;
$$;

-- Le coach annule un défi lancé par erreur : il disparaît, du fil et de la cloche aussi.
create or replace function public.cancel_challenge(p_team uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  delete from public.team_challenges where team_id = p_team and closed_at is null and done_at is null returning id into v_id;
  if v_id is not null then delete from public.notifications where team_id = p_team and cle = 'defi_lance:' || v_id; end if;
end;
$$;

-- Clôt les défis dont le dernier jour est passé (p_team null = toutes les équipes)
create or replace function public.tac_clore_defis(p_team uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c record; v_n numeric;
begin
  for c in
    update public.team_challenges set closed_at = now()
     where closed_at is null and (p_team is null or team_id = p_team)
       and ends_on < (now() at time zone 'Europe/Paris')::date
    returning *
  loop
    if c.done_at is null then
      select coalesce(floor(sum(n)), 0) into v_n from public.tac_challenge_parts(c.id);
      insert into public.feed_events (team_id, user_id, kind, cle, challenge_id, title, data)
      values (c.team_id, null, 'defi_fini', 'defi_fini:' || c.id, c.id, c.title,
              jsonb_build_object('n', v_n, 'target', c.target, 'unite', public.tac_unite(c.metric, c.pillar)))
      on conflict (team_id, cle) do nothing;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Le fil se remplit tout seul
-- ---------------------------------------------------------------------
create or replace function public.tac_feed_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_total integer; v_before integer; v_after integer; c record; v_n numeric;
begin
  -- Si quoi que ce soit rate ici, la séance du joueur est enregistrée quand même.
  begin
    insert into public.feed_events (team_id, user_id, kind, cle, activity_id, title, data, created_at)
    values (new.team_id, new.user_id, 'seance', 'seance:' || new.id, new.id, new.title,
            jsonb_build_object('xp', new.xp, 'minutes', new.minutes, 'pillar', new.pillar, 'libre', new.kind = 'libre'), new.done_at)
    on conflict (team_id, cle) do nothing;

    if new.xp > 0 then
      select coalesce(sum(xp), 0) into v_total from public.activities where team_id = new.team_id and user_id = new.user_id;
      v_before := public.tac_level(v_total - new.xp); v_after := public.tac_level(v_total);
      if v_after > v_before then
        insert into public.feed_events (team_id, user_id, kind, cle, activity_id, title, data, created_at)
        values (new.team_id, new.user_id, 'niveau', 'niveau:' || new.user_id || ':' || v_after, new.id,
                'niveau ' || v_after, jsonb_build_object('niveau', v_after), new.done_at + interval '1 second')
        on conflict (team_id, cle) do nothing;
      end if;
    end if;

    for c in select * from public.team_challenges
              where team_id = new.team_id and closed_at is null and done_at is null
                for update
    loop
      select coalesce(sum(n), 0) into v_n from public.tac_challenge_parts(c.id);
      if v_n >= c.target then
        update public.team_challenges set done_at = now() where id = c.id;
        insert into public.feed_events (team_id, user_id, kind, cle, challenge_id, title, data, created_at)
        values (c.team_id, null, 'defi_reussi', 'defi_reussi:' || c.id, c.id, c.title,
                jsonb_build_object('target', c.target, 'unite', public.tac_unite(c.metric, c.pillar)), now() + interval '2 seconds')
        on conflict (team_id, cle) do nothing;
        perform public.tac_defi_notif(c.id, 'defi_reussi', null, '🏆 Défi réussi : ' || c.title,
                c.target || ' ' || public.tac_unite(c.metric, c.pillar) || ', c''est fait. Night night, le canapé.');
      end if;
    end loop;
  exception when others then
    raise warning 'TAC, fil du vestiaire : %', sqlerrm;
  end;
  return new;
end;
$$;
drop trigger if exists tac_activity_feed on public.activities;
create trigger tac_activity_feed after insert on public.activities
  for each row execute function public.tac_feed_activity();

-- Un nouveau arrive (pas de ligne pour celui qui crée l'équipe) / quelqu'un s'en va
create or replace function public.tac_feed_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.feed_reactions r using public.feed_events e
     where e.id = r.event_id and e.team_id = old.team_id and r.user_id = old.user_id;
    delete from public.feed_events where team_id = old.team_id and user_id = old.user_id;
    return old;
  end if;
  if exists (select 1 from public.team_members where team_id = new.team_id and user_id <> new.user_id) then
    insert into public.feed_events (team_id, user_id, kind, cle, title)
    values (new.team_id, new.user_id, 'arrivee', 'arrivee:' || new.user_id, 'ton arrivée')
    on conflict (team_id, cle) do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists tac_member_feed on public.team_members;
create trigger tac_member_feed after insert or delete on public.team_members
  for each row execute function public.tac_feed_member();

-- ---------------------------------------------------------------------
-- 5. Le classement TAC de la semaine
--    XP gagnés depuis lundi 0 h. À égalité : le plus de séances, puis le premier arrivé.
-- ---------------------------------------------------------------------
create or replace function public.tac_classement(p_team uuid, p_monday date)
returns table (user_id uuid, xp integer, seances integer, rang integer)
language sql stable security definer set search_path = '' as $$
  select s.user_id, s.xp, s.seances,
         (row_number() over (order by s.xp desc, s.seances desc, s.dernier, s.user_id))::integer
    from (
      select m.user_id, coalesce(sum(a.xp), 0)::integer as xp, count(a.id)::integer as seances,
             max(a.done_at) filter (where a.xp > 0) as dernier
        from public.team_members m
        left join public.activities a on a.team_id = m.team_id and a.user_id = m.user_id
             and a.done_at >= (p_monday::timestamp) at time zone 'Europe/Paris'
             and a.done_at <  ((p_monday + 7)::timestamp) at time zone 'Europe/Paris'
       where m.team_id = p_team
       group by m.user_id
    ) s;
$$;

-- Ce que l'appli demande en une fois : le classement, le TAC de la semaine passée, le défi.
create or replace function public.team_group(p_team uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_mon date := date_trunc('week', now() at time zone 'Europe/Paris')::date; c public.team_challenges; v_defi json;
begin
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  select * into c from public.team_challenges
   where team_id = p_team and closed_at is null and ends_on >= (now() at time zone 'Europe/Paris')::date;
  if c.id is not null then
    v_defi := json_build_object('id', c.id, 'key', c.key, 'title', c.title, 'metric', c.metric, 'pillar', c.pillar,
      'target', c.target, 'ends_on', c.ends_on, 'done_at', c.done_at,
      'unite', public.tac_unite(c.metric, c.pillar),
      'parts', (select coalesce(json_agg(json_build_object('user_id', x.user_id, 'n', x.n) order by x.n desc), '[]') from public.tac_challenge_parts(c.id) x));
  end if;
  return json_build_object(
    'classement', (select coalesce(json_agg(json_build_object('user_id', x.user_id, 'xp', x.xp, 'seances', x.seances, 'rang', x.rang) order by x.rang), '[]')
                     from public.tac_classement(p_team, v_mon) x),
    'tac_semaine', (select x.user_id from public.tac_classement(p_team, v_mon - 7) x where x.rang = 1 and x.xp > 0),
    'defi', v_defi);
end;
$$;

-- Toutes les 15 minutes : le TAC de la semaine (annoncé le lundi) et la fin des défis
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
    values (r.team_id, r.user_id, 'tac_semaine', 'tac_semaine:' || (v_mon - 7), 'TAC de la semaine', jsonb_build_object('xp', r.xp))
    on conflict (team_id, cle) do nothing returning id into v_id;
    if v_id is not null then
      insert into public.notifications (user_id, team_id, kind, cle, title, body, url, push_status)
      values (r.user_id, r.team_id, 'tac_semaine', 'tac_semaine:' || (v_mon - 7), '👑 Tu es le TAC de la semaine',
              r.xp || ' XP la semaine dernière, personne n''a fait mieux. Couronne à garder jusqu''à lundi.', '#/classement', 'silence')
      on conflict (user_id, cle) where cle is not null do nothing;
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Droits
-- ---------------------------------------------------------------------
revoke execute on function
  public.tac_reaction(text), public.react(bigint, text),
  public.tac_challenge_parts(uuid), public.tac_unite(text, text),
  public.tac_defi_notif(uuid, text, uuid, text, text),
  public.launch_challenge(uuid, text, text, text, text, integer, date), public.cancel_challenge(uuid),
  public.tac_clore_defis(uuid), public.tac_feed_activity(), public.tac_feed_member(),
  public.tac_classement(uuid, date), public.team_group(uuid), public.tac_groupe_tick()
  from public, anon, authenticated;
grant execute on function
  public.react(bigint, text), public.team_group(uuid),
  public.launch_challenge(uuid, text, text, text, text, integer, date), public.cancel_challenge(uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- 7. Pour ne pas démarrer avec un fil vide : les séances des 7 derniers jours
-- ---------------------------------------------------------------------
insert into public.feed_events (team_id, user_id, kind, cle, activity_id, title, data, created_at)
select a.team_id, a.user_id, 'seance', 'seance:' || a.id, a.id, a.title,
       jsonb_build_object('xp', a.xp, 'minutes', a.minutes, 'pillar', a.pillar, 'libre', a.kind = 'libre'), a.done_at
  from public.activities a join public.team_members m on m.team_id = a.team_id and m.user_id = a.user_id
 where a.done_at > now() - interval '7 days'
on conflict (team_id, cle) do nothing;

-- ---------------------------------------------------------------------
-- 8. On branche le réveil du groupe, et on le lance une première fois
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tac-groupe', '*/15 * * * *', 'select public.tac_groupe_tick()');
  end if;
  perform public.tac_groupe_tick();
end $$;

-- L'appli voit les nouveautés tout de suite
notify pgrst, 'reload schema';

-- Fin du palier 5. Supabase affiche cette ligne :
select '✅ Vie de groupe installée : ' || (select count(*) from public.feed_events) || ' nouvelle(s) dans le fil.' as "État du palier 5";
