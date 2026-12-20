# TAC : passer à la version 4.0 (les notifications)

Temps : 15 à 20 minutes, un peu plus que d'habitude. Il y a 5 étapes, à faire **dans l'ordre**, une à la fois.
Tu vas brancher un « réveil » dans Supabase. Toutes les 5 minutes, il regarde l'heure et envoie les notifs du moment par OneSignal. C'est comme programmer la sonnerie d'un réveil, une fois pour toutes.

---

## Étape 1 : Supabase, le fichier palier4.sql (3 minutes)

1. Ouvre **supabase.com**, ton projet, puis **SQL Editor** dans le menu de gauche.
2. **New query**, colle **tout** le contenu de `palier4.sql`, puis **Run**.
3. Cette fois, tu ne verras pas « Success. No rows returned ». Supabase affiche **une ligne** sous le titre « État des notifications ». Lis-la :
   - 🟡 **« Presque : il manque la clé OneSignal »** : parfait, passe à l'étape 2.
   - ⚠️ **« Le réveil des notifs n'est pas branché »** : fais l'encadré ci-dessous, puis relance `palier4.sql`.

> **Si tu vois ⚠️** : dans Supabase, menu de gauche **Integrations**, puis **Cron**, puis **Enable**. Ensuite **Database**, puis **Extensions**, tape `pg_net` dans la recherche et active-le. Relance `palier4.sql` : tu dois maintenant voir 🟡.

## Étape 2 : OneSignal, créer la clé (3 minutes)

La clé, c'est comme le badge du facteur : elle prouve à OneSignal que c'est bien ton appli qui envoie.

1. Va sur **onesignal.com**, connecte-toi, ouvre ton appli TAC.
2. En bas à gauche, clique sur la roue **Settings**, puis **Keys & IDs**.
3. Clique sur **Add Key**. Nom : `TAC Supabase`. Laisse le reste vide. Clique sur **Create**.
4. Une clé s'affiche, elle commence par `os_v2_app_`. **Copie-la tout de suite** : OneSignal ne la montre qu'une seule fois.

⚠️ Cette clé est secrète. Ne la mets jamais sur GitHub, ni dans un message.

## Étape 3 : Supabase, ranger la clé dans le coffre-fort (1 minute)

1. Retourne dans Supabase, **SQL Editor**, **New query**.
2. Tape exactement cette ligne, en remplaçant `COLLE-TA-CLE-ICI` par ta clé (garde les apostrophes autour) :

```
select public.tac_set_onesignal_key('COLLE-TA-CLE-ICI');
```

3. **Run**. Tu dois lire : **✅ Tout est prêt : les notifs partent toutes les 5 minutes.**

La clé est maintenant dans le coffre-fort de Supabase (« Vault »). Personne ne peut la lire depuis l'appli.

## Étape 4 : GitHub (3 minutes)

1. Dézippe `tac-4-0.zip`. Tu obtiens un dossier `tac`.
2. Sur **github.com**, ouvre ton dépôt, puis **Add file** et **Upload files**.
3. Glisse **tout le contenu** du dossier `tac`, puis **Commit changes**.
4. Attends 2 minutes, ferme TAC complètement, rouvre-la. En bas de l'onglet **Moi**, tu dois lire **palier-4.0**.

## Étape 5 : le test (2 minutes)

1. Dans TAC, onglet **Moi**, puis **Mes notifications**.
2. Si c'est écrit « pas encore activées », touche **Activer les notifs** et accepte.
3. Touche **M'envoyer une notif de test**, puis verrouille ton téléphone.
4. Dans les secondes qui suivent, tu dois recevoir **« 🏀 Test réussi ! »**.

Ça marche ? Envoie le message WhatsApp aux joueurs pour qu'ils ouvrent l'appli une fois et activent les notifs (onglet Moi, puis Mes notifications).

---

## Ce qui change

**Pour les joueurs**
- Une **cloche 🔔** en haut, avec une pastille qui compte les nouvelles. Toutes les notifs y restent, avec « Tout effacer ».
- **Mes notifications** (onglet Moi) : 3 modes. **Tout** (rappels et nouvelles de l'équipe), **Seulement ce qui me concerne** (conseillé, choisi par défaut), **Aucune** (avec ton petit mot : sans notifs, TAC perd son sens).
- **Rappel de séance** à 18h30 par défaut (de 17h à 21h30 au choix). Il ne part que si le joueur n'a rien fait dans la journée. Rien les jours de match et d'entraînement.
- Après 3 jours sans rien : une **relance** gentille. La veille du match : activation. Le lendemain : récup.
- **Rappel mobilité** en option : matin, midi, après-midi ou soir.
- Avec « Tout » : « Jojo passe niveau 3 🔥 », « Un nouveau rejoint le vestiaire ». Ces nouvelles ne sonnent jamais entre 22 h et 8 h.

**Pour toi**
- **Le résumé du jour à 21 h** : « 5 séances aujourd'hui : Jojo, Max, Théo. 1 cramé. »
- **Le lundi à 9 h** : « Match cette semaine ? D'habitude c'est samedi. » Elle ne part que si la semaine n'est pas déjà remplie.
- **Calendrier des matchs** (Espace coach, « Remplir le calendrier des matchs ») : les 10 prochaines semaines, Ven, Sam, Dim, Pas de match ou Habituel. Tu le remplis une fois, et le lundi tu n'as plus rien à faire.
- **Espace coach réorganisé** : alertes, match de la semaine et « Qui a fait quoi » en haut. Le code d'équipe et « Ajouter un coach » tout en bas.

**Le ton des notifs** (exemples)
- « 🛋️ Jojo, ça fait 3 jours… Le canapé commence à prendre ta forme. Une petite séance ? »
- « ⏱️ Jojo, 20 minutes ? Les playoffs se gagnent maintenant. Enfin presque. »
- « 🏀 Demain, c'est match ! 10 minutes d'activation ce soir, et demain t'es une fusée. »
- « 🧘 Pause mobilité : prendre soin de son corps, c'est aussi s'entraîner. »

Tu veux changer ou ajouter des phrases ? Envoie-les moi, je les ajoute.
