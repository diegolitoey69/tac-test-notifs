-- =====================================================================
-- TAC : version 8.2 (l'onglet Équipe, la buvette, le bouton Chambrer)
-- À coller dans Supabase > SQL Editor > New query, puis Run.
-- À lancer après palier8.sql. Peut être relancé sans risque, rien n'est perdu.
--
--   chambrer()          envoie une vanne toute prête à un coéquipier.
--   marquer_equipe_lu() éteint le chiffre rouge de l'onglet Équipe.
--
-- Les règles :
--   - Que des vannes toutes prêtes, jamais de texte libre.
--   - Une vanne par jour et par personne visée.
--   - Jamais sur quelqu'un « en vrac », jamais sur soi.
--   - Une vanne ne sonne pas : elle allume le chiffre rouge dans l'appli.
--
-- Si palier5.sql, palier6.sql ou palier7.sql est relancé, relancer aussi celui-ci.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Une nouvelle sorte de ligne à la buvette : la vanne
-- ---------------------------------------------------------------------
alter table public.feed_events drop constraint if exists feed_events_kind_check;
alter table public.feed_events add constraint feed_events_kind_check
  check (kind in ('seance','niveau','arrivee','tac_semaine','defi_lance','defi_reussi','defi_fini','duel_lance','duel_fini','badges','bilan','treve_debut','treve_fin','vanne'));

-- ---------------------------------------------------------------------
-- 2. Les réactions et les vannes toutes prêtes
--    Pour en ajouter une : une ligne ici ET une ligne dans REACTIONS (js/defis.js).
-- ---------------------------------------------------------------------
create or replace function public.tac_reaction(p_code text)
returns table (famille text, texte text) language sql immutable set search_path = '' as $$
  select v.famille, v.texte from (values
    ('feu',       'emoji',  '🔥'),
    ('muscle',    'emoji',  '💪'),
    ('rire',      'emoji',  '😂'),
    ('bravo',     'emoji',  '👏'),
    ('toosmall',  'phrase', '🤏 Too small'),
    ('night',     'phrase', '💤 Night night'),
    ('picore',    'phrase', '🐦 Picore'),
    ('skibidi',   'phrase', '🤰 Skibidi pop pop'),
    ('grandmere', 'phrase', '👵 Même ma grand-mère est devant'),
    ('canape',    'phrase', '🛋️ Ton canapé te réclame'),
    ('jumelles',  'phrase', '🔭 Je te vois plus au classement')
  ) as v(code, famille, texte) where v.code = p_code;
$$;

-- En vrac en ce moment ? (la raison n'est jamais dite)
create or replace function public.tac_en_vrac(p_team uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.member_status where team_id = p_team and user_id = p_user and unavailable_since is not null);
$$;

-- Réagir : comme avant (palier5.sql), avec 2 changements :
-- pas de vanne sous la séance de quelqu'un en vrac, et la notif ouvre l'onglet Équipe.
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
    if v_fam = 'phrase' and e.user_id is not null and public.tac_en_vrac(e.team_id, e.user_id) then raise exception 'VANNE_VRAC'; end if;
    insert into public.feed_reactions (event_id, user_id, famille, code) values (p_event, v_uid, v_fam, p_code)
    on conflict (event_id, user_id, famille) do update set code = excluded.code, created_at = now();
  end if;

  -- La notif de l'auteur : UNE seule par nouvelle, mise à jour, qui ne sonne jamais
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
            left('👀 Ça réagit : ' || coalesce(e.title, 'ta nouvelle'), 80), left(v_txt, 240), '#/equipe', 'silence')
    on conflict (user_id, cle) where cle is not null do update
      set title = excluded.title, body = excluded.body, url = excluded.url, created_at = now(), read_at = null;
  else
    update public.notifications set body = left(v_txt, 240) where user_id = e.user_id and cle = 'reaction:' || p_event;
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Chambrer un coéquipier
-- ---------------------------------------------------------------------
create or replace function public.chambrer(p_team uuid, p_user uuid, p_code text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_fam text; v_txt text; v_cle text; v_id bigint; v_pseudo text;
begin
  if v_uid is null then raise exception 'PAS_CONNECTE'; end if;
  if not public.is_team_member(p_team)
     or not exists (select 1 from public.team_members where team_id = p_team and user_id = p_user) then raise exception 'PAS_DANS_EQUIPE'; end if;
  if p_user = v_uid then raise exception 'PAS_SOI'; end if;
  select r.famille, r.texte into v_fam, v_txt from public.tac_reaction(p_code) r;
  if v_fam is distinct from 'phrase' then raise exception 'REACTION_INCONNUE'; end if;
  if public.tac_en_vrac(p_team, p_user) then raise exception 'VANNE_VRAC'; end if;

  -- La clé contient le jour : la base refuse d'elle-même une 2e vanne à la même personne le même jour
  v_cle := 'vanne:' || v_uid || ':' || p_user || ':' || (now() at time zone 'Europe/Paris')::date;
  insert into public.feed_events (team_id, user_id, kind, cle, title, data)
  values (p_team, v_uid, 'vanne', v_cle, 'ta vanne', jsonb_build_object('b', p_user, 'code', p_code))
  on conflict (team_id, cle) do nothing returning id into v_id;
  if v_id is null then raise exception 'VANNE_DEJA'; end if;

  select pseudo into v_pseudo from public.profiles where id = v_uid;
  insert into public.notifications (user_id, team_id, kind, cle, title, body, url, push_status)
  values (p_user, p_team, 'vanne', v_cle, left(coalesce(v_pseudo, 'Quelqu''un') || ' te chambre', 80), v_txt, '#/equipe', 'silence')
  on conflict (user_id, cle) where cle is not null do nothing;
end;
$$;

-- Quelqu'un quitte l'équipe : les vannes qui le visaient partent avec lui
-- (celles qu'il a envoyées partent déjà, voir tac_feed_member dans palier5.sql)
create or replace function public.tac_vannes_depart() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.feed_events where team_id = old.team_id and kind = 'vanne' and data ->> 'b' = old.user_id::text;
  return old;
end;
$$;
drop trigger if exists tac_vannes_depart on public.team_members;
create trigger tac_vannes_depart after delete on public.team_members
  for each row execute function public.tac_vannes_depart();

-- ---------------------------------------------------------------------
-- 4. Le chiffre rouge de l'onglet Équipe : ce qui me concerne et que je n'ai pas vu.
--    La même liste est dans js/app.js (KINDS_EQUIPE).
-- ---------------------------------------------------------------------
create or replace function public.marquer_equipe_lu()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null
     and kind in ('vanne','reaction','duel_recu','duel_reponse','duel_fini','duel_arrete','defi_lance','defi_reussi','tac_semaine','badge');
$$;

-- ---------------------------------------------------------------------
-- 5. Droits
-- ---------------------------------------------------------------------
revoke execute on function
  public.tac_reaction(text), public.react(bigint, text), public.tac_en_vrac(uuid, uuid),
  public.chambrer(uuid, uuid, text), public.tac_vannes_depart(), public.marquer_equipe_lu()
  from public, anon, authenticated;
grant execute on function public.react(bigint, text), public.chambrer(uuid, uuid, text), public.marquer_equipe_lu() to authenticated;

-- L'appli voit les nouveautés tout de suite
notify pgrst, 'reload schema';

-- Fin de la version 8.2. Supabase affiche cette ligne :
select '✅ Version 8.2 installée : la buvette est ouverte.' as "État de la version 8.2";
