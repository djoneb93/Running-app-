// Traduit un échec de connexion Bluetooth en explication claire et en gestes à faire.
const OUVRIR = 'Télécharge le fichier run-app.html sur ton ordinateur, puis fais un clic droit dessus : « Ouvrir avec », Chrome ou Edge.';

/** Réglage de Brave qui active le Bluetooth pour les sites. Une page n'a pas le droit d'ouvrir cette adresse ni de changer le réglage. */
export const REGLAGE_BRAVE = 'brave://flags/#brave-web-bluetooth-api';

/** delai : temps écoulé (ms) entre le clic et l'échec. env : pour les tests. */
export async function diagnostic(e, delai, env = {}) {
  const nav = env.navigator ?? navigator, ua = nav.userAgent ?? '';
  const cadre = env.cadre ?? (() => { try { return window.top !== window; } catch { return true; } })();
  const mac = /Mac/.test(ua), ios = /iPhone|iPad/.test(ua), autre = /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua) ? 'Safari' : '';
  let adaptateur = null;
  try { adaptateur = await Promise.race([nav.bluetooth?.getAvailability?.() ?? null, new Promise((r) => setTimeout(r, 1500, null))]); } catch { /* interdit dans un aperçu */ }
  const details = `Détails : ${e.name} – ${e.message}${e.journal ? ` · essais : ${e.journal}` : ''} · Bluetooth ${adaptateur === null ? 'inconnu' : adaptateur ? 'détecté' : 'non détecté'} · ${cadre ? 'page dans un aperçu' : 'page seule'} · ${ua}`;
  const R = (titre, ...aide) => ({ titre, aide, details });
  const bloque = /SecurityError|NotAllowedError/.test(e.name);

  if (ios) return R('L’iPhone et l’iPad ne permettent pas cette connexion.', 'Ouvre l’application sur un ordinateur, dans Chrome ou Edge.');
  if (autre) return R(`${autre} ne sait pas se connecter en Bluetooth.`, OUVRIR);
  const coupe = /globally disabled/i.test(e.message);
  if (nav.brave && (coupe || (e.name === 'Absent' && !cadre))) return { ...R('Brave bloque le Bluetooth pour tous les sites. Il faut l’autoriser une fois.',
    'Clique sur « Copier l’adresse du réglage », colle-la dans la barre d’adresse de Brave, puis appuie sur Entrée.',
    'Sur la ligne surlignée « Web Bluetooth API », remplace « Default » ou « Disabled » par « Enabled ».',
    'Clique sur « Relaunch » en bas de la page : Brave redémarre.',
    'Rouvre Run App et clique sur « Connecter le tapis » : la liste des appareils s’affichera.'), copier: REGLAGE_BRAVE };
  if (coupe) return R('Le navigateur bloque le Bluetooth pour tous les sites.', 'Ouvre run-app.html dans Chrome ou Edge, où il est autorisé par défaut.', 'Sur un ordinateur professionnel, ce blocage peut venir de l’administrateur.');
  if (cadre || bloque || /Electron|Claude\//.test(ua)) return R('La page est ouverte dans un aperçu, qui bloque le Bluetooth.', OUVRIR, 'Clique de nouveau sur « Connecter le tapis ».');
  if (e.name === 'Absent') return R('Ce navigateur ne donne pas accès au Bluetooth.', OUVRIR);
  if (adaptateur === false || /adapter/i.test(e.message)) return R('Le Bluetooth de l’ordinateur est éteint ou introuvable.',
    mac ? 'Réglages Système > Bluetooth : active-le.' : 'Paramètres Windows > Bluetooth et appareils : active-le.',
    mac ? 'Réglages Système > Confidentialité et sécurité > Bluetooth : autorise ton navigateur, puis relance-le.' : 'Si rien n’apparaît à cet endroit, l’ordinateur n’a pas de Bluetooth : il faut une petite clé USB Bluetooth.',
    'Reviens ici et clique sur « Chercher mon tapis ».');
  if (e.name === 'NotFoundError' && delai < 700) return R('Le navigateur a refusé d’afficher la liste des appareils.', OUVRIR, 'Si tu es déjà dans Chrome ou Edge, vérifie que le Bluetooth de l’ordinateur est allumé.');
  if (e.name === 'NotFoundError') return R('Aucun tapis choisi.',
    'Allume le tapis et reste à quelques mètres.', 'Ferme complètement l’application EQiSports du téléphone : le tapis n’accepte qu’une connexion à la fois.', 'Toujours absent de la liste ? Clique sur « Voir tous les appareils ».');
  if (e.definitif) return R('Ce tapis ne donne pas sa vitesse de la façon attendue.', 'Vérifie que tu as bien choisi « CITYSPORTS-Linker » dans la liste.', 'Si c’est le cas, envoie-moi une capture de cette fenêtre.');
  return R('Le tapis a été trouvé, mais il coupe la liaison à chaque essai.',
    'Coupe le Bluetooth du téléphone : le tapis n’accepte qu’un appareil à la fois, et EQiSports peut s’y reconnecter tout seul.',
    /Windows/.test(ua) ? 'Paramètres Windows > Bluetooth et appareils : si « CITYSPORTS-Linker » est dans la liste, supprime-le. Il ne faut pas l’associer à cet endroit.' : 'Si le tapis est dans la liste Bluetooth de l’ordinateur, retire-le.',
    'Débranche le tapis 10 secondes, rallume-le, puis rapproche l’ordinateur à moins de 3 mètres.',
    'Clique sur « Chercher mon tapis ». Si ça bloque encore, envoie-moi une capture de cette fenêtre.');
}
