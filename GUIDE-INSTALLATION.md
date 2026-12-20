# TAC, palier 1.2 : mise en ligne pas à pas (première installation)

Tu as déjà installé une version précédente ? Suis plutôt **MISE-A-JOUR-1.2.md**, c'est plus court.

Temps total : environ 20 minutes. Fais les étapes dans l'ordre.

---

## Étape 1 : préparer la base de données (Supabase)

La base de données, c'est le grand cahier où l'appli note les comptes, les équipes et les profils. Comme le cahier d'appel du club, mais en ligne.

1. Va sur **supabase.com**, connecte-toi, ouvre ton projet.
2. Dans le menu de gauche, clique sur **SQL Editor** (l'icône avec `>_`).
3. Clique sur **New query** (nouvelle requête).
4. Ouvre le fichier `supabase/palier1.sql`, copie **tout** son contenu, colle-le dans la grande zone blanche.
5. Clique sur **Run** (en bas à droite).
6. Tu dois voir **Success. No rows returned**. C'est bon signe : la base est prête.
7. Recommence les étapes 3 à 6 avec le fichier `supabase/palier2.sql` (séances et XP), puis avec `supabase/palier3.sql` (notes du coach), puis `supabase/palier4.sql` (notifications). Toujours dans l'ordre : **palier1**, **palier2**, **palier3**, **palier4**. Pour les notifications, suis ensuite le guide `MISE-A-JOUR-4.0.md` (clé OneSignal).

> Si Supabase affiche un avertissement sur une "opération destructive", tu peux confirmer : le script ne supprime aucune donnée.
> Tu peux relancer ce script sans risque si tu as un doute.
> Si tu avais déjà lancé l'ancienne version, relance celle-ci quand même : elle convertit les anciennes têtes en nouvelles, sans rien perdre.

## Étape 2 : désactiver la confirmation par email (pour le test)

Par défaut, Supabase envoie un email de confirmation à chaque nouveau compte. Le service gratuit n'en envoie que **quelques-uns par heure** : avec 13 joueurs qui s'inscrivent le même soir, ça bloquerait. Comme un videur qui ne laisse entrer que 3 personnes par heure.

1. Menu de gauche : **Authentication**.
2. Cherche **Sign In / Providers** (ou **Providers**), puis **Email**.
3. Décoche **Confirm email**.
4. Clique sur **Save**.

À vérifier plus tard (avant une vraie commercialisation) : remettre la confirmation, avec un service d'envoi d'emails.

## Étape 3 : donner l'adresse du site à Supabase

Sert au lien "Mot de passe oublié" : Supabase doit savoir où renvoyer le joueur.

1. Toujours dans **Authentication**, ouvre **URL Configuration**.
2. Dans **Site URL**, colle : `https://tac-test-notifs.dpinaudeau.workers.dev`
3. Dans **Redirect URLs**, clique **Add URL** et colle la même adresse.
4. Clique sur **Save**.

## Étape 4 : mettre les fichiers dans GitHub

GitHub, c'est le classeur en ligne où vit le code. Cloudflare le lit et met le site à jour tout seul.

1. Dézippe `tac-palier1-2.zip` sur ton ordinateur. Tu obtiens un dossier `tac`.
2. Sur **github.com**, ouvre ton dépôt `tac-test-notifs`.
3. Clique sur **Add file**, puis **Upload files**.
4. Ouvre le dossier `tac`, sélectionne **tout son contenu** (pas le dossier lui-même), et glisse-le dans la page GitHub. Les sous-dossiers (`css`, `js`, `img`, `icons`, `vendor`, `supabase`) doivent apparaître dans la liste.
5. En bas, clique sur **Commit changes**.

GitHub remplace `index.html`, `manifest.json` et `OneSignalSDKWorker.js` (ce dernier est identique à l'ancien, les notifs ne bougent pas). Les icônes sont remplacées par le nouveau logo.

> Si le glisser-déposer des dossiers ne marche pas, utilise Chrome ou Edge sur ordinateur.

## Étape 5 : attendre la mise en ligne

Cloudflare voit le changement et met le site à jour en **1 à 2 minutes**. Rien à faire.

## Étape 6 : réinstaller l'appli sur ton iPhone

L'iPhone garde l'ancienne icône tant qu'on ne réinstalle pas. On repart propre.

1. Appui long sur l'ancienne icône TAC, puis **Supprimer l'app**.
2. Ouvre **Safari**, va sur `https://tac-test-notifs.dpinaudeau.workers.dev`
3. **Partager** (carré avec flèche), puis **Sur l'écran d'accueil**, puis **Ajouter**.
4. Ouvre TAC **depuis l'icône**.

## Étape 7 : le test, dans cet ordre

1. **Toi** : touche **Je suis coach**, crée ton compte, ton pseudo, **fais ta tête** (teint, coupe, couleur, barbe, expression, fond), puis ton équipe.
2. L'appli affiche le **code de l'équipe** (6 caractères). Touche **Envoyer sur WhatsApp** et envoie-le à ta femme.
3. Finis ton inscription : 4 petites questions, taille/poids (facultatif), notifications.
4. **Ta femme** : elle ouvre le lien du message dans Safari, installe l'appli sur l'écran d'accueil, l'ouvre depuis l'icône, touche **J'ai un code d'équipe**, crée son compte et tape le code.
5. **Toi** : touche **Espace coach** en haut. Elle doit apparaître dans la liste. Touche sa ligne et change son niveau.
6. **Elle** : onglet **Moi**, elle voit "Niveau ajusté par le coach".

Dis-moi à chaque étape ce qui marche ou bloque, avec une capture d'écran si possible.

---

## Ce que fait l'appli à ce palier

- Comptes coach et joueurs (email + mot de passe).
- Création d'équipe, code d'invitation partageable sur WhatsApp, nouveau code possible.
- Surnom + prénom (visibles par toute l'équipe) + tête drôle à composer : 4 teints, 14 coupes, 8 couleurs, 7 barbes et moustaches, 4 expressions, 3 fonds. Bouton « Au hasard ».
- Un coach principal (celui qui crée l'équipe) et des coachs adjoints, qui entrent avec un code coach séparé.
- Nouveau logo TAC (icône de l'appli) et logo Tous au charbon sur l'accueil.
- Niveau Reprise / Régulier / Confirmé via 4 questions, modifiable par le coach.
- Taille et poids facultatifs, avec accord du joueur, visibles du coach seul, effaçables.
- 4 onglets joueur (Vestiaire, Séance, Défis, Moi) + Espace coach.
- Suppression de compte par le joueur lui-même.

Les séances, les XP, les défis et le tableau de bord du coach arrivent aux paliers suivants.
