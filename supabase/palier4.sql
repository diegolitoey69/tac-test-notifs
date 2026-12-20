-- =====================================================================
--  TAC (Tous au Charbon) : base de données, PALIER 4 (notifications)
--  À lancer APRÈS palier1.sql, palier2.sql et palier3.sql.
--  À coller en une fois dans Supabase > SQL Editor > New query > Run.
--  Relancer ce script met à jour sans rien perdre.
--
--  Ce que crée ce script :
--    notif_prefs        les réglages de notifs de chaque joueur :
--                       mode « tout », « essentiel » (par défaut) ou « aucune »,
--                       heure du rappel (18h30 par défaut), rappel mobilité (option).
--    notifications      la liste des notifs de chacun (l'onglet cloche de l'appli).
--    team_match_weeks   le calendrier des matchs : un jour par semaine (ou « pas de match »).
--    tac_notif_tick()   le « réveil » : toutes les 5 minutes, il regarde l'heure,
--                       prépare les notifs du moment et les envoie par OneSignal.
--
--  Les notifs envoyées :
--    Joueur  - rappel de séance à son heure (rien les jours de match et d'entraînement),
--              version « relance » après 3 jours sans rien, version veille / lendemain de match ;
--            - rappel mobilité au moment choisi (option) ;
--            - « tout » seulement : un coéquipier passe un niveau, un nouveau arrive.
--    Coach   - résumé du jour à 21 h ;
--            - le lundi à 9 h : « Match ce week-end ? » si la semaine n'est pas remplie ;
--            - un nouveau joueur rejoint l'équipe.
--  Mode « aucune » : la notif arrive quand même dans l'onglet cloche, sans sonner.
--  Les notifs d'équipe ne sonnent jamais entre 22 h et 8 h.
--
--  LA CLÉ ONESIGNAL n'est PAS dans ce fichier (le dépôt GitHub est public).
--  Elle se range dans le coffre-fort de Supabase (Vault) avec la commande
--  du guide : select public.tac_set_onesignal_key('...');
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Les outils de Supabase : le réveil (pg_cron) et le facteur (pg_net)
-- ---------------------------------------------------------------------
do $$
begin
  begin
    create extension if not exists pg_cron with schema pg_catalog;
  exception when others then
    raise notice 'pg_cron pas disponible ici : %', sqlerrm;
  end;
  begin
    create extension if not exists pg_net with schema extensions;
  exception when others then
    raise notice 'pg_net pas disponible ici : %', sqlerrm;
  end;
end $$;

-- ---------------------------------------------------------------------
-- 1. Les réglages
-- ---------------------------------------------------------------------
-- Adresse de l'appli et identifiant OneSignal (publics, comme dans js/config.js)
create or replace function public.tac_site_url() returns text language sql immutable as
$$ select 'https://tac-test-notifs.dpinaudeau.workers.dev/' $$;
create or replace function public.tac_onesignal_app() returns text language sql immutable as
$$ select '4602efb0-f6bc-476f-9a22-1ee7c338ba58' $$;

-- ---------------------------------------------------------------------
-- 2. Les tables
-- ---------------------------------------------------------------------
create table if not exists public.notif_prefs (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  mode        text not null default 'essentiel' check (mode in ('tout','essentiel','aucune')),
  rappel      time not null default '18:30',
  mobilite    text check (mobilite in ('matin','midi','apresmidi','soir')),   -- null = pas de rappel mobilité
  updated_at  timestamptz not null default now()
);

create table if not exists public.notifications (
  id            bigserial primary key,
  user_id       uuid not null references auth.users (id) on delete cascade,
  team_id       uuid references public.teams (id) on delete cascade,
  kind          text not null,        -- rappel, relance, mobilite, coach_resume, coach_match, coach_nouveau, equipe_niveau, equipe_nouveau
  cle           text,                 -- anti-doublon : une seule notif par jour et par sorte
  title         text not null,
  body          text not null,
  url           text not null default '#/',
  created_at    timestamptz not null default now(),
  read_at       timestamptz,
  push_status   text check (push_status in ('envoyee','silence','erreur')),   -- null = pas encore traitée
  push_request  bigint
);
create unique index if not exists notifications_cle_idx on public.notifications (user_id, cle) where cle is not null;
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create index if not exists notifications_push_idx on public.notifications (created_at) where push_status is null;

create table if not exists public.team_match_weeks (
  team_id   uuid not null references public.teams (id) on delete cascade,
  monday    date not null,
  day       smallint check (day between 1 and 7),     -- null = pas de match cette semaine
  primary key (team_id, monday)
);

alter table public.notif_prefs enable row level security;
alter table public.notifications enable row level security;
alter table public.team_match_weeks enable row level security;

revoke all on public.notif_prefs, public.notifications, public.team_match_weeks from anon, authenticated;
grant select on public.notif_prefs, public.notifications, public.team_match_weeks to authenticated;

drop policy if exists "prefs: moi" on public.notif_prefs;
create policy "prefs: moi" on public.notif_prefs for select to authenticated using (user_id = auth.uid());
drop policy if exists "notifs: moi" on public.notifications;
create policy "notifs: moi" on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists "matchs: l'équipe" on public.team_match_weeks;
create policy "matchs: l'équipe" on public.team_match_weeks for select to authenticated using (public.is_team_member(team_id));

-- ---------------------------------------------------------------------
-- 3. Ce que l'appli peut demander
-- ---------------------------------------------------------------------
create or replace function public.save_notif_prefs(p_mode text, p_rappel text, p_mobilite text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'PAS_CONNECTE'; end if;
  if p_mode not in ('tout','essentiel','aucune') then raise exception 'MODE_INVALIDE'; end if;
  if p_mobilite is not null and p_mobilite not in ('matin','midi','apresmidi','soir') then raise exception 'MOMENT_INVALIDE'; end if;
  insert into public.notif_prefs (user_id, mode, rappel, mobilite, updated_at)
  values (auth.uid(), p_mode, coalesce(p_rappel, '18:30')::time, p_mobilite, now())
  on conflict (user_id) do update
    set mode = excluded.mode, rappel = excluded.rappel, mobilite = excluded.mobilite, updated_at = now();
end;
$$;

create or replace function public.mark_notifs_read()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null;
$$;

create or replace function public.clear_notifs()
returns void language sql security definer set search_path = '' as $$
  delete from public.notifications where user_id = auth.uid();
$$;

-- Le coach règle le match d'une semaine : un jour (1 = lundi … 7 = dimanche),
-- « pas de match » (p_day null), ou « comme d'habitude » (p_habituel = true).
create or replace function public.set_match_week(p_team uuid, p_monday date, p_day smallint, p_habituel boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if p_day is not null and p_day not between 1 and 7 then raise exception 'JOUR_INVALIDE'; end if;
  if extract(isodow from p_monday) <> 1 then raise exception 'PAS_UN_LUNDI'; end if;
  if coalesce(p_habituel, false) then
    delete from public.team_match_weeks where team_id = p_team and monday = p_monday;
  else
    insert into public.team_match_weeks (team_id, monday, day) values (p_team, p_monday, p_day)
    on conflict (team_id, monday) do update set day = excluded.day;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Le calendrier, vu par la base (même règle que dans l'appli)
-- ---------------------------------------------------------------------
-- Le jour de match d'une semaine : le calendrier, sinon la carte « cette semaine » du palier 2,
-- sinon le jour habituel. null = pas de match.
create or replace function public.tac_match_day(p_team uuid, p_monday date)
returns smallint language plpgsql stable security definer set search_path = '' as $$
declare v_row public.team_match_weeks; v_t public.teams;
begin
  select * into v_row from public.team_match_weeks where team_id = p_team and monday = p_monday;
  if found then return v_row.day; end if;
  select * into v_t from public.teams where id = p_team;
  if v_t.week_match_monday = p_monday then return v_t.week_match_day; end if;
  return v_t.match_day;
end;
$$;

create or replace function public.tac_is_match(p_team uuid, p_day date)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(public.tac_match_day(p_team, date_trunc('week', p_day)::date) = extract(isodow from p_day), false);
$$;

create or replace function public.tac_day_type(p_team uuid, p_day date)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when public.tac_is_match(p_team, p_day) then 'match'
    when public.tac_is_match(p_team, p_day + 1) then 'veille'
    when public.tac_is_match(p_team, p_day - 1) then 'lendemain'
    when extract(isodow from p_day)::smallint = any (coalesce((select training_days from public.teams where id = p_team), '{}')) then 'entrainement'
    else 'libre' end;
$$;

-- ---------------------------------------------------------------------
-- 5. Les textes : courts, cool, un peu chambreurs. {p} = le surnom.
--    Pour en ajouter : une ligne de plus dans la liste, c'est tout.
-- ---------------------------------------------------------------------
create or replace function public.tac_pick(p_list text[], p_pseudo text)
returns text language sql volatile as $$
  select replace(p_list[1 + floor(random() * array_length(p_list, 1))::int], '{p}', coalesce(p_pseudo, 'toi'));
$$;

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
      'Quelques minutes de mobilité : +20 XP et des articulations en acier.',
      'Prendre soin de son corps, c''est aussi s''entraîner. Go mobilité.',
      'Mobilité du jour pas encore faite. Les vieux du club te remercieront.',
      'Un peu de réflexes et d''étirements ? Ça paie, et ça fait du bien.']
    else array['TAC'] end;
$$;

-- Ajoute une notif (une seule par « cle »). Renvoie true si elle est nouvelle.
create or replace function public.tac_notif_add(p_user uuid, p_team uuid, p_kind text, p_cle text, p_title text, p_body text, p_url text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  insert into public.notifications (user_id, team_id, kind, cle, title, body, url)
  values (p_user, p_team, p_kind, p_cle, left(p_title, 80), left(p_body, 240), coalesce(p_url, '#/'))
  on conflict (user_id, cle) where cle is not null do nothing
  returning id into v_id;
  return v_id is not null;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Les notifs « d'équipe », au moment où ça arrive
-- ---------------------------------------------------------------------
-- Un joueur passe un niveau : ses coéquipiers le voient
create or replace function public.tac_on_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_total integer; v_before integer; v_after integer; v_pseudo text;
  v_titres text[] := array['Recrue','Banc de touche','Rotation','Sixième homme','Titulaire','Taulier','Capitaine','Légende du gymnase'];
begin
  if new.xp <= 0 then return new; end if;
  select coalesce(sum(xp), 0) into v_total from public.activities where team_id = new.team_id and user_id = new.user_id;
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
drop trigger if exists tac_activity_notif on public.activities;
create trigger tac_activity_notif after insert on public.activities
  for each row execute function public.tac_on_activity();

-- Un nouveau rejoint l'équipe : les coachs sont prévenus, les joueurs aussi (mode « tout »)
create or replace function public.tac_on_member() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_pseudo text;
begin
  select pseudo into v_pseudo from public.profiles where id = new.user_id;
  perform public.tac_notif_add(m.user_id, new.team_id,
           case when m.role = 'coach' then 'coach_nouveau' else 'equipe_nouveau' end, null,
           '👋 ' || coalesce(v_pseudo, 'Quelqu''un') || ' rejoint le vestiaire',
           case when m.role = 'coach' then 'Un de plus dans l''équipe. Il apparaît dans ton espace coach.'
                else 'Nouveau coéquipier. Montre-lui comment on bosse.' end,
           case when m.role = 'coach' then '#/coach' else '#/vestiaire' end)
    from public.team_members m where m.team_id = new.team_id and m.user_id <> new.user_id;
  return new;
end;
$$;
drop trigger if exists tac_member_notif on public.team_members;
create trigger tac_member_notif after insert on public.team_members
  for each row execute function public.tac_on_member();

-- ---------------------------------------------------------------------
-- 7. Le facteur : envoie par OneSignal les notifs pas encore traitées
-- ---------------------------------------------------------------------
create or replace function public.tac_onesignal_key() returns text
language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  begin
    select decrypted_secret into v from vault.decrypted_secrets where name = 'tac_onesignal_key' limit 1;
  exception when others then v := null;
  end;
  return nullif(trim(v), '');
end;
$$;

create or replace function public.tac_push_pending(p_now timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_key text := public.tac_onesignal_key(); v_req bigint; v_n integer := 0;
  v_heure integer := extract(hour from p_now at time zone 'Europe/Paris');
begin
  for r in
    select n.*, coalesce(p.mode, 'essentiel') as mode
      from public.notifications n left join public.notif_prefs p on p.user_id = n.user_id
     where n.push_status is null and n.created_at > p_now - interval '3 hours'
     order by n.id limit 200
  loop
    -- Qui sonne ? « aucune » : rien. « essentiel » : ce qui me concerne. « tout » : tout.
    -- Les nouvelles de l'équipe ne sonnent jamais la nuit (22 h - 8 h).
    if r.mode = 'aucune'
       or (r.kind like 'equipe_%' and (r.mode <> 'tout' or v_heure >= 22 or v_heure < 8)) then
      update public.notifications set push_status = 'silence' where id = r.id;
      continue;
    end if;
    if v_key is null then continue; end if;      -- pas encore de clé : on réessaiera
    begin
      v_req := net.http_post(
        url := 'https://api.onesignal.com/notifications?c=push',
        body := jsonb_build_object(
          'app_id', public.tac_onesignal_app(),
          'include_aliases', jsonb_build_object('external_id', jsonb_build_array(r.user_id::text)),
          'target_channel', 'push',
          'headings', jsonb_build_object('en', r.title, 'fr', r.title),
          'contents', jsonb_build_object('en', r.body, 'fr', r.body),
          'url', public.tac_site_url() || r.url),
        headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Key ' || v_key),
        timeout_milliseconds := 5000);
      update public.notifications set push_status = 'envoyee', push_request = v_req where id = r.id;
      v_n := v_n + 1;
    exception when others then
      update public.notifications set push_status = 'erreur' where id = r.id;
    end;
  end loop;
  return v_n;
end;
$$;

-- ---------------------------------------------------------------------
-- 8. Le réveil : toutes les 5 minutes
-- ---------------------------------------------------------------------
create or replace function public.tac_notif_tick(p_now timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_loc   timestamp := p_now at time zone 'Europe/Paris';
  v_day   date := v_loc::date;
  v_time  time := v_loc::time;
  v_mon   date := date_trunc('week', v_loc)::date;
  v_start timestamptz := (v_day::timestamp) at time zone 'Europe/Paris';    -- minuit, heure de Paris
  r record; c record;
  v_type text; v_last timestamptz; v_week integer; v_obj integer; v_kind text; v_t text; v_b text; v_url text;
  v_n integer; v_noms text; v_crames integer; v_usual smallint;
  v_jours text[] := array['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'];
begin
  -- A. Les joueurs (le coach aussi : il joue)
  for r in
    select m.team_id, m.user_id, m.joined_at, pr.pseudo,
           coalesce(p.rappel, '18:30'::time) as rappel, p.mobilite, t.exigence,
           exists (select 1 from public.member_status s where s.team_id = m.team_id and s.user_id = m.user_id and s.unavailable_since is not null) as vrac
      from public.team_members m
      join public.teams t on t.id = m.team_id
      left join public.profiles pr on pr.id = m.user_id
      left join public.notif_prefs p on p.user_id = m.user_id
  loop
    if r.vrac then continue; end if;

    -- Rappel de séance, à l'heure choisie (fenêtre de 2 h pour ne jamais le rater)
    if v_time >= r.rappel and v_time < r.rappel + interval '2 hours'
       and not exists (select 1 from public.notifications where user_id = r.user_id and cle = 'rappel:' || v_day)
       and not exists (select 1 from public.activities a where a.team_id = r.team_id and a.user_id = r.user_id and a.done_at >= v_start) then
      v_type := public.tac_day_type(r.team_id, v_day);
      if v_type not in ('match', 'entrainement') then
        select max(done_at) into v_last from public.activities where team_id = r.team_id and user_id = r.user_id;
        select count(*) filter (where pillar <> 'mobilite') + least(count(*) filter (where pillar = 'mobilite'), 1)
          into v_week from public.activities
         where team_id = r.team_id and user_id = r.user_id
           and done_at >= (v_mon::timestamp) at time zone 'Europe/Paris';
        v_obj := case r.exigence when 'ambition' then 5 when 'serieux' then 3 else 2 end;
        if coalesce(v_last, r.joined_at) < p_now - interval '3 days' then v_kind := 'relance';
        elsif v_type = 'veille' then v_kind := 'veille';
        elsif v_type = 'lendemain' then v_kind := 'lendemain';
        elsif v_week >= v_obj then v_kind := 'objectif';
        else v_kind := 'rappel'; end if;
        perform public.tac_notif_add(r.user_id, r.team_id, case when v_kind = 'relance' then 'relance' else 'rappel' end,
                 'rappel:' || v_day,
                 public.tac_pick(public.tac_textes(v_kind || '_titre'), r.pseudo),
                 public.tac_pick(public.tac_textes(v_kind), r.pseudo), '#/seance');
      end if;
    end if;

    -- Rappel mobilité (option), au moment choisi, si pas encore faite aujourd'hui
    if r.mobilite is not null then
      v_t := case r.mobilite when 'matin' then '08:30' when 'midi' then '12:30' when 'apresmidi' then '16:30' else '20:30' end;
      if v_time >= v_t::time and v_time < v_t::time + interval '2 hours'
         and not exists (select 1 from public.notifications where user_id = r.user_id and cle = 'mobilite:' || v_day)
         and not exists (select 1 from public.activities a where a.team_id = r.team_id and a.user_id = r.user_id
                         and a.pillar = 'mobilite' and a.done_at >= v_start) then
        perform public.tac_notif_add(r.user_id, r.team_id, 'mobilite', 'mobilite:' || v_day,
                 public.tac_pick(public.tac_textes('mobilite_titre'), r.pseudo),
                 public.tac_pick(public.tac_textes('mobilite'), r.pseudo), '#/seance');
      end if;
    end if;
  end loop;

  -- B. Les coachs
  for c in
    select m.team_id, m.user_id from public.team_members m where m.role = 'coach'
  loop
    -- Résumé du jour, 21 h
    if v_time >= '21:00' and v_time < '23:00'
       and not exists (select 1 from public.notifications where user_id = c.user_id and cle = 'coach_resume:' || v_day) then
      select count(*), string_agg(distinct pr.pseudo, ', ')
        into v_n, v_noms
        from public.activities a left join public.profiles pr on pr.id = a.user_id
       where a.team_id = c.team_id and a.done_at >= v_start;
      select count(*) into v_crames from public.checkins k where k.team_id = c.team_id and k.day = v_day and k.fatigue = 5;
      if v_n = 0 then
        v_b := public.tac_pick(array['0 séance aujourd''hui. Le canapé mène 1-0.', 'Journée calme : personne n''a bougé. Demain, ça repart.'], null);
      else
        v_b := v_n || ' séance' || case when v_n > 1 then 's' else '' end || ' aujourd''hui : ' ||
               case when length(v_noms) > 90 then left(v_noms, 87) || '…' else v_noms end || '.';
      end if;
      if v_crames > 0 then v_b := v_b || ' ' || v_crames || ' cramé' || case when v_crames > 1 then 's' else '' end || '.'; end if;
      perform public.tac_notif_add(c.user_id, c.team_id, 'coach_resume', 'coach_resume:' || v_day,
               '📋 Le résumé du jour', v_b, '#/coach');
    end if;

    -- Lundi 9 h : « Match ce week-end ? » si la semaine n'est pas encore remplie
    if extract(isodow from v_day) = 1 and v_time >= '09:00' and v_time < '12:00'
       and not exists (select 1 from public.team_match_weeks w where w.team_id = c.team_id and w.monday = v_mon)
       and not exists (select 1 from public.teams t where t.id = c.team_id and t.week_match_monday = v_mon)
       and not exists (select 1 from public.notifications where user_id = c.user_id and cle = 'coach_match:' || v_day) then
      select match_day into v_usual from public.teams where id = c.team_id;
      perform public.tac_notif_add(c.user_id, c.team_id, 'coach_match', 'coach_match:' || v_day,
               '🏀 Match cette semaine ?',
               case when v_usual is not null then 'D''habitude c''est ' || v_jours[v_usual] || '. Touche pour confirmer ou changer, 2 secondes.'
                    else 'Dis-le à l''appli en 2 touches : elle adapte les séances de tes joueurs.' end,
               '#/coach');
    end if;
  end loop;

  -- C. On envoie
  return public.tac_push_pending(p_now);
end;
$$;

-- Bouton « M'envoyer une notif de test » (une par minute au maximum)
create or replace function public.send_test_notif()
returns text language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'PAS_CONNECTE'; end if;
  if exists (select 1 from public.notifications where user_id = auth.uid() and kind = 'test'
             and created_at > now() - interval '1 minute') then
    return 'attends';
  end if;
  insert into public.notifications (user_id, kind, title, body, url)
  values (auth.uid(), 'test', '🏀 Test réussi !', 'Si tu lis ça, les notifs TAC marchent. Au charbon !', '#/notifs');
  if public.tac_onesignal_key() is null then return 'pas_de_cle'; end if;
  perform public.tac_push_pending(now());
  return 'ok';
end;
$$;

-- Ranger la clé OneSignal dans le coffre-fort (Vault). Seul le propriétaire de la base peut le faire.
create or replace function public.tac_set_onesignal_key(p_key text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_key is null or length(trim(p_key)) < 20 or p_key like '%COLLE%' then
    return '❌ Ce n''est pas une clé. Recopie la clé OneSignal entre les apostrophes.';
  end if;
  select id into v_id from vault.secrets where name = 'tac_onesignal_key';
  if v_id is null then
    perform vault.create_secret(trim(p_key), 'tac_onesignal_key', 'Clé OneSignal de TAC');
  else
    perform vault.update_secret(v_id, trim(p_key));
  end if;
  return public.tac_notif_etat();
end;
$$;

-- L'état des notifs, en clair (affiché à la fin de ce script)
create or replace function public.tac_notif_etat()
returns text language plpgsql security definer set search_path = '' as $$
declare v_cron boolean := false; v_net boolean;
begin
  v_net := exists (select 1 from pg_extension where extname = 'pg_net');
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute 'select exists (select 1 from cron.job where jobname = ''tac-notifs'')' into v_cron;
  end if;
  if not v_cron or not v_net then
    return '⚠️ Le réveil des notifs n''est pas branché. Active « Cron » et « pg_net » dans Supabase (voir le guide), puis relance palier4.sql.';
  end if;
  if public.tac_onesignal_key() is null then
    return '🟡 Presque : il manque la clé OneSignal (étape suivante du guide).';
  end if;
  return '✅ Tout est prêt : les notifs partent toutes les 5 minutes.';
end;
$$;

-- ---------------------------------------------------------------------
-- 9. Droits : l'appli n'a accès qu'à ses réglages, sa liste et le calendrier
-- ---------------------------------------------------------------------
revoke execute on function
  public.save_notif_prefs(text, text, text), public.mark_notifs_read(), public.clear_notifs(),
  public.set_match_week(uuid, date, smallint, boolean), public.send_test_notif(),
  public.tac_match_day(uuid, date), public.tac_is_match(uuid, date), public.tac_day_type(uuid, date),
  public.tac_pick(text[], text), public.tac_textes(text),
  public.tac_notif_add(uuid, uuid, text, text, text, text, text),
  public.tac_on_activity(), public.tac_on_member(),
  public.tac_onesignal_key(), public.tac_push_pending(timestamptz), public.tac_notif_tick(timestamptz),
  public.tac_set_onesignal_key(text), public.tac_notif_etat()
  from public, anon, authenticated;
grant execute on function
  public.save_notif_prefs(text, text, text), public.mark_notifs_read(), public.clear_notifs(),
  public.set_match_week(uuid, date, smallint, boolean), public.send_test_notif()
  to authenticated;

-- ---------------------------------------------------------------------
-- 10. On branche le réveil (toutes les 5 minutes)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tac-notifs', '*/5 * * * *', 'select public.tac_notif_tick()');
  end if;
end $$;

-- Fin du palier 4. Supabase affiche l'état des notifs juste en dessous.
select public.tac_notif_etat() as "État des notifications";
