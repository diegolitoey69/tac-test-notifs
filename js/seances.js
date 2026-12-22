/* =====================================================================
   TAC : les EXERCICES et les SÉANCES (palier 2)
   C'est ici qu'on change le contenu des séances. Aucun autre fichier à toucher.

   1. Les petits bonshommes (schémas) : une "pose" = la position du corps.
   2. EXERCICES : nom, étapes, piège à éviter, mots courts affichés pendant
      l'effort, 1 ou 2 poses (2 poses = ça bouge).
      Tout se fait au poids du corps, à la maison, sans matériel.
   3. SEANCES : 7 par pilier (cardio, renfo, mobilité), 10 à 30 minutes.
      moment: "activation" = la séance proposée la veille et le jour de match,
      moment: "recup" = celle du lendemain de match,
      leger: true = assez douce pour un jour d'entraînement.
      cognitive: true = mobilité cognitive (réflexes, coordination, concentration).
      moment: "apres" = mobilité proposée juste après une séance renfo ou cardio.

   Pour AJOUTER une séance : copie une séance de la liste SEANCES, change son
   "id" (unique, ex. "C8"), son nom et ses exercices. C'est tout.
   Les durées sont en secondes. Elles sont prévues pour le niveau "Régulier" :
   l'appli les raccourcit pour "Reprise" (x 0,75) et les allonge pour
   "Confirmé" (x 1,25). Les temps de repos ne changent pas.
   ===================================================================== */
