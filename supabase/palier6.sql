-- =====================================================================
--  TAC (Tous au Charbon) : base de données, PALIER 6 (badges et duels)
--  À lancer APRÈS palier1.sql, palier2.sql, palier3.sql, palier4.sql et palier5.sql.
--  À coller en une fois dans Supabase > SQL Editor > New query > Run.
--  Relancer ce script met à jour sans rien perdre.
--
--  IMPORTANT : si tu relances un jour palier2, 3, 4 ou 5, relance palier6 juste après
--  (il remplace quelques-unes de leurs fonctions pour y ajouter les XP des duels).
--
--  Ce que crée ce script :
--    duels             « Je t'enrhume » : 1 lancé et 1 reçu maximum par semaine.
--    xp_bonus          les XP gagnés autrement qu'avec une séance (duel gagné : +25).
--    weekly_badges     le badge de la semaine de chacun (dessins : js/badges.js).
--    vrac_weeks        les semaines où un joueur a été en vrac. Personne ne peut la lire :
--                      elle sert seulement à ne pas donner de badge moqueur à ce moment-là.
--    team_duels()      les duels, les badges portés, qui est encore disponible, qui est en vrac.
--    team_profile()    le profil d'un coéquipier : badges et duels gagnés, rien d'autre.
--    tac_lundi_tick()  toutes les 15 minutes : annule les duels sans réponse ; et le
--                      lundi à partir de 8 h, donne les résultats et les badges.
--
--  Règles de discrétion :
--    - « En vrac » est visible par toute l'équipe (choix de Diego), mais JAMAIS la raison,
--      ni la date. Le joueur garde son badge d'avant, et son duel s'arrête sans vainqueur.
--    - Un duel refusé ou resté sans réponse n'est vu que par les deux joueurs.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Les tables
-- ---------------------------------------------------------------------
create table if not exists public.duels (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references public.teams (id) on delete cascade,
  challenger   uuid not null references auth.users (id) on delete cascade,   -- celui qui lance
  opponent     uuid not null references auth.users (id) on delete cascade,   -- celui qui reçoit
  monday       date not null,                                                -- la semaine du duel
  status       text not null default 'propose'
               check (status in ('propose','en_cours','fini','refuse','expire','annule','arrete')),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,                                         -- sans réponse avant = annulé
  starts_at    timestamptz,                                                  -- l'acceptation : le compteur part de là
  closed_at    timestamptz,
  xp_challenger integer,
  xp_opponent   integer,
  winner       uuid references auth.users (id) on delete set null,           -- vide = match nul
  check (challenger <> opponent)
);
-- 1 lancé et 1 reçu par semaine. Un duel refusé, expiré, annulé ou arrêté libère la place.
create unique index if not exists duels_lance_idx on public.duels (team_id, challenger, monday) where status in ('propose','en_cours','fini');
create unique index if not exists duels_recu_idx  on public.duels (team_id, opponent, monday)   where status in ('propose','en_cours','fini');

