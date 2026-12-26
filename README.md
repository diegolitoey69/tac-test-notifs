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
| `js/bilans.js` | Les bilans, les objectifs et le mode trêve (palier 7) | Changer un test, un seuil de progrès, le rythme de la trêve |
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
| `supabase/palier5.sql` | Fil du vestiaire, réactions, classement, défis d'équipe | Remplacé en partie par `palier8-2.sql` (réactions) |
| `supabase/palier6.sql` | Badges de la semaine, duels, XP bonus, profils | Changer les règles des badges (fonction `tac_badge`), les XP d'un duel (`tac_finir_duels`) |
| `supabase/palier6-1.sql` | Présence aux entraînements et matchs | Changer l'heure ou le texte des notifs de présence (fonction `tac_presence_tick`) |
| `supabase/palier7.sql` | Bilans, objectifs, trêves | Changer le rythme de la trêve (`tac_rythme`) ou un seuil (`tac_progres`) |
| `supabase/palier8-2.sql` | Chambrer, chiffre rouge de l'onglet Équipe | Ajouter une vanne (fonction `tac_reaction`) |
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
séance complète +50, version courte +30, autre sport selon la durée (voir « version 6.2 »). Le plafond dépend de l'**exigence** choisie par le coach : Tranquille 1 séance payée par jour et 3 par semaine, Sérieux 1 et 4, Ambition 2 et 6.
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
| `rdv_dates` | Heures à part et dates annulées | L'équipe, par la fonction `team_presence` |
| `presences` | Réponse de chacun, et correction du coach | L'équipe voit les réponses. Les corrections : les coachs |
| `rdv_passes` | Rendez-vous qui ont eu lieu | Les coachs (taux de présence) |
| `vrac_weeks` | Semaines passées en vrac | Personne (sert au calcul des badges) |

Les coéquipiers voient le **niveau XP** des autres et, depuis le palier 5, le **nom, la durée et les XP** de leurs séances dans le fil. Depuis le palier 6, ils voient aussi **qui est en vrac**, jamais la raison ni depuis quand. Jamais le ressenti ni la forme.

La sécurité est assurée **dans la base** par des règles (RLS) : même quelqu'un qui bricole l'appli ne peut pas lire les données d'une autre équipe. La clé écrite dans `js/config.js` est publique par conception.

**Ne jamais** mettre dans ce dépôt la clé `secret` / `service_role` de Supabase ni le mot de passe de la base : le dépôt est public.

Les paliers suivants ajoutent des tables rattachées à `team_id` + `user_id` (liste en tête de `supabase/palier1.sql`). Chaque palier a son fichier SQL, à lancer dans l'ordre (palier1, puis palier2, puis palier3, puis palier4, puis palier5, puis palier6, puis palier6-1, puis palier6-2, puis palier6-3, puis palier6-4, puis palier7). **Si tu relances palier2, 3, 4, 5 ou 6, relance ensuite palier6, palier6-1, palier6-2, palier6-3, palier6-4 et palier7, dans cet ordre** : il remplace quelques-unes de leurs fonctions.

## La mobilité (version 3.0)

