/* =====================================================================
   TAC : réglages de l'appli
   C'est le SEUL fichier à modifier si on change de base ou de compte OneSignal.
   Ces deux clés sont publiques par conception (comme l'adresse d'un magasin) :
   la sécurité est assurée par les règles de la base (RLS).
   Ne JAMAIS mettre ici la clé "secret" ou "service_role" de Supabase.
   ===================================================================== */
window.TAC_CONFIG = {
  supabaseUrl: "https://cvfmxyterrwfdvihbqnm.supabase.co",
  supabaseKey: "sb_publishable_KB0-6G6MrigtwLHhN84qCw_kzYNsO-M",

  oneSignalAppId: "4602efb0-f6bc-476f-9a22-1ee7c338ba58",
  oneSignalSafariWebId: "web.onesignal.auto.668b47bc-14aa-4b15-bbce-a605ba29fca6",

  appName: "TAC",
  version: "palier-5.0"
};
