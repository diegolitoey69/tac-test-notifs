/* =====================================================================
   TAC : les réactions du fil et les modèles de défis d'équipe (palier 5)
   Tout est ici, facile à modifier.
   ===================================================================== */
window.TAC_GROUPE = {

  // Les emojis de la buvette, et les vannes du bouton Chambrer (famille « phrase »).
  // Pour en ajouter une : une ligne ici ET une ligne
  // dans la fonction tac_reaction de supabase/palier8-2.sql (même code).
  REACTIONS: [
    { code: "feu",      famille: "emoji",  emoji: "🔥", texte: "Feu" },
    { code: "muscle",   famille: "emoji",  emoji: "💪", texte: "Costaud" },
    { code: "rire",     famille: "emoji",  emoji: "😂", texte: "Mort de rire" },
    { code: "bravo",    famille: "emoji",  emoji: "👏", texte: "Bravo" },
    { code: "toosmall",  famille: "phrase", emoji: "🤏", texte: "Too small" },
    { code: "night",     famille: "phrase", emoji: "💤", texte: "Night night" },
    { code: "picore",    famille: "phrase", emoji: "🐦", texte: "Picore" },
    { code: "skibidi",   famille: "phrase", emoji: "🤰", texte: "Skibidi pop pop" },
    { code: "grandmere", famille: "phrase", emoji: "👵", texte: "Même ma grand-mère est devant" },
    { code: "canape",    famille: "phrase", emoji: "🛋️", texte: "Ton canapé te réclame" },
    { code: "jumelles",  famille: "phrase", emoji: "🔭", texte: "Je te vois plus au classement" }
  ],

  // Les modèles de défis d'équipe.
  //   metric : ce qu'on compte. "seances", "minutes", "km" (course à pied notée
  //            avec sa distance) ou "joueurs" (combien de joueurs ont bougé).
  //   pilier : null = tout compte, sinon "cardio", "renfo" ou "mobilite".
  //   par    : combien par membre et par semaine. L'appli calcule l'objectif
  //            avec la taille de l'équipe ; le coach peut l'ajuster avant de lancer.
  //   pas    : de combien le + et le - changent l'objectif.
  DEFIS: [
    { key: "charbon",      emoji: "⛏️", nom: "Tous au charbon",          metric: "seances", pilier: null,       par: 1.5, pas: 1,  txt: "Toutes les séances comptent." },
    { key: "canape",       emoji: "🛋️", nom: "Décolle ton cul du canapé", metric: "joueurs", pilier: null,       par: 0.8, pas: 1,  txt: "Une séance chacun, même courte." },
    { key: "prolongation", emoji: "⏱️", nom: "Les prolongations",        metric: "minutes", pilier: null,       par: 35,  pas: 10, txt: "On additionne les minutes de tout le monde." },
    { key: "parking",      emoji: "🎯", nom: "Tir du parking",           metric: "km",      pilier: null,       par: 4,   pas: 5,  txt: "Les km de course à pied, mis bout à bout." },
    { key: "transpirer",   emoji: "💦", nom: "Machine à transpirer",     metric: "seances", pilier: "cardio",   par: 0.7, pas: 1,  txt: "Que du cardio. Prévois une serviette." },
    { key: "gainage",      emoji: "🧱", nom: "Rois du gainage",          metric: "seances", pilier: "renfo",    par: 0.8, pas: 1,  txt: "Que du renfo. On devient un mur." },
    { key: "rouille",      emoji: "🧘", nom: "Zéro rouille",             metric: "seances", pilier: "mobilite", par: 1.5, pas: 1,  txt: "Que de la mobilité. Ça grince, on huile." }
  ]
};
