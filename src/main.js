import { Monde, HEURES, METEOS } from './monde.js';
import { Tapis } from './tapis.js';
import { diagnostic } from './diagnostic.js';
import { Son, VOLUMES } from './son.js';

const $ = (id) => document.getElementById(id);
const VMAX = 22;
const lire = () => { try { return JSON.parse(localStorage.runapp) || {}; } catch { return {}; } };
const reglages = { heure: 'matin', meteo: 'clair', qualite: 'moyenne', son: true, confort: false, ...lire() };
const sauver = () => { try { localStorage.runapp = JSON.stringify(reglages); } catch { /* stockage refusé */ } };

const etat = { enCours: false, source: 'manuel', cible: 0, v: 0, distance: 0, duree: 0, recu: 0, pente: null, fc: null, cadence: 0 };
const son = new Son();
const monde = new Monde($('vue'));
monde.son = son;

// ————— Choix (lieu, heure, météo, qualité) —————
const QUALITES = { basse: { nom: 'Légère' }, moyenne: { nom: 'Équilibrée' }, haute: { nom: 'Maximale' } };
function appliquer(cle) {
  if (cle === 'heure' || cle === 'meteo') monde.reglerCiel(reglages.heure, reglages.meteo);
  if (cle === 'qualite') monde.reglerQualite(reglages.qualite);
  son.ambiance(reglages.meteo, reglages.heure);
}
for (const [cle, options] of Object.entries({ heure: HEURES, meteo: METEOS, qualite: QUALITES })) {
  if (!options[reglages[cle]]) reglages[cle] = Object.keys(options)[0];
  for (const zone of document.querySelectorAll(`[data-choix=${cle}]`)) {
    for (const [val, o] of Object.entries(options)) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = o.nom; b.dataset.val = val;
      b.setAttribute('aria-pressed', reglages[cle] === val);
      b.onclick = () => {
        if (reglages[cle] === val) return;
        reglages[cle] = val;
        sauver();
        document.querySelectorAll(`[data-choix=${cle}] button`).forEach((x) => x.setAttribute('aria-pressed', x.dataset.val === val));
        appliquer(cle);
      };
      zone.append(b);
    }
  }
}
for (const [id, cle, effet] of [
  ['c-son', 'son', (v) => son.couper(!v)],
  ['c-confort', 'confort', (v) => { monde.confort = v; }],
]) {
  $(id).checked = reglages[cle];
  $(id).onchange = (e) => { reglages[cle] = e.target.checked; sauver(); effet(reglages[cle]); };
  effet(reglages[cle]);
}

// ————— Volume de chaque son —————
reglages.volumes = { ...reglages.volumes };
for (const [nom, titre] of Object.entries(VOLUMES)) {
  const l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 100, step: 1 }), o = document.createElement('output');
  const poser = (v) => { i.value = v; o.textContent = v; son.regler(nom, +v); };
  i.dataset.volume = nom;
  i.oninput = () => { reglages.volumes[nom] = +i.value; poser(+i.value); sauver(); };
  i.onchange = () => { son.demarrer(); son.apercu(nom); };
  l.append(titre, i, o); $('volumes').append(l);
  poser(reglages.volumes[nom] ?? 50);
  $('b-defaut').addEventListener('click', () => { delete reglages.volumes[nom]; poser(50); sauver(); });
}

monde.onEclair = (retard) => { if (etat.enCours) son.tonnerre(retard); };

