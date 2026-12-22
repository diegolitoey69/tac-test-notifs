# TAC : passer à la version 6.0 (badges et duels)

Temps : 10 minutes environ. 3 étapes, à faire **dans l'ordre**.
Rien n'est perdu : comptes, XP, séances et réglages restent en place. Personne n'a besoin de réinstaller l'appli.

---

## Étape 1 : Supabase, le fichier palier6.sql (3 minutes)

Supabase, c'est le carnet où l'appli note tout. On lui ajoute des pages pour les badges et les duels.

1. Ouvre **supabase.com**, ton projet, puis **SQL Editor** dans le menu de gauche.
2. **New query**, colle **tout** le contenu de `palier6.sql`, puis **Run**.
3. Si Supabase affiche une fenêtre d'avertissement, confirme.
4. Tu dois lire : **✅ Badges et duels installés**.

> Un message rouge ? Copie-le-moi tel quel. Tu peux relancer le fichier autant de fois que tu veux, il ne casse rien.

## Étape 2 : GitHub, 3 petits envois (4 minutes)

GitHub range les fichiers comme une armoire à tiroirs. La dernière fois, tout était tombé par terre à côté des tiroirs. Cette fois, chaque lien ci-dessous ouvre directement le bon tiroir.

D'abord, dézippe `tac-6-0.zip` : tu obtiens un dossier `tac`. Ouvre-le sur ton ordinateur.

**Envoi 1, le tiroir js (3 fichiers)**
1. Ouvre https://github.com/diegolitoey69/tac-test-notifs/upload/main/js
2. Dans ton dossier `tac`, ouvre le dossier `js`. Prends `app.js`, `badges.js` et `config.js`, et glisse-les dans le cadre de la page.
3. Bouton vert **Commit changes**.

**Envoi 2, le tiroir css (1 fichier)**
1. Ouvre https://github.com/diegolitoey69/tac-test-notifs/upload/main/css
2. Dans `tac`, ouvre le dossier `css`. Glisse `style.css`.
3. **Commit changes**.

**Envoi 3, l'entrée de l'armoire (1 fichier), toujours en dernier**
1. Ouvre https://github.com/diegolitoey69/tac-test-notifs/upload/main
2. Directement dans `tac`, prends `index.html` et glisse-le.
3. **Commit changes**, puis attends 2 minutes.

> Pour ranger aussi la documentation (facultatif) : dans l'envoi 3, ajoute `README.md`.

## Étape 3 : vérifier sur ton téléphone (3 minutes)

1. Ferme complètement l'appli, puis rouvre-la. Onglet **Moi**, tout en bas : tu dois lire **palier-6.0**.
2. Onglet **Vestiaire** : touche le bandeau jaune **Plus que … XP**. L'écran XP s'ouvre.
3. Touche un coéquipier dans le classement : son profil s'ouvre.
4. Onglet **Défis** : **Lancer un duel**, choisis ton deuxième compte. L'autre téléphone sonne dans les 5 minutes (sauf entre 22 h et 8 h). Accepte le duel dessus.

---

## Comment ça marche

**Le badge de la semaine** tombe le lundi à partir de 8 h, selon la semaine qui vient de finir. Si un joueur en mérite plusieurs, il reçoit celui qu'il a eu le moins souvent, pour que tout le monde n'ait pas le même. Quelqu'un arrivé en cours de semaine n'est pas chambré.

**Les duels** : 1 lancé et 1 reçu maximum par semaine, du lundi au samedi. L'autre a 48 h pour répondre. Le compteur part à zéro quand il accepte, et s'arrête dimanche à minuit. Résultat lundi à partir de 8 h. Le gagnant prend +25 XP, comptés dans la nouvelle semaine. Une invitation refusée, retirée ou sans réponse te rend ton duel.

**En vrac** : toute l'équipe le voit, avec une petite tête sonnée à gauche de l'avatar. Jamais la raison, ni depuis quand. Le joueur garde son badge d'avant et son duel s'arrête sans vainqueur. L'écran « Je suis en vrac » prévient maintenant que l'équipe le verra.

**Le classement** se met à jour tout seul toutes les 30 secondes. Les joueurs à 0 XP sont en bas, ex aequo.

**Les notifs** : une quand on te défie, une pour le résultat. Le reste (réponse à ton duel, badge du lundi) va dans la cloche 🔔 sans sonner.
