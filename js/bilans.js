/* =====================================================================
   TAC : PALIER 7. Les bilans, les objectifs et le mode trêve.
   La base : supabase/palier7.sql. Les dessins des écrans validés : voir README.

   Dans l'ordre de ce fichier :
     1. Ce qui se règle (les 7 tests, les objectifs, le rythme de la trêve)
     2. Petits outils et chargement
     3. Les mesures : elles partent dans la base, même si le réseau du gymnase coupe
     4. Le bilan côté coach : la liste, la saisie, le chrono, le Yo-Yo et la planche
     5. Les résultats et l'objectif du joueur
     6. Les objectifs côté coach
     7. Le mode trêve
     8. Les boutons, et ce que app.js utilise

   app.js appelle TAC_PALIER7(outils) une fois au démarrage et reçoit les écrans.
   ===================================================================== */
window.TAC_PALIER7 = function (A) {
  "use strict";
  var S = A.S, sb = A.sb, esc = A.esc;

  /* =========================================================
     1. CE QUI SE RÈGLE
     ========================================================= */

  // Les 7 tests, dans l'ordre de l'entraînement.
  //   mode    : "pave" (on tape le chiffre), "chrono" (un joueur) ou "groupe" (tous ensemble)
  //   essais  : les cases à remplir ; min / max : hors de là, c'est une faute de frappe
  //   seuil   : à partir de quand c'est un vrai progrès (mêmes règles que tac_progres dans palier7.sql).
  //             Saut et pompes : estimations, à ajuster avec l'expérience.
  var TESTS = [
    { id: "genou", nom: "Genou au mur", sous: "Souplesse de cheville", unite: "cm", mode: "pave", essais: ["Pied gauche", "Pied droit"], min: 0, max: 30, chiffres: 2,
      aide: "Pied à plat, le genou touche le mur. On mesure du gros orteil au mur.", seuil: function () { return 1.5; } },
    { id: "saut", nom: "Saut sans élan", sous: "Puissance des jambes", unite: "cm", mode: "pave", essais: ["Essai 1", "Essai 2", "Essai 3"], min: 50, max: 400, chiffres: 3,
      aide: "Pieds joints, on saute loin devant. On mesure au talon le plus proche du départ.", seuil: function () { return 10; } },
    { id: "navette", nom: "Navette 5-10-5", sous: "Changer de direction", unite: "s", mode: "chrono", essais: ["Essai 1", "Essai 2", "Essai 3"], min: 3, max: 20, chiffres: 4, virgule: true, moins: true,
      aide: "Départ au milieu : 5 m d'un côté, 10 m de l'autre, 5 m pour finir.", seuil: function () { return 0.3; } },
    { id: "pompes", nom: "Pompes", sous: "Par deux", unite: "", mode: "pave", essais: ["Nombre"], min: 0, max: 200, chiffres: 3,
      aide: "Par deux : l'un pousse, l'autre compte. Puis chacun annonce son chiffre.", seuil: function () { return 5; } },
    { id: "planche", nom: "Planche", sous: "Par deux", unite: "s", mode: "groupe", essais: ["Secondes"], min: 1, max: 1800, chiffres: 4,
      aide: "Par deux : l'un tient, l'autre surveille le dos. Lance le chrono, touche celui qui lâche.", seuil: function (v) { return Math.max(10, v * 0.15); } },
    { id: "yoyo", nom: "Yo-Yo", sous: "Tous ensemble", unite: "m", mode: "groupe", essais: ["Distance"], min: 0, max: 3640, chiffres: 4,
      aide: "Aller-retour de 20 m entre deux bips, puis 10 secondes de récup en marchant.", seuil: function (v) { return Math.max(80, v * 0.2); } },
    { id: "lancers", nom: "20 lancers francs", sous: "Juste après le Yo-Yo", unite: "sur 20", mode: "pave", essais: ["Paniers marqués"], min: 0, max: 20, chiffres: 2,
      aide: "Fatigué exprès, comme en fin de match. On compte les paniers marqués.", seuil: function () { return 6; } }
  ];
  function test(id) { return TESTS.filter(function (t) { return t.id === id; })[0]; }

  // Le Yo-Yo (niveau 1) : la vitesse de chaque aller-retour de 40 m, en km/h.
  // 10, 12, 13, 13, trois à 13,5, quatre à 14, puis +0,5 tous les 8.
  var YOYO = (function () {
    var v = [10, 12, 13, 13, 13.5, 13.5, 13.5, 14, 14, 14, 14], x = 14.5;
    while (v.length < 91) { for (var i = 0; i < 8; i++) v.push(x); x += 0.5; }
    var t = 0;
    return v.map(function (k) { var course = 40 / (k / 3.6), b = { v: k, debut: t, course: course }; t += course + 10; return b; });
  })();

  // À lire avant le Yo-Yo. L'appli n'enregistre AUCUNE réponse.
  var SANTE = [
    "Un médecin t'a déjà dit de faire attention à ton cœur, ou à ta tension ?",
    "Tu as mal dans la poitrine, au repos ou à l'effort ?",
    "Tu as eu un malaise ou un gros vertige ces 12 derniers mois ?",
    "Tu as une autre maladie qui dure ?",
    "Tu prends un médicament tous les jours pour ta santé ?",
    "Tu as mal à un os, un muscle ou une articulation, et courir peut l'aggraver ?",
    "Un médecin t'a dit de ne faire du sport que sous surveillance ?"
  ];

  // Les objectifs. compte = le pilier qui le fait avancer ("tirs" = les séances de tirs notées à la main).
  // seances : celles qu'on met en avant sur la page de l'objectif.
  var QUOI = {
    souffle:   { nom: "Souffle",   plus: "plus de souffle",         mot: "cardio",   compte: "cardio",   seances: ["C1", "C5", "C6"] },
    detente:   { nom: "Détente",   plus: "plus de détente",         mot: "renfo",    compte: "renfo",    seances: ["R1", "R7", "R2"] },
    vivacite:  { nom: "Vivacité",  plus: "plus de vivacité",        mot: "cardio",   compte: "cardio",   seances: ["C2", "C3", "C4"] },
    force:     { nom: "Force",     plus: "plus de force",           mot: "renfo",    compte: "renfo",    seances: ["R3", "R5"] },
    gainage:   { nom: "Gainage",   plus: "un gainage en béton",     mot: "renfo",    compte: "renfo",    seances: ["R4", "R5"] },
    chevilles: { nom: "Chevilles", plus: "des chevilles solides",   mot: "mobilité", compte: "mobilite", seances: ["M3", "M9", "M6"] },
    adresse:   { nom: "Adresse",   plus: "plus d'adresse",          mot: "séance de tirs", mots: "séances de tirs", compte: "tirs", seances: [] }
  };
  var TIRS = "Séance de tirs";      // le nom exact dans la saisie libre (LIBRES, app.js)
  function fois(quoi, n) { var q = QUOI[quoi]; return n + " " + (n > 1 ? q.mots || q.mot + "s" : q.mot); }

  // Le rythme par semaine en trêve (mêmes chiffres que tac_rythme dans palier7.sql).
  //   avec = il reste des entraînements ; sans = aucun entraînement, ou l'été
  var RYTHME_TREVE = {
    tranquille: { avec: { renfo: 1, mobilite: 1, cardio: 1 }, sans: { renfo: 1, mobilite: 0, cardio: 2 } },
    serieux:    { avec: { renfo: 2, mobilite: 1, cardio: 1 }, sans: { renfo: 2, mobilite: 0, cardio: 2 } },
    ambition:   { avec: { renfo: 2, mobilite: 1, cardio: 2 }, sans: { renfo: 2, mobilite: 1, cardio: 3 } }
  };
  // Les séances avec des sauts, et celles avec des changements de direction
  var SAUTS = ["R1", "R2", "R7"], APPUIS = ["C2", "C3", "C4"];
  var ETAPES = {
    couper:     { emoji: "🏖️", nom: "Couper",     txt: "Rien d'obligatoire" },
    entretenir: { emoji: "🔥", nom: "Entretenir", txt: "Cardio, renfo et sauts" },
    remonter:   { emoji: "🚀", nom: "Remonter",   txt: "Plus de sauts et d'appuis" }
  };

  /* =========================================================
     2. PETITS OUTILS ET CHARGEMENT
     ========================================================= */
  function charger() {
    return sb.rpc("team_palier7", { p_team: S.team.id }).then(function (res) {
      if (res.error) { if (!S.p7) S.p7missing = true; return; }     // petite coupure : on garde l'écran tel quel
      S.p7missing = false; S.p7 = res.data;
      envoyer();
    });
  }
  function D() { if (!S.draft.p7) S.draft.p7 = {}; return S.draft.p7; }
  function pret() { return !!S.p7 && !S.p7missing; }
  function jours(a, b) { return Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 86400000); }
  function plusJours(iso, n) { return A.dateKey(A.addDays(new Date(iso + "T12:00:00"), n)); }
  function lundi(iso) { return A.dateKey(A.weekStart(new Date(iso + "T12:00:00"))); }
  function dow(iso) { return A.weekday(new Date(iso + "T12:00:00")); }
  function court(iso) { return new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" }); }
  function mois(iso) { return A.majuscule(new Date(iso + "T12:00:00").toLocaleDateString("fr-FR", { month: "long" })); }
  function nombre(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, "\u00a0"); }
  function virg(n, d) { return n.toFixed(d).replace(".", ","); }
  function duree(s) { var m = Math.floor(s / 60), r = Math.round(s % 60); return !m ? r + " s" : m + " min" + (r ? " " + (r < 10 ? "0" : "") + r : ""); }
  function entete(titre, vers, bouton) {
    return '<header class="topbar">' + A.logoTac("mini") + '<div class="team">' + titre + '</div><button class="btn-coach" data-action="goto" data-to="' + vers + '">' + (bouton || "Retour") + '</button></header>';
  }
  function titre(t, sous) { return '<div><h1 style="margin:0">' + t + '</h1>' + (sous ? '<p class="muted" style="margin:6px 0 0">' + sous + '</p>' : "") + '</div>'; }
  function jauge(n, sur) { var p = sur ? Math.min(100, Math.round(100 * n / sur)) : 0; return '<span class="jauge xp" style="display:block">' + (p ? '<i style="width:' + Math.max(4, p) + '%"></i>' : "") + '</span>'; }
  function chips(k, liste, choisi) {
    return '<div class="chips">' + liste.map(function (x) {
      return '<button type="button" class="chip' + (x[0] === choisi ? " on" : "") + '" aria-pressed="' + (x[0] === choisi) + '" data-action="p7Choix" data-k="' + k + '" data-v="' + x[0] + '">' + x[1] + '</button>';
    }).join("") + '</div>';
  }

  /* =========================================================
     3. LES MESURES
     Chaque chiffre est gardé dans le téléphone jusqu'à ce que la base
     l'ait reçu : une coupure de réseau au gymnase ne fait rien perdre.
     ========================================================= */
  var attente = {}, envoi = false;
  try { attente = JSON.parse(A.store.get("mesures") || "{}"); } catch (e) { attente = {}; }
  function garder() { if (Object.keys(attente).length) A.store.set("mesures", JSON.stringify(attente)); else A.store.del("mesures"); }
  function cle(b, u, t) { return b + "|" + u + "|" + t; }

  // La valeur qui compte : le meilleur essai ; pour la cheville, le pied le plus raide
  function valeur(t, essais) {
    var l = essais.filter(function (x) { return x !== null && x !== undefined; }).map(Number);
    return l.length ? Math[t === "navette" || t === "genou" ? "min" : "max"].apply(null, l) : null;
  }
  // { e: essais, v: valeur } ou null si pas fait
  function mesure(b, u, t) {
    var k = cle(b, u, t);
    if (attente.hasOwnProperty(k)) return attente[k].length ? { e: attente[k], v: valeur(t, attente[k]) } : null;
    var m = S.p7.mesures.filter(function (x) { return x.b === b && x.u === u && x.t === t; })[0];
    return m ? { e: m.e, v: Number(m.v) } : null;
  }
  function noter(b, u, t, essais) {
    attente[cle(b, u, t)] = valeur(t, essais) === null ? [] : essais.slice();
    garder(); envoyer();
  }
  function envoyer() {
    var k = Object.keys(attente)[0];
    if (envoi || !k || !S.user || !pret()) return;
    var x = k.split("|"), e = attente[k];
    envoi = true;
    sb.rpc("save_mesure", { p_bilan: x[0], p_user: x[1], p_test: x[2], p_essais: e }).then(function (res) {
      envoi = false;
      if (res.error && !/^(P0001|22|23|42501)/.test(res.error.code || "")) { afficherAttente(); return; }   // pas de réseau : on réessaiera
      if (res.error) A.toast(A.errMsg(res.error), true);
      else {
        S.p7.mesures = S.p7.mesures.filter(function (m) { return !(m.b === x[0] && m.u === x[1] && m.t === x[2]); });
        if (e.length) S.p7.mesures.push({ b: x[0], u: x[1], t: x[2], e: e, v: valeur(x[2], e) });
      }
      if (attente[k] === e) delete attente[k];                       // rien de plus récent n'a été tapé entre-temps
      garder(); afficherAttente(); envoyer();
    }, function () { envoi = false; afficherAttente(); });
  }
  setInterval(envoyer, 8000);
  window.addEventListener("online", envoyer);
  function txtAttente() {
    var n = Object.keys(attente).length;
    return n ? "📶 Pas de réseau. " + A.pluriel(n, "chiffre") + (n > 1 ? " attendent" : " attend") + " dans ton téléphone, rien n'est perdu." : "";
  }
  function afficherAttente() { var z = document.getElementById("p7-attente"); if (z) { z.textContent = txtAttente(); z.hidden = !z.textContent; } }
  // Affiché seulement si l'envoi traîne (sinon on le verrait clignoter à chaque chiffre)
  function zoneAttente() { return '<p id="p7-attente" class="band petit" hidden></p>'; }

  // « 11 cm », « 5,6 s », « 1 min 35 »
  function ecrit(t, v, precis) {
    return t === "navette" ? virg(v, precis ? 2 : 1) + " s" : t === "planche" ? duree(v) : t === "yoyo" ? nombre(v) + " m" : t === "lancers" ? v + " sur 20" : v + (test(t).unite ? " " + test(t).unite : "");
  }

  /* =========================================================
     4. LE BILAN CÔTÉ COACH
     ========================================================= */
  function dernier() { return pret() ? S.p7.bilans[0] || null : null; }
  function faits(b, t) { return A.joueurs().filter(function (m) { return mesure(b.id, m.user_id, t); }).length; }
  function finis(b) { var n = A.joueurs().length; return TESTS.filter(function (t) { return n && faits(b, t.id) >= n; }).length; }
  function commence(b) { return TESTS.some(function (t) { return faits(b, t.id); }); }

  function ecranBilan() {
    var b = dernier(), n = A.joueurs().length, tete = entete("Espace coach", "#/coach");
    if (!b) {
      return tete + '<div class="screen">' + titre("Le bilan", "Un entraînement pour tester tout le monde, 2 ou 3 fois par saison.") +
        '<div class="card lignes">' + TESTS.map(function (t, i) { return ligneTest(t, i); }).join("") + '</div>' +
        '<p class="muted" style="margin:0">Compte 1 h 30. Chaque coach saisit sur son téléphone, dans le même bilan.</p>' +
        '<button class="btn" data-action="p7Commencer">Commencer le bilan</button></div>';
    }
    var vieux = b.demande || jours(b.jour, A.todayKey()) > 14;
    return tete + '<div class="screen">' + titre(esc(b.nom), A.pluriel(n, "joueur") + " · " + A.lesCoachs().map(function (m) { return esc(m.profile.pseudo); }).join(" et ") + (A.lesCoachs().length > 1 ? " saisissent" : " saisit")) + zoneAttente() +
      (S.yo && S.yo.debut !== null ? '<button class="band" data-action="goto" data-to="#/coach/bilan/' + S.yo.test + '"><i>⏱️</i><span>' + test(S.yo.test).nom + ' en cours<small>Touche pour y revenir</small></span></button>' : "") +
      '<div class="card lignes">' + TESTS.map(function (t, i) { return ligneTest(t, i, b, n); }).join("") + '</div>' +
      (b.demande ? '<button class="btn secondaire" data-action="goto" data-to="#/coach/objectifs">Voir les objectifs</button>'
        : commence(b) ? '<button class="btn secondaire" data-action="p7Demander" data-id="' + b.id + '">Demander les objectifs</button>' : "") +
      (vieux ? '<button class="lien" data-action="p7Commencer">Commencer un nouveau bilan</button>' : "") +
      '<button class="lien" style="color:#C62828" data-action="p7Effacer" data-id="' + b.id + '">Effacer ce bilan</button></div>';
  }
  function ligneTest(t, i, b, n) {
    var num = i + 1, f = b ? faits(b, t.id) : 0, fini = b && n && f >= n;
    var dedans = '<span class="num' + (fini ? " f" : f ? " c" : "") + '">' + (fini ? "✓" : num) + '</span><span class="lg-txt"><b>' + t.nom + '</b>' + A.gris(t.sous) + '</span>';
    return b ? '<button class="lg" data-action="goto" data-to="#/coach/bilan/' + t.id + '">' + dedans + '<span class="cpt' + (fini ? " ok" : "") + '">' + f + '/' + n + '</span><span class="fleche" aria-hidden="true">›</span></button>'
      : '<div class="lg">' + dedans + '</div>';
  }

  // Les joueurs du test : celui qu'on est en train de tester, et ceux qui restent
  function suivant(b, t, apres) {
    var l = A.joueurs(), i = -1;
    l.forEach(function (m, k) { if (m.user_id === apres) i = k; });
    var ordre = l.slice(i + 1).concat(l.slice(0, Math.max(0, i)));
    var x = ordre.filter(function (m) { return !mesure(b.id, m.user_id, t) && !A.enVrac(m.user_id); })[0] || ordre.filter(function (m) { return !mesure(b.id, m.user_id, t); })[0];
    return x ? x.user_id : null;
  }
  function choisirJoueur(b, t, u) {
    var d = D(), m = u && mesure(b.id, u, t.id), e = m ? m.e.slice() : [];
    while (e.length < t.essais.length) e.push(null);
    var libre = e.map(function (x) { return x === null; }).indexOf(true);
    d.u = u; d.essais = e; d.i = libre < 0 ? 0 : libre; d.t = "";
  }
  function frappe(t, txt) { return !txt ? null : t.virgule ? Number(txt) / 100 : Number(txt); }

  function bandeJoueurs(b, t) {
    var d = D();
    return '<div class="file" id="p7-file">' + A.joueurs().map(function (m) {
      var x = mesure(b.id, m.user_id, t.id);
      return '<button class="' + (x ? "f" : "") + (m.user_id === d.u ? " on" : "") + '" data-action="p7Joueur" data-u="' + m.user_id + '">' + A.AV.svg(m.profile.avatar, 46) + '<span>' + (x ? "✓ " + (t.id === "navette" ? virg(x.v, 2) : x.v) : esc(m.profile.pseudo)) + '</span></button>';
    }).join("") + '</div>';
  }
  function casesEssais(t, unite) {
    var d = D(), best = t.id === "genou" ? null : valeur(t.id, d.essais);
    if (t.essais.length < 2) return "";
    return '<div class="ess">' + d.essais.map(function (x, i) {
      var bon = x !== null && x === best;
      return '<button class="' + (bon ? "b" : "") + (i === d.i ? " on" : "") + '" aria-label="' + t.essais[i] + '" data-action="p7Essai" data-i="' + i + '">' + (x === null ? "…" : (t.virgule ? virg(x, 2) : x) + (unite ? " " + t.unite : "") + (bon ? " ✓" : "")) + '</button>';
    }).join("") + '</div>';
  }
  function etiquette(t) { var d = D(); return t.id === "genou" ? t.essais[d.i] : t.essais.length > 1 ? "Essai " + (d.i + 1) + " sur " + t.essais.length : t.essais[0]; }

  function ecranTest(id) {
    var b = dernier(), t = test(id), d = D();
    if (!b || !t) return ecranBilan();
    var tete = entete(t.nom, "#/coach/bilan", "Liste");
    if (!A.joueurs().length) return tete + '<div class="screen">' + titre("Personne à tester", "Invite d'abord tes joueurs.") + '</div>';
    if (t.mode === "groupe" && !d.manuel) return tete + '<div class="screen">' + ecranGroupe(b, t) + '</div>';
    if (d.u === undefined) choisirJoueur(b, t, suivant(b, t.id, null));
    if (!d.u) return tete + '<div class="screen">' + bandeJoueurs(b, t) + zoneAttente() + finTest(t) + '</div>';
    var m = A.membre(d.u), n = frappe(t, d.t), deja = d.essais[d.i];
    var chrono = t.mode === "chrono" && !d.manuel, tourne = chrono && S.chrono;
    var qui = '<div class="qui">' + A.AV.svg(m.profile.avatar, 54) + '<div>' + esc(m.profile.pseudo) + '<small>' + etiquette(t) + (A.enVrac(d.u) ? " · en vrac, seulement si rien ne gêne" : "") + '</small></div></div>';
    var passer = '<button class="lien" data-action="p7Passer">' + (valeur(t.id, d.essais) === null ? "Pas fait, joueur suivant" : "Joueur suivant") + '</button>';
    var corps;
    if (chrono) {
      corps = qui + '<div class="big jaune"><div class="n" id="p7-chrono">' + (tourne ? virg((performance.now() - S.chrono) / 1000, 2) : deja !== null ? virg(deja, 2) : "0,00") + '</div><div class="s">secondes</div></div>' +
        '<button class="btn top' + (tourne ? " stop" : "") + '" data-action="p7Chrono">' + (tourne ? "Stop" : "Départ") + '</button>' + casesEssais(t, true) +
        (tourne ? '<button class="lien" data-action="p7Rate">Raté, on refait l\'essai</button>' : passer + '<button class="lien" data-action="p7Manuel" data-v="1">Taper le temps à la main</button>');
    } else {
      corps = '<div class="saisie">' + qui + casesEssais(t, true) +
        '<div class="val' + (n === null ? " vide" : "") + '">' + (n !== null ? (t.virgule ? virg(n, 2) : n) : deja !== null ? (t.virgule ? virg(deja, 2) : deja) : "–") + (t.unite ? '<small>' + t.unite + '</small>' : "") + '</div>' +
        '<div class="pave">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, "e", 0, "ok"].map(function (k) {
          return '<button' + (k === "ok" ? ' class="ok"' : "") + (k === "e" ? ' aria-label="Effacer"' : "") + ' data-action="p7Touche" data-v="' + k + '">' + (k === "e" ? "⌫" : k === "ok" ? "OK" : k) + '</button>';
        }).join("") + '</div></div>' + passer +
        (t.mode === "pave" ? "" : '<button class="lien" data-action="p7Manuel" data-v="">' + (t.mode === "chrono" ? "Revenir au chrono" : t.id === "yoyo" ? "Revenir aux bips" : "Revenir au chrono") + '</button>');
    }
    return tete + '<div class="screen">' + bandeJoueurs(b, t) + zoneAttente() + corps + (schema(t) || '<p class="muted" style="margin:0">' + t.aide + '</p>') + '</div>';
  }
  // Les schémas des 2 courses : le terrain vu d'en haut, pour poser les plots sans réfléchir.
  function plot(x, y) { return '<path d="M' + x + ' ' + (y - 11) + ' l9 19 h-18 z" fill="#FF6B2C" stroke="#111" stroke-width="2.5" stroke-linejoin="round"/>'; }
  function fleche(x1, x2, y, coul, n) {     // une course, de x1 à x2, avec son numéro au départ
    var s = x2 > x1 ? 1 : -1;
    return '<path d="M' + x1 + ' ' + y + ' H' + (x2 - s * 12) + '" stroke="' + coul + '" stroke-width="5"/><path d="M' + x2 + ' ' + y + ' l' + (-s * 15) + ' -9 v18 z" fill="' + coul + '"/>' +
      '<circle cx="' + (x1 + s * 13) + '" cy="' + y + '" r="11" fill="' + coul + '"/><text x="' + (x1 + s * 13) + '" y="' + (y + 5) + '" fill="#fff">' + n + '</text>';
  }
  function cote(x1, x2, txt) {              // une distance à mesurer
    return '<path d="M' + x1 + ' 24 V34 M' + x1 + ' 29 H' + x2 + ' M' + x2 + ' 24 V34" stroke="#111" stroke-width="2.5"/><text x="' + (x1 + x2) / 2 + '" y="18">' + txt + '</text>';
  }
  var SCHEMAS = {
    navette: { h: 172, alt: "Trois plots en ligne, espacés de 5 mètres. Départ au plot du milieu, 5 mètres à droite, 10 mètres à gauche, puis 5 mètres pour revenir au milieu.",
      dessin: function () {
        return cote(30, 158, "5 m") + cote(162, 290, "5 m") + '<text x="98" y="93">Départ</text>' +
          '<path d="M30 70 V160 M160 70 V160 M290 70 V160" stroke="#111" stroke-width="2" stroke-dasharray="3 5"/>' + plot(30, 54) + plot(160, 54) + plot(290, 54) +
          fleche(162, 288, 88, "#2F5BFF", 1) + fleche(288, 32, 118, "#111", 2) + fleche(32, 158, 148, "#2F5BFF", 3);
      },
      etapes: ["<b>3 plots en ligne</b>, tous les 5 m. Départ et arrivée au plot du milieu.", "Le joueur touche la ligne avec la main à chaque bout.", "Lance le chrono quand il bouge. Arrête-le quand il repasse au milieu."] },
    yoyo: { h: 176, alt: "Deux lignes de plots à 20 mètres l'une de l'autre, et une zone de récupération de 5 mètres derrière le départ. Aller, retour, puis 10 secondes de marche.",
      dessin: function () {
        return cote(12, 68, "5 m") + cote(72, 300, "20 m") +
          '<rect x="12" y="46" width="58" height="118" fill="#FFD23F"/><path d="M12 46 V164" stroke="#111" stroke-width="2" stroke-dasharray="3 5"/><path d="M70 46 V164 M300 46 V164" stroke="#111" stroke-width="3"/>' +
          plot(70, 54) + plot(70, 160) + plot(300, 54) + plot(300, 160) +
          '<text x="185" y="72">Aller</text>' + fleche(74, 296, 90, "#2F5BFF", 1) + fleche(296, 74, 122, "#111", 2) + '<text x="185" y="148">Retour</text>' +
          '<path d="M60 92 H36 a14 14 0 0 0 0 28 H48" fill="none" stroke="#111" stroke-width="3" stroke-dasharray="5 4"/><path d="M60 120 l-13 -7 v14 z" fill="#111"/><text x="36" y="111">3</text>' +
          '<text x="37" y="147">10 s</text>';
      },
      etapes: ["<b>2 lignes de plots à 20 m</b>, dans la longueur du terrain. Garde 5 m derrière le départ.", "Départ au bip, tous côte à côte. On touche la ligne d'en face au bip suivant, et on revient pour le bip d'après.", "10 secondes en marchant dans la zone jaune, puis ça repart. Au 2e bip raté, on s'arrête."] }
  };
  function schema(t) {
    var x = SCHEMAS[t.id];
    return x ? '<div class="card schema"><h3>Comment on installe</h3><svg viewBox="0 0 320 ' + x.h + '" role="img" aria-label="' + x.alt + '">' + x.dessin() + '</svg><ul>' + x.etapes.map(function (e) { return '<li>' + e + '</li>'; }).join("") + '</ul></div>' : "";
  }

  function finTest(t) {
    var k = TESTS.indexOf(t), apres = TESTS[k + 1];
    return '<div class="card vert-clair"><h2 style="margin:0 0 4px">' + t.nom + ' : fini</h2><p style="margin:0">Tout le monde est passé. Touche une tête pour corriger.</p></div>' +
      (apres ? '<button class="btn" data-action="goto" data-to="#/coach/bilan/' + apres.id + '">Test suivant : ' + apres.nom + '</button>' : '<button class="btn" data-action="goto" data-to="#/coach/bilan">Retour à la liste</button>');
  }
  function testOuvert() { return test(location.hash.slice(14)); }       // « #/coach/bilan/ » = 14 lettres

  // Garde l'essai tapé ou chronométré, puis passe à l'essai suivant ou au joueur suivant
  function garderEssai(v) {
    var b = dernier(), t = testOuvert(), d = D();
    if (t.id === "yoyo") v = Math.round(v / 40) * 40;
    if (v < t.min || v > t.max) { A.toast(t.id === "navette" ? "Entre 3 et 20 secondes. On recommence ?" : "Entre " + t.min + " et " + t.max + " " + t.unite + ". Vérifie.", true); return false; }
    d.essais[d.i] = v; d.t = "";
    noter(b.id, d.u, t.id, d.essais);
    var libre = d.essais.map(function (x) { return x === null; }).indexOf(true);
    if (libre >= 0) d.i = libre;
    else { A.vibre(40); choisirJoueur(b, t, suivant(b, t.id, d.u)); }
    return true;
  }

  // ---- Le son ----
  var son = null;
  function preparerSon() {
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}      // iPhone : sonne même en silencieux (versions récentes)
    try { son = son || new (window.AudioContext || window.webkitAudioContext)(); if (son.state !== "running") son.resume(); } catch (e) { son = null; }
  }
  // Un bip dans « dans » secondes. L'heure exacte est tenue par la carte son, pas par l'écran.
  function sonner(freq, ms, dans) {
    if (!son) return;
    try {
      var o = son.createOscillator(), g = son.createGain(), t = son.currentTime + Math.max(0, dans);
      o.type = "square"; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
      g.gain.setValueAtTime(0.5, t + ms / 1000 - 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
      o.connect(g); g.connect(son.destination); o.start(t); o.stop(t + ms / 1000 + 0.02);
      if (S.yo) S.yo.sons.push(o);
    } catch (e) {}
  }

  // ---- Tous ensemble : le Yo-Yo et la planche ----
  // S.yo = { test, b, debut (heure du départ, null = pas encore parti), prevus (bips déjà programmés), sons, faits (notés dans cette vague) }
  var AVANT = 5;                                              // 5 secondes pour se placer
  function ecoule() { return (performance.now() - S.yo.debut) / 1000; }     // négatif pendant le décompte
  // Où en est-on dans le Yo-Yo ? n = nombre d'allers-retours finis
  function ouYoyo() {
    var t = ecoule(), k = 0;
    while (k < YOYO.length - 1 && t >= YOYO[k + 1].debut) k++;
    var x = YOYO[k], r = t - x.debut, course = r < x.course;
    return { k: k, n: t < 0 ? 0 : course ? k : k + 1, v: (course ? x : YOYO[k + 1] || x).v, phase: t < 0 ? "Départ dans " + Math.ceil(-t) : course ? (r < x.course / 2 ? "Aller" : "Retour") : "Récup " + Math.ceil(x.course + 10 - r), fini: k === YOYO.length - 1 && !course };
  }
  function absents() { var d = D(); if (!d.absents) { d.absents = {}; A.joueurs().forEach(function (m) { if (A.enVrac(m.user_id)) d.absents[m.user_id] = 1; }); } return d.absents; }
  function enCourse() { return A.joueurs().filter(function (m) { return !S.yo.absents[m.user_id] && !mesure(S.yo.b, m.user_id, S.yo.test); }); }

  function ecranGroupe(b, t) {
    var run = S.yo && S.yo.test === t.id && S.yo.b === b.id ? S.yo : null, yo = t.id === "yoyo", part = run && run.debut !== null, abs = run ? run.absents : absents();
    var h = "";
    if (part) {
      var o = yo ? ouYoyo() : null;
      h = '<div class="big"><div class="s" id="p7-haut">' + hautGroupe(o) + '</div><div class="n" id="p7-n">' + chiffreGroupe(o) + '</div><div class="s" id="p7-bas">' + basGroupe(o) + '</div></div>' +
        '<h3 style="margin:0">' + (yo ? "Touche celui qui s'arrête" : "Touche celui qui lâche") + '</h3>';
    } else if (!run && A.joueurs().every(function (m) { return mesure(b.id, m.user_id, t.id) || (yo && abs[m.user_id]); }) && faits(b, t.id)) return zoneAttente() + finTest(t) + grille(b, t, false, abs);
    else if (run) {
      h = '<div class="big jaune"><div class="s">En pause</div><div class="n">' + nombre(run.pause * 40) + ' m</div><div class="s">On reprend au même palier, après 5 secondes</div></div>' +
        '<button class="btn" data-action="p7Reprendre">Reprendre</button><button class="lien" data-action="p7Finir">Arrêter là</button>';
    } else {
      h = (yo ? '<div class="card jaune"><h3>Avant de courir, chacun lit</h3><ol class="sante">' + SANTE.map(function (q) { return '<li>' + q + '</li>'; }).join("") + '</ol>' +
          '<p style="margin:10px 0 0"><b>Un seul « oui » ou un doute ? Pas de Yo-Yo avant d\'avoir vu un médecin.</b> Il fait les autres tests si rien ne le gêne. L\'appli n\'enregistre aucune réponse.</p></div>' : "") +
        (yo ? schema(t) : '<p style="margin:0">' + t.aide + '</p>') +
        '<h3 style="margin:0">' + (yo ? "Touche ceux qui ne courent pas" : "Lance quand la première moitié est en place") + '</h3>';
    }
    h += grille(b, t, part, abs);
    if (part) h += '<div class="row">' + (yo ? '<button class="btn petit secondaire" data-action="p7Pause">Pause</button>' : "") + '<button class="btn petit noir" data-action="p7Finir">' + (yo ? "Fin du test" : "Fin de la vague") + '</button></div>';
    else if (!run) h += '<button class="btn" data-action="p7Lancer">' + (yo ? "Lancer le Yo-Yo" : "Lancer la planche") + '</button>' +
      '<button class="lien" data-action="p7Son">🔊 Tester le son</button>' + (yo ? '<p class="muted" style="margin:0">Branche une enceinte, monte le volume, et enlève le mode silencieux. Garde l\'appli à l\'écran pendant tout le test.</p>' : "") +
      '<button class="lien" data-action="p7Manuel" data-v="1">' + (yo ? "Taper une distance à la main" : "Taper les secondes à la main") + '</button>';
    return zoneAttente() + h;
  }
  function grille(b, t, part, abs) {
    return '<div class="gr">' + A.joueurs().map(function (m) {
      var x = mesure(b.id, m.user_id, t.id), off = !x && abs[m.user_id] && t.id === "yoyo";
      return '<button class="' + (x ? "f" : off ? "off" : "") + '" data-action="p7Tete" data-u="' + m.user_id + '">' + A.AV.svg(m.profile.avatar, 40) + '<span>' + esc(m.profile.pseudo) + '</span>' + (x ? '<small>' + ecrit(t.id, x.v) + '</small>' : off ? '<small>ne court pas</small>' : "") + '</button>';
    }).join("") + '</div>';
  }
  function hautGroupe(o) { var t = ecoule(); return o ? "🔊 " + o.phase : t < 0 ? "En place…" : "⏱️ La planche"; }
  function chiffreGroupe(o) { var t = ecoule(); return o ? (ecoule() < 0 ? Math.ceil(-t) : nombre(o.n * 40) + " m") : t < 0 ? Math.ceil(-t) : Math.floor(t / 60) + ":" + ("0" + Math.floor(t % 60)).slice(-2); }
  function basGroupe(o) { return o ? String(o.v).replace(".", ",") + " km/h · " + enCourse().length + " encore en course" : "Dos droit, sur les avant-bras"; }

  var dernierTic = 0;
  function tic() {
    var y = S.yo, c = document.getElementById("p7-chrono");
    if (S.chrono && c) c.textContent = virg((performance.now() - S.chrono) / 1000, 2);
    if (!y || y.debut === null) { dernierTic = 0; return; }
    var now = performance.now(), trou = dernierTic && now - dernierTic > 4000, t = ecoule();
    dernierTic = now;
    // Le téléphone s'est endormi : les bips se sont tus. On met en pause au palier où on était.
    if (y.test === "yoyo" && trou) { pause(y.vu); A.toast("Le téléphone s'est mis en veille. Yo-Yo en pause.", true, 6000); A.surPlace(); return; }
    // On programme les bips des 2 prochaines secondes
    function prevoir(cleBip, quand, f, ms) { if (quand >= t - 0.05 && quand < t + 2 && !y.prevus[cleBip]) { y.prevus[cleBip] = 1; sonner(f, ms, quand - t); } }
    [-3, -2, -1].forEach(function (s) { prevoir("d" + s, y.depart + s, 520, 90); });
    if (y.test === "planche") prevoir("go", 0, 880, 500);
    else {
      var o = ouYoyo(); y.vu = o.k;
      [o.k, o.k + 1].forEach(function (k) {
        var x = YOYO[k]; if (!x) return;
        if (x.debut >= y.depart - 0.01) prevoir("a" + k, x.debut, 880, 450);
        prevoir("b" + k, x.debut + x.course / 2, 880, 250); prevoir("c" + k, x.debut + x.course, 620, 450);
      });
      if (t >= 0 && (!enCourse().length || o.fini)) { finir(); A.surPlace(); A.toast("Yo-Yo terminé. Bravo à tous !"); return; }
    }
    [["p7-haut", hautGroupe], ["p7-n", chiffreGroupe], ["p7-bas", basGroupe]].forEach(function (z) { var e = document.getElementById(z[0]); if (e) { var x = String(z[1](o)); if (e.textContent !== x) e.textContent = x; } });
  }
  setInterval(tic, 100);
  function taire() { S.yo.sons.forEach(function (o) { try { o.stop(); } catch (e) {} }); S.yo.sons = []; }
  function partir(depart) {                                       // depart = l'instant du parcours où l'on (re)commence
    S.yo.depart = depart; S.yo.prevus = {}; S.yo.sons = []; dernierTic = 0;
    S.yo.debut = performance.now() + (AVANT - depart) * 1000;
    A.garderEcran();
  }
  function pause(k) { taire(); S.yo.debut = null; S.yo.pause = k; }
  function finir() { if (S.yo) taire(); S.yo = null; A.lacherEcran(); }

  /* =========================================================
     5. LES RÉSULTATS ET L'OBJECTIF DU JOUEUR
     ========================================================= */
  // Toutes les valeurs d'un joueur à un test, la plus ancienne d'abord
  function histoire(u, t) {
    return S.p7.bilans.slice().reverse().map(function (b) { var m = mesure(b.id, u, t); return m ? { b: b, v: m.v, e: m.e } : null; }).filter(Boolean);
  }
  function progres(t, avant, apres) { return (t.moins ? avant - apres : apres - avant) >= t.seuil(avant) - 1e-9; }
  function ecart(t, avant, apres) {
    var d = apres - avant, s = d > 0 ? "+" : "−", a = Math.abs(d);
    return s + (t.id === "navette" ? virg(a, 1) + " s" : t.id === "yoyo" ? nombre(a) + " m" : t.id === "planche" ? duree(a) : a + (t.unite === "cm" ? " cm" : ""));
  }
  function pastille(t, h) {
    var n = h.length, a = h[n - 2], z = h[n - 1];
    if (!a) return '<span class="ec">départ</span>';
    return progres(t, a.v, z.v) ? '<span class="ec p">' + ecart(t, a.v, z.v) + '</span>' : progres(t, z.v, a.v) ? '<span class="ec">' + ecart(t, a.v, z.v) + '</span>' : '<span class="ec">stable</span>';
  }
  function lignesResultats(u, sansYoyo) {
    return TESTS.map(function (t) {
      var h = histoire(u, t.id), z = h[h.length - 1], a = h[h.length - 2];
      if (!z || (sansYoyo && t.id === "yoyo")) return "";
      var txt = !a ? ecrit(t.id, z.v) : t.id === "navette" ? virg(a.v, 1) + " → " + virg(z.v, 1) + " s" : t.id === "planche" ? duree(a.v) + " → " + duree(z.v) : t.id === "yoyo" ? nombre(a.v) + " → " + nombre(z.v) + " m" : a.v + " → " + z.v + (t.unite === "cm" ? " cm" : t.id === "lancers" ? " sur 20" : "");
      if (t.id === "genou" && z.e[0] !== null && z.e[1] !== null && z.e[0] !== z.e[1]) txt += " · gauche " + z.e[0] + ", droit " + z.e[1];
      return '<div class="lg"><span class="lg-txt"><b>' + t.nom + '</b>' + A.gris(txt) + '</span>' + pastille(t, h) + '</div>';
    }).join("");
  }
  function courbeYoyo(u) {
    var h = histoire(u, "yoyo").slice(-5), t = test("yoyo"), n = h.length;
    if (!n) return "";
    if (n === 1) return '<div class="card"><div class="tot"><h3>Yo-Yo</h3><span class="ec">départ</span></div><div class="avap">' + nombre(h[0].v) + ' m</div></div>';
    var l = h.map(function (x) { return x.v; }), mi = Math.min.apply(null, l), ma = Math.max.apply(null, l);
    var pts = h.map(function (x, i) { return [56 + 208 * i / (n - 1), ma === mi ? 60 : 82 - 44 * (x.v - mi) / (ma - mi)]; });
    return '<div class="card"><div class="tot"><h3>Yo-Yo</h3>' + pastille(t, h) + '</div><svg viewBox="0 0 320 112" class="courbe" role="img" aria-label="Yo-Yo : ' + h.map(function (x) { return mois(x.b.jour) + " " + x.v + " mètres"; }).join(", ") + '">' +
      '<path d="M30 82 H290" stroke="#E4DDCF" stroke-width="2" stroke-dasharray="5 6"/><path d="M' + pts.map(function (q) { return q.join(" "); }).join(" L") + '" fill="none" stroke="#111" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' +
      pts.map(function (q, i) { var fin = i === n - 1; return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + (fin ? 11 : 8) + '" fill="' + (fin ? "#FF6B2C" : "#fff") + '" stroke="#111" stroke-width="4"/>'; }).join("") +
      '<g font-family="Archivo" font-weight="800" font-size="' + (n > 3 ? 13 : 16) + '" text-anchor="middle">' + pts.map(function (q, i) {
        return '<text x="' + q[0] + '" y="' + (q[1] - 18) + '">' + nombre(h[i].v) + (n > 3 ? "" : " m") + '</text><text x="' + q[0] + '" y="109" fill="#6B6457">' + (n > 3 ? mois(h[i].b.jour).slice(0, 4) : mois(h[i].b.jour)) + '</text>';
      }).join("") + '</g></svg></div>';
  }
  // Le bilan le plus récent où ce joueur a au moins un chiffre
  function bilanDe(u) { return S.p7.bilans.filter(function (b) { return TESTS.some(function (t) { return mesure(b.id, u, t.id); }); })[0] || null; }

  function ecranMonBilan() {
    var u = S.user.id, b = bilanDe(u), tete = entete("Mon bilan", "#/moi");
    if (!b) return tete + '<div class="screen">' + titre("Pas encore de bilan", "Ton coach te testera pendant un entraînement. Tes résultats arriveront ici.") + '</div>';
    var l = lignesResultats(u, true), plusieurs = TESTS.some(function (t) { return histoire(u, t.id).length > 1; });
    return tete + '<div class="screen">' + titre(esc(b.nom), "Seuls toi et tes coachs voient cette page.") + courbeYoyo(u) + (l ? '<div class="card lignes">' + l + '</div>' : "") +
      '<p class="muted" style="margin:0">' + (plusieurs ? "En vert : un vrai progrès. « Stable » : l'écart est trop petit pour être sûr." : "C'est ton point de départ. Au prochain bilan, tu verras ce qui a bougé.") + '</p>' +
      (demandeOuverte() || monObjectif() ? '<button class="btn" data-action="goto" data-to="#/objectif">' + (demandeOuverte() && !maReponse() ? "Choisir mon objectif" : "Mon objectif") + '</button>' : "") + '</div>';
  }

  // ---- Les objectifs ----
  function demande() { return pret() ? S.p7.bilans.filter(function (b) { return b.demande; })[0] || null : null; }
  function objectifDe(b, u) { return S.p7.objectifs.filter(function (o) { return o.b === b.id && o.u === u; })[0] || null; }
  function maReponse() { var b = demande(); return b ? objectifDe(b, S.user.id) : null; }
  // Encore le temps de répondre ? (joueurs seulement, et pas déjà validé)
  function demandeOuverte() {
    var b = demande(), o = b && objectifDe(b, S.user.id);
    return !!b && S.role !== "coach" && b.fin >= A.todayKey() && !(o && o.debut);
  }
  function finObj(o) { return plusJours(o.debut, 7 * o.semaines - 1); }
  // Mon objectif validé, jusqu'à 2 semaines après sa fin
  function objectifValide(u) { return S.p7.objectifs.filter(function (o) { return o.u === u && o.debut && plusJours(finObj(o), 14) >= A.todayKey(); })[0] || null; }
  function monObjectif() { return pret() ? objectifValide(S.user.id) : null; }
  function compteAct(quoi, a) { var c = QUOI[quoi].compte; return c === "tirs" ? a.title === TIRS : a.pillar === c && !(quoi === "souffle" && a.title === TIRS); }
  // Semaine par semaine : [{ n, etat: "passe" | "en cours" | "futur" }]
  function semaines(o, acts) {
    var l = [], auj = A.todayKey();
    for (var i = 0; i < o.semaines; i++) {
      var a = plusJours(o.debut, 7 * i), z = plusJours(a, 6);
      l.push({ n: acts.filter(function (x) { var j = A.dateKey(new Date(x.done_at)); return j >= a && j <= z && compteAct(o.quoi, x); }).length, etat: z < auj ? "passe" : a > auj ? "futur" : "en cours" });
    }
    return l;
  }
  function encoreJours(iso) { var n = jours(A.todayKey(), iso) + 1; return n <= 1 ? "dernier jour" : "encore " + n + " jours"; }

  function ligneObjectif() {
    var o = monObjectif(); if (!o || finObj(o) < A.todayKey()) return "";
    var l = semaines(o, S.acts), k = l.map(function (x) { return x.etat; }).indexOf("en cours"), q = QUOI[o.quoi];
    if (k < 0) return A.ligneAccueil("🎯", "Objectif : " + q.plus, A.gris("Ça démarre lundi : " + fois(o.quoi, o.fois) + " par semaine"), "#/objectif");
    return A.ligneAccueil("🎯", "Objectif : " + q.plus, A.gris("Cette semaine : " + l[k].n + " sur " + fois(o.quoi, o.fois) + " · semaine " + (k + 1) + " sur " + o.semaines) + jauge(l[k].n, o.fois), "#/objectif");
  }
  function carteDemande() {
    if (!pret() || !demandeOuverte() || maReponse()) return "";
    return '<button class="band" data-action="goto" data-to="#/objectif"><i>🎯</i><span>Choisis ton objectif<small>3 questions, ' + encoreJours(demande().fin) + '</small></span><span class="fleche" aria-hidden="true">›</span></button>';
  }

  // Les 3 questions (servent au joueur, et au coach quand il ajuste)
  function questions(d, coach) {
    return '<div class="qz"><b>' + (coach ? "Quoi" : "1. Tu veux améliorer quoi ?") + '</b>' + chips("quoi", Object.keys(QUOI).map(function (k) { return [k, QUOI[k].nom]; }), d.quoi) + '</div>' +
      (d.quoi ? '<div class="qz"><b>' + (coach ? "Chaque semaine" : "2. Tu fais quoi chaque semaine ?") + '</b>' + chips("fois", [1, 2, 3].map(function (n) { return [n, fois(d.quoi, n)]; }), d.fois) + '</div>' +
        '<div class="qz"><b>' + (coach ? "Pendant" : "3. Pendant combien de temps ?") + '</b>' + chips("semaines", [[4, "4 semaines"], [5, "5"], [6, "6"]], d.semaines) + '</div>' : "");
  }
  function ecranObjectif() {
    var d = D(), tete, b = demande(), rep = pret() && maReponse(), o = monObjectif();
    if (demandeOuverte()) {
      if (!d.pretQ) { d.pretQ = 1; if (rep) { d.quoi = rep.quoi; d.fois = rep.fois; d.semaines = rep.semaines; d.phrase = rep.phrase || ""; } }
      return entete("Mon objectif", "#/vestiaire", "Plus tard") + '<form class="screen" data-form="p7Objectif" novalidate>' + titre("Ton objectif", "3 questions. " + A.majuscule(encoreJours(b.fin)) + " pour répondre.") +
        (rep ? '<div class="card vert-clair"><p style="margin:0"><b>Envoyé.</b> Ton coach va le regarder et t\'en parler. Tu peux encore changer.</p></div>' : "") +
        questions(d) + (d.quoi ? '<label class="qz"><b>Un mot pour le coach ? <span class="muted">Facultatif</span></b><input class="input" name="phrase" maxlength="140" autocomplete="off" value="' + esc(d.phrase || "") + '" placeholder="Je suis cuit au 4e quart-temps"></label>' : "") +
        '<button class="btn" type="submit">' + (rep ? "Envoyer le changement" : "Envoyer au coach") + '</button></form>';
    }
    tete = entete("Mon objectif", "#/vestiaire");
    if (!o) return tete + '<div class="screen">' + (rep ? titre("Ton coach regarde", "Tu as choisi : " + QUOI[rep.quoi].nom.toLowerCase() + ", " + fois(rep.quoi, rep.fois) + " par semaine. Il t'en parle bientôt.") : titre("Pas d'objectif en ce moment", "Ton coach en demandera un après le prochain bilan.")) + '</div>';
    var l = semaines(o, S.acts), q = QUOI[o.quoi], fini = finObj(o) < A.todayKey(), tenues = l.filter(function (x) { return x.n >= o.fois; }).length;
    return tete + '<div class="screen">' + titre(A.majuscule(q.plus), fois(o.quoi, o.fois) + " par semaine, pendant " + o.semaines + " semaines. Seuls toi et tes coachs le voient.") +
      (fini ? '<div class="card jaune"><h2 style="margin:0 0 4px">' + tenues + " semaine" + (tenues > 1 ? "s" : "") + " sur " + o.semaines + '</h2><p style="margin:0">' + (tenues >= o.semaines - 1 ? "Objectif tenu. Respect." : tenues ? "C'est déjà ça de pris. Le prochain bilan dira le reste." : "Pas cette fois. On en choisit un plus simple la prochaine fois ?") + '</p></div>' : "") +
      '<div class="card lignes">' + l.map(function (x, i) {
        return '<div class="lg"><span class="num' + (x.n >= o.fois ? " f" : x.etat === "en cours" ? " c" : "") + '">' + (x.n >= o.fois ? "✓" : i + 1) + '</span><span class="lg-txt"><b>Semaine ' + (i + 1) + '</b>' + (x.etat === "futur" ? A.gris("Du " + court(plusJours(o.debut, 7 * i))) : jauge(x.n, o.fois)) + '</span>' + (x.etat === "futur" ? "" : '<span class="cpt' + (x.n >= o.fois ? " ok" : "") + '">' + x.n + '/' + o.fois + '</span>') + '</div>';
      }).join("") + '</div>' +
      (fini ? "" : q.compte === "tirs" ? '<p style="margin:0">Va shooter, puis note-le : l\'appli compte tout ce que tu notes en « ' + TIRS + ' ».</p><button class="btn" data-action="goto" data-to="#/seance/libre">Noter une séance de tirs</button>'
        : '<h2 class="sect">Pour y arriver</h2><p class="muted" style="margin:-8px 0 0">Toutes les séances de ' + A.SE.PILIERS[q.compte].nom.toLowerCase() + ' comptent. Celles-ci visent juste.</p><div class="card lignes">' + q.seances.map(function (id) {
            var s = A.SE.SEANCES.filter(function (x) { return x.id === id; })[0]; return s ? A.ligneAccueil(A.SE.PILIERS[s.pilier].emoji, esc(s.nom), A.gris(esc(s.accroche)), "#/seance/" + s.id) : "";
          }).join("") + '</div>') +
      (bilanDe(S.user.id) ? '<button class="btn secondaire" data-action="goto" data-to="#/bilan">Mon bilan</button>' : "") + '</div>';
  }

  /* =========================================================
     6. LES OBJECTIFS CÔTÉ COACH
     ========================================================= */
  function resume(o) { return QUOI[o.quoi].nom + " · " + fois(o.quoi, o.fois) + " · " + o.semaines + " semaines"; }
  function ecranObjectifsCoach() {
    var b = demande(), tete = entete("Objectifs", "#/coach/bilan", "Bilan"), d = D();
    if (!b) return tete + '<div class="screen">' + titre("Objectifs", "Fais d'abord un bilan, puis touche « Demander les objectifs ».") + '</div>';
    var l = A.joueurs().map(function (m) { var o = objectifDe(b, m.user_id); return { m: m, o: o, rang: !o ? 2 : o.debut ? 1 : 0 }; });
    l.sort(function (x, y) { return x.rang - y.rang || x.m.profile.pseudo.localeCompare(y.m.profile.pseudo); });
    var rep = l.filter(function (x) { return x.o; }).length, ferme = b.fin < A.todayKey();
    if (d.ouvert === undefined) d.ouvert = l[0] && l[0].rang === 0 ? l[0].m.user_id : null;
    var vu = l.filter(function (x) { return x.m.user_id === d.ouvert; })[0];
    return tete + '<div class="screen">' + titre("Objectifs", A.pluriel(rep, "réponse") + " sur " + l.length + " · " + (ferme ? "terminé" : encoreJours(b.fin))) + (vu ? carteReponse(vu, d) : "") +
      '<div class="card lignes">' + l.filter(function (x) { return x !== vu; }).map(function (x) {
        var o = x.o, detail = !o ? "Pas encore répondu" : resume(o);
        if (o && o.debut) { var s = semaines(o, A.actsOf(x.m.user_id)), k = s.map(function (y) { return y.etat; }).indexOf("en cours"); if (k >= 0) detail += "<br>Semaine " + (k + 1) + " : " + s[k].n + " sur " + o.fois; }
        return '<button class="lg" data-action="p7Ouvrir" data-u="' + x.m.user_id + '">' + A.AV.svg(x.m.profile.avatar, 42) + '<span class="lg-txt"><b>' + esc(x.m.profile.pseudo) + '</b>' + A.gris(detail) + '</span>' + (o ? '<span class="ec ' + (o.debut ? "p" : "o") + '">' + (o.debut ? "validé" : "à voir") + '</span>' : '<span class="fleche" aria-hidden="true">›</span>') + '</button>';
      }).join("") + '</div>' +
      (ferme && rep < l.length ? '<button class="btn secondaire" data-action="p7Demander" data-id="' + b.id + '">Relancer ceux qui manquent</button>' : "") + '</div>';
  }
  function carteReponse(x, d) {
    var o = x.o, ajuste = d.ajuste === x.m.user_id;
    return '<div class="card jaune"><div class="qui">' + A.AV.svg(x.m.profile.avatar, 48) + '<div>' + esc(x.m.profile.pseudo) + '<small>' + (o ? resume(o) : "Pas encore répondu") + '</small></div></div>' +
      (o && o.phrase ? '<p style="margin:12px 0 0"><b>« ' + esc(o.phrase) + ' »</b></p>' : "") + (ajuste ? '<div class="ajuste">' + questions(d, true) + '</div>' : "") +
      '<div class="row" style="margin-top:14px"><button class="btn petit secondaire" data-action="' + (ajuste ? "p7Fermer" : "p7Ajuster") + '" data-u="' + x.m.user_id + '">' + (ajuste ? "Annuler" : o ? "Ajuster" : "Choisir avec lui") + '</button>' +
      (ajuste || (o && !o.debut) ? '<button class="btn petit noir" data-action="p7Valider" data-u="' + x.m.user_id + '">Valider</button>' : "") + '</div></div>';
  }

  /* =========================================================
     7. LE MODE TRÊVE
     ========================================================= */
  // Les semaines qui comptent (au moins 4 jours dans la trêve) et leur étape. Même calcul que tac_treve_semaines.
  function semainesTreve(du, au, kind) {
    var a = lundi(du), z = lundi(au), l = [];
    if (dow(du) > 4) a = plusJours(a, 7);
    if (dow(au) < 4) z = plusJours(z, -7);
    for (var m = a; m <= z; m = plusJours(m, 7)) l.push(m);
    var n = l.length, coupe = n >= 8 ? 2 : 1, monte = n >= 6 ? 3 : n >= 4 ? 2 : 1;
    return l.map(function (x, i) { return { lundi: x, phase: kind === "petite" ? "treve" : i < coupe ? "couper" : i >= n - monte ? "remonter" : "entretenir" }; });
  }
  function treve() { return pret() ? S.p7.treve : null; }
  function enTreve() { var t = treve(), j = A.todayKey(); return !!t && t.du <= j && j <= t.au; }
  function somme(c) { return c.renfo + c.mobilite + c.cardio; }
  // Le rythme de cette semaine s'il change à cause de la trêve (sinon null). app.js s'en sert dans exig().
  function rythme(base, code) {
    var t = treve(); if (!t) return null;
    var l = lundi(A.todayKey()), s = semainesTreve(t.du, t.au, t.kind).filter(function (x) { return x.lundi === l; })[0];
    if (!s) return null;
    var c = s.phase === "couper" ? { renfo: 0, mobilite: 1, cardio: 0 } : RYTHME_TREVE[code][t.avec ? "avec" : "sans"], n = s.phase === "couper" ? 0 : somme(c);
    return { nom: base.nom, pour: base.pour, objectif: n, parJour: base.parJour, parSemaine: n ? n + 1 : base.parSemaine, cibles: c, treve: true, coupe: s.phase === "couper", phase: s.phase };
  }
  // En trêve, on met en avant les sauts (1re séance de renfo) ; en fin d'été, que des sauts et des appuis
  function filtrer(liste, e, faitsSemaine) {
    if (!e.treve || e.coupe || !liste.length) return liste;
    var p = liste[0].pilier, bons = p === "renfo" && (e.phase === "remonter" || !faitsSemaine.renfo) ? SAUTS : p === "cardio" && e.phase === "remonter" ? APPUIS : null;
    var l = bons ? liste.filter(function (s) { return bons.indexOf(s.id) >= 0; }) : [];
    return l.length ? l : liste;
  }

  function bande() {
    var t = treve(), v = !t && pret() && S.p7.souvenirs[0];
    if (enTreve()) return '<button class="band" data-action="goto" data-to="#/treve"><i>⛺</i><span>Mode trêve<small>Jusqu\'au ' + court(t.au) + '</small></span><span class="fleche" aria-hidden="true">›</span></button>';
    if (v && jours(v.fin, A.todayKey()) < 7) return '<button class="band bleue" data-action="goto" data-to="#/treve"><i>⛺</i><span>Trêve pliée : ' + v.total.total + ' séances<small>Le souvenir est là</small></span><span class="fleche" aria-hidden="true">›</span></button>';
    return "";
  }
  // Sur l'accueil : ma semaine et l'équipe (en trêve), puis mon objectif
  function carteAccueil(e) {
    if (!pret()) return "";
    var h = "", t = treve();
    if (enTreve() && !A.enVrac(S.user.id)) {
      var n = A.compteObjectif(S.acts);
      h += e.coupe ? A.ligneAccueil("🏖️", "Semaine de coupure", A.gris("Rien d'obligatoire. Profite."), "#/treve") : e.treve ? A.ligneAccueil(n >= e.objectif ? "✅" : "🔥", "Ta semaine : " + n + " sur " + e.objectif, jauge(n, e.objectif), "#/seance") : "";
    }
    if (enTreve()) h += A.ligneAccueil("🤝", "L'équipe : " + t.total.total + " sur " + t.total.cible + " séances", jauge(t.total.total, t.total.cible), "#/treve");
    h += ligneObjectif();
    return h ? '<div class="card lignes">' + h + '</div>' : "";
  }

  function plan(t, code) {
    var l = semainesTreve(t.du, t.au, t.kind), n = somme(RYTHME_TREVE[code].sans), auj = lundi(A.todayKey());
    return '<div class="card lignes">' + ["couper", "entretenir", "remonter"].map(function (p) {
      var s = l.filter(function (x) { return x.phase === p; }), x = ETAPES[p], ici = s.some(function (y) { return y.lundi === auj; });
      return s.length ? '<div class="lg"><span class="e" aria-hidden="true">' + x.emoji + '</span><span class="lg-txt"><b>' + x.nom + " · " + A.pluriel(s.length, "semaine") + '</b>' + A.gris(x.txt + (ici ? " · on y est" : "")) + '</span>' + (p === "couper" ? "" : '<span class="cpt">' + n + '/sem</span>') + '</div>' : "";
    }).join("") + '</div>';
  }
  function code() { return (S.cfg && S.cfg.exigence) || "tranquille"; }

  // Les entraînements encore prévus entre deux dates
  function entrainements(du, au) {
    var l = [], c = (S.cfg && S.cfg.training_days) || [];
    for (var j = du; j <= au && l.length < 60; j = plusJours(j, 1)) {
      var d = new Date(j + "T12:00:00");
      if (c.indexOf(A.weekday(d)) >= 0 && A.matchDayOfWeek(A.weekStart(d)) !== A.weekday(d) && !A.estAnnule(d)) l.push(j);
    }
    return l;
  }
  function reglage() {
    var d = D(), auj = A.todayKey(), an = Number(auj.slice(0, 4)), m = Number(auj.slice(5, 7));
    if (!d.kind) d.kind = m >= 5 && m <= 7 ? "ete" : "petite";
    if (!d.dates) d.dates = {};
    if (!d.dates[d.kind]) {
      if (d.kind === "petite") d.dates.petite = [auj, plusJours(auj, 13)];
      else { var ete = lundi((auj > an + "-07-01" ? (m > 7 ? an + 1 : an) : an) + "-06-30"); if (ete < auj) ete = auj; d.dates.ete = [ete, plusJours(lundi(ete), 55)]; }
    }
    d.off = d.off || {};
    var du = d.dates[d.kind][0], au = d.dates[d.kind][1], n = jours(du, au) + 1, ok = du >= auj && (d.kind === "petite" ? n >= 7 && n <= 35 : n >= 21 && n <= 92);
    var ent = d.kind === "petite" && ok ? entrainements(du, au) : [], gardes = ent.filter(function (j) { return !d.off[j]; }), c = RYTHME_TREVE[code()][gardes.length ? "avec" : "sans"];
    var sem = ok ? semainesTreve(du, au, d.kind).filter(function (x) { return x.phase !== "couper"; }).length : 0;
    var brut = 0.7 * Math.max(1, A.joueurs().length) * Math.max(1, sem) * somme(c), propose = brut > 100 ? Math.round(brut / 10) * 10 : Math.max(1, Math.round(brut));
    return { kind: d.kind, du: du, au: au, ok: ok, ent: ent, gardes: gardes, rythme: somme(c), propose: propose, cible: d.cible || propose, pb: du < auj ? "Le début est déjà passé." : au < du ? "La fin est avant le début." : d.kind === "petite" ? "Une petite trêve dure entre 7 et 35 jours." + (n > 35 ? " Au-delà, choisis Trêve d'été." : "") : "Une trêve d'été dure entre 3 semaines et 3 mois." };
  }
  function boutonsCible(n, joueurs) {
    return '<div class="card"><div class="avap"><button class="rond" aria-label="Moins" data-action="p7Cible" data-v="-5">−</button><span>' + nombre(n) + '<small>séances à ' + joueurs + '</small></span><button class="rond" aria-label="Plus" data-action="p7Cible" data-v="5">+</button></div></div>';
  }
  function ecranTreveCoach() {
    var t = treve(), tete = entete("Mode trêve", "#/coach"), nb = A.joueurs().length;
    if (t) {
      var avant = t.du > A.todayKey(), x = t.total;
      return tete + '<div class="screen">' + titre(avant ? "Trêve programmée" : "La trêve tourne", "Du " + court(t.du) + " au " + court(t.au)) +
        (avant ? "" : '<div class="card"><h3>L\'équipe : ' + x.total + " sur " + x.cible + '</h3>' + jauge(x.total, x.cible) + '</div>') +
        (t.kind === "ete" ? '<h2 class="sect">Le plan de l\'été</h2>' + plan(t, code()) : '<h2 class="sect">Le rythme par semaine</h2>' + avantApres(somme(RYTHME_TREVE[code()][t.avec ? "avec" : "sans"]))) +
        '<h2 class="sect">Objectif d\'équipe</h2>' + boutonsCible(D().cible || x.cible, nb) + (D().cible && D().cible !== x.cible ? '<button class="btn" data-action="p7CibleOk">Enregistrer l\'objectif</button>' : "") +
        (t.kind === "petite" ? '<div class="card lignes">' + A.ligneCoach("🏀", "Changer un entraînement", A.gris("Garder, annuler ou remettre une date"), "#/coach/rdv") + '</div>' : "") +
        '<button class="btn danger petit" data-action="p7Stop">' + (avant ? "Annuler la trêve" : "Arrêter la trêve") + '</button><p class="muted" style="margin:0">Les entraînements et matchs à venir reviennent, et le rythme de saison aussi.</p></div>';
    }
    var r = reglage();
    function date(k, lbl, v) { return '<label>' + lbl + '<input type="date" data-p7date="' + k + '" min="' + A.todayKey() + '" value="' + v + '"></label>'; }
    return tete + '<div class="screen"><div class="onglets">' + [["petite", "Petite trêve"], ["ete", "Trêve d'été"]].map(function (v) {
        return '<button class="' + (r.kind === v[0] ? "on" : "") + '" aria-pressed="' + (r.kind === v[0]) + '" data-action="p7Choix" data-k="kind" data-v="' + v[0] + '">' + v[1] + '</button>';
      }).join("") + '</div><div class="dts">' + date(0, "Du", r.du) + date(1, "Au", r.au) + '</div>' +
      (!r.ok ? '<div class="card jaune"><p style="margin:0"><b>' + r.pb + '</b></p></div>' :
        (r.kind === "ete" ? '<h2 class="sect">Le plan de l\'été</h2>' + plan(r, code())
          : (r.ent.length ? '<h2 class="sect">La salle est ouverte ?</h2><div class="card lignes">' + r.ent.map(function (j) {
              var on = r.gardes.indexOf(j) >= 0;
              return '<button class="lg" role="switch" aria-checked="' + on + '" data-action="p7Garder" data-j="' + j + '"><span class="lg-txt"><b>' + esc(A.majuscule(A.jourLong(j))) + '</b>' + A.gris(on ? "Entraînement gardé" : "Annulé") + '</span><span class="sw' + (on ? " on" : "") + '"></span></button>';
            }).join("") + '</div>' : "") + '<h2 class="sect">Le rythme par semaine</h2>' + avantApres(r.rythme)) +
        '<h2 class="sect">Objectif d\'équipe</h2>' + boutonsCible(r.cible, nb) +
        '<p class="muted" style="margin:0">' + (r.kind === "ete" ? "Entraînements et matchs sont mis en pause." : "Les matchs de cette période sont mis en pause.") + ' Le taux de présence ne bouge pas. Tu peux arrêter la trêve quand tu veux.</p>' +
        '<button class="btn" data-action="p7LancerTreve">Lancer la trêve</button>') + '</div>';
  }
  function avantApres(n) { var s = A.exigSaison().objectif; return '<div class="card"><div class="avap">' + (s === n ? "" : '<s>' + s + '</s><span aria-hidden="true">→</span>') + '<span>' + n + '</span><small>séances<br>chacun</small></div></div>'; }

  // La page de la trêve, pour toute l'équipe : en cours, ou le souvenir
  function ecranTreve() {
    var t = treve(), v = pret() && S.p7.souvenirs, tete = entete("Mode trêve", "#/vestiaire");
    if (t) {
      var x = t.total, la = x.joueurs.filter(function (y) { return A.membre(y.user_id); });
      if (t.du > A.todayKey()) return tete + '<div class="screen">' + titre("La trêve arrive", "Du " + court(t.du) + " au " + court(t.au)) + (t.kind === "ete" ? plan(t, code()) : "") + '<div class="card"><h3>Objectif d\'équipe</h3><p style="margin:0"><b>' + x.cible + ' séances</b> à nous tous. Même loin du gymnase.</p></div></div>';
      return tete + '<div class="screen">' + titre("Mode trêve", "Jusqu'au " + A.jourLong(t.au)) +
        '<div class="card jaune"><h2 style="margin:0 0 8px">' + x.total + " sur " + x.cible + ' séances</h2>' + jauge(x.total, x.cible) + '<p style="margin:8px 0 0">' + (x.total >= x.cible ? "<b>Objectif atteint.</b> Tout le reste, c'est du bonus." : "Chaque séance compte, 2 par jour maximum. Et une mobilité par semaine.") + '</p></div>' +
        (t.kind === "ete" ? plan(t, code()) : "") +
        (la.length ? '<div class="card"><h3>Ils y sont allés</h3><div class="pile2 gauche">' + la.map(function (y) { return A.AV.svg(A.membre(y.user_id).profile.avatar, 40); }).join("") + '</div></div>' : '<div class="card"><p style="margin:0"><b>Personne encore.</b> Qui ouvre le compteur ?</p></div>') + '</div>';
    }
    if (!v || !v.length) return tete + '<div class="screen">' + titre("Pas de trêve en ce moment", "On est en pleine saison. Au charbon !") + '</div>';
    var s = v[0], y = s.total, moi = y.joueurs.filter(function (z) { return z.user_id === S.user.id && z.badge; })[0], e = A.exigSaison();
    return entete(esc(S.team.name), "#/vestiaire") + '<div class="screen"><div class="souv"><span class="tag">' + periode(s) + '</span><h2>Trêve pliée</h2><div class="n">' + nombre(y.total) + '</div><p>séances à nous tous, sur ' + nombre(y.cible) + ' visées</p>' +
      '<div class="pile2">' + y.joueurs.filter(function (z) { return A.membre(z.user_id); }).map(function (z) { return A.AV.svg(A.membre(z.user_id).profile.avatar, 40); }).join("") + '</div>' +
      '<div class="duo2"><div><b>' + y.record + '</b>meilleure semaine</div><div><b>' + (y.minutes < 60 ? y.minutes + " min" : Math.round(y.minutes / 60) + " h") + '</b>d\'efforts</div></div></div>' +
      '<div class="card lignes"><div class="lg">' + A.BA.svg("vacances", 46) + '<span class="lg-txt"><b>Badge « Sans vacances »</b>' + A.gris(moi ? "Il est à toi" : "Pour une séance par semaine en moyenne") + '</span>' + (moi ? '<span class="ec p">gagné</span>' : "") + '</div>' +
      '<div class="lg"><span class="e" aria-hidden="true">🏀</span><span class="lg-txt"><b>Retour au rythme de saison</b>' + A.gris(e.objectif + " séances par semaine") + '</span></div></div>' +
      '<a class="btn whatsapp" href="https://wa.me/?text=' + encodeURIComponent("⛺ Trêve pliée !\n" + y.total + " séances à nous tous, sur " + y.cible + " visées. Meilleure semaine : " + y.record + ".\nTous au charbon 🏀") + '" target="_blank" rel="noopener">Partager au groupe</a>' +
      (v.length > 1 ? '<div class="card lignes"><h3 class="jour-titre">Les trêves d\'avant</h3>' + v.slice(1).map(function (z) { return '<div class="lg"><span class="e" aria-hidden="true">⛺</span><span class="lg-txt"><b>' + periode(z) + '</b>' + A.gris(z.total.total + " séances sur " + z.total.cible) + '</span></div>'; }).join("") + '</div>' : "") + '</div>';
  }
  function periode(s) { return s.du.slice(0, 7) === s.au.slice(0, 7) ? Number(s.du.slice(8)) + " au " + court(s.au) : court(s.du) + " au " + court(s.au); }

  /* =========================================================
     8. LES BOUTONS, ET CE QUE app.js UTILISE
     ========================================================= */
  function garderPhrase() { var f = document.querySelector("[name=phrase]"); if (f) D().phrase = f.value; }
  function recharger() { return charger().then(A.surPlace); }

  var ACTIONS = {
    p7Commencer: function (el) {
      return A.busy(el, function () {
        return sb.rpc("start_bilan", { p_team: S.team.id }).then(A.ok).then(charger).then(function () { S.draft.p7 = null; A.render(); });
      });
    },
    p7Effacer: function (el) {
      if (!confirm("Effacer ce bilan et tous ses chiffres ? On ne peut pas revenir en arrière.")) return;
      return A.busy(el, function () {
        return sb.rpc("delete_bilan", { p_bilan: el.dataset.id }).then(A.ok).then(function () {
          Object.keys(attente).forEach(function (k) { if (k.indexOf(el.dataset.id) === 0) delete attente[k]; }); garder(); finir();
          return charger();
        }).then(function () { S.draft.p7 = null; A.toast("Bilan effacé."); A.render(); });
      });
    },
    p7Demander: function (el) {
      if (!confirm("Envoyer les 3 questions à tes joueurs ? Ils auront 7 jours pour répondre.")) return;
      return A.busy(el, function () {
        return sb.rpc("ask_goals", { p_bilan: el.dataset.id }).then(A.ok).then(charger).then(function () { A.toast("C'est envoyé. Ils ont 7 jours."); if (location.hash === "#/coach/objectifs") A.surPlace(); else location.hash = "#/coach/objectifs"; });
      });
    },
    p7Joueur: function (el) { if (S.chrono) return; choisirJoueur(dernier(), testOuvert(), el.dataset.u); A.surPlace(); },
    p7Essai: function (el) { if (S.chrono) return; D().i = Number(el.dataset.i); D().t = ""; A.surPlace(); },
    p7Passer: function () {
      var b = dernier(), t = testOuvert(), u = suivant(b, t.id, D().u);
      if (u) { choisirJoueur(b, t, u); A.surPlace(); }
      else if (mesure(b.id, D().u, t.id)) { choisirJoueur(b, t, null); A.surPlace(); }
      else location.hash = "#/coach/bilan";                          // il ne restait que lui
    },
    p7Touche: function (el) {
      var d = D(), t = testOuvert(), v = el.dataset.v;
      if (v === "e") {
        if (!d.t && d.essais[d.i] !== null) { d.essais[d.i] = null; noter(dernier().id, d.u, t.id, d.essais); }     // rien de tapé : on efface l'ancien chiffre
        d.t = d.t.slice(0, -1);
      }
      else if (v === "ok") { if (!d.t) { if (d.essais[d.i] === null) { A.toast("Tape un chiffre, ou « Pas fait »."); return; } return ACTIONS.p7Passer(); } garderEssai(frappe(t, d.t)); }
      else if (d.t.length < t.chiffres) d.t = (d.t + v).replace(/^0+(?=\d)/, "");
      A.surPlace();
    },
    p7Manuel: function (el) { S.chrono = null; D().manuel = !!el.dataset.v; D().u = undefined; A.render(); },
    p7Chrono: function (el, ev) {
      var t = ev && ev.timeStamp > 0 && Math.abs(performance.now() - ev.timeStamp) < 1000 ? ev.timeStamp : performance.now();    // l'instant exact du doigt
      if (!S.chrono) { S.chrono = t; A.vibre(30); }
      else { var s = Math.round((t - S.chrono) / 10) / 100; S.chrono = null; garderEssai(s); }
      A.surPlace();
    },
    p7Rate: function () { S.chrono = null; A.surPlace(); },
    p7Son: function () { preparerSon(); sonner(880, 450, 0.1); sonner(620, 450, 0.9); A.toast("Tu as entendu 2 bips ? Sinon : volume et mode silencieux."); },
    p7Lancer: function () {
      var t = testOuvert(); preparerSon();
      S.yo = { test: t.id, b: dernier().id, debut: null, sons: [], prevus: {}, notes: {}, absents: t.id === "yoyo" ? absents() : {}, vu: 0 };
      if (t.id === "yoyo" && !enCourse().length) { S.yo = null; A.toast("Personne ne court. Touche une tête pour la remettre.", true); return; }
      partir(0); A.render();
    },
    p7Pause: function () { pause(ecoule() < 0 ? S.yo.vu : ouYoyo().k); A.surPlace(); },
    p7Reprendre: function () { preparerSon(); partir(YOYO[S.yo.pause].debut); A.surPlace(); },
    p7Finir: function () {
      if (S.yo.test === "yoyo" && enCourse().length && !confirm(A.pluriel(enCourse().length, "joueur") + " sans distance. Arrêter quand même ?")) return;
      finir(); A.surPlace();
    },
    p7Tete: function (el) {
      var u = el.dataset.u, b = dernier(), t = testOuvert(), x = mesure(b.id, u, t.id);
      if (!S.yo) {
        if (x) { D().manuel = true; choisirJoueur(b, t, u); A.render(); return; }          // après coup : corriger à la main
        if (t.id !== "yoyo") return;
        var a = absents(); if (a[u]) delete a[u]; else a[u] = 1;
      } else if (S.yo.debut === null || ecoule() < 0) return;
      else if (x) {
        if (!S.yo.notes[u]) { A.toast("Déjà fait. Tu pourras corriger à la fin."); return; }
        delete S.yo.notes[u]; noter(b.id, u, t.id, []); A.toast(A.membre(u).profile.pseudo + " repart.");
      } else {
        if (t.id === "yoyo" && S.yo.absents[u]) { delete S.yo.absents[u]; A.surPlace(); return; }
        S.yo.notes[u] = 1; A.vibre(40);
        noter(b.id, u, t.id, [t.id === "yoyo" ? ouYoyo().n * 40 : Math.max(1, Math.floor(ecoule()))]);
      }
      A.surPlace();
    },
    // Un choix dans une liste de boutons (objectif, sorte de trêve)
    p7Choix: function (el) {
      var d = D(), k = el.dataset.k, v = el.dataset.v; garderPhrase();
      d[k] = /^\d+$/.test(v) ? Number(v) : v;
      if (k === "kind") d.cible = null;
      A.surPlace();
    },
    p7Ouvrir: function (el) { D().ouvert = el.dataset.u; D().ajuste = null; A.render(); },
    p7Ajuster: function (el) {
      var d = D(), o = objectifDe(demande(), el.dataset.u) || { quoi: "souffle", fois: 1, semaines: 4 };
      d.ajuste = el.dataset.u; d.quoi = o.quoi; d.fois = o.fois; d.semaines = o.semaines; A.surPlace();
    },
    p7Fermer: function () { D().ajuste = null; A.surPlace(); },
    p7Valider: function (el) {
      var d = D(), u = el.dataset.u, b = demande(), o = d.ajuste === u ? d : objectifDe(b, u);
      return A.busy(el, function () {
        return sb.rpc("validate_goal", { p_bilan: b.id, p_user: u, p_quoi: o.quoi, p_fois: o.fois, p_semaines: o.semaines }).then(A.ok).then(function () {
          S.draft.p7 = null; A.toast("Objectif validé. " + A.membre(u).profile.pseudo + " est prévenu."); return recharger();
        });
      });
    },
    p7Garder: function (el) { var d = D(), j = el.dataset.j; if (d.off[j]) delete d.off[j]; else d.off[j] = 1; d.cible = null; A.surPlace(); },
    p7Cible: function (el) {
      var d = D(), t = treve(), n = (d.cible || (t ? t.total.cible : reglage().cible)) + Number(el.dataset.v);
      d.cible = Math.min(5000, Math.max(5, Math.round(n / 5) * 5)); A.surPlace();
    },
    p7CibleOk: function (el) {
      return A.busy(el, function () { return sb.rpc("set_treve_cible", { p_team: S.team.id, p_cible: D().cible }).then(A.ok).then(function () { D().cible = null; A.toast("Objectif changé."); return recharger(); }); });
    },
    p7LancerTreve: function (el) {
      var r = reglage(), saute = r.ent.length - r.gardes.length;
      if (!confirm("Lancer la trêve du " + court(r.du) + " au " + court(r.au) + " ? " + (r.kind === "ete" ? "Tous les entraînements et matchs" : "Les matchs" + (saute ? " et " + A.pluriel(saute, "entraînement") : "")) + " de cette période seront annulés, et l'équipe est prévenue.")) return;
      return A.busy(el, function () {
        return sb.rpc("launch_treve", { p_team: S.team.id, p_kind: r.kind, p_du: r.du, p_au: r.au, p_gardes: r.gardes, p_cible: r.cible }).then(A.ok).then(function () { S.draft.p7 = null; A.toast("Trêve lancée. Au charbon !"); return A.reload(); });
      });
    },
    p7Stop: function (el) {
      if (!confirm("Arrêter la trêve ? Les entraînements et matchs à venir reviennent au programme.")) return;
      return A.busy(el, function () { return sb.rpc("stop_treve", { p_team: S.team.id }).then(A.ok).then(function () { S.draft.p7 = null; A.toast("La trêve est arrêtée."); return A.reload(); }); });
    }
  };
  var FORMS = {
    p7Objectif: function (f) {
      var d = D(); garderPhrase();
      if (!d.quoi) { A.toast("Choisis ce que tu veux améliorer.", true); return; }
      if (!d.fois || !d.semaines) { A.toast(!d.fois ? "Dis combien de fois par semaine." : "Dis pendant combien de semaines.", true); return; }
      return sb.rpc("answer_goal", { p_bilan: demande().id, p_quoi: d.quoi, p_fois: d.fois, p_semaines: d.semaines, p_phrase: d.phrase || "" }).then(A.ok).then(function () {
        A.toast("Envoyé. Ton coach t'en parle bientôt."); return charger();
      }).then(function () { location.hash = "#/vestiaire"; });
    }
  };
  A.app.addEventListener("change", function (ev) {
    var k = ev.target.dataset && ev.target.dataset.p7date;
    if (k === undefined || !ev.target.value) return;
    var d = D(); d.dates[d.kind][Number(k)] = ev.target.value; d.cible = null;
    A.surPlace();
  });

  // Quel écran pour cette adresse ? { html, accent } ou null si ce n'est pas un écran du palier 7
  function ecran(hash) {
    if (!pret()) return null;
    if (S.role === "coach") {
      if (hash === "#/coach/bilan") return { html: ecranBilan(), accent: "var(--bleu)" };
      if (hash.indexOf("#/coach/bilan/") === 0) return { html: ecranTest(hash.slice(14)), accent: "var(--jaune)" };
      if (hash === "#/coach/objectifs") return { html: ecranObjectifsCoach(), accent: "var(--jaune)" };
      if (hash === "#/coach/treve") return { html: ecranTreveCoach(), accent: "var(--orange)" };
    }
    if (hash === "#/bilan") return { html: ecranMonBilan(), accent: "var(--bleu)" };
    if (hash === "#/objectif") return { html: ecranObjectif(), accent: "var(--orange)" };
    if (hash === "#/treve") return { html: ecranTreve(), accent: "var(--bleu)" };
    return null;
  }
  // Après chaque affichage : la file des joueurs se cale sur celui qu'on teste, et l'alerte réseau
  function apres() {
    var f = document.getElementById("p7-file"), on = f && f.querySelector(".on");
    if (on) f.scrollLeft = on.offsetLeft - f.offsetLeft - f.clientWidth / 2 + on.clientWidth / 2;
    if (document.getElementById("p7-attente") && Object.keys(attente).length) setTimeout(afficherAttente, 1500);
  }

  // Espace coach : les 3 entrées
  function blocCoach() {
    if (!pret()) return "";
    var b = dernier(), q = demande(), t = treve(), n = A.joueurs().length, h;
    h = b && !(b.demande && jours(b.jour, A.todayKey()) > 60) ? A.ligneCoach("📊", esc(b.nom), A.gris(finis(b) === TESTS.length ? "Complet" : A.pluriel(finis(b), "test") + (finis(b) > 1 ? " finis" : " fini") + " sur " + TESTS.length), "#/coach/bilan")
      : A.ligneCoach("📊", "Faire un bilan", A.gris("7 tests, un entraînement"), "#/coach/bilan");
    if (q) {
      var r = A.joueurs().map(function (m) { return objectifDe(q, m.user_id); }).filter(Boolean), voir = r.filter(function (o) { return !o.debut; }).length;
      h += A.ligneCoach("🎯", "Objectifs", A.gris(A.pluriel(r.length, "réponse") + " sur " + n), "#/coach/objectifs", voir ? '<span class="ec o">' + voir + ' à voir</span>' : "");
    }
    h += t ? A.ligneCoach("⛺", enTreve() ? "Mode trêve : " + t.total.total + " / " + t.total.cible : "Trêve programmée", A.gris(enTreve() ? "Jusqu'au " + court(t.au) : "Dès le " + court(t.du)), "#/coach/treve")
      : A.ligneCoach("⛺", "Mode trêve", A.gris("Vacances ou été : plus de séances"), "#/coach/treve");
    return '<h2 class="sect">Progresser</h2><div class="card lignes">' + h + '</div>';
  }
  // Fiche d'un joueur (coach) : ses résultats et son objectif
  function fiche(u) {
    if (!pret()) return "";
    var l = lignesResultats(u), o = objectifValide(u), h = "";
    if (o) { var s = semaines(o, A.actsOf(u)); h += '<div class="card"><h3>Objectif</h3><p style="margin:0"><b>' + resume(o) + '</b></p><p class="muted" style="margin:4px 0 0">' + (o.debut > A.todayKey() ? "Démarre lundi" : "Par semaine : " + s.filter(function (x) { return x.etat !== "futur"; }).map(function (x) { return x.n + "/" + o.fois; }).join(" · ")) + '</p></div>'; }
    if (l) h += '<div class="card lignes"><h3 class="jour-titre">' + esc(bilanDe(u).nom) + '</h3>' + l + '</div>';
    return h;
  }
  // Onglet Moi
  function boutonsMoi() {
    if (!pret()) return "";
    var b = bilanDe(S.user.id), o = monObjectif();
    return (b ? '<button data-action="goto" data-to="#/bilan">Mon bilan <span class="muted">· ' + esc(b.nom.replace(/^Bilan d(e |')/, "")) + '</span></button>' : "") +
      (o || demandeOuverte() ? '<button data-action="goto" data-to="#/objectif">Mon objectif' + (o ? ' <span class="muted">· ' + QUOI[o.quoi].nom.toLowerCase() + '</span>' : "") + '</button>' : "");
  }
  // Badges de trêve gagnés (écran XP)
  function badgesTreve() {
    var l = !pret() ? [] : S.p7.souvenirs.filter(function (s) { return s.total.joueurs.some(function (x) { return x.user_id === S.user.id && x.badge; }); });
    return l.length ? '<div class="card"><h3>Sans vacances</h3><div class="recus">' + l.map(function (s) { return '<div>' + A.BA.svg("vacances", 58) + '<b>' + periode(s) + '</b></div>'; }).join("") + '</div></div>' : "";
  }
  // Une ligne du fil du vestiaire : [dessin, phrase, détail, couleur]
  function texteFil(e) {
    var x = e.data || {};
    if (e.kind === "bilan") return ['<span class="fil-emoji">📊</span>', '<b>' + esc(e.title) + '</b>' + (x.n ? " : " + (x.n > 1 ? x.n + " joueurs ont" : "1 joueur a") + " progressé" : ""), x.n ? "Sur au moins un test" : A.pluriel(x.testes, "joueur") + (x.testes > 1 ? " testés" : " testé"), "bleu-clair"];
    if (e.kind === "treve_debut") return ['<span class="fil-emoji">⛺</span>', '<b>Mode trêve</b> : ' + x.cible + ' séances à nous tous', "Du " + court(x.du) + " au " + court(x.au), "jaune"];
    if (e.kind === "treve_fin") return ['<span class="fil-emoji">⛺</span>', '<b>Trêve pliée</b> : ' + x.total + ' séances', "Sur " + x.cible + " visées. Touche pour le souvenir", "jaune"];
    return null;
  }

  return {
    charger: charger, ecran: ecran, apres: apres, ACTIONS: ACTIONS, FORMS: FORMS, rythme: rythme, filtrer: filtrer,
    bande: bande, carteDemande: carteDemande, carteAccueil: carteAccueil, blocCoach: blocCoach, fiche: fiche, boutonsMoi: boutonsMoi,
    badgesTreve: badgesTreve, texteFil: texteFil,
    lienFil: function (e) { return !pret() ? null : e.kind === "bilan" ? (bilanDe(S.user.id) ? "#/bilan" : null) : /^treve_/.test(e.kind) ? "#/treve" : null; },
    // Faut-il laisser l'écran tranquille ? (on tape un chiffre, un chrono tourne…)
    occupe: function () { var d = S.draft.p7; return !!(S.chrono || S.yo || (d && (d.t || d.ajuste || d.quoi || d.dates || d.cible))); }
  };
};
