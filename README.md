# TAC · Tous au Charbon

Appli de prépa physique pour une équipe de basket amateur.
« Ce que les joueurs font quand le coach ne les voit pas. »

Ce code appartient à Diego. Ce fichier explique comment il est rangé, pour le modifier soi-même ou le confier à n'importe quel outil (Claude, ChatGPT, Gemini, AI Studio, un développeur).

---

## En une phrase

C'est un **site web qui s'installe sur l'écran d'accueil** (une "PWA"), sans étape de fabrication : les fichiers de ce dossier sont servis tels quels par Cloudflare. Les données sont dans **Supabase**, les notifications passent par **OneSignal**.

## Où est quoi

| Fichier | À quoi il sert | On le modifie pour... |
|---|---|---|
| `index.html` | La page unique de l'appli (le cadre) | Presque jamais |
| `js/config.js` | Adresses Supabase et OneSignal | Changer de base ou de compte |
| `js/app.js` | Tout le fonctionnement : écrans, boutons, règles | Ajouter un écran, changer un texte |
| `js/avatars.js` | Les têtes personnalisables (teint, coupes, couleurs, barbes, expressions, fonds) | Ajouter une coupe, retoucher un dessin |
| `img/` | Les logos TAC et Tous au charbon (dessins SVG) | Nouveau logo |
| `css/style.css` | Couleurs, typo, formes | Changer le look (couleurs en haut du fichier) |
| `manifest.json` | Nom et icône une fois installée | Changer le nom ou l'icône |
| `icons/` | Icônes de l'appli | Nouveau logo |
| `OneSignalSDKWorker.js` | Fichier imposé par OneSignal | **Ne pas toucher** |
| `vendor/supabase.js` | Outil officiel Supabase (version 2.120.1), copié ici | **Ne pas toucher** |
| `supabase/palier1.sql` | Création des tables et des règles de sécurité | Nouveau palier = nouveau fichier `palier2.sql`, etc. |
| `GUIDE-INSTALLATION.md` | Mise en ligne pas à pas | — |

## Les têtes (avatars)

Une tête est enregistrée sous forme d'un petit code : `peau-coupe-couleur-barbe-expression-fond`.
Exemple : `p4-castle-noir-b2-e2-bleu` = peau très foncée, dreads, cheveux noirs, bouc, grand sourire, fond bleu.
Pour **ajouter une coupe** : dans `js/avatars.js`, copie une coupe de la liste `COUPES` et change son nom et son dessin, puis ajoute son nom dans la règle `profiles_avatar_check` de `supabase/palier1.sql` (sinon la base la refusera).

## Changer un texte

Tous les textes sont dans `js/app.js`. Cherche la phrase (Ctrl+F ou Cmd+F), change-la entre les guillemets, enregistre.
- Phrases du vestiaire : cherche `PHRASES`.
- Questions du niveau : cherche `QUESTIONS`.
- Noms des niveaux : cherche `LEVELS`.
- Sports proposés : cherche `SPORTS`.

Attention aux apostrophes : dans un texte entouré de `'...'`, écris `\'` (exemple : `'J\'ai un code'`).

## Les données (Supabase)

| Table | Contenu | Qui la voit |
|---|---|---|
| `clubs` | Le club | Les membres de ses équipes |
| `teams` | L'équipe et son code d'invitation | Ses membres |
| `team_members` | Qui est dans quelle équipe, coach ou joueur | Les membres de l'équipe |
| `profiles` | Pseudo, tête (code du type `p4-castle-noir-b2-e2-bleu`) | Soi + coéquipiers |
| `member_private` | Niveau, réponses au questionnaire, sports | Soi + le coach |
| `health_data` | Taille, poids, date d'accord | Soi + le coach |

La sécurité est assurée **dans la base** par des règles (RLS) : même quelqu'un qui bricole l'appli ne peut pas lire les données d'une autre équipe. La clé écrite dans `js/config.js` est publique par conception.

**Ne jamais** mettre dans ce dépôt la clé `secret` / `service_role` de Supabase ni le mot de passe de la base : le dépôt est public.

Les paliers suivants ajoutent des tables rattachées à `team_id` + `user_id` (liste en tête de `supabase/palier1.sql`).

## Confier l'appli à un autre outil

Donne-lui ce fichier `README.md` et le fichier à modifier, avec cette consigne :

> Voici une appli web statique (HTML/CSS/JS sans build, servie par Cloudflare depuis GitHub). Base Supabase avec règles RLS, notifications OneSignal. Lis README.md. Modifie seulement [fichier] pour [ce que tu veux]. Garde le style existant, les commentaires en français, et ne touche pas à OneSignalSDKWorker.js ni vendor/. Toute nouvelle table va dans un nouveau fichier SQL, avec ses règles RLS.

## Tester une modification

1. Modifie le fichier sur GitHub (crayon), puis **Commit changes**.
2. Attends 1 à 2 minutes, recharge l'appli.
3. Si ça casse : sur GitHub, ouvre l'historique du fichier (**History**) et reprends l'ancienne version.

## Sauvegarde

Supabase gratuit ne sauvegarde pas automatiquement. Une fois par semaine : **Table Editor**, chaque table, **Export to CSV**.
Le projet Supabase se met en pause après 7 jours sans activité : il redémarre en 10 à 30 secondes, rien n'est perdu.
