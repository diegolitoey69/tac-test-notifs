/* =====================================================================
   TAC : l'équipe femmes (version 8.0)
   Même appli, mêmes séances, une équipe à part. Ici : ses titres de niveau,
   ses rythmes, et les textes à changer. Rien de tout ça ne touche une
   équipe basket.
   ===================================================================== */
window.TAC_FEMMES = {

  // Les titres de niveau (8, du niveau 1 au niveau 8 et plus)
  TITRES: ["Petite nouvelle", "Échauffée", "Régulière", "Costaude", "Infatigable", "Taulière", "Capitaine", "Légende du vestiaire"],

  // Les rythmes. Les chiffres objectif / parJour / parSemaine sont aussi dans la base : ne pas les changer ici seulement.
  EXIGENCES: {
    tranquille: { nom: "Tranquille", pour: "On s'y remet en douceur", objectif: 2, parJour: 1, parSemaine: 3, cibles: { renfo: 1, mobilite: 1, cardio: 1 } },
    serieux:    { nom: "Régulier", pour: "Le bon rythme pour se sentir en forme", objectif: 3, parJour: 1, parSemaine: 4, cibles: { renfo: 1, mobilite: 1, cardio: 1 } },
    ambition:   { nom: "À fond", pour: "Pour celles qui ont mangé du lion", objectif: 5, parJour: 2, parSemaine: 6, cibles: { renfo: 2, mobilite: 1, cardio: 2 } }
  },

  // [ce qui est écrit pour les basketteurs, ce qui s'affiche dans l'équipe femmes]
  // Du plus précis au plus général : l'ordre compte.
  TEXTES: [
    // Inscription
    [/Envoie ce code à tes joueurs\./g, "Envoie ce code aux copines."],
    [/Hors basket, tu bouges combien par semaine/g, "En ce moment, tu bouges combien par semaine"],
    [/Ton coach peut l'ajuster\./g, "Il règle la dose de tes séances."],
    [/Tu pratiques quoi d'autre/g, "Tu pratiques déjà un sport"],
    [/Rien d'autre, valider/g, "Aucun, valider"],
    [/Combien de séances tu demandes, en plus des entraînements et du match\./g, "Combien de séances par semaine pour l'équipe."],
    [/Ton exigence/g, "Le rythme"],
    // Séances
    [/Une fois par jour\. Ton coach la voit\./g, "Une fois par jour. Toi seule la vois."],
    [/Tous les jours, même les jours d'entraînement\. /g, "Tous les jours si tu veux. "],
    [/Frais comme un gardon/g, "Fraîche comme une rose"],
    [/Fatigué(?!e)/g, "Fatiguée"], [/Cramé(?!e)/g, "Cramée"],
    [/Propre\. Le coach valide\./g, "Propre. Les copines valident."],
    [/et toi le premier/g, "et toi la première"],
    [/ça se voit sur le terrain/g, "ça se voit"],
    [/Les vieux du club sont jaloux/g, "Le canapé est jaloux"],
    [/Les vieux du club te remercieront/g, "Ton dos te remerciera"],
    [/On remet la machine/g, "On remet la machine"],
    // Accueil, classement, fil
    [/Tu n'es pas encore classé(?!e)/g, "Tu n'es pas encore classée"],
    [/Pas encore classé(?!e)/g, "Pas encore classée"], [/Déjà chambré(?!e)/g, "Déjà chambrée"],
    [/Tu es 1er/g, "Tu es 1re"], [/tu es mené(?!e)/g, "tu es menée"],
    [/le plus de séances, puis le premier arrivé/g, "le plus de séances, puis la première arrivée"], [/celui qui a fait/g, "celle qui a fait"],
    [/Touche un joueur/g, "Touche une joueuse"], [/Joueur introuvable/g, "Joueuse introuvable"], [/Il a peut-être quitté/g, "Elle a peut-être quitté"],
    [/est le Charbonneur/g, "est la Charbonneuse"], [/ est le $/g, " est la "], [/le Charbonneur/g, "la Charbonneuse"], [/Charbonneur/g, "Charbonneuse"],
    [/Un ancien/g, "Une ancienne"],
    // Duels et défis
    [/Le défier en duel/g, "La défier en duel"], [/Il a 48 h pour accepter/g, "Elle a 48 h pour accepter"],
    [/le vainqueur/g, "la gagnante"], [/sans vainqueur/g, "sans gagnante"], [/Pas de vainqueur/g, "Pas de gagnante"], [/Deux gagnants/g, "Deux gagnantes"],
    [/Déjà défié(?!e)/g, "Déjà défiée"],
    [/Le coach mijote un truc/g, "La cheffe mijote un truc"],
    [/Ils y sont allés/g, "Elles y sont allées"], [/Une séance chacun(?!e)/g, "Une séance chacune"], [/il y a toujours un absent/g, "il y a toujours une absente"],
    [/L'objectif, à vous tous/g, "L'objectif, à vous toutes"], [/à nous tous/g, "à nous toutes"],
    [/Rois du gainage/g, "Reines du gainage"], [/Tir du parking/g, "Les kilomètres"],
    [/joueurs actifs/g, "joueuses actives"], [/combien de joueurs/g, "combien de joueuses"], [/par joueur/g, "par personne"], [/entre joueurs/g, "entre copines"],
    [/table de marque/g, "voisine"], [/offerts par le club/g, "offerts par l'équipe"],
    // Badges
    [/Le patron/g, "La patronne"], [/L’abonné(?!e)/g, "L’abonnée"], [/Le déménageur/g, "La déménageuse"], [/Le revenant/g, "La revenante"],
    [/Il fait aussi tire-bouchon/g, "Elle fait aussi tire-bouchon"], [/transpirant nulle part/g, "transpirante nulle part"], [/Il est vivant/g, "Elle est vivante"],
    // Notifications
    [/niveaux, nouveaux joueurs…/g, "niveaux, nouvelles joueuses…"],
    [/les défis d'équipe, tes duels, et ta réponse pour les entraînements et matchs\./g, "les défis d'équipe et tes duels."],
    [/ Rien les jours de match et d'entraînement\./g, ""],
    // Le reste
    [/Bienvenue coach, chez/g, "Bienvenue cheffe, chez"],
    [/Vérifie avec ton coach/g, "Vérifie avec ta cheffe d'équipe"],
    [/dès que ton coach a fini/g, "dès que l'appli a fini"], [/le coach doit finir/g, "il faut finir"],
    [/Réservé au coach principal|Réservé au coach/g, "Réservé à la cheffe d'équipe"],
    [/🏀(?=.)/g, "🔥"]
  ]
};