- La mobilité rapporte des XP **tous les jours**, en dehors des plafonds renfo/cardio : **+20 XP** pour la 1re séance de mobilité du jour, **+10** pour la 2e, puis 0 (fonction `log_activity` de `supabase/palier3.sql`).
- Dans l'objectif de la semaine, la mobilité compte jusqu'à sa cible (fonction `compteObjectif` dans `js/app.js`) : en faire tous les jours ne remplace pas le renfo et le cardio.
- Après une séance renfo ou cardio, l'écran de fin propose 7 min de mobilité (séances B1 et B2 de `js/seances.js`, cachées du catalogue).
- **Mobilité active** (version 6.2) : on bouge avec le muscle qui travaille. Seule exception depuis la 8.1 : un étirement tenu le lendemain de match (voir plus bas). Pourquoi : s'étirer ne réduit pas les blessures (https://pubmed.ncbi.nlm.nih.gov/24100287/) et rien ne montre que cela aide à récupérer (https://pmc.ncbi.nlm.nih.gov/articles/PMC8133317/, preuves fragiles). S'étirer rend plus souple, mais le renforcement aussi (https://pmc.ncbi.nlm.nih.gov/articles/PMC8067745). Le choix des mouvements et les répétitions restent à faire relire par un kiné. Ne pas promettre dans l'appli que la mobilité évite les blessures.
- **Mobilité cognitive** (M8, M9, M10) : réflexes, coordination, concentration. Un exercice avec `signaux` affiche un signal au hasard toutes les 2 secondes environ (flèche, couleur, chiffre) et le joueur réagit.
- Version courte : une séance compte en version courte (30 XP) si on l'a choisie, arrêtée, ou si on a passé plus de 40 % du temps d'**exercice**. Passer les repos ne compte pas. L'appli prévient une fois, gentiment, au moment où ça bascule.

## L'accueil, la séance et les autres sports (version 6.2)

- **Accueil** (`tabVestiaire`) : voir « Version 8.2 » plus bas.
- **Séance** (`screenRun`) : 3 écrans. *Avant* (bleu) : départ, arrivée, étapes, piège à éviter. *Pendant* (orange) : dessin, chrono géant, un rappel à la fois qui change toutes les 4 secondes. *Repos* (bleu) : chrono géant et exercice suivant. La pause réaffiche l'explication.
- Un geste nouveau laisse au moins 12 secondes pour lire (5 s'il est `simple`), et le joueur peut passer plus tôt.
- Chaque exercice de `js/seances.js` a ses `consignes`, un `piege`, des `mots` courts (22 caractères maximum) et parfois `fois`.
- **Autres sports** (`screenLibre`) : XP selon la durée, 30 / 50 (dès 20 min) / 60 (dès 45 min) / 70 (dès 1 h 15), dans les mêmes plafonds que les séances. Barème : `tac_xp_libre` (`supabase/palier6-2.sql`) et `XP_LIBRE` (`js/app.js`), à changer ensemble.

## Les notifications (palier 4)

- Toutes les 5 minutes, Supabase lance `tac_notif_tick()` (outil **Cron**). Cette fonction prépare les notifs du moment dans la table `notifications`, puis les envoie par **OneSignal** avec l'outil **pg_net**.
- Chaque téléphone est relié au compte TAC par `OneSignal.login(id du joueur)` (dans `js/app.js`) : la base vise un joueur précis.
- La clé OneSignal est rangée dans le coffre-fort de Supabase (**Vault**), jamais dans ce dépôt public : `select public.tac_set_onesignal_key('...');`.
- Joueur : rappel de séance à son heure (18h30 par défaut, rien les jours de match et d'entraînement), relance après 3 jours sans rien, veille et lendemain de match, rappel mobilité en option. Coach : résumé du jour à 21 h, « Match cette semaine ? » le lundi à 9 h si le calendrier est vide, arrivée d'un joueur.
- Modes : « tout », « essentiel » (par défaut), « aucune ». Tout arrive dans la cloche 🔔 ; seul ce que le mode autorise sonne. Les nouvelles d'équipe ne sonnent pas entre 22 h et 8 h.
- Les textes sont dans la fonction `tac_textes` de `supabase/palier6-2.sql` : une ligne de plus dans une liste = un texte de plus. `{p}` = le surnom.
- Calendrier des matchs : table `team_match_weeks` (une ligne par semaine). Ordre de priorité : calendrier, puis jour habituel.
- Pour tout couper : `select cron.unschedule('tac-notifs');`.

## La vie de groupe (palier 5)

- **La buvette** (l'ancien « fil du vestiaire ») : la table `feed_events` se remplit toute seule (déclencheurs `tac_feed_activity` et `tac_feed_member`). Une séance effacée disparaît du fil.
- **Réactions** : un emoji et une phrase toute prête au maximum par personne et par nouvelle, pas de commentaire libre. Pour en ajouter une : `REACTIONS` dans `js/defis.js` **et** la fonction `tac_reaction` de `supabase/palier8-2.sql`, avec le même code. L'auteur voit les réactions dans l'onglet Équipe, sans sonnerie.
- **Classement** : XP depuis lundi 0 h (fonction `tac_classement`). À égalité : le plus de séances, puis le premier arrivé. Le premier de la semaine finie porte la couronne 👑 jusqu'au lundi suivant.
- **Défi d'équipe** : un seul à la fois, lancé par un coach. Modèles dans `DEFIS` (`js/defis.js`). Limites par joueur et par jour : 2 séances, 120 minutes, 30 km (fonction `tac_challenge_parts`). Le défi ne donne pas d'XP en plus.
- Toutes les 15 minutes, `tac_groupe_tick()` annonce le **Charbonneur de la semaine** (`tac_semaine` dans le code) et clôt les défis finis. Pour couper : `select cron.unschedule('tac-groupe');`.

## Badges, XP et duels (palier 6)

- **Badge de la semaine** : le lundi à partir de 8 h, `tac_donner_badges` choisit un badge par membre (fonction `tac_badge`). Parmi les badges mérités, il prend celui que le joueur a eu le moins souvent, puis le plus rare. Quelqu'un en vrac pendant la semaine garde son badge d'avant.
- **Écran XP** (`#/xp`) et **profil** (`#/joueur/...`) : `screenXp` et `screenJoueur` dans `js/app.js`.
- **Total d'XP** = séances + bonus (`tac_xp_total`).
- **Duels** : 1 lancé et 1 reçu par semaine, du lundi au samedi, 48 h pour répondre. On compte les XP des séances entre l'acceptation et dimanche minuit. Résultat le lundi à partir de 8 h, +25 XP au gagnant, comptés dans la nouvelle semaine. Phrases : `tac_duel_textes`.
- **En vrac** : visible par toute l'équipe (petite tête sonnée à gauche de l'avatar, fonction `tete`), sans la raison. Les duels s'arrêtent sans vainqueur.
- **En direct** : accueil, défis et classement se rafraîchissent toutes les 30 secondes (`RAFRAICHIR` dans `js/app.js`).
- Toutes les 15 minutes, `tac_lundi_tick()` fait ce travail. Pour couper : `select cron.unschedule('tac-lundi');`.

## La présence (version 6.1)

- Les **rendez-vous** ne se saisissent pas : la fonction `tac_rdv` les calcule avec les jours d'entraînement et le calendrier des matchs. Le coach ajoute les heures, et peut annuler une date ou des vacances entières (`#/coach/rdv`).
- **Réponses** : je viens / je viens mais blessé / je ne viens pas, modifiables jusqu'au début (jusqu'à minuit si l'heure n'est pas réglée).
- **Le compte ne montre que les joueurs.** Les coachs répondent, sur une ligne à part.
- **Taux de présence** (coachs seulement) : rendez-vous où le joueur était là, divisé par rendez-vous passés depuis son arrivée. Saison = depuis le 1er août. « Blessé qui vient » compte comme présent, « sans réponse » comme absent, sauf correction du coach. Une date annulée ne compte pas.
- **Notifs** : dimanche 11 h (s'il manque une réponse pour la semaine), la veille 19 h (sans-réponse seulement), résumé des coachs à l'heure choisie. Modes « tout » et « essentiel ». Les joueurs en vrac les reçoivent aussi.
- Une date annulée redevient un jour normal pour les séances (`estAnnule` dans `js/app.js`, `tac_day_type` dans la base).
- La présence ne donne pas d'XP.
- Pour couper les notifs : `select cron.unschedule('tac-presence');`.

## Bilans, objectifs et trêve (palier 7)

Tout est dans `js/bilans.js` et `supabase/palier7.sql`. `js/app.js` ne fait que les appeler.

- **Bilan** (`#/coach/bilan`) : 7 tests, dans l'ordre de l'entraînement. Les coachs saisissent en même temps, chacun sur son téléphone. Chaque chiffre reste dans le téléphone jusqu'à ce que la base l'ait reçu (clé `tac.mesures`), donc une coupure de réseau ne perd rien.
- **Yo-Yo** (niveau 1) : allers-retours de 2 × 20 m, 10 s de récup, vitesses dans `YOYO`. Les bips sont programmés à l'avance sur la carte son. Si le téléphone s'endort, le test se met en pause.
- **Schémas** des 2 courses (navette, Yo-Yo) : `SCHEMAS` dans `js/bilans.js`. Le dessin et les 3 phrases d'explication sont côte à côte.
- **Santé** : les 7 questions se lisent à l'écran avant le Yo-Yo. **Aucune réponse n'est enregistrée.** Ne jamais ajouter de champ pour ça.
- **Qui voit quoi** : la base n'envoie à un joueur que ses mesures et son objectif (`team_palier7`). Les coachs voient tout. Le fil ne donne qu'un nombre de joueurs qui ont progressé. Pas de classement.
- **Seuils de progrès** : `TESTS` dans `js/bilans.js` et `tac_progres` dans la base, **à changer aux deux endroits**. Saut (10 cm) et pompes (5) sont des estimations.
- **Objectif** : 3 questions, 7 jours, un seul rappel, puis le coach valide. Il démarre le lundi (cette semaine si on valide avant jeudi). Les séances du bon pilier comptent toutes seules. « Adresse » compte les « Séance de tirs » notées dans « J'ai fait autre chose » : ne pas renommer ce sport.
- **Trêve** : petite (7 à 35 jours) ou été (3 semaines à 3 mois). Le rythme est dans `RYTHME_TREVE` et `tac_rythme`, **à changer aux deux endroits**. Une semaine compte si la trêve en couvre au moins 4 jours. Les plafonds d'XP montent avec le rythme.
- **Arrêter la trêve** remet les dates que la trêve avait annulées, pas celles que le coach avait annulées avant.
- **Compteur d'équipe** : séances de renfo et de cardio (2 par jour et par personne au maximum), plus une mobilité par semaine. Un joueur en vrac allège l'objectif de l'équipe.
- Le réveil : `tac_palier7_tick`, toutes les 5 minutes. Pour le couper : `select cron.unschedule('tac-palier7');`.

## Le tableau de bord du coach (palier 3)

Dans **Espace coach** (version 6.4), dans cet ordre : l'enseigne de l'équipe, « À surveiller » (3 joueurs au maximum), « Cette semaine » (entraînement, match, défi, une ligne chacun ; la ligne du match s'ouvre pour changer le jour), « Qui a fait quoi » (par joueur, ou au fil des jours), puis « Réglages de l'équipe » (`#/coach/reglages` : exigence, jours, matchs, heures, codes, nom et couleur). La couleur est dans `teams.couleur` (`supabase/palier6-4.sql`).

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

## Version 8.2 : accueil sur un écran, onglet Équipe, Chambrer

- **Pourquoi** : au premier coup d'œil, on ne savait pas où regarder. Règle à garder : un seul gros bouton par écran, et le contour noir avec ombre est réservé à lui. Le reste est plat (`.plate`).
- **Accueil** (`tabVestiaire`) : ma semaine, la séance du jour, le prochain rendez-vous (`ligneRdv`), l'espace coach en une ligne, puis une bande à faire glisser (`bandeEquipe`). Un nouveau sujet = une carte dans la bande, jamais un bloc de plus. La carte qui a du nouveau passe devant. La bande ne bouge jamais toute seule.
- **Le rendez-vous sans réponse tremble** : classe `.tremble` (`css/style.css`), un coup à l'ouverture puis un toutes les 6 secondes. Pour changer le rythme : le `6s`.
- **Onglet Équipe** (`tabEquipe`, `#/equipe`) : ce qui m'attend, podium, duel, défi, buvette (`leFil`). `#/buvette` ouvre la même page, plus bas. `#/defis` garde le détail des défis et des duels.
- **Chiffre rouge** : les notifs non lues de `KINDS_EQUIPE` (js/app.js), même liste dans `marquer_equipe_lu()` (palier8-2.sql). Le reste met un point sur la cloche.
- **Chambrer** : `chambrer()` (palier8-2.sql). Des vannes toutes prêtes, une par jour et par personne, jamais sur quelqu'un en vrac, sans sonnerie. Sous une séance de la buvette, la vanne reste une réaction (`react`). Pour ajouter une vanne : `REACTIONS` (js/defis.js) **et** `tac_reaction` (palier8-2.sql).
- `palier8-2.sql` se lance en dernier. Si palier5.sql, palier6.sql ou palier7.sql est relancé, le relancer aussi.

## Version 8.1 : les retours de Nico (kiné)

- **Étirement tenu** : un seul, `etirement_hanche`, dans la récup du lendemain de match (M2). Un exercice qui a `tenu` est remplacé par sa version en mouvement les jours d'entraînement et de match (`seanceDuJour` dans `js/app.js`, `sansTenu` dans `js/seances.js`). Avant un entraînement : que du mouvement.
- **Explications** : tous les exercices relus. `clair` (facultatif) décrit le geste en une image, sous le titre.

## Version 8.0 : l'équipe femmes

- Une équipe femmes est une équipe normale avec `teams.sport = 'forme'`. Elle est créée par `create_team_femmes` (palier8.sql), bouton « Créer une équipe femmes » de l'écran d'accueil.
- Dans l'appli, tout passe par `forme()` (js/app.js). Une équipe basket ne passe jamais dans ce code.
- `js/femmes.js` : titres de niveau, rythmes, et la liste des textes mis au féminin. Pour corriger un texte de l'équipe femmes, c'est là. Les textes des notifs sont dans `tac_feminin` (palier8.sql).
- `js/avatars.js` : les têtes femmes ont un code qui commence par `f` au lieu de `p`. Pour ajouter une coupe : une entrée dans `F_COUPES`, et son nom dans la règle `profiles_avatar_check` (palier8.sql et palier1.sql).
- Pas de présences, de bilans, de trêve ni de taille / poids. La cheffe a une seule page : `screenCheffe`. Elle ne voit ni la forme du jour, ni le ressenti, ni le questionnaire des autres (règles « équipe femmes: moi seule »).
- `palier8.sql` se lance en dernier. Si palier1.sql ou palier2.sql est relancé, le relancer aussi.
