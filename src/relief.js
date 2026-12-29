// Géographie de la promenade : fonctions pures, déterministes.
// u = avancée le long de l'axe (z = -u) ; d = écart au centre de la promenade (d > 0 : côté mer).
const fract = (x) => x - Math.floor(x);
export const hash = (a, b, c = 0) => fract(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453);
const lisse = (t) => t * t * (3 - 2 * t);
export const smooth = (a, b, x) => lisse(Math.min(1, Math.max(0, (x - a) / (b - a))));

export function bruit(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = lisse(x - i), fy = lisse(y - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * 2 - 1;
}

/** Position latérale de la promenade et sa dérivée. Même formule dans CHEMIN_GLSL. */
export const chemin = (u) => 16 * Math.sin(u / 260) + 5 * Math.sin(u / 97 + 1);
export const cheminPente = (u) => (16 / 260) * Math.cos(u / 260) + (5 / 97) * Math.cos(u / 97 + 1);
export const CHEMIN_GLSL = 'float chemin(float u){ return 16. * sin(u / 260.) + 5. * sin(u / 97. + 1.); }';

export const DEMI = 3.6;       // demi-largeur de la promenade
export const RIVAGE = 36;      // distance de la promenade à l'eau
export const NIVEAU = 3.3;     // altitude de la promenade ; la mer est à 0

// Rue côté immeubles : présente par tronçons, entre deux rues transversales qui remplacent chacune un immeuble.
export const LOT = 27, CYCLE = 12;
export const DROITE = -7, GAUCHE = -12.3, VOIE = -8.6;
export const rueA = (n) => (n * CYCLE + 2.5) * LOT;
export const rueB = (n) => (n * CYCLE + 8.5) * LOT;
export const estRue = (i) => { const m = ((i % CYCLE) + CYCLE) % CYCLE; return m === 2 || m === 8; };
/** Écart (m) au tronçon de rue le plus proche ; négatif quand on est à sa hauteur. */
export function ecartRoute(u) { const n = Math.floor(u / (LOT * CYCLE)); return Math.min(...[n - 1, n, n + 1].map((k) => Math.max(rueA(k) - 3 - u, u - rueB(k) - 3))); }

export function hauteur(x, u) {
  const d = x - chemin(u);
  if (d > DEMI + 0.5) {
    const dune = 0.45 * smooth(4.2, 7, d) * (1 - smooth(8.5, 14, d)) * (0.55 + 0.45 * bruit(u / 9, 2));
    const plage = NIVEAU - 0.9 - (NIVEAU - 0.9 + 0.05) * smooth(6, RIVAGE + 2, d) - 0.045 * Math.max(0, d - RIVAGE - 2);
    return plage + dune + 0.09 * bruit(x / 2.3, u / 2.3) * smooth(5, 9, d) * (1 - smooth(RIVAGE - 14, RIVAGE - 4, d));
  }
  if (d < -DEMI - 0.2) return NIVEAU + 0.02 + 0.22 * smooth(DEMI + 0.2, 7, -d) * (1 - smooth(9.5, 12.5, -d)) * (1 - smooth(5.6, 6.7, -d) * (1 - smooth(0.5, 5, ecartRoute(u)))) * (0.6 + 0.4 * bruit(x / 6, u / 6));
  return NIVEAU;
}