// ————— Tapis —————
const message = (t) => { $('message').textContent = t; $('message').hidden = !t; };
const tapis = new Tapis({
  onData(d) {
    if (d.kmh !== undefined) { etat.cible = Math.min(VMAX, d.kmh); etat.recu = performance.now(); }
    if (d.pente !== undefined) etat.pente = d.pente;
    if (d.fc !== undefined) etat.fc = d.fc;
    if (d.cadence !== undefined) etat.cadence = d.cadence;
  },
  onStatus(s, texte) {
    if (s === 'perdu') repasserManuel();
    if (s === 'ok') { etat.source = 'tapis'; etat.cible = 0; message(''); }
    $('etat').dataset.s = s;
    $('etat').textContent = texte;
    if (s === 'attente' && $('d-tapis').open) dire('attente', texte, ['Reste près du tapis : l’application réessaie toute seule, jusqu’à 6 fois.']);
    majMode();
  },
});
function repasserManuel() {
  Object.assign(etat, { source: 'manuel', cible: 0, pente: null, fc: null, cadence: 0 });
}
function majMode() {
  const t = etat.source === 'tapis';
  $('manuel').hidden = t;
  for (const b of document.querySelectorAll('.b-tapis')) b.textContent = t ? 'Déconnecter le tapis' : 'Connecter le tapis';
}
// Fenêtre de connexion : elle s'ouvre à chaque clic et dit toujours ce qui se passe.
const dire = (s, texte, aide = [], details = '', copier = '') => {
  $('t-etat').dataset.s = s; $('t-etat').textContent = texte;
  $('t-aide').replaceChildren(...aide.map((x) => Object.assign(document.createElement('li'), { textContent: x })));
  $('t-details').textContent = details;
  $('t-adresse').textContent = copier; $('t-adresse').hidden = $('t-copier').hidden = !copier;
  $('t-copier').textContent = 'Copier l’adresse du réglage';
};
let essai = 0;
async function connecter(tous) {
  message('');
  if (etat.source === 'tapis' && !tous) {
    tapis.deconnecter();
    repasserManuel();
    $('etat').dataset.s = 'manuel';
    $('etat').textContent = 'Vitesse manuelle';
    return majMode();
  }
  const n = ++essai, debut = performance.now();
  if (!$('d-tapis').open) $('d-tapis').showModal();
  if (Tapis.disponible) {
    dire('attente', 'Choisis ton tapis dans la petite fenêtre du navigateur.', [
      tous ? 'Tous les appareils Bluetooth proches vont s’afficher : cherche « CITYSPORTS-Linker ».' : 'Dans la liste, clique sur « CITYSPORTS-Linker », puis sur « Associer ».',
      'Aucune petite fenêtre ne s’ouvre ? La page est sûrement affichée dans un aperçu : télécharge run-app.html, puis ouvre-le avec Chrome ou Edge.']);
  }
  try {
    if (!Tapis.disponible) throw new DOMException('navigator.bluetooth absent', 'Absent');
    await tapis.connecter(tous);
    if (n === essai) dire('ok', `Connecté à ${$('etat').textContent}.`, ['Démarre ton tapis : le paysage suivra sa vitesse.', 'Ferme cette fenêtre, puis clique sur « Commencer ».']);
  } catch (e) {
    if (n !== essai || e.name === 'AbortError') return;
    const d = await diagnostic(e, performance.now() - debut);
    if (n !== essai) return;
    dire('erreur', d.titre, d.aide, d.details, d.copier);
    if (!tapis.device) {
      repasserManuel();
      $('etat').dataset.s = 'manuel';
      $('etat').textContent = 'Vitesse manuelle';
      majMode();
    }
  }
}
$('t-copier').onclick = async () => {
  try { await navigator.clipboard.writeText($('t-adresse').textContent); } catch { // copie refusée : on sélectionne le texte
    getSelection().selectAllChildren($('t-adresse'));
    if (!document.execCommand('copy')) { $('t-copier').textContent = 'Fais Ctrl + C pour copier'; return; }
  }
  $('t-copier').textContent = 'Adresse copiée';
};
$('t-chercher').onclick = () => connecter(false);
$('t-tous').onclick = () => connecter(true);
$('t-fermer').onclick = () => $('d-tapis').close();
document.querySelectorAll('.b-tapis').forEach((b) => { b.onclick = () => connecter(false); });
document.querySelectorAll('.b-tous').forEach((b) => { b.onclick = () => connecter(true); });

// ————— Vitesse manuelle —————
const regler = (v) => {
  if (etat.source !== 'manuel') return;
  etat.cible = Math.round(Math.min(VMAX, Math.max(0, v)) * 10) / 10;
  $('curseur').value = etat.cible;
  $('cible').textContent = etat.cible.toLocaleString('fr-FR', { minimumFractionDigits: 1 });
};
$('curseur').max = VMAX;
$('curseur').oninput = (e) => regler(+e.target.value);
$('moins').onclick = () => regler(etat.cible - 0.5);
$('plus').onclick = () => regler(etat.cible + 0.5);

// ————— Séance —————
let verrou;
async function garderEcran() {
  try { verrou = await navigator.wakeLock?.request('screen'); } catch { /* refusé : sans gravité */ }
}
document.addEventListener('visibilitychange', () => { if (etat.enCours && !document.hidden) garderEcran(); });

function demarrer() {
  $('panneau').hidden = true;
  etat.enCours = true;
  document.body.dataset.phase = 'course';
  son.demarrer();
  garderEcran();
  if (etat.source === 'manuel' && !etat.cible) regler(5);
  montrer();
}
function terminer() {
  etat.enCours = false;
  verrou?.release().catch(() => {});
  const km = etat.distance / 1000;
  $('bilan').textContent = etat.duree >= 1
    ? `Dernière sortie : ${km.toFixed(2).replace('.', ',')} km en ${duree(etat.duree)}, soit ${(km / (etat.duree / 3600)).toFixed(1).replace('.', ',')} km/h de moyenne.` : '';
  etat.distance = etat.duree = 0;
  regler(0);
  $('panneau').hidden = true;
  document.body.dataset.phase = 'accueil';
  document.body.classList.remove('calme');
}
$('partir').onclick = demarrer;
$('terminer').onclick = terminer;
$('b-reglages').onclick = $('b-reglages2').onclick = () => { $('panneau').hidden = !$('panneau').hidden; };
$('b-plein').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});

