import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { chemin, cheminPente, hauteur, hash, bruit, CHEMIN_GLSL, DEMI, RIVAGE, NIVEAU, LOT, CYCLE, GAUCHE, rueA, rueB, estRue, ecartRoute } from './relief.js';
import * as M from './modeles.js';
import { paves, sable, ecume } from './textures.js';
import { immeuble, tour, estCantina } from './batiments.js';
import { Route, places, occupee, COULEURS } from './route.js';
import { garee, TYPES } from './voitures.js';
import { Evenements } from './evenements.js';
import { Foule } from './gens.js';
import { Rendu } from './rendu.js';
import { Voute } from './ciel.js';
import { Plage, PAS_SCENE, centreScene, figer } from './plage.js';
import grassJpg from '../assets/grass.jpg';
import dirtJpg from '../assets/dirt_color.jpg';
import waterJpg from '../assets/waternormals.jpg';
import grassGlb from '../assets/grass.glb';

const BLOC = 40;           // longueur d'un bloc de décor (m)
const BLOCS_DEVANT = 26;
const TUILE = 10;          // longueur d'une tuile d'herbe (m)

export const HEURES = {
  aube: { nom: 'Lever du soleil', elev: 5, azim: 143, soleil: 0xffa566, force: 4, brume: 0xe2b79c, ambiance: 1.1, expo: 0.62, nuit: 0.35, air: .3, rayons: .5 },
  matin: { nom: 'Matin', elev: 26, azim: 108, soleil: 0xffe6c4, force: 5.2, brume: 0xbfd3e0, ambiance: 0.5, expo: 0.66, nuit: 0, air: .35, rayons: .7 },
  midi: { nom: 'Journée', elev: 52, azim: 62, soleil: 0xfff5e6, force: 5.2, brume: 0xb3cde2, ambiance: 0.36, expo: 0.66, nuit: 0, air: .2, rayons: .5 },
  soir: { nom: 'Coucher de soleil', elev: 4.2, azim: 184, soleil: 0xff7a52, force: 2.2, brume: 0xe0787c, ambiance: 1, expo: 0.8, nuit: 0.85, air: .22, rayons: .45,
    voute: { haut: 0x2a2a78, milieu: 0xc04a96, bas: 0xff8a58, astre: 0xffb062, nuage: 0xf0609a, taille: 0.05, etoiles: 0, gain: { Astre: 5, Bas: 1.35, Milieu: 0.9, Nuage: 0.9 } } },
  nuit: { nom: 'Nuit', elev: 24, azim: 146, soleil: 0x9fb8ff, force: 0.5, brume: 0x1d1a3e, ambiance: 1.35, expo: 1.1, nuit: 1, air: .05, rayons: 0,
    voute: { haut: 0x070b24, milieu: 0x141a44, bas: 0x4a2a5e, astre: 0xf4f1e4, nuage: 0x2c2c58, taille: 0.026, etoiles: 1, gain: { Astre: 1.5, Bas: 0.9 } } },
};
export const METEOS = {
  clair: { nom: 'Clair', densite: 0.00085, nuages: 0.36, soleil: 1, pluie: 0 },
  apres: { nom: 'Après la pluie', densite: 0.0011, nuages: 0.55, soleil: 0.95, pluie: 0, flaques: 1 },
  brume: { nom: 'Brume', densite: 0.007, nuages: 0.6, soleil: 0.5, pluie: 0 },
  pluie: { nom: 'Pluie', densite: 0.0035, nuages: 1, soleil: 0.15, pluie: 1, flaques: 1 },
};
const QUALITES = {
  basse: { ombre: 1024, ratio: 1, herbe: 0.4, fin: 30, gens: 6, plage: 1, miroir: 0.35 },
  moyenne: { ombre: 2048, ratio: 1.25, herbe: 0.8, fin: 55, gens: 11, plage: 2, miroir: 0.5, cinema: { ms: 4, ao: 'Performance', rayons: true } },
  haute: { ombre: 4096, ratio: 2, herbe: 1.2, fin: 90, gens: 11, plage: 3, miroir: 0.75, cinema: { ms: 4, ao: 'Medium', rayons: true } },
};

const VACANCIERS = /^(bronze|assis|nageur|debout)/; // absents la nuit et sous la pluie
const jour = { value: 1 }, miroir = { value: null }, miroirM = { value: new THREE.Matrix4() };
const temps = { value: 0 }, nuit = { value: 0 }, mouille = { value: 0 };

async function image(url, srgb) {
  const t = await new THREE.TextureLoader().loadAsync(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Ajoute du vent (et un fondu de taille au loin) à un matériau instancié. */
function auVent(mat, force, { fondu = false, puissance = 1, translucide = false } = {}) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uT = temps;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 base = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
        float ph = base.x * .31 + base.z * .23, amp = ${force.toFixed(5)} * pow(max(position.y, 0.), ${puissance.toFixed(1)});
        transformed.x += amp * (sin(uT * 1.2 + ph) + .35 * sin(uT * 3.9 + ph + position.z * 1.7));
        transformed.z += amp * .6 * cos(uT * 1.05 + ph + position.x * .6);
        ${fondu ? 'transformed *= 1. - smoothstep(42., 62., distance(base.xz, cameraPosition.xz));' : ''}
        #endif`);
    // Lumière du soleil qui traverse les feuilles vues à contre-jour.
    if (translucide) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      vec3 Ls = directionalLights[0].direction;
      float contre = pow(max(dot(-normalize(vViewPosition), Ls), 0.), 4.);
      reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.05, 1.25, .4) * (max(dot(-normal, Ls), 0.) * .22 + contre * .26);
      #endif`);
    // Feuillage éclairé de la même façon des deux côtés.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>',
      mat.side === THREE.DoubleSide ? 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;' : '#include <normal_fragment_begin>');
  };
  mat.customProgramCacheKey = () => `vent${force}${translucide}${fondu}${puissance}${mat.side}`;
  return mat;
}

