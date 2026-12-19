/* =====================================================================
   TAC (Tous au Charbon) : le cerveau de l'appli, PALIER 1 (le socle)
   Version 1.1 : nouveau logo + têtes personnalisables

   Comment c'est rangé (de haut en bas) :
     1. Démarrage et outils (connexion à Supabase, petits utilitaires)
     2. Notifications (OneSignal)
     3. Chargement des données de la personne connectée
     4. Textes fixes (questionnaire, niveaux, phrases vestiaire)
     5. Les écrans : accueil, connexion, inscription en étapes
     6. Les 4 onglets joueur + l'espace coach
     7. Les actions (ce qui se passe quand on appuie sur un bouton)
     8. L'aiguillage : quel écran afficher

   Règle d'or : chaque écran est une fonction qui renvoie du HTML.
   Chaque bouton porte data-action="nomDeLAction", traité en partie 7.
   ===================================================================== */
(function () {
  "use strict";

  /* =========================================================
     1. DÉMARRAGE ET OUTILS
     ========================================================= */
  var C = window.TAC_CONFIG;
  var AV = window.TAC_AVATARS;
  var app = document.getElementById("app");

  // Le "client Supabase" : le téléphone qui appelle la base de données
  var sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  // Tout ce que l'appli sait à un instant donné
  var S = {
    ready: false,      // données chargées ?
    error: null,       // problème de réseau ?
    recovery: false,   // la personne arrive par le lien "mot de passe oublié"
    user: null,        // compte connecté
    profile: null,     // pseudo + avatar
    team: null,        // équipe (avec son code)
    role: null,        // "coach" ou "player"
    priv: null,        // mon niveau
    health: null,      // ma taille / mon poids
    members: [],       // les membres de l'équipe
    draft: {}          // saisies en cours (questionnaire, choix d'avatar...)
  };

  // Mémoire du téléphone (garde le code d'invitation, les étapes déjà vues...)
  var store = {
    get: function (k) { try { return localStorage.getItem("tac." + k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem("tac." + k, v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem("tac." + k); } catch (e) {} }
  };

  // Protège l'affichage des textes tapés par les utilisateurs
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function isIOS() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }
  function isStandalone() {
    return window.navigator.standalone === true ||
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  }

  // Petit message en bas de l'écran
  var toastTimer;
  function toast(msg, isError) {
    var old = document.querySelector(".toast");
    if (old) old.remove();
    var t = document.createElement("div");
    t.className = "toast" + (isError ? " erreur" : "");
    t.textContent = msg;
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, 3200);
  }

  // Traduit les erreurs techniques en phrases simples
  function errMsg(e) {
    var m = (e && (e.message || e.error_description || e.msg)) || String(e || "");
    if (/Invalid login credentials/i.test(m)) return "Email ou mot de passe faux.";
    if (/already registered|already exists/i.test(m)) return "Compte déjà créé. Connecte-toi.";
    if (/Email not confirmed/i.test(m)) return "Confirme d'abord ton email.";
    if (/Password should be at least/i.test(m)) return "Mot de passe : 6 caractères minimum.";
    if (/valid email|invalid format|Unable to validate email/i.test(m)) return "Cet email ne marche pas.";
    if (/rate limit|too many/i.test(m)) return "Trop d'essais. Attends quelques minutes.";
    if (/CODE_INCONNU/.test(m)) return "Code inconnu. Vérifie avec ton coach.";
    if (/PAS_COACH/.test(m)) return "Réservé au coach.";
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Pas de réseau. Réessaie.";
    console.error(e);
    return "Oups, ça a raté. Réessaie.";
  }

  // Bloque un bouton pendant une action, puis le libère
  function busy(btn, fn) {
    if (btn && btn.disabled) return;
    var label = btn ? btn.innerHTML : "";
    if (btn) { btn.disabled = true; btn.innerHTML = "…"; }
    return Promise.resolve().then(fn).catch(function (e) {
      toast(errMsg(e), true);
    }).then(function () {
      if (btn && document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = label; }
    });
  }

  // Vérifie la réponse de Supabase : s'il y a une erreur, on la "lance"
  function ok(res) {
    if (res.error) throw res.error;
    return res.data;
  }

  /* =========================================================
     2. NOTIFICATIONS (OneSignal)
     ========================================================= */
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  function os(fn) { window.OneSignalDeferred.push(fn); }

  os(function (OneSignal) {
    return OneSignal.init({
      appId: C.oneSignalAppId,
      safari_web_id: C.oneSignalSafariWebId,
      notifyButton: { enable: false },      // pas de cloche flottante : on a notre bouton
      allowLocalhostAsSecureOrigin: true
    });
  });

  // Relie le téléphone au compte TAC (servira au palier 4 pour viser un joueur précis)
  function osLogin(uid) { os(function (O) { return O.login(uid).catch(function () {}); }); }
  function osLogout() { os(function (O) { return O.logout().catch(function () {}); }); }

  function notifStatus() {
    if (!("Notification" in window)) return "indispo";
    return Notification.permission;   // "granted", "denied" ou "default"
  }
  function askNotif() {
    return new Promise(function (resolve) {
      var done = false;
      os(function (O) {
        return O.Notifications.requestPermission().catch(function () {}).then(function () {
          done = true; resolve(notifStatus());
        });
      });
      setTimeout(function () { if (!done) resolve(notifStatus()); }, 15000);
    });
  }

  /* =========================================================
     3. CHARGEMENT DES DONNÉES
     ========================================================= */
  function resetData() {
    S.profile = S.team = S.role = S.priv = S.health = null;
    S.members = [];
    S.draft = {};
  }

  function loadAll() {
    var uid = S.user.id;
    return Promise.all([
      sb.from("profiles").select("*").eq("id", uid).maybeSingle(),
      sb.from("team_members")
        .select("team_id, role, joined_at, teams(id, name, invite_code, sport, clubs(name))")
        .eq("user_id", uid).order("joined_at", { ascending: false }).limit(1),
      sb.from("health_data").select("*").eq("user_id", uid).maybeSingle()
    ]).then(function (r) {
      S.profile = ok(r[0]);
      var m = ok(r[1])[0];
      S.health = ok(r[2]);
      S.team = m ? m.teams : null;
      S.role = m ? m.role : null;
      return S.team ? loadTeam() : null;
    });
  }

  function loadTeam() {
    var tid = S.team.id, uid = S.user.id;
    return sb.from("team_members").select("user_id, role, joined_at").eq("team_id", tid)
      .order("joined_at").then(function (res) {
        var rows = ok(res);
        var ids = rows.map(function (x) { return x.user_id; });
        var asks = [
          sb.from("profiles").select("id, pseudo, avatar").in("id", ids),
          // le coach reçoit les niveaux de tous ; un joueur ne reçoit que le sien (règles RLS)
          sb.from("member_private").select("*").eq("team_id", tid)
        ];
        if (S.role === "coach") asks.push(sb.from("health_data").select("*").in("user_id", ids));
        return Promise.all(asks).then(function (r) {
          var profs = ok(r[0]), privs = ok(r[1]), healths = r[2] ? ok(r[2]) : [];
          function find(list, key, id) { return list.filter(function (x) { return x[key] === id; })[0] || null; }
          S.members = rows.map(function (x) {
            return {
              user_id: x.user_id, role: x.role,
              profile: find(profs, "id", x.user_id) || { pseudo: "Nouveau", avatar: "a1" },
              priv: find(privs, "user_id", x.user_id),
              health: find(healths, "user_id", x.user_id)
            };
          });
          S.priv = find(privs, "user_id", uid);
        });
      });
  }

  function setUser(user) {
    S.user = user;
    S.error = null;
    resetData();
    if (!user) { S.ready = true; render(); return Promise.resolve(); }
    S.ready = false;   // écran de chargement le temps de récupérer les données
    render();
    osLogin(user.id);
    return loadAll().catch(function (e) { S.error = errMsg(e); })
      .then(function () { S.ready = true; render(); });
  }

  function reload() { return loadAll().then(render); }

  /* =========================================================
     4. TEXTES FIXES
     ========================================================= */
  var LEVELS = {
    reprise:  { label: "Reprise",  line: "On remet la machine en route. Doucement.", color: "jaune" },
    regulier: { label: "Régulier", line: "Le moteur tourne. On va le pousser.", color: "orange" },
    confirme: { label: "Confirmé", line: "Machine à transpirer. On va te tester.", color: "bleu" }
  };

  // Mini-questionnaire : chaque réponse rapporte 0, 1 ou 2 points
  var QUESTIONS = [
    { id: "freq", q: "Hors basket, tu bouges combien par semaine ?", a: [
      ["0", "Jamais. Le canapé, c'est la vie.", 0],
      ["1-2", "1 à 2 fois", 1],
      ["3+", "3 fois ou plus", 2]] },
    { id: "gainage", q: "Une minute de gainage, ça donne quoi ?", a: [
      ["non", "Je tremble avant la fin", 0],
      ["juste", "Je tiens, mais ça pique", 1],
      ["facile", "Tranquille, même en parlant", 2]] },
    { id: "course", q: "Courir 20 minutes sans t'arrêter ?", a: [
      ["non", "Impossible pour l'instant", 0],
      ["dur", "Possible, mais dur", 1],
      ["facile", "Facile", 2]] }
  ];
  var SPORTS = ["Course à pied", "Muscu", "Vélo", "Natation", "Foot", "Yoga / étirements", "Sport de combat", "Autre"];

  // Score total sur 7 (3 questions sur 2 + 1 point si un sport hors basket)
  function computeLevel(answers, sports) {
    var score = 0;
    QUESTIONS.forEach(function (q) {
      var a = q.a.filter(function (x) { return x[0] === answers[q.id]; })[0];
      score += a ? a[2] : 0;
    });
    if (sports.length > 0) score += 1;
    return score <= 2 ? "reprise" : score <= 5 ? "regulier" : "confirme";
  }

  // Phrases du vestiaire (bibliothèque fixe, une par jour)
  var PHRASES = [
    "Le canapé t'attend pas. Enfin si.",
    "Aujourd'hui on transpire, demain on frime.",
    "Pas de séance, pas de chambrage. Logique.",
    "Tous au charbon, toi compris.",
    "Le Mollet d'Or se gagne maintenant.",
    "On évite de casser le matériel !"
  ];
  function phraseDuJour() {
    var d = new Date();
    return PHRASES[(d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate()) % PHRASES.length];
  }

  /* =========================================================
     5. ÉCRANS : ACCUEIL, CONNEXION, INSCRIPTION
     ========================================================= */
  function progress(n, total) {
    var h = '<div class="etapes" aria-label="Étape ' + n + ' sur ' + total + '">';
    for (var i = 1; i <= total; i++) h += '<span class="' + (i <= n ? "ok" : "") + '"></span>';
    return h + "</div>";
  }

  // Les logos (dessins dans le dossier img/)
  function logoTac(cls) { return '<img class="logo-img ' + (cls || "") + '" src="img/logo-tac.svg" alt="TAC">'; }
  function logoTous(cls) { return '<img class="logo-img ' + (cls || "") + '" src="img/logo-tous-au-charbon.svg" alt="Tous au charbon">'; }

  function screenLoading() {
    return '<div class="screen chargement">' + logoTac("rebond") + '</div>';
  }

  function screenError() {
    return '<div class="screen">' +
      '<div class="card jaune tilt-l"><h2>Petit souci réseau</h2>' +
      '<p>' + esc(S.error) + '</p><p class="muted">Le serveur dort peut-être. Il se réveille en 30 s.</p></div>' +
      '<div class="spacer"></div>' +
      '<button class="btn" data-action="retry">Réessayer</button>' +
      '<button class="lien" data-action="logout">Se déconnecter</button></div>';
  }

  // Écran spécial iPhone : installer l'appli avant tout (sinon pas de notifs)
  function screenInstallIOS() {
    var code = store.get("code");
    return '<div class="screen">' +
      '<div class="hero">' + logoTac("moyen") + '<h1>Installe l\'appli d\'abord</h1>' +
      '<p class="muted">Sans ça, pas de notifs sur iPhone.</p></div>' +
      '<div class="card"><ol class="ios-etapes">' +
      '<li><span>Touche Partager <b aria-hidden="true">⬆︎</b> en bas de Safari</span></li>' +
      '<li>Choisis « Sur l\'écran d\'accueil »</li>' +
      '<li>Ouvre TAC depuis la nouvelle icône</li>' +
      '</ol></div>' +
      (code ? '<div class="card jaune tilt-r"><p><b>Ton code d\'équipe, note-le :</b></p><div class="gros-code">' + esc(code) + '</div></div>' : "") +
      '<div class="spacer"></div>' +
      '<button class="lien" data-action="skipInstall">Continuer dans Safari</button></div>';
  }

  function screenWelcome() {
    var code = store.get("code");
    return '<div class="screen">' +
      '<div class="hero"><div class="duo-logos">' + logoTac("grand tilt-l") + logoTous("grand tilt-r") + '</div>' +
      '<p class="muted">Ce que tu fais quand le coach ne voit pas.</p></div>' +
      '<div class="spacer"></div>' +
      (code ? '<div class="card jaune tilt-l center"><p><b>Code reçu</b></p><div class="gros-code">' + esc(code) + '</div></div>' : "") +
      '<button class="btn" data-action="start" data-intent="joueur">' + (code ? "Rejoindre l'équipe" : "J'ai un code d'équipe") + '</button>' +
      '<button class="btn secondaire" data-action="start" data-intent="coach">Je suis coach</button>' +
      '<button class="lien" data-action="goto" data-to="#/connexion">Déjà un compte ? Connexion</button>' +
      '</div>';
  }

  // Création de compte ou connexion (même écran, deux modes)
  function screenAuth(mode) {
    var signup = mode === "inscription";
    return '<div class="screen">' +
      '<button class="lien" style="align-self:flex-start;padding-left:0" data-action="goto" data-to="#/">← Retour</button>' +
      '<h1>' + (signup ? "Crée ton compte" : "Content de te revoir") + '</h1>' +
      '<form class="choix" data-form="' + (signup ? "signup" : "login") + '" novalidate>' +
      '<label class="champ">Email<input class="input" type="email" name="email" autocomplete="email" inputmode="email" required></label>' +
      '<label class="champ">Mot de passe<input class="input" type="password" name="password" minlength="6" autocomplete="' + (signup ? "new-password" : "current-password") + '" required></label>' +
      (signup ? '<p class="muted">6 caractères minimum. Note-le bien.</p>' : "") +
      '<button class="btn" type="submit">' + (signup ? "Créer mon compte" : "Me connecter") + '</button>' +
      '</form>' +
      (signup
        ? '<button class="lien" data-action="goto" data-to="#/connexion">Déjà un compte ? Connexion</button>'
        : '<button class="lien" data-action="goto" data-to="#/inscription">Pas de compte ? Inscription</button>' +
          '<button class="lien" data-action="forgot">Mot de passe oublié ?</button>') +
      '</div>';
  }

  function screenNewPassword() {
    return '<div class="screen"><h1>Nouveau mot de passe</h1>' +
      '<form class="choix" data-form="newpassword" novalidate>' +
      '<label class="champ">Mot de passe<input class="input" type="password" name="password" minlength="6" autocomplete="new-password" required></label>' +
      '<button class="btn" type="submit">Valider</button></form></div>';
  }

  // Le créateur de tête : un aperçu en grand + les réglages.
  // Chaque réglage est un bouton data-action="avatarSet" data-k="coupe" data-v="afro".
  function builderHTML() {
    var cur = AV.parse(S.draft.avatar);
    function mini(k, v) { var o = {}; for (var x in cur) o[x] = cur[x]; o[k] = v; return AV.svg(o, 64); }
    function opt(k, v, label, inner) {
      return '<button type="button" class="' + (cur[k] === v ? "on" : "") + '" data-action="avatarSet" data-k="' + k + '" data-v="' + v + '" aria-label="' + esc(label) + '">' + inner + '</button>';
    }
    function heads(k, list, names) {
      return '<div class="opts tetes">' + Object.keys(list).map(function (v) {
        return opt(k, v, names(v), mini(k, v) + '<span>' + esc(names(v)) + '</span>');
      }).join("") + '</div>';
    }
    function swatches(k, colors, names) {
      return '<div class="opts pastilles">' + Object.keys(colors).map(function (v) {
        return opt(k, v, names[v] || v, '<i style="background:' + colors[v] + '"></i><span>' + esc(names[v] || v) + '</span>');
      }).join("") + '</div>';
    }
    return '<div class="apercu-tete">' + AV.svg(cur, 132) +
        '<button type="button" class="btn secondaire petit" data-action="avatarRandom">🎲 Au hasard</button></div>' +
      '<p class="reglage">Teint</p>' + swatches("peau", AV.PEAUX, AV.PEAUX_NOMS) +
      '<p class="reglage">Coupe</p>' + heads("coupe", AV.COUPES, function (v) { return AV.COUPES[v].nom; }) +
      '<p class="reglage">Couleur des cheveux</p>' + swatches("couleur", AV.COULEURS, AV.COULEURS_NOMS) +
      '<p class="reglage">Barbe</p>' + heads("barbe", AV.BARBES, function (v) { return AV.BARBES[v]; }) +
      '<p class="reglage">Expression</p>' + heads("expr", AV.EXPRESSIONS, function (v) { return AV.EXPRESSIONS[v]; }) +
      '<p class="reglage">Fond</p>' + swatches("fond", AV.FONDS, { orange: "Orange", bleu: "Bleu", jaune: "Jaune" });
  }

  // Étape : pseudo + tête (sert aussi pour modifier son profil)
  function screenProfile(edit) {
    var d = S.draft;
    if (d.avatar === undefined) d.avatar = S.profile ? AV.code(AV.parse(S.profile.avatar)) : AV.random();
    return '<div class="screen">' +
      (edit ? '<button class="lien" style="align-self:flex-start;padding-left:0" data-action="goto" data-to="#/moi">← Retour</button>' : progress(1, 4)) +
      '<h1>' + (edit ? "Mon profil" : "Qui es-tu ?") + '</h1>' +
      '<form class="choix" data-form="profile" novalidate>' +
      '<label class="champ">Ton pseudo<input class="input" name="pseudo" maxlength="20" autocomplete="nickname" value="' + esc(d.pseudo !== undefined ? d.pseudo : (S.profile ? S.profile.pseudo : "")) + '" placeholder="Ex : Jojo du rebond" required></label>' +
      '<p style="font-weight:800;margin:6px 0 0">Fais ta tête</p>' +
      '<div class="createur" id="createur">' + builderHTML() + '</div>' +
      '<button class="btn" type="submit">' + (edit ? "Enregistrer" : "C'est moi") + '</button>' +
      '</form></div>';
  }

  // Étape : créer (coach) ou rejoindre (joueur) une équipe
  function screenTeam() {
    var coach = store.get("intent") === "coach";
    if (coach) {
      return '<div class="screen">' + progress(2, 4) +
        '<h1>Crée ton équipe</h1>' +
        '<form class="choix" data-form="createTeam" novalidate>' +
        '<label class="champ">Nom de l\'équipe<input class="input" name="team" maxlength="40" placeholder="Ex : Seniors 1" required></label>' +
        '<label class="champ">Nom du club <span class="muted">(facultatif)</span><input class="input" name="club" maxlength="60" placeholder="Ex : BC Charbonnier"></label>' +
        '<button class="btn" type="submit">Créer l\'équipe</button></form>' +
        '<button class="lien" data-action="setIntent" data-intent="joueur">J\'ai plutôt un code d\'équipe</button></div>';
    }
    return '<div class="screen">' + progress(2, 4) +
      '<h1>Ton code d\'équipe</h1><p class="muted">Ton coach l\'a envoyé sur WhatsApp.</p>' +
      '<form class="choix" data-form="joinTeam" novalidate>' +
      '<input class="input code" name="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="······" value="' + esc(store.get("code") || "") + '" aria-label="Code d\'équipe">' +
      '<button class="btn" type="submit">Rejoindre</button></form>' +
      '<button class="lien" data-action="setIntent" data-intent="coach">Je suis coach, je crée l\'équipe</button></div>';
  }

  // Juste après la création : le coach partage le code
  function screenShareCode() {
    return '<div class="screen">' + progress(2, 4) +
      '<h1>Équipe créée !</h1><p class="muted">Envoie ce code à tes joueurs.</p>' +
      inviteCard() +
      '<div class="spacer"></div>' +
      '<button class="btn" data-action="doneShare">Suivant</button></div>';
  }

  function inviteText() {
    var url = location.origin + location.pathname + "?code=" + S.team.invite_code;
    return "🏀 Tous au charbon !\nRejoins « " + S.team.name + " » sur l'appli TAC.\n\n" +
      "1. Ouvre ce lien avec Safari (ou Chrome) : " + url + "\n" +
      "2. Partager ⬆︎ puis « Sur l'écran d'accueil ».\n" +
      "3. Ouvre TAC depuis l'icône.\n" +
      "4. Code d'équipe : " + S.team.invite_code;
  }

  function inviteCard() {
    return '<div class="card jaune tilt-l center">' +
      '<p><b>Code de « ' + esc(S.team.name) + ' »</b></p>' +
      '<div class="gros-code">' + esc(S.team.invite_code) + '</div></div>' +
      '<a class="btn whatsapp" href="https://wa.me/?text=' + encodeURIComponent(inviteText()) + '" target="_blank" rel="noopener">Envoyer sur WhatsApp</a>' +
      '<button class="btn secondaire petit" data-action="copyInvite">Copier le message</button>';
  }

  // Étape : mini-questionnaire, une question par écran
  function screenQuestion() {
    var d = S.draft;
    d.answers = d.answers || {};
    d.qi = d.qi || 0;
    if (d.qi < QUESTIONS.length) {
      var q = QUESTIONS[d.qi];
      return '<div class="screen">' + progress(3, 4) +
        '<p class="tag">Question ' + (d.qi + 1) + '/' + (QUESTIONS.length + 1) + '</p>' +
        '<h1>' + esc(q.q) + '</h1>' +
        '<div class="choix">' + q.a.map(function (a) {
          return '<button data-action="answer" data-q="' + q.id + '" data-v="' + esc(a[0]) + '">' + esc(a[1]) + '</button>';
        }).join("") + '</div>' +
        (d.qi > 0 ? '<button class="lien" data-action="prevQ">← Question précédente</button>' : "") +
        '</div>';
    }
    if (d.qi === QUESTIONS.length) {
      d.sports = d.sports || [];
      return '<div class="screen">' + progress(3, 4) +
        '<p class="tag">Question ' + (QUESTIONS.length + 1) + '/' + (QUESTIONS.length + 1) + '</p>' +
        '<h1>Tu pratiques quoi d\'autre ?</h1><p class="muted">Plusieurs choix possibles. Ou aucun.</p>' +
        '<div class="chips">' + SPORTS.map(function (s) {
          return '<button class="chip ' + (d.sports.indexOf(s) >= 0 ? "on" : "") + '" data-action="toggleSport" data-v="' + esc(s) + '">' + esc(s) + '</button>';
        }).join("") + '</div>' +
        '<div class="spacer"></div>' +
        '<button class="btn" data-action="finishQuiz">' + (d.sports.length ? "Valider" : "Rien d'autre, valider") + '</button>' +
        '<button class="lien" data-action="prevQ">← Question précédente</button></div>';
    }
    // Résultat
    var lv = LEVELS[d.level];
    return '<div class="screen">' + progress(3, 4) +
      '<h1>Ton niveau de départ</h1>' +
      '<div class="card ' + lv.color + ' tilt-r center"><h1 style="font-size:44px;margin:6px 0">' + lv.label + '</h1><p><b>' + esc(lv.line) + '</b></p></div>' +
      '<p class="muted center">Ton coach peut l\'ajuster.</p>' +
      '<div class="spacer"></div>' +
      '<button class="btn" data-action="saveLevel">Ça marche</button>' +
      '<button class="lien" data-action="restartQuiz">Refaire le questionnaire</button></div>';
  }

  // Étape : taille et poids, facultatifs (aussi depuis l'onglet Moi)
  function screenHealth(edit) {
    var h = S.health || {};
    return '<div class="screen">' +
      (edit ? '<button class="lien" style="align-self:flex-start;padding-left:0" data-action="goto" data-to="#/moi">← Retour</button>' : progress(4, 4)) +
      '<h1>Taille et poids</h1>' +
      '<div class="card jaune"><p style="margin:0"><b>Facultatif.</b> Seul ton coach les voit. Jamais dans un classement.</p></div>' +
      '<form class="choix" data-form="health" novalidate>' +
      '<div class="row">' +
      '<label class="champ">Taille (cm)<input class="input" name="height" type="text" inputmode="numeric" maxlength="3" autocomplete="off" value="' + esc(h.height_cm || "") + '" placeholder="185"></label>' +
      '<label class="champ">Poids (kg)<input class="input" name="weight" type="text" inputmode="decimal" maxlength="5" autocomplete="off" value="' + esc(h.weight_kg || "") + '" placeholder="80"></label>' +
      '</div>' +
      '<label class="check"><input type="checkbox" name="consent" ' + (h.health_consent_at ? "checked" : "") + '> J\'accepte que mon coach voie ces infos.</label>' +
      '<button class="btn" type="submit">Enregistrer</button></form>' +
      (edit
        ? (S.health ? '<button class="btn danger petit" data-action="deleteHealth">Effacer mes infos</button>' : "")
        : '<button class="lien" data-action="skipHealth">Passer</button>') +
      '</div>';
  }

  // Étape : activer les notifications
  function screenNotifs() {
    return '<div class="screen">' +
      '<div class="hero"><div class="logo">🔔</div><h1>Active les notifs</h1>' +
      '<p class="muted">Défis, rappels, chambrage. Promis, pas de spam.</p></div>' +
      '<div class="spacer"></div>' +
      '<button class="btn" data-action="askNotif">Activer les notifs</button>' +
      '<button class="lien" data-action="skipNotifs">Plus tard</button></div>';
  }

  /* =========================================================
     6. LES ONGLETS JOUEUR + L'ESPACE COACH
     ========================================================= */
  var ICONS = {
    vestiaire: '<svg viewBox="0 0 32 32" fill="none" stroke="#111" stroke-width="3" stroke-linejoin="round"><path d="M10 4 L4 8 L6 14 L9 13 V28 H23 V13 L26 14 L28 8 L22 4 Q16 9 10 4 Z"/></svg>',
    seance: '<svg viewBox="0 0 32 32" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"><circle cx="16" cy="18" r="11"/><path d="M16 18 V11 M13 3 H19 M25 8 L27 6"/></svg>',
    defis: '<svg viewBox="0 0 32 32" fill="none" stroke="#111" stroke-width="3" stroke-linejoin="round"><path d="M9 4 H23 V12 Q23 19 16 19 Q9 19 9 12 Z M9 7 H4 Q4 14 10 14 M23 7 H28 Q28 14 22 14 M16 19 V24 M10 28 H22 L20 24 H12 Z"/></svg>',
    moi: '<svg viewBox="0 0 32 32" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"><circle cx="16" cy="11" r="6"/><path d="M5 28 Q6 19 16 19 Q26 19 27 28"/></svg>'
  };
  var TABS = [
    { id: "vestiaire", label: "Vestiaire", accent: "var(--orange)" },
    { id: "seance",    label: "Séance",    accent: "var(--bleu)" },
    { id: "defis",     label: "Défis",     accent: "var(--jaune)" },
    { id: "moi",       label: "Moi",       accent: "var(--orange)" }
  ];

  function topbar() {
    return '<header class="topbar">' + logoTac("mini") +
      '<div class="team">' + esc(S.team.name) + '</div>' +
      (S.role === "coach" ? '<button class="btn-coach" data-action="goto" data-to="#/coach">Espace coach</button>' : "") +
      '</header>';
  }

  function tabbar(active) {
    return '<div class="tabbar"><nav>' + TABS.map(function (t) {
      return '<a href="#/' + t.id + '" class="' + (t.id === active ? "on" : "") + '" style="' + (t.id === active ? "background:" + t.accent : "") + '"' + (t.id === active ? ' aria-current="page"' : "") + '>' + ICONS[t.id] + t.label + '</a>';
    }).join("") + '</nav></div>';
  }

  function levelTag(priv) {
    if (!priv || !priv.level) return '<span class="tag blanc">Niveau ?</span>';
    var lv = LEVELS[priv.level];
    return '<span class="tag ' + (lv.color === "jaune" ? "" : lv.color) + '">' + lv.label + '</span>';
  }

  // Onglet 1 : Vestiaire (accueil)
  function tabVestiaire() {
    var others = S.members.length - 1;
    var pile = S.members.slice(0, 7).map(function (m) { return AV.svg(m.profile.avatar, 44); }).join("");
    return '<div class="card accent tilt-l"><h2>Salut ' + esc(S.profile.pseudo) + ' !</h2><p style="margin:0"><b>' + esc(phraseDuJour()) + '</b></p></div>' +
      '<div class="card"><h3>Le vestiaire</h3>' +
      '<div class="pile" style="margin:10px 0 12px">' + pile + '</div>' +
      '<p style="margin:0"><b>' + S.members.length + ' au charbon</b>' + (others === 0 ? " pour l'instant. Seul au monde." : ".") + '</p>' +
      (S.role === "coach" && others < 3 ? '<button class="btn petit jaune" style="margin-top:12px" data-action="goto" data-to="#/coach">Inviter mes joueurs</button>' : "") +
      '</div>' +
      '<div class="card locked"><span class="tag">Bientôt</span><h3 style="margin-top:8px">Le fil du vestiaire</h3><p class="muted" style="margin:0">Séances, défis, réactions : tout arrive ici.</p></div>';
  }

  // Onglet 2 : Séance (vide pour l'instant, palier 2)
  function tabSeance() {
    var piliers = [["🫁", "Cardio"], ["💪", "Renfo"], ["🧘", "Mobilité"]];
    return '<h1>Séance</h1>' +
      '<button class="btn" disabled>Lancer une séance <span class="tag blanc">Bientôt</span></button>' +
      '<div class="card"><h3>Tes 3 jauges</h3><div class="choix" style="gap:14px;margin-top:8px">' +
      piliers.map(function (p) {
        return '<div class="pilier"><span class="emoji" aria-hidden="true">' + p[0] + '</span><div class="txt"><b>' + p[1] + '</b><div class="jauge"><i style="width:4%"></i></div></div></div>';
      }).join("") +
      '</div></div>' +
      '<p class="muted center">Les séances arrivent. Échauffe-toi en attendant.</p>';
  }

  // Onglet 3 : Défis (vide pour l'instant, paliers 5 et 6)
  function tabDefis() {
    var exemples = [["Décolle ton cul du canapé", "Défi solo"], ["Je t'enrhume", "Duel"], ["Tir du parking", "Défi d'équipe"]];
    return '<h1>Défis</h1>' +
      '<div class="card accent tilt-r"><h3>Les défis arrivent bientôt.</h3><p style="margin:0"><b>Prépare tes excuses.</b></p></div>' +
      exemples.map(function (e) {
        return '<div class="card locked"><span class="tag blanc">' + e[1] + '</span><h3 style="margin-top:8px">' + e[0] + '</h3></div>';
      }).join("");
  }

  // Onglet 4 : Moi
  function tabMoi() {
    var ns = notifStatus();
    var notifLine = ns === "granted" ? "Activées ✅" : ns === "denied" ? "Bloquées dans les réglages" : ns === "indispo" ? (isIOS() && !isStandalone() ? "Installe l'appli d'abord" : "Pas dispo ici") : "Pas encore activées";
    var lvNote = S.priv && S.priv.level_source === "coach" ? '<p class="muted" style="margin:6px 0 0">Niveau ajusté par le coach.</p>' : "";
    return '<div class="card"><div class="membre">' + AV.svg(S.profile.avatar, 72) +
      '<div class="nom"><h2 style="margin:0">' + esc(S.profile.pseudo) + '</h2>' +
      levelTag(S.priv) + (S.role === "coach" ? ' <span class="tag bleu">Coach</span>' : "") + '</div></div>' + lvNote + '</div>' +
      '<div class="choix">' +
      '<button data-action="goto" data-to="#/moi/profil">Modifier pseudo et tête</button>' +
      '<button data-action="goto" data-to="#/moi/sante">Taille et poids <span class="muted">' + (S.health && (S.health.height_cm || S.health.weight_kg) ? "· renseignés" : "· facultatif") + '</span></button>' +
      '<button data-action="askNotif">Notifications <span class="muted">· ' + notifLine + '</span></button>' +
      '</div>' +
      '<div class="spacer"></div>' +
      '<button class="btn secondaire petit" data-action="logout">Se déconnecter</button>' +
      '<button class="lien" data-action="deleteAccount" style="color:#C62828">Supprimer mon compte</button>' +
      '<p class="muted center">TAC · ' + esc(C.version) + '</p>';
  }

  // Espace coach : code d'invitation + liste des joueurs + niveaux
  function screenCoach() {
    var open = S.draft.openMember;
    var list = S.members.map(function (m) {
      var isOpen = open === m.user_id;
      var h = m.health;
      var q = m.priv && m.priv.questionnaire;
      var detail = "";
      if (isOpen) {
        detail = '<div class="membre-detail">' +
          '<b>Niveau</b><div class="niveaux">' + Object.keys(LEVELS).map(function (k) {
            return '<button class="' + (m.priv && m.priv.level === k ? "on" : "") + '" data-action="setLevel" data-user="' + m.user_id + '" data-level="' + k + '">' + LEVELS[k].label + '</button>';
          }).join("") + '</div>' +
          (m.priv && m.priv.level_source ? '<p class="muted" style="margin:0">' + (m.priv.level_source === "coach" ? "Choisi par toi." : "Calculé par le questionnaire.") + '</p>' : "") +
          (q ? '<p style="margin:0"><b>Réponses :</b> ' + QUESTIONS.map(function (qq) {
            var a = qq.a.filter(function (x) { return x[0] === q[qq.id]; })[0];
            return esc(a ? a[1] : "?");
          }).join(" · ") + '</p>' : "") +
          '<p style="margin:0"><b>Hors basket :</b> ' + esc(m.priv && m.priv.outside_sports && m.priv.outside_sports.length ? m.priv.outside_sports.join(", ") : "rien de déclaré") + '</p>' +
          '<p style="margin:0"><b>Taille / poids :</b> ' + (h && (h.height_cm || h.weight_kg) ? esc((h.height_cm ? h.height_cm + " cm" : "?") + " · " + (h.weight_kg ? String(h.weight_kg).replace(".", ",") + " kg" : "?")) : "non renseigné") + ' <span class="muted">(toi seul)</span></p>' +
          (m.user_id !== S.user.id ? '<button class="lien" style="align-self:flex-start;padding-left:0;color:#C62828" data-action="removeMember" data-user="' + m.user_id + '">Retirer de l\'équipe</button>' : "") +
          '</div>';
      }
      return '<div class="card" style="padding:14px">' +
        '<div class="membre" data-action="toggleMember" data-user="' + m.user_id + '" style="cursor:pointer">' +
        AV.svg(m.profile.avatar, 48) +
        '<div class="nom">' + esc(m.profile.pseudo) + (m.role === "coach" ? ' <span class="tag bleu">Coach</span>' : "") + '</div>' +
        levelTag(m.priv) + '<b aria-hidden="true">' + (isOpen ? "▲" : "▼") + '</b></div>' + detail + '</div>';
    }).join("");

    var invite = inviteCard() +
      '<div class="row"><button class="lien" data-action="renameTeam">Renommer l\'équipe</button><button class="lien" data-action="newCode">Nouveau code</button></div>';

    return '<header class="topbar">' + logoTac("mini") + '<div class="team">Espace coach</div>' +
      '<button class="btn-coach" data-action="goto" data-to="#/vestiaire">Retour</button></header>' +
      '<div class="screen">' +
      '<h1>' + esc(S.team.name) + '</h1>' +
      (S.team.clubs && S.team.clubs.name && S.team.clubs.name !== S.team.name ? '<p class="muted" style="margin-top:-12px">' + esc(S.team.clubs.name) + '</p>' : "") +
      // Équipe presque vide : l'invitation passe en premier. Sinon, les joueurs d'abord.
      (S.members.length < 4 ? invite : "") +
      '<h2 style="margin-top:8px">Joueurs (' + S.members.length + ')</h2>' +
      (S.members.length < 2 ? '<div class="card jaune"><p style="margin:0"><b>Personne encore. Envoie le code !</b></p></div>' : "") +
      '<div class="membres">' + list + '</div>' +
      (S.members.length >= 4 ? '<h2 style="margin-top:8px">Inviter</h2>' + invite : "") +
      '<p class="muted center">Bientôt ici : jauges, alertes et bouton Lancer.</p>' +
      '</div>';
  }

  /* =========================================================
     7. LES ACTIONS
     ========================================================= */
  var ACTIONS = {
    goto: function (el) { location.hash = el.dataset.to; },
    retry: function () { S.ready = false; render(); setUser(S.user); },
    skipInstall: function () { store.set("skipInstall", "1"); render(); },
    start: function (el) { store.set("intent", el.dataset.intent); location.hash = "#/inscription"; },
    setIntent: function (el) { store.set("intent", el.dataset.intent); render(); },

    forgot: function (el) {
      var input = document.querySelector('input[name="email"]');
      var email = input && input.value.trim();
      if (!email) { toast("Tape ton email d'abord.", true); return; }
      return busy(el, function () {
        return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })
          .then(ok).then(function () { toast("Email envoyé. Regarde ta boîte."); });
      });
    },

    logout: function () {
      osLogout();
      return sb.auth.signOut().catch(function () {}).then(function () { location.hash = "#/"; return setUser(null); });
    },

    // Créateur de tête : on ne redessine que le créateur (la page ne remonte pas en haut)
    avatarSet: function (el) {
      var o = AV.parse(S.draft.avatar);
      o[el.dataset.k] = el.dataset.v;
      S.draft.avatar = AV.code(o);
      var box = document.getElementById("createur");
      if (box) box.innerHTML = builderHTML(); else render();
    },
    avatarRandom: function () {
      S.draft.avatar = AV.random();
      var box = document.getElementById("createur");
      if (box) box.innerHTML = builderHTML(); else render();
    },

    doneShare: function () { S.draft.shareDone = true; render(); },
    copyInvite: function () {
      var txt = inviteText();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { toast("Message copié !"); }, function () { toast("Copie impossible.", true); });
      } else { toast("Copie impossible ici.", true); }
    },

    answer: function (el) {
      S.draft.answers[el.dataset.q] = el.dataset.v;
      S.draft.qi += 1;
      render();
    },
    prevQ: function () { S.draft.qi = Math.max(0, S.draft.qi - 1); render(); },
    toggleSport: function (el) {
      var s = el.dataset.v, list = S.draft.sports, i = list.indexOf(s);
      if (i >= 0) list.splice(i, 1); else list.push(s);
      render();
    },
    finishQuiz: function () {
      S.draft.level = computeLevel(S.draft.answers, S.draft.sports);
      S.draft.qi = QUESTIONS.length + 1;
      render();
    },
    restartQuiz: function () { S.draft.qi = 0; S.draft.answers = {}; S.draft.sports = []; render(); },
    saveLevel: function (el) {
      var d = S.draft;
      return busy(el, function () {
        return sb.from("member_private").upsert({
          team_id: S.team.id, user_id: S.user.id, level: d.level, level_source: "questionnaire",
          questionnaire: d.answers, outside_sports: d.sports, updated_at: new Date().toISOString()
        }).then(ok).then(function () { S.draft = {}; return reload(); });
      });
    },

    skipHealth: function () { store.set("health." + S.user.id, "vu"); render(); },
    deleteHealth: function (el) {
      if (!confirm("Effacer ta taille et ton poids ?")) return;
      return busy(el, function () {
        return sb.from("health_data").delete().eq("user_id", S.user.id).then(ok).then(function () {
          toast("Infos effacées."); return reload();
        });
      });
    },

    askNotif: function (el) {
      var st = notifStatus();
      if (st === "indispo") {
        toast(isIOS() && !isStandalone() ? "Installe l'appli sur l'écran d'accueil." : "Pas dispo sur ce navigateur.", true);
        store.set("notifs." + S.user.id, "vu"); render(); return;
      }
      if (st === "denied") { toast("Bloquées. Change ça dans les Réglages.", true); store.set("notifs." + S.user.id, "vu"); render(); return; }
      if (st === "granted") { toast("Déjà activées !"); store.set("notifs." + S.user.id, "vu"); render(); return; }
      return busy(el, function () {
        return askNotif().then(function (res) {
          store.set("notifs." + S.user.id, "vu");
          toast(res === "granted" ? "Notifs activées !" : "Pas activées. Possible plus tard.", res !== "granted");
          render();
        });
      });
    },
    skipNotifs: function () { store.set("notifs." + S.user.id, "vu"); render(); },

    deleteAccount: function (el) {
      if (!confirm("Supprimer ton compte et toutes tes données ? C'est définitif.")) return;
      return busy(el, function () {
        return sb.rpc("delete_my_account").then(ok).then(function () {
          osLogout();
          return sb.auth.signOut().catch(function () {});
        }).then(function () { toast("Compte supprimé. Salut !"); location.hash = "#/"; return setUser(null); });
      });
    },

    // --- Coach ---
    toggleMember: function (el) {
      var id = el.dataset.user;
      S.draft.openMember = S.draft.openMember === id ? null : id;
      render();
    },
    setLevel: function (el) {
      return busy(el, function () {
        return sb.rpc("set_member_level", { p_team: S.team.id, p_user: el.dataset.user, p_level: el.dataset.level })
          .then(ok).then(function () { toast("Niveau mis à jour."); return reload(); });
      });
    },
    removeMember: function (el) {
      var m = S.members.filter(function (x) { return x.user_id === el.dataset.user; })[0];
      if (!confirm("Retirer " + (m ? m.profile.pseudo : "ce joueur") + " de l'équipe ?")) return;
      return busy(el, function () {
        return sb.from("team_members").delete().eq("team_id", S.team.id).eq("user_id", el.dataset.user)
          .then(ok).then(function () { S.draft.openMember = null; toast("Joueur retiré."); return reload(); });
      });
    },
    renameTeam: function (el) {
      var name = prompt("Nouveau nom de l'équipe ?", S.team.name);
      if (!name || !name.trim()) return;
      return busy(el, function () {
        return sb.from("teams").update({ name: name.trim().slice(0, 40) }).eq("id", S.team.id)
          .then(ok).then(function () { toast("Équipe renommée."); return reload(); });
      });
    },
    newCode: function (el) {
      if (!confirm("Créer un nouveau code ? L'ancien ne marchera plus.")) return;
      return busy(el, function () {
        return sb.rpc("regenerate_invite_code", { p_team: S.team.id }).then(ok)
          .then(function () { toast("Nouveau code prêt."); return reload(); });
      });
    }
  };

  // Formulaires (quand on appuie sur le bouton principal d'un écran de saisie)
  var FORMS = {
    signup: function (f) {
      var email = f.email.value.trim(), pw = f.password.value;
      if (!email || pw.length < 6) { toast("Email + mot de passe (6 min).", true); return; }
      return sb.auth.signUp({ email: email, password: pw, options: { emailRedirectTo: location.origin + location.pathname } })
        .then(ok).then(function (data) {
          if (!data.session) {
            // La confirmation par email est activée dans Supabase
            toast("Clique le lien reçu par email, puis connecte-toi.");
            location.hash = "#/connexion";
            return;
          }
          location.hash = "#/";
          return setUser(data.user);
        });
    },
    login: function (f) {
      var email = f.email.value.trim(), pw = f.password.value;
      if (!email || !pw) { toast("Email et mot de passe, stp.", true); return; }
      return sb.auth.signInWithPassword({ email: email, password: pw }).then(ok).then(function (data) {
        location.hash = "#/";
        return setUser(data.user);
      });
    },
    newpassword: function (f) {
      if (f.password.value.length < 6) { toast("6 caractères minimum.", true); return; }
      return sb.auth.updateUser({ password: f.password.value }).then(ok).then(function (data) {
        S.recovery = false; toast("Mot de passe changé !");
        location.hash = "#/";
        return setUser(data.user);
      });
    },
    profile: function (f) {
      var pseudo = f.pseudo.value.trim();
      if (pseudo.length < 2) { toast("Pseudo : 2 lettres minimum.", true); return; }
      if (!S.draft.avatar) { toast("Choisis ta tête !", true); return; }
      var editing = !!S.profile;
      return sb.from("profiles").upsert({ id: S.user.id, pseudo: pseudo.slice(0, 20), avatar: AV.code(AV.parse(S.draft.avatar)), updated_at: new Date().toISOString() })
        .then(ok).then(function () {
          S.draft = {};
          if (editing) { location.hash = "#/moi"; toast("Profil enregistré."); }
          return reload();
        });
    },
    createTeam: function (f) {
      var team = f.team.value.trim();
      if (!team) { toast("Donne un nom à l'équipe.", true); return; }
      return sb.rpc("create_team", { p_team_name: team.slice(0, 40), p_club_name: f.club.value.trim().slice(0, 60) || null })
        .then(ok).then(function () {
          S.draft = { justCreated: true };
          store.del("intent");
          return loadAll().then(function () { S.draft.justCreated = true; render(); });
        });
    },
    joinTeam: function (f) {
      var code = f.code.value.replace(/\s/g, "").toUpperCase();
      if (code.length !== 6) { toast("Le code fait 6 caractères.", true); return; }
      return sb.rpc("join_team", { p_code: code }).then(ok).then(function (res) {
        store.del("code"); store.del("intent");
        toast("Bienvenue chez " + res.team_name + " !");
        return reload();
      });
    },
    health: function (f) {
      // Champs texte (et non "nombre") : sur iPhone français, la virgule passe mieux
      var h = f.height.value.trim() ? Math.round(Number(f.height.value.trim().replace(",", "."))) : null;
      var w = f.weight.value.trim() ? Math.round(Number(f.weight.value.trim().replace(",", ".")) * 10) / 10 : null;
      var consent = f.consent.checked;
      if (h !== null && (isNaN(h) || h < 120 || h > 230)) { toast("Taille entre 120 et 230 cm.", true); return; }
      if (w !== null && (isNaN(w) || w < 35 || w > 200)) { toast("Poids entre 35 et 200 kg.", true); return; }
      if ((h || w) && !consent) { toast("Coche l'accord pour enregistrer.", true); return; }
      store.set("health." + S.user.id, "vu");
      if (!h && !w) {
        // Rien saisi : on efface ce qui existait éventuellement
        return sb.from("health_data").delete().eq("user_id", S.user.id).then(ok).then(function () {
          if (location.hash.indexOf("#/moi") === 0) location.hash = "#/moi";
          return reload();
        });
      }
      return sb.from("health_data").upsert({
        user_id: S.user.id, height_cm: h, weight_kg: w,
        health_consent_at: (S.health && S.health.health_consent_at) || new Date().toISOString(),
        updated_at: new Date().toISOString()
      }).then(ok).then(function () {
        if (location.hash.indexOf("#/moi") === 0) location.hash = "#/moi";
        toast("C'est noté.");
        return reload();
      });
    }
  };

  // Un seul "écouteur" pour tous les boutons de l'appli
  app.addEventListener("click", function (ev) {
    var el = ev.target.closest("[data-action]");
    if (!el || !app.contains(el)) return;
    var fn = ACTIONS[el.dataset.action];
    if (!fn) return;
    ev.preventDefault();
    var p = fn(el, ev);
    if (p && p.catch) p.catch(function (e) { toast(errMsg(e), true); });
  });
  app.addEventListener("submit", function (ev) {
    var f = ev.target;
    var fn = FORMS[f.dataset.form];
    if (!fn) return;
    ev.preventDefault();
    var btn = f.querySelector('[type="submit"]');
    busy(btn, function () { return fn(f); });
  });

  /* =========================================================
     8. L'AIGUILLAGE : quel écran afficher ?
     ========================================================= */

  // Quelle étape d'inscription reste-t-il à faire ? (null = tout est fait)
  function pendingStep() {
    if (!S.profile) return "profil";
    if (!S.team) return "equipe";
    if (S.draft.justCreated && !S.draft.shareDone) return "partage";
    if (!S.priv || !S.priv.level) return "niveau";
    if (!S.health && !store.get("health." + S.user.id)) return "sante";
    var ns = notifStatus();
    if (ns === "default" && !store.get("notifs." + S.user.id)) return "notifs";
    return null;
  }

  function render() {
    var hash = location.hash || "#/";
    var html, accent = "var(--orange)";

    if (!S.ready) html = screenLoading();
    else if (S.recovery) html = screenNewPassword();
    else if (!S.user) {
      if (hash === "#/connexion") html = screenAuth("connexion");
      else if (hash === "#/inscription") html = screenAuth("inscription");
      else if (isIOS() && !isStandalone() && !store.get("skipInstall")) html = screenInstallIOS();
      else html = screenWelcome();
    }
    else if (S.error) html = screenError();
    else {
      var step = pendingStep();
      if (step === "profil") html = screenProfile(false);
      else if (step === "equipe") html = screenTeam();
      else if (step === "partage") html = screenShareCode();
      else if (step === "niveau") html = screenQuestion();
      else if (step === "sante") html = screenHealth(false);
      else if (step === "notifs") html = screenNotifs();
      else if (hash === "#/coach" && S.role === "coach") { html = screenCoach(); accent = "var(--bleu)"; }
      else if (hash === "#/moi/profil") html = screenProfile(true);
      else if (hash === "#/moi/sante") { html = screenHealth(true); accent = "var(--jaune)"; }
      else {
        var tabId = hash.replace("#/", "");
        var tab = TABS.filter(function (t) { return t.id === tabId; })[0] || TABS[0];
        var body = { vestiaire: tabVestiaire, seance: tabSeance, defis: tabDefis, moi: tabMoi }[tab.id]();
        accent = tab.accent;
        html = topbar() + '<main class="screen with-tabs">' + body + '</main>' + tabbar(tab.id);
      }
    }
    document.documentElement.style.setProperty("--accent", accent);
    app.innerHTML = html;
    window.scrollTo(0, 0);
  }

  window.addEventListener("hashchange", function () {
    // On vide les saisies en cours quand on change d'écran (sauf pendant l'inscription)
    if (S.user && !pendingStep()) S.draft = { openMember: S.draft.openMember };
    render();
  });

  // Lien d'invitation : https://.../?code=ABC123 → on garde le code en mémoire
  function readInviteFromUrl() {
    var params = new URLSearchParams(location.search);
    var code = params.get("code");
    if (code && /^[A-Za-z0-9]{6}$/.test(code)) {
      store.set("code", code.toUpperCase());
      store.set("intent", "joueur");
      history.replaceState(null, "", location.pathname + location.hash);
    }
  }

  // Les changements de connexion venus de Supabase (lien "mot de passe oublié", déconnexion...)
  sb.auth.onAuthStateChange(function (event, session) {
    setTimeout(function () {
      if (event === "PASSWORD_RECOVERY") { S.recovery = true; S.user = session && session.user; S.ready = true; render(); return; }
      if (event === "SIGNED_OUT" && S.user) { setUser(null); return; }
      if (event === "SIGNED_IN" && session && (!S.user || S.user.id !== session.user.id) && S.ready) { setUser(session.user); }
    }, 0);
  });

  // C'est parti !
  readInviteFromUrl();
  render();
  sb.auth.getSession().then(function (res) {
    var session = res.data && res.data.session;
    if (S.recovery) return;
    return setUser(session ? session.user : null);
  }).catch(function (e) { S.ready = true; S.error = errMsg(e); render(); });
})();
