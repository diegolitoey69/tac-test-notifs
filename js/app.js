/* =====================================================================
   TAC (Tous au Charbon) : le cerveau de l'appli, PALIER 1 (le socle)
   Version 1.1 : nouveau logo + têtes personnalisables
   Version 1.2 : têtes drôles, surnom + prénom, coach adjoint (code coach)
   VERSION 8.2 : accueil sur un seul écran, onglet Équipe, la buvette (l'ancien fil), Chambrer, chiffre rouge
   VERSION 8.1 : retours de Nico (kiné) : exercices mieux expliqués, pas d'étirement tenu avant un entraînement
   VERSION 8.0 : l'équipe femmes (teams.sport = "forme") : têtes femmes, cheffe d'équipe,
                 sans présences, bilans, trêve ni espace coach (textes : js/femmes.js)
   PALIER 7    : bilans, objectifs et mode trêve (tout est dans js/bilans.js)
   VERSION 6.5 : écran Séance, petits boutons « flemme » et « en vrac »
   VERSION 6.4 : espace coach plus clair, l'enseigne de l'équipe, réglages à part
   VERSION 6.3 : le « Charbonneur de la semaine », le fil du vestiaire se touche,
                 écran des badges d'une semaine (#/badges/AAAA-MM-JJ)
   VERSION 6.2 : accueil et séance plus clairs, mobilité active, XP des autres sports
   PALIER 6    : badges de la semaine (js/badges.js), écran XP, duels,
                 profil d'un coéquipier, classement qui bouge tout seul
   PALIER 5    : vie de groupe : fil du vestiaire, réactions, classement de la
                 semaine, défis d'équipe (réactions et modèles : js/defis.js)
   PALIER 3    : tableau de bord du coach (alertes, feu de régularité,
                 qui a fait quoi, fiche joueur, notes privées)
   PALIER 2    : séances guidées, saisie libre, forme du jour, « flemme »,
                 « en vrac », XP et niveaux (contenu des séances : js/seances.js)

   Comment c'est rangé (de haut en bas) :
     1. Démarrage et outils (connexion à Supabase, petits utilitaires)
     2. Notifications (OneSignal)
     3. Chargement des données de la personne connectée
     4. Textes fixes (questionnaire, niveaux, phrases vestiaire)
     5. Les écrans : accueil, connexion, inscription en étapes
     6. Les 4 onglets joueur + l'espace coach
     6 bis. Séances et XP (palier 2) : onglet Séance, chrono guidé, saisie libre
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
  var SE = window.TAC_SEANCES;
  var GR = window.TAC_GROUPE;
  var BA = window.TAC_BADGES;
  var P7 = null;                    // palier 7 : les écrans de js/bilans.js (branchés tout en bas)
  var P7plein = null, P7vide = null; // l'équipe femmes utilise la version vide (ni bilan, ni trêve)
  var FE = window.TAC_FEMMES || { TEXTES: [], TITRES: null, EXIGENCES: null };   // version 8.0 : l'équipe femmes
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
    isAdmin: false,    // suis-je le coach principal (celui qui a créé l'équipe) ?
    coachCode: null,   // code coach (vu par le coach principal seulement)
    acts: [],          // mes séances faites dans cette équipe (palier 2)
    levels: {},        // XP et niveau de chaque membre : { user_id: {xp, level, week_sessions} }
    statuses: {},      // « en vrac » : le mien (et ceux de l'équipe si je suis coach)
    checkins: {},      // forme du jour : la mienne (et celles de l'équipe si je suis coach)
    cfg: null,         // réglages de l'équipe : exigence, jours d'entraînement, jour de match
    p2missing: false,  // la base n'a pas encore reçu le script du palier 2
    teamActs: [],      // coach : les séances de toute l'équipe (5 dernières semaines)
    teamCheckins: [],  // coach : la forme déclarée de l'équipe (14 derniers jours)
    notes: {},         // coach : notes privées par joueur
    p3missing: false,  // la base n'a pas encore reçu le script du palier 3
    prefs: null,       // palier 4 : mes réglages de notifs (null = réglages par défaut)
    notifs: [],        // palier 4 : mes notifications (les 50 dernières)
    matchWeeks: {},    // palier 4 : calendrier des matchs { "2027-01-04": 6 (samedi) ou null (pas de match) }
    p4missing: false,  // la base n'a pas encore reçu le script du palier 4
    fil: [],           // palier 5 : les nouvelles du vestiaire, la plus récente d'abord
    filMax: 15,        // combien de nouvelles on affiche (bouton « Voir plus »)
    reacts: [],        // palier 5 : les réactions sous ces nouvelles
    groupe: null,      // palier 5 : { classement, tac_semaine (= le Charbonneur de la semaine), defi }
    p5missing: false,  // la base n'a pas encore reçu le script du palier 5
    duels: null,       // palier 6 : { duels, badges: { user_id: code }, pris: [user_id], vrac: [user_id] }
    bonus: [],         // palier 6 : mes XP bonus (duels gagnés)
    mesBadges: [],     // palier 6 : mes badges, semaine par semaine
    coachVue: "",      // version 6.4 : « Qui a fait quoi », par joueur ("") ou au fil des jours ("jours")
    couleur: null,     // version 6.4 : la couleur de l'enseigne (null = palier6-4.sql pas encore lancé)
    badgesSemaine: {}, // version 6.3 : les badges de chaque semaine déjà ouverte
    profils: {},       // palier 6 : les profils de coéquipiers déjà ouverts
    p6missing: false,  // la base n'a pas encore reçu le script du palier 6
    presence: null,    // version 6.1 : { rdvs, annules, reglages, coach } (coach = null pour un joueur)
    presMissing: false, // la base n'a pas encore reçu le script de la version 6.1
    p7: null,          // palier 7 : { bilans, mesures, objectifs, treve, souvenirs }
    p7missing: false,  // la base n'a pas encore reçu le script du palier 7
    chrono: null,      // palier 7 : l'heure de départ du chrono de la navette
    yo: null,          // palier 7 : le Yo-Yo ou la planche en cours
    run: null,         // la séance guidée en cours (chrono)
    result: null,      // l'écran de fin (XP gagnés) à afficher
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

  // --- Version 8.0 : l'équipe femmes ---
  // forme() est vrai seulement dans une équipe femmes. Partout ailleurs, l'appli ne change pas.
  function forme() { return !!(S.team && S.team.sport === "forme"); }
  function futureFemme() { return !S.team && (store.get("intent") === "cheffe" || store.get("femmes") === "1"); }
  // Met un texte au féminin (liste dans js/femmes.js)
  function passe(t) { FE.TEXTES.forEach(function (x) { t = t.replace(x[0], x[1]); }); return t; }
  function fem(t) {
    if (!forme() || !t) return t;
    // Les surnoms et le nom de l'équipe ne sont jamais modifiés
    var garde = [];
    S.members.forEach(function (m) { garde.push(m.profile.pseudo, m.profile.first_name); });
    garde.push(S.team.name);
    garde = garde.filter(function (n) { return n && passe(n) !== n; });
    garde.forEach(function (n, i) { t = t.split(n).join("\u0001" + i + "\u0002"); });
    t = passe(t);
    garde.forEach(function (n, i) { t = t.split("\u0001" + i + "\u0002").join(n); });
    return t;
  }
  function feminiser(boite) {
    if (!forme()) return;
    var w = document.createTreeWalker(boite, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) { var t = fem(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
  }

  // Petit message en bas de l'écran
  var toastTimer;
  function toast(msg, isError, ms) {
    var old = document.querySelector(".toast");
    if (old) old.remove();
    var t = document.createElement("div");
    t.className = "toast" + (isError ? " erreur" : "");
    t.textContent = fem(msg);
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, ms || 3200);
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
    if (/create_team_femmes/.test(m)) return "Pas encore branché : lance d'abord palier8.sql dans Supabase.";
    if (/profiles_avatar_check/.test(m)) return "Cette tête arrive bientôt. Prends-en une autre.";
    if (/CODE_INCONNU/.test(m)) return "Code inconnu. Vérifie avec ton coach.";
    if (/RDV_COMMENCE/.test(m)) return "C'est commencé, les réponses sont fermées.";
    if (/RDV_INTROUVABLE/.test(m)) return "Ce rendez-vous n'est plus au programme.";
    if (/HEURE_INVALIDE/.test(m)) return "Heure du résumé : entre 8 h et 21 h 30.";
    if (/PAS_COACH/.test(m)) return "Réservé au coach.";
    if (/PAS_CHEF/.test(m)) return "Réservé au coach principal.";
    if (/first_name/.test(m)) return "Prénom : 30 lettres maximum.";
    if (/DUEL_DEJA_LANCE/.test(m)) return "Tu as déjà lancé ton duel cette semaine.";
    if (/DUEL_DEJA_RECU/.test(m)) return "Déjà défié cette semaine. Choisis quelqu'un d'autre.";
    if (/DUEL_MEME_PAIRE/.test(m)) return "Vous avez déjà un duel ensemble cette semaine.";
    if (/DUEL_DIMANCHE/.test(m)) return "Les duels se lancent du lundi au samedi.";
    if (/DUEL_LUI_VRAC/.test(m)) return "En vrac en ce moment : pas de duel.";
    if (/DUEL_VRAC/.test(m)) return "Pas de duel tant que tu es en pause.";
    if (/DUEL_TROP_TARD|DUEL_INTROUVABLE/.test(m)) return "Ce duel n'est plus disponible.";
    if (/MESURE_INVALIDE/.test(m)) return "Ce chiffre n'est pas possible. Vérifie.";
    if (/OBJECTIF_FERME/.test(m)) return "Les 7 jours sont passés. Vois ça avec ton coach.";
    if (/OBJECTIF_VALIDE/.test(m)) return "Ton coach a déjà validé ton objectif.";
    if (/BILAN_INTROUVABLE/.test(m)) return "Ce bilan a été effacé.";
    if (/TREVE_EN_COURS/.test(m)) return "Une trêve est déjà lancée.";
    if (/TREVE_DUREE_PETITE/.test(m)) return "Une petite trêve dure entre 7 et 35 jours.";
    if (/TREVE_DUREE_ETE/.test(m)) return "Une trêve d'été dure entre 3 semaines et 3 mois.";
    if (/VANNE_DEJA/.test(m)) return "Une vanne par jour et par personne. Garde-en pour demain.";
    if (/VANNE_VRAC/.test(m)) return "En vrac en ce moment : on ne chambre pas.";
    if (/chambrer/.test(m)) return "Pas encore branché : lance d'abord palier8-2.sql dans Supabase.";
    if (/DOUBLON/.test(m)) return "Déjà enregistrée, c'est bon !";
    if (/DUREE_INVALIDE/.test(m)) return "Durée : 5 minutes minimum.";
    if (/DEFI_EN_COURS/.test(m)) return "Un défi est déjà en cours.";
    if (/DATE_INVALIDE/.test(m)) return "Cette date est passée. Choisis-en une autre.";
    if (/PAS_DANS_EQUIPE/.test(m)) return "Tu n'es plus dans cette équipe.";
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
    S.profile = S.team = S.role = S.priv = S.health = S.coachCode = null;
    S.isAdmin = false;
    S.members = [];
    S.acts = []; S.levels = {}; S.statuses = {}; S.checkins = {}; S.cfg = null;
    S.teamActs = []; S.teamCheckins = []; S.notes = {}; S.p3missing = false;
    S.prefs = null; S.notifs = []; S.matchWeeks = {}; S.p4missing = false;
    S.fil = []; S.vannes = []; S.neufs = {}; S.filMax = 15; S.reacts = []; S.groupe = null; S.p5missing = false;
    S.duels = null; S.bonus = []; S.mesBadges = []; S.profils = {}; S.badgesSemaine = {}; S.p6missing = false;
    S.presence = null; S.presMissing = false;
    S.coachVue = ""; S.couleur = null;
    S.p7 = null; S.p7missing = false; S.chrono = null; S.yo = null;
    S.p2missing = false; S.run = null; S.result = null;
    S.draft = {};
  }

  function loadAll() {
    var uid = S.user.id;
    return Promise.all([
      sb.from("profiles").select("*").eq("id", uid).maybeSingle(),
      sb.from("team_members")
        .select("team_id, role, joined_at, teams(id, name, invite_code, sport, created_by, clubs(name))")
        .eq("user_id", uid).order("joined_at", { ascending: false }).limit(1),
      sb.from("health_data").select("*").eq("user_id", uid).maybeSingle()
    ]).then(function (r) {
      S.profile = ok(r[0]);
      var m = ok(r[1])[0];
      S.health = ok(r[2]);
      S.team = m ? m.teams : null;
      S.role = m ? m.role : null;
      S.isAdmin = !!(S.team && S.team.created_by === uid);
      P7 = forme() ? P7vide : P7plein;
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
          sb.from("profiles").select("id, pseudo, first_name, avatar").in("id", ids),
          // le coach reçoit les niveaux de tous ; un joueur ne reçoit que le sien (règles RLS)
          sb.from("member_private").select("*").eq("team_id", tid)
        ];
        if (S.role === "coach" && !forme()) asks.push(sb.from("health_data").select("*").in("user_id", ids));
        else asks.push(null);
        // le code coach : seul le coach principal le reçoit (règles RLS)
        if (S.isAdmin) asks.push(sb.from("team_secrets").select("coach_code").eq("team_id", tid).maybeSingle());
        return Promise.all(asks).then(function (r) {
          var profs = ok(r[0]), privs = ok(r[1]), healths = r[2] ? ok(r[2]) : [];
          var secret = r[3] ? ok(r[3]) : null;
          S.coachCode = secret ? secret.coach_code : null;
          function find(list, key, id) { return list.filter(function (x) { return x[key] === id; })[0] || null; }
          S.members = rows.map(function (x) {
            return {
              user_id: x.user_id, role: x.role, joined_at: x.joined_at,
              profile: find(profs, "id", x.user_id) || { pseudo: "Nouveau", avatar: "a1" },
              priv: find(privs, "user_id", x.user_id),
              health: find(healths, "user_id", x.user_id)
            };
          });
          S.priv = find(privs, "user_id", uid);
          return loadPalier2();
        });
      });
  }

  // Palier 2 : mes séances, les niveaux de l'équipe, « en vrac », forme du jour.
  // Si le script palier2.sql n'a pas encore été lancé, l'appli marche quand même
  // et affiche un message au lieu de planter.
  function loadPalier2() {
    var tid = S.team.id, uid = S.user.id;
    return Promise.all([
      sb.from("activities").select("*").eq("team_id", tid).eq("user_id", uid).order("done_at", { ascending: false }).limit(500),
      sb.rpc("team_levels", { p_team: tid }),
      sb.from("member_status").select("*").eq("team_id", tid),
      sb.from("checkins").select("*").eq("team_id", tid).eq("day", todayKey()),
      sb.from("teams").select("exigence, training_days, match_day, week_match_monday, week_match_day, settings_at").eq("id", tid).maybeSingle()
    ]).then(function (r) {
      var missing = r.filter(function (x) { return x.error && /does not exist|Could not find|schema cache|42P01|42703|PGRST20[2-5]/i.test((x.error.message || "") + " " + (x.error.code || "")); });
      if (missing.length) { S.p2missing = true; return; }
      S.p2missing = false;
      S.acts = ok(r[0]) || [];
      S.levels = {};
      (ok(r[1]) || []).forEach(function (x) { S.levels[x.user_id] = x; });
      S.statuses = {};
      (ok(r[2]) || []).forEach(function (x) { S.statuses[x.user_id] = x; });
      S.checkins = {};
      (ok(r[3]) || []).forEach(function (x) { S.checkins[x.user_id] = x; });
      S.cfg = ok(r[4]);
      return Promise.all([loadPalier4(), loadGroupe(), loadPalier6(), loadPresence(), P7.charger(), S.role === "coach" ? (forme() ? loadCouleur() : loadCoach()) : null]);
    });
  }

  // Palier 4 : mes notifs, mes réglages, le calendrier des matchs
  function loadPalier4() {
    var depuis = dateKey(addDays(weekStart(), -7));
    return Promise.all([
      sb.from("notif_prefs").select("*").eq("user_id", S.user.id).maybeSingle(),
      sb.from("team_match_weeks").select("monday, day").eq("team_id", S.team.id).gte("monday", depuis),
      loadNotifs()
    ]).then(function (r) {
      if (r[0].error || r[1].error || r[2] === false) { S.p4missing = true; return; }
      S.p4missing = false;
      S.prefs = r[0].data;
      S.matchWeeks = {};
      (r[1].data || []).forEach(function (x) { S.matchWeeks[x.monday] = x.day; });
    });
  }
  // Palier 5 : le fil, les réactions, le classement et le défi en cours
  function loadGroupe() {
    var tid = S.team.id;
    return Promise.all([
      sb.rpc("team_group", { p_team: tid }),
      sb.from("feed_events").select("id, user_id, kind, cle, title, data, created_at").eq("team_id", tid)
        .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(S.filMax + 1),
      // Version 8.2 : les vannes des 2 derniers jours (pour savoir à qui répondre)
      sb.from("feed_events").select("id, user_id, data, cle, created_at").eq("team_id", tid).eq("kind", "vanne")
        .gte("created_at", new Date(Date.now() - 172800000).toISOString()).order("created_at", { ascending: false }).limit(200)
    ]).then(function (r) {
      if (r[0].error || r[1].error) { if (!S.groupe) S.p5missing = true; return; }   // petite coupure de réseau : on garde l'écran tel quel
      S.p5missing = false;
      S.groupe = r[0].data;
      S.fil = r[1].data || [];
      S.vannes = r[2].data || [];
      if (!S.fil.length) { S.reacts = []; return; }
      return sb.from("feed_reactions").select("event_id, user_id, famille, code, created_at")
        .in("event_id", S.fil.map(function (e) { return e.id; })).order("created_at")
        .then(function (x) { S.reacts = x.data || []; });
    });
  }
  // Palier 6 : les duels, les badges portés, mes XP bonus et mes badges
  function loadPalier6() {
    var tid = S.team.id, uid = S.user.id;
    return Promise.all([
      sb.rpc("team_duels", { p_team: tid }),
      sb.from("xp_bonus").select("id, xp, title, created_at").eq("team_id", tid).eq("user_id", uid).order("created_at", { ascending: false }),
      sb.from("weekly_badges").select("monday, badge").eq("team_id", tid).eq("user_id", uid).order("monday", { ascending: false })
    ]).then(function (r) {
      if (r[0].error || r[1].error || r[2].error) { if (!S.duels) S.p6missing = true; return; }
      S.p6missing = false;
      S.duels = r[0].data; S.bonus = r[1].data || []; S.mesBadges = r[2].data || [];
      S.profils = {};
    });
  }
  // Version 6.1 : les rendez-vous des 4 semaines à venir et les réponses de chacun
  function loadPresence() {
    if (forme()) { S.presMissing = true; return null; }      // pas de présences dans l'équipe femmes
    return sb.rpc("team_presence", { p_team: S.team.id }).then(function (res) {
      if (res.error) { if (!S.presence) S.presMissing = true; return; }
      S.presMissing = false; S.presence = res.data;
    });
  }
  function loadNiveaux() {
    return sb.rpc("team_levels", { p_team: S.team.id }).then(function (res) {
      if (res.error) return;
      S.levels = {}; (res.data || []).forEach(function (x) { S.levels[x.user_id] = x; });
    });
  }
  function loadNotifs() {
    return sb.from("notifications").select("id, kind, cle, title, body, url, created_at, read_at")
      .eq("user_id", S.user.id).order("created_at", { ascending: false }).limit(50)
      .then(function (res) {
        if (res.error) return false;
        S.notifs = res.data || [];
        badgeAppli();
        return true;
      });
  }
  function ouvrirCloche() {
    if (!nonLues()) return;
    setTimeout(function () {
      sb.rpc("mark_notifs_read").then(function (res) {
        if (res.error) return;
        var now = new Date().toISOString();
        S.notifs.forEach(function (n) { n.read_at = n.read_at || now; });
        badgeAppli();
        document.querySelectorAll(".cloche .point, .tabbar .chiffre").forEach(function (b) { b.remove(); });
      });
    }, 1500);
  }
  function nonLues() { return S.notifs.filter(function (n) { return !n.read_at; }).length; }
  // Version 8.2 : deux compteurs séparés. Ce qui vient des coéquipiers allume le chiffre rouge
  // de l'onglet Équipe, le reste (rappels, entraînements) met un point sur la cloche.
  // Même liste dans marquer_equipe_lu() (supabase/palier8-2.sql).
  var KINDS_EQUIPE = ["vanne", "reaction", "duel_recu", "duel_reponse", "duel_fini", "duel_arrete", "defi_lance", "defi_reussi", "tac_semaine", "badge"];
  function notifsEquipe() { return S.notifs.filter(function (n) { return !n.read_at && KINDS_EQUIPE.indexOf(n.kind) >= 0; }); }
  // On regarde l'onglet Équipe : le chiffre s'éteint, les nouveautés restent marquées « Nouveau » le temps de la visite
  function regarderEquipe() {
    var l = notifsEquipe();
    if (!l.length) return;
    l.forEach(function (n) { S.neufs[n.id] = n; });
    if (S.marque) return;
    S.marque = true;
    setTimeout(function () {
      sb.rpc("marquer_equipe_lu").then(function (res) {
        S.marque = false;
        if (res.error) return;
        var now = new Date().toISOString();
        S.notifs.forEach(function (n) { if (S.neufs[n.id]) n.read_at = n.read_at || now; });
        badgeAppli();
        if (!notifsEquipe().length) document.querySelectorAll(".tabbar .chiffre").forEach(function (b) { b.remove(); });
      }, function () { S.marque = false; });
    }, 1500);
  }
  // La pastille sur l'icône de l'appli (Android, iPhone récent) : quand c'est possible
  function badgeAppli() {
    try {
      var n = nonLues();
      if (n && navigator.setAppBadge) navigator.setAppBadge(n).catch(function () {});
      else if (!n && navigator.clearAppBadge) navigator.clearAppBadge().catch(function () {});
    } catch (e) {}
  }

  // Équipe femmes : la cheffe n'a que la couleur de l'enseigne à charger
  function loadCouleur() {
    return sb.from("teams").select("couleur").eq("id", S.team.id).maybeSingle().then(function (r) { S.couleur = r.error || !r.data ? null : r.data.couleur; });
  }

  // Palier 3 : ce que le coach charge en plus pour son tableau de bord
  function loadCoach() {
    var tid = S.team.id;
    var depuis = addDays(weekStart(), -28).toISOString();
    var depuisJour = dateKey(addDays(new Date(), -14));
    return Promise.all([
      sb.from("activities").select("id, user_id, kind, session_key, pillar, title, minutes, distance_km, ressenti, xp, done_at")
        .eq("team_id", tid).gte("done_at", depuis).order("done_at", { ascending: false }).limit(1000),
      sb.from("checkins").select("user_id, day, fatigue").eq("team_id", tid).gte("day", depuisJour).order("day", { ascending: false }),
      sb.from("coach_notes").select("user_id, note, updated_at").eq("team_id", tid),
      sb.from("teams").select("couleur").eq("id", tid).maybeSingle()
    ]).then(function (r) {
      S.couleur = r[3].error || !r[3].data ? null : r[3].data.couleur;
      S.teamActs = ok(r[0]) || [];
      S.teamCheckins = ok(r[1]) || [];
      S.notes = {};
      if (r[2].error) { S.p3missing = true; return; }     // palier3.sql pas encore lancé : pas de notes
      S.p3missing = false;
      (r[2].data || []).forEach(function (x) { S.notes[x.user_id] = x; });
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
    if (forme() || futureFemme()) total = 3;                 // pas de taille / poids dans l'équipe femmes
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
      '<button class="lien" data-action="start" data-intent="cheffe">Créer une équipe femmes</button>' +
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
    var fille = AV.estFemme(S.draft.avatar), J = AV.jeu(fille);
    // Le choix « les mecs / les filles » : à l'inscription (on ne connaît pas encore l'équipe) et dans l'équipe femmes
    var choix = !S.team || forme() ? '<div class="opts genre">' + [["", "Les mecs", "p2-banane-brun-guidon-e1-bleu"], ["1", "Les filles", "f2-macarons-rose-rien-e5-jaune"]].map(function (g) {
      return '<button type="button" class="' + (!!g[0] === fille ? "on" : "") + '" aria-pressed="' + (!!g[0] === fille) + '" data-action="avatarGenre" data-v="' + g[0] + '">' + AV.svg(g[2], 48) + '<span>' + g[1] + '</span></button>';
    }).join("") + '</div>' : "";
    return choix + '<div class="apercu-tete">' + AV.svg(cur, 132) +
        '<button type="button" class="btn secondaire petit" data-action="avatarRandom">🎲 Au hasard</button></div>' +
      '<p class="reglage">Teint</p>' + swatches("peau", J.PEAUX, J.PEAUX_NOMS) +
      '<p class="reglage">Coupe</p>' + heads("coupe", J.COUPES, function (v) { return J.COUPES[v].nom; }) +
      '<p class="reglage">' + (cur.coupe === "foulard" ? "Couleur du foulard" : "Couleur des cheveux") + '</p>' + swatches("couleur", J.COULEURS, J.COULEURS_NOMS) +
      '<p class="reglage">' + (fille ? "Accessoire" : "Barbe et moustache") + '</p>' + heads("barbe", J.BARBES, function (v) { return J.BARBES[v]; }) +
      '<p class="reglage">Expression</p>' + heads("expr", J.EXPRESSIONS, function (v) { return J.EXPRESSIONS[v]; }) +
      '<p class="reglage">Fond</p>' + swatches("fond", AV.FONDS, { orange: "Orange", bleu: "Bleu", jaune: "Jaune" });
  }

  // Étape : pseudo + tête (sert aussi pour modifier son profil)
  function screenProfile(edit) {
    var d = S.draft;
    if (d.avatar === undefined) d.avatar = S.profile ? AV.code(AV.parse(S.profile.avatar)) : AV.random(futureFemme());
    return '<div class="screen">' +
      (edit ? '<button class="lien" style="align-self:flex-start;padding-left:0" data-action="goto" data-to="#/moi">← Retour</button>' : progress(1, 4)) +
      '<h1>' + (edit ? "Mon profil" : "Qui es-tu ?") + '</h1>' +
      '<form class="choix" data-form="profile" novalidate>' +
      '<label class="champ">Ton surnom<input class="input" name="pseudo" maxlength="20" autocomplete="nickname" value="' + esc(d.pseudo !== undefined ? d.pseudo : (S.profile ? S.profile.pseudo : "")) + '" placeholder="Ex : Jojo du rebond" required></label>' +
      '<label class="champ">Ton prénom<input class="input" name="first_name" maxlength="30" autocomplete="given-name" value="' + esc(d.first_name !== undefined ? d.first_name : (S.profile && S.profile.first_name ? S.profile.first_name : "")) + '" placeholder="Ex : Johan" required></label>' +
      '<p class="muted" style="margin:-4px 0 0">Toute l\'équipe verra ton surnom et ton prénom.</p>' +
      '<p style="font-weight:800;margin:6px 0 0">Fais ta tête</p>' +
      '<div class="createur" id="createur">' + builderHTML() + '</div>' +
      '<button class="btn" type="submit">' + (edit ? "Enregistrer" : "C'est moi") + '</button>' +
      '</form></div>';
  }

  // Étape : créer (coach) ou rejoindre (joueur) une équipe
  function screenTeam() {
    var coach = store.get("intent") === "coach";
    if (store.get("intent") === "cheffe") {
      return '<div class="screen">' + progress(2, 3) +
        '<h1>Crée ton équipe</h1><p class="muted">Tu en seras la cheffe : tu invites les copines et tu lances les défis.</p>' +
        '<form class="choix" data-form="createTeam" novalidate>' +
        '<label class="champ">Nom de l\'équipe<input class="input" name="team" maxlength="40" placeholder="Ex : Les Charbonneuses" required></label>' +
        '<button class="btn" type="submit">Créer l\'équipe femmes</button></form>' +
        '<button class="lien" data-action="setIntent" data-intent="joueur">J\'ai plutôt un code d\'équipe</button></div>';
    }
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
      '<h1>Ton code d\'équipe</h1><p class="muted">Ton coach l\'a envoyé sur WhatsApp. Coach adjoint ? Tape le code coach.</p>' +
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
    var url = location.origin + location.pathname + "?code=" + S.team.invite_code + (forme() ? "&equipe=femmes" : "");
    return (forme() ? "🔥" : "🏀") + " Tous au charbon !\nRejoins « " + S.team.name + " » sur l'appli TAC.\n\n" +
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
    vestiaire: '<svg viewBox="0 0 32 32" fill="none" stroke="#111" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M4 15 L16 5 L28 15 M7 13 V27 H25 V13"/></svg>',
    seance: '<svg viewBox="0 0 32 32" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"><circle cx="16" cy="18" r="11"/><path d="M16 18 V11 M13 3 H19 M25 8 L27 6"/></svg>',
    equipe: '<svg viewBox="0 0 32 32" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"><circle cx="12" cy="11" r="5"/><path d="M3 27 Q4 18 12 18 Q20 18 21 27"/><path d="M20 6.5 a5 5 0 0 1 0 9 M24 19.5 Q28.5 21.5 29 27"/></svg>',
    moi: '<svg viewBox="0 0 32 32" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"><circle cx="16" cy="11" r="6"/><path d="M5 28 Q6 19 16 19 Q26 19 27 28"/></svg>'
  };
  var TABS = [
    { id: "vestiaire", label: "Accueil",   accent: "var(--orange)" },
    { id: "seance",    label: "Séances",   accent: "var(--bleu)" },
    { id: "equipe",    label: "Équipe",    accent: "var(--jaune)" },
    { id: "moi",       label: "Moi",       accent: "var(--orange)" }
  ];

  function topbar() {
    return '<header class="topbar">' + logoTac("mini") +
      '<div class="team">' + esc(S.team.name) + '</div>' +
      (S.p4missing ? "" : '<a class="cloche" href="#/notifs" aria-label="Notifications' + (nonLues() > notifsEquipe().length ? ", du nouveau" : "") + '">🔔' + (nonLues() > notifsEquipe().length ? '<span class="point"></span>' : "") + '</a>') +
      '</header>';
  }

  function tabbar(active) {
    var n = notifsEquipe().length;
    return '<div class="tabbar"><nav>' + TABS.map(function (t) {
      return '<a href="#/' + t.id + '" class="' + (t.id === active ? "on" : "") + '"' + (t.id === active ? ' aria-current="page"' : "") + '>' + ICONS[t.id] + t.label +
        (t.id === "equipe" && n ? '<span class="chiffre" aria-label="' + pluriel(n, "nouveauté") + '">' + Math.min(n, 99) + '</span>' : "") + '</a>';
    }).join("") + '</nav></div>';
  }

  // Surnom + prénom, affichés ensemble partout
  function nom(p) {
    return '<b>' + esc(p.pseudo) + '</b>' + (p.first_name ? ' <span class="prenom">' + esc(p.first_name) + '</span>' : "");
  }
  function roleTag(m) {
    if (m.role !== "coach") return "";
    if (forme()) return ' <span class="tag bleu">Cheffe</span>';
    return S.team && m.user_id === S.team.created_by ? ' <span class="tag bleu">Coach</span>' : ' <span class="tag bleu">Adjoint</span>';
  }

  // Le niveau XP d'un membre (petite pastille)
  function levelChip(uid) {
    var l = S.levels[uid];
    return l ? ' <span class="tag blanc niv">Niv. ' + l.level + '</span>' : "";
  }

  function levelTag(priv) {
    if (!priv || !priv.level) return '<span class="tag blanc">Niveau ?</span>';
    var lv = LEVELS[priv.level];
    return '<span class="tag ' + (lv.color === "jaune" ? "" : lv.color) + '">' + lv.label + '</span>';
  }

  // Onglet 1 : l'accueil, version 8.2. Il tient sur un écran, dans cet ordre :
  //   la séance du jour (le SEUL gros bouton), le prochain rendez-vous (il tremble tant qu'on n'a pas répondu),
  //   l'espace coach en une ligne, puis une bande à faire glisser du doigt : la vie de l'équipe.
  // Règle : rien de plus ici. Un nouveau sujet = une carte dans la bande, ou l'onglet Équipe.
  function tabVestiaire() {
    var others = S.members.length - 1;
    return '<div class="accueil">' + enteteAccueil() + (P7.carteDemande() || P7.bande()) + (S.p2missing ? p2MissingCard() : blocSeance()) + ligneRdv() + ligneEspaceCoach() +
      (S.role === "coach" && others < 3 ? '<button class="btn petit jaune" data-action="goto" data-to="#/coach' + (forme() ? "" : "/inviter") + '">' + (forme() ? "Inviter les copines" : "Inviter mes joueurs") + '</button>' : "") +
      (S.p2missing || S.p5missing ? carteEquipe() : bandeEquipe()) + '</div>';
  }

  // « Salut », ma tête et ma semaine. Un toucher ouvre l'écran XP.
  function enteteAccueil() {
    var moi = membre(S.user.id), cliquable = !S.p2missing && !S.p6missing, ronds = "", sous = "";
    if (!S.p2missing) {
      var e = exig(), n = compteObjectif(S.acts), i;
      sous = e.coupe ? "Semaine de coupure, profite" : pluriel(n, "séance") + " sur " + e.objectif + " cette semaine";
      if (!e.coupe && e.objectif <= 5) for (i = 0; i < e.objectif; i++) ronds += '<i class="' + (i < n ? "ok" : "") + '">' + (i < n ? "✓" : "") + '</i>';
    }
    var dedans = tete(moi, 46) + '<span class="sa-txt"><b>Salut ' + esc(S.profile.pseudo) + '\u00a0!</b>' + (sous ? '<span>' + sous + '</span>' : "") + '</span>' +
      (ronds ? '<span class="sa-ronds' + (e.objectif > 3 ? " petits" : "") + '" aria-hidden="true">' + ronds + '</span>' : "");
    return cliquable ? '<button class="salut" data-action="goto" data-to="#/xp">' + dedans + '</button>' : '<div class="salut">' + dedans + '</div>';
  }

  // La séance du jour est-elle faite ? Une mobilité ne remplace pas un renfo ou un cardio prévu.
  function seanceDuJourFaite() {
    var t = todayKey(), l = S.acts.filter(function (a) { return dateKey(new Date(a.done_at)) === t; });
    if (!l.length) return null;
    var ok = l.some(function (a) { return a.pillar !== "mobilite"; }) || suggestion().pilier === "mobilite";
    return ok ? { n: l.length, xp: l.reduce(function (a, x) { return a + x.xp; }, 0) } : null;
  }

  function blocSeance() {
    if (isVrac()) {
      return '<div class="jour pause"><p class="jour-q">Mode en vrac</p><h2>On met tout en pause.</h2><p class="jour-inf">Aucun point perdu.</p>' +
        '<button class="btn" data-action="vracOff">Je suis de retour</button></div>';
    }
    var fait = seanceDuJourFaite();
    if (fait) {
      return '<div class="fini"><span class="fini-ok" aria-hidden="true">✅</span><h2>C\'est fait.</h2><p>' + (fait.n > 1 ? fait.n + " séances aujourd'hui" : "Tu peux souffler jusqu'à demain") + (fait.xp ? '. +' + fait.xp + ' XP' : ".") + '</p>' +
        '<button class="lien" data-action="goto" data-to="#/seance">Encore envie ? Choisir une séance</button></div>';
    }
    var s = suggestion(), jour = JOURNEES[dayType()];
    return '<div class="jour"><p class="jour-q">' + (jour ? esc(jour.titre) : "Ta séance du jour") + '</p><h2>' + esc(s.nom) + '</h2>' +
      '<p class="jour-inf">' + SE.minutes(s, myLevel()) + ' min · ' + (s.dehors ? "dehors" : "chez toi, sans matériel") + '</p>' +
      '<button class="btn" data-action="startSession" data-id="' + s.id + '">Commencer</button>' +
      '<button class="lien" data-action="goto" data-to="#/seance">Choisir une autre séance</button></div>';
  }

  function ligneAccueil(emoji, titre, dessous, vers) {
    return '<button class="lg" data-action="goto" data-to="' + vers + '"><span class="e" aria-hidden="true">' + emoji + '</span><span class="lg-txt"><b>' + titre + '</b>' + dessous + '</span><span class="fleche" aria-hidden="true">›</span></button>';
  }
  // Une ligne blanche toute simple, sans contour noir (accueil et onglet Équipe)
  function plate(emoji, titre, dessous, vers, cls) {
    return '<button class="plate ' + (cls || "") + '" data-action="goto" data-to="' + vers + '"><span class="e" aria-hidden="true">' + emoji + '</span><span class="lg-txt"><b>' + titre + '</b>' + (dessous ? '<span class="muted">' + dessous + '</span>' : "") + '</span><span class="fleche" aria-hidden="true">›</span></button>';
  }

  // Le coach : son espace, avec ce qui l'attend
  function ligneEspaceCoach() {
    if (S.role !== "coach") return "";
    if (forme()) return plate("📋", "Mon équipe", "Le code, le rythme, les défis", "#/coach");
    var n = S.p2missing ? 0 : alertes().length;
    return plate("📋", "Espace coach", S.p2missing ? "" : n ? pluriel(n, "joueur") + " à surveiller" : "Tout roule", "#/coach");
  }

  // Le prochain rendez-vous, en une ligne. Tant qu'on n'a pas répondu, elle tremble un petit coup de temps en temps.
  function ligneRdv() {
    if (S.presMissing || !S.presence) return "";
    var r = prochainRdv(); if (!r) return "";
    var ma = r.gens[S.user.id], ouvert = rdvOuvert(r), quand = rdvQuand(r).replace(" · ", ", ");
    var titre = rdvNom(r) + " " + esc(quand.charAt(0).toLowerCase() + quand.slice(1)).replace(/(\d) h/, "$1\u00a0h");
    if (ouvert && !ma) {
      var choix = S.draft.repondre === r.day;
      return '<div class="plate rdv' + (choix ? "" : " tremble") + '"><div class="rdv-haut"><span class="e" aria-hidden="true">' + (r.kind === "match" ? "🏆" : "🏀") + '</span><span class="lg-txt"><b>' + titre + '</b><span class="muted">Tu viens ?</span></span>' +
        '<button class="repondre" aria-expanded="' + choix + '" data-action="ouvrirReponse" data-day="' + r.day + '">' + (choix ? "Fermer" : "Répondre") + '</button></div>' + (choix ? boutonsPresence(r) : "") + '</div>';
    }
    var fin = dateKey(addDays(jourDe(r.day), 6)), rep = REPONSES.filter(function (x) { return x.code === ma; })[0];
    var reste = S.presence.rdvs.filter(function (x) { return x.day > r.day && x.day <= fin && rdvOuvert(x) && !x.gens[S.user.id]; }).length;
    var dit = !ouvert ? "En cours" : ma === "non" ? "Tu ne viens pas" : ma === "blesse" ? "Tu viens, blessé" : "Tu viens";
    return plate(rep ? rep.emoji : "⏳", titre, dit + (reste ? " · " + (reste > 1 ? reste + " autres dates à confirmer" : "1 autre date à confirmer") : ""), ouvert ? "#/presence" : "#/presence/" + r.day) +
      (S.draft.proposeVrac === r.day ? '<div class="plate rdv">' + propositionVrac() + '</div>' : "");
  }

  /* ---------- Version 8.2 : la bande de l'accueil et l'onglet Équipe ---------- */
  // Le classement vu de ma place : ma ligne et ce qui me sépare de celui de devant
  function maPlace() {
    var l = classes(), i = l.map(function (x) { return x.user_id; }).indexOf(S.user.id), moi = l[i];
    if (!moi || !moi.xp) return { l: l, titre: "Pas encore classé", sous: l[0] && l[0].xp ? esc(pseudoDe(l[0].user_id)) + " est devant" : "La 1re place est à prendre" };
    return { l: l, titre: "Tu es " + (moi.rang === 1 ? "1er" : moi.rang + "e"), sous: i > 0 ? "À " + (l[i - 1].xp - moi.xp + 1) + " XP de passer " + esc(pseudoDe(l[i - 1].user_id)) : "Personne devant toi. Profite" };
  }
  // Mon duel en cours, sinon un duel de l'équipe : { d, mien, a, b, xa, xb } avec moi à gauche
  function duelAMontrer() {
    var l = S.p6missing || !S.duels ? [] : duelsActifs(); if (!l.length) return null;
    var mien = l.filter(function (x) { return x.a === S.user.id || x.b === S.user.id; })[0], d = mien || l[0], inv = d.b === S.user.id;
    return { mien: !!mien, n: l.length, a: inv ? d.b : d.a, b: inv ? d.a : d.b, xa: inv ? d.xp_b : d.xp_a, xb: inv ? d.xp_a : d.xp_b };
  }
  function phraseDe(code) { var r = reaction(code); return r ? r.emoji + " " + esc(r.texte) : "…"; }
  // La dernière vanne reçue, si je n'y ai pas encore répondu
  function vanneRecue() {
    return S.vannes.filter(function (v) {
      return v.data.b === S.user.id && membre(v.user_id) && !enVrac(v.user_id) && !dejaChambre(v.user_id) &&
        !S.vannes.some(function (x) { return x.user_id === S.user.id && x.data.b === v.user_id && x.created_at > v.created_at; });
    })[0] || null;
  }
  // Une seule vanne par jour et par personne (la base vérifie aussi)
  function dejaChambre(uid) {
    return S.vannes.some(function (v) { return v.user_id === S.user.id && v.data.b === uid && dateKey(new Date(v.created_at)) === todayKey(); });
  }

  // La bande : une carte par sujet, celle qui a du nouveau passe devant. Elle ne bouge jamais toute seule.
  function bandeEquipe() {
    var neuves = notifsEquipe(), cartes = [], nouv = function (re) { return neuves.filter(function (n) { return re.test(n.kind); }).length; };
    function carte(cls, titre, n, dedans, vers) {
      cartes.push({ n: n, html: '<button class="slide ' + cls + '" data-action="goto" data-to="' + vers + '"><span class="sl-haut"><b>' + titre + '</b>' + (n ? '<span class="chiffre">' + n + '</span>' : '<span class="fleche" aria-hidden="true">›</span>') + '</span>' + dedans + '</button>' });
    }
    // 1. La buvette : une vanne pour moi, sinon une réaction à ma séance, sinon la dernière nouvelle
    var v = vanneRecue(), re = neuves.filter(function (n) { return n.kind === "reaction"; })[0], der = filVisible()[0], t = der && texteFil(der), dedans;
    if (v) dedans = '<span class="sl-bas">' + tete(membre(v.user_id), 50) + '<span class="sl-txt"><b>' + esc(pseudoDe(v.user_id)) + ' te chambre</b><span class="bul">' + phraseDe(v.data.code) + '</span></span></span>';
    else if (re) dedans = '<span class="sl-bas">' + tete(membre(S.user.id), 50) + '<span class="sl-txt"><b>' + esc(re.title.replace(/^👀 /, "")) + '</b><span class="sl-petit">' + esc(re.body) + '</span></span></span>';
    else if (t) dedans = '<span class="sl-bas">' + (membre(der.user_id) ? tete(membre(der.user_id), 50) : '<span class="fil-emoji">' + t[0].replace(/<[^>]+>/g, "") + '</span>') + '<span class="sl-txt"><span class="sl-deux">' + t[1] + '</span>' + (der.kind === "vanne" ? '<span class="sl-petit">' + phraseDe(der.data.code) + '</span>' : '<span class="sl-petit">' + quandFil(der.created_at) + '</span>') + '</span></span>';
    else dedans = '<span class="sl-bas"><span class="sl-txt"><b>Silence radio.</b><span class="sl-petit">La première séance ouvre le bal.</span></span></span>';
    carte("buvette", "La buvette", nouv(/^(vanne|reaction)$/), dedans, v ? "#/equipe" : "#/buvette");
    // 2. Le classement
    var m = maPlace(), tops = m.l.filter(function (x) { return x.xp; }).slice(0, 3);
    carte("jaune", "Classement", nouv(/^(tac_semaine|badge)$/), '<span class="sl-bas"><span class="sl-txt"><span class="sl-gros">' + m.titre + '</span><span class="sl-petit">' + m.sous + '</span></span>' +
      '<span class="sl-tetes">' + tops.map(function (x) { return '<span>' + AV.svg(membre(x.user_id).profile.avatar, 38) + x.xp + '</span>'; }).join("") + '</span></span>', "#/classement");
    // 3. Le duel
    if (!S.p6missing && S.duels) {
      var recu = mesDuels(["propose"]).filter(function (x) { return x.b === S.user.id && membre(x.a); })[0], du = duelAMontrer(), nd = nouv(/^duel_/);
      if (recu) carte("bleu", "Duel", nd, '<span class="sl-bas">' + tete(membre(recu.a), 50) + '<span class="sl-txt"><b>' + esc(pseudoDe(recu.a)) + ' veut t\'enrhumer 🤧</b><span class="sl-petit">Tu as ' + resteHeures(recu.expires_at) + ' pour répondre</span></span></span>', "#/equipe");
      else if (du) carte("bleu", du.mien ? "Ton duel" : "Duel du moment", nd, '<span class="sl-bas sl-duel">' + tete(membre(du.a), 50) + '<span class="sl-txt"><span class="sl-gros">' + du.xa + ' – ' + du.xb + '</span><span class="sl-petit">jusqu\'à dimanche</span></span>' + tete(membre(du.b), 50) + '</span>', "#/defis");
      else if (peutLancer() && S.members.length > 1) carte("bleu", "Duel", nd, '<span class="sl-bas"><span class="sl-txt"><span class="sl-gros">Tu enrhumes qui ? 🤧</span><span class="sl-petit">Lance un duel jusqu\'à dimanche</span></span></span>', "#/defis");
    }
    // 4. Le défi d'équipe, 5. la trêve, 6. mon objectif
    var d = S.groupe.defi;
    if (d) carte("", "Défi d'équipe", nouv(/^defi_/), '<span class="sl-bas"><span class="sl-txt"><span class="sl-gros">' + (d.done_at ? "🏆 " + esc(d.title) : modeleDefi(d.key).emoji + " " + totalDefi(d) + " sur " + d.target) + '</span>' + jaugeDefi(d) + '<span class="sl-petit">' + (d.done_at ? "Réussi, bien joué" : esc(d.unite) + ", " + resteJours(d.ends_on).toLowerCase()) + '</span></span></span>', "#/defis");
    P7.cartesBande().forEach(function (c) { carte("", c[0], 0, '<span class="sl-bas"><span class="sl-txt"><span class="sl-gros">' + c[1] + '</span>' + c[2] + '</span></span>', c[3]); });
    cartes = cartes.filter(function (c) { return c.n; }).concat(cartes.filter(function (c) { return !c.n; }));
    return '<div class="defile"><div class="slides">' + cartes.map(function (c) { return c.html; }).join("") + '</div>' +
      (cartes.length > 1 ? '<div class="bande-points" aria-hidden="true">' + cartes.map(function (c, i) { return '<i class="' + (i ? "" : "on") + '"></i>'; }).join("") + '</div>' : "") + '</div>';
  }
  function jaugeDefi(d) {
    var pct = d.done_at ? 100 : Math.min(100, Math.round(100 * totalDefi(d) / d.target));
    return '<span class="jauge xp fine">' + (pct ? '<i style="width:' + Math.max(4, pct) + '%"></i>' : "") + '</span>';
  }
  // Les petits points sous la bande suivent le doigt
  function brancherBande() {
    var b = app.querySelector(".slides"); if (!b) return;
    b.addEventListener("scroll", function () {
      var pas = b.children.length > 1 ? b.children[1].offsetLeft - b.children[0].offsetLeft : 1;
      var k = b.scrollLeft + b.clientWidth >= b.scrollWidth - 4 ? b.children.length - 1 : Math.round(b.scrollLeft / pas);
      app.querySelectorAll(".bande-points i").forEach(function (p, i) { p.className = i === k ? "on" : ""; });
    }, { passive: true });
  }

  // Onglet 3 : Équipe. D'abord ce qui m'attend, puis le podium, le duel, le défi et la buvette.
  function tabEquipe() {
    if (S.p2missing || S.p5missing) return '<h1>Équipe</h1>' + carteEquipe();
    regarderEquipe();
    return '<div class="equipe"><h1>Équipe</h1>' + duelARepondre() + carteVanne() + carteReactions() + podium() + carteDuelCourt() + carteDefiCourt() + P7.ligneTreve() + leFil() + '</div>' + feuilleChambrer();
  }
  function carteVanne() {
    var v = vanneRecue(); if (!v || mesDuels(["propose"]).some(function (d) { return d.b === S.user.id; })) return "";   // une seule chose à faire à la fois
    return '<div class="jour vanne"><div class="vanne-haut">' + tete(membre(v.user_id), 64) + '<div><p class="jour-q">' + esc(pseudoDe(v.user_id)) + ' te chambre</p><span class="bul">' + phraseDe(v.data.code) + '</span></div></div>' +
      '<button class="btn" data-action="chambrer" data-user="' + v.user_id + '">Lui répondre</button></div>';
  }
  // Une réaction à une vieille séance, qui n'est plus dans la buvette : on la montre ici, sinon le chiffre rouge n'aurait pas d'explication
  function carteReactions() {
    var ids = filVisible().map(function (e) { return "reaction:" + e.id; });
    var l = Object.keys(S.neufs).map(function (k) { return S.neufs[k]; }).filter(function (n) { return (n.kind === "reaction" && ids.indexOf(n.cle) < 0) || /^(duel_reponse|duel_arrete|badge)$/.test(n.kind); });
    return l.map(function (n) { return plate(n.kind === "reaction" ? "👀" : n.kind === "badge" ? "🎖️" : "🥊", esc(n.title.replace(/^(👀|🎖️|🥊) /u, "")), esc(n.body), n.kind === "badge" ? "#/xp" : n.kind === "reaction" ? "#/classement" : "#/defis"); }).join("");
  }
  function podium() {
    var m = maPlace(), tops = m.l.filter(function (x) { return x.xp; }).slice(0, 3);
    function marche(k, h) {
      var x = tops[k], p = x && membre(x.user_id);
      return '<div class="marche m' + (k + 1) + '">' + (p ? '<button data-action="goto" data-to="' + (S.p6missing ? "#/classement" : lienProfil(x.user_id)) + '">' + (k ? "" : '<span class="pod-roi" aria-hidden="true">👑</span>') + tete(p, k === 0 ? 62 : 50) + '<b>' + esc(p.profile.pseudo) + '</b><span class="muted">' + x.xp + ' XP</span></button>' : '<span class="pod-vide">À prendre</span>') +
        '<div style="height:' + h + 'px">' + (k + 1) + '</div></div>';
    }
    return '<div class="bloc-plat"><div class="podium">' + marche(1, 52) + marche(0, 76) + marche(2, 36) + '</div>' +
      '<button class="pod-bas" data-action="goto" data-to="#/classement"><span><b>' + m.titre + '</b><span class="muted">' + m.sous + '</span></span><span class="fleche" aria-hidden="true">›</span></button></div>';
  }
  function carteDuelCourt() {
    if (S.p6missing || !S.duels) return "";
    var du = duelAMontrer();
    if (!du) return peutLancer() && S.members.length > 1 ? plate("🤧", "Tu enrhumes qui ?", "Lance un duel jusqu'à dimanche", "#/defis") : mesDuels(["propose"]).some(function (d) { return d.a === S.user.id; }) ? plate("🥊", "Duel lancé", "On attend sa réponse", "#/defis") : "";
    return '<button class="duel-court" data-action="goto" data-to="#/defis"><span>' + tete(membre(du.a), 54) + '<b>' + (du.mien ? "Toi" : esc(pseudoDe(du.a))) + '</b></span><span class="dc-score"><b>' + du.xa + ' – ' + du.xb + '</b>' + (du.n > 1 ? du.n + " duels en cours" : "Duel, jusqu'à dimanche") + '</span><span>' + tete(membre(du.b), 54) + '<b>' + esc(pseudoDe(du.b)) + '</b></span></button>';
  }
  function carteDefiCourt() {
    var d = S.groupe.defi;
    if (!d) return S.role === "coach" ? plate("📣", "Lancer un défi d'équipe", "Aucun en ce moment", "#/defis") : "";
    return '<button class="plate" data-action="goto" data-to="#/defis"><span class="e" aria-hidden="true">' + (d.done_at ? "🏆" : modeleDefi(d.key).emoji) + '</span><span class="lg-txt"><b>' + (d.done_at ? "Défi réussi : " : "Défi : ") + esc(d.title) + '</b><span class="muted">' + totalDefi(d) + " sur " + d.target + " " + esc(d.unite) + (d.done_at ? "" : ", " + resteJours(d.ends_on).toLowerCase()) + '</span>' + jaugeDefi(d) + '</span><span class="fleche" aria-hidden="true">›</span></button>';
  }

  // La feuille qui monte du bas : choisir une vanne. draft.chambrer = { uid, id } ; id = la ligne de la buvette, vide = vanne directe
  function feuilleChambrer() {
    var c = S.draft.chambrer, m = c && membre(c.uid); if (!m) return "";
    return '<div class="voile" data-action="fermerChambrer"><div class="feuille" role="dialog" aria-modal="true" aria-label="Chambrer ' + esc(m.profile.pseudo) + '" data-action="rien"><h2>' + tete(m, 50) + '<span>Chambrer ' + esc(m.profile.pseudo) + '</span></h2>' +
      GR.REACTIONS.filter(function (r) { return r.famille === "phrase"; }).map(function (r) {
        var on = c.id && S.reacts.some(function (x) { return x.event_id === c.id && x.user_id === S.user.id && x.code === r.code; });
        return '<button class="' + (on ? "on" : "") + '" data-action="' + (c.id ? "reagir" : "envoyerVanne") + '" data-fam="phrase" data-id="' + (c.id || "") + '" data-user="' + c.uid + '" data-code="' + r.code + '"><span aria-hidden="true">' + r.emoji + '</span>' + esc(r.texte) + '</button>';
      }).join("") + '<button class="lien" data-action="fermerChambrer">Laisser tomber</button></div></div>';
  }

  // La liste de l'équipe (tant que le palier 5 n'est pas installé dans la base)
  function carteEquipe() {
    return '<div class="card"><h3>Le vestiaire</h3><ul class="noms">' + S.members.map(function (m) {
      return '<li>' + AV.svg(m.profile.avatar, 28) + '<span>' + nom(m.profile) + roleTag(m) + levelChip(m.user_id) + '</span></li>';
    }).join("") + '</ul></div>' +
      '<div class="card locked"><span class="tag">Bientôt</span><h3 style="margin-top:8px">La buvette</h3><p class="muted" style="margin:0">Elle ouvre dès que ton coach a fini la mise à jour.</p></div>';
  }

  /* ---------- Palier 5 : la vie de groupe ---------- */
  function membre(uid) { return S.members.filter(function (m) { return m.user_id === uid; })[0] || null; }
  function pluriel(n, mot) { return n + " " + mot + (n > 1 ? "s" : ""); }

  // La couronne du Charbonneur de la semaine passée, à côté du surnom
  function couronne(uid) {
    return S.groupe && S.groupe.tac_semaine === uid ? ' <span class="couronne" role="img" aria-label="Charbonneur de la semaine" title="Charbonneur de la semaine">👑</span>' : "";
  }

  // --- Le classement ---
  // « En vrac » est visible par toute l'équipe, jamais la raison (palier 6)
  function enVrac(uid) { return isVrac(uid) || !!(S.duels && S.duels.vrac.indexOf(uid) >= 0); }
  function tagVrac(uid) { return enVrac(uid) ? ' <span class="tag blanc vrac">En vrac</span>' : ""; }
  // Une tête avec son badge de la semaine en bas à droite, et « en vrac » en bas à gauche
  function tete(m, taille) {
    var b = S.duels && S.duels.badges[m.user_id], q = Math.round(taille * 0.5);
    return '<span class="tete" style="width:' + taille + 'px;height:' + taille + 'px">' + AV.svg(m.profile.avatar, taille) + (b ? BA.svg(b, q) : "") + (enVrac(m.user_id) ? BA.statut(q) : "") + '</span>';
  }
  function lienProfil(uid) { return uid === S.user.id ? "#/xp" : "#/joueur/" + uid; }
  function ligneClassement(x, complet) {
    var m = membre(x.user_id); if (!m) return "";
    var b = S.duels && BA.badge(S.duels.badges[x.user_id]), vrac = enVrac(x.user_id);
    var dedans = '<span class="rang r' + (x.xp ? x.rang : "0") + '">' + x.rang + '</span>' + tete(m, 42) +
      '<span class="cl-nom"><b>' + esc(m.profile.pseudo) + '</b>' + (complet && m.profile.first_name ? ' <span class="prenom">' + esc(m.profile.first_name) + '</span>' : "") + couronne(x.user_id) + (complet ? roleTag(m) : "") +
      '<span class="muted">' + (vrac ? "En vrac, on l'attend" : x.xp || x.seances ? pluriel(x.seances, "séance") : "S'échauffe encore") + (complet && b && !vrac ? " · " + b.nom : "") + '</span></span><b class="cl-xp">' + x.xp + ' XP</b>';
    return '<li class="' + (x.user_id === S.user.id ? "moi" : "") + '">' +
      (S.p6missing ? dedans : '<button class="cl-ligne" data-action="goto" data-to="' + lienProfil(x.user_id) + '">' + dedans + '</button>') + '</li>';
  }
  // Tout le monde, dans l'ordre. Ceux à 0 XP sont ex aequo, en bas.
  function classes() {
    var l = S.groupe.classement.filter(function (x) { return membre(x.user_id); });
    var devant = l.filter(function (x) { return x.xp > 0; }).length;
    l.forEach(function (x) { if (!x.xp) x.rang = devant + 1; });
    return l;
  }

  function screenClassement() {
    var roi = membre(S.groupe.tac_semaine);
    return '<button class="lien retour" data-action="goto" data-to="#/equipe">← Retour</button><h1>Classement de la semaine</h1>' +
      (roi ? '<div class="card jaune"><span class="tag blanc tag-roi">👑 Charbonneur de la semaine</span><div class="roi">' + tete(roi, 64) + '<div><h2>' + esc(roi.profile.pseudo) + '</h2>' +
        '<p style="margin:0">Meilleur total de la semaine dernière.</p></div></div></div>' : "") +
      '<div class="card"><h3>Depuis lundi</h3><ol class="classement">' + classes().map(function (x) { return ligneClassement(x, true); }).join("") + '</ol></div>' +
      '<p class="muted">' + (S.p6missing ? "" : "Touche un joueur pour voir son profil. ") + 'On compte les XP depuis lundi, et tout repart à zéro le lundi suivant. À égalité : celui qui a fait le plus de séances, puis le premier arrivé.</p>';
  }

  /* ---------- Palier 6 : l'écran XP, les badges et les profils ---------- */
  function barreNiveau(li) { return '<div class="jauge xp"><i style="width:' + Math.max(3, Math.round(100 * li.into / li.need)) + '%"></i></div>'; }

  // Une petite phrase qui change, selon le classement
  function phraseXp() {
    if (isVrac()) return "Prends ton temps. Tes XP ne bougent pas.";
    if (S.p5missing || !S.groupe) return "";
    var l = classes(), i = l.map(function (x) { return x.user_id; }).indexOf(S.user.id), moi = l[i], ph = [];
    if (!moi || !moi.xp) return "Une séance et tu entres dans la course de la semaine.";
    var nomDe = function (x) { return membre(x.user_id).profile.pseudo; };
    if (i > 0) ph.push("Plus que " + (l[i - 1].xp - moi.xp + 1) + " XP pour passer devant " + nomDe(l[i - 1]) + " cette semaine.");
    if (i === 0) ph.push("Personne devant toi cette semaine. Profite, ça ne dure jamais.");
    if (l[i + 1] && l[i + 1].xp) ph.push(nomDe(l[i + 1]) + " est juste derrière toi. " + (moi.xp - l[i + 1].xp) + " XP d'avance, c'est tout.");
    return ph[Math.floor(Date.now() / 60000) % ph.length];
  }

  // Mes derniers gains : séances et bonus mélangés, le plus récent d'abord
  function mesGains() {
    return S.acts.map(function (a) { return { xp: a.xp, quoi: a.title, quand: a.done_at, emoji: SE.PILIERS[a.pillar].emoji }; })
      .concat(S.bonus.map(function (b) { return { xp: b.xp, quoi: b.title, quand: b.created_at, emoji: "🤧" }; }))
      .filter(function (g) { return g.xp > 0; })
      .sort(function (a, b) { return new Date(b.quand) - new Date(a.quand); });
  }

  function screenXp() {
    var li = levelInfo(myXp()), gains = mesGains(), moi = membre(S.user.id), compte = {};
    S.mesBadges.forEach(function (b) { compte[b.badge] = (compte[b.badge] || 0) + 1; });
    var actuel = S.mesBadges[0] && BA.badge(S.mesBadges[0].badge), n = Object.keys(compte).length;
    var choisi = S.draft.badge && BA.badge(S.draft.badge);
    return '<button class="lien retour" data-action="back" data-to="#/vestiaire">← Retour</button>' +
      '<div class="card jaune xp-haut">' + (moi ? tete(moi, 92) : "") + '<div class="xp-haut-txt"><span class="tag blanc">Niveau ' + li.level + '</span><h1>' + esc(titre(li.level)) + '</h1><p style="margin:0"><b>' + li.xp + ' XP</b> au total</p></div></div>' +
      '<div class="card"><h3>Plus que ' + (li.need - li.into) + ' XP pour le niveau ' + (li.level + 1) + '</h3>' + barreNiveau(li).replace('jauge xp', 'jauge xp grosse') +
      '<p class="muted" style="margin:6px 0 0">' + li.into + ' / ' + li.need + ' XP · ensuite : ' + esc(titre(li.level + 1)) + '</p>' +
      (phraseXp() ? '<p style="margin:10px 0 0"><b>' + esc(phraseXp()) + '</b></p>' : "") + '</div>' +
      (actuel ? '<div class="card badge-semaine">' + BA.svg(actuel.code, 104) + '<div><span class="tag ' + (actuel.famille === "jaune" ? "" : actuel.famille) + '">Ton badge</span><h2>' + esc(actuel.nom) + '</h2><p style="margin:0"><b>' + esc(actuel.txt) + '</b></p></div></div>'
        : '<div class="card"><h3>Ton premier badge arrive lundi</h3><p style="margin:0">Il dépend de ta semaine. À toi de choisir lequel.</p></div>') +
      '<div class="card"><h3>Tes derniers gains</h3>' + (gains.length ? '<ul class="gains">' + gains.slice(0, 8).map(function (g) {
        return '<li><span aria-hidden="true">' + g.emoji + '</span><span class="g-txt"><b>' + esc(g.quoi) + '</b><span class="muted">' + esc(quandFil(g.quand)) + '</span></span><b class="g-xp">+' + g.xp + '</b></li>';
      }).join("") + '</ul>' + (S.acts.length ? '<button class="lien voir" data-action="goto" data-to="#/moi/historique">Toutes mes séances</button>' : "")
        : '<p style="margin:0"><b>Rien pour l\'instant.</b> La première séance rapporte tout de suite.</p>') + '</div>' +
      '<div class="card"><h3>Ma collection <span class="muted">· ' + n + ' / ' + BA.LISTE.length + '</span></h3><p class="muted" style="margin:0 0 10px">Un badge chaque lundi. Touche-en un pour savoir comment l\'avoir.</p>' +
      '<div class="collection">' + BA.LISTE.map(function (b) {
        return '<button class="' + (compte[b.code] ? "" : "a-gagner") + (choisi === b ? " on" : "") + '" aria-label="' + esc(b.nom) + (compte[b.code] ? ", reçu " + compte[b.code] + " fois" : ", pas encore reçu") + '" data-action="voirBadge" data-code="' + b.code + '">' + BA.svg(b.code, 58) + (compte[b.code] > 1 ? '<span class="fois">×' + compte[b.code] + '</span>' : "") + '</button>' +
          (choisi === b ? '<div class="badge-detail"><b class="bd-nom">' + esc(b.nom) + '</b><span>' + esc(b.pour) + '</span>' + (compte[b.code] ? '<span class="muted">« ' + esc(b.txt) + ' »</span>' : '<span class="muted">Pas encore dans ta collection.</span>') + '</div>' : "");
      }).join("") + '</div></div>' +
      P7.badgesTreve() +
      (S.mesBadges.length > 1 ? '<div class="card"><h3>Semaine par semaine</h3><ul class="gains">' + S.mesBadges.slice(0, 10).map(function (w) {
        var b = BA.badge(w.badge); if (!b) return "";
        return '<li>' + BA.svg(b.code, 38) + '<span class="g-txt"><b>' + esc(b.nom) + '</b><span class="muted">Semaine du ' + new Date(w.monday + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) + '</span></span></li>';
      }).join("") + '</ul></div>' : "");
  }

  // Les badges d'une semaine : qui a eu quoi (version 6.3). Les grosses semaines d'abord.
  function screenBadges(lundi) {
    var retour = '<button class="lien retour" data-action="back" data-to="#/vestiaire">← Retour</button>';
    var d = new Date(lundi + "T12:00:00");
    if (isNaN(d)) return retour + '<h1>Semaine introuvable</h1>';
    var recus = S.badgesSemaine[lundi], fin = addDays(d, 6), jour = { day: "numeric", month: "long" };
    var haut = retour + '<div><h1 style="margin:0">Les badges de la semaine</h1><p class="muted" style="margin:4px 0 0">Du ' + d.toLocaleDateString("fr-FR", jour) + ' au ' + fin.toLocaleDateString("fr-FR", jour) + '</p></div>';
    if (!recus) {
      sb.rpc("team_badges", { p_team: S.team.id, p_monday: lundi }).then(function (res) {
        if (res.error) { toast(errMsg(res.error), true); return; }
        S.badgesSemaine[lundi] = res.data;
        if (location.hash === "#/badges/" + lundi) surPlace();
      });
      return haut + '<div class="card"><p class="muted" style="margin:0">Ça charge…</p></div>';
    }
    var ordre = BA.LISTE.map(function (b) { return b.code; });
    var l = recus.filter(function (x) {
      var b = BA.badge(x.badge);
      return b && membre(x.user_id) && !(enVrac(x.user_id) && b.famille === "orange");       // pas de chambrage pour quelqu'un en vrac
    }).sort(function (a, b) { return ordre.indexOf(a.badge) - ordre.indexOf(b.badge); });
    return haut + (l.length ? '<div class="badges-semaine">' + l.map(function (x) {
      var b = BA.badge(x.badge), m = membre(x.user_id);
      return '<button class="card bs-ligne' + (x.user_id === S.user.id ? " moi" : "") + '" data-action="goto" data-to="' + lienProfil(x.user_id) + '">' + BA.svg(b.code, 72) +
        '<span class="bs-txt"><span class="bs-qui">' + AV.svg(m.profile.avatar, 26) + '<b>' + esc(m.profile.pseudo) + '</b></span><b class="bs-nom">' + esc(b.nom) + '</b><span>' + esc(b.txt) + '</span><span class="muted">' + esc(b.pour) + '</span></span></button>';
    }).join("") + '</div>' : '<div class="card"><p style="margin:0"><b>Aucun badge cette semaine-là.</b></p></div>');
  }

  // Le profil d'un coéquipier : XP, niveau, badges, duels. Jamais la forme ni le ressenti.
  function screenJoueur(uid) {
    var m = membre(uid), retour = '<button class="lien retour" data-action="back" data-to="#/classement">← Retour</button>';
    if (!m) return retour + '<h1>Joueur introuvable</h1><p>Il a peut-être quitté l\'équipe.</p>';
    var p = S.profils[uid], li = levelInfo(S.levels[uid] ? S.levels[uid].xp : 0), actuel = BA.badge(S.duels.badges[uid]);
    var c = S.p5missing ? null : classes().filter(function (x) { return x.user_id === uid; })[0];
    if (!p) sb.rpc("team_profile", { p_team: S.team.id, p_user: uid }).then(function (res) {
      if (res.error) { toast(errMsg(res.error), true); return; }
      S.profils[uid] = res.data;
      if (location.hash === "#/joueur/" + uid) surPlace();
    });
    var recus = p ? BA.LISTE.filter(function (b) { return p.badges[b.code]; }) : [];
    return retour + '<div class="card jaune xp-haut">' + tete(m, 92) + '<div class="xp-haut-txt"><h1>' + esc(m.profile.pseudo) + couronne(uid) + '</h1>' + (m.profile.first_name ? '<p class="prenom" style="margin:0 0 4px">' + esc(m.profile.first_name) + roleTag(m) + '</p>' : "") + tagVrac(uid) + '</div></div>' +
      '<div class="card"><div class="niveau-ligne"><div class="niveau-rond">' + li.level + '</div><div style="flex:1;min-width:0"><b class="niveau-titre">' + esc(titre(li.level)) + '</b>' + barreNiveau(li) + '<p class="muted" style="margin:4px 0 0">' + li.xp + ' XP au total</p></div></div>' +
      (c ? '<p style="margin:10px 0 0"><b>Cette semaine :</b> ' + c.xp + ' XP · ' + pluriel(c.seances, "séance") + '</p>' : "") + '</div>' +
      // Pas de chambrage pour quelqu'un en vrac
      (actuel && !(enVrac(uid) && actuel.famille === "orange") ? '<div class="card badge-semaine">' + BA.svg(actuel.code, 92) + '<div><span class="tag ' + (actuel.famille === "jaune" ? "" : actuel.famille) + '">Son badge</span><h2>' + esc(actuel.nom) + '</h2><p style="margin:0"><b>' + esc(actuel.txt) + '</b></p></div></div>' : "") +
      '<div class="card"><h3>Ses badges</h3>' + (!p ? '<p class="muted" style="margin:0">Ça charge…</p>' : recus.length ? '<div class="recus">' + recus.map(function (b) {
        return '<div>' + BA.svg(b.code, 58) + '<b>' + esc(b.nom) + '</b>' + (p.badges[b.code] > 1 ? '<span class="muted">×' + p.badges[b.code] + '</span>' : "") + '</div>';
      }).join("") + '</div>' : '<p style="margin:0">Pas encore. Le premier tombe un lundi.</p>') + '</div>' +
      (p && p.duels ? '<div class="card"><h3>Ses duels</h3><p style="margin:0"><b>' + pluriel(p.victoires, "victoire") + '</b> sur ' + pluriel(p.duels, "duel") + '</p></div>' : "") +
      (uid === S.user.id ? "" : peutLancer() && !dejaDefie(uid) ? '<button class="btn" data-action="lancerDuel" data-user="' + uid + '">🤧 Le défier en duel</button>' : "") +
      (uid === S.user.id || enVrac(uid) || S.p5missing ? "" : dejaChambre(uid) ? '<p class="muted center" style="margin:0">Déjà chambré aujourd\'hui. Demain, tu remets ça.</p>' : '<button class="btn secondaire" data-action="chambrer" data-user="' + uid + '">Chambrer</button>') +
      (S.role === "coach" && !forme() ? '<button class="btn secondaire petit" data-action="goto" data-to="#/coach/joueur/' + uid + '">Ouvrir sa fiche coach</button>' : "") + feuilleChambrer();
  }

  /* ---------- Palier 6 : les duels « Je t'enrhume » ---------- */
  function mesDuels(statuts) {
    return !S.duels ? [] : S.duels.duels.filter(function (d) { return statuts.indexOf(d.status) >= 0 && (d.a === S.user.id || d.b === S.user.id); });
  }
  function duelLance() { return mesDuels(["propose", "en_cours", "fini"]).filter(function (d) { return d.a === S.user.id && d.monday === dateKey(weekStart()); })[0]; }
  function peutLancer() { return !S.p6missing && S.duels && !isVrac() && weekday(new Date()) !== 7 && !duelLance(); }
  // Pourquoi on ne peut pas défier ce joueur (vide = on peut)
  function dejaDefie(uid) {
    if (enVrac(uid)) return "En vrac, pas de duel";
    if (mesDuels(["propose", "en_cours", "fini"]).some(function (d) { return d.a === uid && d.monday === dateKey(weekStart()); })) return "Vous avez déjà un duel";
    return S.duels.pris.indexOf(uid) >= 0 ? "Déjà défié cette semaine" : "";
  }
  function pseudoDe(uid) { var m = membre(uid); return m ? m.profile.pseudo : "Un ancien"; }
  function resteHeures(iso) { var h = Math.ceil((new Date(iso) - Date.now()) / 3600000); return h <= 1 ? "moins d'une heure" : h + " h"; }

  // Un duel reçu, en attente de ma réponse : tout en haut de l'accueil et des Défis
  function duelARepondre() {
    if (S.p6missing) return "";
    return mesDuels(["propose"]).filter(function (d) { return d.b === S.user.id && membre(d.a); }).map(function (d) {
      return '<div class="card bleu-clair duel-recu"><div class="roi">' + tete(membre(d.a), 60) + '<div><h2 style="margin:0">' + esc(pseudoDe(d.a)) + ' veut t\'enrhumer 🤧</h2></div></div>' +
        '<p style="margin:10px 0">Le plus d\'XP d\'ici dimanche soir gagne. Il te reste <b>' + resteHeures(d.expires_at) + '</b> pour répondre.</p>' +
        '<div class="row">' + (isVrac() ? "" : '<button class="btn petit" data-action="repondreDuel" data-id="' + d.id + '" data-ok="1">J\'accepte</button>') +
        '<button class="btn petit secondaire" data-action="repondreDuel" data-id="' + d.id + '" data-ok="">Non merci</button></div></div>';
    }).join("");
  }
  function duelsActifs() { return S.duels.duels.filter(function (d) { return d.status === "en_cours" && membre(d.a) && membre(d.b); }); }

  // Sur l'accueil : une ligne pour suivre les duels en cours
  function carteDuel(d) {
    var ma = membre(d.a), mb = membre(d.b), fini = d.status === "fini", moi = d.a === S.user.id || d.b === S.user.id;
    if (!ma || !mb) return "";
    var tot = d.xp_a + d.xp_b, pct = tot ? Math.min(92, Math.max(8, Math.round(100 * d.xp_a / tot))) : 50;
    var fermeture = !fini && d.monday !== dateKey(weekStart());       // dimanche est passé, résultat lundi à 8 h
    function cote(m, uid) {
      return '<button class="duel-cote' + (fini && d.winner === uid ? " gagnant" : "") + '" data-action="goto" data-to="' + lienProfil(uid) + '">' + tete(m, 58) + '<b>' + esc(m.profile.pseudo) + '</b></button>';
    }
    return '<div class="card duel' + (moi ? " a-moi" : "") + '"><div class="duel-vs">' + cote(ma, d.a) +
      '<div class="duel-score"><b>' + d.xp_a + ' – ' + d.xp_b + '</b><span class="muted">XP</span></div>' + cote(mb, d.b) + '</div>' +
      '<div class="duel-barre" role="img" aria-label="' + d.xp_a + ' à ' + d.xp_b + '"><i style="width:' + pct + '%"></i></div>' +
      '<p class="center" style="margin:8px 0 0"><b>' + (fini ? (d.winner ? "🏆 " + esc(pseudoDe(d.winner)) + " gagne, +25 XP" : "🤝 Match nul")
        : fermeture ? "Terminé. Résultat lundi à 8 h." : tot === 0 ? "Personne n'a encore dégainé." : d.xp_a === d.xp_b ? "Égalité. Ça va se jouer au mental." : esc(pseudoDe(d.xp_a > d.xp_b ? d.a : d.b)) + " mène.") + '</b></p>' + '</div>';
  }

  // Dans l'onglet Défis
  function blocDuels() {
    var actifs = duelsActifs(), finis = S.duels.duels.filter(function (d) { return d.status === "fini"; });
    var attente = mesDuels(["propose"]).filter(function (d) { return d.a === S.user.id; })[0], lance = duelLance();
    return '<div style="margin-top:8px"><h2 style="margin:0">Je t\'enrhume 🤧</h2><p class="muted" style="margin:2px 0 0">Un duel jusqu\'à dimanche soir. Le plus d\'XP gagne, +25 XP pour le vainqueur.</p></div>' +
      (attente ? '<div class="card"><p style="margin:0"><b>En attente de ' + esc(pseudoDe(attente.b)) + '.</b> Encore ' + resteHeures(attente.expires_at) + ' pour répondre.</p><button class="lien voir" data-action="retirerDuel" data-id="' + attente.id + '">Retirer l\'invitation</button></div>' : "") +
      actifs.map(carteDuel).join("") +
      (peutLancer() ? '<button class="btn" data-action="choisirDuel">Lancer un duel</button>'
        : '<p class="muted center" style="margin:0">' + (isVrac() ? "Les duels t'attendront." : lance ? "Tu as lancé ton duel de la semaine. Le prochain, c'est lundi." : "Les duels se lancent du lundi au samedi.") + '</p>') +
      (finis.length ? '<h3 style="margin:8px 0 -6px">Derniers résultats</h3>' + finis.map(carteDuel).join("") : "");
  }
  function screenChoisirDuel() {
    var l = S.p5missing ? S.members.map(function (m) { return { user_id: m.user_id, xp: 0, seances: 0 }; }) : classes();
    return '<button class="lien retour" data-action="duelRetour">← Retour</button><h1>Tu enrhumes qui ?</h1>' +
      '<p style="margin:-8px 0 0">Il a 48 h pour accepter. Le compteur part à zéro à ce moment-là.</p>' +
      '<div class="choix">' + l.filter(function (x) { return x.user_id !== S.user.id; }).map(function (x) {
        var m = membre(x.user_id), non = dejaDefie(x.user_id), lv = S.levels[x.user_id];
        return '<button class="adversaire" ' + (non ? "disabled" : "") + ' data-action="lancerDuel" data-user="' + x.user_id + '">' + tete(m, 46) + '<span>' + nom(m.profile) + '<span class="muted">' + (non || (lv ? "Niveau " + lv.level + " · " : "") + x.xp + " XP cette semaine") + '</span></span></button>';
      }).join("") + '</div>';
  }

  /* ---------- Version 6.1 : la présence aux entraînements et matchs ----------
     Les rendez-vous viennent tout seuls du calendrier (fonction tac_rdv dans la base).
     Le compte ne montre que les joueurs : les coachs répondent, mais sur une ligne à part. */
  var REPONSES = [
    { code: "oui",    emoji: "✅", bouton: "Je viens",             groupe: "Présents" },
    { code: "blesse", emoji: "🩹", bouton: "Blessé, mais là", groupe: "Blessés qui viennent" },
    { code: "non",    emoji: "❌", bouton: "Je ne viens pas",      groupe: "Absents" }
  ];
  function jourDe(day) { return new Date(day + "T12:00:00"); }
  function majuscule(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
  function heureTxt(h) { return h ? Number(h.slice(0, 2)) + " h" + (h.slice(3) === "00" ? "" : " " + h.slice(3)) : ""; }
  function rdvNom(r) { return r.kind === "match" ? "Match" : "Entraînement"; }
  function rdvJour(day) {
    return day === todayKey() ? "Aujourd'hui" : day === dateKey(addDays(new Date(), 1)) ? "Demain" : majuscule(jourLong(day));
  }
  function rdvQuand(r) { return rdvJour(r.day) + (r.heure ? " · " + heureTxt(r.heure) : ""); }
  function rdvOuvert(r) { return !r.annule && new Date(r.debut).getTime() > Date.now(); }
  // Le prochain rendez-vous. Une fois commencé, il reste affiché 2 heures.
  function prochainRdv() {
    return S.presence.rdvs.filter(function (r) { return !r.annule && new Date(r.debut).getTime() + (r.heure ? 7200000 : 0) > Date.now(); })[0] || null;
  }
  function joueurs() { return S.members.filter(function (m) { return m.role === "player"; }); }
  function lesCoachs() { return S.members.filter(function (m) { return m.role === "coach"; }); }
  // Les joueurs qui ont donné cette réponse ("" = pas de réponse)
  function quiA(r, code) { return joueurs().filter(function (m) { return (r.gens[m.user_id] || "") === code; }); }
  // « 9 présents · 2 blessés qui viennent · 1 absent · 1 sans réponse »
  function compteTxt(r) {
    var o = quiA(r, "oui").length, b = quiA(r, "blesse").length, n = quiA(r, "non").length, s = quiA(r, "").length;
    return [pluriel(o, "présent"), b ? pluriel(b, "blessé") + (b > 1 ? " qui viennent" : " qui vient") : "", n ? pluriel(n, "absent") : "", s ? s + " sans réponse" : ""]
      .filter(Boolean).map(function (t) { return t.replace(/ /g, "\u00a0"); }).join("\u00a0· ");   // on ne coupe jamais « 2 blessés » en deux
  }
  function boutonsPresence(r) {
    var ma = r.gens[S.user.id];
    return '<div class="pres-boutons">' + REPONSES.map(function (x) {
      return '<button class="' + x.code + (ma === x.code ? " on" : "") + '" aria-pressed="' + (ma === x.code) + '" data-action="repondrePresence" data-day="' + r.day + '" data-v="' + x.code + '"><span aria-hidden="true">' + x.emoji + '</span>' + x.bouton + '</button>';
    }).join("") + '</div>' + (S.draft.proposeVrac === r.day ? propositionVrac() : "");
  }
  function propositionVrac() {
    return '<div class="pres-vrac"><p style="margin:0 0 8px"><b>Tu veux aussi passer « en vrac » ?</b> Tes séances se mettent en pause, sans perdre de points.</p>' +
      '<div class="row"><button class="btn petit bleu" data-action="vracAsk">Oui</button><button class="btn petit secondaire" data-action="passerVrac">Non merci</button></div></div>';
  }
  function lignePresence(r) {
    return '<button class="pres-compte" data-action="goto" data-to="#/presence/' + r.day + '"><b>' + compteTxt(r) + '</b><span class="fleche" aria-hidden="true">›</span></button>';
  }
  // Les prochains rendez-vous : répondre à tout d'un coup
  function screenPresence() {
    var l = S.presence.rdvs.filter(function (r) { return r.annule || rdvOuvert(r); });
    return '<button class="lien retour" data-action="goto" data-to="#/vestiaire">← Retour</button><h1>Tu viens ?</h1>' +
      '<p style="margin:-8px 0 0">Tu peux changer d\'avis jusqu\'au début. Même blessé, viens.</p>' +
      (l.length ? l.map(function (r) {
        return r.annule ? '<div class="card locked"><b>' + rdvNom(r) + ' annulé</b><br><span class="muted">' + esc(rdvJour(r.day)) + '</span></div>'
          : '<div class="card presence"><h3>' + rdvNom(r) + '</h3><p class="pres-quand">' + esc(rdvQuand(r)) + '</p>' + boutonsPresence(r) + lignePresence(r) + '</div>';
      }).join("") : '<div class="card"><p style="margin:0"><b>Rien de prévu.</b> Le calendrier est vide.</p></div>');
  }
  // Un rendez-vous : qui vient, nom par nom. Une fois commencé, le coach peut corriger.
  function screenRdvDetail(day) {
    var retour = '<button class="lien retour" data-action="back" data-to="#/presence">← Retour</button>';
    var passe = S.presence.coach && S.presence.coach.passes.filter(function (x) { return x.day === day; })[0];
    if (passe) return retour + corrigerRdv(passe);
    var r = S.presence.rdvs.filter(function (x) { return x.day === day; })[0];
    if (!r || r.annule) return retour + '<h1>' + (r ? rdvNom(r) + " annulé" : "Rendez-vous introuvable") + '</h1><p>' + esc(rdvJour(day)) + '</p>';
    function gens(l) { return '<ul class="pres-gens">' + l.map(function (m) { return '<li>' + tete(m, 38) + '<span>' + nom(m.profile) + '</span></li>'; }).join("") + '</ul>'; }
    var groupes = REPONSES.concat([{ code: "", emoji: "⏳", groupe: "Sans réponse" }]);
    return retour + '<h1>' + rdvNom(r) + '</h1><p class="pres-quand" style="margin-top:-10px">' + esc(rdvQuand(r)) + '</p>' +
      groupes.map(function (g) {
        var l = quiA(r, g.code);
        return l.length || g.code === "oui" ? '<div class="card"><h3>' + g.emoji + ' ' + g.groupe + ' (' + l.length + ')</h3>' + (l.length ? gens(l) : '<p class="muted" style="margin:0">Personne pour l\'instant.</p>') + '</div>' : "";
      }).join("") +
      '<div class="card bleu-clair"><h3>Coachs</h3><ul class="pres-gens">' + lesCoachs().map(function (m) {
        var x = REPONSES.filter(function (y) { return y.code === r.gens[m.user_id]; })[0];
        return '<li>' + tete(m, 38) + '<span>' + nom(m.profile) + '<span class="muted"> · ' + (!x ? "pas répondu" : x.code === "oui" ? "vient" : x.code === "blesse" ? "vient, blessé" : "ne vient pas") + '</span></span></li>';
      }).join("") + '</ul><p class="muted" style="margin:8px 0 0">Pas comptés avec les joueurs.</p></div>';
  }

  // --- Espace coach ---
  function etaitLa(g) { return !!g && (g.venu === null || g.venu === undefined ? g.rep === "oui" || g.rep === "blesse" : g.venu); }
  function corrigerRdv(r) {
    var la = joueurs().filter(function (m) { return etaitLa(r.gens[m.user_id]); }).length;
    return '<h1>Qui était là ?</h1><p style="margin:-8px 0 0"><b>' + rdvNom(r) + ' · ' + esc(rdvJour(r.day)) + '</b><br>' + la + ' sur ' + joueurs().length + '. Corrige seulement ce qui est faux.</p>' +
      '<div class="card"><ul class="pres-gens">' + joueurs().map(function (m) {
        var g = r.gens[m.user_id], ici = etaitLa(g), x = REPONSES.filter(function (y) { return g && y.code === g.rep; })[0];
        return '<li>' + tete(m, 38) + '<span>' + nom(m.profile) + '<span class="muted dit">' + (x ? "Avait dit : " + x.bouton.toLowerCase() : "N'avait pas répondu") + '</span></span>' +
          '<button class="venu' + (ici ? " on" : "") + '" aria-pressed="' + ici + '" data-action="marquerVenu" data-user="' + m.user_id + '" data-day="' + r.day + '" data-v="' + (ici ? "" : "1") + '">' + (ici ? "Là" : "Pas là") + '</button></li>';
      }).join("") + '</ul></div><button class="lien" data-action="annulerRdv" data-day="' + r.day + '" data-v="1">Ça n\'a pas eu lieu</button>';
  }
  function tauxTxt(n, sur) { return sur ? Math.round(100 * n / sur) + " %" : "–"; }
  function fichePresence(uid) {
    var t = S.presence && S.presence.coach && S.presence.coach.taux[uid];
    if (!t) return "";
    return '<div class="card"><h3>Présence</h3>' + (t.saison_sur ? '<p style="margin:0"><b>' + tauxTxt(t.mois, t.mois_sur) + '</b> ce mois (' + t.mois + '/' + t.mois_sur + ') · <b>' + tauxTxt(t.saison, t.saison_sur) + '</b> cette saison (' + t.saison + '/' + t.saison_sur + ')</p>' : '<p class="muted" style="margin:0">Pas encore de rendez-vous passé.</p>') + '</div>';
  }
  // retour = true : on revient à l'écran d'avant (écrans ouverts depuis plusieurs endroits)
  function enteteCoach(titre, vers, retour) {
    return '<header class="topbar">' + logoTac("mini") + '<div class="team">' + titre + '</div><button class="btn-coach" data-action="' + (retour ? "back" : "goto") + '" data-to="' + vers + '">Retour</button></header>';
  }
  function screenPresenceCoach() {
    var r = prochainRdv(), c = S.presence.coach, att = r ? quiA(r, "") : [];
    var tri = joueurs().slice().sort(function (a, b) {
      var x = c.taux[a.user_id] || {}, y = c.taux[b.user_id] || {};
      return (x.saison_sur ? x.saison / x.saison_sur : 2) - (y.saison_sur ? y.saison / y.saison_sur : 2) || a.profile.pseudo.localeCompare(b.profile.pseudo);
    });
    return enteteCoach("Présences", "#/coach") + '<div class="screen"><h1>Présences</h1>' +
      (r ? '<div class="card jaune"><h3>' + rdvNom(r) + '</h3><p class="pres-quand">' + esc(rdvQuand(r)) + '</p>' + lignePresence(r) +
        (att.length ? '<p style="margin:12px 0 0"><b>N\'ont pas répondu :</b> ' + att.map(function (m) { return esc(m.profile.pseudo); }).join(", ") + '</p>' : joueurs().length ? '<p style="margin:12px 0 0"><b>Tout le monde a répondu.</b></p>' : "") + '</div>'
        : '<div class="card"><p style="margin:0"><b>Aucun rendez-vous prévu.</b></p></div>') +
      '<button class="btn secondaire petit" data-action="goto" data-to="#/coach/rdv">Heures, annulations, vacances</button>' +
      '<h2 style="margin-top:8px">Qui était là ?</h2>' +
      (c.passes.length ? '<div class="card pres-passes">' + c.passes.map(function (p) {
        var la = joueurs().filter(function (m) { return etaitLa(p.gens[m.user_id]); }).length;
        return '<button class="pres-compte" data-action="goto" data-to="#/presence/' + p.day + '"><span><b>' + rdvNom(p) + '</b> <span class="muted">· ' + esc(rdvJour(p.day)) + '</span></span><b>' + la + '/' + joueurs().length + '</b></button>';
      }).join("") + '</div>' : '<div class="card"><p class="muted" style="margin:0">Le premier apparaîtra ici dès qu\'il aura commencé. Tu pourras corriger les absents.</p></div>') +
      '<h2 style="margin-top:8px">Taux de présence</h2><div class="card"><table class="taux"><thead><tr><th>Joueur</th><th>Mois</th><th>Saison</th></tr></thead><tbody>' + tri.map(function (m) {
        var t = c.taux[m.user_id] || {};
        return '<tr><td>' + nom(m.profile) + tagVrac(m.user_id) + '</td><td>' + tauxTxt(t.mois, t.mois_sur) + '</td><td><b>' + tauxTxt(t.saison, t.saison_sur) + '</b>' + (t.saison_sur ? '<span class="muted">' + t.saison + '/' + t.saison_sur + '</span>' : "") + '</td></tr>';
      }).join("") + '</tbody></table><p class="muted legende">Un blessé qui vient compte comme présent. Seuls les coachs voient ces chiffres.</p></div></div>';
  }
  // Les dates : heures habituelles, une date à part, annulations, vacances
  function screenRdv() {
    var g = S.presence.reglages, jours = (S.cfg && S.cfg.training_days) || [];
    function champ(label, name, v) { return '<label class="champ heure"><span>' + label + '</span><input class="input" type="time" name="' + name + '" value="' + esc(v || "") + '"></label>'; }
    return enteteCoach("Rendez-vous", "#/coach/presence", true) + '<div class="screen"><h1>Rendez-vous</h1>' +
      '<form class="card" data-form="rdvReglages"><h3>Heures habituelles</h3>' +
      jours.map(function (j) { return champ("Entraînement " + JOURS[j].toLowerCase(), "t" + j, g.entrainement[j]); }).join("") + champ("Match", "match", g.match) +
      '<h3 style="margin-top:18px">Ton résumé</h3>' + champ("Entraînement, le jour même", "re", g.resume_entrainement) + champ("Match, la veille", "rm", g.resume_match) +
      '<button class="btn petit" type="submit" style="margin-top:14px">Enregistrer</button></form>' +
      '<form class="card bleu-clair" data-form="rdvVacances"><h3>Vacances</h3><p style="margin:0">Annule tout entre deux dates. Personne n\'est relancé.</p>' +
      '<label class="champ heure"><span>Du</span><input class="input" type="date" name="du" min="' + todayKey() + '" value="' + todayKey() + '"></label><label class="champ heure"><span>Au</span><input class="input" type="date" name="au" min="' + todayKey() + '"></label>' +
      '<button class="btn petit secondaire" type="submit" style="margin-top:14px">Tout annuler</button></form>' +
      '<h2 style="margin-top:8px">Les 4 semaines à venir</h2><p class="muted" style="margin:-10px 0 0">Touche une date pour changer l\'heure ou l\'annuler.</p><div class="choix">' + S.presence.rdvs.map(function (r) {
        var ouvert = S.draft.rdv === r.day;
        return '<div class="card rdv' + (r.annule ? " locked" : "") + '"><button class="pres-compte" aria-expanded="' + ouvert + '" data-action="ouvrirRdv" data-day="' + r.day + '"><span><b>' + rdvNom(r) + '</b><span class="muted dit">' + esc(rdvJour(r.day)) + '</span></span><b>' + (r.annule ? "Annulé" : r.heure ? heureTxt(r.heure) : "Heure ?") + '</b></button>' +
          (!ouvert ? "" : r.annule ? '<button class="btn petit" data-action="annulerRdv" data-day="' + r.day + '" data-v="">Remettre au programme</button>'
            : '<form data-form="rdvHeure" data-day="' + r.day + '">' + champ("Heure ce jour-là", "heure", r.heure) + '<div class="row" style="margin-top:12px"><button class="btn petit" type="submit">Enregistrer</button><button class="btn petit danger" type="button" data-action="annulerRdv" data-day="' + r.day + '" data-v="1">Annuler</button></div></form>') + '</div>';
      }).join("") + '</div>' +
      '<button class="lien" data-action="goto" data-to="#/coach/matchs">Changer un jour de match</button></div>';
  }

  // --- La buvette (le fil du vestiaire jusqu'à la version 8.1) ---
  function quandFil(iso) {
    var min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (min < 1) return "à l'instant";
    if (min < 60) return "il y a " + min + " min";
    var d = new Date(iso), h = d.getHours() + "h" + pad(d.getMinutes());
    if (dateKey(d) === todayKey()) return "aujourd'hui, " + h;
    if (dateKey(d) === dateKey(addDays(new Date(), -1))) return "hier, " + h;
    return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "short" });
  }
  // Une nouvelle = un dessin, une phrase, un détail
  function texteFil(e) {
    var x = e.data || {}, m = membre(e.user_id), n = '<b>' + esc(m ? m.profile.pseudo : "Un ancien") + '</b>' + couronne(e.user_id), t = esc(e.title);
    var teteFil = !m ? '<span class="fil-emoji">👤</span>' : S.p6missing ? AV.svg(m.profile.avatar, 44)
      : '<button class="fil-profil" aria-label="Profil de ' + esc(m.profile.pseudo) + '" data-action="goto" data-to="' + lienProfil(m.user_id) + '">' + tete(m, 44) + '</button>';
    function gras(uid) { return '<b>' + esc(pseudoDe(uid)) + '</b>'; }
    if (P7.texteFil(e)) return P7.texteFil(e);
    switch (e.kind) {
      case "seance": return [teteFil, n + (x.libre ? " a noté " : " a fini ") + '<b>' + t + '</b>', x.minutes + " min" + (x.xp ? " · +" + x.xp + " XP" : "")];
      case "niveau": return [teteFil, n + ' passe <b>niveau ' + x.niveau + '</b>', titre(x.niveau), "jaune"];
      case "vanne": return [teteFil, e.user_id === S.user.id ? '<b>Tu</b> chambres ' + gras(x.b) : n + (x.b === S.user.id ? ' <b>te</b> chambre' : ' chambre ' + gras(x.b)), ""];
      case "arrivee": return [teteFil, n + ' rejoint le vestiaire', "Bienvenue au charbon"];
      case "tac_semaine": return [teteFil, '<b>' + esc(m ? m.profile.pseudo : "Un ancien") + '</b> est le <b>Charbonneur de la semaine</b> 👑', x.xp + " XP la semaine dernière", "jaune"];
      case "duel_lance": return ['<span class="fil-emoji">🥊</span>', gras(x.a) + ' et ' + gras(x.b) + ' : le duel est lancé', "Le plus d'XP d'ici dimanche soir gagne"];
      case "duel_fini": return ['<span class="fil-emoji">' + (x.g ? "🤧" : "🤝") + '</span>',
        x.g ? esc(x.phrase).replace("{g}", function () { return gras(x.g); }).replace("{p}", function () { return gras(x.p); }) : gras(x.a) + ' et ' + gras(x.b) + '. ' + esc(x.phrase),
        "Duel : " + esc(x.score) + (x.g ? " · +25 XP" : ""), "jaune"];
      case "badges": return ['<span class="fil-emoji">🎖️</span>', '<b>Les badges de la semaine sont tombés</b>', "Touche pour voir qui a eu quoi", "jaune"];
      case "defi_lance": return ['<span class="fil-emoji">📣</span>', 'Nouveau défi : <b>' + t + '</b>', x.target + " " + esc(x.unite) + " à nous tous", "bleu-clair"];
      case "defi_reussi": return ['<span class="fil-emoji">🏆</span>', 'Défi réussi : <b>' + t + '</b>', x.target + " " + esc(x.unite) + ", c'est plié", "jaune"];
      default: return ['<span class="fil-emoji">🏁</span>', 'Défi terminé : <b>' + t + '</b>', x.n + " sur " + x.target + ". On remet ça ?"];
    }
  }
  // Où mène une ligne du fil quand on la touche (null = nulle part)
  function lienFil(e) {
    if (e.kind === "badges") return S.p6missing ? null : "#/badges/" + e.cle.slice(7);     // cle = "badges:" + le lundi de la semaine jugée
    if (e.kind === "tac_semaine") return "#/classement";
    if (/^(defi|duel)_/.test(e.kind)) return "#/defis";
    return P7.lienFil(e);
  }
  function reaction(code) { return GR.REACTIONS.filter(function (r) { return r.code === code; })[0]; }
  function ligneFil(e) {
    var t = texteFil(e), rs = S.reacts.filter(function (r) { return r.event_id === e.id && membre(r.user_id) && reaction(r.code); });
    var vers = lienFil(e), ouvert = S.draft.reagir === e.id, amoi = e.user_id === S.user.id;
    function mienne(code) { return rs.some(function (r) { return r.user_id === S.user.id && r.code === code; }); }
    function qui(code) { return rs.filter(function (r) { return r.code === code; }).map(function (r) { return membre(r.user_id).profile.pseudo; }).join(", "); }
    // Les emojis : un compteur. Les phrases : une petite bulle signée.
    var emojis = GR.REACTIONS.filter(function (r) { return r.famille === "emoji" && qui(r.code); }).map(function (r) {
      var n = rs.filter(function (x) { return x.code === r.code; }).length;
      return '<span class="reac' + (mienne(r.code) ? " mienne" : "") + '" title="' + esc(qui(r.code)) + '" aria-label="' + r.texte + " : " + esc(qui(r.code)) + '">' + r.emoji + " " + n + '</span>';
    }).join("");
    var bulles = rs.filter(function (r) { return r.famille === "phrase"; }).map(function (r) {
      var x = reaction(r.code);
      return '<span class="bulle' + (r.user_id === S.user.id ? " mienne" : "") + '">' + x.emoji + ' <b>' + esc(membre(r.user_id).profile.pseudo) + '</b> ' + x.texte + '</span>';
    }).join("");
    var choix = GR.REACTIONS.filter(function (r) { return r.famille === "emoji"; }).map(function (r) {
      return '<button class="' + (mienne(r.code) ? "on" : "") + '" aria-pressed="' + mienne(r.code) + '" aria-label="' + r.texte + '" data-action="reagir" data-id="' + e.id + '" data-code="' + r.code + '" data-fam="emoji">' + r.emoji + '</button>';
    }).join("");
    // Une vanne pour moi : on répond à la personne. Sinon : on chambre sous sa nouvelle. Jamais quelqu'un en vrac.
    var pourMoi = e.kind === "vanne" && e.data.b === S.user.id, cible = membre(e.user_id) && !amoi && !enVrac(e.user_id);
    var boutonVanne = !cible || (pourMoi && dejaChambre(e.user_id)) ? "" : '<button class="b-chambrer" data-action="chambrer" data-user="' + e.user_id + '"' + (pourMoi ? "" : ' data-id="' + e.id + '"') + '>' + (pourMoi ? "Répondre" : "Chambrer") + '</button>';
    var sous = (t[2] ? t[2] + ' · ' : "") + quandFil(e.created_at);
    return '<article class="fil-item"><div class="fil-tete">' + t[0] + (vers ? '<button class="fil-corps fil-lien" data-action="goto" data-to="' + vers + '">' : '<div class="fil-corps">') +
      '<span>' + t[1] + (estNeuf(e) ? ' <span class="neuf">Nouveau</span>' : "") + '</span><span class="muted">' + sous + '</span>' + (vers ? '<span class="fleche" aria-hidden="true">›</span></button>' : '</div>') + '</div>' +
      '<div class="fil-suite">' + (e.kind === "vanne" ? '<div class="fil-bulles"><span class="bulle grosse">' + phraseDe(e.data.code) + '</span></div>' : "") +
      (bulles ? '<div class="fil-bulles">' + bulles + '</div>' : "") +
      (emojis || !amoi ? '<div class="fil-bas">' + emojis + (amoi ? "" : '<button class="btn-reagir" aria-label="' + (ouvert ? "Fermer" : "Réagir") + '" aria-expanded="' + ouvert + '" data-action="ouvrirReagir" data-id="' + e.id + '">' + (ouvert ? "✕" : "🙂<b>+</b>") + '</button>') + boutonVanne + '</div>' : "") +
      (ouvert ? '<div class="palette"><div class="pal-emojis">' + choix + '</div></div>' : "") + '</div></article>';
  }
  // Nouveau depuis ma dernière visite de l'onglet Équipe ?
  function estNeuf(e) {
    return Object.keys(S.neufs).some(function (k) { var c = S.neufs[k].cle; return c && (c === e.cle || c === "reaction:" + e.id); });
  }
  // Une vanne qui vise quelqu'un parti de l'équipe ne s'affiche pas
  function filVisible() { return S.fil.slice(0, S.filMax).filter(function (e) { return e.kind !== "vanne" || (membre(e.data.b) && membre(e.user_id)); }); }

  // retour = true : on revient à l'écran d'avant (écrans ouverts depuis plusieurs endroits)
  function leFil() {
    var l = filVisible();
    return '<div id="buvette"><h2 class="sect">La buvette</h2><p class="muted" style="margin:10px 0 0">Qui a fait quoi, et qui se fait chambrer.</p></div>' +
      (l.length ? '<div class="fil">' + l.map(ligneFil).join("") + '</div>' +
          (S.fil.length > S.filMax ? '<button class="btn secondaire petit" data-action="filPlus">Voir plus</button>' : "")
        : '<p style="margin:0"><b>Silence radio.</b> La première séance ouvre le bal.</p>');
  }

  // --- Le défi d'équipe ---
  function jourLong(iso) { return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }); }
  function resteJours(iso) {
    var n = Math.round((new Date(iso + "T12:00:00") - new Date(todayKey() + "T12:00:00")) / 86400000);
    return n <= 0 ? "Dernier jour" : n === 1 ? "Fini demain soir" : "Encore " + n + " jours";
  }
  function modeleDefi(key) { return GR.DEFIS.filter(function (x) { return x.key === key; })[0] || { emoji: "🏀", txt: "" }; }
  function totalDefi(d) { return Math.floor(d.parts.reduce(function (a, x) { return a + Number(x.n); }, 0)); }
  function carteDefi() {
    var d = S.groupe && S.groupe.defi;
    if (!d) return "";
    var n = totalDefi(d), pct = d.done_at ? 100 : Math.min(100, Math.round(100 * n / d.target)), mod = modeleDefi(d.key);
    var parts = d.parts.filter(function (x) { return membre(x.user_id); });
    var tete = '<span class="tag ' + (d.done_at ? "" : "blanc") + '">' + (d.done_at ? "🏆 Réussi" : "Défi d'équipe") + '</span>' +
      '<h2 style="margin:8px 0 4px">' + mod.emoji + ' ' + esc(d.title) + '</h2>' +
      '<div class="jauge xp grosse" role="img" aria-label="' + n + ' sur ' + d.target + '">' + (pct ? '<i style="width:' + Math.max(4, pct) + '%"></i>' : "") + '</div>' +
      '<p style="margin:6px 0 0"><b>' + n + ' / ' + d.target + '</b> ' + esc(d.unite) + ' · ' + (d.done_at ? "Bien joué l'équipe" : resteJours(d.ends_on)) + '</p>';
    return '<div class="card bleu-clair">' + tete + (mod.txt ? '<p style="margin:8px 0 0">' + esc(mod.txt) + '</p>' : "") +
      '<p class="muted" style="margin:4px 0 0">Jusqu\'au ' + jourLong(d.ends_on) + ' compris.' + (d.metric === "joueurs" ? "" : " Maximum par jour et par joueur : " + (d.metric === "minutes" ? "120 minutes" : d.metric === "km" ? "30 km" : "2 séances") + ".") +
      (d.metric === "km" ? " Note ta course dans « J'ai fait autre chose », avec la distance." : "") + '</p></div>' +
      (parts.length ? '<div class="card"><h3>Ils y sont allés</h3><ul class="noms" style="margin:0">' + parts.map(function (x) {
        return '<li>' + AV.svg(membre(x.user_id).profile.avatar, 32) + '<span style="flex:1"><b>' + esc(membre(x.user_id).profile.pseudo) + '</b></span>' +
          '<b>' + (d.metric === "joueurs" ? "✅" : "+" + String(Math.round(x.n * 10) / 10).replace(".", ",")) + '</b></li>';
      }).join("") + '</ul></div>' : '<div class="card"><p style="margin:0"><b>Personne encore.</b> Qui ouvre le compteur ?</p></div>');
  }

  // Les dimanches proposés comme date de fin (le week-end, on vise le suivant)
  function dimanches() {
    var d0 = addDays(weekStart(), weekday(new Date()) >= 6 ? 13 : 6);
    return [0, 7, 14].map(function (k) { return dateKey(addDays(d0, k)); });
  }
  // L'objectif conseillé : taille de l'équipe × durée
  function cibleDefi(m, fin) {
    var jours = Math.round((new Date(fin + "T12:00:00") - new Date(todayKey() + "T12:00:00")) / 86400000) + 1;
    var n = m.par * S.members.length * (m.metric === "joueurs" ? 1 : jours / 7);
    return Math.max(m.metric === "joueurs" ? 1 : 2 * m.pas, Math.round(n / m.pas) * m.pas);
  }
  function uniteDefi(m) {
    return (m.metric === "minutes" ? "minutes" : m.metric === "km" ? "km en courant" : m.metric === "joueurs" ? "joueurs actifs" : "séances") +
      (m.pilier ? { cardio: " de cardio", renfo: " de renfo", mobilite: " de mobilité" }[m.pilier] : "");
  }
  function whatsappDefi(d) {
    return "📣 Défi d'équipe : " + d.title + " " + modeleDefi(d.key).emoji + "\n" + d.target + " " + d.unite + " à nous tous, jusqu'au " + jourLong(d.ends_on) + ".\n" +
      "Ça se passe sur TAC, onglet Défis. Tous au charbon !\n" + location.origin + location.pathname + "#/defis";
  }

  // Les défis et les duels en détail (#/defis), ouverts depuis l'onglet Équipe
  function tabDefis() {
    var retour = '<button class="lien retour" data-action="goto" data-to="#/equipe">← Équipe</button>';
    var bientot = '<div class="card locked"><span class="tag">Bientôt</span><h3 style="margin-top:8px">Je t\'enrhume</h3><p class="muted" style="margin:0">Les duels entre joueurs. Prépare tes excuses.</p></div>';
    if (S.p2missing || S.p5missing) return retour + '<h1>Défis</h1>' + bientot;
    var d = S.groupe.defi, coach = S.role === "coach";
    if (S.draft.defi && coach) return screenLancerDefi();
    if (S.draft.duel && peutLancer()) return screenChoisirDuel();
    return retour + '<h1>Défis</h1>' + duelARepondre() +
      (d ? carteDefi() + (coach && !d.done_at ? '<a class="btn whatsapp petit" href="https://wa.me/?text=' + encodeURIComponent(fem(whatsappDefi(d))) + '" target="_blank" rel="noopener">Prévenir sur WhatsApp</a>' +
            '<button class="lien" data-action="annulerDefi">Annuler ce défi</button>' : "")
        : coach ? "" : '<div class="card accent tilt-r"><h3>Pas de défi en ce moment.</h3><p style="margin:0"><b>Le coach mijote un truc. Prépare tes excuses.</b></p></div>') +
      (S.p6missing ? bientot : blocDuels()) +
      (coach && (!d || d.done_at) ? '<h2 style="margin-top:8px">Lancer un défi d\'équipe</h2><div class="choix">' + GR.DEFIS.map(function (m) {
        return '<button data-action="choisirDefi" data-k="' + m.key + '">' + m.emoji + ' ' + esc(m.nom) + '<span class="muted">' + esc(m.txt) + '</span></button>';
      }).join("") + '</div>' : "");
  }
  function screenLancerDefi() {
    var f = S.draft.defi, m = modeleDefi(f.key);
    return '<button class="lien retour" data-action="defiRetour">← Retour</button><h1>' + m.emoji + ' ' + esc(m.nom) + '</h1><p style="margin:-8px 0 0">' + esc(m.txt) + '</p>' +
      '<div class="card"><p class="reglage" style="margin-top:0">L\'objectif, à vous tous</p><div class="cible"><button class="rond" aria-label="Moins" data-action="defiCible" data-v="-1">−</button>' +
      '<div><b>' + f.target + '</b><span>' + uniteDefi(m) + '</span></div><button class="rond" aria-label="Plus" data-action="defiCible" data-v="1">+</button></div>' +
      '<p class="muted" style="margin:10px 0 0">Calculé pour ' + pluriel(S.members.length, "membre") + '.' + (m.metric === "joueurs" ? " Garde de la marge : il y a toujours un absent." : "") + '</p></div>' +
      '<p class="reglage">Jusqu\'au</p><div class="chips">' + dimanches().map(function (x) {
        return '<button class="chip ' + (f.fin === x ? "on" : "") + '" data-action="defiFin" data-v="' + x + '">' + new Date(x + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) + '</button>';
      }).join("") + '</div>' +
      '<button class="btn" data-action="lancerDefi">Lancer le défi</button>' +
      '<p class="muted center" style="margin:0">Toute l\'équipe est prévenue. Entre 22 h et 8 h, ça ne sonne pas.</p>';
  }

  // Onglet 4 : Moi
  function tabMoi() {
    var ns = notifStatus();
    var notifLine = ns === "granted" ? "Activées ✅" : ns === "denied" ? "Bloquées dans les réglages" : ns === "indispo" ? (isIOS() && !isStandalone() ? "Installe l'appli d'abord" : "Pas dispo ici") : "Pas encore activées";
    var lvNote = S.priv && S.priv.level_source === "coach" ? '<p class="muted" style="margin:6px 0 0">Niveau ajusté par le coach.</p>' : "";
    return '<div class="card"><div class="membre">' + (membre(S.user.id) ? tete(membre(S.user.id), 72) : AV.svg(S.profile.avatar, 72)) +
      '<div class="nom"><h2 style="margin:0">' + esc(S.profile.pseudo) + '</h2>' +
      (S.profile.first_name ? '<p class="prenom" style="margin:0 0 4px">' + esc(S.profile.first_name) + '</p>' : "") +
      levelTag(S.priv) + roleTag({ role: S.role, user_id: S.user.id }) + '</div></div>' + lvNote +
      (S.p2missing ? "" : (function () { var li = levelInfo(myXp()); return '<p style="margin:10px 0 0"><b>Niveau ' + li.level + ' · ' + esc(titre(li.level)) + '</b> <span class="muted">· ' + li.xp + ' XP au total</span></p>'; })()) +
      '</div>' +
      '<div class="choix">' +
      (S.p2missing || S.p6missing ? "" : '<button data-action="goto" data-to="#/xp">Mes XP et mes badges <span class="muted">· ' + pluriel(S.mesBadges.length, "badge") + ' reçu' + (S.mesBadges.length > 1 ? "s" : "") + '</span></button>') +
      (S.p2missing ? "" : '<button data-action="goto" data-to="#/moi/historique">Mes séances <span class="muted">· ' + S.acts.length + '</span></button>') +
      P7.boutonsMoi() +
      '<button data-action="goto" data-to="#/moi/profil">Modifier surnom, prénom et tête</button>' +
      (forme() ? "" : '<button data-action="goto" data-to="#/moi/sante">Taille et poids <span class="muted">' + (S.health && (S.health.height_cm || S.health.weight_kg) ? "· renseignés" : "· facultatif") + '</span></button>') +
      (S.p4missing ? '<button data-action="askNotif">Notifications <span class="muted">· ' + notifLine + '</span></button>'
        : '<button data-action="goto" data-to="#/moi/notifs">Mes notifications <span class="muted">· ' + notifLine + ' · ' + MODES_NOTIF[prefs().mode].court + '</span></button>') +
      '</div>' +
      '<div class="spacer"></div>' +
      '<button class="btn secondaire petit" data-action="logout">Se déconnecter</button>' +
      '<button class="lien" data-action="deleteAccount" style="color:#C62828">Supprimer mon compte</button>' +
      '<p class="muted center">TAC · ' + esc(C.version) + '</p>';
  }

  /* ---------- Palier 4 : les notifications ---------- */
  var MODES_NOTIF = {
    tout:      { court: "Tout", nom: "Tout", txt: "Tes rappels, et toutes les nouvelles de l'équipe : niveaux, nouveaux joueurs…" },
    essentiel: { court: "L'essentiel", nom: "Seulement ce qui me concerne", txt: "Tes rappels de séance, la relance si tu décroches, les défis d'équipe, tes duels, et ta réponse pour les entraînements et matchs. Les nouvelles de l'équipe restent dans la cloche, sans sonner." },
    aucune:    { court: "Aucune", nom: "Aucune", txt: "Rien ne sonne. Tout reste dans la cloche 🔔." }
  };
  var MOMENTS = [["", "Non merci"], ["matin", "Matin · 8h30"], ["midi", "Midi · 12h30"], ["apresmidi", "Après-midi · 16h30"], ["soir", "Soir · 20h30"]];
  var HEURES_RAPPEL = ["17:00", "17:30", "18:00", "18:30", "19:00", "19:30", "20:00", "20:30", "21:00", "21:30"];
  function prefs() {
    var p = S.prefs || {};
    return { mode: p.mode || "essentiel", rappel: (p.rappel || "18:30").slice(0, 5), mobilite: p.mobilite || "" };
  }

  // La cloche : la liste de mes notifs
  function screenCloche() {
    var list = S.notifs;
    return '<h1>Notifications</h1>' +
      (list.length ? '<div class="notifs">' + list.map(function (n) {
        return '<button class="notif' + (n.read_at ? "" : " neuve") + '" data-action="goto" data-to="' + esc(n.url || "#/") + '">' +
          '<b>' + esc(n.title) + '</b><span>' + esc(n.body) + '</span><span class="muted">' + esc(quand(n.created_at)) + '</span></button>';
      }).join("") + '</div>' +
        '<button class="lien" data-action="clearNotifs">Tout effacer</button>'
        : '<div class="card"><p style="margin:0"><b>Rien pour l\'instant.</b> Le calme avant la tempête.</p></div>') +
      '<button class="btn secondaire petit" data-action="goto" data-to="#/moi/notifs">Régler mes notifications</button>';
  }

  // Mes réglages de notifs
  function screenReglagesNotifs() {
    var d = S.draft;
    if (!d.np) d.np = prefs();
    var np = d.np, ns = notifStatus();
    var etat = ns === "granted" ? '<p style="margin:0"><b>Notifs activées sur ce téléphone ✅</b></p>'
      : '<p style="margin:0 0 10px"><b>' + (ns === "denied" ? "Notifs bloquées sur ce téléphone." : ns === "indispo" ? (isIOS() && !isStandalone() ? "Installe d'abord l'appli sur l'écran d'accueil." : "Pas de notifs sur ce navigateur.") : "Notifs pas encore activées sur ce téléphone.") + '</b></p>' +
        (ns === "default" ? '<button class="btn petit" data-action="askNotif">Activer les notifs</button>' : ns === "denied" ? '<p class="muted" style="margin:0">Réglages du téléphone > Notifications > TAC.</p>' : "");
    return '<button class="lien" style="align-self:flex-start;padding-left:0" data-action="goto" data-to="#/moi">← Retour</button>' +
      '<h1>Mes notifications</h1>' +
      '<div class="card">' + etat + '</div>' +
      '<h2>Ce qui sonne</h2><div class="choix">' + ["tout", "essentiel", "aucune"].map(function (k) {
        var m = MODES_NOTIF[k];
        return '<button class="' + (np.mode === k ? "on" : "") + '" data-action="npSet" data-k="mode" data-v="' + k + '"><b>' + m.nom + (k === "essentiel" ? ' <span class="muted">· conseillé</span>' : "") + '</b><span class="muted">' + m.txt + '</span></button>';
      }).join("") + '</div>' +
      (np.mode === "aucune" ? '<div class="card jaune"><p style="margin:0"><b>Attention :</b> sans notifs, TAC perd tout son sens. C\'est elles qui te rappellent de bosser quand le canapé appelle.</p></div>' : "") +
      '<h2>Rappel de séance</h2><div class="chips">' + HEURES_RAPPEL.map(function (h) {
        return '<button class="chip ' + (np.rappel === h ? "on" : "") + '" data-action="npSet" data-k="rappel" data-v="' + h + '">' + h.replace(":", "h") + '</button>';
      }).join("") + '</div>' +
      '<p class="muted" style="margin:0">Seulement si tu n\'as rien fait dans la journée. Rien les jours de match et d\'entraînement.</p>' +
      '<h2>Rappel mobilité</h2><div class="chips">' + MOMENTS.map(function (m) {
        return '<button class="chip ' + (np.mobilite === m[0] ? "on" : "") + '" data-action="npSet" data-k="mobilite" data-v="' + m[0] + '">' + m[1] + '</button>';
      }).join("") + '</div>' +
      '<p class="muted" style="margin:0">Un petit rappel si ta mobilité du jour n\'est pas faite.</p>' +
      '<button class="btn" data-action="saveNotifPrefs">Enregistrer</button>' +
      (ns === "granted" ? '<button class="lien" data-action="testNotif">M\'envoyer une notif de test</button>' : "");
  }

  // Qui peut retirer qui : le coach principal retire n'importe qui, un coach adjoint seulement des joueurs
  function canRemove(m) {
    if (m.user_id === S.user.id) return false;
    return S.isAdmin || m.role === "player";
  }

  // Le code coach (coach principal seulement) : pour faire entrer un coach adjoint
  function coachInviteText() {
    var url = location.origin + location.pathname;
    return "🏀 Tous au charbon !\nTu es coach adjoint de « " + S.team.name + " » sur l'appli TAC.\n\n" +
      "1. Ouvre ce lien avec Safari (ou Chrome) : " + url + "\n" +
      "2. Partager ⬆︎ puis « Sur l'écran d'accueil ».\n" +
      "3. Ouvre TAC, touche « J'ai un code d'équipe ».\n" +
      "4. Code coach (ne le donne pas aux joueurs) : " + S.coachCode;
  }
  function screenInviter() {
    return enteteCoach("Inviter", "#/coach/reglages", true) + '<div class="screen"><h1>Inviter des joueurs</h1>' + inviteCard() +
      '<button class="lien" data-action="newCode">Changer le code</button></div>';
  }
  function screenAdjoint() {
    return enteteCoach("Ajouter un coach", "#/coach/reglages") + '<div class="screen"><h1>Ajouter un coach</h1>' +
      '<div class="card bleu-clair center"><p><b>Code coach</b> <span class="muted">· à ne pas donner aux joueurs</span></p>' +
      '<div class="gros-code">' + esc(S.coachCode) + '</div>' +
      '<p class="muted" style="margin:8px 0 0">Avec ce code, ton adjoint entre dans l\'équipe et a accès à l\'espace coach. Toi, tu restes le coach principal.</p></div>' +
      '<a class="btn whatsapp" href="https://wa.me/?text=' + encodeURIComponent(coachInviteText()) + '" target="_blank" rel="noopener">Envoyer à mon adjoint</a>' +
      '<button class="lien" data-action="newCoachCode">Changer le code coach</button></div>';
  }

  // Réglages de l'équipe (coach) : exigence, jours d'entraînement, jour de match habituel.
  // Tout sur un écran à la création de l'équipe. Ensuite, en deux morceaux depuis les réglages :
  // partie = "exigence" ou "jours".
  function screenReglages(onboarding, partie) {
    var c = S.cfg || {}, d = S.draft;
    if (!d.reg) d.reg = { exigence: c.exigence || "tranquille", days: (c.training_days || [1, 3]).slice(), match: c.settings_at ? (c.match_day || null) : 6 };
    var r = d.reg;
    return (onboarding ? "" : enteteCoach("Réglages de l'équipe", forme() ? "#/coach" : "#/coach/reglages")) + '<div class="screen">' +
      (onboarding ? progress(2, 4) : "") +
      '<h1>' + (onboarding ? "Ton équipe, ton rythme" : partie === "jours" ? "Les jours" : "Ton exigence") + '</h1>' +
      (partie === "jours" ? "" : (onboarding ? '<p class="reglage" style="margin-top:0">Ton exigence</p>' : "") +
      '<p class="muted" style="margin:-4px 0 0">Combien de séances tu demandes, en plus des entraînements et du match.</p>' +
      '<div class="choix">' + Object.keys(EXIGENCES).map(function (k) {
        var e = exigences()[k];
        return '<button class="' + (r.exigence === k ? "on" : "") + '" data-action="regSet" data-k="exigence" data-v="' + k + '">' +
          '<b class="exig-nom">' + esc(e.nom) + '</b> <span class="muted">· ' + esc(e.pour) + '</span><br>' +
          '<span class="exig-detail">Objectif ' + e.objectif + ' séances par semaine. Les ' + e.parSemaine + ' premières rapportent des XP.</span></button>';
      }).join("") + '</div>') +
      (partie === "exigence" ? "" : '<p class="reglage">Jours d\'entraînement</p>' +
      '<div class="chips jours">' + [1, 2, 3, 4, 5, 6, 7].map(function (j) {
        return '<button class="chip ' + (r.days.indexOf(j) >= 0 ? "on" : "") + '" data-action="regSet" data-k="days" data-v="' + j + '">' + JOURS_COURTS[j] + '</button>';
      }).join("") + '</div>' +
      '<p class="reglage">Jour de match habituel</p>' +
      '<div class="chips jours">' + [1, 2, 3, 4, 5, 6, 7].map(function (j) {
        return '<button class="chip ' + (r.match === j ? "on" : "") + '" data-action="regSet" data-k="match" data-v="' + j + '">' + JOURS_COURTS[j] + '</button>';
      }).join("") + '<button class="chip ' + (r.match === null ? "on" : "") + '" data-action="regSet" data-k="match" data-v="">Ça varie</button></div>' +
      '<p class="muted" style="margin:0">Chaque semaine, tu pourras changer le jour du match en 2 taps.</p>') +
      (partie === "jours" && S.presence ? '<button class="lien" data-action="goto" data-to="#/coach/rdv">Changer les heures</button>' : "") +
      '<div class="spacer"></div>' +
      '<button class="btn" data-action="saveReglages">' + (onboarding ? "C'est réglé" : "Enregistrer") + '</button></div>';
  }

  /* =========================================================
     6 ter. LE TABLEAU DE BORD DU COACH (palier 3)
     Règle des 10 secondes (version 6.4) : l'enseigne, qui surveiller,
     cette semaine (une ligne par sujet), puis « qui a fait quoi ».
     Le détail est dans la fiche joueur, le reste dans les réglages.
     ========================================================= */

  // Les séances d'un joueur (chargées pour le coach : 5 dernières semaines)
  function actsOf(uid) { return S.teamActs.filter(function (a) { return a.user_id === uid; }); }
  function daysSince(iso) { return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000); }
  function quand(iso) {
    var d = daysSince(iso), h = Math.floor((Date.now() - new Date(iso).getTime()) / 3600000);
    if (h < 1) return "à l'instant";
    if (d < 1 && new Date(iso).getDate() === new Date().getDate()) return "aujourd'hui";
    if (d < 2) return "hier";
    return "il y a " + d + " j";
  }

  // Le feu de régularité, règle transparente (écrite dans la fiche du joueur) :
  //   bleu   = en vrac (indispo)
  //   vert   = objectif de la semaine atteint, ou une séance ces 4 derniers jours
  //   orange = dernière séance il y a 5 à 8 jours (ou nouveau, inscrit depuis moins de 8 jours)
  //   rouge  = rien depuis plus de 8 jours
  function feu(m) {
    if (isVrac(m.user_id)) return "bleu";
    if (exig().coupe) return "vert";                 // trêve d'été, semaine de coupure : on ne surveille personne
    var acts = actsOf(m.user_id), w = weekStart().getTime();
    if (compteObjectif(acts) >= exig().objectif) return "vert";
    var last = acts[0] ? daysSince(acts[0].done_at) : null;
    if (last !== null && last <= 4) return "vert";
    if (last !== null && last <= 8) return "orange";
    if (last === null && m.joined_at && daysSince(m.joined_at) < 8) return "orange";
    return "rouge";
  }
  var FEUX = { vert: "🟢", orange: "🟠", rouge: "🔴", bleu: "🔵" };
  var FEU_TEXTE = { vert: "Séance ces 4 derniers jours, ou objectif atteint", orange: "Dernière séance il y a 5 à 8 jours, ou nouveau", rouge: "Rien depuis plus de 8 jours", bleu: "En vrac" };
  var FEU_ORDRE = { rouge: 0, orange: 1, bleu: 2, vert: 3 };

  // « Rien depuis 10 jours ». Les séances sont chargées sur 4 semaines : au-delà, on se fie aux XP.
  function rienDepuis(uid) {
    var a = actsOf(uid)[0], lv = S.levels[uid];
    return a ? "Rien depuis " + daysSince(a.done_at) + " jours" : lv && lv.xp ? "Rien depuis plus de 4 semaines" : "Encore aucune séance";
  }

  // Qui surveiller : une ligne par joueur, les plus importants d'abord
  function alertes() {
    var out = [];
    S.members.forEach(function (m) {
      var st = S.statuses[m.user_id], quoi = [], p = 9;
      function ajoute(rang, txt) { quoi.push(txt); p = Math.min(p, rang); }
      if (isVrac(m.user_id)) ajoute(1, "En vrac depuis " + pluriel(Math.max(1, daysSince(st.unavailable_since) + 1), "jour"));
      var cks = S.teamCheckins.filter(function (c) { return c.user_id === m.user_id; });   // les plus récentes d'abord
      if (cks[0] && cks[0].day === todayKey() && cks[0].fatigue === 5) ajoute(2, "Cramé aujourd'hui");
      else if (cks.length >= 2 && cks[0].fatigue >= 4 && cks[1].fatigue >= 4) ajoute(2, "Fatigué plusieurs jours de suite");
      if (!isVrac(m.user_id) && feu(m) === "rouge") ajoute(3, rienDepuis(m.user_id));
      if (quoi.length) out.push({ p: p, m: m, txt: quoi.join(" · ") });
    });
    return out.sort(function (a, b) { return a.p - b.p; });
  }

  // Une ligne de l'espace coach : un dessin, un titre, un détail. fin = ce qui s'affiche à droite.
  function ligneCoach(dessin, titre, detail, vers, fin) {
    return '<button class="lg" data-action="goto" data-to="' + vers + '">' + (dessin.charAt(0) === "<" ? dessin : '<span class="e" aria-hidden="true">' + dessin + '</span>') +
      '<span class="lg-txt"><b>' + titre + '</b>' + (detail || "") + '</span>' + (fin || '<span class="fleche" aria-hidden="true">›</span>') + '</button>';
  }
  function gris(t) { return '<span class="muted">' + t + '</span>'; }
  function ficheDe(m) { return "#/coach/joueur/" + m.user_id; }

  // L'enseigne : le nom de l'équipe, écrit comme le logo TAC. Plus le nom est long, plus il est petit.
  function enseigne() {
    var n = S.team.name, club = S.team.clubs && S.team.clubs.name;
    return '<div class="enseigne ' + (S.couleur || "orange") + '">' + (club && club !== n ? '<span class="ens-club">' + esc(club) + '</span>' : "") +
      '<h1 class="' + (n.length <= 10 ? "" : n.length <= 16 ? "moyen" : "long") + '">' + esc(n) + '</h1>' +
      '<p>' + S.members.length + ' au charbon' + (S.p2missing ? "" : ' · ' + (exig().coupe ? 'semaine de coupure' : exig().objectif + ' séances par semaine')) + '</p></div>';
  }

  function blocSurveiller() {
    var al = alertes();
    if (S.members.length < 2) return "";
    if (!al.length) return '<div class="card vert-clair lignes"><div class="lg"><span class="e" aria-hidden="true">👌</span><span class="lg-txt"><b>Tout roule</b>' + gris("Personne à surveiller") + '</span></div></div>';
    return '<h2 class="sect">À surveiller</h2><div class="card jaune lignes surveiller">' + al.slice(0, 3).map(function (x) {
      return ligneCoach(AV.svg(x.m.profile.avatar, 42), esc(x.m.profile.pseudo), gris(x.txt), ficheDe(x.m));
    }).join("") + (al.length > 3 ? '<p class="surv-reste">+ ' + pluriel(al.length - 3, "autre") + ' dans la liste, plus bas</p>' : "") + '</div>';
  }

  // Cette semaine : l'entraînement, le match (les jours s'ouvrent dessous), le défi
  function blocSemaine() {
    var h = "", pres = !S.presMissing && S.presence, proch = pres ? prochainRdv() : null;
    function versRdv(r) { return r === proch ? "#/coach/presence" : "#/presence/" + r.day; }
    function quandRdv(r) { var j = rdvJour(r.day); return j.charAt(0).toLowerCase() + j.slice(1) + (r.heure ? ", " + heureTxt(r.heure) : ""); }
    if (pres) {
      var e = pres.rdvs.filter(function (r) { return !r.annule && r.kind !== "match" && rdvOuvert(r) || r === proch && r.kind !== "match"; })[0];
      h += e ? ligneCoach("🏀", "Entraînement " + esc(quandRdv(e)), gris(compteTxt(e)), versRdv(e))
        : ligneCoach("🏀", "Présences", gris("Aucun entraînement prévu"), "#/coach/presence");
    }
    if (S.cfg) {
      var lundi = weekStart(), j = matchDayOfWeek(lundi), jour = j ? addDays(lundi, j - 1) : null, cle = jour && dateKey(jour);
      var r = pres && cle ? pres.rdvs.filter(function (x) { return x.day === cle && x.kind === "match"; })[0] : null;
      var heure = r ? r.heure : pres && pres.reglages && pres.reglages.match, ouvert = !!S.draft.matchOuvert;
      var titre = !j ? "Pas de match cette semaine" : estAnnule(jour) ? "Match annulé (" + JOURS[j].toLowerCase() + ")"
        : cle < todayKey() ? "Match joué " + JOURS[j].toLowerCase() : "Match " + (cle === todayKey() ? "aujourd'hui" : JOURS[j].toLowerCase()) + (heure ? ", " + heureTxt(heure) : "");
      h += '<button class="lg' + (ouvert ? " ouverte" : "") + '" aria-expanded="' + ouvert + '" data-action="ouvrirMatch"><span class="e" aria-hidden="true">📅</span><span class="lg-txt"><b>' + titre + '</b>' +
        gris(ouvert ? "Quel jour ?" : "Touche pour changer le jour") + '</span><span class="fleche" aria-hidden="true">›</span></button>' +
        (!ouvert ? "" : '<div class="match-jours"><div class="chips jours">' + [5, 6, 7, 1, 2, 3, 4].map(function (k) {
          return '<button class="chip ' + (j === k ? "on" : "") + '" aria-pressed="' + (j === k) + '" data-action="weekMatch" data-v="' + k + '">' + JOURS_COURTS[k] + '</button>';
        }).join("") + '<button class="chip ' + (!j ? "on" : "") + '" aria-pressed="' + !j + '" data-action="weekMatch" data-v="">Pas de match</button></div>' +
        '<p class="muted">Veille de match : activation. Lendemain : récup.</p>' +
        (r && !r.annule ? '<button class="lien" data-action="goto" data-to="#/presence/' + r.day + '">Voir qui vient</button>' : "") +
        (S.p4missing ? "" : '<button class="lien" data-action="goto" data-to="#/coach/matchs">Remplir tout le calendrier</button>') + '</div>');
    }
    if (!S.p5missing && S.groupe) {
      var d = S.groupe.defi;
      h += !d ? ligneCoach("📣", "Lancer un défi d'équipe", gris("Aucun en ce moment"), "#/defis")
        : d.done_at ? ligneCoach("🏆", "Défi réussi", gris(esc(d.title)), "#/defis")
        : ligneCoach("📣", "Défi : " + totalDefi(d) + " / " + d.target + " " + esc(d.unite), gris(majuscule(resteJours(d.ends_on))), "#/defis");
    }
    return h ? '<h2 class="sect">Cette semaine</h2><div class="card lignes">' + h + '</div>' : "";
  }

  // Par joueur : le dernier effort et le compte de la semaine. Ceux qui n'ont rien fait en premier.
  function vueJoueurs() {
    var obj = exig().objectif, attendu = S.members.length * obj, l = S.members.map(function (m) { return { m: m, f: feu(m), n: compteObjectif(actsOf(m.user_id)) }; });
    var faites = l.reduce(function (t, x) { return t + Math.min(obj, x.n); }, 0);
    l.sort(function (a, b) { return FEU_ORDRE[a.f] - FEU_ORDRE[b.f] || a.n - b.n || a.m.profile.pseudo.localeCompare(b.m.profile.pseudo); });
    return '<div class="card lignes"><div class="coach-total"><p><b>' + (obj ? 'L\'équipe cette semaine</b><b>' + faites + ' / ' + attendu : 'Semaine de coupure</b><b>Rien d\'obligatoire') + '</b></p>' +
      '<div class="jauge xp">' + (faites ? '<i style="width:' + Math.max(3, Math.round(100 * faites / attendu)) + '%"></i>' : "") + '</div></div>' + l.map(function (x) {
        var a = actsOf(x.m.user_id)[0], p = x.m.profile;
        var detail = x.f === "bleu" ? gris("En vrac, en pause") : x.f === "rouge" || !a ? '<span class="muted' + (x.f === "rouge" ? " alerte-txt" : "") + '">' + rienDepuis(x.m.user_id) + '</span>'
          : gris(esc(a.title) + (a.distance_km ? " " + String(a.distance_km).replace(".", ",") + " km" : "") + ", " + quand(a.done_at));
        return ligneCoach(AV.svg(p.avatar, 42), esc(p.pseudo) + (p.first_name && p.first_name !== p.pseudo ? ' <span class="prenom">' + esc(p.first_name) + '</span>' : ""), detail, ficheDe(x.m),
          obj ? '<span class="cpt' + (x.n >= obj ? " ok" : "") + '">' + x.n + '/' + obj + '</span>' : '<span class="cpt">' + x.n + '</span>');
      }).join("") + '</div>';
  }

  // Au fil des jours : les séances rangées par jour, avec le ressenti
  function vueJours() {
    var max = S.draft.coachMax || 15, l = S.teamActs.filter(function (a) { return membre(a.user_id); }), h = "", jour = null;
    if (!l.length) return '<div class="card"><p style="margin:0"><b>Rien encore.</b> Le canapé mène.</p></div>';
    l.slice(0, max).forEach(function (a) {
      var d = new Date(a.done_at), k = dateKey(d), m = membre(a.user_id), r = RESSENTIS[a.ressenti - 1];
      if (k !== jour) {
        h += (jour ? '</div>' : "") + '<div class="card lignes"><h3 class="jour-titre">' + (k === todayKey() ? "Aujourd'hui" : k === dateKey(addDays(new Date(), -1)) ? "Hier" : esc(majuscule(jourLong(k)))) + '</h3>';
        jour = k;
      }
      h += ligneCoach(AV.svg(m.profile.avatar, 42), esc(m.profile.pseudo), gris(esc(a.title) + " · " + a.minutes + " min" + (a.distance_km ? " · " + String(a.distance_km).replace(".", ",") + " km" : "")), ficheDe(m),
        r ? '<span class="fil-ressenti" role="img" aria-label="Ressenti : ' + esc(r[2]) + '">' + r[1] + '</span>' : " ");
    });
    return h + '</div>' + (l.length > max ? '<button class="btn secondaire petit" data-action="coachPlus">Voir plus</button>' : "");
  }

  // Espace coach = tableau de bord
  function screenCoach() {
    var dash, seul = S.members.length < 2;
    if (S.p2missing) {
      dash = '<div class="membres">' + S.members.map(function (m) {
        return '<div class="card" style="padding:14px"><div class="membre">' + AV.svg(m.profile.avatar, 48) + '<div class="nom">' + nom(m.profile) + roleTag(m) + '</div>' + levelTag(m.priv) + '</div></div>';
      }).join("") + '</div>';
    } else {
      dash = blocSurveiller() + blocSemaine() + P7.blocCoach() +
        '<h2 class="sect">Qui a fait quoi</h2><div class="onglets">' + [["", "Par joueur"], ["jours", "Au fil des jours"]].map(function (v) {
          return '<button class="' + (S.coachVue === v[0] ? "on" : "") + '" aria-pressed="' + (S.coachVue === v[0]) + '" data-action="coachVue" data-v="' + v[0] + '">' + v[1] + '</button>';
        }).join("") + '</div>' + (S.coachVue === "jours" ? vueJours() : vueJoueurs());
    }
    return enteteCoach("Espace coach", "#/vestiaire") + '<div class="screen coach">' + enseigne() +
      (seul ? '<div class="card jaune"><p style="margin:0 0 12px"><b>Personne encore.</b> Envoie le code à tes joueurs.</p><button class="btn petit" data-action="goto" data-to="#/coach/inviter">Inviter mes joueurs</button></div>' : "") +
      dash + '<div class="card lignes">' + ligneCoach("⚙️", "Réglages de l'équipe", gris("Exigence, jours, invitations, coachs"), "#/coach/reglages") + '</div></div>';
  }

  // Changer le nom et la couleur de l'équipe
  function ligneNomEtCouleur() {
    return '<button class="lg" data-action="renameTeam"><span class="e" aria-hidden="true">✏️</span><span class="lg-txt"><b>' + esc(S.team.name) + '</b>' + gris("Changer le nom") + '</span><span class="fleche" aria-hidden="true">›</span></button>' +
        (S.couleur ? '<div class="lg"><span class="e" aria-hidden="true">🎨</span><span class="lg-txt"><b>Couleur</b></span><span class="couleurs">' + ["orange", "bleu", "jaune"].map(function (k) {
          return '<button class="' + k + (S.couleur === k ? " on" : "") + '" aria-label="' + majuscule(k) + '" aria-pressed="' + (S.couleur === k) + '" data-action="couleurEquipe" data-v="' + k + '"></button>';
        }).join("") + '</span></div>' : "");
  }

  // Version 8.0 : la page de la cheffe d'équipe. Le code, le défi, le rythme et l'équipe. C'est tout.
  function screenCheffe() {
    var d = S.groupe && S.groupe.defi, ouvert = S.draft.openMember;
    return enteteCoach("Mon équipe", "#/vestiaire") + '<div class="screen coach">' + enseigne() +
      '<h2 class="sect">Inviter les copines</h2>' + inviteCard() + '<button class="lien" data-action="newCode">Changer le code</button>' +
      '<h2 class="sect">Lancer un truc</h2><div class="card lignes">' +
        (S.p5missing ? "" : !d ? ligneCoach("📣", "Lancer un défi d'équipe", gris("Aucun en ce moment"), "#/defis")
          : ligneCoach(d.done_at ? "🏆" : "📣", (d.done_at ? "Défi réussi : " + esc(d.title) : "Défi : " + totalDefi(d) + " / " + d.target + " " + esc(d.unite)), gris(d.done_at ? "Tu peux en lancer un autre" : majuscule(resteJours(d.ends_on))), "#/defis")) +
        (S.p2missing ? "" : ligneCoach("🎯", "Rythme : " + esc(exigSaison().nom), gris(exigSaison().objectif + " séances par semaine"), "#/coach/exigence")) + '</div>' +
      '<h2 class="sect">L\'équipe</h2><div class="card lignes">' + S.members.map(function (m) {
        var moi = m.user_id === S.user.id, l = S.levels[m.user_id];
        return '<button class="lg" data-action="' + (moi ? "goto" : "toggleMember") + '" data-user="' + m.user_id + '" data-to="#/xp">' + AV.svg(m.profile.avatar, 42) + '<span class="lg-txt">' + '<span>' + nom(m.profile) + '</span>' +
            gris((m.role === "coach" ? "Cheffe d'équipe" : "Joueuse") + (l ? " · niveau " + l.level : "")) + '</span><span class="fleche" aria-hidden="true">›</span></button>' +
          (ouvert === m.user_id && !moi ? '<div class="row" style="padding:0 0 12px">' + (S.p6missing ? "" : '<button class="btn secondaire petit" data-action="goto" data-to="#/joueur/' + m.user_id + '">Voir son profil</button>') +
            (canRemove(m) ? '<button class="btn danger petit" data-action="removeMember" data-user="' + m.user_id + '">Retirer</button>' : "") + '</div>' : "");
      }).join("") + '</div>' +
      '<h2 class="sect">L\'enseigne</h2><div class="card lignes">' + ligneNomEtCouleur() + '</div></div>';
  }

  // Les réglages : tout ce qu'on règle une fois, au même endroit
  function screenReglagesEquipe() {
    var c = S.cfg || {}, g = !S.presMissing && S.presence && S.presence.reglages, jours = c.training_days || [];
    var heures = g ? jours.map(function (j) { return g.entrainement[j] ? heureTxt(g.entrainement[j]) : ""; }).filter(Boolean).join(" et ") : "";
    return enteteCoach("Réglages de l'équipe", "#/coach") + '<div class="screen coach">' +
      (S.p2missing ? "" : '<h2 class="sect">Le rythme</h2><div class="card lignes">' +
        ligneCoach("🎯", "Exigence : " + esc(exigSaison().nom), gris(exigSaison().objectif + " séances par semaine"), "#/coach/exigence") +
        ligneCoach("🏀", jours.length ? "Entraînements : " + jours.map(function (j) { return JOURS_COURTS[j].toLowerCase(); }).join(", ") : "Aucun entraînement", gris(heures || "Choisir les jours"), "#/coach/jours") +
        (S.p4missing ? "" : ligneCoach("📅", c.match_day ? "Match : " + JOURS[c.match_day].toLowerCase() + (g && g.match ? ", " + heureTxt(g.match) : "") : "Match : ça varie", gris("Calendrier des 10 semaines"), "#/coach/matchs")) +
        (g ? ligneCoach("🏖️", "Heures, annulations, vacances", "", "#/coach/rdv") : "") + '</div>') +
      '<h2 class="sect">Les gens</h2><div class="card lignes">' +
        ligneCoach("👋", "Inviter des joueurs", gris("Code " + esc(S.team.invite_code) + ", envoi WhatsApp"), "#/coach/inviter") +
        (S.isAdmin && S.coachCode ? ligneCoach("🧢", "Ajouter un coach", gris("Code à part, pour ton adjoint"), "#/coach/adjoint") : "") + '</div>' +
      '<h2 class="sect">L\'enseigne</h2>' + enseigne() + '<div class="card lignes">' +
        ligneNomEtCouleur() + '</div></div>';
  }

  // Le calendrier des matchs : les 10 prochaines semaines, une fois pour toutes (palier 4)
  function screenCalendrier() {
    var hab = S.cfg && S.cfg.match_day;
    var lignes = [];
    for (var k = 0; k < 10; k++) {
      var mon = addDays(weekStart(), 7 * k), key = dateKey(mon);
      var set = S.matchWeeks.hasOwnProperty(key), j = matchDayOfWeek(mon);
      var lbl = k === 0 ? "Cette semaine" : k === 1 ? "Semaine prochaine" : "Semaine du " + mon.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
      lignes.push('<div class="cal-ligne"><p style="margin:0 0 6px"><b>' + esc(lbl) + '</b> <span class="muted">· ' +
        (j ? JOURS[j] + " " + addDays(mon, j - 1).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "pas de match") +
        (set ? "" : hab ? " (habituel)" : "") + '</span></p><div class="chips">' +
        [5, 6, 7].map(function (d) {
          return '<button class="chip ' + (set && j === d ? "on" : "") + '" data-action="matchWeek" data-monday="' + key + '" data-v="' + d + '">' + JOURS_COURTS[d] + '</button>';
        }).join("") +
        '<button class="chip ' + (set && !j ? "on" : "") + '" data-action="matchWeek" data-monday="' + key + '" data-v="">Pas de match</button>' +
        (hab ? '<button class="chip ' + (!set ? "on" : "") + '" data-action="matchWeek" data-monday="' + key + '" data-v="hab">Habituel</button>' : "") +
        '</div></div>');
    }
    return enteteCoach("Calendrier", "#/coach", true) +
      '<div class="screen"><h1>Les matchs</h1>' +
      '<p class="muted" style="margin-top:-8px">Remplis-le une fois : l\'appli adapte les séances (veille de match, récup). Un match en semaine ? Touche la ligne du match dans l\'espace coach.</p>' +
      '<div class="card">' + lignes.join("") + '</div>' +
      '<p class="muted">Jour habituel : ' + (hab ? JOURS[hab] : "aucun") + '. <button class="lien" style="padding:0" data-action="goto" data-to="#/coach/jours">Changer</button></p>' +
      '</div>';
  }

  // La fiche d'un joueur (coach)
  function screenFiche(uid) {
    var m = S.members.filter(function (x) { return x.user_id === uid; })[0];
    var back = '<header class="topbar">' + logoTac("mini") + '<div class="team">Fiche joueur</div>' +
      '<button class="btn-coach" data-action="goto" data-to="#/coach">Retour</button></header>';
    if (!m) return back + '<div class="screen"><p>Joueur introuvable.</p></div>';
    var h = m.health, q = m.priv && m.priv.questionnaire, lv = S.levels[uid], f = feu(m);
    var acts = actsOf(uid), cks = S.teamCheckins.filter(function (c) { return c.user_id === uid; });
    var cib = exig().cibles, w0 = weekStart();
    // 4 dernières semaines : nombre de séances par pilier
    var semaines = [3, 2, 1, 0].map(function (k) {
      var deb = addDays(w0, -7 * k).getTime(), fin = addDays(w0, -7 * k + 7).getTime();
      var c = { renfo: 0, mobilite: 0, cardio: 0 };
      acts.forEach(function (a) { var t = new Date(a.done_at).getTime(); if (t >= deb && t < fin) c[a.pillar]++; });
      return { label: k === 0 ? "Cette sem." : k === 1 ? "Sem. -1" : "Sem. -" + k, c: c, n: c.renfo + c.mobilite + c.cardio };
    });
    var maxN = Math.max(1, exig().objectif, semaines.reduce(function (a, s) { return Math.max(a, s.n); }, 0));
    var d = S.draft;
    if (d.noteFor !== uid) { d.noteFor = uid; d.note = S.notes[uid] ? S.notes[uid].note : ""; }
    return back + '<div class="screen">' +
      '<div class="card"><div class="membre">' + AV.svg(m.profile.avatar, 64) +
      '<div class="nom"><h2 style="margin:0">' + esc(m.profile.pseudo) + '</h2>' + (m.profile.first_name ? '<p class="prenom" style="margin:0 0 4px">' + esc(m.profile.first_name) + '</p>' : "") +
      levelTag(m.priv) + roleTag(m) + '</div><span class="feu gros">' + FEUX[f] + '</span></div>' +
      (lv ? '<p style="margin:10px 0 0"><b>Niveau ' + lv.level + ' · ' + esc(titre(lv.level)) + '</b> <span class="muted">· ' + lv.xp + ' XP</span></p>' : "") +
      (f === "bleu" ? '<p style="margin:8px 0 0"><span class="tag orange">Indispo</span> <span class="muted">Pas de détail : c\'est privé.</span></p>' : '<p class="muted" style="margin:8px 0 0">' + FEUX[f] + ' ' + FEU_TEXTE[f] + '</p>') + '</div>' +
      fichePresence(uid) + P7.fiche(uid) +
      // 4 semaines
      '<div class="card"><h3>4 dernières semaines</h3><div class="barres">' + semaines.map(function (s) {
        return '<div class="barre-col"><div class="barre">' + ["cardio", "mobilite", "renfo"].map(function (p) {
          return s.c[p] ? '<i class="' + p + '" style="height:' + Math.round(100 * s.c[p] / maxN) + '%"></i>' : "";
        }).join("") + '<span class="obj" style="bottom:' + Math.round(100 * exig().objectif / maxN) + '%"></span></div><b>' + s.n + '</b><span class="muted">' + s.label + '</span></div>';
      }).join("") + '</div><p class="muted legende">Orange cardio · bleu renfo · jaune mobilité. ' + (exig().objectif ? 'Trait : objectif ' + exig().objectif + '.' : "") + '</p></div>' +
      // Forme
      '<div class="card"><h3>Forme déclarée</h3>' + (cks.length
        ? '<div class="formes">' + cks.slice(0, 7).reverse().map(function (c) {
            return '<span title="' + esc(FORMES[c.fatigue - 1][2]) + '">' + FORMES[c.fatigue - 1][1] + '<small>' + esc(c.day.slice(8, 10) + "/" + c.day.slice(5, 7)) + '</small></span>';
          }).join("") + '</div>'
        : '<p class="muted" style="margin:0">Pas encore dite.</p>') + '</div>' +
      // Dernières séances
      '<div class="card"><h3>Dernières séances</h3>' + (acts.length ? acts.slice(0, 10).map(function (a) {
        var r = RESSENTIS[a.ressenti - 1];
        return '<div class="fil-ligne">' + pilTag(a.pillar) + '<span class="fil-txt"><b>' + esc(a.title) + '</b><span class="muted"> · ' + a.minutes + ' min' +
          (a.kind === "courte" ? " · courte" : "") + ' · ' + esc(quand(a.done_at)) + '</span></span><span class="fil-ressenti" title="' + esc(r[2]) + '">' + r[1] + '</span></div>';
      }).join("") : '<p class="muted" style="margin:0">Aucune séance pour l\'instant.</p>') + '</div>' +
      // Notes privées
      (S.p3missing ? "" : '<div class="card jaune"><h3>Mes notes</h3><p class="muted" style="margin:0 0 8px;color:#111">Toi et ton adjoint seulement. Le joueur ne les voit jamais.</p>' +
        '<textarea class="input note" id="note" maxlength="2000" rows="4" placeholder="Ex : genou droit fragile, à surveiller en janvier.">' + esc(d.note) + '</textarea>' +
        '<button class="btn petit" style="margin-top:10px" data-action="saveNote" data-user="' + uid + '">Enregistrer la note</button>' +
        (S.notes[uid] && S.notes[uid].note ? '<p class="muted" style="margin:6px 0 0;color:#111">Modifiée ' + esc(quand(S.notes[uid].updated_at)) + '.</p>' : "") + '</div>') +
      // Profil physique (ce qui était dans la liste avant)
      '<div class="card"><h3>Profil</h3><div class="membre-detail" style="margin:0;padding:0;border:0">' +
      '<b>Niveau physique</b><div class="niveaux">' + Object.keys(LEVELS).map(function (k) {
        return '<button class="' + (m.priv && m.priv.level === k ? "on" : "") + '" data-action="setLevel" data-user="' + uid + '" data-level="' + k + '">' + LEVELS[k].label + '</button>';
      }).join("") + '</div>' +
      (m.priv && m.priv.level_source ? '<p class="muted" style="margin:0">' + (m.priv.level_source === "coach" ? "Choisi par toi." : "Calculé par le questionnaire.") + '</p>' : "") +
      (q ? '<p style="margin:0"><b>Réponses :</b> ' + QUESTIONS.map(function (qq) {
        var a = qq.a.filter(function (x) { return x[0] === q[qq.id]; })[0];
        return esc(a ? a[1] : "?");
      }).join(" · ") + '</p>' : "") +
      '<p style="margin:0"><b>Hors basket :</b> ' + esc(m.priv && m.priv.outside_sports && m.priv.outside_sports.length ? m.priv.outside_sports.join(", ") : "rien de déclaré") + '</p>' +
      '<p style="margin:0"><b>Taille / poids :</b> ' + (h && (h.height_cm || h.weight_kg) ? esc((h.height_cm ? h.height_cm + " cm" : "?") + " · " + (h.weight_kg ? String(h.weight_kg).replace(".", ",") + " kg" : "?")) : "non renseigné") + ' <span class="muted">(coachs seulement)</span></p>' +
      '</div></div>' +
      (canRemove(m) ? '<button class="lien" style="color:#C62828" data-action="removeMember" data-user="' + uid + '">Retirer de l\'équipe</button>' : "") +
      '</div>';
  }

  /* =========================================================
     6 bis. SÉANCES ET XP (palier 2)
     Le contenu des séances est dans js/seances.js.
     Le barème XP est calculé par la base (supabase/palier2.sql) ;
     XP_RULES ci-dessous sert seulement à l'afficher.
     ========================================================= */
  var XP_RULES = { complete: 50, courte: 30 };
  // Sport fait hors de l'appli : les XP suivent la durée (même barème que tac_xp_libre, palier6-2.sql)
  var XP_LIBRE = [[75, 70], [45, 60], [20, 50], [0, 30]];   // [à partir de X minutes, XP]
  function xpLibre(min) { return XP_LIBRE.filter(function (x) { return min >= x[0]; })[0][1]; }
  // Ce que rapporterait une séance maintenant, plafonds compris (0 = plafond atteint)
  function xpPrevu(pilier, minutes) {
    if (pilier === "mobilite") return xpMobilite();
    var t = todayKey(), w = weekActs().filter(function (a) { return a.xp > 0 && a.pillar !== "mobilite"; });
    if (w.length >= exig().parSemaine || w.filter(function (a) { return dateKey(new Date(a.done_at)) === t; }).length >= exig().parJour) return 0;
    return minutes === undefined ? XP_RULES.complete : xpLibre(minutes);
  }

  // L'exigence de l'équipe, choisie par le coach. Les plafonds sont recalculés par la base.
  //   objectif : séances conseillées par semaine (hors entraînements et match)
  //   parJour / parSemaine : combien de séances rapportent des XP
  //   cibles : la répartition conseillée par pilier (le cardio est déjà travaillé à l'entraînement)
  var EXIGENCES = {
    tranquille: { nom: "Tranquille", pour: "Loisir, départemental", objectif: 2, parJour: 1, parSemaine: 3,
                  cibles: { renfo: 1, mobilite: 1, cardio: 0 } },
    serieux:    { nom: "Sérieux", pour: "Régional", objectif: 3, parJour: 1, parSemaine: 4,
                  cibles: { renfo: 1, mobilite: 1, cardio: 1 } },
    ambition:   { nom: "Ambition", pour: "Haut niveau régional, national", objectif: 5, parJour: 2, parSemaine: 6,
                  cibles: { renfo: 2, mobilite: 1, cardio: 2 } }
  };
  function exigences() { return forme() && FE.EXIGENCES ? FE.EXIGENCES : EXIGENCES; }
  function exigSaison() { return exigences()[(S.cfg && S.cfg.exigence) || "tranquille"]; }
  // En trêve, le rythme change tout seul (js/bilans.js, RYTHME_TREVE)
  function exig() { return P7.rythme(exigSaison(), (S.cfg && S.cfg.exigence) || "tranquille") || exigSaison(); }

  var JOURS = ["", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
  var JOURS_COURTS = ["", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

  // Titres de niveau (bibliothèque fixe, à changer librement)
  var TITRES = ["Recrue", "Banc de touche", "Rotation", "Sixième homme", "Titulaire", "Taulier", "Capitaine", "Légende du gymnase"];
  function titre(level) { var t = forme() && FE.TITRES ? FE.TITRES : TITRES; return t[Math.min(level, t.length) - 1]; }

  var RESSENTIS = [[1, "😎", "Facile"], [2, "🙂", "Correct"], [3, "😤", "Ça pique"], [4, "🥵", "Dur"], [5, "💀", "J'ai cru mourir"]];
  var FORMES = [[1, "😎", "Frais comme un gardon"], [2, "🙂", "En forme"], [3, "😐", "Ça va"], [4, "🥱", "Fatigué"], [5, "🫠", "Cramé"]];

  var PHRASES_MOBILITE = ["Prendre soin de son corps, ça paie.", "Tes articulations te disent merci.", "Un corps qui bouge bien, ça se voit sur le terrain.", "Mobilité faite. Les vieux du club sont jaloux."];
  var FIN_PHRASES = [
    "Le canapé a perdu.",
    "Propre. Le coach valide.",
    "Tous au charbon, et toi le premier.",
    "Ça, c'est fait. Bois un coup d'eau.",
    "Night night, la flemme.",
    "Machine à transpirer en approche."
  ];

  // Saisie libre : [nom enregistré, pilier, emoji]. « Course à pied » sert au défi en km,
  // « Séance de tirs » à l'objectif Adresse : ne pas les renommer.
  var LIBRES = [
    ["Course à pied", "cardio", "🏃"], ["Muscu", "renfo", "🏋️"], ["Foot", "cardio", "⚽"],
    ["Basket", "cardio", "🏀"], ["Vélo", "cardio", "🚴"], ["Natation", "cardio", "🏊"],
    ["Tennis / padel", "cardio", "🎾"], ["Combat", "cardio", "🥊"], ["Rando / marche", "cardio", "🥾"],
    ["Yoga / mobilité", "mobilite", "🧘"], ["Séance de tirs", "cardio", "🎯"], ["Autre", null, "✨"]
  ];

  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function todayKey() { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function weekStart(from) { var d = from ? new Date(from) : new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; }
  function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function weekday(d) { return (d.getDay() + 6) % 7 + 1; }   // 1 = lundi … 7 = dimanche

  // Le jour de match d'une semaine (lundi donné) : celui choisi par le coach cette semaine-là,
  // sinon le jour habituel. null = pas de match.
  function matchDayOfWeek(monday) {
    var c = S.cfg || {}, k = dateKey(monday);
    if (S.matchWeeks.hasOwnProperty(k)) return S.matchWeeks[k] || null;      // calendrier du palier 4
    if (c.week_match_monday === k) return c.week_match_day || null;
    return c.match_day || null;
  }
  // Une date annulée par le coach redevient un jour normal
  function estAnnule(d) { return !!S.presence && S.presence.annules.indexOf(dateKey(d)) >= 0; }
  function isMatchDate(d) { var m = matchDayOfWeek(weekStart(d)); return !!m && weekday(d) === m && !estAnnule(d); }
  function isTrainingDate(d) { return !!(S.cfg && S.cfg.training_days && S.cfg.training_days.indexOf(weekday(d)) >= 0) && !estAnnule(d); }

  // Pas d'étirement tenu un jour d'entraînement ou de match : l'appli le remplace par un exercice en mouvement.
  // Exemple : match dimanche, entraînement lundi. La récup du lundi se fait alors sans rien tenir.
  function seanceDuJour(id) {
    var s = SE.get(id), auj = new Date();
    return isTrainingDate(auj) || isMatchDate(auj) ? SE.sansTenu(s) : s;
  }

  // Quel genre de journée ? match, veille, lendemain, entrainement ou libre
  function dayType() {
    var today = new Date();
    if (isMatchDate(today)) return "match";
    if (isMatchDate(addDays(today, 1))) return "veille";
    if (isMatchDate(addDays(today, -1))) return "lendemain";
    if (isTrainingDate(today)) return "entrainement";
    return "libre";
  }
  var JOURNEES = {
    match:        { titre: "Jour de match", ligne: "On garde les jambes pour ce soir. Juste de l'activation." },
    veille:       { titre: "Veille de match", ligne: "On active, on ne se crame pas." },
    lendemain:    { titre: "Lendemain de match", ligne: "Récup. Le canapé n'est pas une récup." },
    entrainement: { titre: "Jour d'entraînement", ligne: "Rien de lourd : on prépare le corps." },
    libre:        null
  };

  // Niveau à partir des XP : il faut 100 + 25 × niveau XP pour passer au suivant
  function levelInfo(xp) {
    var lvl = 1, rest = Math.max(0, xp || 0);
    while (rest >= 100 + 25 * lvl) { rest -= 100 + 25 * lvl; lvl++; }
    return { level: lvl, into: rest, need: 100 + 25 * lvl, xp: xp || 0 };
  }
  function myXp() { return S.acts.concat(S.bonus).reduce(function (a, x) { return a + x.xp; }, 0); }
  // L'objectif de la semaine : toutes les séances renfo et cardio, et la mobilité
  // jusqu'à sa cible (la mobilité de tous les jours ne remplit pas l'objectif à elle seule).
  function compteObjectif(acts) {
    var w = weekStart().getTime(), c = { cardio: 0, renfo: 0, mobilite: 0 };
    acts.forEach(function (a) { if (new Date(a.done_at).getTime() >= w) c[a.pillar]++; });
    return c.renfo + c.cardio + Math.min(c.mobilite, exig().cibles.mobilite);
  }
  // La mobilité du jour : 20 XP la 1re, 10 la 2e, puis 0 (comme dans la base)
  function mobiliteDuJour() {
    var t = todayKey();
    return S.acts.filter(function (a) { return a.pillar === "mobilite" && a.xp > 0 && dateKey(new Date(a.done_at)) === t; }).length;
  }
  function xpMobilite() { var n = mobiliteDuJour(); return n === 0 ? 20 : n === 1 ? 10 : 0; }
  function weekActs() { var w = weekStart().getTime(); return S.acts.filter(function (a) { return new Date(a.done_at).getTime() >= w; }); }
  function myLevel() { return (S.priv && S.priv.level) || "regulier"; }
  function isVrac(uid) { var st = S.statuses[uid || S.user.id]; return !!(st && st.unavailable_since); }

  // Combien de séances par pilier cette semaine
  function weekByPillar() {
    var c = { cardio: 0, renfo: 0, mobilite: 0 };
    weekActs().forEach(function (a) { c[a.pillar] = (c[a.pillar] || 0) + 1; });
    return c;
  }

  // La séance du jour, selon la journée :
  //   match ou veille → la séance « activation » ; lendemain → la séance « récup » ;
  //   entraînement → une séance légère (mobilité ou prévention) ;
  //   sinon → le pilier le plus en retard sur son objectif, avec une séance pas faite récemment.
  // Grosse fatigue déclarée aujourd'hui → mobilité.
  function suggestion() {
    var cib = exig().cibles, c = weekByPillar(), type = dayType();
    var ck = S.checkins[S.user.id];
    var last = {};
    S.acts.forEach(function (a) { if (a.session_key && !last[a.session_key]) last[a.session_key] = new Date(a.done_at).getTime(); });
    function oldest(list) {
      return list.slice().sort(function (a, b) { return (last[a.id] || 0) - (last[b.id] || 0) || SE.SEANCES.indexOf(a) - SE.SEANCES.indexOf(b); })[0];
    }
    if (type === "match" || type === "veille") { var act = SE.SEANCES.filter(function (s) { return s.moment === "activation"; }); if (act.length) return act[0]; }
    if (type === "lendemain") { var rec = SE.SEANCES.filter(function (s) { return s.moment === "recup"; }); if (rec.length) return rec[0]; }
    if (type === "entrainement" || (ck && ck.fatigue >= 4)) {
      var leg = SE.SEANCES.filter(function (s) { return s.leger; });
      if (leg.length) return oldest(leg);
    }
    // Pilier le plus en retard (un pilier sans objectif passe après les autres)
    // En trêve, à égalité, le cardio passe avant la mobilité
    var order = (exig().treve && !exig().coupe ? ["renfo", "cardio", "mobilite"] : ["renfo", "mobilite", "cardio"]).sort(function (a, b) {
      return (cib[a] ? c[a] / cib[a] : 9) - (cib[b] ? c[b] / cib[b] : 9);
    });
    var pil = order[0];
    var list = SE.SEANCES.filter(function (s) { return s.pilier === pil && !s.moment; });
    if (myLevel() === "reprise") list = list.filter(function (s) { return ["C5", "C7", "R7"].indexOf(s.id) < 0; });
    return oldest(P7.filtrer(list, exig(), c));
  }

  // La mobilité du jour : celle pas faite depuis le plus longtemps (cognitive comprise)
  function mobiliteSuggeree() {
    var last = {};
    S.acts.forEach(function (a) { if (a.session_key && !last[a.session_key]) last[a.session_key] = new Date(a.done_at).getTime(); });
    return SE.SEANCES.filter(function (s) { return s.pilier === "mobilite" && (!s.moment || s.cognitive); })
      .sort(function (a, b) { return (last[a.id] || 0) - (last[b.id] || 0) || SE.SEANCES.indexOf(a) - SE.SEANCES.indexOf(b); })[0];
  }
  function carteMobilite(s) {
    var xp = xpMobilite();
    if (!xp || s.pilier === "mobilite") return "";
    var m = mobiliteSuggeree();
    return '<div class="card bonus-mob"><p class="tag" style="margin:0 0 8px">🧘 Mobilité du jour · +' + xp + ' XP</p>' +
      '<p style="margin:0 0 4px"><b>' + esc(m.nom) + '</b> <span class="muted">· ' + SE.minutes(m, myLevel()) + ' min</span></p>' +
      '<p class="muted" style="margin:0 0 10px;color:#111">Tous les jours, même les jours d\'entraînement. Si tu fais du renfo ou du cardio, la mobilité vient <b>après</b>.</p>' +
      '<div class="row"><button class="btn jaune petit" data-action="startSession" data-id="' + m.id + '">Go mobilité</button>' +
      '<button class="lien" data-action="goto" data-to="#/seance/' + m.id + '">Voir</button></div></div>';
  }

  function pilTag(p) { var x = SE.PILIERS[p]; return '<span class="tag ' + (x.couleur === "jaune" ? "" : x.couleur) + '">' + x.emoji + " " + x.nom + '</span>'; }
  function nbExos(s) { var seen = {}; s.blocs.forEach(function (b) { b.exos.forEach(function (e) { seen[e[0]] = 1; }); }); return Object.keys(seen).length; }

  function xpCard() {
    var li = levelInfo(myXp()), wk = weekActs(), wxp = wk.reduce(function (a, x) { return a + x.xp; }, 0);
    var paid = wk.filter(function (a) { return a.xp > 0 && a.pillar !== "mobilite"; }).length;
    return (S.p6missing ? '<div class="card niveau-card">' : '<button class="card niveau-card" data-action="goto" data-to="#/xp">') +
      '<div class="niveau-ligne"><div class="niveau-rond">' + li.level + '</div>' +
      '<div style="flex:1;min-width:0"><b class="niveau-titre">' + esc(titre(li.level)) + '</b>' +
      '<div class="jauge xp"><i style="width:' + Math.max(3, Math.round(100 * li.into / li.need)) + '%"></i></div>' +
      '<p class="muted" style="margin:4px 0 0">' + li.into + ' / ' + li.need + ' XP pour le niveau ' + (li.level + 1) + '</p></div></div>' +
      '<p style="margin:10px 0 0"><b>Cette semaine :</b> ' + wk.length + ' séance' + (wk.length > 1 ? "s" : "") + ' · ' + wxp + ' XP' +
      (paid >= exig().parSemaine ? ' <span class="tag">Plafond renfo/cardio atteint</span>' : "") + '</p>' + (S.p6missing ? '</div>' : '<span class="lien voir">Voir mes XP et mes badges</span></button>');
  }

  // L'objectif de la semaine (fixé par l'exigence du coach) + les 3 jauges
  function jaugesCard() {
    var e = exig(), cib = e.cibles, c = weekByPillar(), total = compteObjectif(S.acts);
    if (e.coupe) return '<div class="card"><h3>Semaine de coupure</h3><p style="margin:0">Rien d\'obligatoire. Repose-toi, marche, nage. Si tu bouges, ça compte quand même pour l\'équipe.</p></div>';
    return '<div class="card"><h3>Objectif de la semaine <span class="muted" style="font-family:var(--texte);font-size:15px">· ' + Math.min(total, e.objectif) + '/' + e.objectif + (total >= e.objectif ? " ✅" : "") + '</span></h3>' +
      '<div class="jauge xp" style="margin:6px 0 14px"><i style="width:' + Math.max(4, Math.min(100, Math.round(100 * total / e.objectif))) + '%"></i></div>' +
      '<div class="choix" style="gap:14px">' +
      ["renfo", "mobilite", "cardio"].map(function (p) {
        var x = SE.PILIERS[p], pct = cib[p] ? Math.min(100, Math.round(100 * c[p] / cib[p])) : (c[p] ? 100 : 0);
        var lbl = cib[p] ? c[p] + '/' + cib[p] + (c[p] >= cib[p] ? " ✅" : "") : (c[p] ? c[p] + " · bonus" : e.treve ? "bonus" : "bonus : l'entraînement s'en charge");
        return '<div class="pilier"><span class="emoji" aria-hidden="true">' + x.emoji + '</span><div class="txt"><b>' + x.nom + '</b> <span class="muted">' + lbl + '</span>' +
          '<div class="jauge ' + p + '"><i style="width:' + Math.max(4, pct) + '%"></i></div></div></div>';
      }).join("") + '</div></div>';
  }

  function p2MissingCard() {
    return '<div class="card jaune"><h3>Mise à jour en cours</h3><p style="margin:0">Les séances arrivent dès que ton coach a fini la mise à jour.</p></div>';
  }

  // Onglet 2 : Séance
  // Dessinées ici : l'emoji « béquille » n'existe pas sur les téléphones un peu anciens
  function bequille(x, angle) {
    return '<g transform="translate(' + x + ' 0) rotate(' + angle + ' 0 16)" stroke="#111" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M-4.5 6 L0 21 L4.5 6 M-3 12.5 H3 M0 21 V28" fill="none"/><rect x="-7" y="2" width="14" height="5" rx="2.5" fill="#FF6B2C" stroke-width="2"/><path d="M-1.6 29.5 H1.6" stroke-width="3.4"/></g>';
  }
  var BEQUILLES = '<svg viewBox="0 0 40 32" width="33" height="27">' + bequille(11, 9) + bequille(29, -9) + '</svg>';

  function tabSeance() {
    if (S.p2missing) return '<h1>Séance</h1>' + p2MissingCard();
    if (isVrac()) {
      return '<h1>Séance</h1>' +
        '<div class="card bleu-clair tilt-l"><span class="tag bleu">Mode en vrac</span><h2 style="margin-top:10px">On met tout en pause.</h2>' +
        '<p>Aucun point perdu. L\'équipe voit « en vrac », jamais la raison.</p><p style="margin:0"><b>Prends soin de toi.</b></p></div>' +
        '<button class="btn" data-action="vracOff">Je suis de retour</button>' + xpCard();
    }
    var s = suggestion(), lv = myLevel(), d = S.draft;
    var reporte = store.get("report." + S.user.id) === todayKey();
    var jour = JOURNEES[dayType()];
    var main;
    if (d.flemme) {
      main = '<div class="card jaune tilt-r"><h2>La flemme ? Ça arrive.</h2><p style="margin:0">Deux options, zéro jugement.</p></div>' +
        '<button class="btn" data-action="startSession" data-id="' + s.id + '" data-court="1">Version courte · ' + SE.minutes(s, lv, true) + ' min</button>' +
        '<button class="btn secondaire" data-action="report">Je reporte à demain</button>' +
        '<button class="lien" data-action="flemme">Non, en fait ça va</button>';
    } else {
      main = '<div class="card ' + (SE.PILIERS[s.pilier].couleur === "bleu" ? "bleu" : SE.PILIERS[s.pilier].couleur === "jaune" ? "jaune" : "orange") + ' tilt-l suggestion">' +
        '<p class="tag blanc" style="margin:0 0 8px">Séance du jour</p>' +
        '<h2>' + esc(s.nom) + '</h2><p style="margin:0"><b>' + esc(s.accroche) + '</b></p>' +
        '<p style="margin:8px 0 0">' + pilTag(s.pilier) + ' <span class="tag blanc">' + SE.minutes(s, lv) + ' min</span>' + (s.dehors ? ' <span class="tag blanc">Dehors</span>' : "") + '</p></div>' +
        (reporte ? '<p class="muted center" style="margin:0">Reportée à demain… mais rien ne t\'empêche aujourd\'hui.</p>' : "") +
        '<button class="btn" data-action="startSession" data-id="' + s.id + '">C\'est parti</button>' +
        '<button class="lien voir-detail" data-action="goto" data-to="#/seance/' + s.id + '">Voir le détail de la séance</button>' +
        '<div class="petits-choix"><button data-action="flemme"><span class="pc-dessin" aria-hidden="true">🦥</span>J\'ai la flemme</button>' +
        '<button data-action="vracAsk"><span class="pc-dessin" aria-hidden="true">' + BEQUILLES + '</span>Je suis en vrac</button></div>';
    }
    return '<h1>Séance</h1>' +
      (jour ? '<p class="jour-banniere"><b>' + esc(jour.titre) + '.</b> ' + esc(jour.ligne) + '</p>' : "") +
      main + (d.flemme ? "" : carteMobilite(s)) + xpCard() + jaugesCard() +
      '<div class="choix">' +
      '<button data-action="goto" data-to="#/seances">📋 Choisir une autre séance</button>' +
      '<button data-action="goto" data-to="#/seance/libre">✍️ J\'ai fait autre chose <span class="muted">· footing, muscu, sport…</span></button>' +
      '</div>';
  }

  // Le catalogue des séances, filtré par pilier
  function screenCatalogue() {
    var f = S.draft.filtre || "cardio", lv = myLevel();
    return '<h1>Les séances</h1>' +
      '<div class="chips">' + ["cardio", "renfo", "mobilite"].map(function (p) {
        return '<button class="chip ' + (p === f ? "on" : "") + '" data-action="filtre" data-v="' + p + '">' + SE.PILIERS[p].emoji + " " + SE.PILIERS[p].nom + '</button>';
      }).join("") + '</div>' +
      '<div class="choix">' + SE.SEANCES.filter(function (s) { return s.pilier === f && s.moment !== "apres"; }).map(function (s) {
        var done = S.acts.filter(function (a) { return a.session_key === s.id; }).length;
        return '<button class="seance-item" data-action="goto" data-to="#/seance/' + s.id + '">' +
          '<b>' + esc(s.nom) + '</b><span class="muted">' + esc(s.accroche) + '</span>' +
          '<span class="meta"><span class="tag blanc">' + SE.minutes(s, lv) + ' min</span>' + (s.dehors ? ' <span class="tag blanc">Dehors</span>' : "") + (s.cognitive ? ' <span class="tag bleu">🧠 Cognitive</span>' : "") +
          (done ? ' <span class="tag">Faite ×' + done + '</span>' : "") + '</span></button>';
      }).join("") + '</div>';
  }

  // Le détail d'une séance : les exercices avec leur schéma
  function screenDetail(id) {
    var s = seanceDuJour(id), lv = myLevel();
    if (!s) return '<p>Séance introuvable.</p>';
    var seen = {}, exos = [];
    s.blocs.forEach(function (b) { b.exos.forEach(function (e) { if (!seen[e[0]]) { seen[e[0]] = 1; exos.push(e[0]); } }); });
    var tours = s.blocs.map(function (b) { return b.tours > 1 ? b.tours + " tours de " + b.exos.length + " exercice" + (b.exos.length > 1 ? "s" : "") : null; }).filter(Boolean);
    return '<button class="lien" style="align-self:flex-start;padding-left:0" data-action="back">← Retour</button>' +
      '<p class="muted" style="margin:-8px 0 0">Au poids du corps, chez toi. Aucun matériel obligatoire.</p>' +
      '<div><p style="margin:0 0 6px">' + pilTag(s.pilier) + ' <span class="tag blanc">' + SE.minutes(s, lv) + ' min</span>' + (s.dehors ? ' <span class="tag blanc">Dehors</span>' : "") + '</p>' +
      '<h1 style="margin:0">' + esc(s.nom) + '</h1><p class="muted" style="margin:4px 0 0">' + esc(s.accroche) + (tours.length ? " " + esc(tours.join(", ")) + "." : "") + '</p></div>' +
      (isVrac() ? '<div class="card bleu-clair"><p style="margin:0"><b>Tu es en mode en vrac.</b> Repasse « de retour » d\'abord.</p></div>'
        : '<button class="btn" data-action="startSession" data-id="' + s.id + '">C\'est parti</button>' +
          '<button class="btn secondaire petit" data-action="startSession" data-id="' + s.id + '" data-court="1">Version courte · ' + SE.minutes(s, lv, true) + ' min</button>') +
      '<div class="exos">' + exos.map(function (k) {
        var ex = SE.EXERCICES[k];
        return '<div class="card exo">' + SE.figure(k, 96) + '<div><b>' + esc(ex.nom) + '</b>' + (ex.fois ? ' <span class="tag">' + esc(ex.fois) + '</span>' : "") + (ex.clair ? '<p class="clair">' + esc(ex.clair) + '</p>' : "") + '<ul>' + ex.consignes.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join("") + '</ul><p class="piege"><b>!</b> ' + esc(ex.piege) + '</p></div></div>';
      }).join("") + '</div>';
  }

  // Saisie libre : « J'ai fait autre chose ». Trois questions, et les XP s'affichent en direct.
  function screenLibre() {
    var d = S.draft, sport = d.sport, min = d.duree || 30;
    var km = sport === "Course à pied" || sport === "Vélo";
    function bouton(k, v, on, txt, cls) {
      return '<button type="button" class="' + cls + (on ? " on" : "") + '" aria-pressed="' + !!on + '" data-action="libreSet" data-k="' + k + '" data-v="' + esc(v) + '">' + txt + '</button>';
    }
    var xp = d.pilier ? xpPrevu(d.pilier, min) : null;
    return '<button class="lien" style="align-self:flex-start;padding-left:0" data-action="goto" data-to="#/seance">← Retour</button>' +
      '<h1>J\'ai fait autre chose</h1>' +
      '<form class="libre" data-form="libre" novalidate>' +
      '<h3>Quoi ?</h3><div class="sports">' + LIBRES.filter(function (x) { return !forme() || x[0] !== "Séance de tirs"; }).map(function (x) {
        return bouton("sport", x[0], sport === x[0], '<span aria-hidden="true">' + x[2] + '</span>' + esc(x[0]), "sport");
      }).join("") + '</div>' +
      (sport === "Autre" ? '<h3>Ça travaille surtout…</h3><div class="chips">' + ["cardio", "renfo", "mobilite"].map(function (p) {
        return bouton("pilier", p, d.pilier === p, SE.PILIERS[p].emoji + " " + SE.PILIERS[p].nom, "chip");
      }).join("") + '</div>' : "") +
      '<h3>Combien de temps ?</h3><div class="duree">' + bouton("duree", Math.max(5, min - 5), false, '<span aria-label="5 minutes de moins">−</span>', "rond") +
      '<b>' + (min >= 60 ? Math.floor(min / 60) + " h" + (min % 60 ? " " + pad(min % 60) : "") : min + " min") + '</b>' +
      bouton("duree", Math.min(300, min + 5), false, '<span aria-label="5 minutes de plus">+</span>', "rond") + '</div>' +
      '<div class="chips">' + [[20, "20 min"], [30, "30 min"], [45, "45 min"], [60, "1 h"], [90, "1 h 30"]].map(function (x) { return bouton("duree", x[0], min === x[0], x[1], "chip"); }).join("") + '</div>' +
      (km ? '<label class="champ">Distance en km (facultatif)<input class="input" name="distance" type="text" inputmode="decimal" maxlength="5" autocomplete="off" value="' + esc(d.distTapee || "") + '" placeholder="Ex : 5,2"></label>' : "") +
      '<h3>C\'était comment ?</h3><div class="chips">' + RESSENTIS.map(function (r) { return bouton("ressenti", r[0], d.ressenti === r[0], r[1] + " " + r[2], "chip"); }).join("") + '</div>' +
      '<button class="btn" type="submit">Valider' + (xp ? ' · +' + xp + ' XP' : "") + '</button>' +
      '<p class="muted center" style="margin:0">' + (xp === 0 ? "Elle sera notée, mais tu as déjà eu tous tes XP " + (d.pilier === "mobilite" ? "de mobilité du jour." : "de séance pour l'instant.")
        : d.pilier === "mobilite" ? "La mobilité : 20 XP la 1re fois du jour, 10 la 2e." : "Moins de 20 min : 30 XP. Dès 20 min : 50. Dès 45 min : 60. Dès 1 h 15 : 70.") + '</p></form>';
  }

  // Forme du jour : demandée une fois par jour, juste avant la première séance
  function screenCheckin() {
    return '<div class="screen">' +
      '<button class="lien" style="align-self:flex-start;padding-left:0" data-action="cancelStart">← Retour</button>' +
      '<h1>Ta forme du jour ?</h1><p class="muted" style="margin-top:-8px">Une fois par jour. Ton coach la voit.</p>' +
      '<div class="choix">' + FORMES.map(function (f) {
        return '<button data-action="checkin" data-v="' + f[0] + '"><span class="emoji-big">' + f[1] + '</span> ' + esc(f[2]) + '</button>';
      }).join("") + '</div></div>';
  }

  // Grosse fatigue : on propose plus doux
  function screenFatigue() {
    var p = S.draft.pending, s = SE.get(p.id), lv = myLevel();
    return '<div class="screen">' +
      '<div class="card jaune tilt-l"><h2>Grosse fatigue.</h2><p style="margin:0">Écoute ton corps. On fait plus doux ?</p></div>' +
      '<div class="spacer"></div>' +
      '<button class="btn" data-action="goFatigue" data-mode="court">Version courte · ' + SE.minutes(s, lv, true) + ' min</button>' +
      (s.pilier !== "mobilite" ? '<button class="btn jaune" data-action="goFatigue" data-mode="mobilite">Plutôt de la mobilité</button>' : "") +
      '<button class="btn secondaire petit" data-action="goFatigue" data-mode="normal">Je fais quand même la séance</button>' +
      '<button class="lien" data-action="vracAsk">Je suis en vrac</button></div>';
  }

  // « Je suis en vrac » : confirmation
  function screenVrac() {
    return '<div class="screen">' +
      '<button class="lien" style="align-self:flex-start;padding-left:0" data-action="vracCancel">← Retour</button>' +
      '<h1>Tu es en vrac ?</h1>' +
      '<div class="card bleu-clair"><p>Fatigue, douleur, maladie, blessure : on met tes séances en pause.</p>' +
      '<ul class="liste"><li>Aucun point perdu.</li><li>Toute l\'équipe voit que tu es « en vrac », jamais pourquoi.</li><li>Ton duel en cours s\'arrête, sans vainqueur.</li></ul>' +
      '<p class="muted" style="margin:8px 0 0">Une douleur qui dure ? Va voir un médecin.</p></div>' +
      '<div class="spacer"></div>' +
      '<button class="btn bleu" data-action="vracOn">Oui, pause</button>' +
      '<button class="lien" data-action="vracCancel">Non, ça va</button></div>';
  }

  /* ----- Le chrono de la séance guidée -----
     Tout est calculé à partir de l'heure : si le téléphone se verrouille,
     le chrono rattrape son retard au retour. */
  var tickTimer = null, audioCtx = null, wakeLock = null;

  function bip(freq, ms) {
    try {
      if (!audioCtx) return;
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = freq; o.type = "square"; g.gain.value = 0.08;
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + ms / 1000);
    } catch (e) {}
  }
  function vibre(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
  function garderEcranAllume() {
    try { if (navigator.wakeLock && (S.run || S.yo)) navigator.wakeLock.request("screen").then(function (w) { wakeLock = w; }).catch(function () {}); } catch (e) {}
  }
  function lacherEcran() { try { if (wakeLock) wakeLock.release(); } catch (e) {} wakeLock = null; }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && S.run && !S.run.fini) { garderEcranAllume(); tick(); } if (document.visibilityState === "visible" && S.yo) garderEcranAllume(); });
  // Retour dans l'appli : on recharge tout (nouvelles notifs, séances des coéquipiers), sauf pendant une séance
  document.addEventListener("visibilitychange", function () {
    var a = document.activeElement, tape = a && /INPUT|TEXTAREA|SELECT/.test(a.tagName);
    if (document.visibilityState === "visible" && S.user && S.team && !S.run && !S.result && !S.chrono && !S.yo && !tape && !pendingStep()) reload();
  });

  function startRun(id, court) {
    var s = seanceDuJour(id);
    var steps = SE.etapes(s, myLevel(), court);
    var now = Date.now();
    // On démarre en pause sur l'écran « Prépare-toi » : le joueur lit la consigne, puis touche « C'est parti »
    S.run = { seance: s, court: !!court, steps: steps, i: 0, stepStart: now, startedAt: now, pausedAt: now, paused: 0, attente: true,
              plannedSec: steps.reduce(function (a, x) { return a + x.sec; }, 0), lastBip: null, fini: false,
              goDone: 0, plannedGo: steps.reduce(function (a, x) { return a + (x.type === "go" ? x.sec : 0); }, 0) };
    S.draft = {};
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.resume) audioCtx.resume(); } catch (e) { audioCtx = null; }
    garderEcranAllume();
    clearInterval(tickTimer);
    tickTimer = setInterval(tick, 250);
    render();
  }

  function remaining() {
    var r = S.run, now = r.pausedAt || Date.now();
    return r.steps[r.i].sec * 1000 - (now - r.stepStart);
  }

  function nextStep(manual) {
    var r = S.run;
    var overflow = manual ? 0 : -remaining();
    // On compte le temps vraiment passé sur les exercices (les repos passés ne pénalisent pas)
    var cur = r.steps[r.i];
    if (cur.type === "go") r.goDone += Math.max(0, Math.min(cur.sec * 1000, cur.sec * 1000 - Math.max(0, remaining())));
    r.i++;
    r.lastBip = null;
    // Fin de la séance : on note l'heure où le dernier exercice s'est terminé
    // (même si le téléphone était verrouillé plus longtemps)
    if (r.i >= r.steps.length) { r.endedAt = Date.now() - Math.max(0, overflow); finishRun(); return; }
    r.stepStart = Date.now() - Math.max(0, overflow);
    bip(r.steps[r.i].type === "go" ? 880 : 520, 350);
    vibre(r.steps[r.i].type === "go" ? [120, 60, 120] : 200);
  }

  // Mobilité cognitive : un signal (flèche, couleur, chiffre) change au hasard toutes les 1,5 à 2,7 s
  function signalSuivant() {
    var r = S.run, st = r.steps[r.i], ex = SE.EXERCICES[st.ex];
    if (st.type !== "go" || !ex || !ex.signaux) { r.signal = null; return; }
    var now = Date.now();
    if (r.signalEx !== r.i) { r.signalEx = r.i; r.nextSignal = now + 1200; r.signal = "👀"; }
    if (now < r.nextSignal) return;
    var choix = ex.signaux.filter(function (x) { return x !== r.signal; });
    r.signal = choix[Math.floor(Math.random() * choix.length)];
    r.nextSignal = now + 1500 + Math.random() * 1200;
    bip(1250, 70);
    var el = document.getElementById("signal");
    if (el) { el.textContent = r.signal; el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }
  }

  function tick() {
    var r = S.run;
    if (!r || r.fini || r.pausedAt) return;
    var changed = false;
    while (r && !r.fini && remaining() <= 0) { nextStep(false); changed = true; }
    if (!S.run || S.run.fini) { render(); return; }
    if (changed) { render(); return; }
    signalSuivant();
    var left = Math.ceil(remaining() / 1000);
    if (left <= 3 && left >= 1 && r.lastBip !== left) { r.lastBip = left; bip(660, 120); }
    var el = document.getElementById("chrono");
    if (el) { var txt = fmt(left); el.textContent = txt; el.classList.toggle("long", txt.length > 2); }
    var barre = document.getElementById("barre");
    if (barre) barre.style.width = resteEnPct() + "%";
    // Pendant l'effort, le rappel change toutes les 4 secondes
    var mot = document.getElementById("mot"), i = numeroMot();
    if (mot && mot.dataset.i !== String(i)) {
      mot.dataset.i = i;
      mot.textContent = SE.EXERCICES[r.steps[r.i].ex].mots[i];
      document.querySelectorAll(".bande-points i").forEach(function (p, k) { p.className = k === i ? "on" : ""; });
    }
  }

  function fmt(sec) { sec = Math.max(0, sec); return sec >= 60 ? Math.floor(sec / 60) + ":" + pad(sec % 60) : String(sec); }
  // Ce qu'il reste de l'étape en cours, de 100 à 0 (la barre se vide)
  function resteEnPct() { return Math.max(0, Math.min(100, remaining() / (S.run.steps[S.run.i].sec * 10))).toFixed(1); }
  // Quel rappel afficher (un seul à la fois)
  function numeroMot() {
    var st = S.run.steps[S.run.i], ex = SE.EXERCICES[st.ex];
    return ex ? Math.floor(Math.max(0, st.sec * 1000 - remaining()) / 4000) % ex.mots.length : 0;
  }

  function activeSec() { var r = S.run, end = r.endedAt || r.pausedAt || Date.now(); return Math.round((end - r.startedAt - r.paused) / 1000); }

  // Peut-elle encore compter en séance complète ? (60 % du temps d'exercice, les repos ne comptent pas)
  function peutEtreComplete() {
    var r = S.run, reste = 0;
    for (var k = r.i; k < r.steps.length; k++) {
      if (r.steps[k].type !== "go") continue;
      reste += k === r.i ? Math.max(0, remaining()) : r.steps[k].sec * 1000;
    }
    return r.goDone + reste >= r.plannedGo * 1000 * 0.6;
  }

  function finishRun(court) {
    var r = S.run;
    clearInterval(tickTimer); tickTimer = null;
    lacherEcran();
    r.fini = true;
    r.endedAt = r.endedAt || r.pausedAt || Date.now();
    // Séance complète = plein tarif. Elle compte en version courte seulement si on l'a choisie,
    // arrêtée avant la fin, ou si on a passé une bonne partie des EXERCICES (passer les repos ne compte pas).
    r.kind = r.court || court || r.goDone < r.plannedGo * 1000 * 0.6 ? "courte" : "guidee";
    bip(990, 500); vibre([200, 80, 200, 80, 300]);
  }

  function screenRun() {
    var r = S.run, st = r.steps[r.i];
    if (r.fini) {
      return '<div class="screen run fin">' +
        '<div class="hero center" style="align-items:center"><div class="confetti" aria-hidden="true">' + (forme() ? "🎉" : "🏀") + '</div><h1>Séance terminée\u00a0!</h1>' +
        '<p class="muted">' + esc(r.seance.nom) + ' · ' + Math.max(1, Math.round(activeSec() / 60)) + ' min' + (r.kind === "courte" ? " · version courte" : "") + '</p></div>' +
        '<h2 class="center">C\'était comment ?</h2>' +
        '<div class="choix">' + RESSENTIS.map(function (x) {
          return '<button data-action="saveRun" data-v="' + x[0] + '"><span class="emoji-big">' + x[1] + '</span> ' + esc(x[2]) + '</button>';
        }).join("") + '</div></div>';
    }
    // 3 écrans, lisibles téléphone posé par terre :
    //   AVANT   (bleu)   : on apprend le geste, dessins départ/arrivée, étapes, piège à éviter
    //   PENDANT (orange) : dessin, chrono géant, un seul rappel à la fois
    //   REPOS   (bleu)   : chrono géant et l'exercice suivant
    var go = st.type === "go", next = null;
    for (var j = r.i + 1; j < r.steps.length; j++) { if (r.steps[j].type === "go") { next = r.steps[j]; break; } }
    var gos = r.steps.filter(function (x) { return x.type === "go"; }).length;
    var done = r.steps.slice(0, r.i + (go ? 1 : 0)).filter(function (x) { return x.type === "go"; }).length;
    var shown = go ? st : next || st, ex = SE.EXERCICES[shown.ex];
    var haut = '<div class="run-haut"><button class="rond" data-action="stopRun" aria-label="Arrêter">✕</button>' +
      '<div class="jauge"><i style="width:' + Math.round(100 * done / gos) + '%"></i></div><b>' + (go ? done : done + 1) + '/' + gos + '</b></div>';
    var titre = '<h1 class="run-titre">' + esc(ex.nom) + (shown.precision ? '<small>' + esc(shown.precision) + '</small>' : "") + '</h1>';
    var temps = fmt(Math.ceil(remaining() / 1000));
    var chrono = '<div id="chrono" class="geant' + (temps.length > 2 ? " long" : "") + '">' + temps + '</div><div class="barre-temps"><i id="barre" style="width:' + resteEnPct() + '%"></i></div>';
    var passer = '<button class="btn secondaire etroit" data-action="skipRun" aria-label="Passer">⏭</button>';

    // AVANT : au départ, pour chaque nouveau geste, et quand on met en pause pour relire
    if (st.type === "pret" || st.nouveau || r.pausedAt) {
      return '<div class="screen run plein avant">' + haut + titre + (ex.clair ? '<p class="clair">' + esc(ex.clair) + '</p>' : "") +
        '<div class="duo' + (ex.poses.length < 2 ? " seul" : "") + '">' + (ex.poses.length < 2 ? '<div class="cadre">' + SE.figure(shown.ex, 150) + '</div>'
          : '<div class="cadre"><span>Départ</span>' + SE.figure(shown.ex, 150, 0) + '</div><div class="cadre"><span>Arrivée</span>' + SE.figure(shown.ex, 150, 1) + '</div>') + '</div>' +
        '<ol class="etapes-geste">' + ex.consignes.map(function (c, i) { return '<li><b>' + (i + 1) + '</b><span>' + esc(c) + '</span></li>'; }).join("") +
        '<li class="attention"><b>!</b><span>' + esc(ex.piege) + '</span></li></ol>' + (ex.fois ? '<p class="fois-geste">Vise ' + esc(ex.fois) + '</p>' : "") +
        '<div class="spacer"></div>' +
        (r.attente ? '<button class="btn noir" data-action="pauseRun">J\'ai compris, go</button>'
          : r.pausedAt ? '<div class="run-boutons"><button class="btn noir" data-action="pauseRun">▶ Reprendre</button>' + passer + '</div>'
          : '<div class="run-boutons"><button class="btn secondaire etroit" data-action="pauseRun" aria-label="Pause">❚❚</button>' +
            '<button class="btn noir" data-action="skipRun">Prêt · <span id="chrono">' + temps + '</span></button></div>') + '</div>';
    }

    // PENDANT
    if (go) {
      var m = numeroMot();
      return '<div class="screen run plein go">' + haut + titre +
        (ex.signaux ? '<div class="signal" id="signal" aria-live="assertive">' + esc(r.signal || "👀") + '</div>' : '<div class="cadre souple">' + SE.figure(st.ex, 240) + '</div>') +
        chrono + '<div class="mot" id="mot" data-i="' + m + '">' + esc(ex.mots[m]) + '</div>' +
        '<div class="bande-points" aria-hidden="true">' + ex.mots.map(function (x, i) { return '<i class="' + (i === m ? "on" : "") + '"></i>'; }).join("") + '</div>' +
        '<div class="run-boutons"><button class="btn secondaire" data-action="pauseRun">❚❚ Pause</button>' + passer + '</div></div>';
    }

    // REPOS
    return '<div class="screen run plein repos"><h1 class="hidden">Repos</h1>' + haut + '<p class="run-titre">Souffle</p>' + chrono +
      '<p class="ensuite-mot">Ensuite</p><div class="cadre souple">' + SE.figure(shown.ex, 200) + '</div>' + titre.replace(/h1/g, "h2") +
      '<div class="run-boutons"><button class="btn secondaire etroit" data-action="pauseRun" aria-label="Pause">❚❚</button><button class="btn secondaire" data-action="skipRun">Je suis prêt ⏭</button></div></div>';
  }

  // L'écran des XP gagnés (après une séance guidée ou une saisie libre)
  function screenResult() {
    var r = S.result;
    var before = levelInfo(r.total - r.xp), after = levelInfo(r.total);
    var up = after.level > before.level;
    var e = exig();
    var note = r.note === "plafond_jour" ? "Séance notée, sans XP : " + (e.parJour === 1 ? "une séance par jour rapporte" : e.parJour + " séances par jour rapportent") + " des points. La mobilité, elle, rapporte encore."
      : r.note === "plafond_semaine" ? "Séance notée, sans XP : les " + e.parSemaine + " séances payées de la semaine sont faites. Lundi, ça repart. La mobilité rapporte toujours."
      : r.note === "plafond_mobilite" ? "Séance notée. Deux mobilités par jour rapportent des XP, tu les as déjà. Respect pour le sérieux !"
      : null;
    return '<div class="screen resultat">' +
      '<div class="spacer"></div>' +
      '<div class="xp-pop ' + (r.xp ? "" : "zero") + '">+' + r.xp + ' XP</div>' +
      (up ? '<div class="card jaune tilt-r center level-up"><p class="tag bleu" style="margin:0 0 6px">Niveau ' + after.level + '</p><h2 style="margin:0">' + esc(titre(after.level)) + '</h2></div>' : "") +
      '<div class="card"><div class="niveau-ligne"><div class="niveau-rond">' + after.level + '</div><div style="flex:1">' +
      '<b class="niveau-titre">' + esc(titre(after.level)) + '</b>' +
      '<div class="jauge xp"><i id="xp-barre" data-to="' + Math.max(3, Math.round(100 * after.into / after.need)) + '" style="width:' + (up ? 3 : Math.max(3, Math.round(100 * before.into / before.need))) + '%"></i></div>' +
      '<p class="muted" style="margin:4px 0 0">' + after.into + ' / ' + after.need + ' XP</p></div></div></div>' +
      (note ? '<div class="card jaune"><p style="margin:0">' + esc(note) + '</p></div>' : '<p class="center fin-phrase">' + esc(r.phrase) + '</p>') +
      (r.bonus && xpMobilite() ? '<div class="card bonus-mob"><p style="margin:0 0 4px"><b>🧘 Enchaîne ' + SE.minutes(SE.get(r.bonus), myLevel()) + ' min de mobilité ?</b></p>' +
        '<p class="muted" style="margin:0 0 10px;color:#111">Des mouvements doux pour finir : <b>+' + xpMobilite() + ' XP en plus</b>.</p>' +
        '<button class="btn jaune" data-action="startBonus" data-id="' + r.bonus + '">Go mobilité</button></div>' : "") +
      '<div class="spacer"></div>' +
      '<button class="btn' + (r.bonus && xpMobilite() ? ' secondaire' : '') + '" data-action="closeResult">Retour à l\'accueil</button></div>';
  }

  // Historique : mes dernières séances (on peut effacer une erreur)
  function screenHistorique() {
    var list = S.acts.slice(0, 30);
    return '<button class="lien" style="align-self:flex-start;padding-left:0" data-action="goto" data-to="#/moi">← Retour</button>' +
      '<h1>Mes séances</h1>' +
      (list.length ? '<div class="choix">' + list.map(function (a) {
        var d = new Date(a.done_at);
        var jour = d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
        return '<div class="card histo">' + pilTag(a.pillar) +
          '<div class="histo-txt"><b>' + esc(a.title) + '</b><span class="muted">' + esc(jour) + ' · ' + a.minutes + ' min' +
          (a.distance_km ? ' · ' + String(a.distance_km).replace(".", ",") + ' km' : "") + (a.kind === "courte" ? " · courte" : "") + '</span></div>' +
          '<b class="histo-xp">+' + a.xp + '</b>' +
          '<button class="rond petit" data-action="delAct" data-id="' + a.id + '" aria-label="Effacer">✕</button></div>';
      }).join("") + '</div>' : '<div class="card"><p style="margin:0"><b>Rien pour l\'instant.</b> Le canapé mène 1-0.</p></div>');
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
    avatarGenre: function (el) {
      if (AV.estFemme(S.draft.avatar) === !!el.dataset.v) return;
      S.draft.avatar = AV.random(!!el.dataset.v);
      document.getElementById("createur").innerHTML = builderHTML();
    },
    avatarRandom: function () {
      S.draft.avatar = AV.random(AV.estFemme(S.draft.avatar));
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
      if (!confirm("Retirer " + (m ? m.profile.pseudo : "cette personne") + " de l'équipe ?")) return;
      return busy(el, function () {
        return sb.from("team_members").delete().eq("team_id", S.team.id).eq("user_id", el.dataset.user)
          .then(ok).then(function () { S.draft.openMember = null; toast("C'est fait, retiré de l'équipe."); location.hash = "#/coach"; return reload(); });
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
    couleurEquipe: function (el) {
      var v = el.dataset.v;
      return busy(el, function () {
        return sb.from("teams").update({ couleur: v }).eq("id", S.team.id).then(ok).then(function () { S.couleur = v; surPlace(); });
      });
    },
    ouvrirMatch: function () { S.draft.matchOuvert = !S.draft.matchOuvert; surPlace(); },
    coachVue: function (el) { S.coachVue = el.dataset.v; surPlace(); },
    coachPlus: function () { S.draft.coachMax = (S.draft.coachMax || 15) + 15; surPlace(); },
    newCoachCode: function (el) {
      if (!confirm("Créer un nouveau code coach ? L'ancien ne marchera plus.")) return;
      return busy(el, function () {
        return sb.rpc("regenerate_coach_code", { p_team: S.team.id }).then(ok)
          .then(function () { toast("Nouveau code coach prêt."); return reload(); });
      });
    },
    newCode: function (el) {
      if (!confirm("Créer un nouveau code ? L'ancien ne marchera plus.")) return;
      return busy(el, function () {
        return sb.rpc("regenerate_invite_code", { p_team: S.team.id }).then(ok)
          .then(function () { toast("Nouveau code prêt."); return reload(); });
      });
    },

    // --- Séances et XP (palier 2) ---
    back: function (el) { if (history.length > 1) history.back(); else location.hash = el.dataset.to || "#/seances"; },
    filtre: function (el) { S.draft.filtre = el.dataset.v; render(); },
    flemme: function () { S.draft.flemme = !S.draft.flemme; render(); },
    report: function () {
      store.set("report." + S.user.id, todayKey());
      S.draft.flemme = false;
      toast("Reporté à demain. Le canapé jubile.");
      render();
    },
    startSession: function (el) {
      if (S.p2missing) { toast("Mise à jour de la base à faire.", true); return; }
      var p = { id: el.dataset.id, court: el.dataset.court === "1" };
      if (S.checkins[S.user.id]) { startRun(p.id, p.court); return; }
      S.draft = { pending: p };    // d'abord la forme du jour
      render();
    },
    cancelStart: function () { S.draft = {}; render(); },
    checkin: function (el) {
      var v = Number(el.dataset.v);
      return busy(el, function () {
        return sb.rpc("checkin", { p_team: S.team.id, p_fatigue: v }).then(ok).then(function () {
          S.checkins[S.user.id] = { user_id: S.user.id, fatigue: v };
          var p = S.draft.pending;
          if (v >= 4 && !p.court) { p.fatigue = true; render(); return; }
          startRun(p.id, p.court);
        });
      });
    },
    goFatigue: function (el) {
      var p = S.draft.pending, mode = el.dataset.mode;
      if (mode === "court") startRun(p.id, true);
      else if (mode === "mobilite") startRun(suggestion().id, false);
      else startRun(p.id, p.court);
    },
    vracAsk: function () { S.draft = { vrac: true }; render(); },
    vracCancel: function () { S.draft = {}; render(); },
    vracOn: function (el) {
      return busy(el, function () {
        return sb.rpc("set_unavailable", { p_team: S.team.id, p_on: true }).then(ok).then(function () {
          S.draft = {}; toast("Pause activée. Soigne-toi.");
          if (location.hash !== "#/seance") location.hash = "#/seance";
          return reload();
        });
      });
    },
    vracOff: function (el) {
      return busy(el, function () {
        return sb.rpc("set_unavailable", { p_team: S.team.id, p_on: false }).then(ok).then(function () {
          toast("Bon retour ! Vas-y doucement."); return reload();
        });
      });
    },
    pauseRun: function () {
      var r = S.run, now = Date.now();
      if (r.pausedAt) { r.paused += now - r.pausedAt; r.stepStart += now - r.pausedAt; r.pausedAt = null; r.attente = false; garderEcranAllume(); }
      else r.pausedAt = now;
      render();
    },
    skipRun: function () {
      var r = S.run, avant = peutEtreComplete();
      nextStep(true);
      // On prévient une fois, gentiment, quand la séance bascule en version courte
      if (S.run && !S.run.fini && avant && !peutEtreComplete() && !r.court && r.seance.pilier !== "mobilite" && !r.prevenu) {
        r.prevenu = true;
        toast("Tu as passé pas mal d'exercices : celle-ci comptera en version courte (30 XP). Pas grave, c'est déjà ça !", false, 6000);
      }
      render();
    },
    stopRun: function () {
      var r = S.run, part = activeSec() / r.plannedSec;
      if (part >= 0.5) {
        if (!confirm("Arrêter ici ? Tu as fait plus de la moitié : elle compte en version courte.")) return;
        finishRun(true); render(); return;
      }
      if (!confirm("Arrêter la séance ? Elle ne comptera pas.")) return;
      clearInterval(tickTimer); tickTimer = null; lacherEcran();
      S.run = null; render();
    },
    saveRun: function (el) {
      var r = S.run, v = Number(el.dataset.v);
      return busy(el, function () {
        return sb.rpc("log_activity", {
          p_team: S.team.id, p_kind: r.kind, p_session: r.seance.id, p_pillar: r.seance.pilier, p_title: r.seance.nom,
          p_minutes: Math.max(1, Math.round(activeSec() / 60)), p_distance: null, p_ressenti: v
        }).then(function (res) {
          if (res.error && /DOUBLON/.test(res.error.message || "")) { S.run = null; toast("Déjà enregistrée, c'est bon !"); return reload(); }
          var data = ok(res);
          var offre = (r.kind === "guidee" || r.kind === "courte") && (r.seance.pilier === "renfo" || r.seance.pilier === "cardio")
            ? (r.seance.pilier === "renfo" ? "B1" : "B2") : null;
          S.run = null;
          S.result = { xp: data.xp, note: data.note, total: data.total, bonus: offre,
                       phrase: r.seance.pilier === "mobilite" && data.xp ? PHRASES_MOBILITE[Math.floor(Math.random() * PHRASES_MOBILITE.length)] : FIN_PHRASES[Math.floor(Math.random() * FIN_PHRASES.length)] };
          return reload();
        });
      });
    },
    startBonus: function (el) { S.result = null; startRun(el.dataset.id, false); },
    closeResult: function () { S.result = null; location.hash = "#/vestiaire"; render(); },
    libreSet: function (el) {
      var d = S.draft, k = el.dataset.k, v = el.dataset.v;
      var dist = document.querySelector('input[name="distance"]');
      d.distTapee = dist ? dist.value : d.distTapee;      // sinon la distance s'efface au toucher suivant
      if (k === "duree" || k === "ressenti") v = Number(v);
      d[k] = v;
      if (k === "sport") { var x = LIBRES.filter(function (l) { return l[0] === v; })[0]; d.pilier = x && x[1]; }
      surPlace();
    },
    regSet: function (el) {
      var r = S.draft.reg, k = el.dataset.k, v = el.dataset.v;
      if (k === "exigence") r.exigence = v;
      if (k === "match") r.match = v ? Number(v) : null;
      if (k === "days") { var j = Number(v), i = r.days.indexOf(j); if (i >= 0) r.days.splice(i, 1); else r.days.push(j); r.days.sort(); }
      var y = window.scrollY; render(); window.scrollTo(0, y);
    },
    saveReglages: function (el) {
      var r = S.draft.reg;
      return busy(el, function () {
        return sb.rpc("set_team_settings", { p_team: S.team.id, p_exigence: r.exigence, p_training_days: r.days, p_match_day: r.match })
          .then(ok).then(function () {
            S.draft = {}; toast("C'est réglé.");
            if (/^#\/coach\/(exigence|jours)$/.test(location.hash)) location.hash = forme() ? "#/coach" : "#/coach/reglages";
            return reload();
          });
      });
    },
    weekMatch: function (el) {
      var v = el.dataset.v ? Number(el.dataset.v) : null;
      return busy(el, function () {
        var req = S.p4missing ? sb.rpc("set_week_match", { p_team: S.team.id, p_day: v })
          : sb.rpc("set_match_week", { p_team: S.team.id, p_monday: dateKey(weekStart()), p_day: v, p_habituel: false });
        return req.then(ok).then(function () {
          toast(v ? "Match " + JOURS[v].toLowerCase() + ", c'est noté." : "Pas de match cette semaine, c'est noté.");
          S.draft.matchOuvert = false;                          // le choix est fait : la ligne se replie
          var y = window.scrollY; return reload().then(function () { window.scrollTo(0, y); });
        });
      });
    },
    // Calendrier des matchs : une semaine à la fois (v = jour, "" = pas de match, "hab" = comme d'habitude)
    matchWeek: function (el) {
      var v = el.dataset.v, hab = v === "hab";
      return busy(el, function () {
        return sb.rpc("set_match_week", { p_team: S.team.id, p_monday: el.dataset.monday, p_day: hab || !v ? null : Number(v), p_habituel: hab })
          .then(ok).then(function () { var y = window.scrollY; return reload().then(function () { window.scrollTo(0, y); }); });
      });
    },
    // --- Version 6.1 : la présence ---
    repondrePresence: function (el) {
      var day = el.dataset.day, rep = el.dataset.v;
      return busy(el, function () {
        return sb.rpc("answer_presence", { p_team: S.team.id, p_day: day, p_reponse: rep }).then(ok).then(loadPresence).then(function () {
          // Blessé : on propose « en vrac », sans jamais l'imposer
          S.draft.proposeVrac = rep === "blesse" && !isVrac() ? day : null;
          toast(rep === "oui" ? "C'est noté, à " + (day === todayKey() ? "tout à l'heure" : JOURS[weekday(jourDe(day))].toLowerCase()) + " !" : rep === "blesse" ? "C'est noté. Bien vu de venir quand même." : "C'est noté. On fera sans toi.");
          surPlace();
        });
      });
    },
    ouvrirReponse: function (el) { S.draft.repondre = S.draft.repondre === el.dataset.day ? null : el.dataset.day; surPlace(); },
    passerVrac: function () { S.draft.proposeVrac = null; surPlace(); },
    marquerVenu: function (el) {
      return busy(el, function () {
        return sb.rpc("set_venu", { p_team: S.team.id, p_user: el.dataset.user, p_day: el.dataset.day, p_venu: el.dataset.v === "1" })
          .then(ok).then(loadPresence).then(surPlace);
      });
    },
    ouvrirRdv: function (el) { S.draft.rdv = S.draft.rdv === el.dataset.day ? null : el.dataset.day; surPlace(); },
    annulerRdv: function (el) {
      var oui = el.dataset.v === "1", day = el.dataset.day;
      if (oui && !confirm("Annuler ce rendez-vous ?")) return;
      return busy(el, function () {
        return sb.rpc("set_rdv_annule", { p_team: S.team.id, p_from: day, p_to: day, p_annule: oui }).then(ok).then(loadPresence).then(function () {
          S.draft.rdv = null; toast(oui ? "Annulé. Aucun rappel ne partira." : "C'est remis au programme.");
          if (location.hash.indexOf("#/presence/") === 0) location.hash = "#/coach/presence"; else surPlace();
        });
      });
    },
    // --- Palier 5 : le fil et les défis ---
    // --- Version 8.2 : chambrer ---
    rien: function () {},
    chambrer: function (el) { S.draft.reagir = null; S.draft.chambrer = { uid: el.dataset.user, id: Number(el.dataset.id) || null }; surPlace(); },
    fermerChambrer: function () { S.draft.chambrer = null; surPlace(); },
    envoyerVanne: function (el) {
      var uid = el.dataset.user;
      return busy(el, function () {
        return sb.rpc("chambrer", { p_team: S.team.id, p_user: uid, p_code: el.dataset.code }).then(ok).then(loadGroupe).then(function () {
          S.draft.chambrer = null; surPlace(); toast("Envoyé. " + pseudoDe(uid) + " va adorer.");
        }, function (e) {
          S.draft.chambrer = null;
          return loadGroupe().then(function () { surPlace(); toast(errMsg(e), true); });
        });
      });
    },
    ouvrirReagir: function (el) {
      var id = Number(el.dataset.id);
      S.draft.reagir = S.draft.reagir === id ? null : id; surPlace();
    },
    reagir: function (el) {
      var id = Number(el.dataset.id), code = el.dataset.code, fam = el.dataset.fam, uid = S.user.id;
      if (S.reagitEnCours) return;
      S.reagitEnCours = true;
      function aMoi(r) { return r.event_id === id && r.user_id === uid && r.famille === fam; }
      var avant = S.reacts, deja = avant.some(function (r) { return aMoi(r) && r.code === code; });
      // On l'affiche tout de suite, la base suit derrière
      S.reacts = avant.filter(function (r) { return !aMoi(r); });
      if (!deja) S.reacts.push({ event_id: id, user_id: uid, famille: fam, code: code, created_at: new Date().toISOString() });
      S.draft.reagir = null; S.draft.chambrer = null; surPlace();
      return sb.rpc("react", { p_event: id, p_code: code }).then(ok).catch(function (e) {
        S.reacts = avant; surPlace(); toast(errMsg(e), true);
      }).then(function () { S.reagitEnCours = false; });
    },
    filPlus: function (el) {
      return busy(el, function () { S.filMax += 20; return loadGroupe().then(surPlace); });
    },
    // --- Palier 6 : badges et duels ---
    voirBadge: function (el) { S.draft.badge = S.draft.badge === el.dataset.code ? null : el.dataset.code; surPlace(); },
    choisirDuel: function () { S.draft.duel = true; render(); window.scrollTo(0, 0); },
    duelRetour: function () { S.draft.duel = null; render(); },
    lancerDuel: function (el) {
      var uid = el.dataset.user;
      if (!confirm("Défier " + pseudoDe(uid) + " jusqu'à dimanche soir ? C'est ton seul duel à lancer cette semaine.")) return;
      return busy(el, function () {
        return sb.rpc("launch_duel", { p_team: S.team.id, p_opponent: uid }).then(ok).then(function () {
          S.draft.duel = null; toast("Défi envoyé à " + pseudoDe(uid) + ". Prépare les mouchoirs.");
          if (location.hash !== "#/defis") location.hash = "#/defis";
          return rafraichir().then(function () { render(); });
        }).catch(function (e) { return rafraichir().then(function () { render(); toast(errMsg(e), true); }); });
      });
    },
    repondreDuel: function (el) {
      var oui = !!el.dataset.ok;
      return busy(el, function () {
        return sb.rpc("answer_duel", { p_duel: el.dataset.id, p_ok: oui }).then(ok).then(function () {
          toast(oui ? "Duel accepté. Au charbon !" : "C'est noté, pas de duel.");
        }, function (e) { toast(errMsg(e), true); }).then(rafraichir).then(surPlace);
      });
    },
    retirerDuel: function (el) {
      if (!confirm("Retirer l'invitation ?")) return;
      return busy(el, function () { return sb.rpc("leave_duel", { p_duel: el.dataset.id }).then(ok).then(function () { toast("Invitation retirée."); }, function (e) { toast(errMsg(e), true); }).then(rafraichir).then(surPlace); });
    },
    choisirDefi: function (el) {
      var m = modeleDefi(el.dataset.k), fin = dimanches()[0];
      S.draft.defi = { key: m.key, fin: fin, target: cibleDefi(m, fin) }; render();
    },
    defiRetour: function () { S.draft.defi = null; render(); },
    defiCible: function (el) {
      var f = S.draft.defi, m = modeleDefi(f.key), max = m.metric === "joueurs" ? S.members.length : 20000;
      f.target = Math.min(max, Math.max(1, f.target + Number(el.dataset.v) * m.pas)); surPlace();
    },
    defiFin: function (el) {
      var f = S.draft.defi; f.fin = el.dataset.v; f.target = cibleDefi(modeleDefi(f.key), f.fin); surPlace();
    },
    lancerDefi: function (el) {
      var f = S.draft.defi, m = modeleDefi(f.key);
      return busy(el, function () {
        return sb.rpc("launch_challenge", { p_team: S.team.id, p_key: m.key, p_title: fem(m.nom), p_metric: m.metric, p_pillar: m.pilier, p_target: f.target, p_ends_on: f.fin })
          .then(ok).then(function () { S.draft.defi = null; toast("Défi lancé. Tous au charbon !"); return reload(); });
      });
    },
    annulerDefi: function (el) {
      if (!confirm("Annuler ce défi ? Il disparaît pour toute l'équipe. Les séances et les XP restent.")) return;
      return busy(el, function () {
        return sb.rpc("cancel_challenge", { p_team: S.team.id }).then(ok).then(function () { toast("Défi annulé."); return reload(); });
      });
    },
    npSet: function (el) { S.draft.np = S.draft.np || prefs(); S.draft.np[el.dataset.k] = el.dataset.v; var y = window.scrollY; render(); window.scrollTo(0, y); },
    saveNotifPrefs: function (el) {
      var np = S.draft.np || prefs();
      return busy(el, function () {
        return sb.rpc("save_notif_prefs", { p_mode: np.mode, p_rappel: np.rappel, p_mobilite: np.mobilite || null }).then(ok).then(function () {
          S.draft.np = null; toast(np.mode === "aucune" ? "Enregistré. Pense à revenir !" : "C'est réglé !"); location.hash = "#/moi"; return reload();
        });
      });
    },
    testNotif: function (el) {
      return busy(el, function () {
        return sb.rpc("send_test_notif").then(ok).then(function (r) {
          toast(r === "ok" ? "Envoyée ! Elle arrive dans quelques secondes." : r === "attends" ? "Une par minute, patience 😉" : "Pas encore branché : le coach doit finir la mise à jour (clé OneSignal).", r === "pas_de_cle");
          return loadNotifs();
        });
      });
    },
    clearNotifs: function (el) {
      if (!confirm("Effacer toutes tes notifications ?")) return;
      return busy(el, function () {
        return sb.rpc("clear_notifs").then(ok).then(function () { S.notifs = []; badgeAppli(); render(); });
      });
    },
    saveNote: function (el) {
      var uid = el.dataset.user, txt = (document.getElementById("note") || {}).value || "";
      return busy(el, function () {
        return sb.rpc("save_coach_note", { p_team: S.team.id, p_user: uid, p_note: txt }).then(ok).then(function () {
          S.draft.noteFor = null; toast("Note enregistrée."); return reload();
        });
      });
    },
    delAct: function (el) {
      if (!confirm("Effacer cette séance ? Ses XP partent avec.")) return;
      return busy(el, function () {
        return sb.from("activities").delete().eq("id", el.dataset.id).then(ok).then(function () { toast("Séance effacée."); return reload(); });
      });
    }
  };

  // Formulaires (quand on appuie sur le bouton principal d'un écran de saisie)
  var FORMS = {
    // Version 6.1 : les heures habituelles et les résumés (coach)
    rdvReglages: function (f) {
      var h = {}; ((S.cfg && S.cfg.training_days) || []).forEach(function (j) { if (f["t" + j].value) h[j] = f["t" + j].value; });
      return sb.rpc("set_rdv_reglages", { p_team: S.team.id, p_entrainement: h, p_match: f.match.value || null, p_resume_entrainement: f.re.value || "12:00", p_resume_match: f.rm.value || "20:00" })
        .then(ok).then(loadPresence).then(function () { toast("C'est réglé."); surPlace(); });
    },
    rdvHeure: function (f) {
      return sb.rpc("set_rdv_heure", { p_team: S.team.id, p_day: f.dataset.day, p_heure: f.heure.value || null })
        .then(ok).then(loadPresence).then(function () { S.draft.rdv = null; toast("Heure enregistrée."); surPlace(); });
    },
    rdvVacances: function (f) {
      var du = f.du.value, au = f.au.value;
      if (!du || !au || au < du) { toast("Choisis deux dates, dans l'ordre.", true); return; }
      if (!confirm("Annuler tous les entraînements et matchs du " + jourLong(du) + " au " + jourLong(au) + " ?")) return;
      return sb.rpc("set_rdv_annule", { p_team: S.team.id, p_from: du, p_to: au, p_annule: true }).then(ok).then(function (n) {
        return loadPresence().then(function () { toast(n ? pluriel(n, "date") + " annulée" + (n > 1 ? "s" : "") + "." : "Rien à annuler entre ces deux dates."); surPlace(); });
      });
    },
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
      var prenom = f.first_name.value.trim();
      if (pseudo.length < 2) { toast("Surnom : 2 lettres minimum.", true); return; }
      if (!prenom) { toast("Ton prénom, s'il te plaît.", true); return; }
      if (!S.draft.avatar) { toast("Choisis ta tête !", true); return; }
      var editing = !!S.profile;
      return sb.from("profiles").upsert({ id: S.user.id, pseudo: pseudo.slice(0, 20), first_name: prenom.slice(0, 30), avatar: AV.code(AV.parse(S.draft.avatar)), updated_at: new Date().toISOString() })
        .then(ok).then(function () {
          S.draft = {};
          if (editing) { location.hash = "#/moi"; toast("Profil enregistré."); }
          return reload();
        });
    },
    createTeam: function (f) {
      var team = f.team.value.trim();
      if (!team) { toast("Donne un nom à l'équipe.", true); return; }
      if (store.get("intent") === "cheffe") {
        return sb.rpc("create_team_femmes", { p_team_name: team.slice(0, 40) }).then(ok).then(function () {
          store.del("intent"); store.del("femmes");
          return loadAll().then(function () { S.draft = { justCreated: true }; render(); });
        });
      }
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
        store.del("code"); store.del("intent"); store.del("femmes");
        toast(res.role === "coach" ? "Bienvenue coach, chez " + res.team_name + " !" : "Bienvenue chez " + res.team_name + " !");
        return reload();
      });
    },
    // Saisie libre (palier 2)
    libre: function (f) {
      var d = S.draft;
      var min = d.duree || 30;
      if (!d.sport) { toast("Dis ce que tu as fait.", true); return; }
      if (!d.pilier) { toast("Choisis cardio, renfo ou mobilité.", true); return; }
      if (!min || isNaN(min) || min < 5 || min > 300) { toast("Durée entre 5 et 300 minutes.", true); return; }
      var dist = null;
      if (f.distance && f.distance.value.trim()) {
        dist = Math.round(Number(f.distance.value.trim().replace(",", ".")) * 100) / 100;
        if (isNaN(dist) || dist <= 0 || dist > 100) { toast("Distance entre 0 et 100 km.", true); return; }
      }
      if (!d.ressenti) { toast("Dis comment c'était.", true); return; }
      return sb.rpc("log_activity", {
        p_team: S.team.id, p_kind: "libre", p_session: null, p_pillar: d.pilier, p_title: d.sport,
        p_minutes: min, p_distance: dist, p_ressenti: d.ressenti
      }).then(ok).then(function (data) {
        S.draft = {};
        S.result = { xp: data.xp, note: data.note, total: data.total, phrase: FIN_PHRASES[Math.floor(Math.random() * FIN_PHRASES.length)] };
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
    if (!S.profile || !S.profile.first_name) return "profil";   // les comptes d'avant la 1.2 donnent leur prénom
    if (!S.team) return "equipe";
    if (S.draft.justCreated && !S.draft.shareDone) return "partage";
    // Le coach principal règle exigence et calendrier une fois (palier 2)
    if (S.isAdmin && !S.p2missing && S.cfg && !S.cfg.settings_at) return "calendrier";
    if (!S.priv || !S.priv.level) return "niveau";
    if (!forme() && !S.health && !store.get("health." + S.user.id)) return "sante";
    var ns = notifStatus();
    if (ns === "default" && !store.get("notifs." + S.user.id)) return "notifs";
    return null;
  }

  // Redessine sans bouger la page
  function surPlace() {
    var y = window.scrollY, b = app.querySelector(".slides"), x = b ? b.scrollLeft : 0;
    render(); window.scrollTo(0, y);
    if (x && (b = app.querySelector(".slides"))) b.scrollLeft = x;
  }

  // Palier 6 : l'accueil, les défis et le classement se remettent à jour tout seuls,
  // toutes les 30 secondes quand l'appli est ouverte, et dès qu'on y revient.
  // Rien ne bouge à l'écran s'il n'y a rien de nouveau.
  var RAFRAICHIR = 30000, dernierTour = Date.now(), enCours = false;
  function calme() {
    return S.ready && S.user && S.team && !S.error && !S.p2missing && !S.run && !S.result && !pendingStep() &&
      !S.draft.defi && !S.draft.duel && !S.draft.reagir && !S.draft.chambrer && !S.draft.repondre && !S.draft.vrac && !S.draft.pending && !S.reagitEnCours && !app.querySelector("button[disabled]") &&
      !P7.occupe() &&
      /^#\/(vestiaire|equipe|buvette|defis|classement|presence|presence\/[0-9-]+|treve|bilan|coach\/bilan|coach\/bilan\/[a-z]+|coach\/objectifs|coach\/treve)?$/.test(location.hash || "#/");
  }
  function rafraichir() {
    dernierTour = Date.now();
    return Promise.all([loadGroupe(), S.p6missing ? null : loadPalier6(), S.presMissing ? null : loadPresence(), S.p4missing ? null : loadNotifs(), S.p7missing ? null : P7.charger(), loadNiveaux()]);
  }
  function photo() { return JSON.stringify([S.groupe, S.fil, S.vannes, S.reacts, S.duels, S.bonus, S.levels, S.presence, S.p7, nonLues(), notifsEquipe().length]); }
  function tour() {
    if (enCours || document.visibilityState !== "visible" || Date.now() - dernierTour < RAFRAICHIR - 1000 || !calme()) return;
    var avant = photo(), qui = S.user.id;
    enCours = true;
    rafraichir().then(function () { if (S.user && S.user.id === qui && calme() && photo() !== avant) surPlace(); })
      .catch(function () {}).then(function () { enCours = false; });
  }
  setInterval(tour, RAFRAICHIR);
  document.addEventListener("visibilitychange", tour);

  function render() {
    var hash = location.hash || "#/";
    var html, p7, accent = "var(--orange)";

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
      else if (step === "calendrier") { html = screenReglages(true); accent = "var(--jaune)"; }
      else if (step === "niveau") html = screenQuestion();
      else if (step === "sante") html = screenHealth(false);
      else if (step === "notifs") html = screenNotifs();
      // Palier 2 : séance en cours, écran des XP, en vrac, forme du jour (par-dessus tout le reste)
      else if (S.run) { html = screenRun(); accent = "var(--" + SE.PILIERS[S.run.seance.pilier].couleur + ")"; }
      else if (S.result) { html = screenResult(); accent = "var(--jaune)"; }
      else if (S.draft.vrac) { html = screenVrac(); accent = "var(--bleu)"; }
      else if (S.draft.pending) html = S.draft.pending.fatigue ? screenFatigue() : screenCheckin();
      else if ((p7 = !S.p2missing && P7.ecran(hash))) { html = p7.html; accent = p7.accent; }
      else if (forme() && S.role === "coach" && /^#\/coach/.test(hash) && (hash !== "#/coach/exigence" || S.p2missing)) { html = screenCheffe(); accent = "var(--bleu)"; }
      else if (hash === "#/coach" && S.role === "coach") { html = screenCoach(); accent = "var(--bleu)"; }
      else if (hash === "#/coach/matchs" && S.role === "coach" && !S.p4missing) { html = screenCalendrier(); accent = "var(--jaune)"; }
      else if (hash === "#/coach/presence" && S.role === "coach" && S.presence) { html = screenPresenceCoach(); accent = "var(--bleu)"; }
      else if (hash === "#/coach/rdv" && S.role === "coach" && S.presence) { html = screenRdv(); accent = "var(--jaune)"; }
      else if (hash === "#/coach/reglages" && S.role === "coach") { html = screenReglagesEquipe(); accent = "var(--bleu)"; }
      else if (/^#\/coach\/(exigence|jours)$/.test(hash) && S.role === "coach" && !S.p2missing) { html = screenReglages(false, hash.slice(8)); accent = "var(--jaune)"; }
      else if (hash === "#/coach/inviter" && S.role === "coach") { html = screenInviter(); accent = "var(--jaune)"; }
      else if (hash === "#/coach/adjoint" && S.isAdmin && S.coachCode) { html = screenAdjoint(); accent = "var(--bleu)"; }
      else if (hash.indexOf("#/coach/joueur/") === 0 && S.role === "coach" && !S.p2missing) { html = screenFiche(hash.slice(15)); accent = "var(--bleu)"; }
      else if (hash === "#/moi/profil") html = screenProfile(true);
      else if (hash === "#/moi/sante" && !forme()) { html = screenHealth(true); accent = "var(--jaune)"; }
      else {
        var tabId = hash.replace("#/", "");
        var body = null;
        // Les sous-écrans du palier 2 gardent la barre d'onglets
        if (!S.p2missing) {
          if (hash === "#/seances") { tabId = "seance"; body = screenCatalogue(); }
          else if (hash === "#/seance/libre") { tabId = "seance"; body = screenLibre(); }
          else if (hash.indexOf("#/seance/") === 0) { tabId = "seance"; body = screenDetail(decodeURIComponent(hash.slice(9))); }
          else if (hash === "#/classement" && !S.p5missing) { tabId = "equipe"; body = screenClassement(); }
          else if (hash === "#/buvette") tabId = "equipe";
          else if (hash === "#/presence" && S.presence) { tabId = "vestiaire"; body = screenPresence(); }
          else if (hash.indexOf("#/presence/") === 0 && S.presence) { tabId = "vestiaire"; body = screenRdvDetail(hash.slice(11)); }
          else if (hash === "#/xp" && !S.p6missing) { tabId = "moi"; body = screenXp(); }
          else if (hash.indexOf("#/badges/") === 0 && !S.p6missing) { tabId = "equipe"; body = screenBadges(hash.slice(9)); }
          else if (hash.indexOf("#/joueur/") === 0 && !S.p6missing) { tabId = "equipe"; body = screenJoueur(hash.slice(9)); }
          else if (hash === "#/moi/historique") { tabId = "moi"; body = screenHistorique(); }
          else if (hash === "#/moi/notifs" && !S.p4missing) { tabId = "moi"; body = screenReglagesNotifs(); }
          else if (hash === "#/notifs" && !S.p4missing) { tabId = "moi"; body = screenCloche(); ouvrirCloche(); }
        }
        if (hash === "#/defis") { tabId = "equipe"; body = tabDefis(); }
        if (!/^#\/(equipe|buvette)$/.test(hash)) S.neufs = {};       // on a quitté l'onglet Équipe : plus rien n'est « nouveau »
        var tab = TABS.filter(function (t) { return t.id === tabId; })[0] || TABS[0];
        if (body === null) body = { vestiaire: tabVestiaire, seance: tabSeance, equipe: tabEquipe, moi: tabMoi }[tab.id]();
        accent = tab.accent;
        html = topbar() + '<main class="screen with-tabs">' + body + '</main>' + tabbar(tab.id);
      }
    }
    document.documentElement.style.setProperty("--accent", accent);
    document.documentElement.setAttribute("data-accent", accent.replace(/var\(--|\)/g, ""));
    app.innerHTML = html;
    feminiser(app);
    window.scrollTo(0, 0);
    brancherBande();
    var buv = hash === "#/buvette" && document.getElementById("buvette");
    if (buv) window.scrollTo(0, buv.getBoundingClientRect().top - 76);
    P7.apres();
    // Écran des XP : la barre se remplit sous les yeux
    var bar = document.getElementById("xp-barre");
    if (bar) setTimeout(function () { bar.style.width = bar.dataset.to + "%"; }, 400);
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
      if (params.get("equipe") === "femmes") store.set("femmes", "1"); else store.del("femmes");   // propose les têtes femmes d'entrée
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

  // Palier 7 : on prête nos outils à js/bilans.js, qui rend ses écrans et ses boutons
  var vide = function () { return ""; }, rien = function () { return null; };
  P7vide = {        // équipe femmes, ou js/bilans.js oublié pendant la mise en ligne : l'appli marche sans le palier 7
    charger: rien, ecran: rien, apres: rien, rythme: rien, texteFil: rien, lienFil: rien, occupe: rien, filtrer: function (l) { return l; },
    bande: vide, carteDemande: vide, cartesBande: function () { return []; }, ligneTreve: vide, blocCoach: vide, fiche: vide, boutonsMoi: vide, badgesTreve: vide, ACTIONS: {}, FORMS: {}
  };
  P7plein = !window.TAC_PALIER7 ? P7vide : window.TAC_PALIER7({
    S: S, sb: sb, app: app, store: store, AV: AV, SE: SE, BA: BA, esc: esc, ok: ok, busy: busy, toast: toast, errMsg: errMsg,
    render: render, surPlace: surPlace, reload: reload, logoTac: logoTac, pluriel: pluriel, majuscule: majuscule, jourLong: jourLong,
    dateKey: dateKey, addDays: addDays, weekStart: weekStart, weekday: weekday, todayKey: todayKey,
    joueurs: joueurs, lesCoachs: lesCoachs, membre: membre, enVrac: enVrac, actsOf: actsOf, compteObjectif: compteObjectif,
    matchDayOfWeek: matchDayOfWeek, estAnnule: estAnnule, exigSaison: exigSaison,
    ligneAccueil: ligneAccueil, ligneCoach: ligneCoach, gris: gris, vibre: vibre, garderEcran: garderEcranAllume, lacherEcran: lacherEcran
  });
  P7 = P7plein;
  Object.keys(P7.ACTIONS).forEach(function (k) { ACTIONS[k] = P7.ACTIONS[k]; });
  Object.keys(P7.FORMS).forEach(function (k) { FORMS[k] = P7.FORMS[k]; });

  // C'est parti !
  readInviteFromUrl();
  render();
  sb.auth.getSession().then(function (res) {
    var session = res.data && res.data.session;
    if (S.recovery) return;
    return setUser(session ? session.user : null);
  }).catch(function (e) { S.ready = true; S.error = errMsg(e); render(); });
})();