create table if not exists public.xp_bonus (
  id          bigserial primary key,
  team_id     uuid not null references public.teams (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  xp          integer not null check (xp > 0),
  title       text not null,
  duel_id     uuid references public.duels (id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (duel_id)
);
create index if not exists xp_bonus_user_idx on public.xp_bonus (team_id, user_id, created_at desc);

create table if not exists public.weekly_badges (
  team_id     uuid not null references public.teams (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  monday      date not null,                                                 -- la semaine jugée
  badge       text not null check (badge ~ '^[a-z]{1,20}$'),                 -- le code dans js/badges.js
  created_at  timestamptz not null default now(),
  primary key (team_id, user_id, monday)
);

create table if not exists public.vrac_weeks (
  team_id  uuid not null references public.teams (id) on delete cascade,
  user_id  uuid not null references auth.users (id) on delete cascade,
  monday   date not null,
  primary key (team_id, user_id, monday)
);

alter table public.duels         enable row level security;
alter table public.xp_bonus      enable row level security;
alter table public.weekly_badges enable row level security;
alter table public.vrac_weeks    enable row level security;
-- duels et vrac_weeks : aucune lecture directe. L'appli passe par les fonctions plus bas.
revoke all on public.duels, public.xp_bonus, public.weekly_badges, public.vrac_weeks from anon, authenticated;
grant select on public.xp_bonus, public.weekly_badges to authenticated;

drop policy if exists "bonus: moi ou mon coach" on public.xp_bonus;
create policy "bonus: moi ou mon coach" on public.xp_bonus for select to authenticated
  using (user_id = auth.uid() or public.is_team_coach(team_id));
drop policy if exists "badges: les miens" on public.weekly_badges;
create policy "badges: les miens" on public.weekly_badges for select to authenticated
  using (user_id = auth.uid());

-- Le fil accepte trois nouvelles de plus
alter table public.feed_events add column if not exists duel_id uuid references public.duels (id) on delete cascade;
create index if not exists feed_events_duel_idx on public.feed_events (duel_id);
alter table public.feed_events drop constraint if exists feed_events_kind_check;
alter table public.feed_events add constraint feed_events_kind_check
  check (kind in ('seance','niveau','arrivee','tac_semaine','defi_lance','defi_reussi','defi_fini','duel_lance','duel_fini','badges','bilan','treve_debut','treve_fin'));

-- ---------------------------------------------------------------------
-- 2. Les XP : séances + bonus, partout pareil
-- ---------------------------------------------------------------------
create or replace function public.tac_xp_total(p_team uuid, p_user uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select (coalesce((select sum(xp) from public.activities where team_id = p_team and user_id = p_user), 0)
        + coalesce((select sum(xp) from public.xp_bonus   where team_id = p_team and user_id = p_user), 0))::integer;
$$;

create or replace function public.team_levels(p_team uuid)
returns table (user_id uuid, xp integer, level integer, week_sessions integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  return query
    select m.user_id, t.total, public.tac_level(t.total),
           (select count(*) from public.activities a
             where a.team_id = p_team and a.user_id = m.user_id
               and (a.done_at at time zone 'Europe/Paris') >= date_trunc('week', now() at time zone 'Europe/Paris'))::integer
      from public.team_members m
      cross join lateral (select public.tac_xp_total(p_team, m.user_id) as total) t
     where m.team_id = p_team;
end;
$$;

-- Le classement de la semaine : tout le monde a un rang. Ceux à 0 XP sont ex aequo, en bas.
create or replace function public.tac_classement(p_team uuid, p_monday date)
returns table (user_id uuid, xp integer, seances integer, rang integer)
language sql stable security definer set search_path = '' as $$
  select s.user_id, s.xp, s.seances,
         (case when s.xp > 0 then row_number() over (order by s.xp desc, s.seances desc, s.dernier, s.user_id)
               else 1 + count(*) filter (where s.xp > 0) over () end)::integer
    from (
      select m.user_id, (coalesce(a.xp, 0) + coalesce(b.xp, 0))::integer as xp, coalesce(a.n, 0)::integer as seances,
             greatest(a.dernier, b.dernier) as dernier
        from public.team_members m
        left join lateral (
          select sum(x.xp) as xp, count(*) as n, max(x.done_at) filter (where x.xp > 0) as dernier
            from public.activities x
           where x.team_id = m.team_id and x.user_id = m.user_id
             and x.done_at >= (p_monday::timestamp) at time zone 'Europe/Paris'
             and x.done_at <  ((p_monday + 7)::timestamp) at time zone 'Europe/Paris') a on true
        left join lateral (
          select sum(x.xp) as xp, max(x.created_at) as dernier
            from public.xp_bonus x
           where x.team_id = m.team_id and x.user_id = m.user_id
             and x.created_at >= (p_monday::timestamp) at time zone 'Europe/Paris'
             and x.created_at <  ((p_monday + 7)::timestamp) at time zone 'Europe/Paris') b on true
       where m.team_id = p_team
    ) s;
$$;

-- Les 3 fonctions qui suivent viennent des paliers 3, 4 et 5. Un seul changement :
-- le total d'XP compte aussi les bonus (tac_xp_total).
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

create or replace function public.tac_on_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_total integer; v_before integer; v_after integer; v_pseudo text;
  v_titres text[] := array['Recrue','Banc de touche','Rotation','Sixième homme','Titulaire','Taulier','Capitaine','Légende du gymnase'];
begin
  if new.xp <= 0 then return new; end if;
  v_total := public.tac_xp_total(new.team_id, new.user_id);
  v_before := public.tac_level(v_total - new.xp); v_after := public.tac_level(v_total);
  if v_after <= v_before then return new; end if;
  select pseudo into v_pseudo from public.profiles where id = new.user_id;
  perform public.tac_notif_add(m.user_id, new.team_id, 'equipe_niveau', null,
           '🔥 ' || coalesce(v_pseudo, 'Un coéquipier') || ' passe niveau ' || v_after,
           v_titres[least(v_after, 8)] || '. Et toi, t''en es où ?', '#/vestiaire')
    from public.team_members m where m.team_id = new.team_id and m.user_id <> new.user_id;
  return new;
end;
$$;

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
      v_total := public.tac_xp_total(new.team_id, new.user_id);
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

-- ---------------------------------------------------------------------
-- 3. Les duels
-- ---------------------------------------------------------------------
create or replace function public.tac_monday(p_t timestamptz)
returns date language sql immutable set search_path = '' as $$
  select date_trunc('week', p_t at time zone 'Europe/Paris')::date;
$$;
-- Un jour, à une heure donnée, heure de Paris
create or replace function public.tac_paris(p_day date, p_heure integer default 0)
returns timestamptz language sql immutable set search_path = '' as $$
  select (p_day::timestamp + make_interval(hours => p_heure)) at time zone 'Europe/Paris';
$$;

-- Les XP d'un joueur dans un duel : ses séances, de l'acceptation à dimanche minuit
create or replace function public.tac_duel_xp(p_duel uuid, p_user uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(a.xp), 0)::integer
    from public.duels d join public.activities a on a.team_id = d.team_id and a.user_id = p_user
   where d.id = p_duel and a.done_at >= d.starts_at and a.done_at < public.tac_paris(d.monday + 7);
$$;

create or replace function public.tac_pseudo(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select pseudo from public.profiles where id = p_user), 'Un coéquipier');
$$;

-- Une notif de duel. p_sonne = false : cloche seulement. La nuit (22 h - 8 h) et
-- pour un joueur en vrac : cloche seulement aussi.
create or replace function public.tac_duel_notif(p_user uuid, p_team uuid, p_kind text, p_cle text, p_title text, p_body text, p_sonne boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_h integer := extract(hour from now() at time zone 'Europe/Paris');
begin
  insert into public.notifications (user_id, team_id, kind, cle, title, body, url, push_status)
  values (p_user, p_team, p_kind, p_cle, left(p_title, 80), left(p_body, 240), '#/defis',
          case when not p_sonne or v_h >= 22 or v_h < 8
                 or exists (select 1 from public.member_status s where s.team_id = p_team and s.user_id = p_user and s.unavailable_since is not null)
               then 'silence' end)
  on conflict (user_id, cle) where cle is not null do nothing;
end;
$$;

-- Lancer un duel (du lundi au samedi)
create or replace function public.launch_duel(p_team uuid, p_opponent uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_mon date := public.tac_monday(now()); v_id uuid;
begin
  if v_uid is null then raise exception 'PAS_CONNECTE'; end if;
  if not public.is_team_member(p_team)
     or not exists (select 1 from public.team_members where team_id = p_team and user_id = p_opponent) then raise exception 'PAS_DANS_EQUIPE'; end if;
  if p_opponent = v_uid then raise exception 'PAS_SOI'; end if;
  if extract(isodow from now() at time zone 'Europe/Paris') = 7 then raise exception 'DUEL_DIMANCHE'; end if;
  if exists (select 1 from public.member_status where team_id = p_team and user_id = v_uid and unavailable_since is not null) then raise exception 'DUEL_VRAC'; end if;
  if exists (select 1 from public.member_status where team_id = p_team and user_id = p_opponent and unavailable_since is not null) then raise exception 'DUEL_LUI_VRAC'; end if;
  perform public.tac_expirer_duels(now());
  if exists (select 1 from public.duels where team_id = p_team and monday = v_mon and challenger = v_uid and status in ('propose','en_cours','fini')) then raise exception 'DUEL_DEJA_LANCE'; end if;
  if exists (select 1 from public.duels where team_id = p_team and monday = v_mon and opponent = p_opponent and status in ('propose','en_cours','fini')) then raise exception 'DUEL_DEJA_RECU'; end if;
  if exists (select 1 from public.duels where team_id = p_team and monday = v_mon and challenger = p_opponent and opponent = v_uid and status in ('propose','en_cours','fini')) then raise exception 'DUEL_MEME_PAIRE'; end if;
  begin
    insert into public.duels (team_id, challenger, opponent, monday, expires_at)
    values (p_team, v_uid, p_opponent, v_mon, least(now() + interval '48 hours', public.tac_paris(v_mon + 7)))
    returning id into v_id;
  exception when unique_violation then raise exception 'DUEL_DEJA_RECU';
  end;
  perform public.tac_duel_notif(p_opponent, p_team, 'duel_recu', 'duel_recu:' || v_id,
    '🤧 ' || public.tac_pseudo(v_uid) || ' veut t''enrhumer',
    'Duel jusqu''à dimanche soir : le plus d''XP gagne. Tu as 48 h pour répondre.', true);
  return v_id;
end;
$$;

-- Répondre à un duel reçu
create or replace function public.answer_duel(p_duel uuid, p_ok boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); d public.duels;
begin
  select * into d from public.duels where id = p_duel for update;
  if d.id is null or d.opponent is distinct from v_uid then raise exception 'DUEL_INTROUVABLE'; end if;
  if d.status <> 'propose' or d.expires_at <= now() then raise exception 'DUEL_TROP_TARD'; end if;
  if p_ok and exists (select 1 from public.member_status where team_id = d.team_id and user_id = v_uid and unavailable_since is not null) then raise exception 'DUEL_VRAC'; end if;
  if p_ok then
    update public.duels set status = 'en_cours', starts_at = now() where id = d.id;
    insert into public.feed_events (team_id, user_id, kind, cle, duel_id, title, data)
    values (d.team_id, d.challenger, 'duel_lance', 'duel_lance:' || d.id, d.id, 'ton duel',
            jsonb_build_object('a', d.challenger, 'b', d.opponent))
    on conflict (team_id, cle) do nothing;
    perform public.tac_duel_notif(d.challenger, d.team_id, 'duel_reponse', 'duel_reponse:' || d.id,
      '🥊 ' || public.tac_pseudo(v_uid) || ' accepte ton duel', 'Le compteur tourne jusqu''à dimanche soir. Au charbon !', false);
  else
    update public.duels set status = 'refuse', closed_at = now() where id = d.id;
    perform public.tac_duel_notif(d.challenger, d.team_id, 'duel_reponse', 'duel_reponse:' || d.id,
      '🙅 ' || public.tac_pseudo(v_uid) || ' passe son tour', 'Pas de duel cette fois. Tu peux défier quelqu''un d''autre.', false);
  end if;
  update public.notifications set read_at = coalesce(read_at, now()) where user_id = v_uid and cle = 'duel_recu:' || d.id;
end;
$$;

-- Retirer une invitation encore sans réponse
create or replace function public.leave_duel(p_duel uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  update public.duels set status = 'annule', closed_at = now()
   where id = p_duel and challenger = auth.uid() and status = 'propose' returning id into v_id;
  if v_id is null then raise exception 'DUEL_TROP_TARD'; end if;
  delete from public.notifications where cle = 'duel_recu:' || v_id;
end;
$$;

-- Les invitations sans réponse au bout de 48 h
create or replace function public.tac_expirer_duels(p_now timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare d record;
begin
  for d in update public.duels set status = 'expire', closed_at = p_now
            where status = 'propose' and expires_at <= p_now returning *
  loop
    delete from public.notifications where cle = 'duel_recu:' || d.id;
    perform public.tac_duel_notif(d.challenger, d.team_id, 'duel_reponse', 'duel_reponse:' || d.id,
      '⌛ Duel sans réponse', public.tac_pseudo(d.opponent) || ' n''a pas répondu à temps. Tu peux défier quelqu''un d''autre.', false);
  end loop;
end;
$$;

-- Les phrases de fin de duel, dans le fil. {g} = le gagnant, {p} = l'autre.
-- Pour en ajouter : une ligne de plus dans la liste. On chambre le duel, jamais la personne.
create or replace function public.tac_duel_textes(p_kind text)
returns text[] language sql immutable set search_path = '' as $$
  select case p_kind
    when 'gagne' then array[
      '{g} a enrhumé {p}. Mouchoirs offerts par le club.',
      'Too small, {p}. {g} repart avec la mise.',
      'Night night {p}. {g} éteint la lumière.',
      '{g} gagne. {p} accuse l''arbitre, la météo et ses lacets.',
      '{p} demande déjà la revanche. {g} fait semblant de ne pas entendre.',
      '{g} s''impose. {p} réclame la vidéo.']
    when 'nul' then array[
      'Match nul. Deux gagnants, zéro excuse. Ou l''inverse.',
      'Égalité parfaite. Même la table de marque a recompté.']
    else array['0 à 0. Même la table de marque s''est endormie.'] end;
$$;

-- Donne des XP bonus, et annonce le niveau passé s'il y en a un
create or replace function public.tac_bonus(p_team uuid, p_user uuid, p_xp integer, p_title text, p_duel uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_avant integer := public.tac_level(public.tac_xp_total(p_team, p_user)); v_apres integer;
begin
  insert into public.xp_bonus (team_id, user_id, xp, title, duel_id) values (p_team, p_user, p_xp, p_title, p_duel)
  on conflict (duel_id) do nothing;
  v_apres := public.tac_level(public.tac_xp_total(p_team, p_user));
  if v_apres > v_avant then
    insert into public.feed_events (team_id, user_id, kind, cle, title, data, created_at)
    values (p_team, p_user, 'niveau', 'niveau:' || p_user || ':' || v_apres, 'niveau ' || v_apres,
            jsonb_build_object('niveau', v_apres), now() + interval '1 second')
    on conflict (team_id, cle) do nothing;
  end if;
end;
$$;

-- Les résultats, le lundi à partir de 8 h
create or replace function public.tac_finir_duels(p_now timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare d record; v_a integer; v_b integer; v_g uuid; v_p uuid; v_txt text; v_score text;
begin
  for d in select * from public.duels where status = 'en_cours' and public.tac_paris(monday + 7, 8) <= p_now for update
  loop
    v_a := public.tac_duel_xp(d.id, d.challenger); v_b := public.tac_duel_xp(d.id, d.opponent);
    v_g := case when v_a > v_b then d.challenger when v_b > v_a then d.opponent end;
    v_p := case when v_g = d.challenger then d.opponent when v_g is not null then d.challenger end;
    update public.duels set status = 'fini', closed_at = now(), xp_challenger = v_a, xp_opponent = v_b, winner = v_g where id = d.id;
    v_score := greatest(v_a, v_b) || ' à ' || least(v_a, v_b);
    select t into v_txt from unnest(public.tac_duel_textes(case when v_g is not null then 'gagne' when v_a > 0 then 'nul' else 'zero' end)) t order by random() limit 1;
    insert into public.feed_events (team_id, user_id, kind, cle, duel_id, title, data)
    values (d.team_id, v_g, 'duel_fini', 'duel_fini:' || d.id, d.id, 'ta victoire en duel',
            jsonb_build_object('a', d.challenger, 'b', d.opponent, 'g', v_g, 'p', v_p, 'score', v_score, 'phrase', v_txt))
    on conflict (team_id, cle) do nothing;
    if v_g is not null then
      perform public.tac_bonus(d.team_id, v_g, 25, 'Duel gagné contre ' || public.tac_pseudo(v_p), d.id);
      perform public.tac_duel_notif(v_g, d.team_id, 'duel_fini', 'duel_fini:' || d.id,
        '🏆 Tu as enrhumé ' || public.tac_pseudo(v_p), v_score || '. +25 XP pour toi. La modestie, c''est en option.', true);
      perform public.tac_duel_notif(v_p, d.team_id, 'duel_fini', 'duel_fini:' || d.id,
        '🤧 ' || public.tac_pseudo(v_g) || ' t''a enrhumé', v_score || '. La revanche, c''est dès aujourd''hui.', true);
    else
      perform public.tac_duel_notif(x.moi, d.team_id, 'duel_fini', 'duel_fini:' || d.id,
        '🤝 Match nul contre ' || public.tac_pseudo(x.lui), v_score || '. Il va falloir remettre ça.', true)
        from (values (d.challenger, d.opponent), (d.opponent, d.challenger)) as x(moi, lui);
    end if;
  end loop;
end;
$$;

-- « En vrac » : on note la semaine, et les duels du joueur s'arrêtent sans vainqueur
create or replace function public.tac_on_vrac() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_avant timestamptz := case when tg_op = 'UPDATE' then old.unavailable_since end; d record;
begin
  if new.unavailable_since is not null and v_avant is null then
    insert into public.vrac_weeks values (new.team_id, new.user_id, public.tac_monday(new.unavailable_since)) on conflict do nothing;
    for d in select x.id, x.status, case when x.challenger = new.user_id then x.opponent else x.challenger end as lui
               from public.duels x
              where x.team_id = new.team_id and new.user_id in (x.challenger, x.opponent)
                and x.status in ('propose','en_cours') and now() < public.tac_paris(x.monday + 7)
    loop
      update public.duels set status = case when d.status = 'propose' then 'annule' else 'arrete' end, closed_at = now() where id = d.id;
      delete from public.feed_events where duel_id = d.id;
      delete from public.notifications where cle = 'duel_recu:' || d.id;
      perform public.tac_duel_notif(d.lui, new.team_id, 'duel_arrete', 'duel_arrete:' || d.id,
        '🤝 Duel arrêté', public.tac_pseudo(new.user_id) || ' est en vrac. Pas de vainqueur, vous remettrez ça.', false);
    end loop;
  elsif new.unavailable_since is null and v_avant is not null then
    insert into public.vrac_weeks
    select new.team_id, new.user_id, g::date
      from generate_series(public.tac_monday(v_avant)::timestamp, public.tac_monday(now())::timestamp, interval '7 days') g
    on conflict do nothing;
  end if;
  return new;
end;
$$;
drop trigger if exists tac_vrac on public.member_status;
create trigger tac_vrac after insert or update on public.member_status
  for each row execute function public.tac_on_vrac();

-- Quelqu'un quitte l'équipe : ses duels partent avec lui
create or replace function public.tac_duels_depart() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications n using public.duels d
   where d.team_id = old.team_id and old.user_id in (d.challenger, d.opponent) and n.cle = 'duel_recu:' || d.id;
  delete from public.duels where team_id = old.team_id and old.user_id in (challenger, opponent);
  return old;
end;
$$;
drop trigger if exists tac_member_duels on public.team_members;
create trigger tac_member_duels after delete on public.team_members
  for each row execute function public.tac_duels_depart();

-- ---------------------------------------------------------------------
-- 4. Le badge de la semaine
--    On cherche tous les badges mérités, et on donne celui que le joueur a eu
--    le moins souvent. À égalité : le premier dans l'ordre ci-dessous (du plus rare
--    au plus courant). Comme ça, tout le monde n'a pas le même.
-- ---------------------------------------------------------------------
create or replace function public.tac_badge(p_team uuid, p_user uuid, p_monday date)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_deb timestamptz := public.tac_paris(p_monday); v_fin timestamptz := public.tac_paris(p_monday + 7);
  v_obj integer; s record; v_suite integer; v_fait integer; v_nouveau boolean; v_merites text[] := '{}'; v text;
begin
  -- En vrac un jour ou plus cette semaine-là : on garde le badge d'avant
  if exists (select 1 from public.vrac_weeks where team_id = p_team and user_id = p_user and monday = p_monday)
     or exists (select 1 from public.member_status where team_id = p_team and user_id = p_user and unavailable_since < v_fin) then
    select badge into v from public.weekly_badges where team_id = p_team and user_id = p_user and monday < p_monday order by monday desc limit 1;
    return v;
  end if;

  select case exigence when 'ambition' then 5 when 'serieux' then 3 else 2 end into v_obj from public.teams where id = p_team;
  select joined_at >= v_deb into v_nouveau from public.team_members where team_id = p_team and user_id = p_user;
  select count(*)::int as n,
         count(*) filter (where pillar = 'cardio')::int as cardio,
         count(*) filter (where pillar = 'renfo')::int as renfo,
         count(*) filter (where pillar = 'mobilite')::int as mob,
         count(*) filter (where kind = 'courte')::int as courtes,
         count(*) filter (where kind = 'libre')::int as libres,
         count(*) filter (where extract(isodow from t) = 7)::int as dimanche,
         count(*) filter (where extract(hour from t) between 4 and 6)::int as tot,
         count(*) filter (where extract(hour from t) >= 22 or extract(hour from t) < 4)::int as tard
    into s
    from (select *, done_at at time zone 'Europe/Paris' as t from public.activities
           where team_id = p_team and user_id = p_user and done_at >= v_deb and done_at < v_fin) a;
  v_fait := s.cardio + s.renfo + least(s.mob, 1);            -- même compte que l'objectif de l'appli

  if s.n = 0 then return case when v_nouveau then null else 'canape' end; end if;

  -- Le revenant : rien pendant 2 semaines pleines, et pas parce qu'il était en vrac
  if exists (select 1 from public.activities where team_id = p_team and user_id = p_user and done_at < v_deb)
     and not exists (select 1 from public.activities where team_id = p_team and user_id = p_user and done_at >= v_deb - interval '14 days' and done_at < v_deb)
     and not exists (select 1 from public.vrac_weeks where team_id = p_team and user_id = p_user and monday >= p_monday - 21) then
    return 'revenant';
  end if;

  -- Combien de jours d'affilée ?
  select coalesce(max(c), 0) into v_suite from (
    select count(*) as c from (
      select j, j - (row_number() over (order by j))::int as bloc
        from (select distinct (done_at at time zone 'Europe/Paris')::date as j from public.activities
               where team_id = p_team and user_id = p_user and done_at >= v_deb and done_at < v_fin) x) y
     group by bloc) z;

  if v_fait >= v_obj + 2 then v_merites := v_merites || 'machine'::text; end if;
  if v_suite >= 5 then v_merites := v_merites || 'abonne'::text; end if;
  if s.n >= 2 or v_fait >= v_obj then
    if s.tot > 0  then v_merites := v_merites || 'coq'::text; end if;
    if s.tard > 0 then v_merites := v_merites || 'hibou'::text; end if;
    if s.dimanche = s.n then v_merites := v_merites || 'reveil'::text; end if;
    if s.cardio > 0 and s.renfo > 0 and s.mob > 0 then v_merites := v_merites || 'couteau'::text; end if;
    if s.courtes = s.n then v_merites := v_merites || 'expresso'::text; end if;
    if s.cardio = s.n then v_merites := v_merites || 'forrest'::text; end if;
    if s.renfo = s.n then v_merites := v_merites || 'frigo'::text; end if;
    if s.mob = s.n then v_merites := v_merites || 'bretzel'::text; end if;
    if v_fait >= v_obj then v_merites := v_merites || 'patron'::text; end if;
    if s.libres > 0 then v_merites := v_merites || 'infidele'::text; end if;
  end if;
  if array_length(v_merites, 1) is null then
    if v_nouveau then return null; end if;                   -- arrivé en cours de semaine : on ne chambre pas
    return case when s.n = 1 then 'pile' else 'gamelle' end;
  end if;
  select m.b into v from unnest(v_merites) with ordinality as m(b, ordre)
   order by (select count(*) from public.weekly_badges w where w.team_id = p_team and w.user_id = p_user and w.badge = m.b), m.ordre
   limit 1;
  return v;
end;
$$;

-- Distribue les badges de la semaine qui vient de finir (une seule fois par équipe)
create or replace function public.tac_donner_badges(p_now timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare v_mon date := public.tac_monday(p_now) - 7; t record; m record; v text; v_n integer;
begin
  if p_now < public.tac_paris(v_mon + 7, 8) then return; end if;      -- pas avant lundi 8 h
  for t in select id from public.teams x
            where not exists (select 1 from public.feed_events e where e.team_id = x.id and e.cle = 'badges:' || v_mon)
  loop
    v_n := 0;
    for m in select user_id from public.team_members where team_id = t.id and joined_at < public.tac_paris(v_mon + 7)
    loop
      v := public.tac_badge(t.id, m.user_id, v_mon);
      if v is null then continue; end if;
      insert into public.weekly_badges (team_id, user_id, monday, badge) values (t.id, m.user_id, v_mon, v) on conflict do nothing;
      v_n := v_n + 1;
      insert into public.notifications (user_id, team_id, kind, cle, title, body, url, push_status)
      values (m.user_id, t.id, 'badge', 'badge:' || v_mon, '🎖️ Ton badge de la semaine est là', 'Il est déjà sur ta tête. Viens voir ce que tu as mérité.', '#/xp', 'silence')
      on conflict (user_id, cle) where cle is not null do nothing;
    end loop;
    if v_n > 0 then
      insert into public.feed_events (team_id, user_id, kind, cle, title)
      values (t.id, null, 'badges', 'badges:' || v_mon, 'Les badges de la semaine') on conflict (team_id, cle) do nothing;
    end if;
  end loop;
end;
$$;

create or replace function public.tac_lundi_tick(p_now timestamptz default now())
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.tac_expirer_duels(p_now);
  perform public.tac_finir_duels(p_now);
  perform public.tac_donner_badges(p_now);
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Ce que l'appli demande
-- ---------------------------------------------------------------------
-- Les duels que j'ai le droit de voir, les badges portés, et qui a déjà reçu un duel
create or replace function public.team_duels(p_team uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_mon date := public.tac_monday(now());
begin
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  return json_build_object(
    'duels', (select coalesce(json_agg(json_build_object(
                'id', d.id, 'a', d.challenger, 'b', d.opponent, 'status', d.status, 'monday', d.monday,
                'expires_at', case when d.status = 'propose' then d.expires_at end, 'winner', d.winner,
                'xp_a', coalesce(d.xp_challenger, case when d.status = 'en_cours' then public.tac_duel_xp(d.id, d.challenger) end),
                'xp_b', coalesce(d.xp_opponent,   case when d.status = 'en_cours' then public.tac_duel_xp(d.id, d.opponent) end))
                order by (v_uid in (d.challenger, d.opponent)) desc, d.created_at), '[]')
                from public.duels d
               where d.team_id = p_team and d.monday >= v_mon - 7
                 and (d.status in ('en_cours','fini')
                      or (d.status = 'propose' and d.expires_at > now() and v_uid in (d.challenger, d.opponent)))),
    'badges', (select coalesce(json_object_agg(w.user_id, w.badge), '{}') from (
                 select distinct on (user_id) user_id, badge from public.weekly_badges
                  where team_id = p_team order by user_id, monday desc) w),
    'pris', (select coalesce(json_agg(d.opponent), '[]') from public.duels d
              where d.team_id = p_team and d.monday = v_mon
                and (d.status in ('en_cours','fini') or (d.status = 'propose' and d.expires_at > now()))),
    -- Qui est en vrac : oui ou non, rien de plus
    'vrac', (select coalesce(json_agg(m.user_id), '[]') from public.team_members m
              join public.member_status v on v.team_id = m.team_id and v.user_id = m.user_id
             where m.team_id = p_team and v.unavailable_since is not null));
end;
$$;

-- Le profil d'un coéquipier. Pas de date sur les badges, pas de ressenti, pas de forme.
create or replace function public.team_profile(p_team uuid, p_user uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_team_member(p_team)
     or not exists (select 1 from public.team_members where team_id = p_team and user_id = p_user) then raise exception 'PAS_DANS_EQUIPE'; end if;
  return json_build_object(
    'badges', (select coalesce(json_object_agg(b.badge, b.n), '{}') from (
                 select badge, count(*) as n from public.weekly_badges where team_id = p_team and user_id = p_user group by badge) b),
    'duels',     (select count(*) from public.duels where team_id = p_team and status = 'fini' and p_user in (challenger, opponent)),
    'victoires', (select count(*) from public.duels where team_id = p_team and status = 'fini' and winner = p_user));
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Droits
-- ---------------------------------------------------------------------
revoke execute on function
  public.tac_xp_total(uuid, uuid), public.team_levels(uuid), public.tac_classement(uuid, date),
  public.log_activity(uuid, text, text, text, text, integer, numeric, integer),
  public.tac_on_activity(), public.tac_feed_activity(),
  public.tac_monday(timestamptz), public.tac_paris(date, integer), public.tac_duel_xp(uuid, uuid), public.tac_pseudo(uuid),
  public.tac_duel_notif(uuid, uuid, text, text, text, text, boolean),
  public.launch_duel(uuid, uuid), public.answer_duel(uuid, boolean), public.leave_duel(uuid),
  public.tac_expirer_duels(timestamptz), public.tac_duel_textes(text),
  public.tac_bonus(uuid, uuid, integer, text, uuid), public.tac_finir_duels(timestamptz),
  public.tac_on_vrac(), public.tac_duels_depart(),
  public.tac_badge(uuid, uuid, date), public.tac_donner_badges(timestamptz), public.tac_lundi_tick(timestamptz),
  public.team_duels(uuid), public.team_profile(uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  public.log_activity(uuid, text, text, text, text, integer, numeric, integer), public.team_levels(uuid),
  public.launch_duel(uuid, uuid), public.answer_duel(uuid, boolean), public.leave_duel(uuid),
  public.team_duels(uuid), public.team_profile(uuid, uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- 7. On branche le réveil du lundi, et on le lance une première fois
--    (les badges de la semaine dernière tombent tout de suite)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tac-lundi', '*/15 * * * *', 'select public.tac_lundi_tick()');
  end if;
  perform public.tac_lundi_tick();
end $$;

-- L'appli voit les nouveautés tout de suite
notify pgrst, 'reload schema';

-- Fin du palier 6. Supabase affiche cette ligne :
select '✅ Badges et duels installés : ' || (select count(*) from public.weekly_badges) || ' badge(s) distribué(s).' as "État du palier 6";
