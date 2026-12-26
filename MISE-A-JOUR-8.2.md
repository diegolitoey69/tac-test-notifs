# TAC : passer à la version 8.2 (nouvel accueil et onglet Équipe)

Temps : 5 minutes. 4 étapes, **dans l'ordre**. Il faut avoir la 8.0 (c'est ton cas).
La 8.1 (les retours de Nico sur les exercices) est **comprise dedans** : n'installe pas la 8.1 avant, et ne remets pas ses fichiers après.
Rien n'est perdu pour personne : séances, XP, duels et réponses ne bougent pas.

---

## Étape 1 : Supabase, 1 fichier (1 minute)

1. Ouvre **supabase.com**, ton projet, puis **SQL Editor** dans le menu de gauche.
2. **New query**, colle tout le contenu de `palier8-2.sql`, puis **Run**.
3. Tu dois lire **✅ Version 8.2 installée : la buvette est ouverte.**

> Supabase peut afficher un avertissement avant de lancer (« destructive operations ») : c'est normal, confirme. Le script remplace des règles, il n'efface aucune donnée.
> Un message rouge ? Copie-le-moi tel quel. Tu peux relancer ce fichier autant de fois que tu veux.

## Étape 2 : GitHub, le tiroir js (6 fichiers ensemble)

Dézippe `tac-8-2.zip` et ouvre le dossier `tac`. Glisse les fichiers eux-mêmes, jamais le dossier entier.

1. Ouvre https://github.com/diegolitoey69/tac-test-notifs/upload/main/js
2. Dans `tac`, ouvre le dossier `js`. Glisse `app.js`, `bilans.js`, `config.js`, `defis.js`, `femmes.js` et `seances.js`.
3. Bouton vert **Commit changes**.

## Étape 3 : GitHub, le tiroir css (1 fichier)

1. Ouvre https://github.com/diegolitoey69/tac-test-notifs/upload/main/css
2. Dans `tac`, ouvre le dossier `css`. Glisse `style.css`.
3. **Commit changes**.

## Étape 4 : GitHub, l'entrée de l'armoire (1 fichier), toujours en dernier

1. Ouvre https://github.com/diegolitoey69/tac-test-notifs/upload/main
2. Directement dans `tac`, prends `index.html` et glisse-le.
3. **Commit changes**, puis attends 2 minutes.

---

## Vérifier

1. Ferme complètement l'appli et rouvre-la. Tout en bas de l'onglet **Moi**, tu dois lire **palier-8.2**.
2. Sur l'accueil, si tu n'as pas répondu pour le prochain entraînement, la ligne tremble. Réponds : elle s'arrête.
3. Fais glisser la bande du bas avec le doigt.
4. Sur ton 2e téléphone, ouvre le profil d'un coéquipier et touche **Chambrer**. Sur l'autre téléphone, un chiffre rouge apparaît sur **Équipe** (tout de suite en rouvrant l'appli, sinon en 30 secondes).

## Ce qui change

- **Accueil** : tout tient sur un écran, un seul gros bouton. Les noms des onglets sont Accueil, Séances, Équipe, Moi.
- **Entraînement ou match sans réponse** : il tremble à l'ouverture, puis toutes les 6 secondes.
- **La bande** : buvette, classement, duel, défi. S'il y a une trêve ou un objectif, ils ont aussi leur carte.
- **Équipe** : ce qui t'attend, le podium, le duel, le défi, puis la buvette (l'ancien fil).
- **Chambrer** : 7 vannes toutes prêtes. Une par jour et par personne depuis un profil ou en réponse, et une par nouvelle dans la buvette. Jamais sur un joueur en vrac. Ça ne sonne pas.
- **Espace coach** : le bouton du haut devient une ligne sur l'accueil, avec le nombre de joueurs à surveiller.
- **La cloche** garde tout l'historique, mais ne s'allume plus pour les vannes et les réactions.
- **Équipe femmes** : même nouveauté, au féminin.
