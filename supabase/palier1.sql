-- =====================================================================
--  TAC (Tous au Charbon) : base de données, PALIER 1 (le socle), version 1.2
--  1.1 = têtes personnalisables ; 1.2 = têtes drôles, prénom, coach adjoint.
--  Relancer ce script met à jour sans rien perdre (comptes, équipes, niveaux).
--  À coller en une fois dans Supabase > SQL Editor > New query > Run.
--
--  Ce que crée ce script :
--    clubs            un club (prévu pour plusieurs clubs plus tard)
--    teams            une équipe, avec son code d'invitation
--    profiles         surnom (pseudo) + prénom + tête (avatar) de chaque personne
--    team_secrets     le code coach de chaque équipe (vu par le coach principal seul)
--    team_members     qui est dans quelle équipe, coach ou joueur
--    member_private   niveau physique + questionnaire (vu par soi et le coach)
--    health_data      taille / poids, avec consentement (vu par soi et le coach)
--
--  Règles de sécurité (RLS = "videur" à l'entrée de chaque table) :
--    - un joueur ne voit que les gens de son équipe ;
--    - niveau, taille, poids : visibles par la personne et son coach, personne d'autre ;
--    - créer / rejoindre une équipe passe par des fonctions contrôlées.
--
--  Le script peut être relancé sans danger : il ne supprime aucune donnée.
--
--  Paliers suivants (tables ajoutées plus tard, toutes rattachées à team_id + user_id) :
--    2 séances + XP     : sessions (catalogue), activities (séances faites, XP, ressenti), checkins (fatigue 1-5)
--    3 dashboard coach  : coach_notes, assessments (bilans), team_goals
--    4 notifications    : notification_prefs (le lien OneSignal utilise déjà l'id du compte)
--    5 vie de groupe    : feed_events, reactions, availability (statut "en vrac", coach voit "indisponible")
--    6 badges / duels   : badges, user_badges, challenges, challenge_members, duels
--    7 trêves / bilans  : truces, objectives
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. LES TABLES
-- ---------------------------------------------------------------------

create table if not exists public.clubs (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(trim(name)) between 1 and 60),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.teams (
  id          uuid primary key default gen_random_uuid(),
  club_id     uuid not null references public.clubs (id) on delete cascade,
  name        text not null check (char_length(trim(name)) between 1 and 40),
  sport       text not null default 'basket',          -- "habillage" futur pour d'autres sports
  invite_code text not null unique check (invite_code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  pseudo      text not null check (char_length(trim(pseudo)) between 2 and 20),
  avatar      text not null,                          -- la tête, en code (voir plus bas, partie 1 bis)
  tone        text not null default 'vestiaire'
              check (tone in ('soft','vestiaire','sans_filtre')),   -- intensité des messages (palier 5)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.team_members (
  team_id     uuid not null references public.teams (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  role        text not null default 'player' check (role in ('coach','player')),
  joined_at   timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index if not exists team_members_user_idx on public.team_members (user_id);

-- Niveau physique : propre à chaque équipe (le coach de l'équipe peut le changer)
create table if not exists public.member_private (
  team_id        uuid not null,
  user_id        uuid not null,
  level          text check (level in ('reprise','regulier','confirme')),
  level_source   text check (level_source in ('questionnaire','coach')),
  questionnaire  jsonb,                                   -- réponses brutes du mini-questionnaire
  outside_sports text[] not null default '{}',            -- pratique hors basket
  updated_at     timestamptz not null default now(),
  primary key (team_id, user_id),
  foreign key (team_id, user_id)
    references public.team_members (team_id, user_id) on delete cascade
);

-- Données santé : facultatives, jamais dans un classement ni le fil d'activité
create table if not exists public.health_data (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  height_cm          integer check (height_cm between 120 and 230),
  weight_kg          numeric(5,1) check (weight_kg between 35 and 200),
  health_consent_at  timestamptz,
  updated_at         timestamptz not null default now(),
  constraint health_needs_consent
    check ((height_cm is null and weight_kg is null) or health_consent_at is not null)
);


-- ---------------------------------------------------------------------
-- 1 bis. MISES À JOUR (version 1.1 puis 1.2) : on ajoute, on ne supprime rien
-- ---------------------------------------------------------------------

-- Le prénom, à côté du surnom (visible par toute l'équipe)
alter table public.profiles add column if not exists first_name text;
alter table public.profiles drop constraint if exists profiles_first_name_check;
alter table public.profiles add constraint profiles_first_name_check
  check (first_name is null or char_length(trim(first_name)) between 1 and 30);

-- Le code coach : sert à faire entrer un coach adjoint dans l'équipe.
-- Rangé à part, pour que les joueurs ne puissent jamais le voir.
create table if not exists public.team_secrets (
  team_id     uuid primary key references public.teams (id) on delete cascade,
  coach_code  text not null unique check (coach_code ~ '^[A-HJKMNP-Z2-9]{6}$')
);

-- Les têtes. Une tête = un code : peau-coupe-couleur-pilosité-expression-fond
--   Exemple : p4-iroquois-rose-guidon-e2-bleu
--   Les anciennes têtes (a1 à a8, puis version 1.1) sont converties en têtes drôles.
alter table public.profiles drop constraint if exists profiles_avatar_check;

update public.profiles set avatar = case avatar
    when 'a1' then 'p1-pics-brun-rien-e1-orange'
    when 'a2' then 'p3-hightop-noir-rien-e2-bleu'
    when 'a3' then 'p4-afro-noir-rien-e1-jaune'
    when 'a4' then 'p2-pics-brun-viking-e1-orange'
    when 'a5' then 'p3-chauve-noir-rien-e1-orange'
    when 'a6' then 'p1-iroquois-roux-rien-e4-bleu'
    when 'a7' then 'p3-palmier-noir-rien-e2-jaune'
    when 'a8' then 'p1-bol-chatain-guidon-e1-jaune'
    else 'p1-pics-brun-rien-e1-orange' end
  where avatar ~ '^a[1-8]$';

-- Version 1.1 → 1.2 : on garde peau, couleur, expression et fond ; on change coupe et barbe
update public.profiles p set avatar = concat_ws('-',
    split_part(p.avatar, '-', 1),
    case split_part(p.avatar, '-', 2)
      when 'buzz' then 'chauve' when 'waves' then 'eclair' when 'court' then 'pics' when 'crop' then 'bol'
      when 'midpart' then 'mulet' when 'quiff' then 'banane' when 'flow' then 'mulet' when 'manbun' then 'palmier'
      when 'boucles' then 'afro' when 'afro' then 'afro' when 'twists' then 'palmier' when 'castle' then 'dreads'
      when 'tresses' then 'iroquois' else 'hightop' end,
    split_part(p.avatar, '-', 3),
    case split_part(p.avatar, '-', 4)
      when 'b1' then 'guidon' when 'b2' then 'pointu' when 'b3' then 'biker' when 'b4' then 'viking' else 'rien' end,
    split_part(p.avatar, '-', 5),
    split_part(p.avatar, '-', 6))
  where p.avatar ~ '^p[1-4]-[a-z]+-[a-z]+-b[0-4]-e[1-4]-[a-z]+$';

-- Filet de sécurité : tout ce qui reste d'inconnu devient la tête par défaut
update public.profiles set avatar = 'p1-pics-brun-rien-e1-orange'
  where avatar !~ '^p[1-4]-(chauve|couronne|iroquois|pics|bol|mulet|banane|afro|hightop|palmier|cornes|houppe|eclair|dreads)-(blond|chatain|brun|noir|roux|gris|rose|vert)-(rien|guidon|morse|rouflaquettes|pointu|biker|viking)-e[1-4]-(orange|bleu|jaune)$'
    and avatar !~ '^f[1-4]-(choucroute|chignon|macarons|couettes|fifi|fusee|carre|sirene|boucles|perles|reveil|garconne|crete|zero|foulard)-(blond|chatain|brun|noir|roux|gris|rose|vert|violet|turquoise|cerise)-(rien|rousseur|creoles|levres|rondes|etoiles|bandeau|guerriere|bulle|concombre|moustache)-e[1-6]-(orange|bleu|jaune)$';

alter table public.profiles add constraint profiles_avatar_check check (
  avatar ~ '^p[1-4]-(chauve|couronne|iroquois|pics|bol|mulet|banane|afro|hightop|palmier|cornes|houppe|eclair|dreads)-(blond|chatain|brun|noir|roux|gris|rose|vert)-(rien|guidon|morse|rouflaquettes|pointu|biker|viking)-e[1-4]-(orange|bleu|jaune)$'
  or avatar ~ '^f[1-4]-(choucroute|chignon|macarons|couettes|fifi|fusee|carre|sirene|boucles|perles|reveil|garconne|crete|zero|foulard)-(blond|chatain|brun|noir|roux|gris|rose|vert|violet|turquoise|cerise)-(rien|rousseur|creoles|levres|rondes|etoiles|bandeau|guerriere|bulle|concombre|moustache)-e[1-6]-(orange|bleu|jaune)$'
);


-- ---------------------------------------------------------------------
-- 2. PETITES FONCTIONS D'AIDE (utilisées par les règles de sécurité)
--    "security definer" = la fonction regarde la liste des membres
--    avec un passe-partout, sans tourner en rond dans les règles.
-- ---------------------------------------------------------------------

create or replace function public.is_team_member(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team and user_id = auth.uid()
  );
$$;

create or replace function public.is_team_coach(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.team_members
    where team_id = p_team and user_id = auth.uid() and role = 'coach'
  );
$$;

-- Vrai si je suis le coach principal (celui qui a créé l'équipe)
create or replace function public.is_team_admin(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.teams
    where id = p_team and created_by = auth.uid()
  );
$$;

-- Vrai si moi et "p_user" sommes dans au moins une même équipe
create or replace function public.shares_team_with(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.team_members me
    join public.team_members other on other.team_id = me.team_id
    where me.user_id = auth.uid() and other.user_id = p_user
  );
$$;

-- Vrai si je suis coach d'une équipe où joue "p_user"
create or replace function public.is_coach_of(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.team_members me
    join public.team_members other on other.team_id = me.team_id
    where me.user_id = auth.uid() and me.role = 'coach' and other.user_id = p_user
  );
$$;

-- Fabrique un code de 6 caractères sans lettres ambiguës (pas de O/0, I/1, L)
create or replace function public.new_invite_code()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.teams where invite_code = code)
          and not exists (select 1 from public.team_secrets where coach_code = code);
  end loop;
  return code;
end;
$$;


-- ---------------------------------------------------------------------
-- 3. LES ACTIONS (appelées par l'appli)
-- ---------------------------------------------------------------------

-- Le coach crée son club + son équipe, et devient coach de l'équipe.
create or replace function public.create_team(p_team_name text, p_club_name text default null)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_club uuid;
  v_team uuid;
  v_code text;
begin
  if v_uid is null then raise exception 'PAS_CONNECTE'; end if;

  insert into public.clubs (name, created_by)
  values (coalesce(nullif(trim(p_club_name), ''), trim(p_team_name)), v_uid)
  returning id into v_club;

  v_code := public.new_invite_code();

  insert into public.teams (club_id, name, invite_code, created_by)
  values (v_club, trim(p_team_name), v_code, v_uid)
  returning id into v_team;

  insert into public.team_members (team_id, user_id, role)
  values (v_team, v_uid, 'coach');

  insert into public.team_secrets (team_id, coach_code)
  values (v_team, public.new_invite_code());

  return json_build_object('team_id', v_team, 'invite_code', v_code);
end;
$$;

-- On rejoint une équipe grâce au code reçu sur WhatsApp.
--   code joueur → joueur ; code coach → coach adjoint (accès à l'espace coach)
create or replace function public.join_team(p_code text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
  v_team public.teams%rowtype;
  v_role text := 'player';
begin
  if v_uid is null then raise exception 'PAS_CONNECTE'; end if;

  select * into v_team from public.teams where invite_code = v_code;
  if not found then
    select t.* into v_team from public.teams t
      join public.team_secrets s on s.team_id = t.id
      where s.coach_code = v_code;
    if not found then raise exception 'CODE_INCONNU'; end if;
    v_role := 'coach';
  end if;

  insert into public.team_members (team_id, user_id, role)
  values (v_team.id, v_uid, v_role)
  on conflict (team_id, user_id)
  do update set role = case when excluded.role = 'coach' then 'coach' else public.team_members.role end;

  return json_build_object('team_id', v_team.id, 'team_name', v_team.name, 'role', v_role);
end;
$$;

-- Le coach change le niveau d'un membre de son équipe.
create or replace function public.set_member_level(p_team uuid, p_user uuid, p_level text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  if p_level not in ('reprise','regulier','confirme') then raise exception 'NIVEAU_INVALIDE'; end if;
  if not exists (select 1 from public.team_members where team_id = p_team and user_id = p_user) then
    raise exception 'PAS_DANS_EQUIPE';
  end if;

  insert into public.member_private (team_id, user_id, level, level_source, updated_at)
  values (p_team, p_user, p_level, 'coach', now())
  on conflict (team_id, user_id)
  do update set level = excluded.level, level_source = 'coach', updated_at = now();
end;
$$;

-- Le coach fabrique un nouveau code (l'ancien ne marche plus).
create or replace function public.regenerate_invite_code(p_team uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not public.is_team_coach(p_team) then raise exception 'PAS_COACH'; end if;
  v_code := public.new_invite_code();
  update public.teams set invite_code = v_code where id = p_team;
  return v_code;
end;
$$;

-- Le coach principal fabrique un nouveau code coach (l'ancien ne marche plus).
create or replace function public.regenerate_coach_code(p_team uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not public.is_team_admin(p_team) then raise exception 'PAS_CHEF'; end if;
  v_code := public.new_invite_code();
  insert into public.team_secrets (team_id, coach_code) values (p_team, v_code)
  on conflict (team_id) do update set coach_code = excluded.coach_code;
  return v_code;
end;
$$;

-- Les équipes créées avant la version 1.2 reçoivent leur code coach
insert into public.team_secrets (team_id, coach_code)
select t.id, public.new_invite_code() from public.teams t
where not exists (select 1 from public.team_secrets s where s.team_id = t.id);

-- Droit à l'effacement : la personne supprime son compte et toutes ses données.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'PAS_CONNECTE'; end if;
  delete from auth.users where id = auth.uid();
end;
$$;


-- ---------------------------------------------------------------------
-- 4. QUI A LE DROIT DE QUOI (droits d'accès + règles RLS)
-- ---------------------------------------------------------------------

-- Les visiteurs non connectés ("anon") ne touchent à rien.
revoke all on public.clubs, public.teams, public.profiles, public.team_members,
              public.member_private, public.health_data, public.team_secrets from anon;

-- Les personnes connectées : uniquement ce dont l'appli a besoin.
revoke all on public.clubs, public.teams, public.profiles, public.team_members,
              public.member_private, public.health_data, public.team_secrets from authenticated;
grant select on public.team_secrets to authenticated;
grant select on public.clubs, public.teams, public.team_members to authenticated;
grant update (name) on public.teams to authenticated;
grant delete on public.team_members to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.member_private to authenticated;
grant select, insert, update, delete on public.health_data to authenticated;

-- Fonctions : seulement pour les personnes connectées.
revoke execute on function
  public.is_team_member(uuid), public.is_team_coach(uuid), public.shares_team_with(uuid),
  public.is_coach_of(uuid), public.new_invite_code(), public.create_team(text, text),
  public.join_team(text), public.set_member_level(uuid, uuid, text),
  public.regenerate_invite_code(uuid), public.delete_my_account(),
  public.is_team_admin(uuid), public.regenerate_coach_code(uuid)
  from public, anon;
grant execute on function
  public.is_team_member(uuid), public.is_team_coach(uuid), public.shares_team_with(uuid),
  public.is_coach_of(uuid), public.create_team(text, text), public.join_team(text),
  public.set_member_level(uuid, uuid, text), public.regenerate_invite_code(uuid),
  public.delete_my_account(), public.is_team_admin(uuid), public.regenerate_coach_code(uuid)
  to authenticated;

alter table public.clubs          enable row level security;
alter table public.teams          enable row level security;
alter table public.profiles       enable row level security;
alter table public.team_members   enable row level security;
alter table public.member_private enable row level security;
alter table public.health_data    enable row level security;
alter table public.team_secrets   enable row level security;

-- On efface les anciennes règles avant de les recréer (pour pouvoir relancer le script)
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies
           where schemaname = 'public'
             and tablename in ('clubs','teams','profiles','team_members','member_private','health_data','team_secrets')
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- CLUBS : je vois les clubs de mes équipes
create policy "clubs: voir mes clubs" on public.clubs for select to authenticated
  using (exists (select 1 from public.teams t where t.club_id = clubs.id and public.is_team_member(t.id)));

-- TEAMS : je vois mes équipes ; le coach peut renommer
create policy "teams: voir mes équipes" on public.teams for select to authenticated
  using (public.is_team_member(id));
create policy "teams: le coach renomme" on public.teams for update to authenticated
  using (public.is_team_coach(id)) with check (public.is_team_coach(id));

-- TEAM_MEMBERS : je vois les membres de mes équipes.
--   Tout le monde peut partir, sauf le coach principal.
--   Le coach principal peut retirer n'importe qui ; un coach adjoint, seulement des joueurs.
create policy "membres: voir mon équipe" on public.team_members for select to authenticated
  using (public.is_team_member(team_id));
create policy "membres: partir ou retirer" on public.team_members for delete to authenticated
  using ((user_id = auth.uid() and not public.is_team_admin(team_id))
         or (public.is_team_admin(team_id) and user_id <> auth.uid())
         or (public.is_team_coach(team_id) and role = 'player'));

-- TEAM_SECRETS : le code coach, visible par le coach principal seulement
create policy "code coach: coach principal" on public.team_secrets for select to authenticated
  using (public.is_team_admin(team_id));

-- PROFILES : je vois mon profil et ceux de mes coéquipiers ; je ne modifie que le mien
create policy "profils: voir coéquipiers" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_team_with(id));
create policy "profils: créer le mien" on public.profiles for insert to authenticated
  with check (id = auth.uid());
create policy "profils: modifier le mien" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- MEMBER_PRIVATE : moi + le coach de l'équipe. Le coach modifie via set_member_level.
create policy "niveau: moi ou mon coach" on public.member_private for select to authenticated
  using (user_id = auth.uid() or public.is_team_coach(team_id));
create policy "niveau: créer le mien" on public.member_private for insert to authenticated
  with check (user_id = auth.uid() and public.is_team_member(team_id));
create policy "niveau: modifier le mien" on public.member_private for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- HEALTH_DATA : moi + mes coachs en lecture ; moi seul en écriture
create policy "santé: moi ou mon coach" on public.health_data for select to authenticated
  using (user_id = auth.uid() or public.is_coach_of(user_id));
create policy "santé: créer la mienne" on public.health_data for insert to authenticated
  with check (user_id = auth.uid());
create policy "santé: modifier la mienne" on public.health_data for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "santé: effacer la mienne" on public.health_data for delete to authenticated
  using (user_id = auth.uid());

-- Fin du palier 1 (version 1.2). Si tout s'est bien passé, Supabase affiche "Success. No rows returned".
