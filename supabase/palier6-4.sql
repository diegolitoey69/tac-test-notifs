-- =====================================================================
-- TAC : version 6.4 (la couleur de l'enseigne)
-- À coller dans Supabase > SQL Editor > New query, puis Run.
-- À lancer après palier6-3.sql. Peut être relancé sans risque.
-- Sans ce fichier, l'appli marche : l'enseigne reste orange.
-- =====================================================================

alter table public.teams add column if not exists couleur text not null default 'orange';
alter table public.teams drop constraint if exists teams_couleur_check;
alter table public.teams add constraint teams_couleur_check check (couleur in ('orange','bleu','jaune'));

-- Les coachs de l'équipe peuvent la changer (même règle que pour le nom : « teams: le coach renomme »)
grant update (couleur) on public.teams to authenticated;

-- L'appli voit les nouveautés tout de suite
notify pgrst, 'reload schema';

-- Fin de la version 6.4. Supabase affiche cette ligne :
select '✅ Version 6.4 installée : l''enseigne est accrochée.' as "État de la version 6.4";
