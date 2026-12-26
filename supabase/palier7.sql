-- =====================================================================
--  TAC (Tous au Charbon) : base de données, PALIER 7
--  Les bilans, les objectifs et le mode trêve.
--  À lancer APRÈS palier1.sql à palier6-4.sql.
--  À coller en une fois dans Supabase > SQL Editor > New query > Run.
--  Relancer ce script met à jour sans rien perdre.
--
--  IMPORTANT : si tu relances un jour un script plus ancien (palier2 à palier6-4),
--  relance palier7 en dernier : il remplace log_activity, tac_notif_tick et tac_badge
--  pour tenir compte du rythme de la trêve.
--
--  Ce que crée ce script :
--    bilans            un bilan = un entraînement où on teste tout le monde
--    bilan_mesures     un chiffre par joueur et par test
--    objectifs         l'objectif choisi par le joueur, validé par le coach
--    treves            les trêves (petite ou d'été), l'objectif d'équipe et le souvenir
--
--  Qui voit quoi : un joueur ne reçoit QUE ses propres résultats et son objectif.
--  Les coachs reçoivent tout. Aucune réponse de santé n'est enregistrée, nulle part.
--
--  Le rythme par semaine (en plus des entraînements) se règle dans tac_rythme(),
--  et dans RYTHME_TREVE de js/bilans.js : changer les deux.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Les tables. Aucun accès direct : l'appli passe par les fonctions plus bas.
-- ---------------------------------------------------------------------
create table if not exists public.bilans (
  id             uuid primary key default gen_random_uuid(),
  team_id        uuid not null references public.teams (id) on delete cascade,
  jour           date not null,
  cree_par       uuid references auth.users (id) on delete set null,
  objectifs_at   timestamptz,        -- quand le coach a demandé les objectifs
  objectifs_fin  date,               -- dernier jour pour répondre
  unique (team_id, jour)
);

create table if not exists public.bilan_mesures (
  bilan_id    uuid not null references public.bilans (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  test        text not null check (test in ('genou','saut','navette','pompes','planche','yoyo','lancers')),
  essais      numeric[] not null,    -- les essais ; pour le genou au mur : pied gauche, pied droit
  valeur      numeric not null,      -- celle qui compte (meilleur essai ; genou : le pied le plus raide)
  saisi_par   uuid references auth.users (id) on delete set null,
  updated_at  timestamptz not null default now(),
  primary key (bilan_id, user_id, test)
);
create index if not exists bilan_mesures_user_idx on public.bilan_mesures (user_id);

create table if not exists public.objectifs (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  bilan_id    uuid references public.bilans (id) on delete set null,
  quoi        text not null check (quoi in ('souffle','detente','vivacite','force','gainage','chevilles','adresse')),
  fois        integer not null check (fois between 1 and 3),        -- par semaine
  semaines    integer not null check (semaines between 4 and 6),
  phrase      text check (length(phrase) <= 140),
  debut       date,                  -- un lundi. Vide = pas encore validé par le coach
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (bilan_id, user_id)
);
create index if not exists objectifs_team_idx on public.objectifs (team_id, user_id);

create table if not exists public.treves (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams (id) on delete cascade,
  kind        text not null check (kind in ('petite','ete')),
  du          date not null,
  au          date not null check (au >= du),
  avec        boolean not null default false,       -- reste-t-il des entraînements ?
  annules     date[] not null default '{}',         -- les dates annulées PAR la trêve (remises si on l'arrête)
  cible       integer not null check (cible between 1 and 5000),
  joueurs     integer not null default 1,           -- joueurs au lancement (sert à alléger la cible si l'un est en vrac)
  resultat    jsonb,                                -- le souvenir, écrit à la fin
  finie_at    timestamptz,
  cree_par    uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists treves_team_idx on public.treves (team_id, du);

alter table public.bilans        enable row level security;
alter table public.bilan_mesures enable row level security;
alter table public.objectifs     enable row level security;
alter table public.treves        enable row level security;
revoke all on public.bilans, public.bilan_mesures, public.objectifs, public.treves from anon, authenticated;

-- 3 nouvelles sortes de nouvelles dans le fil
alter table public.feed_events drop constraint if exists feed_events_kind_check;
alter table public.feed_events add constraint feed_events_kind_check
  check (kind in ('seance','niveau','arrivee','tac_semaine','defi_lance','defi_reussi','defi_fini','duel_lance','duel_fini','badges','bilan','treve_debut','treve_fin'));

-- ---------------------------------------------------------------------
-- 2. Petits outils
-- ---------------------------------------------------------------------
create or replace function public.tac_aujourdhui()
returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Paris')::date $$;

-- Une notif du palier 7. Entre 22 h et 8 h : dans la cloche, sans sonner.
create or replace function public.tac_notif_p7(p_user uuid, p_team uuid, p_kind text, p_cle text, p_title text, p_body text, p_url text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_h integer := extract(hour from now() at time zone 'Europe/Paris');
begin
  if public.tac_notif_add(p_user, p_team, p_kind, p_cle, p_title, p_body, p_url) and (v_h >= 22 or v_h < 8) then
    update public.notifications set push_status = 'silence' where user_id = p_user and cle = p_cle and push_status is null;
  end if;
end;
$$;

-- « janvier », « d'avril » : pour écrire « Bilan de janvier », « Bilan d'avril »
create or replace function public.tac_bilan_nom(p_jour date)
returns text language sql immutable set search_path = '' as $$
  select 'Bilan ' || case when extract(month from p_jour) in (4, 8, 10) then 'd''' else 'de ' end ||
         (array['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'])[extract(month from p_jour)::int];
$$;

-- Un vrai progrès, ou juste le hasard de la mesure ? Les mêmes seuils sont dans js/bilans.js (TESTS).
-- Saut et pompes : estimations, à ajuster avec l'expérience.
create or replace function public.tac_progres(p_test text, p_avant numeric, p_apres numeric)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(case p_test
    when 'genou'   then p_apres - p_avant >= 1.5
    when 'saut'    then p_apres - p_avant >= 10
    when 'navette' then p_avant - p_apres >= 0.3
    when 'pompes'  then p_apres - p_avant >= 5
    when 'planche' then p_apres - p_avant >= greatest(10, p_avant * 0.15)
    when 'yoyo'    then p_apres - p_avant >= greatest(80, p_avant * 0.20)
    when 'lancers' then p_apres - p_avant >= 6 end, false);
$$;

-- ---------------------------------------------------------------------
-- 3. Le rythme de la trêve
-- ---------------------------------------------------------------------
-- Une semaine compte « en trêve » si la trêve en couvre au moins 4 jours.
-- Été : couper (1 semaine, ou 2 si l'été dure 8 semaines ou plus), entretenir,
-- puis remonter (les 3 dernières semaines, 2 si l'été est court).
create or replace function public.tac_treve_semaines(p_du date, p_au date, p_kind text)
returns table (monday date, phase text) language sql immutable set search_path = '' as $$
  with b as (select case when extract(isodow from p_du) <= 4 then date_trunc('week', p_du)::date else date_trunc('week', p_du)::date + 7 end as a,
                    case when extract(isodow from p_au) >= 4 then date_trunc('week', p_au)::date else date_trunc('week', p_au)::date - 7 end as z),
       s as (select g::date as m, (row_number() over (order by g))::int as i, (count(*) over ())::int as n
               from b, generate_series(b.a::timestamp, b.z::timestamp, interval '7 days') g)
  select s.m, case when p_kind = 'petite' then 'treve'
                   when s.i <= case when s.n >= 8 then 2 else 1 end then 'couper'
                   when s.i > s.n - case when s.n >= 6 then 3 when s.n >= 4 then 2 else 1 end then 'remonter'
                   else 'entretenir' end
    from s;
$$;

-- Le rythme d'une semaine : combien de séances on demande, combien rapportent des XP.
--   mob = combien de mobilités comptent dans l'objectif.
create or replace function public.tac_rythme(p_team uuid, p_monday date)
returns table (phase text, objectif integer, par_jour integer, par_semaine integer, mob integer)
language plpgsql stable security definer set search_path = '' as $$
declare v_exig text; v_avec boolean;
begin
  select exigence into v_exig from public.teams where id = p_team;
  par_jour := case v_exig when 'ambition' then 2 else 1 end;
  select s.phase, t.avec into phase, v_avec
    from public.treves t cross join lateral public.tac_treve_semaines(t.du, t.au, t.kind) s
   where t.team_id = p_team and s.monday = p_monday limit 1;
  if phase is null or phase = 'couper' then
    phase := coalesce(phase, 'saison');
    objectif := case when phase = 'couper' then 0 else case v_exig when 'ambition' then 5 when 'serieux' then 3 else 2 end end;
    par_semaine := case v_exig when 'ambition' then 6 when 'serieux' then 4 else 3 end;
    mob := 1;
  elsif v_avec then
    objectif := case v_exig when 'ambition' then 5 when 'serieux' then 4 else 3 end;
    par_semaine := objectif + 1; mob := 1;
  else
    objectif := case v_exig when 'ambition' then 6 when 'serieux' then 4 else 3 end;
    par_semaine := objectif + 1; mob := case v_exig when 'ambition' then 1 else 0 end;
  end if;
  return next;
end;
$$;

-- Le compteur de l'équipe : toutes les séances renfo et cardio (2 par jour et par personne au maximum),
-- plus une mobilité par semaine et par personne. Un joueur en vrac allège la cible de l'équipe.
create or replace function public.tac_treve_total(p_treve uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t record; v_sem integer; v_vrac integer; v_cible integer; v jsonb;
begin
  select * into t from public.treves where id = p_treve;
  if not found then return null; end if;
  select count(*) into v_sem from public.tac_treve_semaines(t.du, t.au, t.kind) s where s.phase <> 'couper';
  -- Les semaines où un joueur est (ou a été) en vrac ne lui sont pas demandées
  select count(*) into v_vrac
    from public.tac_treve_semaines(t.du, t.au, t.kind) s
    join public.team_members m on m.team_id = t.team_id and m.role = 'player'
   where s.phase <> 'couper' and s.monday <= public.tac_aujourdhui()
     and (exists (select 1 from public.vrac_weeks w where w.team_id = t.team_id and w.user_id = m.user_id and w.monday = s.monday)
          or exists (select 1 from public.member_status x where x.team_id = t.team_id and x.user_id = m.user_id and x.unavailable_since < public.tac_paris(s.monday + 7)));
  v_cible := greatest(1, round(t.cible * (1 - least(1, v_vrac::numeric / greatest(1, t.joueurs * greatest(1, v_sem))))))::int;

  with a as (select user_id, pillar, minutes, (done_at at time zone 'Europe/Paris')::date as j, public.tac_monday(done_at) as lundi
               from public.activities
              where team_id = t.team_id and done_at >= public.tac_paris(t.du) and done_at < public.tac_paris(t.au + 1)),
       parts as (select user_id, lundi, least(count(*), 2)::int as n from a where pillar <> 'mobilite' group by user_id, lundi, j
                 union all
                 select distinct user_id, lundi, 1 from a where pillar = 'mobilite')
  select jsonb_build_object(
           'total', coalesce((select sum(n) from parts), 0), 'cible', v_cible, 'semaines', v_sem,
           'minutes', coalesce((select sum(minutes) from a), 0),
           'record', coalesce((select max(x.n) from (select sum(n) as n from parts group by lundi) x), 0),
           'joueurs', coalesce((select jsonb_agg(jsonb_build_object('user_id', y.user_id, 'n', y.n, 'badge', y.n >= greatest(1, v_sem)) order by y.n desc, y.user_id)
                                  from (select user_id, sum(n)::int as n from parts group by user_id) y), '[]'))
    into v;
  return v;
end;
$$;

-- La fin d'une trêve : on écrit le souvenir, on prévient tout le monde. Une seule fois.
create or replace function public.tac_treve_finir(p_treve uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t record; v jsonb; v_ex text;
begin
  select * into t from public.treves where id = p_treve and finie_at is null for update;
  if not found then return; end if;
  v := public.tac_treve_total(t.id);
  update public.treves set resultat = v, finie_at = now() where id = t.id;
  insert into public.feed_events (team_id, user_id, kind, cle, title, data)
  values (t.team_id, null, 'treve_fin', 'treve_fin:' || t.id, 'Trêve pliée', jsonb_build_object('total', v -> 'total', 'cible', v -> 'cible'))
  on conflict (team_id, cle) do nothing;
  perform public.tac_notif_p7(m.user_id, t.team_id, 'treve', 'treve_fin:' || t.id, '⛺ Trêve pliée',
            (v ->> 'total') || ' séances à nous tous. Le souvenir est dans l''appli, et on reprend le rythme de saison.', '#/treve')
     from public.team_members m where m.team_id = t.team_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Ce que l'appli demande : les bilans et les objectifs
-- ---------------------------------------------------------------------
-- Tout d'un coup. Un joueur ne reçoit que ses mesures et ses objectifs.
create or replace function public.team_palier7(p_team uuid)
returns json language plpgsql stable security definer set search_path = '' as $$
declare v_coach boolean; v_uid uuid := auth.uid();
begin
  if not public.is_team_member(p_team) then raise exception 'PAS_DANS_EQUIPE'; end if;
  v_coach := public.is_team_coach(p_team);
  return json_build_object(
    'bilans', (select coalesce(json_agg(json_build_object('id', b.id, 'jour', b.jour, 'nom', public.tac_bilan_nom(b.jour),
                 'demande', b.objectifs_at is not null, 'fin', b.objectifs_fin) order by b.jour desc), '[]')
                 from public.bilans b where b.team_id = p_team),
    'mesures', (select coalesce(json_agg(json_build_object('b', x.bilan_id, 'u', x.user_id, 't', x.test, 'e', x.essais, 'v', x.valeur)), '[]')
                  from public.bilan_mesures x join public.bilans b on b.id = x.bilan_id
                 where b.team_id = p_team and (v_coach or x.user_id = v_uid)),
    'objectifs', (select coalesce(json_agg(json_build_object('id', o.id, 'b', o.bilan_id, 'u', o.user_id, 'quoi', o.quoi, 'fois', o.fois,
                    'semaines', o.semaines, 'phrase', o.phrase, 'debut', o.debut) order by o.created_at desc), '[]')
                    from public.objectifs o where o.team_id = p_team and (v_coach or o.user_id = v_uid)),
    'treve', (select json_build_object('id', t.id, 'kind', t.kind, 'du', t.du, 'au', t.au, 'avec', t.avec, 'total', public.tac_treve_total(t.id))
                from public.treves t where t.team_id = p_team and t.finie_at is null order by t.du limit 1),
    'souvenirs', (select coalesce(json_agg(json_build_object('id', s.id, 'kind', s.kind, 'du', s.du, 'au', s.au, 'fin', (s.finie_at at time zone 'Europe/Paris')::date,
                    'total', s.resultat) order by s.du desc), '[]')
                    from (select * from public.treves where team_id = p_team and finie_at is not null order by du desc limit 10) s));
end;
$$;

-- Commencer un bilan. Si l'autre coach vient de le faire, on rejoint le sien.
create or replace function public.start_bilan(p_team uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  insert into public.bilans (team_id, jour, cree_par) values (p_team, public.tac_aujourdhui(), auth.uid())
  on conflict (team_id, jour) do nothing returning id into v;
  if v is null then select id into v from public.bilans where team_id = p_team and jour = public.tac_aujourdhui(); end if;
  return v;
end;
$$;

create or replace function public.delete_bilan(p_bilan uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_team uuid;
begin
  select team_id into v_team from public.bilans where id = p_bilan;
  if v_team is null or not public.is_team_coach(v_team) then raise exception 'PAS_COACH'; end if;
  delete from public.feed_events where team_id = v_team and cle = 'bilan:' || p_bilan;
  delete from public.notifications where team_id = v_team and cle like 'objectif%:' || p_bilan || '%';
  delete from public.objectifs where bilan_id = p_bilan and debut is null;      -- les objectifs déjà validés continuent
  delete from public.bilans where id = p_bilan;
end;
$$;

-- Le chiffre d'un joueur à un test. p_essais vide = « pas fait » (efface).
create or replace function public.save_mesure(p_bilan uuid, p_user uuid, p_test text, p_essais numeric[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_team uuid; v_min numeric; v_max numeric; v_nb integer := 1; v numeric; v_ok integer;
begin
  select team_id into v_team from public.bilans where id = p_bilan;
  if v_team is null then raise exception 'BILAN_INTROUVABLE'; end if;
  if not public.is_team_coach(v_team) then raise exception 'PAS_COACH'; end if;
  if not exists (select 1 from public.team_members where team_id = v_team and user_id = p_user) then raise exception 'PAS_DANS_EQUIPE'; end if;
  case p_test
    when 'genou'   then v_min := 0;  v_max := 30;   v_nb := 2;
    when 'saut'    then v_min := 50; v_max := 400;  v_nb := 3;
    when 'navette' then v_min := 3;  v_max := 20;   v_nb := 3;
    when 'pompes'  then v_min := 0;  v_max := 200;
    when 'planche' then v_min := 1;  v_max := 1800;
    when 'yoyo'    then v_min := 0;  v_max := 3640;
    when 'lancers' then v_min := 0;  v_max := 20;
    else raise exception 'MESURE_INVALIDE';
  end case;
  select count(x), case when p_test in ('navette','genou') then min(x) else max(x) end into v_ok, v from unnest(p_essais) x;
  if coalesce(v_ok, 0) = 0 then
    delete from public.bilan_mesures where bilan_id = p_bilan and user_id = p_user and test = p_test;
    return;
  end if;
  if cardinality(p_essais) > v_nb or exists (select 1 from unnest(p_essais) x where x < v_min or x > v_max) then raise exception 'MESURE_INVALIDE'; end if;
  insert into public.bilan_mesures (bilan_id, user_id, test, essais, valeur, saisi_par)
  values (p_bilan, p_user, p_test, p_essais, v, auth.uid())
  on conflict (bilan_id, user_id, test) do update
    set essais = excluded.essais, valeur = excluded.valeur, saisi_par = excluded.saisi_par, updated_at = now();
end;
$$;

-- « Demander les objectifs » : 7 jours pour répondre. Une 2e fois : on relance ceux qui n'ont pas répondu.
create or replace function public.ask_goals(p_bilan uuid)
returns date language plpgsql security definer set search_path = '' as $$
declare b record; v_fin date := public.tac_aujourdhui() + 6;      -- 7 jours, aujourd'hui compris
   v_n integer; v_sur integer; v_testes integer;
begin
  select * into b from public.bilans where id = p_bilan for update;
  if not found or not public.is_team_coach(b.team_id) then raise exception 'PAS_COACH'; end if;
  if b.objectifs_at is not null and b.objectifs_fin >= public.tac_aujourdhui() then return b.objectifs_fin; end if;     -- déjà demandé
  update public.bilans set objectifs_at = coalesce(objectifs_at, now()), objectifs_fin = v_fin where id = p_bilan;
  perform public.tac_notif_p7(m.user_id, b.team_id, 'objectif', 'objectif:' || p_bilan || ':' || v_fin, '🎯 Choisis ton objectif',
            case when b.objectifs_at is null then 'Ton bilan est prêt. 3 questions rapides, tu as 7 jours.' else 'Il manque encore ta réponse. 3 questions, tu as 7 jours de plus.' end, '#/objectif')
     from public.team_members m
    where m.team_id = b.team_id and m.role = 'player'
      and not exists (select 1 from public.objectifs o where o.bilan_id = p_bilan and o.user_id = m.user_id);

  -- Dans le fil : un résultat commun, jamais un nom ni un chiffre personnel
  select count(distinct user_id) into v_testes from public.bilan_mesures where bilan_id = p_bilan;
  select count(*), count(*) filter (where x.ok) into v_sur, v_n from (
    select a.user_id, bool_or(public.tac_progres(a.test, p.valeur, a.valeur)) as ok
      from public.bilan_mesures a
      join lateral (select z.valeur from public.bilan_mesures z join public.bilans y on y.id = z.bilan_id
                     where y.team_id = b.team_id and y.jour < b.jour and z.user_id = a.user_id and z.test = a.test
                     order by y.jour desc limit 1) p on true
     where a.bilan_id = p_bilan group by a.user_id) x;
  if v_testes > 0 then
    insert into public.feed_events (team_id, user_id, kind, cle, title, data)
    values (b.team_id, null, 'bilan', 'bilan:' || p_bilan, public.tac_bilan_nom(b.jour), jsonb_build_object('n', v_n, 'sur', v_sur, 'testes', v_testes))
    on conflict (team_id, cle) do nothing;
  end if;
  return v_fin;
end;
$$;

-- Le joueur répond (et peut changer d'avis tant que le coach n'a pas validé)
create or replace function public.answer_goal(p_bilan uuid, p_quoi text, p_fois integer, p_semaines integer, p_phrase text)
returns void language plpgsql security definer set search_path = '' as $$
declare b record;
begin
  if auth.uid() is null then raise exception 'PAS_CONNECTE'; end if;
  select * into b from public.bilans where id = p_bilan;
  if not found or not public.is_team_member(b.team_id) then raise exception 'PAS_DANS_EQUIPE'; end if;
  if b.objectifs_at is null or b.objectifs_fin < public.tac_aujourdhui() then raise exception 'OBJECTIF_FERME'; end if;
  if exists (select 1 from public.objectifs where bilan_id = p_bilan and user_id = auth.uid() and debut is not null) then raise exception 'OBJECTIF_VALIDE'; end if;
  insert into public.objectifs (team_id, user_id, bilan_id, quoi, fois, semaines, phrase)
  values (b.team_id, auth.uid(), p_bilan, p_quoi, p_fois, p_semaines, nullif(left(trim(coalesce(p_phrase, '')), 140), ''))
  on conflict (bilan_id, user_id) do update
    set quoi = excluded.quoi, fois = excluded.fois, semaines = excluded.semaines, phrase = excluded.phrase, updated_at = now();
end;
$$;

-- Le coach valide, avec ses ajustements s'il y en a. Il peut aussi remplir pour un joueur qui n'a pas répondu.
-- L'objectif démarre ce lundi (si on est lundi, mardi ou mercredi), sinon lundi prochain.
create or replace function public.validate_goal(p_bilan uuid, p_user uuid, p_quoi text, p_fois integer, p_semaines integer)
returns void language plpgsql security definer set search_path = '' as $$
declare b record; v_j date := public.tac_aujourdhui(); v_debut date; v_avant date;
begin
  select * into b from public.bilans where id = p_bilan;
  if not found or not public.is_team_coach(b.team_id) then raise exception 'PAS_COACH'; end if;
  if not exists (select 1 from public.team_members where team_id = b.team_id and user_id = p_user) then raise exception 'PAS_DANS_EQUIPE'; end if;
  v_debut := date_trunc('week', v_j)::date + case when extract(isodow from v_j) <= 3 then 0 else 7 end;
  select debut into v_avant from public.objectifs where bilan_id = p_bilan and user_id = p_user;
  insert into public.objectifs (team_id, user_id, bilan_id, quoi, fois, semaines, debut)
  values (b.team_id, p_user, p_bilan, p_quoi, p_fois, p_semaines, v_debut)
  on conflict (bilan_id, user_id) do update
    set quoi = excluded.quoi, fois = excluded.fois, semaines = excluded.semaines, debut = coalesce(public.objectifs.debut, excluded.debut), updated_at = now();
  if v_avant is null then
    perform public.tac_notif_p7(p_user, b.team_id, 'objectif', 'objectif_ok:' || p_bilan, '🎯 Ton objectif est validé',
              case when v_debut > v_j then 'Ça démarre lundi. ' else 'C''est parti dès cette semaine. ' end || 'L''appli compte tes séances toute seule.', '#/objectif');
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Ce que l'appli demande : la trêve
-- ---------------------------------------------------------------------
-- p_gardes : les entraînements que le coach garde (petite trêve seulement). Tous les matchs sautent.
create or replace function public.launch_treve(p_team uuid, p_kind text, p_du date, p_au date, p_gardes date[], p_cible integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_j date := public.tac_aujourdhui(); v_id uuid; v_annules date[]; v_avec boolean; v_nb integer;
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if p_du is null or p_au is null or p_du < v_j or p_du > v_j + 200 then raise exception 'DATE_INVALIDE'; end if;
  if p_kind = 'petite' and p_au - p_du + 1 not between 7 and 35 then raise exception 'TREVE_DUREE_PETITE'; end if;
  if p_kind = 'ete' and p_au - p_du + 1 not between 21 and 92 then raise exception 'TREVE_DUREE_ETE'; end if;
  if p_cible is null or p_cible not between 1 and 5000 then raise exception 'MESURE_INVALIDE'; end if;
  perform 1 from public.teams where id = p_team for update;                        -- deux coachs en même temps : un seul passe
  if exists (select 1 from public.treves where team_id = p_team and finie_at is null) then raise exception 'TREVE_EN_COURS'; end if;

  -- « finie » ce jour-là, relancée le même jour : pas de chevauchement avec l'ancienne
  if exists (select 1 from public.treves where team_id = p_team and au >= p_du) then raise exception 'DATE_INVALIDE'; end if;

  select coalesce(array_agg(r.day) filter (where not (p_kind = 'petite' and r.kind = 'entrainement' and r.day = any (coalesce(p_gardes, '{}')))), '{}'),
         coalesce(bool_or(p_kind = 'petite' and r.kind = 'entrainement' and r.day = any (coalesce(p_gardes, '{}'))), false)
    into v_annules, v_avec
    from public.tac_rdv(p_team, p_du, p_au) r where not r.annule;
  insert into public.rdv_dates (team_id, day, annule) select p_team, d, true from unnest(v_annules) d
  on conflict (team_id, day) do update set annule = true;
  delete from public.notifications where team_id = p_team and cle in (select x || d from unnest(v_annules) d, unnest(array['presence_rappel:','presence_resume:']) x);

  select count(*) into v_nb from public.team_members m where m.team_id = p_team and m.role = 'player';
  insert into public.treves (team_id, kind, du, au, avec, annules, cible, joueurs, cree_par)
  values (p_team, p_kind, p_du, p_au, v_avec, v_annules, p_cible, greatest(1, v_nb), auth.uid()) returning id into v_id;

  insert into public.feed_events (team_id, user_id, kind, cle, title, data)
  values (p_team, null, 'treve_debut', 'treve_debut:' || v_id, 'Mode trêve', jsonb_build_object('du', p_du, 'au', p_au, 'cible', p_cible, 'kind', p_kind));
  perform public.tac_notif_p7(m.user_id, p_team, 'treve', 'treve_debut:' || v_id, '⛺ Mode trêve',
            'Du ' || public.tac_jour(p_du) || ' au ' || public.tac_jour(p_au) || '. Objectif d''équipe : ' || p_cible || ' séances.', '#/treve')
     from public.team_members m where m.team_id = p_team and m.user_id <> auth.uid();
  return v_id;
end;
$$;

-- Changer l'objectif d'équipe en route
create or replace function public.set_treve_cible(p_team uuid, p_cible integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if p_cible is null or p_cible not between 1 and 5000 then raise exception 'MESURE_INVALIDE'; end if;
  update public.treves set cible = p_cible where team_id = p_team and finie_at is null;
end;
$$;

-- Arrêter la trêve : elle s'arrête à hier, et les dates qu'elle avait annulées reviennent
-- (pas celles que le coach avait annulées lui-même avant). Pas encore commencée : elle disparaît.
create or replace function public.stop_treve(p_team uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare t record; v_j date := public.tac_aujourdhui();
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  select * into t from public.treves where team_id = p_team and finie_at is null order by du limit 1 for update;
  if not found then return; end if;
  update public.rdv_dates set annule = false where team_id = p_team and day = any (t.annules) and day >= v_j;
  if t.du >= v_j then
    delete from public.feed_events where team_id = p_team and cle = 'treve_debut:' || t.id;
    delete from public.notifications where team_id = p_team and cle = 'treve_debut:' || t.id;
    delete from public.treves where id = t.id;
  else
    update public.treves set au = least(au, v_j - 1) where id = t.id;
    perform public.tac_treve_finir(t.id);
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Le réveil du palier 7 (rappel d'objectif, étapes de l'été, fin de trêve)
-- ---------------------------------------------------------------------
create or replace function public.tac_palier7_tick(p_now timestamptz default now())
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (p_now at time zone 'Europe/Paris')::date; v_time time := (p_now at time zone 'Europe/Paris')::time;
  v_mon date := date_trunc('week', p_now at time zone 'Europe/Paris')::date;
  t record; b record; v_n integer; v_tot integer; r record;
begin
  -- Fin de trêve : le lendemain à 9 h
  if v_time >= '09:00' then
    for t in select id from public.treves where finie_at is null and au < v_day loop perform public.tac_treve_finir(t.id); end loop;
  end if;

  -- L'été change d'étape : le lundi à 9 h
  if v_day = v_mon and v_time >= '09:00' and v_time < '12:00' then
    for t in select x.id, x.team_id, s.phase from public.treves x cross join lateral public.tac_treve_semaines(x.du, x.au, x.kind) s
              where x.finie_at is null and x.kind = 'ete' and s.monday = v_mon and s.phase in ('entretenir', 'remonter') loop
      select * into r from public.tac_rythme(t.team_id, v_mon);
      perform public.tac_notif_p7(m.user_id, t.team_id, 'treve', 'treve_etape:' || t.id || ':' || t.phase,
                case t.phase when 'entretenir' then '🔥 Fini de couper' else '🚀 On remonte' end,
                r.objectif || ' séances par semaine' || case t.phase when 'entretenir' then ' : cardio, renfo et sauts.' else ', avec plus de sauts et d''appuis. La reprise approche.' end, '#/seance')
         from public.team_members m where m.team_id = t.team_id
          and not exists (select 1 from public.member_status s where s.team_id = m.team_id and s.user_id = m.user_id and s.unavailable_since is not null);
    end loop;
  end if;

  -- Objectif pas encore choisi : un seul rappel, à 18 h, la veille du dernier jour
  if v_time >= '18:00' and v_time < '20:00' then
    for b in select * from public.bilans where objectifs_fin between v_day and v_day + 1 loop
      perform public.tac_notif_p7(m.user_id, b.team_id, 'objectif', 'objectif_rappel:' || b.id, '🎯 Ton objectif t''attend',
                'Encore ' || (b.objectifs_fin - v_day + 1) || ' jour' || case when b.objectifs_fin > v_day then 's' else '' end || ' pour répondre à 3 questions.', '#/objectif')
         from public.team_members m
        where m.team_id = b.team_id and m.role = 'player' and not exists (select 1 from public.objectifs o where o.bilan_id = b.id and o.user_id = m.user_id);
    end loop;
  end if;

  if v_time >= '09:00' and v_time < '12:00' then
    -- Les 7 jours sont passés : les coachs ont tout
    for b in select * from public.bilans where objectifs_fin = v_day - 1 loop
      select count(*), count(o.id) into v_tot, v_n from public.team_members m left join public.objectifs o on o.bilan_id = b.id and o.user_id = m.user_id
       where m.team_id = b.team_id and m.role = 'player';
      perform public.tac_notif_p7(m.user_id, b.team_id, 'coach_objectifs', 'objectif_recus:' || b.id || ':' || b.objectifs_fin, '🎯 Les objectifs sont là',
                v_n || ' réponse' || case when v_n > 1 then 's' else '' end || ' sur ' || v_tot || '. Parles-en avec eux, puis valide.', '#/coach/objectifs')
         from public.team_members m where m.team_id = b.team_id and m.role = 'coach';
    end loop;
    -- Un objectif arrive au bout : le joueur est prévenu
    for r in select * from public.objectifs where debut is not null and debut + 7 * semaines = v_day loop
      if exists (select 1 from public.team_members where team_id = r.team_id and user_id = r.user_id) then
        perform public.tac_notif_p7(r.user_id, r.team_id, 'objectif', 'objectif_fini:' || r.id, '🏁 Ton objectif est terminé',
                  r.semaines || ' semaines, c''est fait. Viens voir ce que ça donne.', '#/objectif');
      end if;
    end loop;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Trois fonctions des paliers d'avant, avec le rythme de la trêve en plus
-- ---------------------------------------------------------------------
-- Même fonction que dans palier6-2.sql : seuls les plafonds d'XP suivent tac_rythme.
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
    -- Les plafonds renfo/cardio dépendent de l'exigence, et montent en trêve
    select r.par_jour, r.par_semaine into v_max_d, v_max_w from public.tac_rythme(p_team, v_week::date) r;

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

-- Même fonction que dans palier4.sql : objectif de la trêve, silence pendant la coupure,
-- et pas de « Match cette semaine ? » en trêve.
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
  v_rythme record; v_n integer; v_noms text; v_crames integer; v_usual smallint;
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
      select * into v_rythme from public.tac_rythme(r.team_id, v_mon);
      if v_type not in ('match', 'entrainement') and v_rythme.phase <> 'couper' then      -- semaine de coupure : on laisse tranquille
        select max(done_at) into v_last from public.activities where team_id = r.team_id and user_id = r.user_id;
        select count(*) filter (where pillar <> 'mobilite') + least(count(*) filter (where pillar = 'mobilite'), v_rythme.mob)
          into v_week from public.activities
         where team_id = r.team_id and user_id = r.user_id
           and done_at >= (v_mon::timestamp) at time zone 'Europe/Paris';
        v_obj := v_rythme.objectif;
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
       and (select y.phase from public.tac_rythme(c.team_id, v_mon) y) = 'saison'        -- pas de match pendant une trêve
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

-- Même fonction que dans palier6.sql : l'objectif de la semaine suit tac_rythme.
create or replace function public.tac_badge(p_team uuid, p_user uuid, p_monday date)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_deb timestamptz := public.tac_paris(p_monday); v_fin timestamptz := public.tac_paris(p_monday + 7);
  v_obj integer; s record; y record; v_suite integer; v_fait integer; v_nouveau boolean; v_merites text[] := '{}'; v text;
begin
  -- En vrac un jour ou plus cette semaine-là : on garde le badge d'avant
  if exists (select 1 from public.vrac_weeks where team_id = p_team and user_id = p_user and monday = p_monday)
     or exists (select 1 from public.member_status where team_id = p_team and user_id = p_user and unavailable_since < v_fin) then
    select badge into v from public.weekly_badges where team_id = p_team and user_id = p_user and monday < p_monday order by monday desc limit 1;
    return v;
  end if;

  select * into y from public.tac_rythme(p_team, p_monday);
  v_obj := greatest(2, y.objectif);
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
  v_fait := s.cardio + s.renfo + least(s.mob, y.mob);            -- même compte que l'objectif de l'appli

  if s.n = 0 and y.phase = 'couper' then return null; end if;      -- semaine de coupure : pas de canapé d'or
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
               where team_id = p_team and user_id = p_user and done_at >= v_deb and done_at < v_fin) x) w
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

-- ---------------------------------------------------------------------
-- 8. Droits : l'appli n'a accès qu'à ces fonctions, et chacune vérifie qui demande
-- ---------------------------------------------------------------------
revoke execute on function
  public.tac_aujourdhui(), public.tac_notif_p7(uuid, uuid, text, text, text, text, text), public.tac_bilan_nom(date),
  public.tac_progres(text, numeric, numeric), public.tac_treve_semaines(date, date, text), public.tac_rythme(uuid, date),
  public.tac_treve_total(uuid), public.tac_treve_finir(uuid), public.tac_palier7_tick(timestamptz),
  public.tac_notif_tick(timestamptz), public.tac_badge(uuid, uuid, date),
  public.log_activity(uuid, text, text, text, text, integer, numeric, integer),
  public.team_palier7(uuid), public.start_bilan(uuid), public.delete_bilan(uuid), public.save_mesure(uuid, uuid, text, numeric[]),
  public.ask_goals(uuid), public.answer_goal(uuid, text, integer, integer, text), public.validate_goal(uuid, uuid, text, integer, integer),
  public.launch_treve(uuid, text, date, date, date[], integer), public.set_treve_cible(uuid, integer), public.stop_treve(uuid)
  from public, anon, authenticated;
grant execute on function
  public.log_activity(uuid, text, text, text, text, integer, numeric, integer),
  public.team_palier7(uuid), public.start_bilan(uuid), public.delete_bilan(uuid), public.save_mesure(uuid, uuid, text, numeric[]),
  public.ask_goals(uuid), public.answer_goal(uuid, text, integer, integer, text), public.validate_goal(uuid, uuid, text, integer, integer),
  public.launch_treve(uuid, text, date, date, date[], integer), public.set_treve_cible(uuid, integer), public.stop_treve(uuid)
  to authenticated;

-- ---------------------------------------------------------------------
-- 9. On branche le réveil : toutes les 5 minutes, juste avant l'envoi des notifs
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('tac-palier7', '3-59/5 * * * *', 'select public.tac_palier7_tick()');
  end if;
end $$;

-- L'appli voit les nouveautés tout de suite
notify pgrst, 'reload schema';

-- Fin du palier 7. Supabase affiche cette ligne :
select '✅ Palier 7 installé : bilans, objectifs et mode trêve.' as "État du palier 7";
