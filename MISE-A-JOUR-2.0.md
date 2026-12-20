# TAC : passer au palier 2 (séances et XP)

Temps : environ 10 minutes. Rien n'est perdu : comptes, équipe, têtes et niveaux restent.

**Ce qui arrive** : 21 séances basket guidées avec chrono, au poids du corps, la saisie libre (« j'ai fait autre chose »), la forme du jour, les boutons « J'ai la flemme » et « Je suis en vrac », les XP et les niveaux. Et pour toi seul, le coach : l'exigence de l'équipe et ton calendrier (entraînements, match).

---

## Étape 1 : mettre à jour la base (Supabase)

Il y a **deux fichiers** à lancer, **dans cet ordre**. Le premier, tu le connais déjà : le relancer est sans danger, et ça garantit que la version 1.2 est bien en place.

1. Sur **supabase.com**, ouvre ton projet, puis **SQL Editor** et **New query**.
2. Ouvre `supabase/palier1.sql` (dans le zip), copie **tout**, colle, clique sur **Run**. Tu dois voir **Success. No rows returned**.
3. Clique sur **New query** une deuxième fois.
4. Ouvre `supabase/palier2.sql`, copie **tout**, colle, clique sur **Run**. Encore **Success. No rows returned**.

Le fichier `palier2.sql`, c'est le carnet d'entraînement de l'équipe : il ajoute 3 pages au grand cahier (les séances faites, la forme du jour, le mode « en vrac »). Et il calcule lui-même les XP, comme un arbitre : personne ne peut tricher depuis son téléphone.

## Étape 2 : mettre les fichiers dans GitHub

1. Dézippe `tac-palier2.zip`. Tu obtiens un dossier `tac`.
2. Sur **github.com**, ouvre ton dépôt, puis **Add file** et **Upload files**.
3. Glisse **tout le contenu** du dossier `tac` (pas le dossier lui-même), puis **Commit changes**.
4. Attends 1 à 2 minutes : Cloudflare met le site à jour tout seul.

Pas besoin de réinstaller l'icône cette fois. Ferme l'appli complètement (balaye-la vers le haut) et rouvre-la. En bas de l'onglet **Moi**, tu dois lire **palier-2.0**.

## Étape 3 : régler ton équipe (1 minute)

À l'ouverture, l'appli te demande **une seule fois** ton exigence (Tranquille, Sérieux ou Ambition), tes jours d'entraînement et ton jour de match habituel. Tu pourras tout changer dans l'**Espace coach**.

Chaque semaine, dans l'Espace coach, la carte jaune **Match cette semaine** te permet de changer le jour du match en 2 taps (ou « Pas de match »).

## Étape 4 : le test avec ta femme (15 minutes)

1. **Onglet Séance** : touche **C'est parti**, donne ta forme du jour, fais au moins 2 exercices. Teste **Pause** et **Passer**.
2. **Verrouille ton iPhone** 30 secondes pendant la séance, puis reviens : le chrono doit avoir avancé.
3. Va au bout d'une séance courte (Tabata contre-attaque ou Chevilles en acier) : choisis ton ressenti, regarde les **XP** tomber.
4. **J'ai fait autre chose** : note un footing de 30 min. En Tranquille, une seule séance par jour rapporte des XP : celle-ci affichera donc +0 XP, c'est normal.
5. Elle teste **Je suis en vrac**. Toi, dans l'**Espace coach**, tu dois voir **Indispo** à côté de son nom. Puis elle touche **Je suis de retour**.
6. **Moi > Mes séances** : efface une séance pour voir que ses XP partent avec.

## Ce qu'il faut savoir

- **Le son des bips** : sur iPhone, le bouton silencieux coupe les bips. Ça vibre sur Android, pas sur iPhone (Apple ne le permet pas aux applis web).
- **L'écran qui s'éteint** : l'appli demande à l'iPhone de garder l'écran allumé pendant la séance. Ça marche sur les iPhone récents. Sur les plus anciens, l'écran peut se mettre en veille, mais le chrono continue quand même.
- **Plafond** : selon ton exigence, seules les premières séances de la semaine rapportent des XP (3 en Tranquille). Au-delà, la séance est notée, à 0 XP. Ça évite qu'un joueur se crame pour grimper au classement.
- **Matériel** : aucun. Tout se fait au poids du corps, chez soi.

Dis-moi ce qui marche ou bloque, avec une capture d'écran si possible.
