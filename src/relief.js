// Géographie du monde : fonctions pures, déterministes. u = avancée le long de l'axe (z = -u).
const fract = (x) => x - Math.floor(x);
export const hash = (a, b, c = 0) => fract(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453);
const lisse = (t) => t * t * (3 - 2 * t);
export const smooth = (a, b, x) => lisse(Math.min(1, Math.max(0, (x - a) / (b - a))));

export function bruit(x, y) {
  const i = Math.floor(x), j = Math.floor(y), fx = lisse(x - i), fy = lisse(y - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * 2 - 1;
}
export const fbm = (x, y) => bruit(x, y) * 0.55 + bruit(x * 2.1 + 9, y * 2.1) * 0.28 + bruit(x * 4.3, y * 4.3 + 5) * 0.17;

/** Position latérale du chemin et sa dérivée. */
export const chemin = (u) => 26 * Math.sin(u / 170) + 9 * Math.sin(u / 67 + 1);
export const cheminPente = (u) => (26 / 170) * Math.cos(u / 170) + (9 / 67) * Math.cos(u / 67 + 1);

export const BIOMES = {
  foret: {
    nom: 'Forêt', eau: false, herbe: 1, fleurs: 1,
    arbres: [['chene', 0.32], ['frene', 0.3], ['tremble', 0.2], ['pin', 0.18]],
    densite: (d) => 0.86 * smooth(3.2, 7, Math.abs(d)),
    sol: (u) => 4 * Math.sin(u / 190) + 1.8 * Math.sin(u / 77 + 2),
    relief: (x, u, d) => smooth(3, 45, Math.abs(d)) * (fbm(x / 60, u / 60) * 7 + 2) + smooth(60, 300, Math.abs(d)) * 22,
    lointain: () => 0.55,
  },
  mer: {
    nom: 'Bord de mer', eau: true, herbe: 0.8, fleurs: 0.8,
    arbres: [['pin', 0.6], ['grandpin', 0.4]],
    densite: (d) => (d < 0 ? 0.42 * smooth(4, 16, -d) : 0.05 * smooth(4, 6, d) * (1 - smooth(9, 12, d))),
    sol: (u) => 3.4 + 0.9 * Math.sin(u / 140) + 0.4 * Math.sin(u / 60),
    relief: (x, u, d) => d > 0
      ? -8.5 * smooth(5, 42 + 14 * bruit(u / 70, 3), d) + fbm(x / 14, u / 14) * 0.7 * smooth(3, 10, d)
      : smooth(3, 40, -d) * (fbm(x / 55, u / 55) * 6 + 3) + smooth(30, 300, -d) * 55,
    lointain: (a) => (Math.cos(a) > -0.1 ? 0.0 : 0.6),
  },
  montagne: {
    nom: 'Montagne', eau: false, herbe: 0.85, fleurs: 1.6,
    arbres: [['pin', 0.45], ['grandpin', 0.55]],
    densite: (d) => 0.42 * smooth(5, 18, Math.abs(d)) * (1 - smooth(120, 200, Math.abs(d)) * 0.7),
    sol: (u) => 6 * Math.sin(u / 210) + 2.2 * Math.sin(u / 90 + 1),
    relief: (x, u, d) => {
      const r = fbm(x / 70, u / 70);
      return d < 0
        ? smooth(4, 60, -d) * (r * 12 + 9) + smooth(35, 330, -d) * 120 * (0.8 + 0.4 * r)
        : -smooth(5, 90, d) * (22 + r * 9) - smooth(80, 300, d) * 25 + smooth(3, 20, d) * r * 4;
    },
    lointain: () => 1.7,
  },
};

export function creerRelief(id) {
  const b = BIOMES[id];
  const hauteur = (x, u) => {
    const d = x - chemin(u), a = Math.abs(d);
    const creux = -0.1 * (1 - smooth(0.7, 1.7, a)) + 0.09 * bruit(x * 0.9, u * 0.9) * smooth(1.2, 3, a);
    return b.sol(u) + b.relief(x, u, d) + creux;
  };
  return { ...b, id, hauteur };
}