export class Monde {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xffffff, 0.001);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 12000);
    this.soleil = new THREE.DirectionalLight(0xffffff, 3);
    this.soleil.castShadow = true;
    const o = this.soleil.shadow;
    Object.assign(o.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 1, far: 420 });
    o.bias = -0.0004; o.normalBias = 0.06;
    this.scene.add(this.soleil, this.soleil.target);
    this.rendu = new Rendu(r, this.scene, this.camera);
    this.foule = new Foule(this.scene);
    this.plage = new Plage(this.scene);
    this.route = new Route(this.scene);
    this.evenements = new Evenements(this);
    this.distances = {};
    this.onEclair = () => {};
    this.regard = { x: 0, y: 0 };
    this.chantier = [];
    this.blocs = new Map();
    this.tuiles = new Map();
    this.u = 0;
    this.foulee = 0;
    this.dernierPeuplement = -1e9;
    this.qualite = QUALITES.moyenne;
    this.confort = false;
    this.echelle = 1; // résolution, réduite automatiquement si l'image saccade
    addEventListener('resize', () => this.redimensionner());
  }

  async charger(progres = () => {}) {
    const [herbe, terre, eau, touffe] = await Promise.all([image(grassJpg, true), image(dirtJpg, true), image(waterJpg), new GLTFLoader().loadAsync(grassGlb)]);
    const pause = () => new Promise((r) => setTimeout(r));
    progres(0.15); await pause();
    const tPaves = paves(); progres(0.3); await pause();
    const tSable = sable(); progres(0.45); await pause();
    this.crepi = tSable.normale;
    this.creerMateriaux(terre);
    this.creerSol(herbe, terre, tPaves, tSable);
    this.creerMer(eau, ecume());
    this.creerCiel();
    this.creerPluie();
    this.creerMouettes();
    this.creerTouffe(touffe);
    progres(0.6); await pause();
    await this.creerModeles(async (p) => { progres(0.6 + 0.2 * p); await pause(); });
    await this.foule.charger(this.mat, async (p) => { progres(0.8 + 0.12 * p); await pause(); });
    const vivants = await this.plage.charger(this.foule, this.mat, async (p) => { progres(0.92 + 0.08 * p); await pause(); });
    for (const [nom, [portee, max, [objet, corps]]] of Object.entries(vivants)) this.ajouterModele(nom, portee, max, true, [...Object.entries(objet).map(([m, g]) => [this.mat[m], g]), ...corps]);
    // Conducteurs des cabriolets, assis une fois pour toutes, puis voitures et événements.
    const { clips } = this.plage, assis = (n, clip) => figer(this.foule.sources[n], clips[clip], 6);
    this.route.matBord = this.matBord;
    this.route.preparer(this.mat, { uNuit: nuit, uMouille: mouille }, terre, [assis('m01', 'm_sit_chair_idle_relaxed_01'), assis('f17', 'f_sit_chair_idle_relaxed_01')]);
    this.evenements.preparer();
    this.lampes = [0, 1, 2].map(() => { const l = new THREE.PointLight(0xffb468, 0, 20, 1.9); l.visible = false; this.scene.add(l); return l; });
  }

  creerMateriaux(terre) {
    const lumiere = (m) => {
      m.onBeforeCompile = (s) => {
        s.uniforms.uNuit = nuit; s.uniforms.uTache = { value: terre };
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLum; varying float vLum; varying vec3 vObj;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLum = aLum; vObj = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLum; varying vec3 vObj; uniform float uNuit; uniform sampler2D uTache;')
          .replace('#include <color_fragment>', m === this.mat.mur ? `#include <color_fragment>
            vec2 pm = vec2(vObj.x + vObj.z, vObj.y);
            float grain = texture2D(uTache, pm * .7).r, coulure = texture2D(uTache, pm * vec2(.23, .035)).r;
            diffuseColor.rgb *= .93 + .35 * grain - .3 * smoothstep(.16, .34, coulure) * .35;` : '#include <color_fragment>')
          .replace('#include <emissivemap_fragment>', m === this.mat.verre ? 'totalEmissiveRadiance += vec3(1., .6, .28) * vLum * uNuit * (.35 + .5 * fract(vObj.y * .32));'
            : m === this.mat.neon ? 'totalEmissiveRadiance += vColor.rgb * max(vLum, 1.) * uNuit * 2.2;' : '');
      };
    };
    this.mat = {
      mur: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }),
      verre: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0.8 }),
      neon: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }),
      tronc: auVent(new THREE.MeshStandardMaterial({ vertexColors: true, map: null, bumpMap: terre, bumpScale: 2.5, roughness: 0.95 }), 0.0016, { puissance: 2 }),
      peinture: new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.15, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xdfe3e6, metalness: 1, roughness: 0.14 }),
      verni: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide }),
      palmes: auVent(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 0.0016, { puissance: 2, translucide: true }),
    };
    const crepi = this.crepi, facade = this.mat.facade = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, normalMap: crepi, normalScale: new THREE.Vector2(0.35, 0.35) });
    facade.onBeforeCompile = (s) => {
      s.uniforms.uNuit = nuit; s.uniforms.uTache = { value: terre };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aV; varying vec4 vNeon; varying vec3 vObj;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position; vNeon = aV;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vNeon; varying vec3 vObj; uniform float uNuit; uniform sampler2D uTache;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 pm = vec2(vObj.x + vObj.z, vObj.y);
          float grain = texture2D(uTache, pm * .33).r, coulure = texture2D(uTache, pm * vec2(.31, .028)).r, large = texture2D(uTache, pm * .021).r;
          diffuseColor.rgb *= (.86 + .5 * grain + .5 * large) * (1. - .2 * smoothstep(.17, .33, coulure)) * mix(.8, 1., smoothstep(0., .9, vObj.y));`)
        .replace('#include <emissivemap_fragment>', `
          // Le soir, les façades sont éclairées par le bas.
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .56, .3) * uNuit * uNuit * .28 * exp(-max(vObj.y - 3.5, 0.) * .3) * smoothstep(-2., .5, vObj.z);
          // Lueur des néons sur le mur : sous la corniche et autour de l'enseigne.
          totalEmissiveRadiance += (diffuseColor.rgb + .06) * vNeon.rgb * uNuit * uNuit * smoothstep(-3., .3, vObj.z) * (1.5 * exp(-abs(vObj.y - vNeon.w) * .75) + .8 * exp(-abs(vObj.y - 4.6) * .55));`);
    };
    // Vitres : une pièce est calculée derrière chaque fenêtre, avec rideaux, meubles et lampe.
    const vitrage = this.mat.vitrage = new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.04, metalness: 0, ior: 1.9 });
    vitrage.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNuit: nuit, uJour: jour });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aV; flat varying vec4 vV; varying vec2 vQ; varying vec3 vObj, vCamO, vNO;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvV = aV; vQ = uv; vObj = position; vNO = normal; vCamO = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
          flat varying vec4 vV; varying vec2 vQ; varying vec3 vObj, vCamO, vNO; uniform float uNuit, uJour;
          float hx(float a, float b){ return fract(sin(a * 127.1 + b * 311.7) * 43758.5453); }`)
        .replace('#include <normal_fragment_maps>', `
          // Chaque vitre est très légèrement inclinée : les reflets se brisent d'une fenêtre à l'autre.
          float g = vV.z * 97.;
          normal = normalize(normal + (viewMatrix * vec4(hx(g, 1.) - .5, (hx(g, 2.) - .5) * .7, hx(g, 3.) - .5, 0.)).xyz * .035 + .006 * vec3(sin(vQ.x * 5. + g), cos(vQ.y * 6. + g), 0.));`)
        .replace('#include <emissivemap_fragment>', `
          if (vV.z < 0.) diffuseColor = vec4(.16, .22, .23, 1.);
          else {
            float g = vV.z * 97.;
            vec3 n = normalize(vNO), t = normalize(cross(vec3(0., 1., 0.), n)), r = normalize(vObj - vCamO);
            vec3 rd = vec3(dot(r, t), r.y, max(-dot(r, n), .02));
            vec3 dim = vec3(vV.x + .9, vV.y + 1.1, 3.6 + 2. * hx(g, 4.)), p = vec3(vQ.x * vV.x + .45, vQ.y * vV.y + .75, 0.);
            vec3 tt = (step(0., rd) * dim - p) / (rd + sign(rd + 1e-6) * 1e-5); float tm = min(tt.x, min(tt.y, tt.z)); vec3 q = p + rd * tm;
            vec3 mur = mix(vec3(.62, .55, .46), vec3(.4 + .4 * hx(g, 5.), .42 + .3 * hx(g, 6.), .4 + .35 * hx(g, 7.)), .5), c = mur;
            if (tm == tt.y) c = rd.y < 0. ? vec3(.3, .2, .13) * (.8 + .3 * step(.5, fract(q.x * 3.))) : vec3(.75);
            else if (tm == tt.z) {
              vec2 k = q.xy / dim.xy;
              vec2 tab = abs(k - vec2(.3 + .4 * hx(g, 8.), .58)) - vec2(.09, .1); if (max(tab.x, tab.y) < 0.) c = max(tab.x, tab.y) > -.012 ? vec3(.12, .08, .05) : vec3(hx(g, 9.), .4, hx(g, 10.)) * .7;
              if (k.y < .27 + .06 * step(.5, hx(g, 11.)) && abs(k.x - .5) < .36) c = vec3(.16 + .4 * hx(g, 12.), .2 + .2 * hx(g, 13.), .22 + .3 * hx(g, 14.));
            } else c *= .8;
            float allume = step(.01, vV.w) * uNuit * vV.w, lampe = 1. / (.35 + dot(q - dim * vec3(.5, .88, .5), q - dim * vec3(.5, .88, .5)) * .45);
            vec3 lum = vec3(1., .66, .36) * allume * lampe * 2.1 + uJour * vec3(.5, .55, .62) * exp(-q.z * .55) + .012;
            c *= lum;
            // Rideaux ou store, juste derrière la vitre.
            vec2 w = (p.xy + rd.xy / rd.z * .16 - vec2(.45, .75)) / vV.xy; float ouv = hx(g, 15.);
            float rideau = ouv < .55 ? step(abs(w.x - .5), .5) * step(.14 + .3 * ouv, abs(w.x - .5)) : ouv < .75 ? step(1. - (ouv - .5) * 2.6, w.y) : 0.;
            vec3 tissu = mix(vec3(.75, .7, .62), vec3(.55, .6, .62), hx(g, 16.)) * (.75 + .25 * (ouv < .55 ? sin(w.x * vV.x * 38.) * smoothstep(.09, .03, fwidth(w.x * vV.x)) : sin(w.y * vV.y * 60.) * smoothstep(.05, .015, fwidth(w.y * vV.y))));
            c = mix(c, tissu * (vec3(1., .62, .34) * allume * .75 + uJour * vec3(.52, .55, .58)), rideau);
            totalEmissiveRadiance += c;
          }`);
    };
    facade.customProgramCacheKey = () => 'facade'; vitrage.customProgramCacheKey = () => 'vitrage';
    ['mur', 'verre', 'neon'].forEach((k) => { lumiere(this.mat[k]); this.mat[k].customProgramCacheKey = () => k; });
  }

  creerSol(herbe, terre, pave, sab) {
    const m = this.matSol = new THREE.MeshStandardMaterial({ map: herbe, normalMap: pave.normale, roughness: 0.9 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTerre: { value: terre }, uPave: { value: pave.couleur }, uSable: { value: sab.couleur }, uSableN: { value: sab.normale }, uMouille: mouille, uT: temps, uNuit: nuit, uMiroir: miroir, uMiroirM: miroirM });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aSol; varying vec3 vSol; varying float vHaut, vPas; varying vec4 vMir; uniform mat4 uMiroirM;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSol = aSol; vHaut = position.y; vPas = aSol.y + aSol.z; vMir = uMiroirM * modelMatrix * vec4(position, 1.);');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vSol; varying float vHaut, vPas; uniform sampler2D uTerre, uPave, uSable, uSableN; uniform float uMouille, uT, uNuit;
          float gPave, gSable, gHumide, gFlaque; varying vec4 vMir; uniform sampler2D uMiroir;`)
        .replace('#include <map_fragment>', `
          float d = vSol.x; vec2 p = vec2(d, vSol.y);
          float flou = fwidth(d) + .004;
          #define BANDE(a, b) (smoothstep(a - flou, a + flou, d) * (1. - smoothstep(b - flou, b + flou, d)))
          vec3 tache = texture2D(uTerre, p / 8.).rgb, tacheG = texture2D(uTerre, p / 40.).rgb;
          float usure = tache.r * 1.6 + tacheG.r * 1.8;
          // Promenade : pavés de corail, bandes foncées sur les bords, dalles claires tous les 10 m.
          vec3 pv = texture2D(uPave, p / 3.2).rgb;
          float bandes = BANDE(-3.2, -2.7) + BANDE(2.7, 3.2);
          float travers = 1. - smoothstep(.38, .42, abs(mod(vSol.y, 10.) - 5.));
          pv *= mix(vec3(1.), vec3(.86, .58, .5), clamp(bandes + travers * BANDE(-2.7, 2.7) * .8, 0., 1.));
          pv = pow(pv, vec3(.8)) * (.92 + usure * .32);
          // Pelouse tondue, puis terrasse des hôtels.
          vec3 h1 = texture2D(map, p / 2.5).rgb, h2 = texture2D(map, p / 13.).rgb;
          vec3 pelouse = h1 * (.7 + h2 * 3.) * vec3(1.5, 2.3, .75) * (.8 + usure * .35);
          vec3 dalle = vec3(.6, .55, .48) * (.75 + usure * .4) * (1. - .3 * (1. - smoothstep(.0, .025, min(mod(p.x, 1.25), mod(p.y, 1.25)))));
          pelouse = mix(dalle, pelouse, smoothstep(-13.2 - flou, -13.2 + flou, d));
          // Plage : le sable fonce et se lisse près de l'eau.
          vec3 sb = texture2D(uSable, p / 5.).rgb * (.86 + texture2D(uSable, p / 20.).r * .22) * (.93 + tacheG.r * .5);
          gHumide = smoothstep(.62, .2, vHaut + (tacheG.r - .15) * .5);
          sb *= mix(vec3(1.), vec3(.56, .5, .44), gHumide);
          float algues = smoothstep(.1, .0, abs(vHaut - .78 - (tacheG.r - .15) * .5)) * smoothstep(.2, .32, texture2D(uTerre, p / 3.).r);
          sb = mix(sb, vec3(.16, .11, .06), algues * .75);
          gFlaque = smoothstep(.072, .079, textureLod(uTerre, p / 24., 5.).r + (textureLod(uTerre, p / 7., 4.).r - .067) * .25) * uMouille;
          float bordP = ${DEMI.toFixed(1)};
          gPave = BANDE(-bordP, bordP + .1); gSable = step(bordP + .1, d);
          diffuseColor.rgb = mix(mix(pelouse, sb, gSable), pv, gPave) * (1. - .42 * uMouille * (1. - gHumide * gSable));`)
        .replace('#include <emissivemap_fragment>', `
          // Halo des lampadaires (un tous les 24 m), sans le coût de vraies lumières.
          vec2 lp = vec2(d + 4.2, mod(vPas + 12., 24.) - 12.);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .66, .34) * uNuit * uNuit * 1.1 / (1. + dot(lp, lp) * .16);
          // Les néons colorent la terrasse et la pelouse, une teinte par immeuble.
          float lot = vPas / 27., l0 = floor(lot), lf = smoothstep(.75, 1., fract(lot));
          #define TEINTE(n) (.5 + .5 * cos(6.283 * (vec3(0., .36, .62) + fract(sin((n) * 12.9898) * 4375.85))))
          totalEmissiveRadiance += (diffuseColor.rgb + .012) * mix(TEINTE(l0), TEINTE(mod(l0 + 1., 80.)), lf) * uNuit * uNuit * 1.3 * smoothstep(1., -13., d) * smoothstep(-24., -16., d);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
          roughnessFactor = mix(roughnessFactor, .28, max(gHumide * gSable * .9, uMouille * gPave * .55));`)
        .replace('#include <normal_fragment_maps>', `
          vec3 nP = texture2D(normalMap, vec2(vSol.x, vSol.y) / 3.2).xyz * 2. - 1.;
          vec3 nS = texture2D(uSableN, vec2(vSol.x, vSol.y) / 5.).xyz * 2. - 1.;
          nP.xy *= .8 * (1. - .55 * uMouille) * (1. - .97 * gFlaque); nS.xy *= .85 * (1. - gHumide * .93);
          vec3 nM = mix(vec3(0., 0., 1.), nP, gPave); nM = mix(nM, nS, gSable);
          normal = normalize(tbn * nM);`)
        .replace('#include <opaque_fragment>', `
          if (uMouille * gPave > .01) { // image miroir de la scène : nette dans les flaques, floue sur la pierre humide
            vec2 m = vMir.xy / vMir.w + nM.xy * mix(.022, .004, gFlaque) + gFlaque * .0011 * vec2(sin(vSol.x * 9. + uT * 2.), sin(vSol.y * 7. - uT * 2.3));
            float F = .03 + .97 * pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 5.);
            vec3 im = textureLod(uMiroir, m, mix(3.6, .4, gFlaque)).rgb;
            outgoingLight = mix(outgoingLight, min(im, vec3(30.)), clamp(F * mix(.5, 1.35, gFlaque) + gFlaque * .05, 0., .95) * gPave * uMouille);
          }
          #include <opaque_fragment>`);
    };
    this.matBord = new THREE.MeshStandardMaterial({ color: 0xd9cbb5, roughness: 0.85, bumpMap: terre, bumpScale: 2, shadowSide: THREE.DoubleSide });
  }

  creerMer(normales, mousse) {
    const N = 220, g = new THREE.PlaneGeometry(2, 2, N, N), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { // maille serrée près du coureur, large à l'horizon
      const f = (v) => Math.sign(v) * (Math.abs(v) * 130 + 9000 * Math.abs(v) ** 6);
      p.setXYZ(i, f(p.getX(i)), 0, -f(p.getY(i)));
    }
    const m = new THREE.MeshStandardMaterial({ roughness: 0.11, normalMap: normales, transparent: true });
    this.merU = { value: new THREE.Vector2() };
    const houle = `${CHEMIN_GLSL}
      float rive(vec2 w){ return w.x - chemin(-w.y) - ${RIVAGE.toFixed(1)}; }
      float bosse(vec2 w){ return sin(w.y * .045) * .28 + sin(w.y * .017 + 2.) * .4 + sin(w.y * .13 + uT * .15) * .06; }
      float phase(vec2 w, float s){ return fract(s / 17. + uT * .085 + bosse(w)); }`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uT: temps, uDec: this.merU, uMousse: { value: mousse } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec2 vEau; uniform vec2 uDec; uniform float uT;\n${houle}`)
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vEau = position.xz + uDec; float sr = rive(vEau), ph = phase(vEau, sr);
          float zone = smoothstep(1., 14., sr) * smoothstep(75., 28., sr);
          transformed.y += zone * .5 * smoothstep(.45, .9, ph) * smoothstep(1., .93, ph);
          transformed.y += .07 * sin(sr * .12 + uT * .8) * smoothstep(5., 40., sr);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vEau; uniform float uT; uniform sampler2D uMousse; float gEcume;\n${houle}`)
        .replace('#include <map_fragment>', `
          vec2 w = vEau; float sr = rive(w), ph = phase(w, sr);
          vec4 b1 = texture2D(uMousse, w / 9. + vec2(uT * -.012, 0.)), b2 = texture2D(uMousse, w / 31. + vec2(0., uT * .004));
          float prof = max(sr, 0.) * .05 + (b2.g - .5) * .5;
          vec3 teinte = mix(vec3(.2, .56, .52), vec3(.02, .3, .36), 1. - exp(-prof * .55));
          teinte = mix(teinte, vec3(.006, .085, .17), smoothstep(60., 330., sr + (b2.g - .5) * 90.));
          float zone = smoothstep(2., 12., sr) * smoothstep(72., 30., sr);
          teinte += vec3(.04, .16, .14) * zone * smoothstep(.55, .88, ph);
          // Rouleaux : crête blanche, puis traîne de bulles qui se défait.
          float crete = smoothstep(.86, .93, ph) * smoothstep(1.02, .97, ph) * smoothstep(.36, .52, b2.g + .1 * b1.g);
          float traine = pow(1. - ph, 2.2) * smoothstep(.25, .85, b1.r + b1.g * .35) * .75;
          float nappe = 1.5 + 2.6 * sin(uT * .5 + bosse(w) * 6.) + (b2.g - .5) * 7.;
          float bord = smoothstep(nappe - .5, nappe, sr) * smoothstep(nappe + 7., nappe + .6, sr);
          gEcume = clamp(zone * (crete + traine) + bord * (.35 + .75 * smoothstep(.2, .8, b1.r)), 0., 1.);
          diffuseColor.rgb = mix(teinte, vec3(.93, .96, .96), gEcume);
          diffuseColor.a = smoothstep(nappe - .4, nappe + .2, sr) * max(gEcume, .45 + .55 * smoothstep(0., 22., sr - nappe));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .9, gEcume);')
        .replace('#include <normal_fragment_maps>', `
          vec3 n1 = texture2D(normalMap, w / 38. + uT * vec2(-.012, .006)).xyz * 2. - 1.;
          vec3 n2 = texture2D(normalMap, w / 9. + uT * vec2(-.03, .017)).xyz * 2. - 1.;
          vec3 n3 = texture2D(normalMap, w / 210. + uT * vec2(-.004, -.002)).xyz * 2. - 1.;
          float loin = 1. / (1. + vFogDepth * .008);
          vec2 pente = (n1.xy * .55 + n2.xy * .4 * loin + n3.xy * .6) * .34 * mix(.4, 1., loin);
          pente.x -= zone * .55 * (smoothstep(.5, .8, ph) - 2. * smoothstep(.86, .97, ph));
          normal = normalize((viewMatrix * vec4(pente.x, 1., pente.y, 0.)).xyz);`);
    };
    const mer = this.mer = new THREE.Mesh(g, m);
    mer.frustumCulled = false;
    mer.receiveShadow = true;
    this.scene.add(mer);
  }

  creerCiel() {
    this.ciel = new Sky();
    this.ciel.scale.setScalar(10000);
    this.ciel.frustumCulled = false;
    this.voute = new Voute();
    this.scene.add(this.ciel, this.voute);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
  }

  creerPluie() {
    const N = 5200, p = new Float32Array(N * 6), g = new THREE.BufferGeometry();
    for (let i = 0; i < N; i++) {
      const x = Math.random() * 24, y = Math.random() * 14, z = Math.random() * 24;
      p.set([x, y, z, x, y, z], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('bout', new THREE.BufferAttribute(new Float32Array(N * 2).map((_, i) => i % 2), 1));
    this.pluieU = { uT: temps, uCam: { value: new THREE.Vector3() }, uLum: { value: 1 } };
    this.pluie = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.pluieU,
      vertexShader: `attribute float bout; uniform float uT, uLum; uniform vec3 uCam; varying float a;
        void main(){ vec3 b = vec3(24., 14., 24.);
          float vite = 9. + 3. * fract(position.x * 7.3); // vent de mer : la pluie tombe en biais
          vec3 p = mod(position + vec3(-uT * 2.2, -uT * vite, uT * .6) - uCam, b) - b * .5;
          p += bout * vec3(.09, .42, -.02); a = .34 * (1. - bout) * smoothstep(12., 3., length(p)) * uLum;
          gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.); }`,
      fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.8, .86, .92, a); }',
    }));
    this.pluie.frustumCulled = false;
    this.scene.add(this.pluie);

    // Impacts au sol : un anneau qui s'élargit et une petite couronne d'éclaboussures.
    const n = 1700, g2 = new THREE.InstancedBufferGeometry(), pos = [], q = [];
    for (const [plat, k] of [[1, 0], [0, 4]]) { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, plat); } q.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g2.setIndex(q); g2.instanceCount = n;
    this.impacts = new THREE.Mesh(g2, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.impactsU = { uT: temps, uU: { value: 0 }, uLum: this.pluieU.uLum },
      vertexShader: `uniform float uT, uU; varying vec3 q; varying float vie, a; ${CHEMIN_GLSL}
        float h(float x){ return fract(sin(x * 91.17) * 43758.5453); }
        void main(){ float id = float(gl_InstanceID), t = uT * 2.4 + h(id), n = floor(t); vie = fract(t); q = position;
          float l = 15., du = mod(h(id + n * 1.7) * l - uU, l) - 1., u = uU + du, d = mix(-3.55, 3.6, h(id * 1.3 + n * 2.1));
          vec3 c = vec3(chemin(u) + d, ${NIVEAU.toFixed(2)} + .012, -u); float r = mix(.006, .046, sqrt(vie));
          a = (1. - vie) * smoothstep(15., 6., du);
          if (position.z > .5) c += vec3(position.x * r, 0., position.y * r);
          else { vec3 droite = normalize(cross(vec3(0., 1., 0.), c - cameraPosition)); c += droite * position.x * .013 + vec3(0., (position.y + 1.) * .016 * sin(min(vie * 2.2, 1.) * 3.14), 0.); }
          gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.); }`,
      fragmentShader: `uniform float uLum; varying vec3 q; varying float vie, a;
        void main(){ float r = length(q.xy), k = q.z > .5 ? smoothstep(.72, .9, r) * smoothstep(1., .92, r) : smoothstep(.55, .1, abs(abs(q.x) - .5 * (q.y + 1.) * .6)) * step(vie, .45) * smoothstep(1., .2, q.y);
          gl_FragColor = vec4(vec3(.84, .9, .95) * uLum, k * a * (q.z > .5 ? .34 : .5)); }`,
    }));
    this.impacts.frustumCulled = false;
    this.scene.add(this.impacts);
  }

  creerMouettes() {
    const g = new THREE.BufferGeometry(), N = 9;
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, .22, 0, 0, -.2, .34, .06, .02, 0, 0, -.2, .3, .06, -.16, .34, .06, .02, .34, .06, .02, .3, .06, -.16, .85, 0, -.12,
      0, 0, .22, -.34, .06, .02, 0, 0, -.2, 0, 0, -.2, -.34, .06, .02, -.3, .06, -.16, -.34, .06, .02, -.85, 0, -.12, -.3, .06, -.16,
      0, .03, .38, .06, 0, -.1, -.06, 0, -.1, .06, 0, -.1, .09, 0, -.42, -.09, 0, -.42, -.06, 0, -.1, .06, 0, -.1, -.09, 0, -.42], 3));
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, side: THREE.DoubleSide, roughness: 0.8 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = temps;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float id = float(gl_InstanceID), vol = smoothstep(-.2, .5, sin(uT * .37 + id * 2.1));
          transformed.y += abs(position.x) * (.18 + .55 * vol * sin(uT * 8.5 + id * 1.7));`);
    };
    this.mouettes = new THREE.InstancedMesh(g, m, N);
    this.mouettes.frustumCulled = false;
    this.scene.add(this.mouettes);
  }

  creerTouffe(gltf) {
    let src;
    gltf.scene.traverse((o) => { if (o.isMesh) src = o; });
    const g = this.geoTouffe = src.geometry.clone(), n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); // l'herbe prend la lumière du sol
    this.matTouffe = auVent(new THREE.MeshStandardMaterial({ map: src.material.map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }), 0.05, { fondu: true });
  }

  async creerModeles(progres) {
    // nom: [distance d'affichage, nombre maximal, projette une ombre, modèle]
    const liste = {
      raisinier: [140, 160, true, () => M.massif({ taille: [2.4, 1.5, 2.2], nb: 900, feuille: 0.13, teinte: 0.25, graine: 1 })],
      haie: [140, 130, true, () => M.massif({ taille: [0.9, 1.05, 3.9], cube: true, nb: 3600, feuille: 0.075, teinte: 0.29, graine: 2 })],
      sauv0: [700, 8, true, () => M.sauveteurs({ mur: 0xffd23f, accent: 0xf2668b, toit: 0x3bb7b0 })],
      sauv1: [700, 8, true, () => M.sauveteurs({ mur: 0x69c3e0, accent: 0xf47c3c, toit: 0xf5e663 })],
      sauv2: [700, 8, true, () => M.sauveteurs({ mur: 0xf59ab5, accent: 0x36a18b, toit: 0xf4f1e6 })],
      para0: [320, 90, true, () => M.parasol({ c1: 0x2f7fb8, c2: 0xffffff })],
      para1: [320, 90, true, () => M.parasol({ c1: 0xf0b429, c2: 0xffffff })],
      para2: [320, 90, true, () => M.parasol({ c1: 0xe4604e, c2: 0xffffff })],
      lampe: [420, 40, true, M.lampadaire], banc: [160, 20, true, M.banc], corbeille: [120, 12, true, M.corbeille],
      ...Object.fromEntries(Object.keys(TYPES).map((t) => [`auto_${t}`, [260, 26, true, () => garee(t)]])),
      voilier: [2000, 14, false, M.voilier],
    };
    for (const [i, p] of [{ h: 8.5, penche: 1.6, graine: 1 }, { h: 10.5, penche: 0.7, graine: 2 }, { h: 7, penche: 2.3, graine: 3 }, { h: 11, penche: 0, royal: true, graine: 4 }].entries()) {
      liste[`palm${i}`] = [0, 70, true, () => M.palmier(p)];
      liste[`palmLoin${i}`] = [650, 190, false, () => M.palmier({ ...p, detail: 0 })];
    }
    this.modeles = {};
    const noms = Object.keys(liste);
    for (const [i, nom] of noms.entries()) {
      const [portee, max, ombre, creer] = liste[nom];
      this.ajouterModele(nom, portee, max, ombre, Object.entries(creer()).map(([m, g]) => [this.mat[m], g]));
      if (i % 4 === 0) await progres((i + 1) / noms.length);
    }
  }

  ajouterModele(nom, portee, max, ombre, pieces) {
    this.modeles[nom] = { portee, max, pieces: pieces.map(([mat, g]) => {
      const im = new THREE.InstancedMesh(g, mat, max);
      if (mat === this.mat.peinture) im.setColorAt(0, new THREE.Color(1, 1, 1));
      im.count = 0; im.frustumCulled = false; im.castShadow = ombre; im.receiveShadow = true;
      this.scene.add(im);
      return im;
    }) };
  }

  // ————— Réglages —————

  reglerQualite(q) {
    this.qualite = QUALITES[q];
    this.echelle = 1;
    const o = this.soleil.shadow;
    o.mapSize.setScalar(this.qualite.ombre);
    o.map?.dispose();
    o.map = null;
    for (const t of this.tuiles.values()) { this.scene.remove(t); t.dispose(); }
    this.tuiles.clear();
    this.dernierPeuplement = -1e9;
    this.foule.nombre = this.qualite.gens;
    this.plage.nombre = this.qualite.plage;
    this.renderer.toneMapping = this.qualite.cinema ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    if (this.qualite.cinema) this.rendu.regler(this.qualite.cinema);
    this.redimensionner();
    this.generer(Infinity);
  }

  redimensionner() {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.qualite.ratio) * this.echelle);
    this.renderer.setSize(innerWidth, innerHeight, false);
    if (this.qualite.cinema) this.rendu.taille(innerWidth, innerHeight);
    this.cibleMiroir?.dispose();
    const r = this.renderer.getPixelRatio() * this.qualite.miroir;
    this.cibleMiroir = new THREE.WebGLRenderTarget(Math.round(innerWidth * r), Math.round(innerHeight * r), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    miroir.value = this.cibleMiroir.texture;
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  reglerCiel(heure, meteo) {
    const h = HEURES[heure], m = METEOS[meteo], rad = THREE.MathUtils.degToRad;
    this.dirSoleil = new THREE.Vector3().setFromSphericalCoords(1, rad(90 - h.elev), rad(h.azim));
    const c = this.ciel.material.uniforms;
    c.sunPosition.value.copy(this.dirSoleil);
    c.cloudCoverage.value = m.nuages;
    c.cloudDensity.value = m.pluie ? 0.8 : 0.45;
    this.heure = heure; this.meteo = meteo;
    this.voute.visible = !!h.voute; this.ciel.visible = !h.voute;
    if (h.voute) this.voute.regler(h.voute, this.dirSoleil, m.nuages);
    const brume = this.scene.fog.color.set(h.brume);
    if (meteo !== 'clair') brume.lerp(new THREE.Color(m.pluie ? 0x8d989f : 0xc6ccd0).multiplyScalar(heure === 'nuit' ? 0.12 : heure === 'soir' ? 0.6 : 1), 0.6);
    this.scene.fog.density = m.densite;
    this.soleil.color.set(h.soleil);
    this.soleil.intensity = h.force * m.soleil;
    this.renderer.toneMappingExposure = h.expo;
    this.pluie.visible = this.impacts.visible = !!m.pluie;
    this.pluieU.uLum.value = h.nuit > 0.5 ? 0.35 : 1;
    this.expo = h.expo; this.prochainEclair = 6 + 8 * Math.random();
    mouille.value = m.flaques ?? 0;
    nuit.value = Math.max(h.nuit, m.pluie * 0.4);
    jour.value = h.nuit > 0.5 ? (h.nuit === 1 ? 0.02 : 0.16) : 0.5 * (m.pluie ? 0.5 : 1);
    this.rendu.soleil(this.dirSoleil, this.soleil.color, h.air * m.soleil, meteo !== 'clair' && meteo !== 'apres' ? 0 : h.rayons);
    for (const b of this.blocs.values()) b.groupe.traverse((o) => { if (o.userData.enseigne) o.material.color.setScalar(0.8 + 2.4 * nuit.value); });

    for (const l of this.lampes) l.visible = h.nuit > 0.5;
    this.dernierPeuplement = -1e9;
    this.generer(Infinity);
    this.eclairer(h.ambiance * (m.pluie ? 0.75 : 1));
  }

  /** Photographie la scène à 360° : vitres, eau, vélos et peau reflètent vraiment le décor et le ciel. */
  eclairer(intensite) {
    this.ambiance = intensite;
    const s = this.scene, ciel = this.voute.visible ? this.voute : this.ciel, c = ciel.material.uniforms, r = this.renderer, cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const placer = (e, k) => {
      const ancien = this.env;
      this.env = e; s.environment = e.texture; s.environmentIntensity = intensite;
      this.mat.vitrage.envMap = e.texture; this.mat.vitrage.envMapIntensity = k;
      this.mer.material.envMap = e.texture; this.mer.material.envMapIntensity = Math.min(1, intensite * 2.6);
      ancien?.dispose();
    };
    c.showSunDisc.value = 0; // le disque solaire est déjà représenté par la lumière directe
    this.placerCamera(0);
    const vue = new THREE.Scene();
    vue.add(ciel);
    placer(this.pmrem.fromScene(vue, 0, 1, 12000), 0.6);
    s.add(ciel);
    const oeil = new THREE.CubeCamera(1, 12000, cube), caches = [this.pluie, this.impacts, ...this.vivants()], etat = caches.map((o) => o.visible), ton = r.toneMapping, flaques = mouille.value;
    caches.forEach((o) => { o.visible = false; });
    r.toneMapping = THREE.NoToneMapping; mouille.value = 0;
    oeil.position.set(chemin(this.u + 20) + (nuit.value > 0.5 ? 9 : -6), NIVEAU + 5, -this.u - 20);
    s.add(oeil); oeil.update(r, s); s.remove(oeil);
    mouille.value = flaques; r.toneMapping = ton;
    caches.forEach((o, i) => { o.visible = etat[i]; });
    placer(this.pmrem.fromCubemap(cube.texture), 0.75);
    cube.dispose();
    c.showSunDisc.value = 1;
  }

  vivants() { return [...this.foule.gens, ...this.foule.rivage].map((p) => p.groupe).concat(this.plage.groupes.map((a) => a.g), this.plage.bateau, this.plage.paddle, this.route.toutes().map((v) => v.g), this.evenements.objets()); }

  // ————— Génération au fil de la course —————

  creerBloc(k) {
    const u0 = k * BLOC, L = 20, cols = [];
    for (let d = -160; d <= 110;) {
      cols.push(d);
      d += d < -60 ? 25 : d < -20 ? 8 : d < -14 ? 3 : d < 14 ? 0.7 : d < 70 ? 2 : 10;
    }
    const W = cols.length, pos = [], nor = [], uv = [], sol = [], idx = [];
    for (let j = 0; j <= L; j++) {
      const u = u0 + (j / L) * BLOC, cx = chemin(u);
      for (const d of cols) {
        const x = cx + d, e = 0.5, nx = -(hauteur(x + e, u) - hauteur(x - e, u)) / (2 * e), nz = (hauteur(x, u + e) - hauteur(x, u - e)) / (2 * e);
        const plat = Math.abs(d) < DEMI + 1.2, l = plat ? 1 : Math.hypot(nx, 1, nz);
        pos.push(x, hauteur(x, u), -(u - u0));
        nor.push(plat ? 0 : nx / l, plat ? 1 : 1 / l, plat ? 0 : nz / l);
        uv.push(d / 20, (u - u0) / 20);
        sol.push(d, u - u0, ((u0 % 2160) + 2160) % 2160);
      }
    }
    for (let j = 0; j < L; j++) for (let i = 0; i < W - 1; i++) {
      const a = j * W + i, b = a + W;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const groupe = new THREE.Group();
    const maille = (p, n, t, i, mat, s) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      if (n) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
      if (s) g.setAttribute('aSol', new THREE.Float32BufferAttribute(s, 3));
      if (i) g.setIndex(i);
      if (!n) g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, mat);
      mesh.receiveShadow = true;
      groupe.add(mesh);
      return mesh;
    };
    maille(pos, nor, uv, idx, this.matSol, sol);

    // Muret de la digue côté mer, bordure basse côté jardin : un profil extrudé le long du chemin.
    const bp = [], bt = [], y = NIVEAU;
    for (const profil of [
      [[3.72, y - 0.1], [3.72, y + 0.4], [3.64, y + 0.4], [3.64, y + 0.5], [4.2, y + 0.5], [4.2, y + 0.4], [4.12, y + 0.4], [4.12, y - 1]],
      [[-3.86, y - 0.1], [-3.86, y + 0.13], [-3.62, y + 0.13], [-3.62, y - 0.1]],
    ]) for (let j = 0; j < L; j++) for (let i = 0; i < profil.length - 1; i++) {
      const pt = ([d, h], jj) => { const u = u0 + (jj / L) * BLOC; bp.push(chemin(u) + d, h, -(u - u0)); bt.push((d + h) * 0.5, (u - u0) * 0.5); };
      const [A, B] = [profil[i], profil[i + 1]];
      pt(A, j); pt(A, j + 1); pt(B, j); pt(B, j); pt(A, j + 1); pt(B, j + 1);
    }
    maille(bp, null, bt, null, this.matBord).castShadow = true;
    groupe.position.z = -u0;
    this.scene.add(groupe);
    const bloc = { groupe, sol: groupe.children[0] };
    this.blocs.set(k, bloc);
    bloc.objets = this.semer(k);
  }

  /** Place immeubles, palmiers et mobilier ; toujours les mêmes pour un bloc donné. */
  semer(k) {
    const out = [], u0 = k * BLOC, Y = new THREE.Vector3(0, 1, 0);
    const ajouter = (nom, d, u, { r = 0, s = 1, y, couleur } = {}) => {
      const x = chemin(u) + d;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y ?? hauteur(x, u), -u), new THREE.Quaternion().setFromAxisAngle(Y, r - Math.atan(cheminPente(u))), new THREE.Vector3(s, s, s));
      out.push({ nom, x, z: -u, m, couleur });
    };
    const versMer = Math.PI / 2;
    // Régulièrement espacés : f(indice, position), pour les indices dont la position tombe dans ce bloc.
    const tous = (pas, f) => { for (let i = Math.ceil(u0 / pas); i * pas < u0 + BLOC; i++) f(i, i * pas); };

    // Parcelles de largeurs inégales ; un immeuble unique sur chacune.
    const limite = (i) => i * 27 + 9 * (hash(i, 40) - 0.5);
    const centre = (i) => (i + 0.5) * LOT, passage = 5.6; // une rue transversale remplace un immeuble ; ses voisins vont jusqu'au trottoir
    for (let i = Math.floor(u0 / LOT) - 1; i * LOT < u0 + BLOC + 20; i++) {
      if (estRue(i)) continue;
      const a = estRue(i - 1) ? centre(i - 1) + passage : limite(i), fin = estRue(i + 1) ? centre(i + 1) - passage : limite(i + 1) - 1.6 - 3 * hash(i, 41), l = fin - a, u = a + l / 2;
      if (u >= u0 && u < u0 + BLOC) this.chantier.push({ k, u, d: -17.6 - 2.6 * hash(i, 43), creer: () => immeuble(i, l) });
    }
    // Rues transversales : immeuble au fond, palmiers et lampadaires sur les trottoirs.
    const croix = [];
    for (let n = Math.floor((u0 - 200) / (LOT * CYCLE)) - 1; rueA(n) < u0 + 200; n++) for (const c of [rueA(n), rueB(n)]) croix.push(c);
    const loinCroix = (u) => Math.min(...croix.map((c) => Math.abs(u - c)));
    for (const c of croix) if (c >= u0 && c < u0 + BLOC) {
      const biais = (d) => c + cheminPente(c) * (-17 - d);
      this.chantier.push({ k, u: biais(-59), d: -59, creer: () => immeuble(Math.round(c / LOT) * 5 + 3, 36) });
      for (const d of [-18.5, -27, -35.5]) for (const s of [-1, 1]) ajouter('palm3', d, biais(d) + s * 4.4, { r: d * s, s: 0.72 });
      for (const s of [-1, 1]) ajouter('lampe', -14.2, c + s * 4.2);
    }
    for (let n = Math.floor((u0 - 60) / (LOT * CYCLE)) - 1; rueA(n) < u0 + BLOC; n++) places(n).forEach((u, i) => {
      if (u < u0 || u >= u0 + BLOC || !occupee(n, i)) return;
      const t = Object.keys(TYPES)[Math.floor(hash(i, n, 6) * 4)], q = Math.floor(hash(i, n, 7) * COULEURS.length), sens = ((n % 2) + 2) % 2 ? 0 : Math.PI;
      ajouter(`auto_${t}`, GAUCHE + 1.12, u, { r: sens + 0.03 * (hash(i, n, 8) - 0.5), y: NIVEAU + 0.045, couleur: new THREE.Color(COULEURS[q]) });
    });
    tous(43, (i, u) => { if (hash(i, 50) < 0.85 && loinCroix(u + 14 * hash(i, 52)) > 36) this.chantier.push({ k, u: u + 14 * hash(i, 52), d: -62 - 45 * hash(i, 51), loin: true, creer: () => tour(i) }); });

    tous(8.5, (i, u) => ajouter(`palm${Math.floor(hash(i, 1) * 3)}`, -5.6 - 1.1 * hash(i, 2), u + 2 * hash(i, 3), { r: hash(i, 4) * 6.28, s: 0.85 + 0.3 * hash(i, 5) }));
    tous(11, (i, u) => { if (hash(i, 6) < 0.8 && ecartRoute(u) > 1.5) ajouter('palm3', -11.8, u, { r: hash(i, 7) * 6.28, s: 0.9 + 0.2 * hash(i, 8) }); });
    tous(17, (i, u) => {
      const n = Math.floor(hash(i, 9) * 3.4); // petits bouquets de cocotiers dans les dunes
      for (let q = 0; q < n; q++) ajouter(`palm${(q + i + 300000) % 3}`, 6.6 + 4 * hash(i, 10 + q), u + 7 * hash(i, 14 + q), { r: hash(i, 18 + q) * 6.28, s: 0.7 + 0.45 * hash(i, 22 + q) });
    });
    tous(4, (i, u) => { if (((i % 8) + 8) % 8 < 6 && loinCroix(u) > 6.4) ajouter('haie', -12.9, u); });
    tous(2.6, (i, u) => { if (bruit(u / 13, 4) + 0.5 * hash(i, 26) > 0.42) ajouter('raisinier', 5.6 + 1.8 * hash(i, 27), u, { r: hash(i, 28) * 6.28, s: 0.35 + 0.4 * hash(i, 29) }); });
    tous(24, (i, u) => { ajouter('lampe', -4.2, u); if (i % 2) ajouter('banc', -4.6, u + 9, { r: versMer }); if (i % 4 === 0) ajouter('corbeille', -4.4, u + 11); });
    // Clairières pour les jeux et la danse (voir plage.js).
    const libre = (u, marge = 7) => { const c = centreScene(Math.round((u - 20) / PAS_SCENE)); return Math.abs(u - c.u) > marge; };
    tous(174, (i, u) => ajouter(`sauv${((i % 3) + 3) % 3}`, 23, u + 49, { r: versMer }));
    tous(5.2, (i, u) => {
      if (!libre(u)) return;
      for (let q = 0; q < 3; q++) if (hash(i, 90 + q) < 0.3) ajouter(['bronze0', 'bronze1', 'assis0', 'assis1'][Math.floor(hash(i, 93 + q) * 4)], [11.6, 16.6, 21.7][q] + 0.7 * hash(i, 96 + q), u + 2.6 + hash(i, 99 + q), { r: versMer + 0.7 * (hash(i, 102 + q) - 0.5) });
      if (bruit(u / 38, 8) < 0.05) return;
      const t = ((Math.floor(u / 90) % 3) + 3) % 3;
      for (let q = 0; q < 3; q++) if (hash(i, 60 + q) < 0.62) ajouter(`para${t}`, 14 + q * 5 + hash(i, 64), u + hash(i, 66 + q), { r: versMer + 0.3 * (hash(i, 70 + q) - 0.5) });
    });
    tous(15, (i, u) => { if (hash(i, 110) < 0.6) ajouter('nageur', 40 + 8 * hash(i, 111), u + 9 * hash(i, 112), { r: hash(i, 113) * 6.28, y: 0.12 }); if (hash(i, 114) < 0.35 && libre(u)) { ajouter('debout', 28.5, u, { r: 0.3 }); } });
    if (hash(k, 80) < 0.3) ajouter('voilier', 260 + 900 * hash(k, 81), u0, { r: hash(k, 82) * 6.28, y: -0.4, s: 0.8 + 0.6 * hash(k, 83) });
    return out;
  }

  /** Construit le prochain immeuble en attente (un par image, pour rester fluide). */
  batir() {
    const { k, u, d, loin, creer } = this.chantier.shift(), bloc = this.blocs.get(k);
    if (!bloc) return;
    const { pieces, enseigne } = creer(), g = new THREE.Group();
    for (const [nom, geo] of Object.entries(pieces)) {
      if (nom === 'neon') geo.setAttribute('aLum', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count).fill(1.6), 1));
      const m = new THREE.Mesh(geo, this.mat[nom]);
      m.castShadow = nom === 'facade' && !loin; m.receiveShadow = !loin;
      g.add(m);
    }
    if (enseigne) {
      const mat = new THREE.MeshBasicMaterial({ map: enseigne.texture, transparent: true, depthWrite: false });
      mat.color.setScalar(0.8 + 2.4 * nuit.value);
      for (const e of enseigne.plans) { const m = new THREE.Mesh(new THREE.PlaneGeometry(e.w, e.h), mat); m.position.set(e.x, e.y, e.z); m.rotation.y = e.r; m.userData.enseigne = true; g.add(m); }
    }
    g.position.set(chemin(u) + d, NIVEAU + (loin ? -1 : 0.02), -(u - k * BLOC));
    g.rotation.y = Math.PI / 2 - Math.atan(cheminPente(u));
    bloc.groupe.add(g);
  }

  creerTuile(k) {
    const N = Math.round(3600 * this.qualite.herbe), im = new THREE.InstancedMesh(this.geoTouffe, this.matTouffe, N);
    const e = im.instanceMatrix.array, c = new Float32Array(N * 3);
    let n = 0;
    for (let i = 0; i < N; i++) {
      const u = (k + hash(i, k, 1)) * TUILE, r = hash(k, i, 2), jardin = i % 5 > 0;
      const d = jardin ? -3.95 - 9 * r ** 1.3 : 4.5 + 7 * r, x = chemin(u) + d, t = hash(i, k, 5);
      if (!jardin && bruit(x / 2.2, u / 2.2) < -0.1 + (d - 8) * 0.12) continue;
      if (jardin && d < -6.4 && ecartRoute(u) < 0.6) continue;
      const s = jardin ? 0.05 + 0.035 * hash(i, k, 3) : 0.16 + 0.24 * hash(i, k, 3), a = hash(i, k, 4) * 6.283, l = jardin ? s * 1.7 : s;
      const cs = Math.cos(a) * l, sn = Math.sin(a) * l;
      e.set([cs, 0, -sn, 0, 0, s, 0, 0, sn, 0, cs, 0, x, hauteur(x, u) - 0.015, -(u - k * TUILE), 1], n * 16);
      c.set(jardin ? [0.3 + 0.12 * t, 0.56 + 0.16 * t, 0.12 + 0.06 * t] : [0.62 + 0.3 * t, 0.66 + 0.16 * t, 0.32 + 0.12 * t], n * 3);
      n++;
    }
    im.count = n;
    im.instanceColor = new THREE.InstancedBufferAttribute(c, 3);
    im.position.z = -k * TUILE;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    this.scene.add(im);
    this.tuiles.set(k, im);
  }

  generer(budget = 1) {
    this.route.generer(this.u);
    const kb = Math.floor(this.u / BLOC), kt = Math.floor(this.u / TUILE);
    let reste = budget;
    for (let k = kb - 1; k <= kb + BLOCS_DEVANT && reste > 0; k++) if (!this.blocs.has(k)) { this.creerBloc(k); reste--; }
    while (this.chantier.length && reste > 0) { this.batir(); reste--; }
    for (const [k, b] of this.blocs) if (k < kb - 1) {
      this.scene.remove(b.groupe);
      b.groupe.traverse((m) => { m.geometry?.dispose(); if (m.userData.enseigne) { m.material.map.dispose(); m.material.dispose(); } });
      this.blocs.delete(k);
    }
    for (let k = kt - 1; k <= kt + 6 && reste > 0; k++) if (!this.tuiles.has(k)) { this.creerTuile(k); reste--; }
    for (const [k, t] of this.tuiles) if (k < kt - 1) { this.scene.remove(t); t.dispose(); this.tuiles.delete(k); }
    if (Math.abs(this.u - this.dernierPeuplement) > 4) this.peupler();
  }

  /** Affiche les objets à portée ; les palmiers passent à une version allégée au loin. */
  peupler() {
    this.dernierPeuplement = this.u;
    const cx = chemin(this.u), cz = -this.u, n = {}, desert = this.pluie.visible || this.heure === 'nuit';
    for (const k of [...this.blocs.keys()].sort((a, b) => a - b)) for (const o of this.blocs.get(k).objets) {
      const dist = Math.hypot(o.x - cx, o.z - cz);
      let nom = o.nom;
      if (desert && VACANCIERS.test(nom)) continue;
      if (nom.startsWith('palm') && dist > this.qualite.fin) nom = nom.replace('palm', 'palmLoin');
      const e = this.modeles[nom], i = n[nom] ?? 0;
      if ((e.portee && dist > e.portee) || i >= e.max) continue;
      for (const im of e.pieces) { im.setMatrixAt(i, o.m); if (o.couleur && im.instanceColor) { im.setColorAt(i, o.couleur); im.instanceColor.needsUpdate = true; } }
      n[nom] = i + 1;
    }
    for (const [nom, e] of Object.entries(this.modeles)) for (const im of e.pieces) { im.count = n[nom] ?? 0; im.instanceMatrix.needsUpdate = true; }
  }

  /** Avance de v (m/s) pendant dt et dessine une image. Retourne true quand un pied touche le sol. */
  image(dt, v, cadence, actif) {
    temps.value += dt;
    this.u += (v * dt) / Math.hypot(1, cheminPente(this.u));
    this.generer(1);

    // Cadence estimée d'après la vitesse si le capteur ne la donne pas (pas par seconde).
    const pas = v < 0.15 ? 0 : cadence ? cadence / 60 : v < 2 ? 1.05 + 0.52 * v : 2.45 + 0.1 * v;
    const avant = Math.floor(this.foulee);
    this.foulee += pas * dt;
    const amp = this.confort ? 0 : Math.min(1, v) * (v < 2 ? 0.018 : 0.034);
    const pluie = this.pluie.visible;
    this.foule.avancer(dt, this.u, v, pluie);
    this.plage.avancer(dt, this.u, { nuit: nuit.value, desert: pluie });
    if (pluie) this.orage(dt);
    this.route.avancer(dt, this.u, nuit.value, this.confort);
    this.evenements.avancer(dt, actif);
    this.placerCamera(amp);
    this.sonoriser(dt);
    this.dessiner(dt);
    return Math.floor(this.foulee) !== avant;
  }

  /** Fait entendre un son à un endroit du décor : distance, côté et effet Doppler. id vide = son bref. */
  entendre(id, nom, pos, { volume = 1, proche = 10, coupure = 9000, vitesse = 1, retard = 0 } = {}) {
    if (!this.son?.ctx) return;
    const e = this.camera.matrixWorld.elements, dx = pos.x - this.camera.position.x, dy = pos.y - this.camera.position.y, dz = pos.z - this.camera.position.z, dist = Math.hypot(dx, dy, dz);
    const o = { volume: volume / (1 + (dist / proche) ** 2), cote: 0.85 * (dx * e[0] + dy * e[1] + dz * e[2]) / (dist + 3), coupure: Math.max(350, coupure / (1 + dist / (proche * 4))), vitesse };
    if (!id) return this.son.jouer(nom, { ...o, retard });
    const avant = this.distances[id], v = avant && temps.value - avant.t < 0.3 ? (avant.v ?? 0) * 0.85 + 0.15 * ((dist - avant.d) / Math.max(0.005, temps.value - avant.t)) : 0;
    this.distances[id] = { d: dist, t: temps.value, v };
    this.son.suivre(id, nom, { ...o, vitesse: vitesse * (343 / (343 + Math.max(-60, Math.min(60, v)))) });
  }

  /** Voitures qui passent, musique des cantinas et radio de la plage. */
  sonoriser(dt) {
    if (!this.son?.ctx || !dt) return;
    this.route.voitures.concat(this.route.police).forEach((v, i) => {
      if (!v.t) return;
      this.entendre(`auto${i}`, 'roulage', v.g.position, { volume: 0.16 + 0.05 * v.v, proche: 7, vitesse: 0.75 + v.v * 0.035 });
      if (v === this.route.police) this.entendre('sirene', 'sirene', v.g.position, { volume: 0.32, proche: 16, coupure: 3500 });
      if (v.musique) this.entendre('radio', 'cantina', v.g.position, { volume: 0.5, proche: 9, coupure: 6000 });
    });
    const i0 = Math.floor(this.u / LOT), pos = new THREE.Vector3(), nuitee = nuit.value > 0.5 ? 1 : 0.6;
    for (let i = i0 - 2; i <= i0 + 3; i++) if (estCantina(i) && !estRue(i)) { const u = (i + 0.5) * LOT; this.entendre(`cantina${i}`, 'cantina', pos.set(chemin(u) - 17, NIVEAU + 2, -u), { volume: 0.55 * nuitee, proche: 13, coupure: 4200 }); }
    for (const a of this.plage.groupes) if (a.g.visible && a.type === 'danse') this.entendre(`sono${a.i}`, 'cantina', pos.copy(a.g.position), { volume: 0.42, proche: 11, coupure: 3600 });
  }

  /** Éclairs doux et espacés ; le tonnerre suit avec un retard, selon la distance. Aucun flash en mode « caméra stable ». */
  orage(dt) {
    this.prochainEclair -= dt;
    if (this.prochainEclair < 0) {
      this.prochainEclair = 14 + 22 * Math.random();
      this.eclairT = 0;
      this.onEclair(0.8 + 3.5 * Math.random());
    }
    this.eclairT = (this.eclairT ?? 9) + dt;
    const f = this.confort ? 0 : Math.max(0, 1 - this.eclairT / 0.7) * Math.min(1, this.eclairT / 0.06);
    this.voute.u.uEclair.value = f;
    this.scene.environmentIntensity = this.ambiance * (1 + 1.3 * f);
    this.renderer.toneMappingExposure = this.expo * (1 + 0.35 * f);
  }

  /** Place l'œil du coureur et tout ce qui le suit (soleil, ciel, mer, mouettes). */
  placerCamera(amp) {
    const u = this.u, x = chemin(u), cam = this.camera, ph = this.foulee * Math.PI, t = temps.value;
    cam.position.set(x + 1.1 + Math.cos(ph) * amp * 0.6, NIVEAU + 1.66 + Math.abs(Math.sin(ph)) * amp, -u);
    cam.lookAt(chemin(u + 20) + 2.4, NIVEAU + 1.75, -u - 20);
    cam.rotateOnWorldAxis(cam.up, this.regard.x);
    cam.rotateX(this.regard.y);

    // Position arrondie : évite que les bords d'ombre fourmillent en avançant.
    const cible = this.soleil.target.position.set(Math.round(chemin(u + 34)), 3, -Math.round(u + 34));
    this.soleil.position.copy(cible).addScaledVector(this.dirSoleil, 200);
    this.ciel.position.set(cam.position.x, 0, cam.position.z);
    this.voute.position.copy(cam.position);
    this.voute.u.uT.value = t;
    this.mer.position.set(cam.position.x, 0.12 + 0.03 * Math.sin(t * 0.5), cam.position.z);
    this.merU.value.set(cam.position.x, cam.position.z);
    this.impactsU.uU.value = u;
    this.pluieU.uCam.value.set(cam.position.x % 24, 0, cam.position.z % 24);
    // De vraies lumières sur les trois lampadaires les plus proches ; la troisième sert au feu de camp s'il y en a un.
    const foyer = this.plage.foyer;
    this.lampes.forEach((l, i) => {
      const ul = (Math.ceil((u - 6) / 24) + i) * 24, e = ul - u;
      if (i === 2 && foyer) { l.position.copy(foyer.position).y += 1.1; l.color.set(0xff8038); l.intensity = 26 * (1 + 0.16 * Math.sin(t * 11) + 0.1 * Math.sin(t * 17.3)); return; }
      l.position.set(chemin(ul) - 4.2, NIVEAU + 5, -ul); l.color.set(0xffb468);
      l.intensity = 24 * nuit.value * Math.min(1, (e + 6) / 6) * (i === 2 ? Math.max(0, 1 - (e - 42) / 24) : 1);
    });
    this.ciel.material.uniforms.time.value = t;
    const m = new THREE.Matrix4();
    for (let i = 0; i < this.mouettes.count; i++) {
      const R = 9 + 5 * hash(i, 1), a = t * (0.22 + 0.12 * hash(i, 2)) + i * 2.3, cx = x + 26 + 26 * hash(i, 3), cz = -u - 30 - 60 * hash(i, 4);
      m.makeRotationY(-a).setPosition(cx + Math.cos(a) * R, 9 + 9 * hash(i, 5) + Math.sin(t * 0.4 + i), cz + Math.sin(a) * R);
      this.mouettes.setMatrixAt(i, m);
    }
    this.mouettes.instanceMatrix.needsUpdate = true;
  }

  dessiner(dt) {
    if (mouille.value > 0) this.refleter();
    if (this.qualite.cinema) this.rendu.dessiner(dt); else this.renderer.render(this.scene, this.camera);
  }

  /** Rend la scène vue depuis sous le sol, pour les reflets de la promenade mouillée. */
  refleter() {
    const cam = this.camera, m = this.oeilMiroir ??= new THREE.PerspectiveCamera(), sous = (v) => v.setY(2 * NIVEAU - v.y);
    cam.updateMatrixWorld();
    const pos = cam.getWorldPosition(new THREE.Vector3()), vers = cam.getWorldDirection(new THREE.Vector3()).add(pos), haut = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    haut.y *= -1; haut.negate(); // image retournée puis redressée par la matrice de projection
    m.up.copy(haut); m.position.copy(sous(pos)); m.lookAt(sous(vers)); m.updateMatrixWorld();
    m.projectionMatrix.copy(cam.projectionMatrix);
    miroirM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    // Plan de coupe oblique : rien de ce qui est sous le sol n'apparaît dans le reflet.
    const plan = new THREE.Plane(new THREE.Vector3(0, 1, 0), -NIVEAU - 0.01).applyMatrix4(m.matrixWorldInverse), P = m.projectionMatrix.elements, c = new THREE.Vector4(plan.normal.x, plan.normal.y, plan.normal.z, plan.constant);
    const q = new THREE.Vector4((Math.sign(c.x) + P[8]) / P[0], (Math.sign(c.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]);
    c.multiplyScalar(2 / c.dot(q));
    P[2] = c.x; P[6] = c.y; P[10] = c.z + 1; P[14] = c.w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    const caches = [this.mer, this.pluie, this.impacts, this.plage.bateau, this.plage.paddle, ...this.plage.groupes.map((a) => a.g), ...this.foule.rivage.map((p) => p.groupe), ...[...this.tuiles.values()], ...[...this.blocs.values()].map((b) => b.sol)], etat = caches.map((o) => o.visible), r = this.renderer, ton = r.toneMapping;
    caches.forEach((o) => { o.visible = false; });
    r.toneMapping = THREE.NoToneMapping; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.cibleMiroir); r.clear(); r.render(this.scene, m); r.setRenderTarget(null);
    r.shadowMap.autoUpdate = true; r.toneMapping = ton;
    caches.forEach((o, i) => { o.visible = etat[i]; });
  }
}
