/* =====================================================================
   TAC : les 16 badges de la semaine (palier 6)
   Chaque lundi, la base choisit le badge de chacun (fonction tac_badge de
   supabase/palier6.sql). Ici : les dessins, les noms et les phrases.
   Pour changer une phrase : modifie-la dans LISTE, c'est tout.
     famille : "jaune" (grosse semaine), "bleu" (ton style), "orange" (on te chambre)
   ===================================================================== */
(function () {
  "use strict";

  var LISTE = [
    { code: "patron", famille: "jaune", nom: "Le patron", pour: "Objectif de la semaine atteint", txt: "Tout est coché. C’est louche, on va vérifier." },
    { code: "abonne", famille: "jaune", nom: "L’abonné", pour: "5 jours d’affilée", txt: "Tu veux qu’on te laisse les clés ?" },
    { code: "machine", famille: "jaune", nom: "La machine", pour: "2 séances de plus que l’objectif", txt: "Pose ce tapis et va voir ta famille." },
    { code: "couteau", famille: "jaune", nom: "Couteau suisse", pour: "Cardio + renfo + mobilité", txt: "Il fait aussi tire-bouchon." },
    { code: "forrest", famille: "bleu", nom: "Forrest", pour: "Que du cardio", txt: "Tu sais que tu as le droit de t’arrêter ?" },
    { code: "frigo", famille: "bleu", nom: "Le déménageur", pour: "Que du renfo", txt: "Parfait. Samedi, tu montes le frigo." },
    { code: "bretzel", famille: "bleu", nom: "Le bretzel", pour: "Que de la mobilité", txt: "Souple partout, transpirant nulle part." },
    { code: "expresso", famille: "bleu", nom: "L’expresso", pour: "Que des séances courtes", txt: "Court, serré, et déjà parti." },
    { code: "coq", famille: "bleu", nom: "Le coq", pour: "Séance avant 7 h", txt: "Même le coq t’a demandé de te calmer." },
    { code: "hibou", famille: "bleu", nom: "Le hibou", pour: "Séance après 22 h", txt: "Tes voisins du dessous te saluent." },
    { code: "infidele", famille: "bleu", nom: "L’infidèle", pour: "Du sport hors appli", txt: "On n’est pas jaloux. Enfin, si." },
    { code: "reveil", famille: "bleu", nom: "Dernière minute", pour: "Tout fait le dimanche", txt: "Comme tes devoirs au collège." },
    { code: "canape", famille: "orange", nom: "Canapé d’or", pour: "0 séance", txt: "Ton canapé te remercie de ta fidélité." },
    { code: "pile", famille: "orange", nom: "Service minimum", pour: "1 seule séance", txt: "Une. On a recompté, c’est bien une." },
    { code: "gamelle", famille: "orange", nom: "La gamelle", pour: "Pas loin de l’objectif", txt: "Ça tourne, ça tourne… et ça ressort." },
    { code: "revenant", famille: "orange", nom: "Le revenant", pour: "De retour après 2 semaines", txt: "Il est vivant ! On avait vidé ton casier." }
  ];

  // Hors collection : le badge de fin de trêve (palier 7), donné par js/bilans.js
  var SPECIAUX = [{ code: "vacances", famille: "jaune", nom: "Sans vacances", pour: "Une séance par semaine en moyenne pendant la trêve", txt: "La plage t’attend toujours." }];

  // ---- outils de dessin ----
  const K='#111',O='#FF6B2C',B='#2F5BFF',J='#FFD23F',W='#fff',C='#FBF6EC';
  const s=(w=3.5)=>` stroke="${K}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
  const p=(d,f,w)=>`<path d="${d}" fill="${f}"${s(w)}/>`;
  const l=(d,c=K,w=3.5)=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const c=(x,y,r,f,w=3.5)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"${w?s(w):''}/>`;
  const r=(x,y,w,h,rx,f,sw=3.5)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"${sw?s(sw):''}/>`;
  const t=(x,y,z,txt,f=K)=>`<text x="${x}" y="${y}" font-family="Archivo Black" font-size="${z}" text-anchor="middle" fill="${f}">${txt}</text>`;
  let burst='';for(let i=0;i<28;i++){const R=i%2?40:47,a=Math.PI*i/14;burst+=(i?'L':'M')+(50+R*Math.sin(a)).toFixed(1)+' '+(50-R*Math.cos(a)).toFixed(1)+' '}burst+='Z';

  // ---- les 3 formes de fond ----
  const F={jaune:p(burst,J,4.5),bleu:c(50,50,44,B,4.5),orange:p('M50 5 Q53 5 56 7 L84 23 Q90 26 90 33 V67 Q90 74 84 77 L56 93 Q50 96 44 93 L16 77 Q10 74 10 67 V33 Q10 26 16 23 L44 7 Q47 5 50 5 Z',O,4.5)};

  // ---- les 16 dessins ----
  const I={
  vacances:p('M50 27 L80 72 H20 Z',O)+p('M50 44 L61 72 H39 Z',K)+l('M50 27 L46 20 M50 27 L54 20')+l('M16 73 H84',K,4.5)+c(71,31,6,W,3),
  patron:p('M25 66 L21 36 L37 48 L50 27 L63 48 L79 36 L75 66 Z',O)+r(25,64,50,10,3,W)+c(21,34,4,W,3)+c(50,26,4,W,3)+c(79,34,4,W,3),
  abonne:p('M51 18 Q55 30 66 40 Q76 51 72 64 Q67 80 50 80 Q33 80 28 65 Q25 52 35 42 Q37 50 42 50 Q40 32 51 18 Z',O)+p('M50 46 Q64 56 61 67 Q58 75 50 75 Q42 75 39 67 Q37 56 50 46 Z',W,3)+t(50,71.5,17,'5'),
  machine:l('M50 32 V23')+c(50,21,4.5,O,3)+r(21,44,8,16,3,O)+r(71,44,8,16,3,O)+r(28,32,44,40,8,W)+c(41,48,5.5,B,3)+c(59,48,5.5,B,3)+r(38,59,24,7,2,K,0)+l('M44 59.5 V65.5 M50 59.5 V65.5 M56 59.5 V65.5',W,1.8),
  couteau:p('M36 47 L23 24 Q33 22 43 43 Z',W)+p('M47 43 L47 20 L55 20 L55 43 Z',W)+l('M61 43 Q58 37 64 35 Q70 33 67 28 Q65 24 71 21',K,4)+r(21,43,58,24,12,O)+l('M50 49 V61 M44 55 H56',W,5),
  forrest:p('M22 40 Q30 46 38 34 L46 38 Q52 52 70 54 Q80 56 80 65 L22 65 Z',W)+p('M20 63 H81 Q82 73 73 73 H27 Q20 73 20 63 Z',O)+l('M46 46 L52 41 M53 51 L58 45')+l('M27 30 H16 M25 23 H20',W,3.5),
  frigo:r(32,18,36,60,5,W)+l('M32 40 H68')+l('M39 27 V33 M39 47 V58',K,4)+r(52,47,9,9,1,J,2.5)+c(57,28,3,O,2.5)+l('M36 78 V82 M64 78 V82',K,5),
  bretzel:(()=>{const d='M65 70 C61 58 50 53 46 42 C42 28 24 27 22 43 C20 60 35 72 50 72 C65 72 80 60 78 43 C76 27 58 28 54 42 C50 53 39 58 35 70';return l(d,K,13)+l(d,'#F0AE55',7)+[[25,38],[75,38],[27,57],[73,57],[50,72],[38,33],[62,33]].map(([x,y])=>c(x,y,1.7,W,0)).join('')})(),
  expresso:l('M42 32 Q38 27 42 22 M53 32 Q49 27 53 22',W,4)+l('M66 45 Q80 44 78 54 Q76 62 63 61',K,10)+l('M66 45 Q80 44 78 54 Q76 62 63 61',W,3.5)+p('M27 39 H68 Q68 68 56 69 H39 Q27 68 27 39 Z',W)+r(20,69,55,7,3.5,J)+p('M32 44 H63 L62 50 H33 Z','#5A3A22',2),
  coq:p('M38 32 Q34 22 42 24 Q44 15 51 21 Q59 16 59 26 Q66 28 60 36 Z',O)+p('M31 80 Q28 54 34 42 Q38 30 50 30 Q64 31 65 46 Q66 64 72 80 Z',W)+p('M63 43 L80 49 L64 55 Z',J)+p('M58 57 Q67 57 65 66 Q61 71 57 65 Z',O,3)+c(54,43,3.6,K,0)+l('M41 60 Q46 68 53 66'),
  hibou:p('M28 24 L40 30 Q50 26 60 30 L72 24 Q76 40 73 56 Q70 78 50 78 Q30 78 27 56 Q24 40 28 24 Z','#B9793F')+c(39,45,10,W)+c(61,45,10,W)+l('M32 42 H46 M54 42 H68',K,4)+c(40,47,3.5,K,0)+c(60,47,3.5,K,0)+p('M46 53 H54 L50 61 Z',J,3)+l('M42 68 L46 71 L50 68 L54 71 L58 68'),
  infidele:p('M50 77 Q20 57 22 39 Q24 26 36 26 Q46 26 50 36 Q54 26 64 26 Q76 26 78 39 Q80 57 50 77 Z',O)+l('M50 36 L44 46 L55 53 L47 62 L50 77',K,4)+l('M31 38 Q32 34 36 33',W,3.5),
  reveil:l('M34 70 L28 78 M66 70 L72 78',K,5)+c(33,29,8,O)+c(67,29,8,O)+c(50,51,25,W)+l('M50 51 V35 M50 51 L43 39',K,4.5)+c(50,51,2.5,K,0)+l('M31 51 H34 M66 51 H69 M50 67 V70',K,3),
  canape:p('M29 50 V37 Q29 29 37 29 H63 Q71 29 71 37 V50 Z',J)+l('M50 30 V52')+r(28,49,44,17,3,J)+p('M18 50 Q18 43 25 43 Q32 43 32 50 V70 H18 Z',J)+p('M82 50 Q82 43 75 43 Q68 43 68 50 V70 H82 Z',J)+l('M24 71 V76 M76 71 V76',K,5),
  pile:r(73,42,7,17,2,K)+r(20,32,53,37,6,W)+r(26,38,9,25,1.5,O,2.5)+l('M43 46 L45 48 M43 48 L45 46 M57 46 L59 48 M57 48 L59 46',K,3)+l('M45 59 Q51 53 57 59',K,3),
  gamelle:r(26,18,48,32,3,W)+r(41,29,18,14,1,W,3)+l('M33 56 L39 76 M67 56 L61 76 M45 57 L47 77 M55 57 L53 77 M36 66 L62 74 M64 66 L38 74',W,2.6)+l('M30 54 H70',K,9)+l('M30 54 H70',J,3.5)+c(73,38,12,'#F08A24')+l('M61.5 40 Q73 34 84.5 40 M71 26.5 Q76 38 72 49.5',K,2.4),
  revenant:p('M29 77 V46 Q29 22 50 22 Q71 22 71 46 V77 L64 70 L57 77 L50 70 L43 77 L36 70 Z',W)+c(42,45,4,K,0)+c(58,45,4,K,0)+`<ellipse cx="50" cy="56" rx="4.5" ry="5.5" fill="${K}"/>`+l('M71 51 Q80 48 80 38',K,8)+l('M71 51 Q80 48 80 38',W,2.5)};

  function badge(code) { return LISTE.concat(SPECIAUX).filter(function (x) { return x.code === code; })[0] || null; }

  // Le dessin complet d'un badge, avec son ombre
  function svg(code, size) {
    var x = badge(code); if (!x) return "";
    var ajuste = { gamelle: "translate(6 10) scale(.84)", couteau: "translate(8 9) scale(.84)" }[code] || "";
    return '<svg class="badge-svg" viewBox="0 0 104 104" width="' + size + '" height="' + size + '" role="img" aria-label="Badge ' + x.nom + '">' +
      '<g transform="translate(4 5)" style="filter:brightness(0)">' + F[x.famille] + '</g>' + F[x.famille] +
      '<g transform="' + ajuste + '">' + I[code] + '</g></svg>';
  }

  // Le badge « en vrac » : une tête sonnée, blanche, sans dire pourquoi
  function statut(size) {
    return '<svg class="badge-svg statut-vrac" viewBox="0 0 104 104" width="' + size + '" height="' + size + '" role="img" aria-label="En vrac">' +
      '<circle cx="54" cy="55" r="44"' + ' fill="' + K + '"' + s(4.5) + '/>' + c(50, 50, 44, W, 4.5) +
      l('M25 32 L41 48 M41 32 L25 48 M59 32 L75 48 M75 32 L59 48', K, 7) + l('M27 70 Q33 60 39 69 T51 69 T63 69 T74 67', K, 6.5) + '</svg>';
  }

  window.TAC_BADGES = { LISTE: LISTE, badge: badge, svg: svg, statut: statut };
})();
