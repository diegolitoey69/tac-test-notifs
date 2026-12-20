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

  // ---- lire / écrire le code ----
  var DEFAUT = { peau: "p1", coupe: "pics", couleur: "brun", barbe: "rien", expr: "e1", fond: "orange" };
  function parse(code) {
    var o = {}, k;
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
  function random() { // une tête au hasard, pour démarrer
    return code({ peau: pick(PEAUX), coupe: pick(COUPES), couleur: pick(COULEURS),
                  barbe: Math.random() < 0.4 ? "rien" : pick(PILOS), expr: pick(EXPRESSIONS), fond: pick(FONDS) });
  }

  // ---- dessin complet ----
  var uid = 0;
  function svg(c, size) {
    var o = typeof c === "string" ? parse(c) : c;
    var skin = PEAUX[o.peau], hair = COULEURS[o.couleur], cp = COUPES[o.coupe], pil = PILOS[o.barbe];
    var poils = o.couleur === "blond" ? "#D9AE3A" : hair;
    var id = "t" + (uid++);
    var s = '<svg class="avatar-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="' + (size || 56) + '" height="' + (size || 56) + '" role="img" aria-label="Avatar">' +
      '<defs><clipPath id="cadre' + id + '"><rect x="3" y="3" width="94" height="94" rx="18"/></clipPath>' +
      '<clipPath id="tete' + id + '"><circle cx="50" cy="54" r="24"/></clipPath></defs>' +
      '<g clip-path="url(#cadre' + id + ')"><rect width="100" height="100" fill="' + FONDS[o.fond] + '"/>';
    var body = "";
    if (cp.back) body += cp.back(hair);
    body += '<circle cx="50" cy="54" r="24" fill="' + skin + '"/>';
    if (cp.under) body += cp.under(hair);
    body += '<circle cx="50" cy="54" r="24" fill="none"' + sw(4) + '/>';
    body += line("M35.5 46.5 L45 45.5 M55 45.5 L64.5 46.5", INK, 4); // sourcils
    body += '<circle cx="41" cy="53" r="3.4" fill="' + INK + '"/><circle cx="59" cy="53" r="3.4" fill="' + INK + '"/>';
    body += bouche(o.expr, pil);
    body += pil.dessin(poils);
    if (cp.over) body += cp.over(hair);
    s += body.replace(/url\(#tete\)/g, "url(#tete" + id + ")");
    s += '</g><rect x="3" y="3" width="94" height="94" rx="18" fill="none"' + sw(5) + '/></svg>';
    return s;
  }

  var api = { svg: svg, parse: parse, code: code, random: random, PEAUX: PEAUX, PEAUX_NOMS: PEAUX_NOMS, COULEURS: COULEURS, COULEURS_NOMS: COULEURS_NOMS,
              FONDS: FONDS, BARBES: BARBES, EXPRESSIONS: EXPRESSIONS, COUPES: COUPES, DEFAUT: DEFAUT };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else window.TAC_AVATARS = api;
})();
