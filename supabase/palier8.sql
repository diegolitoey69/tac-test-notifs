-- =====================================================================
-- TAC : version 8.0 (l'équipe femmes)
-- À coller dans Supabase > SQL Editor > New query, puis Run.
-- À lancer après palier7.sql. Peut être relancé sans risque.
-- Rien ne change pour une équipe basket : ni séance, ni XP, ni notif, ni droit.
--
-- Une équipe femmes est une équipe comme les autres, avec teams.sport = 'forme'.
-- Si un jour palier1.sql ou palier2.sql est relancé, relancer aussi celui-ci.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Les têtes femmes (le code commence par « f »)
-- ---------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_avatar_check;
alter table public.profiles add constraint profiles_avatar_check check (
  avatar ~ '^p[1-4]-(chauve|couronne|iroquois|pics|bol|mulet|banane|afro|hightop|palmier|cornes|houppe|eclair|dreads)-(blond|chatain|brun|noir|roux|gris|rose|vert)-(rien|guidon|morse|rouflaquettes|pointu|biker|viking)-e[1-4]-(orange|bleu|jaune)$'
  or avatar ~ '^f[1-4]-(choucroute|chignon|macarons|couettes|fifi|fusee|carre|sirene|boucles|perles|reveil|garconne|crete|zero|foulard)-(blond|chatain|brun|noir|roux|gris|rose|vert|violet|turquoise|cerise)-(rien|rousseur|creoles|levres|rondes|etoiles|bandeau|guerriere|bulle|concombre|moustache)-e[1-6]-(orange|bleu|jaune)$'
);

-- ---------------------------------------------------------------------
-- 2. Créer une équipe femmes : comme create_team, avec ses réglages tout prêts
--    (3 séances par semaine, aucun entraînement, aucun match)
-- ---------------------------------------------------------------------
create or replace function public.create_team_femmes(p_team_name text)
returns json language plpgsql security definer set search_path = '' as $$
declare v json;
begin
  v := public.create_team(p_team_name, null);
  update public.teams
     set sport = 'forme', exigence = 'serieux', training_days = '{}', match_day = null, settings_at = now()
   where id = (v ->> 'team_id')::uuid;
  return v;
end;
$$;
revoke execute on function public.create_team_femmes(text) from public, anon;
grant execute on function public.create_team_femmes(text) to authenticated;

-- Vrai pour une équipe femmes
create or replace function public.tac_est_forme(p_team uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams where id = p_team and sport = 'forme');
$$;
revoke execute on function public.tac_est_forme(uuid) from public, anon;
grant execute on function public.tac_est_forme(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 3. La cheffe d'équipe ne voit pas les détails des autres
--    (forme du jour, ressenti, questionnaire). Règles en plus, réservées aux équipes femmes :
--    celles des équipes basket ne bougent pas.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['activities', 'checkins', 'member_private'] loop
    execute format('drop policy if exists "équipe femmes: moi seule" on public.%I', t);
    execute format('create policy "équipe femmes: moi seule" on public.%I as restrictive for select to authenticated
                    using (user_id = (select auth.uid()) or not public.tac_est_forme(team_id))', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4. Les notifs et le fil d'une équipe femmes : au féminin, et sans les notifs de coach
-- ---------------------------------------------------------------------
create or replace function public.tac_feminin(p_txt text)
returns text language plpgsql immutable set search_path = '' as $$
declare
  v text := p_txt; x text[];
  v_mots text[] := array[
    ['Un de plus dans l''équipe. Il apparaît dans ton espace coach.', 'Une de plus dans l''équipe !'],
    ['Nouveau coéquipier. Montre-lui', 'Nouvelle copine. Montre-lui'],
    ['Un coéquipier', 'Une coéquipière'],
    ['Banc de touche. Et toi', 'Échauffée. Et toi'],
    ['Rotation. Et toi', 'Régulière. Et toi'],
    ['Sixième homme. Et toi', 'Costaude. Et toi'],
    ['Titulaire. Et toi', 'Infatigable. Et toi'],
    ['Taulier. Et toi', 'Taulière. Et toi'],
    ['Légende du gymnase. Et toi', 'Légende du vestiaire. Et toi'],
    ['Recrue. Et toi', 'Petite nouvelle. Et toi'],
    ['Les playoffs se gagnent maintenant', 'La médaille se gagne maintenant'],
    ['Ton coach regarde', 'Les copines regardent'],
    ['Les vieux du club te remercieront', 'Ton dos te remerciera'],
    ['On t''a perdu,', 'On t''a perdue,'],
    ['le Charbonneur', 'la Charbonneuse'],
    ['Charbonneur', 'Charbonneuse'],
    ['joueurs actifs', 'joueuses actives'],
    ['à nous tous', 'à nous toutes'],
    ['Pas de vainqueur', 'Pas de gagnante'],
    ['Deux gagnants', 'Deux gagnantes'],
    ['la table de marque', 'la voisine'],
    ['offerts par le club', 'offerts par l''équipe'],
    ['🏀', '🔥']];
begin
  foreach x slice 1 in array v_mots loop v := replace(v, x[1], x[2]); end loop;
  return v;
end;
$$;

create or replace function public.tac_femmes_notif() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.team_id is null or not public.tac_est_forme(new.team_id) then return new; end if;
  -- Pas de résumé du soir, de « Match cette semaine ? » ni de présences
  if new.kind in ('coach_resume', 'coach_match') or new.kind like 'presence%' then return null; end if;
  new.title := left(public.tac_feminin(new.title), 80);
  new.body  := left(public.tac_feminin(new.body), 240);
  return new;
end;
$$;
drop trigger if exists tac_femmes on public.notifications;
create trigger tac_femmes before insert on public.notifications
  for each row execute function public.tac_femmes_notif();

revoke execute on function public.tac_feminin(text), public.tac_femmes_notif() from public, anon, authenticated;

-- L'appli voit les nouveautés tout de suite
notify pgrst, 'reload schema';

-- Fin de la version 8.0. Supabase affiche cette ligne :
select '✅ Version 8.0 installée : l''équipe femmes peut entrer au vestiaire.' as "État de la version 8.0";