(function () {
  "use strict";

  /* =========================================================
     1. LES PETITS BONSHOMMES
     Une pose : [x, y du bassin, angle du buste, bras proche, bras loin,
                 jambe proche, jambe loin, options]
     Les angles sont en degrés, comme une horloge : 0 = vers le haut,
     90 = vers l'avant (la droite), 180 = vers le bas, 270 = vers l'arrière.
     Un bras ou une jambe = [angle du haut, angle du bas]
     (bras -> coude -> main ; cuisse -> genou -> pied).
     Options : air (saut, en pixels), bend (dos arrondi), deco (mur, chaise),
     pieds ("plat" ou "pointe" : dessine les pieds).
     Le bonhomme est posé tout seul sur le sol.
     ========================================================= */
  var L = { buste: 27, cou: 11, bras: 14, avantBras: 13, cuisse: 19, tibia: 19 };
  var SOL = 92;

  function pt(o, ang, len) {
    var r = ang * Math.PI / 180;
    return [o[0] + Math.sin(r) * len, o[1] - Math.cos(r) * len];
  }

  // Calcule les points d'une pose, puis la pose au sol et la centre
  function points(pose) {
    var o = pose[7] || {};
    var p = [0, 0];
    var n = pt(p, pose[2], L.buste);
    var h = pt(n, o.head != null ? o.head : pose[2], L.cou);
    var e1 = pt(n, pose[3][0], L.bras), m1 = pt(e1, pose[3][1], L.avantBras);
    var e2 = pt(n, pose[4][0], L.bras), m2 = pt(e2, pose[4][1], L.avantBras);
    var k1 = pt(p, pose[5][0], L.cuisse), f1 = pt(k1, pose[5][1], L.tibia);
    var k2 = pt(p, pose[6][0], L.cuisse), f2 = pt(k2, pose[6][1], L.tibia);
    var all = [p, n, e1, m1, e2, m2, k1, f1, k2, f2];
    var maxY = -1e9, minX = 1e9, maxX = -1e9;
    all.forEach(function (q) { maxY = Math.max(maxY, q[1]); minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]); });
    maxY = Math.max(maxY, h[1] + 7);
    minX = Math.min(minX, h[0] - 7); maxX = Math.max(maxX, h[0] + 7);
    var dx = 60 - (minX + maxX) / 2 + (o.dx || 0);
    var dy = SOL - 3 - maxY - (o.air || 0) - (o.pieds === "pointe" ? 9 : 0);
    function mv(q) { return [Math.round((q[0] + dx) * 10) / 10, Math.round((q[1] + dy) * 10) / 10]; }
    return { p: mv(p), n: mv(n), h: mv(h), e1: mv(e1), m1: mv(m1), e2: mv(e2), m2: mv(m2),
             k1: mv(k1), f1: mv(f1), k2: mv(k2), f2: mv(f2), bend: o.bend || 0, pieds: o.pieds };
  }

  function line(a, b, c, cls) { return '<polyline class="' + cls + '" points="' + a.join(",") + " " + b.join(",") + " " + c.join(",") + '"/>'; }

  function poseSVG(pose) {
    var q = points(pose);
    var torso;
    if (q.bend) {
      var mx = (q.p[0] + q.n[0]) / 2, my = (q.p[1] + q.n[1]) / 2;
      var vx = q.n[0] - q.p[0], vy = q.n[1] - q.p[1], len = Math.sqrt(vx * vx + vy * vy) || 1;
      var cx = mx + (vy / len) * q.bend, cy = my - (vx / len) * q.bend;
      torso = '<path class="t" d="M' + q.p.join(",") + " Q" + cx.toFixed(1) + "," + cy.toFixed(1) + " " + q.n.join(",") + '"/>';
    } else {
      torso = '<polyline class="t" points="' + q.p.join(",") + " " + q.n.join(",") + '"/>';
    }
    var pieds = !q.pieds ? "" : '<polyline class="pres" points="' + q.f1.join(",") + " " + (q.f1[0] + (q.pieds === "plat" ? 10 : 7)) + "," + (SOL - 3) + '"/>';
    return line(q.n, q.e2, q.m2, "loin") + line(q.p, q.k2, q.f2, "loin") +
      torso + line(q.p, q.k1, q.f1, "pres") + line(q.n, q.e1, q.m1, "pres") +
      '<circle class="tete" cx="' + q.h[0] + '" cy="' + q.h[1] + '" r="7.5"/>' + pieds;
  }

  var DECOS = {
    mur: '<line class="deco" x1="104" y1="10" x2="104" y2="92"/>',
    murG: '<line class="deco" x1="16" y1="10" x2="16" y2="92"/>',
    chaise: '<path class="deco" d="M14 66 H40 M18 66 V92 M36 66 V92 M14 66 V40"/>'
  };

  // Le dessin d'un exercice : une pose fixe, ou deux poses qui alternent.
  // quoi (facultatif) : 0 = seulement le départ, 1 = seulement l'arrivée
  function figure(exId, size, quoi) {
    var ex = EXERCICES[exId];
    if (!ex) return "";
    var poses = quoi === undefined ? ex.poses : [ex.poses[quoi]];
    var deco = (poses[0][7] && poses[0][7].deco) ? DECOS[poses[0][7].deco] : "";
    var body = poses.length > 1
      ? '<g class="pose-a">' + poseSVG(poses[0]) + '</g><g class="pose-b">' + poseSVG(poses[1]) + '</g>'
      : poseSVG(poses[0]);
    return '<svg class="figure' + (poses.length > 1 ? " anime" : "") + '" viewBox="0 -12 120 112" width="' + (size || 120) + '" aria-hidden="true">' +
      deco + '<line class="sol" x1="4" y1="' + SOL + '" x2="116" y2="' + SOL + '"/>' + body + '</svg>';
  }

  /* =========================================================
     2. LES EXERCICES
     ========================================================= */
  var DEBOUT = [60, 54, 0, [180, 180], [180, 180], [180, 180], [180, 180]];
  var POMPE = [60, 54, 66, [180, 180], [182, 180], [246, 246], [247, 247]];

  /* Un exercice :
       nom       le titre
       consignes les étapes, dans l'ordre : lues à l'arrêt, avant de commencer (2 ou 3)
       piege     LA faute à éviter (une seule)
       mots      2 ou 3 rappels très courts, affichés un par un en énorme pendant l'effort
       fois      (facultatif) le nombre conseillé, quand on compte au lieu de tenir
       simple    (facultatif) true = tout le monde connaît, 5 secondes suffisent pour se préparer
       signaux   (facultatif) mobilité cognitive : l'appli affiche un signal au hasard
       poses     1 ou 2 dessins : départ, puis arrivée */
  var EXERCICES = {
    // ---------- Cardio ----------
    jumping_jacks: { nom: "Jumping jacks", consignes: ["Debout, pieds serrés, bras le long du corps.", "Saute en écartant les pieds, bras au-dessus de la tête.", "Saute encore pour revenir."],
      piege: "Ne retombe pas jambes raides.", mots: ["Écarte tout", "Atterris en douceur", "Garde le rythme"],
      poses: [[60, 54, 0, [160, 168], [200, 192], [176, 180], [184, 180]],
              [60, 54, 0, [45, 35], [315, 325], [158, 162], [202, 198], { air: 4 }]] },
    montees_genoux: { nom: "Montées de genoux", consignes: ["Cours sur place.", "Monte chaque genou à hauteur de hanche.", "Les bras suivent, comme en course."],
      piege: "Ne te penche pas en arrière.", mots: ["Genoux hauts", "Buste droit", "Bras actifs"],
      poses: [[60, 54, 0, [140, 60], [215, 160], [90, 180], [180, 180]],
              [60, 54, 0, [215, 160], [140, 60], [180, 180], [90, 180]]] },
    talons_fesses: { nom: "Talons-fesses", consignes: ["Cours sur place.", "À chaque pas, le talon vient taper la fesse.", "Les genoux restent vers le bas."],
      piege: "Ne creuse pas le dos.", mots: ["Talons aux fesses", "Pieds légers", "Buste droit"],
      poses: [[60, 54, 5, [150, 60], [210, 160], [182, 300], [180, 180]],
              [60, 54, 5, [210, 160], [150, 60], [180, 180], [182, 300]]] },
    pas_chasses: { nom: "Pas chassés défensifs", consignes: ["Fléchis les jambes, dos droit, bras ouverts.", "Glisse sur le côté, un pied chasse l'autre.", "Au bout de la pièce, repars dans l'autre sens."],
      piege: "Ne croise jamais les pieds.", mots: ["Reste bas", "Glisse", "Bras ouverts"],
      poses: [[60, 54, 0, [110, 150], [250, 210], [148, 178], [212, 182], { dx: -6 }],
              [60, 54, 0, [110, 150], [250, 210], [160, 172], [200, 188], { dx: 6 }]] },
    skipping: { nom: "Sprint sur place", consignes: ["Penche-toi un peu en avant.", "Cours sur place, le plus vite possible.", "Petits pas, bras qui poussent."],
      piege: "Ne tape pas des talons.", mots: ["À fond", "Petits pas rapides", "Bras actifs"],
      poses: [[60, 54, 12, [130, 50], [220, 170], [110, 200], [200, 200]],
              [60, 54, 12, [220, 170], [130, 50], [200, 200], [110, 200]]] },
    burpees: { nom: "Burpees", consignes: ["Pose les mains au sol, lance les pieds en arrière.", "Ramène les pieds près des mains.", "Saute, bras en l'air. Trop dur ? Marche au lieu de sauter."],
      piege: "Ne laisse pas ton dos se creuser en bas.", mots: ["Mains au sol", "Pieds en arrière", "Saute"],
      poses: [POMPE,
              [60, 54, 0, [30, 20], [330, 340], [180, 180], [182, 180], { air: 8 }]] },
    squat_saute: { nom: "Squats sautés", consignes: ["Descends comme pour t'asseoir.", "Saute le plus haut possible.", "Atterris en douceur et enchaîne."],
      piege: "Les genoux ne rentrent pas vers l'intérieur.", mots: ["Descends", "Explose", "Atterris en douceur"],
      poses: [[60, 54, 35, [120, 110], [125, 115], [95, 200], [100, 205]],
              [60, 54, 0, [30, 20], [330, 340], [180, 180], [182, 180], { air: 9 }]] },
    mountain_climbers: { nom: "Mountain climbers", consignes: ["Position de pompe, bras tendus.", "Ramène un genou vers la poitrine.", "Change de jambe, vite, comme si tu courais."],
      piege: "Ne lève pas les fesses.", mots: ["Genou à la poitrine", "Fesses basses", "Accélère"],
      poses: [[60, 54, 72, [180, 180], [182, 180], [140, 230], [240, 240]],
              [60, 54, 72, [180, 180], [182, 180], [240, 240], [140, 230]]] },
    footing: { nom: "Footing", simple: true, consignes: ["Cours tranquille : tu dois pouvoir parler.", "Petites foulées, épaules relâchées."],
      piege: "Ne pars pas trop vite.", mots: ["Tranquille", "Tu peux parler", "Épaules relâchées"],
      poses: [[60, 54, 8, [150, 70], [215, 160], [140, 215], [205, 250]],
              [60, 54, 8, [215, 160], [150, 70], [205, 250], [140, 215]]] },
    course_vite: { nom: "Accélère", simple: true, consignes: ["Cours vite : tu ne peux plus parler.", "Bras actifs, regarde devant."],
      piege: "Ne serre pas les épaules.", mots: ["Accélère", "Bras actifs", "Regarde devant"],
      poses: [[60, 54, 15, [140, 45], [225, 170], [120, 205], [215, 265]],
              [60, 54, 15, [225, 170], [140, 45], [215, 265], [120, 205]]] },
    marche: { nom: "Marche active", simple: true, consignes: ["Marche d'un bon pas.", "Souffle bien, sans t'arrêter."],
      piege: "Ne t'assois pas.", mots: ["Souffle", "Continue d'avancer"],
      poses: [[60, 54, 0, [165, 150], [195, 190], [160, 185], [200, 195]],
              [60, 54, 0, [195, 190], [165, 150], [200, 195], [160, 185]]] },

    // ---------- Renfo ----------
    pompes: { nom: "Pompes", consignes: ["Mains sous les épaules, corps droit comme une planche.", "Descends la poitrine près du sol.", "Pousse pour remonter. Trop dur ? Genoux au sol."],
      piege: "Ne laisse pas tomber le bassin.", mots: ["Corps droit", "Poitrine au sol", "Pousse"],
      poses: [POMPE,
              [60, 54, 82, [285, 165], [286, 166], [262, 262], [263, 263]]] },
    pompes_genoux: { nom: "Pompes sur les genoux", consignes: ["Genoux au sol, mains sous les épaules.", "Descends la poitrine vers le sol.", "Pousse pour remonter."],
      piege: "Ne laisse pas les fesses en arrière.", mots: ["Corps droit", "Poitrine au sol", "Pousse"],
      poses: [[60, 54, 54, [180, 180], [182, 180], [234, 335], [236, 337]],
              [60, 54, 79, [285, 165], [286, 166], [259, 330], [260, 332]]] },
    squats: { nom: "Squats", consignes: ["Debout, pieds largeur d'épaules.", "Fesses en arrière, descends comme pour t'asseoir.", "Pousse dans les talons pour remonter."],
      piege: "Les genoux ne rentrent pas vers l'intérieur.", mots: ["Fesses en arrière", "Dos droit", "Pousse dans les talons"],
      poses: [[60, 54, 0, [90, 90], [92, 92], [180, 180], [182, 180]],
              [60, 54, 35, [95, 90], [97, 92], [95, 200], [100, 205]]] },
    fentes: { nom: "Fentes", consignes: ["Fais un grand pas en avant.", "Descends droit, le genou arrière frôle le sol.", "Remonte et change de jambe."],
      piege: "Le genou avant ne rentre pas vers l'intérieur.", mots: ["Grand pas", "Descends droit", "Change de jambe"],
      poses: [DEBOUT,
              [60, 54, 0, [165, 60], [195, 150], [92, 180], [188, 272]]] },
    fentes_laterales: { nom: "Fentes latérales", consignes: ["Fais un grand pas sur le côté.", "Plie cette jambe, l'autre reste tendue.", "Reviens au centre et change de côté."],
      piege: "Ne décolle pas le talon.", mots: ["Grand pas de côté", "Fesses en arrière", "Change de côté"],
      poses: [[60, 54, 0, [170, 175], [190, 185], [176, 180], [184, 180]],
              [60, 54, 20, [95, 90], [97, 92], [105, 180], [231, 231]]] },
    planche: { nom: "Gainage planche", consignes: ["Sur les avant-bras, coudes sous les épaules.", "Corps bien droit, de la tête aux talons.", "Serre les fesses et le ventre, et tiens."],
      piege: "Ne laisse pas tomber le bassin.", mots: ["Serre les fesses", "Respire", "Tiens bon"],
      poses: [[60, 54, 77, [180, 90], [182, 92], [257, 257], [258, 258]]] },
    gainage_lateral: { nom: "Gainage latéral", consignes: ["Sur le côté, en appui sur un avant-bras.", "Monte les hanches, corps en ligne.", "Tiens."],
      piege: "Ne laisse pas les hanches descendre.", mots: ["Hanches hautes", "Respire", "Tiens bon"],
      poses: [[60, 54, 77, [180, 90], [20, 10], [257, 257], [259, 259]]] },
    pont_fessier: { nom: "Pont fessier", consignes: ["Sur le dos, genoux pliés, pieds à plat.", "Monte le bassin en serrant les fesses.", "Redescends lentement."],
      piege: "Ne creuse pas le bas du dos en haut.", mots: ["Monte le bassin", "Serre les fesses", "Descends lentement"],
      poses: [[60, 54, 270, [90, 90], [92, 92], [60, 160], [62, 162]],
              [60, 54, 252, [100, 92], [102, 94], [80, 175], [82, 177]]] },
    superman: { nom: "Superman", consignes: ["À plat ventre, bras devant.", "Décolle les bras et les jambes, regarde le sol.", "Tiens 2 secondes, puis relâche."],
      piege: "Ne casse pas la nuque en arrière.", mots: ["Décolle tout", "Regarde le sol", "Tiens 2 secondes"],
      poses: [[60, 54, 90, [90, 90], [92, 92], [270, 270], [268, 268]],
              [60, 54, 78, [70, 70], [72, 72], [284, 284], [282, 282]]] },
    chaise: { nom: "La chaise", consignes: ["Dos collé au mur.", "Descends jusqu'à avoir les cuisses à plat.", "Tiens, sans poser les mains sur les cuisses."],
      piege: "Les genoux ne dépassent pas les pieds.", mots: ["Dos au mur", "Cuisses à plat", "Tiens bon"],
      poses: [[60, 54, 0, [150, 110], [152, 112], [90, 180], [92, 180], { deco: "murG", dx: -28 }]] },
    mollets: { nom: "Montées sur pointes", consignes: ["Debout, une main au mur si besoin.", "Monte vite sur la pointe des pieds.", "Redescends en 3 secondes."],
      piege: "Ne te laisse pas retomber.", mots: ["Monte haut", "Descends en 3 secondes"],
      poses: [DEBOUT.concat([{ pieds: "plat" }]),
              DEBOUT.concat([{ pieds: "pointe" }])] },
    dips: { nom: "Dips sur chaise", consignes: ["Mains sur le bord d'une chaise stable, fesses dans le vide.", "Plie les coudes pour descendre.", "Pousse pour remonter."],
      piege: "Ne t'éloigne pas de la chaise.", mots: ["Dos près de la chaise", "Plie les coudes", "Pousse"],
      poses: [[60, 54, 0, [205, 180], [207, 182], [90, 180], [92, 180], { deco: "chaise", dx: -4 }],
              [60, 54, 0, [245, 150], [247, 152], [95, 175], [97, 175], { deco: "chaise", dx: -4 }]] },
    crunch: { nom: "Relevés de buste", consignes: ["Sur le dos, genoux pliés, mains aux tempes.", "Décolle les épaules en soufflant.", "Redescends lentement."],
      piege: "Ne tire pas sur la nuque.", mots: ["Souffle en montant", "Descends lentement"],
      poses: [[60, 54, 270, [40, 120], [42, 122], [60, 160], [62, 162]],
              [60, 54, 315, [40, 120], [42, 122], [60, 160], [62, 162]]] },
    bird_dog: { nom: "Bird dog", consignes: ["À quatre pattes, dos plat.", "Tends un bras devant et la jambe opposée derrière.", "Tiens 2 secondes, puis change."],
      piege: "Le bassin ne tourne pas.", mots: ["Bras et jambe opposés", "Tiens 2 secondes", "Dos plat"],
      poses: [[60, 54, 73, [180, 180], [182, 180], [180, 270], [182, 270]],
              [60, 54, 73, [75, 75], [182, 180], [180, 270], [268, 268]]] },
    equilibre: { nom: "Équilibre sur un pied", consignes: ["Sur un pied, genou un peu plié.", "Fixe un point devant toi.", "Facile ? Ferme les yeux."],
      piege: "Ne bloque pas la jambe tendue.", mots: ["Fixe un point", "Genou souple", "Facile ? Yeux fermés"],
      poses: [[60, 54, 0, [120, 150], [240, 210], [120, 200], [180, 180]]] },
    pont_une_jambe: { nom: "Pont sur une jambe", consignes: ["Sur le dos, un pied au sol, l'autre jambe tendue.", "Monte le bassin en serrant la fesse.", "Redescends lentement."],
      piege: "Le bassin reste droit, il ne tourne pas.", mots: ["Monte le bassin", "Bassin droit", "Descends lentement"],
      poses: [[60, 54, 270, [90, 90], [92, 92], [60, 160], [62, 62]],
              [60, 54, 252, [100, 92], [102, 94], [80, 175], [72, 72]]] },
    pogo: { nom: "Rebonds sur pointes", consignes: ["Debout, jambes presque tendues.", "Petits sauts rapides sur la pointe des pieds.", "Touche le sol le moins longtemps possible."],
      piege: "Ne plie pas les genoux.", mots: ["Comme un ressort", "Vite", "Jambes tendues"],
      poses: [[60, 54, 0, [170, 175], [190, 185], [180, 180], [182, 180]],
              [60, 54, 0, [165, 170], [195, 190], [178, 180], [184, 180], { air: 7 }]] },
    reception: { nom: "Saut et réception", consignes: ["Saute vers le haut.", "Atterris genoux pliés, sans bruit.", "Reste immobile 2 secondes, puis recommence."],
      piege: "Les genoux ne rentrent jamais vers l'intérieur.", mots: ["Saute", "Atterris sans bruit", "Ne bouge plus"],
      poses: [[60, 54, 0, [30, 20], [330, 340], [180, 180], [182, 180], { air: 9 }],
              [60, 54, 30, [100, 95], [102, 97], [110, 200], [112, 202]]] },
    fentes_sautees: { nom: "Fentes sautées", consignes: ["Mets-toi en fente.", "Saute et change de jambe en l'air.", "Atterris en douceur. Trop dur ? Sans sauter."],
      piege: "Le genou arrière ne tape pas le sol.", mots: ["Saute", "Change de jambe", "Atterris en douceur"],
      poses: [[60, 54, 0, [150, 120], [210, 190], [98, 180], [190, 272]],
              [60, 54, 0, [210, 190], [150, 120], [190, 272], [98, 180], { air: 5 }]] },
    touches_epaule: { nom: "Touches d'épaule", consignes: ["Position de pompe, bras tendus, pieds écartés.", "Une main touche l'épaule opposée.", "Repose-la et change de main."],
      piege: "Le bassin ne bouge pas.", mots: ["Touche l'épaule", "Bassin immobile", "Change de main"],
      poses: [POMPE,
              [60, 54, 66, [235, 20], [182, 180], [246, 246], [247, 247]]] },
    navette: { nom: "Navettes", consignes: ["Cours 5 mètres, touche le sol, reviens.", "Puis 10 mètres, puis 15 mètres.", "Freine bas, repars fort."],
      piege: "Ne freine pas jambes tendues.", mots: ["Freine bas", "Touche le sol", "Repars fort"],
      poses: [[60, 54, 15, [140, 45], [225, 170], [120, 205], [215, 265]],
              [60, 54, 70, [170, 175], [215, 175], [120, 200], [230, 240]]] },

    // ---------- Mobilité active : on bouge, on ne tient pas une position en attendant que ça tire ----------
    fente_genou: { nom: "Fente, genou décollé", fois: "6 fois", consignes: ["En fente, genou arrière posé au sol.", "Décolle ce genou et lève les bras.", "Tiens 2 secondes, repose, recommence."],
      piege: "Ne creuse pas le bas du dos.", mots: ["Décolle le genou", "Bras en l'air", "Repose doucement"],
      poses: [[60, 54, 0, [180, 180], [182, 180], [92, 180], [205, 272]],
              [60, 54, 0, [20, 10], [22, 12], [92, 180], [222, 238]]] },
    avion: { nom: "L'avion", fois: "6 fois, lentement", consignes: ["Debout sur un pied, genou un peu plié.", "Penche-toi dos plat, l'autre jambe part derrière.", "Reviens debout, sans poser le pied."],
      piege: "N'arrondis pas le dos.", mots: ["Dos plat", "Jambe loin derrière", "Lentement"],
      poses: [DEBOUT,
              [60, 54, 82, [180, 180], [182, 180], [178, 180], [268, 268]]] },
    cosaque: { nom: "Squat cosaque", fois: "5 fois par côté", consignes: ["Debout, jambes très écartées.", "Descends sur une jambe, l'autre reste tendue.", "Remonte et change de côté."],
      piege: "Le talon de la jambe pliée reste au sol.", mots: ["Descends sur le côté", "Autre jambe tendue", "Change de côté"],
      poses: [[60, 54, 0, [170, 175], [190, 185], [150, 150], [210, 210]],
              [60, 54, 28, [80, 75], [82, 77], [88, 178], [240, 240]]] },
    squat_bras: { nom: "Squat profond bras levés", fois: "8 fois, lentement", consignes: ["Descends le plus bas possible, talons au sol.", "En bas, lève les bras vers le plafond.", "Remonte."],
      piege: "Ne décolle pas les talons.", mots: ["Descends bas", "Lève les bras", "Remonte"],
      poses: [[60, 54, 0, [180, 180], [182, 180], [180, 180], [182, 180]],
              [60, 54, 22, [25, 20], [27, 22], [78, 200], [80, 202]]] },
    pompe_v: { nom: "Pompe vers V", fois: "8 fois", consignes: ["Position de pompe, bras tendus.", "Pousse les fesses vers le plafond, corps en V.", "Reviens en position de pompe."],
      piege: "Ne plie pas les bras.", mots: ["Fesses au plafond", "Pousse le sol", "Reviens"],
      poses: [POMPE,
              [60, 54, 128, [128, 128], [130, 130], [210, 210], [212, 212]]] },
    y_sol: { nom: "Y au sol", fois: "8 fois", consignes: ["À plat ventre, bras devant en forme de Y.", "Décolle le buste et les bras.", "Tiens 2 secondes, repose."],
      piege: "Regarde le sol, pas devant.", mots: ["Décolle les bras", "Tiens 2 secondes", "Repose"],
      poses: [[60, 54, 90, [90, 90], [92, 92], [270, 270], [268, 268]],
              [60, 54, 76, [60, 60], [62, 62], [270, 270], [268, 268]]] },
    chat_vache: { nom: "Chat-vache", consignes: ["À quatre pattes.", "Arrondis le dos en soufflant.", "Creuse-le doucement en inspirant."],
      piege: "Ne va pas vite.", mots: ["Arrondis, souffle", "Creuse, inspire"],
      poses: [[60, 54, 73, [180, 180], [182, 180], [180, 270], [182, 270], { bend: 7, head: 150 }],
              [60, 54, 73, [180, 180], [182, 180], [180, 270], [182, 270], { bend: -6, head: 45 }]] },
    rotation_thoracique: { nom: "Rotation du haut du dos", fois: "6 fois", consignes: ["À quatre pattes, dos plat.", "Ouvre un bras vers le plafond.", "Suis ta main des yeux, puis reviens."],
      piege: "Les hanches ne tournent pas.", mots: ["Ouvre le bras", "Suis ta main", "Hanches fixes"],
      poses: [[60, 54, 73, [180, 180], [182, 180], [180, 270], [182, 270]],
              [60, 54, 73, [0, 0], [182, 180], [180, 270], [182, 270]]] },
    cheville_mur: { nom: "Genou au mur", consignes: ["Face au mur, un pied à une main du mur.", "Pousse le genou vers le mur.", "Reviens et recommence."],
      piege: "Le talon ne décolle pas.", mots: ["Genou vers le mur", "Talon collé", "Reviens"],
      poses: [[60, 54, 10, [80, 80], [82, 82], [120, 175], [200, 200], { deco: "mur", dx: 18 }],
              [60, 54, 15, [80, 80], [82, 82], [125, 200], [200, 200], { deco: "mur", dx: 22 }]] },
    cercles_bras: { nom: "Cercles de bras", consignes: ["Debout, bras tendus.", "Fais de grands cercles.", "Change de sens à la moitié."],
      piege: "Ne hausse pas les épaules.", mots: ["Grands cercles", "Bras tendus", "Change de sens"],
      poses: [[60, 54, 0, [90, 90], [92, 92], [180, 180], [182, 180]],
              [60, 54, 0, [25, 25], [335, 335], [180, 180], [182, 180]]] },
    balancier_jambe: { nom: "Balancier de jambe", consignes: ["Debout, une main au mur.", "Balance une jambe d'avant en arrière.", "Va un peu plus haut à chaque fois."],
      piege: "Le dos reste droit.", mots: ["Avant, arrière", "Un peu plus haut", "Dos droit"],
      poses: [[60, 54, 0, [110, 110], [180, 180], [70, 75], [180, 180]],
              [60, 54, 5, [110, 110], [180, 180], [215, 220], [180, 180]]] },

    // ---------- Mobilité cognitive (réflexes, coordination, concentration) ----------
    // "signaux" : l'appli affiche un signal au hasard toutes les 2 secondes environ, le joueur réagit.
    reflexe_fleches: { nom: "Flèches du défenseur", signaux: ["⬅️", "➡️", "⬆️", "⬇️"],
      consignes: ["Position défensive, fesses basses.", "⬅️ ou ➡️ : pas chassé dans le sens de la flèche.", "⬆️ : saute. ⬇️ : touche le sol."],
      piege: "Reviens au centre après chaque flèche.", mots: ["Suis la flèche", "Reste bas"],
      poses: [[60, 54, 0, [110, 150], [250, 210], [148, 178], [212, 182], { dx: -6 }],
              [60, 54, 0, [110, 150], [250, 210], [160, 172], [200, 188], { dx: 6 }]] },
    reflexe_couleurs: { nom: "Couleurs réflexe", signaux: ["🟠", "🔵", "🟡"],
      consignes: ["🟠 : main droite au sol.", "🔵 : main gauche au sol.", "🟡 : saute, bras en l'air."],
      piege: "Plie les jambes pour toucher le sol.", mots: ["🟠 main droite", "🔵 main gauche", "🟡 saute"],
      poses: [[60, 54, 0, [180, 180], [180, 180], [180, 180], [180, 180]]] },
    chiffres_sauts: { nom: "Chiffres et sauts", signaux: ["1", "2", "3", "4"],
      consignes: ["Lis le chiffre.", "Fais autant de petits sauts.", "En même temps, montre-le avec la main gauche."],
      piege: "Atterris toujours en douceur.", mots: ["Autant de sauts", "Montre avec la main"],
      poses: [[60, 54, 0, [170, 170], [190, 190], [180, 180], [182, 180]],
              [60, 54, 0, [170, 170], [190, 190], [180, 180], [182, 180], { air: 6 }]] },
    equilibre_calcul: { nom: "Équilibre et calcul", consignes: ["Sur un pied, genou souple.", "Compte à voix haute depuis 100 en enlevant 3 : 97, 94, 91…", "Tu perds l'équilibre ? Repars, tranquille."],
      piege: "N'arrête pas de compter.", mots: ["100, 97, 94…", "Genou souple", "Compte à voix haute"],
      poses: [[60, 54, 0, [120, 150], [240, 210], [120, 200], [180, 180]]] },
    coude_genou: { nom: "Coude-genou croisés", consignes: ["Debout, coude droit vers genou gauche.", "Puis coude gauche vers genou droit.", "Lentement d'abord, puis accélère."],
      piege: "C'est le genou qui monte, pas le dos qui plie.", mots: ["Coude, genou opposé", "Genou haut", "Accélère"],
      poses: [[60, 54, 10, [150, 30], [200, 170], [100, 190], [180, 180]],
              [60, 54, 10, [200, 170], [150, 30], [180, 180], [100, 190]]] },
    pas_croises: { nom: "Pas croisés", consignes: ["Déplace-toi de côté.", "Croise un pied devant, puis derrière.", "Change de sens à la moitié."],
      piege: "Les épaules restent face à l'avant.", mots: ["Devant, derrière", "Épaules de face", "Change de sens"],
      poses: [[60, 54, 0, [120, 150], [240, 210], [165, 180], [200, 180], { dx: -6 }],
              [60, 54, 0, [120, 150], [240, 210], [200, 180], [160, 180], { dx: 6 }]] },

    respiration: { nom: "Respiration au sol", consignes: ["Allonge-toi sur le dos, genoux pliés.", "Inspire par le nez, le ventre se gonfle.", "Souffle longtemps par la bouche."],
      piege: "Ne force pas, relâche les épaules.", mots: ["Inspire", "Souffle longtemps", "Relâche tout"],
      poses: [[60, 54, 270, [75, 110], [77, 112], [60, 160], [62, 162]]] }
  };

  /* =========================================================
     3. LES SÉANCES
     Une séance = des blocs. Un bloc = des exercices répétés "tours" fois.
       exos   : [ id de l'exercice, durée en secondes, précision (facultatif) ]
       repos  : repos en secondes entre deux exercices (et entre deux tours)
     Les "piliers" : cardio, renfo, mobilite.
     ========================================================= */
  var SEANCES = [
    // ---------------- CARDIO : répéter les efforts courts, comme en match ----------------
    { id: "C1", pilier: "cardio", nom: "Sprints répétés du parking", accroche: "15 secondes à fond, 45 de récup. Comme un match.", dehors: true,
      blocs: [{ tours: 1, repos: 0, exos: [["footing", 300, "échauffe-toi"]] },
              { tours: 8, repos: 0, exos: [["course_vite", 15, "sprint à fond"], ["marche", 45, "récupère"]] },
              { tours: 1, repos: 0, exos: [["marche", 180]] }] },
    { id: "C2", pilier: "cardio", nom: "Navettes suicide", accroche: "Allers-retours 5, 10, 15 mètres. Freine, repars.", dehors: true,
      blocs: [{ tours: 1, repos: 0, exos: [["footing", 240, "échauffe-toi"]] },
              { tours: 6, repos: 0, exos: [["navette", 30], ["marche", 60, "récupère"]] },
              { tours: 1, repos: 0, exos: [["marche", 120]] }] },
    { id: "C3", pilier: "cardio", nom: "Défense de fer", accroche: "Les jambes d'un défenseur qui ne lâche rien.",
      blocs: [{ tours: 1, repos: 0, exos: [["jumping_jacks", 60, "échauffe-toi"]] },
              { tours: 4, repos: 20, exos: [["pas_chasses", 40, "vers la droite"], ["reception", 20, "saute, freine, tiens"], ["pas_chasses", 40, "vers la gauche"], ["skipping", 20]] }] },
    { id: "C4", pilier: "cardio", nom: "Retour défensif", accroche: "Sprint, freinage, repli. Dans ton salon.",
      blocs: [{ tours: 1, repos: 0, exos: [["montees_genoux", 60, "échauffe-toi"]] },
              { tours: 5, repos: 30, exos: [["skipping", 15, "sprint sur place"], ["reception", 15, "freine net"], ["pas_chasses", 20, "repli défensif"], ["mountain_climbers", 20]] }] },
    { id: "C5", pilier: "cardio", nom: "Tabata contre-attaque", accroche: "2 fois 4 minutes qui piquent. Promis.",
      blocs: [{ tours: 1, repos: 0, exos: [["marche", 60, "échauffe-toi"]] },
              { tours: 8, repos: 10, exos: [["skipping", 20]] },
              { tours: 1, repos: 0, exos: [["marche", 60, "souffle"]] },
              { tours: 8, repos: 10, exos: [["mountain_climbers", 20]] },
              { tours: 1, repos: 0, exos: [["marche", 60]] }] },
    { id: "C6", pilier: "cardio", nom: "Footing et lignes droites", accroche: "Le fond de jeu, avec 4 accélérations.", dehors: true,
      blocs: [{ tours: 1, repos: 0, exos: [["marche", 120], ["footing", 900]] },
              { tours: 4, repos: 0, exos: [["course_vite", 10, "ligne droite"], ["marche", 50]] },
              { tours: 1, repos: 0, exos: [["marche", 120]] }] },
    { id: "C7", pilier: "cardio", nom: "Fartlek du meneur", accroche: "Footing avec changements d'allure. Tu mènes le tempo.", dehors: true,
      blocs: [{ tours: 1, repos: 0, exos: [["footing", 300, "échauffe-toi"]] },
              { tours: 6, repos: 0, exos: [["course_vite", 60, "allure match"], ["footing", 120, "relâche"]] },
              { tours: 1, repos: 0, exos: [["marche", 120]] }] },

    // ---------------- RENFO : sauter, freiner, encaisser les contacts ----------------
    { id: "R1", pilier: "renfo", nom: "Détente verticale", accroche: "Pour aller chercher le rebond plus haut.",
      blocs: [{ tours: 1, repos: 0, exos: [["jumping_jacks", 60, "échauffe-toi"]] },
              { tours: 3, repos: 30, exos: [["squat_saute", 30], ["pogo", 30], ["fentes_sautees", 30], ["mollets", 40], ["chaise", 30]] }] },
    { id: "R2", pilier: "renfo", nom: "Freinage et réception", accroche: "Bien retomber, c'est garder ses genoux.",
      blocs: [{ tours: 1, repos: 0, exos: [["jumping_jacks", 60, "échauffe-toi"]] },
              { tours: 3, repos: 25, exos: [["reception", 40], ["fentes", 40, "en arrière, lentement"], ["fentes_laterales", 40], ["equilibre", 30, "pied gauche"], ["equilibre", 30, "pied droit"]] }] },
    { id: "R3", pilier: "renfo", nom: "Jambes de rebondeur", accroche: "Des jambes solides pour tenir 40 minutes.",
      blocs: [{ tours: 3, repos: 25, exos: [["squats", 40], ["fentes", 40], ["chaise", 40], ["mollets", 40], ["pont_fessier", 40]] }] },
    { id: "R4", pilier: "renfo", nom: "Gainage du pivot", accroche: "Tenir les contacts sous le panier.",
      blocs: [{ tours: 3, repos: 20, exos: [["planche", 40], ["gainage_lateral", 30, "côté gauche"], ["gainage_lateral", 30, "côté droit"], ["pont_fessier", 30], ["superman", 30], ["crunch", 30]] }] },
    { id: "R5", pilier: "renfo", nom: "Épaules et contacts", accroche: "Des épaules solides pour passer, tirer, encaisser.",
      blocs: [{ tours: 3, repos: 25, exos: [["pompes", 30], ["touches_epaule", 30], ["dips", 30], ["superman", 30, "bras en Y"], ["planche", 30]] }] },
    { id: "R6", pilier: "renfo", nom: "Genoux et chevilles blindés", accroche: "La prévention qui évite l'infirmerie.", leger: true,
      blocs: [{ tours: 3, repos: 20, exos: [["equilibre", 30, "pied gauche"], ["equilibre", 30, "pied droit"], ["pont_une_jambe", 30, "jambe gauche"], ["pont_une_jambe", 30, "jambe droite"], ["fentes_laterales", 40], ["bird_dog", 40]] }] },
    { id: "R7", pilier: "renfo", nom: "Explosif", accroche: "Burpees et sauts. On évite de casser le matériel !",
      blocs: [{ tours: 1, repos: 0, exos: [["jumping_jacks", 60, "échauffe-toi"]] },
              { tours: 4, repos: 30, exos: [["burpees", 30], ["squat_saute", 30], ["pompes", 30], ["mountain_climbers", 30]] }] },

    // ---------------- MOBILITÉ : chevilles, hanches, dos ----------------
    { id: "M1", pilier: "mobilite", nom: "Activation veille de match", accroche: "10 minutes légères. On réveille, on ne fatigue pas.", moment: "activation",
      blocs: [{ tours: 1, repos: 5, exos: [["marche", 60], ["cercles_bras", 45], ["balancier_jambe", 40, "jambe gauche"], ["balancier_jambe", 40, "jambe droite"], ["fentes", 45], ["fentes_laterales", 45], ["cheville_mur", 30, "jambe gauche"], ["cheville_mur", 30, "jambe droite"], ["pogo", 20], ["montees_genoux", 30], ["pas_chasses", 30], ["skipping", 10]] }] },
    { id: "M2", pilier: "mobilite", nom: "Récup d'après match", accroche: "Le lendemain du match, on ne reste pas figé.", moment: "recup",
      blocs: [{ tours: 1, repos: 10, exos: [["marche", 180], ["chat_vache", 45], ["fente_genou", 35, "genou gauche au sol"], ["fente_genou", 35, "genou droit au sol"], ["avion", 35, "sur le pied gauche"], ["avion", 35, "sur le pied droit"], ["cosaque", 45], ["mollets", 40], ["squat_bras", 40], ["respiration", 90]] }] },
    { id: "M3", pilier: "mobilite", nom: "Chevilles en acier", accroche: "Des chevilles qui bougent bien et qui tiennent.", leger: true,
      blocs: [{ tours: 2, repos: 10, exos: [["cheville_mur", 40, "jambe gauche"], ["cheville_mur", 40, "jambe droite"], ["equilibre", 30, "pied gauche"], ["equilibre", 30, "pied droit"], ["mollets", 45], ["avion", 35, "sur le pied gauche"], ["avion", 35, "sur le pied droit"]] }] },
    { id: "M4", pilier: "mobilite", nom: "Hanches de défenseur", accroche: "Des hanches libres pour descendre bas en défense.", leger: true,
      blocs: [{ tours: 2, repos: 10, exos: [["fente_genou", 40, "genou gauche au sol"], ["fente_genou", 40, "genou droit au sol"], ["cosaque", 50], ["squat_bras", 45], ["pont_fessier", 40]] }] },
    { id: "M5", pilier: "mobilite", nom: "Dos et épaules du shooteur", accroche: "Un haut du corps libre pour un tir fluide.", leger: true,
      blocs: [{ tours: 2, repos: 10, exos: [["cercles_bras", 40], ["chat_vache", 60], ["rotation_thoracique", 40, "bras gauche"], ["rotation_thoracique", 40, "bras droit"], ["y_sol", 40], ["pompe_v", 45]] }] },
    { id: "M6", pilier: "mobilite", nom: "Échauffement avant entraînement", accroche: "Arrive à l'entraînement déjà prêt.", leger: true,
      blocs: [{ tours: 1, repos: 5, exos: [["marche", 60, "marche ou trottine"], ["cercles_bras", 45], ["balancier_jambe", 45, "jambe gauche"], ["balancier_jambe", 45, "jambe droite"], ["fentes", 60], ["fentes_laterales", 60], ["cheville_mur", 40, "jambe gauche"], ["cheville_mur", 40, "jambe droite"], ["talons_fesses", 40], ["montees_genoux", 40], ["pas_chasses", 45], ["skipping", 20]] }] },
    { id: "M7", pilier: "mobilite", nom: "La grande révision", accroche: "Tout le corps, tout en mouvement. Le canapé a perdu.", leger: true,
      blocs: [{ tours: 2, repos: 10, exos: [["chat_vache", 60], ["pompe_v", 45], ["fente_genou", 40, "genou gauche au sol"], ["fente_genou", 40, "genou droit au sol"], ["cosaque", 50], ["avion", 40, "sur le pied gauche"], ["avion", 40, "sur le pied droit"], ["squat_bras", 45], ["rotation_thoracique", 35, "bras gauche"], ["rotation_thoracique", 35, "bras droit"], ["y_sol", 40], ["mollets", 40]] },
              { tours: 1, repos: 0, exos: [["respiration", 60]] }] },

    // Mobilité cognitive : on bouge les articulations ET la tête (réflexes, coordination).
    { id: "M8", pilier: "mobilite", nom: "Réflexes du défenseur", accroche: "Mobilité cognitive : l'appli donne les signaux, tu réagis.", cognitive: true, leger: true,
      blocs: [{ tours: 1, repos: 10, exos: [["balancier_jambe", 40], ["cercles_bras", 30], ["cheville_mur", 40]] },
              { tours: 3, repos: 20, exos: [["reflexe_fleches", 30], ["coude_genou", 30], ["reflexe_couleurs", 30]] },
              { tours: 1, repos: 10, exos: [["fente_genou", 35, "genou gauche au sol"], ["fente_genou", 35, "genou droit au sol"], ["respiration", 45]] }] },
    { id: "M9", pilier: "mobilite", nom: "Cerveau et chevilles", accroche: "Mobilité cognitive : équilibre, calcul et coordination.", cognitive: true, leger: true,
      blocs: [{ tours: 2, repos: 15, exos: [["equilibre_calcul", 40, "pied gauche"], ["equilibre_calcul", 40, "pied droit"], ["chiffres_sauts", 30], ["pas_croises", 30]] },
              { tours: 1, repos: 10, exos: [["rotation_thoracique", 30, "bras gauche"], ["rotation_thoracique", 30, "bras droit"], ["squat_bras", 40], ["mollets", 40], ["respiration", 40]] }] },
    { id: "M10", pilier: "mobilite", nom: "Le meneur lucide", accroche: "Mobilité cognitive : garder la tête claire quand ça va vite.", cognitive: true, leger: true,
      blocs: [{ tours: 1, repos: 10, exos: [["chat_vache", 40], ["rotation_thoracique", 30, "bras gauche"], ["rotation_thoracique", 30, "bras droit"]] },
              { tours: 3, repos: 20, exos: [["reflexe_couleurs", 30], ["pas_croises", 30], ["reflexe_fleches", 30], ["chiffres_sauts", 30]] },
              { tours: 1, repos: 10, exos: [["avion", 35, "sur le pied gauche"], ["avion", 35, "sur le pied droit"], ["cosaque", 45], ["respiration", 40]] }] },

    // Mobilité après l'effort : proposée juste après une séance renfo ou cardio (jamais dans le catalogue).
    // Que du mouvement doux : tenir des étirements n'aide pas à récupérer (voir README, « La mobilité »).
    { id: "B1", pilier: "mobilite", nom: "Mobilité après renfo", accroche: "8 minutes pour repartir les hanches et le dos libres.", moment: "apres",
      blocs: [{ tours: 1, repos: 10, exos: [["chat_vache", 45], ["fente_genou", 35, "genou gauche au sol"], ["fente_genou", 35, "genou droit au sol"], ["cosaque", 45], ["rotation_thoracique", 30, "bras gauche"], ["rotation_thoracique", 30, "bras droit"], ["pompe_v", 35], ["respiration", 60]] }] },
    { id: "B2", pilier: "mobilite", nom: "Mobilité après cardio", accroche: "8 minutes pour faire redescendre le cœur.", moment: "apres",
      blocs: [{ tours: 1, repos: 10, exos: [["marche", 60], ["mollets", 40], ["avion", 35, "sur le pied gauche"], ["avion", 35, "sur le pied droit"], ["fente_genou", 35, "genou gauche au sol"], ["fente_genou", 35, "genou droit au sol"], ["squat_bras", 35], ["respiration", 60]] }] }
  ];

  var PILIERS = {
    cardio:   { nom: "Cardio",   emoji: "🫁", couleur: "orange" },
    renfo:    { nom: "Renfo",    emoji: "💪", couleur: "bleu" },
    mobilite: { nom: "Mobilité", emoji: "🧘", couleur: "jaune" }
  };

  // Facteur de durée selon le niveau du joueur (le repos ne change pas)
  var FACTEUR_NIVEAU = { reprise: 0.75, regulier: 1, confirme: 1.25 };

  /* Transforme une séance en liste d'étapes pour le chrono :
     { type: "go" | "repos", ex, sec, precision, tour, tours }
     court = version courte ("J'ai la flemme") : moitié des tours,
     ou moitié du temps quand il n'y a qu'un tour. */
  function etapes(seance, niveau, court) {
    var f = FACTEUR_NIVEAU[niveau] || 1;
    var out = [{ type: "pret", sec: 5, ex: seance.blocs[0].exos[0][0], precision: seance.blocs[0].exos[0][2] || "" }];
    seance.blocs.forEach(function (b) {
      var tours = court && b.tours > 1 ? Math.ceil(b.tours / 2) : b.tours;
      var g = court && b.tours === 1 ? 0.5 : 1;
      for (var t = 1; t <= tours; t++) {
        b.exos.forEach(function (e, i) {
          var sec = Math.max(10, Math.round(e[1] * f * g / 5) * 5);
          out.push({ type: "go", ex: e[0], sec: sec, precision: e[2] || "", tour: t, tours: tours });
          var last = t === tours && i === b.exos.length - 1;
          if (b.repos && !last) out.push({ type: "repos", sec: b.repos });
        });
      }
    });
    // le repos suivi d'un autre repos ou en fin de séance ne sert à rien
    out = out.filter(function (s, i) { return !(s.type === "repos" && (!out[i + 1] || out[i + 1].type === "repos")); });
    // Un geste qu'on voit pour la 1re fois de la séance : on laisse le temps de l'apprendre.
    // Au moins 12 secondes « Prépare-toi » (5 pour un exercice « simple » comme la marche).
    // Le joueur peut passer dès qu'il est prêt.
    var vus = {}, fin = [];
    out.forEach(function (s, i) {
      if (s.type === "go" && !vus[s.ex]) {
        vus[s.ex] = true;
        var mini = EXERCICES[s.ex].simple ? 5 : 12, avant = fin[fin.length - 1];
        if (avant && avant.type === "repos") { avant.nouveau = true; avant.sec = Math.max(avant.sec, mini); }
        else if (i > 0 && avant.type === "go") fin.push({ type: "pret", sec: mini, ex: s.ex, precision: s.precision, nouveau: true });
      }
      fin.push(s);
    });
    return fin;
  }

  function minutes(seance, niveau, court) {
    var s = etapes(seance, niveau, court).reduce(function (a, x) { return a + x.sec; }, 0);
    return Math.max(1, Math.round(s / 60));
  }

  window.TAC_SEANCES = {
    EXERCICES: EXERCICES, SEANCES: SEANCES, PILIERS: PILIERS,
    figure: figure, etapes: etapes, minutes: minutes,
    get: function (id) { return SEANCES.filter(function (s) { return s.id === id; })[0] || null; }
  };
})();
