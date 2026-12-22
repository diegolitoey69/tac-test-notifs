-- TAC 4.1 : la nouvelle adresse de l'appli, pour les liens des notifications.
-- À coller dans Supabase > SQL Editor > New query > Run. Résultat attendu : la nouvelle adresse.
create or replace function public.tac_site_url() returns text language sql immutable as
$$ select 'https://tous-au-charbon.pages.dev/' $$;
select public.tac_site_url() as "Nouvelle adresse";
