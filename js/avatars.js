/* =====================================================================
   TAC : les têtes personnalisables (style figurine, juste la tête)
   Chaque joueur compose sa tête. Elle est enregistrée dans la base sous
   la forme d'un petit code texte (colonne "avatar" de la table profiles).
   Une tête = un petit code texte, ex. "p4-castle-noir-b2-e2-orange"
     peau        p1 claire, p2 mate, p3 foncée, p4 très foncée
     coupe       voir COUPES
     couleur     voir COULEURS
     barbe       b0 rien, b1 moustache, b2 bouc, b3 barbe complète, b4 grosse barbe
     expression  e1 sourire, e2 grand sourire, e3 sûr de lui, e4 concentré
     fond        orange, bleu, jaune
   ===================================================================== */
(function () {
  var INK = "#111";
  var PEAUX = { p1: "#F6D2B3", p2: "#DDA878", p3: "#9A6440", p4: "#5E3B26" };
  var PEAUX_NOMS = { p1: "Claire", p2: "Mate", p3: "Foncée", p4: "Très foncée" };
  var COULEURS = { blond: "#F2CB52", chatain: "#A7692F", brun: "#5A3A22", noir: "#1F1A17", roux: "#C9512A", gris: "#C9C4BC" };
  var COULEURS_NOMS = { blond: "Blond", chatain: "Châtain", brun: "Brun", noir: "Noir", roux: "Roux", gris: "Poivre et sel" };
  var FONDS = { orange: "#FF6B2C", bleu: "#2F5BFF", jaune: "#FFD23F" };
  var BARBES = { b0: "Rien", b1: "Moustache", b2: "Bouc", b3: "Barbe complète", b4: "Grosse barbe" };
  var EXPRESSIONS = { e1: "Sourire", e2: "Grand sourire", e3: "Sûr de lui", e4: "Concentré" };

  // ---- outils de dessin ----
  function sw(w) { return ' stroke="' + INK + '" stroke-width="' + (w || 4) + '" stroke-linejoin="round" stroke-linecap="round"'; }
  function path(d, fill, w, extra) { return '<path d="' + d + '" fill="' + fill + '"' + sw(w) + (extra || "") + '/>'; }
  function line(d, col, w, extra) { return '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (extra || "") + '/>'; }
  function onHead(inner) { return '<g clip-path="url(#tete)">' + inner + '</g>'; } // reste dans le rond de la tête
  // Les cheveux posés sur le crâne, jusqu'à la ligne du front (y = hauteur du front)
  function cap(c, y, op) {
    return onHead('<path d="M18 ' + (y + 4) + ' Q50 ' + (y - 8) + ' 82 ' + (y + 4) + ' L82 0 L18 0 Z" fill="' + c + '"' + (op ? ' fill-opacity="' + op + '"' : "") + '/>');
  }
  // Côtés dégradés (plus clairs, comme passés à la tondeuse)
  function fade(c, low) {
    var y = low ? 62 : 56;
    return onHead('<path d="M18 30 L33 30 Q32 44 31 ' + y + ' L18 ' + y + ' Z M82 30 L67 30 Q68 44 69 ' + y + ' L82 ' + y + ' Z" fill="' + c + '" fill-opacity="0.45"/>');
  }
  // Mèche / loc : trait épais avec contour noir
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
  // under = dessiné sur la tête (sous le contour), over = volume par-dessus, back = derrière la tête
  var COUPES = {
    buzz: { nom: "Buzz cut", under: function (c) { return cap(c, 40, 0.6); } },
    waves: { nom: "Waves", under: function (c) {
      return cap(c, 40) + onHead(line("M30 40 Q50 28 70 40 M33 34 Q50 24 67 34 M38 29 Q50 22 62 29", "#fff", 2, ' stroke-opacity="0.35"'));
    }},
    court: { nom: "Court dégradé", under: function (c) { return cap(c, 41) + fade(c); },
      over: function (c) { return path("M28 41 Q27 20 50 19 Q73 20 72 41 Q68 34 60 35 Q56 31 50 35 Q42 32 36 36 Q31 36 28 41 Z", c, 3.5) + line("M40 24 Q50 21 60 25", INK, 2.5); } },
    crop: { nom: "French crop", under: function (c) { return cap(c, 41) + fade(c); },
      over: function (c) { return path("M27 41 Q26 18 50 17 Q74 18 73 41 L67 37 L63 40.5 L58 37 L53 40.5 L48 37 L43 40.5 L38 37 L33 40.5 Z", c, 3.5); } },
    midpart: { nom: "Raie au milieu", under: function (c) { return cap(c, 41) + fade(c); },
      over: function (c) {
        return path("M26 40 Q24 18 50 17 Q76 18 74 40 Q62 30 50 30 Q38 30 26 40 Z", c, 3.5) +
               path("M50 22 Q34 18 26 30 Q22 40 26 49 Q29 40 36 35 Q44 31 50 30 Z", c, 3.5) +
               path("M50 22 Q66 18 74 30 Q78 40 74 49 Q71 40 64 35 Q56 31 50 30 Z", c, 3.5);
      } },
    quiff: { nom: "Banane", under: function (c) { return cap(c, 41) + fade(c); },
      over: function (c) { return path("M29 40 Q26 22 42 18 Q60 12 72 24 Q76 32 71 40 Q62 31 50 32 Q40 32 29 40 Z", c, 3.5) + line("M44 22 Q56 18 66 26", INK, 2.5); } },
    flow: { nom: "Mi-long en arrière", back: function (c) {
      return path("M21 46 Q18 18 50 18 Q82 18 79 46 L81 62 Q75 68 69 62 L31 62 Q25 68 19 62 Z", c, 3.5);
    }, over: function (c) { return path("M27 44 Q24 18 50 17 Q76 18 73 44 Q66 30 50 31 Q34 30 27 44 Z", c, 3.5) + line("M38 23 Q50 20 62 25 M36 30 Q46 26 56 28", INK, 2.5); } },
    manbun: { nom: "Chignon", under: function (c) { return cap(c, 41) + fade(c); },
      over: function (c) { return '<circle cx="50" cy="20" r="8" fill="' + c + '"' + sw(3.5) + '/>' + path("M29 39 Q29 25 50 25 Q71 25 71 39 Q62 33 50 33 Q38 33 29 39 Z", c, 3.5) + line("M42 28 L50 33 L58 28", INK, 2.5); } },
    boucles: { nom: "Bouclés dégradé", under: function (c) { return cap(c, 41) + fade(c); },
      over: function (c) { return cloud([[33, 34], [40, 28], [48, 25], [56, 26], [63, 30], [68, 36], [38, 36], [46, 32], [54, 33], [61, 36], [50, 29]], 6, c); } },
    afro: { nom: "Afro dégradé", under: function (c) { return cap(c, 41) + fade(c, true); },
      over: function (c) { return cloud([[31, 34], [36, 25], [44, 19], [52, 17], [60, 20], [66, 27], [69, 35], [42, 29], [50, 26], [58, 29], [46, 34], [56, 35], [37, 35], [63, 35]], 7.5, c); } },
    twists: { nom: "Twists", under: function (c) { return cap(c, 41) + fade(c, true); },
      over: function (c) {
        var s = "", xs = [33, 39, 45, 51, 57, 63, 68];
        for (var i = 0; i < xs.length; i++) { var top = 20 + Math.abs(xs[i] - 50) * 0.35; s += loc("M" + xs[i] + " " + (top + 16) + " L" + (xs[i] + 1) + " " + top, c, 5); }
        return s;
      } },
    castle: { nom: "Dreads", back: function (c) {
      return loc("M27 36 Q22 50 24 64", c, 5.5) + loc("M73 36 Q78 50 76 64", c, 5.5);
    }, under: function (c) { return cap(c, 40) + fade(c, true); },
      over: function (c) {
        return loc("M34 30 Q28 38 29 50", c, 5.5) + loc("M66 30 Q72 38 71 50", c, 5.5) +
               loc("M40 26 Q34 32 35 44", c, 5.5) + loc("M60 26 Q66 32 65 44", c, 5.5) +
               loc("M46 24 Q42 30 43 41", c, 5.5) + loc("M54 24 Q58 30 57 41", c, 5.5) + loc("M50 22 L50 30", c, 5.5);
      } },
    tresses: { nom: "Tresses plaquées", under: function (c) {
      return cap(c, 40) + onHead(line("M38 41 Q37 34 40 28 M50 39 L50 26 M62 41 Q63 34 60 28 M44 40 L45 27 M56 40 L55 27", INK, 2));
    } },
    hightop: { nom: "High-top", under: function (c) { return cap(c, 41) + fade(c, true); },
      over: function (c) { return path("M32 40 L32 15 Q32 12 35 12 L65 12 Q68 12 68 15 L68 40 Q60 34 50 34 Q40 34 32 40 Z", c, 3.5); } }
  };

  var BARBE_DESSIN = {
    b0: function () { return ""; },
    b1: function (c) { return path("M38 61 Q44 56 50 59 Q56 56 62 61 Q56 64 50 62 Q44 64 38 61 Z", c, 3); },
    b2: function (c) { return path("M40 61 Q50 57 60 61 L58 63 Q50 61 42 63 Z", c, 2.5) + path("M45 73 Q50 71 55 73 Q55 81 50 82 Q45 81 45 73 Z", c, 3); },
    b3: function (c) { return onHead('<path d="M18 50 Q30 66 40 67 Q50 62 60 67 Q70 66 82 50 L82 100 L18 100 Z" fill="' + c + '"/>'); },
    b4: function (c) { return path("M26 52 Q25 90 50 90 Q75 90 74 52 Q68 66 60 67 Q50 62 40 67 Q32 66 26 52 Z", c, 4); }
  };
  function bouche(e, barbe) {
    if (barbe === "b4") return line("M44 71 H56", "#fff", 3);
    var white = barbe === "b3" ? "#fff" : null;
    if (e === "e2") return '<path d="M40 63 H60 Q58 72 50 72 Q42 72 40 63 Z" fill="#fff"' + sw(3.5) + '/>';
    if (e === "e3") return line("M42 65 Q52 70 59 62", white || INK, 4);
    if (e === "e4") return line("M43 66 H57", white || INK, 4);
    return line("M41 64 Q50 71 59 64", white || INK, 4);
  }

  // ---- lire / écrire le code ----
  var DEFAUT = { peau: "p1", coupe: "court", couleur: "brun", barbe: "b0", expr: "e1", fond: "orange" };
  // Les 8 têtes fixes de la première version, converties en têtes équivalentes
  var ANCIENS = {
    a1: "p1-court-brun-b0-e1-orange", a2: "p3-hightop-noir-b0-e2-bleu", a3: "p4-afro-noir-b0-e1-jaune",
    a4: "p2-court-brun-b4-e1-orange", a5: "p3-buzz-noir-b0-e1-orange", a6: "p1-crop-roux-b0-e4-bleu",
    a7: "p3-manbun-noir-b0-e2-jaune", a8: "p1-court-chatain-b1-e1-jaune"
  };
  function parse(code) {
    var o = {}, k;
    if (ANCIENS[code]) code = ANCIENS[code];
    for (k in DEFAUT) o[k] = DEFAUT[k];
    var p = String(code || "").split("-");
    if (PEAUX[p[0]]) o.peau = p[0];
    if (COUPES[p[1]]) o.coupe = p[1];
    if (COULEURS[p[2]]) o.couleur = p[2];
    if (BARBES[p[3]]) o.barbe = p[3];
    if (EXPRESSIONS[p[4]]) o.expr = p[4];
    if (FONDS[p[5]]) o.fond = p[5];
    return o;
  }
  function code(o) { return [o.peau, o.coupe, o.couleur, o.barbe, o.expr, o.fond].join("-"); }
  function pick(obj) { var k = Object.keys(obj); return k[Math.floor(Math.random() * k.length)]; }
  function random() { // une tête au hasard, pour démarrer
    return code({ peau: pick(PEAUX), coupe: pick(COUPES), couleur: pick({ blond: 1, chatain: 1, brun: 1, noir: 1 }),
                  barbe: Math.random() < 0.6 ? "b0" : pick(BARBES), expr: pick(EXPRESSIONS), fond: pick(FONDS) });
  }

  // ---- dessin complet ----
  var uid = 0;
  function svg(c, size) {
    var o = typeof c === "string" ? parse(c) : c;
    var skin = PEAUX[o.peau], hair = COULEURS[o.couleur], cp = COUPES[o.coupe];
    var id = "t" + (uid++);
    var s = '<svg class="avatar-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="' + (size || 56) + '" height="' + (size || 56) + '" role="img" aria-label="Avatar">' +
      '<defs><clipPath id="cadre' + id + '"><rect x="3" y="3" width="94" height="94" rx="18"/></clipPath>' +
      '<clipPath id="tete' + id + '"><circle cx="50" cy="54" r="24"/></clipPath></defs>' +
      '<g clip-path="url(#cadre' + id + ')"><rect width="100" height="100" fill="' + FONDS[o.fond] + '"/>';
    var body = "";
    if (cp.back) body += cp.back(hair);
    body += '<circle cx="50" cy="54" r="24" fill="' + skin + '"/>';
    if (cp.under) body += cp.under(hair);
    body += BARBE_DESSIN[o.barbe](o.couleur === "blond" ? "#D9AE3A" : hair);
    body += '<circle cx="50" cy="54" r="24" fill="none"' + sw(4) + '/>';
    var ey = o.barbe === "b4" ? 51 : 53;
    body += line("M35.5 46.5 L45 45.5 M55 45.5 L64.5 46.5", INK, 4); // sourcils
    body += '<circle cx="41" cy="' + ey + '" r="3.4" fill="' + INK + '"/><circle cx="59" cy="' + ey + '" r="3.4" fill="' + INK + '"/>';
    body += bouche(o.expr, o.barbe);
    if (cp.over) body += cp.over(hair);
    s += body.replace(/url\(#tete\)/g, "url(#tete" + id + ")");
    s += '</g><rect x="3" y="3" width="94" height="94" rx="18" fill="none"' + sw(5) + '/></svg>';
    return s;
  }

  var api = { svg: svg, parse: parse, code: code, random: random, PEAUX: PEAUX, PEAUX_NOMS: PEAUX_NOMS, COULEURS: COULEURS, COULEURS_NOMS: COULEURS_NOMS,
              FONDS: FONDS, BARBES: BARBES, EXPRESSIONS: EXPRESSIONS, COUPES: COUPES, DEFAUT: DEFAUT };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.TAC_AVATARS = api;
})();
