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
| `js/seances.js` | Les 21 séances, les 41 exercices (consignes + petits bonshommes) | Ajouter ou modifier une séance |
| `js/defis.js` | Les réactions du fil et les modèles de défis d'équipe | Ajouter une réaction, un défi, changer un objectif |
| `js/badges.js` | Les 16 badges de la semaine et le badge « en vrac » (dessins, noms, phrases) | Changer une phrase de badge |
| `js/avatars.js` | Les têtes drôles (teint, coupes, couleurs, barbes et moustaches, expressions, fonds) | Ajouter une coupe, retoucher un dessin |
| `img/` | Les logos TAC et Tous au charbon (dessins SVG) | Nouveau logo |
| `css/style.css` | Couleurs, typo, formes | Changer le look (couleurs en haut du fichier) |
| `manifest.json` | Nom et icône une fois installée | Changer le nom ou l'icône |
| `icons/` | Icônes de l'appli | Nouveau logo |
| `OneSignalSDKWorker.js` | Fichier imposé par OneSignal | **Ne pas toucher** |
| `vendor/supabase.js` | Outil officiel Supabase (version 2.120.1), copié ici | **Ne pas toucher** |
| `supabase/palier1.sql` | Création des tables et des règles de sécurité (socle) | — |
| `supabase/palier2.sql` | Séances faites, XP, forme du jour, « en vrac » | Changer le barème XP |
| `supabase/palier3.sql` | Notes privées du coach, XP de la mobilité | Changer les XP de la mobilité |
| `supabase/palier4.sql` | Notifications, calendrier des matchs | Changer les textes des notifs (fonction `tac_textes`) ou leurs heures |
| `supabase/palier5.sql` | Fil du vestiaire, réactions, classement, défis d'équipe | Ajouter une réaction (fonction `tac_reaction`) |
| `supabase/palier6.sql` | Badges de la semaine, duels, XP bonus, profils | Changer les règles des badges (fonction `tac_badge`), les XP d'un duel (`tac_finir_duels`) |
| `GUIDE-INSTALLATION.md` | Mise en ligne pas à pas | — |

## Les têtes (avatars)

Une tête est enregistrée sous forme d'un petit code : `peau-coupe-couleur-barbe-expression-fond`.
Exemple : `p4-iroquois-rose-guidon-e2-bleu` = peau très foncée, iroquois rose fluo, moustache en guidon, grand sourire, fond bleu.
Pour **ajouter une coupe** : dans `js/avatars.js`, copie une coupe de la liste `COUPES` et change son nom et son dessin, puis ajoute son nom dans la règle `profiles_avatar_check` de `supabase/palier1.sql` (sinon la base la refusera).

## Les séances (palier 2)

Tout le contenu est dans `js/seances.js`, en français, avec des commentaires.

- **Une séance** = des blocs ; un bloc = des exercices répétés « tours » fois, avec un temps de repos.
  Exemple : `{ tours: 3, repos: 20, exos: [["squats", 40], ["fentes", 40]] }` = 3 tours de 40 s de squats puis 40 s de fentes, 20 s de repos entre chaque.
