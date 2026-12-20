# TAC : passer à la version 3.0 (tout en un)

Temps : 5 minutes. Une étape Supabase, puis GitHub. Ce zip contient tout : la 2.1, le tableau de bord du coach et la nouvelle mobilité. Pas besoin d'installer la 2.1 avant.

**Ce qui change pour les joueurs**
- **Mobilité tous les jours** : +20 XP pour la 1re mobilité du jour, +10 pour la 2e, même les jours d'entraînement. Ça ne touche pas aux plafonds renfo et cardio.
- Dans l'onglet Séance, une carte **« Mobilité du jour »** propose une séance de mobilité.
- Après une séance renfo ou cardio, l'appli propose **« Enchaîne 8 min de mobilité ? »** : des étirements, juste après l'effort.
- 3 séances de **mobilité cognitive** : Réflexes du défenseur, Cerveau et chevilles, Le meneur lucide. L'appli affiche des flèches, des couleurs ou des chiffres au hasard, le joueur réagit.
- Version courte (30 XP) : passer les **repos** ne compte plus. Si on passe trop d'**exercices**, l'appli le dit une fois, gentiment.
- Séance : écran orange « À fond ! » pour l'effort, bleu clair « Repos, souffle » pour le repos, écran « Prépare-toi » avant de commencer (la 2.1).

**Ce qui change pour toi (Espace coach)**
- « À surveiller » : 3 alertes au maximum. Tu touches une alerte, la fiche du joueur s'ouvre.
- « Cette semaine : X séances sur Y attendues » pour toute l'équipe.
- Une ligne par joueur : feu de couleur, 3 petites jauges, compte de la semaine.
- « Qui a fait quoi » : les 10 dernières séances de l'équipe.
- Fiche joueur : 4 dernières semaines, forme, séances, et **tes notes privées** (le joueur ne les voit jamais).

## Étape 1 : Supabase (2 minutes)

1. Ouvre **supabase.com**, ton projet, puis **SQL Editor** dans le menu de gauche.
2. **New query**, colle **tout** le contenu de `palier3.sql`, puis **Run**.
3. Tu dois voir **Success. No rows returned**. Si Supabase parle d'une « opération destructive », confirme : rien n'est effacé.

Pas besoin de relancer palier1 ni palier2.

## Étape 2 : GitHub (3 minutes)

1. Dézippe `tac-3-0-complet.zip`. Tu obtiens un dossier `tac`.
2. Sur **github.com**, ouvre ton dépôt, puis **Add file** et **Upload files**.
3. Glisse **tout le contenu** du dossier `tac`, puis **Commit changes**.
4. Attends 2 minutes, ferme TAC complètement, rouvre-la. En bas de l'onglet **Moi**, tu dois lire **palier-3.0**.

> Fais bien l'étape Supabase avant : sinon les XP de la mobilité restent à l'ancienne règle.
