/* =====================================================================
   TAC : les têtes personnalisables, version drôle (style figurine)
   Chaque joueur compose sa tête. Elle est enregistrée dans la base sous
   la forme d'un petit code texte (colonne "avatar" de la table profiles) :
     peau-coupe-couleur-pilosité-expression-fond
     ex. "p4-iroquois-rose-guidon-e2-bleu"
   Les anciens codes (version 1.1, pilosité "b0" à "b4") sont convertis.
   ===================================================================== */
(function () {
  var INK = "#111";
  var PEAUX = { p1: "#F6D2B3", p2: "#DDA878", p3: "#9A6440", p4: "#5E3B26" };
  var PEAUX_NOMS = { p1: "Claire", p2: "Mate", p3: "Foncée", p4: "Très foncée" };
  var COULEURS = { blond: "#F2CB52", chatain: "#A7692F", brun: "#5A3A22", noir: "#1F1A17", roux: "#C9512A", gris: "#C9C4BC", rose: "#FF5FA2", vert: "#3DDC84" };
  var COULEURS_NOMS = { blond: "Blond", chatain: "Châtain", brun: "Brun", noir: "Noir", roux: "Roux", gris: "Poivre et sel", rose: "Rose fluo", vert: "Vert fluo" };
  var FONDS = { orange: "#FF6B2C", bleu: "#2F5BFF", jaune: "#FFD23F" };
  var EXPRESSIONS = { e1: "Sourire", e2: "Grand sourire", e3: "Sûr de lui", e4: "Concentré" };

  // ---- outils de dessin ----
  function sw(w) { return ' stroke="' + INK + '" stroke-width="' + (w || 4) + '" stroke-linejoin="round" stroke-linecap="round"'; }
  function path(d, fill, w, extra) { return '<path d="' + d + '" fill="' + fill + '"' + sw(w) + (extra || "") + '/>'; }
  function line(d, col, w, extra) { return '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (extra || "") + '/>'; }
  function onHead(inner) { return '<g clip-path="url(#tete)">' + inner + '</g>'; } // reste dans le rond de la tête
  function cap(c, y, op) { // cheveux posés sur le crâne jusqu'à la ligne du front
    return onHead('<path d="M18 ' + (y + 4) + ' Q50 ' + (y - 8) + ' 82 ' + (y + 4) + ' L82 0 L18 0 Z" fill="' + c + '"' + (op ? ' fill-opacity="' + op + '"' : "") + '/>');
  }
  function rase(c) { return cap(c, 41, 0.35); } // crâne passé à la tondeuse
  function brille() { return line("M36 38 Q40 33 46 32", "#fff", 3, ' stroke-opacity="0.75"'); } // reflet du crâne
  function loc(d, col, w) { return line(d, INK, w + 4) + line(d, col, w); }
  function cloud(pts, r, col) {
    var a = "", b = "";
    for (var i = 0; i < pts.length; i++) {
      a += '<circle cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="' + r + '" fill="' + col + '"' + sw(3.5) + '/>';
      b += '<circle cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="' + (r - 1.8) + '" fill="' + col + '"/>';
    }
    return a + b;
  }

  // ---- les coupes ----
  // back = derrière la tête, under = sur le crâne (sous le contour), over = volume par-dessus
  var COUPES = {
    chauve: { nom: "Boule à zéro", over: function () { return brille(); } },
    couronne: { nom: "Le professeur", over: function (c) {
      return cloud([[27, 44], [24, 51], [27, 58]], 6, c) + cloud([[73, 44], [76, 51], [73, 58]], 6, c) + brille();
    } },
    iroquois: { nom: "Iroquois", under: rase,
      over: function (c) { return path("M43 36 L37 16 L45 22 L44 6 L50 16 L56 6 L55 22 L63 16 L57 36 Q50 33 43 36 Z", c, 3.5); } },
    pics: { nom: "Pics", over: function (c) {
      return path("M26 44 L20 30 L30 32 L27 18 L38 26 L41 10 L48 23 L56 8 L59 24 L70 16 L69 31 L80 29 L74 44 Q62 34 50 35 Q38 34 26 44 Z", c, 3.5);
    } },
    bol: { nom: "Coupe au bol", over: function (c) {
      return path("M24 54 Q20 17 50 17 Q80 17 76 54 L71 54 L71 43 L29 43 L29 54 Z", c, 3.5);
    } },
    mulet: { nom: "Mulet", back: function (c) {
      return path("M30 64 Q26 78 20 88 L28 86 L30 92 L37 86 L44 90 L50 84 L56 90 L63 86 L70 92 L72 86 L80 88 Q74 78 70 64 Z", c, 3.5);
    }, under: rase, over: function (c) {
      return path("M32 40 Q31 22 50 21 Q69 22 68 40 L63 35 L58 38 L53 34 L48 38 L43 34 L37 38 Z", c, 3.5);
    } },
    banane: { nom: "Banane", under: rase, over: function (c) {
      return path("M28 42 Q20 24 34 15 Q50 5 74 10 Q86 14 82 23 Q74 20 67 25 Q73 32 72 42 Q62 34 50 35 Q38 34 28 42 Z", c, 3.5) +
             line("M38 22 Q54 12 74 15", INK, 2.5);
    } },
    afro: { nom: "Afro géant", back: function (c) {
      return cloud([[50, 14], [36, 16], [64, 16], [25, 25], [75, 25], [20, 38], [80, 38], [21, 51], [79, 51], [42, 22], [58, 22], [33, 30], [67, 30], [50, 26]], 11, c);
    }, under: function (c) { return cap(c, 40); } },
    hightop: { nom: "High-top géant", under: rase, over: function (c) {
      return path("M31 42 L30 6 Q30 2 34 2 L66 2 Q70 2 70 6 L69 42 Q60 35 50 35 Q40 35 31 42 Z", c, 3.5) +
             line("M30 18 H70", INK, 2.5, ' stroke-opacity="0.35"');
    } },
    palmier: { nom: "Palmier", under: rase, over: function (c) {
      return loc("M50 26 Q38 12 24 14", c, 5) + loc("M50 26 Q42 8 32 4", c, 5) + loc("M50 26 Q52 6 50 0", c, 5) +
             loc("M50 26 Q58 8 68 4", c, 5) + loc("M50 26 Q62 12 76 14", c, 5) +
             path("M45 24 H55 V31 H45 Z", "#FFD23F", 3);
    } },
    cornes: { nom: "Cornes", under: function (c) { return cap(c, 41); }, over: function (c) {
      return '<circle cx="33" cy="27" r="9" fill="' + c + '"' + sw(3.5) + '/><circle cx="67" cy="27" r="9" fill="' + c + '"' + sw(3.5) + '/>' +
             path("M29 40 Q29 26 50 26 Q71 26 71 40 Q62 34 50 34 Q38 34 29 40 Z", c, 3.5);
    } },
    houppe: { nom: "Houppette", under: rase, over: function (c) {
      return loc("M49 33 Q44 16 56 12 Q66 12 63 22 Q60 27 55 23", c, 6);
    } },
    eclair: { nom: "Éclair", under: function (c) {
      return cap(c, 41, 0.55) + onHead(line("M27 46 L34 38 L33 43 L41 34", "#FFD23F", 3));
    }, over: function (c) { return path("M36 34 Q38 24 50 23 Q62 24 64 34 Q57 30 50 31 Q43 30 36 34 Z", c, 3); } },
    dreads: { nom: "Dreads XXL", back: function (c) {
      return loc("M27 36 Q18 56 22 82", c, 6) + loc("M33 30 Q24 54 30 86", c, 6) + loc("M73 36 Q82 56 78 82", c, 6) + loc("M67 30 Q76 54 70 86", c, 6);
    }, under: function (c) { return cap(c, 40); },
      over: function (c) {
        return loc("M36 28 Q28 36 29 50", c, 6) + loc("M64 28 Q72 36 71 50", c, 6) +
               loc("M43 24 Q37 32 38 44", c, 6) + loc("M57 24 Q63 32 62 44", c, 6) + loc("M50 20 L50 32", c, 6);
      } }
  };

  // ---- pilosités ----
  var PILOS = {
    rien: { nom: "Rien", dessin: function () { return ""; } },
    guidon: { nom: "Guidon", dessin: function (c) {
      return path("M50 60 Q42 56 35 60 Q29 62 29 55 Q26 62 31 65 Q40 67 50 62.5 Q60 67 69 65 Q74 62 71 55 Q71 62 65 60 Q58 56 50 60 Z", c, 2.5);
    } },
    morse: { nom: "Morse", sansBouche: true, dessin: function (c) {
      return path("M35 59 Q50 52 65 59 Q68 68 62 71 L59 66 L56 71 L53 66 L50 71 L47 66 L44 71 L41 66 L38 71 Q32 68 35 59 Z", c, 3);
    } },
    rouflaquettes: { nom: "Rouflaquettes", dessin: function (c) {
      return onHead('<path d="M18 40 L32 40 Q33 58 43 66 Q38 74 30 70 Q22 64 18 52 Z M82 40 L68 40 Q67 58 57 66 Q62 74 70 70 Q78 64 82 52 Z" fill="' + c + '"' + sw(3) + '/>');
    } },
    pointu: { nom: "Bouc pointu", dessin: function (c) {
      return path("M38 60 Q50 55 62 60 Q64 57 65 54 M38 60 Q36 57 35 54", "none", 2.5) +
             path("M38 60 Q50 55 62 60 Q50 59 38 60 Z", c, 2.5) + path("M45 72 Q50 70 55 72 L50 90 Z", c, 3);
    } },
    biker: { nom: "Fer à cheval", dessin: function (c) {
      return path("M38 60 Q50 54 62 60 L63 80 L57 80 L56 64 Q50 61 44 64 L43 80 L37 80 Z", c, 3);
    } },
    viking: { nom: "Viking", petiteBouche: true, dessin: function (c) {
      return path("M25 50 Q24 80 36 88 L38 98 L44 98 L44 90 Q50 92 56 90 L56 98 L62 98 L64 88 Q76 80 75 50 Q68 66 60 67 Q50 62 40 67 Q32 66 25 50 Z", c, 4) +
             line("M38 90 L44 92 M38 94 L44 96 M56 92 L62 90 M56 96 L62 94", INK, 2) +
             path("M38 61 Q50 55 62 61 Q56 65 50 62 Q44 65 38 61 Z", c, 3) + line("M45 70 H55", "#fff", 3);
    } }
  };
  var BARBES = {}; for (var kb in PILOS) BARBES[kb] = PILOS[kb].nom;

  function bouche(e, p) {
    if (p.sansBouche || p.petiteBouche) return "";
    if (e === "e2") return '<path d="M40 63 H60 Q58 72 50 72 Q42 72 40 63 Z" fill="#fff"' + sw(3.5) + '/>';
    if (e === "e3") return line("M42 65 Q52 70 59 62", INK, 4);
    if (e === "e4") return line("M43 66 H57", INK, 4);
    return line("M41 64 Q50 71 59 64", INK, 4);
  }

  // ---- anciens codes ----
  // Les 8 têtes fixes de la toute première version
  var TRES_ANCIENS = {
    a1: "p1-pics-brun-rien-e1-orange", a2: "p3-hightop-noir-rien-e2-bleu", a3: "p4-afro-noir-rien-e1-jaune",
    a4: "p2-pics-brun-viking-e1-orange", a5: "p3-chauve-noir-rien-e1-orange", a6: "p1-iroquois-roux-rien-e4-bleu",
    a7: "p3-palmier-noir-rien-e2-jaune", a8: "p1-bol-chatain-guidon-e1-jaune"
  };
  // Version 1.1 (coupes classiques, barbes b0 à b4)
  var COUPES_11 = { buzz: "chauve", waves: "eclair", court: "pics", crop: "bol", midpart: "mulet", quiff: "banane", flow: "mulet",
    manbun: "palmier", boucles: "afro", afro: "afro", twists: "palmier", castle: "dreads", tresses: "iroquois", hightop: "hightop" };
  var BARBES_11 = { b0: "rien", b1: "guidon", b2: "pointu", b3: "biker", b4: "viking" };

  // =====================================================================
  // VERSION FEMMES : visage ovale, ses coupes, ses couleurs, ses accessoires.
  // Le code commence par "f" au lieu de "p" :
  //   peau-coupe-couleur-accessoire-expression-fond, ex. "f3-choucroute-violet-etoiles-e5-bleu"
  // =====================================================================
  var F_COULEURS = {}, F_COULEURS_NOMS = {}, kc;
  for (kc in COULEURS) { F_COULEURS[kc] = COULEURS[kc]; F_COULEURS_NOMS[kc] = COULEURS_NOMS[kc]; }
  F_COULEURS.violet = "#9B5CFF"; F_COULEURS_NOMS.violet = "Violet";
  F_COULEURS.turquoise = "#2ED9D0"; F_COULEURS_NOMS.turquoise = "Turquoise";
  F_COULEURS.cerise = "#E0264F"; F_COULEURS_NOMS.cerise = "Rouge cerise";
  F_COULEURS_NOMS.gris = "Gris assumé";
  var F_EXPRESSIONS = { e1: "Sourire", e2: "Grand sourire", e3: "Sûre d'elle", e4: "Concentrée", e5: "Clin d'œil", e6: "Tire la langue" };

  // Frange / raie : la masse de cheveux posée sur le haut du front
  function calotte(c) { return path("M28 50 Q27 25 50 25 Q73 25 72 50 Q69 39 50 37 Q31 39 28 50 Z", c, 3.5); }
  function raie(c) { return path("M27 53 Q24 24 50 24 Q76 24 73 53 Q70 41 50 34 Q30 41 27 53 Z", c, 3.5); }

  var F_COUPES = {
    choucroute: { nom: "Choucroute", over: function (c) {
      return path("M28 50 Q20 34 27 20 Q32 7 50 7 Q68 7 73 20 Q80 34 72 50 Q68 39 50 38 Q32 39 28 50 Z", c, 3.5) +
             line("M28 27 Q48 34 71 22 M33 16 Q50 22 66 13", INK, 2.5);
    } },
    chignon: { nom: "Chignon géant", over: function (c) {
      return '<circle cx="50" cy="16" r="12.5" fill="' + c + '"' + sw(3.5) + '/>' + line("M43 17 Q45 9 53 11 Q59 15 53 20", INK, 2.5) + calotte(c);
    } },
    macarons: { nom: "Macarons", over: function (c) {
      return '<circle cx="27" cy="26" r="11" fill="' + c + '"' + sw(3.5) + '/><circle cx="73" cy="26" r="11" fill="' + c + '"' + sw(3.5) + '/>' +
             line("M23 27 Q24 21 29 23 Q31 27 27 28 M77 27 Q76 21 71 23 Q69 27 73 28", INK, 2.2) + raie(c);
    } },
    couettes: { nom: "Couettes ressort", back: function (c) {
      return cloud([[21, 40], [15, 49], [21, 58], [14, 67], [20, 76]], 7.5, c) + cloud([[79, 40], [85, 49], [79, 58], [86, 67], [80, 76]], 7.5, c);
    }, over: function (c) { return raie(c) + '<circle cx="26" cy="38" r="3.6" fill="#FF6B2C"' + sw(2.5) + '/><circle cx="74" cy="38" r="3.6" fill="#FF6B2C"' + sw(2.5) + '/>'; } },
    fifi: { nom: "Tresses à l'horizontale", back: function (c) {
      return cloud([[25, 47], [18, 43], [12, 38]], 5.5, c) + cloud([[75, 47], [82, 43], [88, 38]], 5.5, c) +
             path("M10 35 L5 27 L14 30 Z", c, 3) + path("M90 35 L95 27 L86 30 Z", c, 3);
    }, over: raie },
    fusee: { nom: "Queue fusée", back: function (c) {
      return path("M57 27 Q62 6 80 8 Q93 12 90 34 Q88 52 93 66 Q80 62 77 46 Q74 30 62 32 Z", c, 3.5) + line("M72 17 Q84 18 82 38", INK, 2.5);
    }, over: function (c) { return calotte(c) + path("M55 21 L65 26 L61 33 L52 28 Z", "#FFFFFF", 3); } },
    carre: { nom: "Carré à frange", back: function (c) {
      return path("M24 74 Q17 22 50 21 Q83 22 76 74 Z", c, 3.5);
    }, over: function (c) { return path("M27 56 L27 46 Q27 21 50 21 Q73 21 73 46 L73 56 L69 43 L31 43 Z", c, 3.5); } },
    sirene: { nom: "Sirène", back: function (c) {
      return path("M50 20 Q20 20 21 46 Q12 56 20 66 Q10 76 18 88 Q28 96 36 88 L64 88 Q72 96 82 88 Q90 76 80 66 Q88 56 79 46 Q80 20 50 20 Z", c, 3.5);
    }, over: raie },
    boucles: { nom: "Nuage de boucles", back: function (c) {
      return cloud([[50, 17], [36, 18], [64, 18], [25, 27], [75, 27], [19, 40], [81, 40], [17, 54], [83, 54], [21, 67], [79, 67], [42, 26], [58, 26]], 10.5, c);
    }, over: function (c) { return cloud([[34, 37], [42, 32], [50, 31], [58, 32], [66, 37]], 6, c); } },
    perles: { nom: "Tresses à perles", back: function (c) {
      var a = "", x = [21, 28, 72, 79], i;
      for (i = 0; i < 4; i++) a += loc("M" + (x[i] < 50 ? 34 : 66) + " 32 Q" + x[i] + " 40 " + x[i] + " 80", c, 5);
      for (i = 0; i < 4; i++) a += '<circle cx="' + x[i] + '" cy="82" r="4.4" fill="' + ["#FFD23F", "#FF5FA2", "#3DDC84", "#FFFFFF"][i] + '"' + sw(2.5) + '/>';
      return a;
    }, over: function (c) { return raie(c) + line("M42 27 L38 37 M50 25 V34 M58 27 L62 37", INK, 2.2, ' stroke-opacity="0.6"'); } },
    reveil: { nom: "Réveil difficile", back: function (c) {
      return path("M26 66 L15 70 L20 58 L8 54 L19 46 L9 34 L22 35 L19 20 L32 25 L36 10 L45 20 L54 7 L59 20 L72 11 L71 25 L85 21 L79 35 L92 38 L81 47 L91 57 L80 59 L84 71 L74 66 Z", c, 3.5);
    }, over: function (c) { return path("M28 49 Q27 27 50 26 Q73 27 72 49 L65 39 L60 45 L52 37 L45 45 L39 38 Z", c, 3.5); } },
    garconne: { nom: "Courte en bataille", over: function (c) {
      return path("M28 54 Q21 34 33 24 L30 15 L41 20 L46 11 L52 19 L62 13 L63 22 L74 22 L71 31 Q76 40 72 54 L68 43 Q56 45 44 36 Q36 43 32 43 Z", c, 3.5);
    } },
    crete: { nom: "Crête punk", under: function (c) { return onHead('<path d="M18 46 Q50 34 82 46 V0 H18 Z" fill="' + c + '" fill-opacity="0.35"/>'); }, over: function (c) {
      return path("M41 38 L31 20 L41 23 L40 8 L49 17 L58 5 L59 19 L71 14 L62 27 L66 32 L57 38 Q49 34 41 38 Z", c, 3.5);
    } },
    zero: { nom: "Boule à zéro", over: function () { return line("M37 38 Q41 33 47 32", "#fff", 3, ' stroke-opacity="0.75"'); } },
    foulard: { nom: "Foulard", back: function (c) {
      return path("M50 19 Q21 20 22 54 Q22 78 34 88 L30 98 H72 L68 88 Q78 78 78 54 Q79 20 50 19 Z", c, 3.5);
    }, over: function (c) {
      return '<path fill-rule="evenodd" d="M50 19 Q21 20 22 54 Q22 82 50 88 Q78 82 78 54 Q79 20 50 19 Z M50 35 Q68 35 68 55 Q68 76 50 78 Q32 76 32 55 Q32 35 50 35 Z" fill="' + c + '"' + sw(3.5) + '/>' +
             line("M36 86 Q56 88 72 74", INK, 2.5);
    } }
  };

  var F_ACCESSOIRES = {
    rien: { nom: "Rien", dessin: function () { return ""; } },
    rousseur: { nom: "Taches de rousseur", dessin: function () {
      var pts = [[36, 61], [40, 63], [37, 65], [64, 61], [60, 63], [63, 65]], a = "";
      for (var i = 0; i < 6; i++) a += '<circle cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="1.3" fill="#8A3F1C"/>';
      return a;
    } },
    creoles: { nom: "Créoles géantes", dessin: function () {
      return '<circle cx="25" cy="71" r="8.5" fill="none"' + sw(6.5) + '/><circle cx="75" cy="71" r="8.5" fill="none"' + sw(6.5) + '/>' +
             '<circle cx="25" cy="71" r="8.5" fill="none" stroke="#FFD23F" stroke-width="3"/><circle cx="75" cy="71" r="8.5" fill="none" stroke="#FFD23F" stroke-width="3"/>';
    } },
    levres: { nom: "Rouge qui claque", sansBouche: true, dessin: function () {
      return path("M40 66 Q45 60 50 63.5 Q55 60 60 66 Q56 73 50 73 Q44 73 40 66 Z", "#E0264F", 3) + line("M43 66.5 Q50 68.5 57 66.5", INK, 2);
    } },
    rondes: { nom: "Lunettes de mamie", dessin: function () {
      return '<circle cx="41" cy="54" r="8.5" fill="#fff" fill-opacity="0.15"' + sw(3.2) + '/><circle cx="59" cy="54" r="8.5" fill="#fff" fill-opacity="0.15"' + sw(3.2) + '/>' + line("M49.5 53 H50.5", INK, 3);
    } },
    etoiles: { nom: "Lunettes de star", sansYeux: true, dessin: function () {
      function et(x) { var d = "", i, r, a; for (i = 0; i < 10; i++) { r = i % 2 ? 5 : 11; a = -Math.PI / 2 + i * Math.PI / 5; d += (i ? "L" : "M") + (x + r * Math.cos(a)).toFixed(1) + " " + (54 + r * Math.sin(a)).toFixed(1); } return d + "Z"; }
      return path(et(39.5), "#FF5FA2", 3) + path(et(60.5), "#FF5FA2", 3) + line("M47 53 H53", INK, 3);
    } },
    bandeau: { nom: "Bandeau de sport", dessus: true, dessin: function () {
      return path("M27.5 46 Q50 34 72.5 46 L73 38 Q50 26 27 38 Z", "#FFFFFF", 3) + line("M29 42 Q50 30 71 42", "#E0264F", 2.5);
    } },
    guerriere: { nom: "Peinture de guerre", dessin: function () {
      return line("M33.5 61 L41 63 M34.5 65.5 L41 67 M66.5 61 L59 63 M65.5 65.5 L59 67", INK, 4.6) + line("M33.5 61 L41 63 M34.5 65.5 L41 67 M66.5 61 L59 63 M65.5 65.5 L59 67", "#3DDC84", 2.4);
    } },
    bulle: { nom: "Bulle de chewing-gum", sansBouche: true, dessin: function () {
      return '<circle cx="50" cy="71" r="10.5" fill="#FF8CC0"' + sw(3.2) + '/>' + line("M45 68 Q46 65 49 64.5", "#fff", 2.5);
    } },
    concombre: { nom: "Masque concombre", sansYeux: true, dessin: function () {
      function r(x) { return '<circle cx="' + x + '" cy="54" r="8" fill="#BDEB8B" stroke="' + INK + '" stroke-width="3"/><circle cx="' + x + '" cy="54" r="5.6" fill="none" stroke="#4FA83D" stroke-width="1.6"/>' + line("M" + (x - 2) + " 53 V54 M" + (x + 2) + " 53 V54 M" + x + " 56.5 V57", "#4FA83D", 1.8); }
      return r(40.5) + r(59.5);
    } },
    moustache: { nom: "Fausse moustache", dessin: function () {
      return line("M66 63 L80 84", INK, 5) + line("M66 63 L80 84", "#FFD23F", 2.2) +
             path("M50 61 Q43 56 36 60.5 Q31 62 31 57 Q28 63 33 65.5 Q42 67.5 50 63.5 Q58 67.5 67 65.5 Q72 63 69 57 Q69 62 64 60.5 Q57 56 50 61 Z", INK, 1.5);
    } }
  };
  var F_ACC_NOMS = {}; for (var ka in F_ACCESSOIRES) F_ACC_NOMS[ka] = F_ACCESSOIRES[ka].nom;
  var F_DEFAUT = { peau: "f1", coupe: "chignon", couleur: "brun", barbe: "rien", expr: "e1", fond: "orange" };
  var F_PEAUX = { f1: PEAUX.p1, f2: PEAUX.p2, f3: PEAUX.p3, f4: PEAUX.p4 };
  var F_PEAUX_NOMS = { f1: PEAUX_NOMS.p1, f2: PEAUX_NOMS.p2, f3: PEAUX_NOMS.p3, f4: PEAUX_NOMS.p4 };

  function visageFemme(o, hair) {
    var skin = F_PEAUX[o.peau], cp = F_COUPES[o.coupe], ac = F_ACCESSOIRES[o.barbe], e = o.expr;
    var b = cp.back ? cp.back(hair) : "";
    b += '<ellipse cx="50" cy="54.5" rx="21" ry="26" fill="' + skin + '"/>';
    if (cp.under) b += cp.under(hair);
    b += '<ellipse cx="50" cy="54.5" rx="21" ry="26" fill="none"' + sw(4) + '/>';
    b += onHead('<circle cx="35" cy="63" r="4" fill="#FF5F6D" fill-opacity="0.35"/><circle cx="65" cy="63" r="4" fill="#FF5F6D" fill-opacity="0.35"/>'); // joues
    b += e === "e4" ? line("M37 46.5 L45 48 M55 48 L63 46.5", INK, 3) : line("M37 47 Q41 44 45 46 M55 46 Q59 44 63 47", INK, 3);
    if (!ac.sansYeux) {
      b += '<circle cx="42" cy="54" r="3.3" fill="' + INK + '"/>' + line("M39.5 52 L36 50.5 M39 54.5 L35.5 54.5", INK, 2);
      b += e === "e5" ? line("M54.5 55 Q58.5 51.5 62.5 55", INK, 3.2) :
        '<circle cx="58" cy="54" r="3.3" fill="' + INK + '"/>' + line("M60.5 52 L64 50.5 M61 54.5 L64.5 54.5", INK, 2);
    }
    if (!ac.sansBouche) {
      if (e === "e2") b += '<path d="M41 64.5 H59 Q57 73 50 73 Q43 73 41 64.5 Z" fill="#fff"' + sw(3.2) + '/>';
      else if (e === "e3") b += line("M43 67 Q52 71 58 64", INK, 3.6);
      else if (e === "e4") b += line("M44 67.5 H56", INK, 3.6);
      else if (e === "e6") b += path("M47 68 H57 V72 Q57 77 52 77 Q47 77 47 72 Z", "#FF5F8A", 2.8) + line("M41 66 Q50 71 59 66", INK, 3.6);
      else b += line("M42 65.5 Q50 72 58 65.5", INK, 3.6);
    }
    if (!ac.dessus) b += ac.dessin();
    if (cp.over) b += cp.over(hair);
    if (ac.dessus) b += ac.dessin();
    return b;
  }

  // Les réglages proposés à l'écran selon la forme du visage
  function jeu(femme) {
    return femme ? { PEAUX: F_PEAUX, PEAUX_NOMS: F_PEAUX_NOMS, COUPES: F_COUPES, COULEURS: F_COULEURS, COULEURS_NOMS: F_COULEURS_NOMS, BARBES: F_ACC_NOMS, EXPRESSIONS: F_EXPRESSIONS, DEFAUT: F_DEFAUT }
                 : { PEAUX: PEAUX, PEAUX_NOMS: PEAUX_NOMS, COUPES: COUPES, COULEURS: COULEURS, COULEURS_NOMS: COULEURS_NOMS, BARBES: BARBES, EXPRESSIONS: EXPRESSIONS, DEFAUT: DEFAUT };
  }
  function estFemme(c) { return /^f[1-4]-/.test(String(c || "")); }

  // ---- lire / écrire le code ----
  var DEFAUT = { peau: "p1", coupe: "pics", couleur: "brun", barbe: "rien", expr: "e1", fond: "orange" };
  function parse(code) {
    var o = {}, k;
    if (estFemme(code)) {
      var j = jeu(true), q = String(code).split("-");
      for (k in F_DEFAUT) o[k] = F_DEFAUT[k];
      if (j.PEAUX[q[0]]) o.peau = q[0];
      if (j.COUPES[q[1]]) o.coupe = q[1];
      if (j.COULEURS[q[2]]) o.couleur = q[2];
      if (j.BARBES[q[3]]) o.barbe = q[3];
      if (j.EXPRESSIONS[q[4]]) o.expr = q[4];
      if (FONDS[q[5]]) o.fond = q[5];
      return o;
    }
    for (k in DEFAUT) o[k] = DEFAUT[k];
    if (TRES_ANCIENS[code]) code = TRES_ANCIENS[code];
    var p = String(code || "").split("-");
    if (BARBES_11[p[3]]) { p[1] = COUPES_11[p[1]]; p[3] = BARBES_11[p[3]]; }
    if (PEAUX[p[0]]) o.peau = p[0];
    if (COUPES[p[1]]) o.coupe = p[1];
    if (COULEURS[p[2]]) o.couleur = p[2];
    if (PILOS[p[3]]) o.barbe = p[3];
    if (EXPRESSIONS[p[4]]) o.expr = p[4];
    if (FONDS[p[5]]) o.fond = p[5];
    return o;
  }
  function code(o) { return [o.peau, o.coupe, o.couleur, o.barbe, o.expr, o.fond].join("-"); }
  function pick(obj) { var k = Object.keys(obj); return k[Math.floor(Math.random() * k.length)]; }
  function random(femme) { // une tête au hasard, pour démarrer
    if (femme) return code({ peau: pick(F_PEAUX), coupe: pick(F_COUPES), couleur: pick(F_COULEURS),
                  barbe: Math.random() < 0.35 ? "rien" : pick(F_ACCESSOIRES), expr: pick(F_EXPRESSIONS), fond: pick(FONDS) });
    return code({ peau: pick(PEAUX), coupe: pick(COUPES), couleur: pick(COULEURS),
                  barbe: Math.random() < 0.4 ? "rien" : pick(PILOS), expr: pick(EXPRESSIONS), fond: pick(FONDS) });
  }

  // ---- dessin complet ----
  var uid = 0;
  function svg(c, size) {
    var o = typeof c === "string" ? parse(c) : c;
    var femme = !!F_PEAUX[o.peau];
    var skin = PEAUX[o.peau], hair = (femme ? F_COULEURS : COULEURS)[o.couleur], cp = COUPES[o.coupe], pil = PILOS[o.barbe];
    var poils = o.couleur === "blond" ? "#D9AE3A" : hair;
    var id = "t" + (uid++);
    var s = '<svg class="avatar-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="' + (size || 56) + '" height="' + (size || 56) + '" role="img" aria-label="Avatar">' +
      '<defs><clipPath id="cadre' + id + '"><rect x="3" y="3" width="94" height="94" rx="18"/></clipPath>' +
      '<clipPath id="tete' + id + '">' + (femme ? '<ellipse cx="50" cy="54.5" rx="21" ry="26"/>' : '<circle cx="50" cy="54" r="24"/>') + '</clipPath></defs>' +
      '<g clip-path="url(#cadre' + id + ')"><rect width="100" height="100" fill="' + FONDS[o.fond] + '"/>';
    var body = "";
    if (femme) body = visageFemme(o, hair);
    else {
      if (cp.back) body += cp.back(hair);
      body += '<circle cx="50" cy="54" r="24" fill="' + skin + '"/>';
      if (cp.under) body += cp.under(hair);
      body += '<circle cx="50" cy="54" r="24" fill="none"' + sw(4) + '/>';
      body += line("M35.5 46.5 L45 45.5 M55 45.5 L64.5 46.5", INK, 4); // sourcils
      body += '<circle cx="41" cy="53" r="3.4" fill="' + INK + '"/><circle cx="59" cy="53" r="3.4" fill="' + INK + '"/>';
      body += bouche(o.expr, pil);
      body += pil.dessin(poils);
      if (cp.over) body += cp.over(hair);
    }
    s += body.replace(/url\(#tete\)/g, "url(#tete" + id + ")");
    s += '</g><rect x="3" y="3" width="94" height="94" rx="18" fill="none"' + sw(5) + '/></svg>';
    return s;
  }

  var api = { svg: svg, jeu: jeu, estFemme: estFemme, parse: parse, code: code, random: random, PEAUX: PEAUX, PEAUX_NOMS: PEAUX_NOMS, COULEURS: COULEURS, COULEURS_NOMS: COULEURS_NOMS,
              FONDS: FONDS, BARBES: BARBES, EXPRESSIONS: EXPRESSIONS, COUPES: COUPES, DEFAUT: DEFAUT };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.TAC_AVATARS = api;
})();