- Les durées sont prévues pour le niveau **Régulier**. L'appli fait × 0,75 pour **Reprise** et × 1,25 pour **Confirmé**.
- Tout est **au poids du corps, à la maison**, sans matériel (choix de Diego : personne n'est mis de côté).
- La **version courte** (bouton « J'ai la flemme ») fait la moitié des tours.
- **Un exercice** = un nom, 2-3 consignes courtes, 1 ou 2 « poses » du petit bonhomme (2 poses = il bouge).
- Pour **ajouter une séance** : copie une séance existante, change son `id` (unique, ex. `C8`), son nom et ses exercices.

**Barème XP** (calculé par la base, dans `log_activity` de `supabase/palier2.sql`) :
séance complète +50, version courte ou saisie libre de moins de 20 min +30. Le plafond dépend de l'**exigence** choisie par le coach : Tranquille 1 séance payée par jour et 3 par semaine, Sérieux 1 et 4, Ambition 2 et 6.
Niveau suivant = 100 + 25 × niveau XP. Si on change le barème, changer aussi `XP_RULES` dans `js/app.js` (texte affiché).

**Exigence, objectifs par pilier** : `EXIGENCES` dans `js/app.js`. **Calendrier** : le coach règle jours d'entraînement et jour de match (colonnes de `teams`) ; la veille et le jour de match, l'appli propose la séance `moment: "activation"`, le lendemain la séance `moment: "recup"`, un jour d'entraînement une séance `leger: true`. **Titres de niveau** : `TITRES`. **Phrases de fin** : `FIN_PHRASES`.

## Les coachs

- Le **coach principal** est celui qui a créé l'équipe (`teams.created_by`). Lui seul voit le **code coach** (table `team_secrets`) et peut le changer.
- Un **coach adjoint** rejoint l'équipe avec le code coach (au lieu du code joueur). Il a accès à l'espace coach, voit niveaux et taille/poids, peut retirer des joueurs, mais pas le coach principal.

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
| `profiles` | Surnom (pseudo), prénom, tête (code du type `p4-iroquois-rose-guidon-e2-bleu`) | Soi + coéquipiers |
| `member_private` | Niveau, réponses au questionnaire, sports | Soi + le coach |
| `health_data` | Taille, poids, date d'accord | Soi + le coach |
| `activities` | Séances faites : durée, ressenti, XP (écrites seulement par la fonction `log_activity`) | Soi + le coach |
| `checkins` | Forme du jour (fatigue 1 à 5) | Soi + le coach |
| `member_status` | Mode « en vrac » (indispo), sans raison | Soi + le coach. L'équipe sait seulement oui ou non (fonction `team_duels`) |

| `feed_events` | Le fil : nom de la séance, durée, XP, niveaux, arrivées, défis | L'équipe |
| `feed_reactions` | Les réactions du fil | L'équipe |
| `team_challenges` | Les défis d'équipe | L'équipe |
| `duels` | Les duels | L'équipe pour ceux acceptés, les deux joueurs seulement pour les autres (fonction `team_duels`) |
| `xp_bonus` | XP gagnés par un duel | Soi + le coach |
| `weekly_badges` | Le badge de chaque semaine | Soi. L'équipe voit le badge porté et la collection |
| `vrac_weeks` | Semaines passées en vrac | Personne (sert au calcul des badges) |

Les coéquipiers voient le **niveau XP** des autres et, depuis le palier 5, le **nom, la durée et les XP** de leurs séances dans le fil. Depuis le palier 6, ils voient aussi **qui est en vrac**, jamais la raison ni depuis quand. Jamais le ressenti ni la forme.

La sécurité est assurée **dans la base** par des règles (RLS) : même quelqu'un qui bricole l'appli ne peut pas lire les données d'une autre équipe. La clé écrite dans `js/config.js` est publique par conception.

**Ne jamais** mettre dans ce dépôt la clé `secret` / `service_role` de Supabase ni le mot de passe de la base : le dépôt est public.

Les paliers suivants ajoutent des tables rattachées à `team_id` + `user_id` (liste en tête de `supabase/palier1.sql`). Chaque palier a son fichier SQL, à lancer dans l'ordre (palier1, puis palier2, puis palier3, puis palier4, puis palier5, puis palier6...). **Si tu relances palier2, 3, 4 ou 5, relance palier6 juste après** : il remplace quelques-unes de leurs fonctions.

## La mobilité (version 3.0)

- La mobilité rapporte des XP **tous les jours**, en dehors des plafonds renfo/cardio : **+20 XP** pour la 1re séance de mobilité du jour, **+10** pour la 2e, puis 0 (fonction `log_activity` de `supabase/palier3.sql`).
- Dans l'objectif de la semaine, la mobilité compte jusqu'à sa cible (fonction `compteObjectif` dans `js/app.js`) : en faire tous les jours ne remplace pas le renfo et le cardio.
- Après une séance renfo ou cardio, l'écran de fin propose 8 min de retour au calme (séances B1 et B2 de `js/seances.js`, cachées du catalogue). Les étirements tenus se font **après** l'effort, jamais avant.
- **Mobilité cognitive** (M8, M9, M10) : réflexes, coordination, concentration. Un exercice avec `signaux` affiche un signal au hasard toutes les 2 secondes environ (flèche, couleur, chiffre) et le joueur réagit.
- Version courte : une séance compte en version courte (30 XP) si on l'a choisie, arrêtée, ou si on a passé plus de 40 % du temps d'**exercice**. Passer les repos ne compte pas. L'appli prévient une fois, gentiment, au moment où ça bascule.

## Les notifications (palier 4)

- Toutes les 5 minutes, Supabase lance `tac_notif_tick()` (outil **Cron**). Cette fonction prépare les notifs du moment dans la table `notifications`, puis les envoie par **OneSignal** avec l'outil **pg_net**.
- Chaque téléphone est relié au compte TAC par `OneSignal.login(id du joueur)` (dans `js/app.js`) : la base vise un joueur précis.
- La clé OneSignal est rangée dans le coffre-fort de Supabase (**Vault**), jamais dans ce dépôt public : `select public.tac_set_onesignal_key('...');`.
- Joueur : rappel de séance à son heure (18h30 par défaut, rien les jours de match et d'entraînement), relance après 3 jours sans rien, veille et lendemain de match, rappel mobilité en option. Coach : résumé du jour à 21 h, « Match cette semaine ? » le lundi à 9 h si le calendrier est vide, arrivée d'un joueur.
- Modes : « tout », « essentiel » (par défaut), « aucune ». Tout arrive dans la cloche 🔔 ; seul ce que le mode autorise sonne. Les nouvelles d'équipe ne sonnent pas entre 22 h et 8 h.
- Les textes sont dans la fonction `tac_textes` de `supabase/palier4.sql` : une ligne de plus dans une liste = un texte de plus. `{p}` = le surnom.
- Calendrier des matchs : table `team_match_weeks` (une ligne par semaine). Ordre de priorité : calendrier, puis jour habituel.
- Pour tout couper : `select cron.unschedule('tac-notifs');`.

## La vie de groupe (palier 5)

- **Fil du vestiaire** : la table `feed_events` se remplit toute seule (déclencheurs `tac_feed_activity` et `tac_feed_member`). Une séance effacée disparaît du fil.
- **Réactions** : un emoji et une phrase toute prête au maximum par personne et par nouvelle, pas de commentaire libre. Pour en ajouter une : `REACTIONS` dans `js/defis.js` **et** la fonction `tac_reaction` de `supabase/palier5.sql`, avec le même code. L'auteur voit les réactions dans la cloche, sans sonnerie.
- **Classement** : XP depuis lundi 0 h (fonction `tac_classement`). À égalité : le plus de séances, puis le premier arrivé. Le premier de la semaine finie porte la couronne 👑 jusqu'au lundi suivant.
- **Défi d'équipe** : un seul à la fois, lancé par un coach. Modèles dans `DEFIS` (`js/defis.js`). Limites par joueur et par jour : 2 séances, 120 minutes, 30 km (fonction `tac_challenge_parts`). Le défi ne donne pas d'XP en plus.
- Toutes les 15 minutes, `tac_groupe_tick()` annonce le TAC de la semaine et clôt les défis finis. Pour couper : `select cron.unschedule('tac-groupe');`.

## Badges, XP et duels (palier 6)

- **Badge de la semaine** : le lundi à partir de 8 h, `tac_donner_badges` choisit un badge par membre (fonction `tac_badge`). Parmi les badges mérités, il prend celui que le joueur a eu le moins souvent, puis le plus rare. Quelqu'un en vrac pendant la semaine garde son badge d'avant.
- **Écran XP** (`#/xp`) et **profil** (`#/joueur/...`) : `screenXp` et `screenJoueur` dans `js/app.js`.
- **Total d'XP** = séances + bonus (`tac_xp_total`).
- **Duels** : 1 lancé et 1 reçu par semaine, du lundi au samedi, 48 h pour répondre. On compte les XP des séances entre l'acceptation et dimanche minuit. Résultat le lundi à partir de 8 h, +25 XP au gagnant, comptés dans la nouvelle semaine. Phrases : `tac_duel_textes`.
- **En vrac** : visible par toute l'équipe (petite tête sonnée à gauche de l'avatar, fonction `tete`), sans la raison. Les duels s'arrêtent sans vainqueur.
- **En direct** : accueil, défis et classement se rafraîchissent toutes les 30 secondes (`RAFRAICHIR` dans `js/app.js`).
- Toutes les 15 minutes, `tac_lundi_tick()` fait ce travail. Pour couper : `select cron.unschedule('tac-lundi');`.

## Le tableau de bord du coach (palier 3)

Dans **Espace coach**, dans cet ordre : les alertes (3 au maximum), la jauge de l'équipe pour la semaine, la carte « Match cette semaine », une ligne par joueur, puis « Qui a fait quoi » (les 10 dernières séances de l'équipe). Toucher un joueur ouvre sa **fiche** : 4 dernières semaines par pilier, forme déclarée, 10 dernières séances, notes privées, profil physique.

**Feu de régularité** (fonction `feu` dans `js/app.js`) : 🔵 en vrac ; 🟢 objectif de la semaine atteint ou séance ces 4 derniers jours ; 🟠 dernière séance il y a 5 à 8 jours (ou inscrit depuis moins de 8 jours) ; 🔴 plus de 8 jours.

**Alertes** (fonction `alertes`) : joueur en vrac, joueur « cramé » aujourd'hui ou fatigué deux check-ins de suite, joueur au feu rouge.

Les **notes du coach** (table `coach_notes`) ne sont lisibles que par les coachs de l'équipe. Le joueur ne peut jamais les lire, même en bricolant l'appli.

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
