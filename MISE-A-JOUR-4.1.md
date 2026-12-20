# TAC 4.1 : la nouvelle adresse « tous-au-charbon »

Nouvelle adresse : **https://tous-au-charbon.pages.dev**
Le nom de l'appli devient **Tous au charbon** (sur iPhone, la notif dira « from Tous au charbon »).

Temps : 20 minutes environ. Fais les étapes **dans l'ordre** : l'ancienne adresse continue de marcher jusqu'à la fin, rien ne casse.
Les comptes ne bougent pas : même e-mail, même mot de passe, mêmes XP. Il faut seulement se reconnecter une fois sur la nouvelle adresse.

---

## Étape 1 : Cloudflare Pages, ouvrir la nouvelle adresse (5 minutes)

On crée une deuxième « porte d'entrée » gratuite qui lit le même dépôt GitHub.

1. Va sur **dash.cloudflare.com**, puis **Workers & Pages** dans le menu de gauche.
2. Clique sur **Create**, puis choisis l'onglet **Pages**, puis **Import an existing Git repository** (connecter GitHub).
3. Choisis ton compte GitHub, puis le dépôt **tac-test-notifs**, puis **Begin setup**.
4. **Project name** : écris exactement `tous-au-charbon`.
5. **Framework preset** : `None`. **Build command** : laisse vide. **Build output directory** : laisse vide (ou `/`).
6. Clique sur **Save and Deploy**. Attends que ce soit vert (1 à 2 minutes).
7. Ouvre **https://tous-au-charbon.pages.dev** : tu dois voir TAC.

> Si Cloudflare te donne une adresse un peu différente (le nom était déjà pris), note-la et utilise-la partout à la place dans les étapes suivantes.

## Étape 2 : GitHub, envoyer la version 4.1 (3 minutes)

1. Dézippe `tac-4-1.zip`, tu obtiens un dossier `tac`.
2. Sur **github.com**, ouvre ton dépôt, **Add file**, **Upload files**.
3. Glisse **tout le contenu** du dossier `tac`, puis **Commit changes**.

## Étape 3 : Supabase, la nouvelle adresse (3 minutes)

1. **SQL Editor**, **New query**, colle tout le contenu de `adresse-4-1.sql`, **Run**. Tu dois voir la nouvelle adresse.
2. Menu de gauche **Authentication**, puis **URL Configuration**.
3. Dans **Site URL**, remplace l'ancienne adresse par `https://tous-au-charbon.pages.dev`, puis **Save**.

## Étape 4 : OneSignal, la nouvelle adresse (3 minutes)

1. Sur **onesignal.com**, ouvre ton appli, roue **Settings** en bas à gauche, puis **Push & In-App**.
2. Clique sur **Web** (la configuration « Typical Site »).
3. **Site Name** : `Tous au charbon`. **Site URL** : `https://tous-au-charbon.pages.dev`
4. Laisse le reste, puis **Save** en bas de la page.

## Étape 5 : les téléphones (3 minutes par téléphone)

1. **Supprime** l'ancienne icône TAC de l'écran d'accueil.
2. iPhone : ouvre **Safari** sur `https://tous-au-charbon.pages.dev`, puis Partager ⬆︎ et « Sur l'écran d'accueil ». Android : ouvre **Chrome** sur la même adresse, puis les 3 points et « Installer l'application ».
3. Ouvre l'appli depuis la nouvelle icône, touche **Déjà un compte** et connecte-toi avec ton e-mail et ton mot de passe habituels.
4. Onglet **Moi**, **Mes notifications**, **Activer les notifs**, puis **M'envoyer une notif de test**.

## Étape 6 : plus tard, fermer l'ancienne adresse

Quand tout le monde est passé sur la nouvelle adresse : Cloudflare, **Workers & Pages**, ouvre **tac-test-notifs** (l'ancien), **Settings**, tout en bas **Delete**. Attention à ne pas supprimer **tous-au-charbon**. Pas urgent.