let repos;
function montrer() {
  document.body.classList.remove('calme');
  clearTimeout(repos);
  repos = setTimeout(() => { if (etat.enCours && $('panneau').hidden) document.body.classList.add('calme'); }, 4000);
}
for (const ev of ['pointermove', 'pointerdown', 'keydown', 'focusin']) addEventListener(ev, montrer);
addEventListener('keydown', (e) => {
  if (!etat.enCours || e.ctrlKey || e.metaKey || e.altKey) return;
  const surControle = e.target.closest?.('button, input');
  if (e.key === 'ArrowUp') regler(etat.cible + 0.5);
  else if (e.key === 'ArrowDown') regler(etat.cible - 0.5);
  else if (e.key === ' ' && !surControle) regler(0);
  else if (e.key === 'f') return $('b-plein').click();
  else return;
  e.preventDefault();
});

// Regarder autour de soi : glisser avec la souris ou le doigt ; la vue revient ensuite vers l'avant.
let prise = null, lache = 0;
$('vue').addEventListener('pointerdown', (e) => { prise = [e.clientX, e.clientY]; $('vue').setPointerCapture(e.pointerId); });
$('vue').addEventListener('pointermove', (e) => {
  if (!prise) return;
  const r = monde.regard, k = 2.2 / innerHeight;
  r.x = Math.max(-2.4, Math.min(2.4, r.x + (e.clientX - prise[0]) * k));
  r.y = Math.max(-0.9, Math.min(1.1, r.y + (e.clientY - prise[1]) * k));
  prise = [e.clientX, e.clientY];
});
for (const ev of ['pointerup', 'pointercancel']) $('vue').addEventListener(ev, () => { prise = null; lache = performance.now(); });

// ————— Affichage —————
const deux = (n) => String(Math.floor(n)).padStart(2, '0');
const duree = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:${deux((s % 3600) / 60)}:${deux(s % 60)}` : `${deux(s / 60)}:${deux(s % 60)}`);
const virgule = (n, d) => n.toFixed(d).replace('.', ',');
function afficher() {
  const kmh = etat.v * 3.6;
  $('vitesse').textContent = virgule(kmh, 1);
  $('distance').textContent = virgule(etat.distance / 1000, 2);
  $('duree').textContent = duree(etat.duree);
  const allure = kmh > 1 ? 3600 / kmh : 0;
  $('allure').textContent = allure ? `${Math.floor(allure / 60)}:${deux(allure % 60)}` : '–';
  $('z-pente').hidden = etat.pente === null;
  if (etat.pente !== null) $('pente').textContent = virgule(etat.pente, 1);
  $('z-fc').hidden = etat.fc === null;
  if (etat.fc !== null) $('fc').textContent = etat.fc;
}

/** Baisse la résolution par paliers si l'ordinateur ne suit pas (moins de 40 images par seconde). */
let cumul = 0, images = 0;
function surveiller(ecoule) {
  if (ecoule > 1) { cumul = images = 0; return; } // onglet masqué
  cumul += ecoule; images++;
  if (cumul < 4) return;
  if (images / cumul < 40 && monde.echelle > 0.6) { monde.echelle = Math.max(0.6, monde.echelle * 0.84); monde.redimensionner(); }
  cumul = images = 0;
}

let avant = performance.now(), affiche = 0;
function boucle(t) {
  requestAnimationFrame(boucle);
  const ecoule = Math.max(0, (t - avant) / 1000);
  avant = t;
  surveiller(ecoule);
  // Plus de nouvelles du tapis : on s'arrête plutôt que de continuer sur une vieille valeur.
  if (etat.source === 'tapis' && performance.now() - etat.recu > 5000) etat.cible = 0;
  const but = etat.enCours ? etat.cible / 3.6 : 0.9; // l'accueil avance doucement
  // Compteurs sur le temps réel (10 s max, au cas où l'onglet était masqué) ; image sur un pas court.
  const reel = Math.min(ecoule, 10), dt = Math.min(ecoule, 0.1);
  etat.v += (but - etat.v) * (1 - Math.exp(-reel * 1.8));
  if (but === 0 && etat.v < 0.03) etat.v = 0;
  if (etat.enCours && etat.v > 0.1) { etat.distance += etat.v * reel; etat.duree += reel; }
  if (!prise && t - lache > 2500) { const k = Math.exp(-dt * 1.6); monde.regard.x *= k; monde.regard.y *= k; }
  if (monde.image(dt, etat.v, etat.cadence, etat.enCours && etat.v > 0.2) && etat.enCours) son.pas(etat.v, reglages.meteo === 'pluie' || reglages.meteo === 'apres');
  if (t - affiche > 200) { affiche = t; afficher(); }
}

try {
  await monde.charger((p) => { $('jauge').style.transform = `scaleX(${p})`; });
  ['qualite', 'heure'].forEach(appliquer);
  document.body.dataset.phase = 'accueil';
  $('partir').disabled = false;
  requestAnimationFrame(boucle);
} catch (e) {
  console.error(e);
  $('chargement').textContent = `Le monde 3D n'a pas pu démarrer : ${e.message}`;
}
if (location.hash === '#test') Object.assign(window, { monde, etat, tapis, son });
