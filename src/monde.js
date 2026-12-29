import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { chemin, cheminPente, hauteur, hash, bruit, CHEMIN_GLSL, DEMI, RIVAGE, NIVEAU } from './relief.js';
import * as M from './modeles.js';
import { paves, sable, ecume } from './textures.js';
import grassJpg from '../assets/grass.jpg';
import dirtJpg from '../assets/dirt_color.jpg';
import waterJpg from '../assets/waternormals.jpg';
import grassGlb from '../assets/grass.glb';

const BLOC = 40;           // longueur d'un bloc de décor (m)
const BLOCS_DEVANT = 26;
const TUILE = 10;          // longueur d'une tuile d'herbe (m)

export const HEURES = {
  aube: { nom: 'Lever du soleil', elev: 5, azim: 122, soleil: 0xffa566, force: 4, brume: 0xe2b79c, ambiance: 0.95, expo: 0.7, nuit: 0.35 },
  matin: { nom: 'Matin', elev: 26, azim: 108, soleil: 0xffe6c4, force: 5.2, brume: 0xbfd3e0, ambiance: 0.17, expo: 0.66, nuit: 0 },
  midi: { nom: 'Journée', elev: 52, azim: 62, soleil: 0xfff5e6, force: 5.2, brume: 0xb3cde2, ambiance: 0.105, expo: 0.66, nuit: 0 },
  soir: { nom: 'Tombée du soir', elev: 2.2, azim: 232, soleil: 0xff8a5a, force: 0.9, brume: 0xa88f9f, ambiance: 1.5, expo: 0.98, nuit: 1 },
};
export const METEOS = {
  clair: { nom: 'Clair', densite: 0.00085, nuages: 0.36, soleil: 1, pluie: 0 },
  brume: { nom: 'Brume', densite: 0.007, nuages: 0.6, soleil: 0.5, pluie: 0 },
  pluie: { nom: 'Pluie', densite: 0.0035, nuages: 1, soleil: 0.15, pluie: 1 },
};
const QUALITES = {
  basse: { ombre: 1024, ratio: 1, herbe: 0.4, fin: 35 },
  moyenne: { ombre: 2048, ratio: 1.25, herbe: 0.8, fin: 60 },
  haute: { ombre: 4096, ratio: 2, herbe: 1.2, fin: 100 },
};

const temps = { value: 0 }, nuit = { value: 0 }, mouille = { value: 0 };

async function image(url, srgb) {
  const t = await new THREE.TextureLoader().loadAsync(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Ajoute du vent (et un fondu de taille au loin) à un matériau instancié. */
function auVent(mat, force, { fondu = false, puissance = 1 } = {}) {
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
    // Feuillage éclairé de la même façon des deux côtés.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>',
      mat.side === THREE.DoubleSide ? 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;' : '#include <normal_fragment_begin>');
  };
  mat.customProgramCacheKey = () => `vent${force}${fondu}${puissance}${mat.side}`;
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
    this.blocs = new Map();
    this.tuiles = new Map();
    this.u = 0;
    this.foulee = 0;
    this.dernierPeuplement = -1e9;
    this.qualite = QUALITES.moyenne;
    this.confort = false;
    addEventListener('resize', () => this.redimensionner());
  }

  async charger(progres = () => {}) {
    const [herbe, terre, eau, touffe] = await Promise.all([image(grassJpg, true), image(dirtJpg, true), image(waterJpg), new GLTFLoader().loadAsync(grassGlb)]);
    const pause = () => new Promise((r) => setTimeout(r));
    progres(0.15); await pause();
    const tPaves = paves(); progres(0.3); await pause();
    const tSable = sable(); progres(0.45); await pause();
    this.creerMateriaux(terre);
    this.creerSol(herbe, terre, tPaves, tSable);
    this.creerMer(eau, ecume());
    this.creerCiel();
    this.creerPluie();
    this.creerMouettes();
    this.creerTouffe(touffe);
    progres(0.6); await pause();
    await this.creerModeles(async (p) => { progres(0.6 + 0.4 * p); await pause(); });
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
            : m === this.mat.neon ? 'totalEmissiveRadiance += vColor.rgb * vLum * uNuit;' : '');
      };
    };
    this.mat = {
      mur: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }),
      verre: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0.8 }),
      neon: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }),
      tronc: auVent(new THREE.MeshStandardMaterial({ vertexColors: true, map: null, bumpMap: terre, bumpScale: 2.5, roughness: 0.95 }), 0.0016, { puissance: 2 }),
      palmes: auVent(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), 0.0016, { puissance: 2 }),
    };
    ['mur', 'verre', 'neon'].forEach((k) => { lumiere(this.mat[k]); this.mat[k].customProgramCacheKey = () => k; });
  }

  creerSol(herbe, terre, pave, sab) {
    const m = this.matSol = new THREE.MeshStandardMaterial({ map: herbe, normalMap: pave.normale, roughness: 0.9 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uTerre: { value: terre }, uPave: { value: pave.couleur }, uSable: { value: sab.couleur }, uSableN: { value: sab.normale }, uMouille: mouille, uT: temps, uNuit: nuit });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aSol; varying vec3 vSol; varying float vHaut, vPas;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSol = aSol; vHaut = position.y; vPas = aSol.y + aSol.z;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vSol; varying float vHaut, vPas; uniform sampler2D uTerre, uPave, uSable, uSableN; uniform float uMouille, uT, uNuit;
          float gPave, gSable, gHumide;`)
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
          float bordP = ${DEMI.toFixed(1)};
          gPave = BANDE(-bordP, bordP + .1); gSable = step(bordP + .1, d);
          diffuseColor.rgb = mix(mix(pelouse, sb, gSable), pv, gPave) * (1. - .42 * uMouille * (1. - gHumide * gSable));`)
        .replace('#include <emissivemap_fragment>', `
          // Halo des lampadaires (un tous les 24 m), sans le coût de vraies lumières.
          vec2 lp = vec2(d + 4.2, mod(vPas + 12., 24.) - 12.);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .66, .34) * uNuit * uNuit * 2.6 / (1. + dot(lp, lp) * .16);`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
          roughnessFactor = mix(roughnessFactor, .28, max(gHumide * gSable * .9, uMouille * gPave * (.6 + .4 * smoothstep(.12, .2, tacheG.r))));`)
        .replace('#include <normal_fragment_maps>', `
          vec3 nP = texture2D(normalMap, vec2(vSol.x, vSol.y) / 3.2).xyz * 2. - 1.;
          vec3 nS = texture2D(uSableN, vec2(vSol.x, vSol.y) / 5.).xyz * 2. - 1.;
          nP.xy *= .8 * (1. - .6 * uMouille); nS.xy *= .85 * (1. - gHumide * .93);
          vec3 nM = mix(vec3(0., 0., 1.), nP, gPave); nM = mix(nM, nS, gSable);
          normal = normalize(tbn * nM);`);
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
    this.scene.add(this.ciel);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
  }

  creerPluie() {
    const N = 2600, p = new Float32Array(N * 6), g = new THREE.BufferGeometry();
    for (let i = 0; i < N; i++) {
      const x = Math.random() * 24, y = Math.random() * 14, z = Math.random() * 24;
      p.set([x, y, z, x, y, z], i * 6);
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('bout', new THREE.BufferAttribute(new Float32Array(N * 2).map((_, i) => i % 2), 1));
    this.pluieU = { uT: temps, uCam: { value: new THREE.Vector3() } };
    this.pluie = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.pluieU,
      vertexShader: `attribute float bout; uniform float uT; uniform vec3 uCam; varying float a;
        void main(){ vec3 b = vec3(24., 14., 24.);
          vec3 p = mod(position - vec3(0., uT * 11., 0.) - uCam, b) - b * .5;
          p.y += bout * .38; a = .3 * (1. - bout) * smoothstep(12., 4., length(p));
          gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.); }`,
      fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(.8, .86, .92, a); }',
    }));
    this.pluie.frustumCulled = false;
    this.scene.add(this.pluie);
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
    const T = { rose: 0xf0b7b0, turquoise: 0x5fb8b4, menthe: 0xbfe0d0, jaune: 0xf4dc9c, corail: 0xe8836b, ciel: 0xb5d5e4, lavande: 0xcbbfe0, creme: 0xf4ead6, peche: 0xf5c9a4 };
    // nom: [distance d'affichage, nombre maximal, projette une ombre, modèle]
    const liste = {
      hotel0: [1100, 14, true, () => M.hotel({ mur: T.creme, accent: T.turquoise, style: 0, etages: 3, w: 20, graine: 1 })],
      hotel1: [1100, 14, true, () => M.hotel({ mur: T.rose, accent: T.corail, style: 1, etages: 4, w: 22, graine: 2 })],
      hotel2: [1100, 14, true, () => M.hotel({ mur: T.menthe, accent: 0xf2a0a8, style: 2, etages: 3, w: 23, graine: 3 })],
      hotel3: [1100, 14, true, () => M.hotel({ mur: T.jaune, accent: 0x4d8fb0, style: 0, etages: 5, w: 18, graine: 4 })],
      hotel4: [1100, 14, true, () => M.hotel({ mur: T.ciel, accent: 0xf08a72, style: 1, etages: 3, w: 24, graine: 5 })],
      hotel5: [1100, 14, true, () => M.hotel({ mur: 0xfaf6ee, accent: T.peche, style: 2, etages: 5, w: 22, graine: 6 })],
      hotel6: [1100, 14, true, () => M.hotel({ mur: T.lavande, accent: 0x7a6bb5, style: 0, etages: 4, w: 21, graine: 7 })],
      tour0: [1300, 16, false, () => M.tour({ graine: 11, etages: 24 })],
      tour1: [1300, 16, false, () => M.tour({ graine: 12, etages: 33, w: 26, p: 22, courbe: 0.9, mur: 0xf7f5f0 })],
      tour2: [1300, 16, false, () => M.tour({ graine: 13, etages: 16, w: 38, mur: 0xe9ddca })],
      raisinier: [140, 160, true, () => M.massif({ taille: [2.4, 1.5, 2.2], nb: 900, feuille: 0.13, teinte: 0.25, graine: 1 })],
      haie: [140, 130, true, () => M.massif({ taille: [0.9, 1.05, 3.9], cube: true, nb: 1900, feuille: 0.065, teinte: 0.29, graine: 2 })],
      sauv0: [700, 8, true, () => M.sauveteurs({ mur: 0xffd23f, accent: 0xf2668b, toit: 0x3bb7b0 })],
      sauv1: [700, 8, true, () => M.sauveteurs({ mur: 0x69c3e0, accent: 0xf47c3c, toit: 0xf5e663 })],
      sauv2: [700, 8, true, () => M.sauveteurs({ mur: 0xf59ab5, accent: 0x36a18b, toit: 0xf4f1e6 })],
      para0: [320, 90, true, () => M.parasol({ c1: 0x2f7fb8, c2: 0xffffff })],
      para1: [320, 90, true, () => M.parasol({ c1: 0xf0b429, c2: 0xffffff })],
      para2: [320, 90, true, () => M.parasol({ c1: 0xe4604e, c2: 0xffffff })],
      lampe: [420, 40, true, M.lampadaire], banc: [160, 20, true, M.banc], corbeille: [120, 12, true, M.corbeille],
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
      const pieces = Object.entries(creer()).map(([mat, g]) => {
        const im = new THREE.InstancedMesh(g, this.mat[mat], max);
        im.count = 0; im.frustumCulled = false; im.castShadow = ombre; im.receiveShadow = true;
        this.scene.add(im);
        return im;
      });
      this.modeles[nom] = { portee, max, pieces };
      if (i % 4 === 0) await progres((i + 1) / noms.length);
    }
  }

  // ————— Réglages —————

  reglerQualite(q) {
    this.qualite = QUALITES[q];
    const o = this.soleil.shadow;
    o.mapSize.setScalar(this.qualite.ombre);
    o.map?.dispose();
    o.map = null;
    for (const t of this.tuiles.values()) { this.scene.remove(t); t.dispose(); }
    this.tuiles.clear();
    this.dernierPeuplement = -1e9;
    this.redimensionner();
    this.generer(Infinity);
  }

  redimensionner() {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.qualite.ratio));
    this.renderer.setSize(innerWidth, innerHeight, false);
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
    const brume = this.scene.fog.color.set(h.brume);
    if (meteo !== 'clair') brume.lerp(new THREE.Color(m.pluie ? 0x8d989f : 0xc6ccd0), 0.6);
    this.scene.fog.density = m.densite;
    this.soleil.color.set(h.soleil);
    this.soleil.intensity = h.force * m.soleil;
    this.renderer.toneMappingExposure = h.expo;
    this.pluie.visible = !!m.pluie;
    mouille.value = m.pluie;
    nuit.value = Math.max(h.nuit, m.pluie * 0.4);

    const s = new THREE.Scene();
    c.showSunDisc.value = 0; // le disque solaire est déjà représenté par la lumière directe
    s.add(this.ciel);
    this.env?.dispose();
    this.env = this.pmrem.fromScene(s, 0, 1, 12000);
    c.showSunDisc.value = 1;
    this.scene.add(this.ciel);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = h.ambiance * (m.pluie ? 0.75 : 1);
  }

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
        sol.push(d, u - u0, u0 % 24);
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
    this.blocs.set(k, { groupe, objets: this.semer(k) });
  }

  /** Place immeubles, palmiers et mobilier ; toujours les mêmes pour un bloc donné. */
  semer(k) {
    const out = [], u0 = k * BLOC, Y = new THREE.Vector3(0, 1, 0);
    const ajouter = (nom, d, u, { r = 0, s = 1, y } = {}) => {
      const x = chemin(u) + d;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y ?? hauteur(x, u), -u), new THREE.Quaternion().setFromAxisAngle(Y, r - Math.atan(cheminPente(u))), new THREE.Vector3(s, s, s));
      out.push({ nom, x, z: -u, m });
    };
    const versMer = Math.PI / 2;
    // Régulièrement espacés : f(indice, position), pour les indices dont la position tombe dans ce bloc.
    const tous = (pas, f) => { for (let i = Math.ceil(u0 / pas); i * pas < u0 + BLOC; i++) f(i, i * pas); };

    tous(30, (i, u) => {
      if (hash(i, 40) < 0.13) return ajouter(`tour${Math.floor(hash(i, 41) * 3)}`, -30, u, { r: versMer, y: NIVEAU });
      const n = (i * 3 + Math.floor(hash(Math.floor(i / 7), 42) * 7)) % 7; // jamais deux fois le même hôtel côte à côte
      ajouter(`hotel${(n + 7) % 7}`, -17.5 - 2.5 * hash(i, 43), u, { r: versMer, y: NIVEAU + 0.02 });
    });
    tous(47, (i, u) => { if (hash(i, 50) < 0.8) ajouter(`tour${((i % 3) + 3) % 3}`, -68 - 45 * hash(i, 51), u + 14 * hash(i, 52), { r: versMer, y: NIVEAU - 1, s: 0.9 + 0.35 * hash(i, 53) }); });

    tous(8.5, (i, u) => ajouter(`palm${Math.floor(hash(i, 1) * 3)}`, -5.6 - 1.1 * hash(i, 2), u + 2 * hash(i, 3), { r: hash(i, 4) * 6.28, s: 0.85 + 0.3 * hash(i, 5) }));
    tous(11, (i, u) => { if (hash(i, 6) < 0.8) ajouter('palm3', -11.8, u, { r: hash(i, 7) * 6.28, s: 0.9 + 0.2 * hash(i, 8) }); });
    tous(17, (i, u) => {
      const n = Math.floor(hash(i, 9) * 3.4); // petits bouquets de cocotiers dans les dunes
      for (let q = 0; q < n; q++) ajouter(`palm${(q + i + 300000) % 3}`, 6.6 + 4 * hash(i, 10 + q), u + 7 * hash(i, 14 + q), { r: hash(i, 18 + q) * 6.28, s: 0.7 + 0.45 * hash(i, 22 + q) });
    });
    tous(4, (i, u) => { if (((i % 8) + 8) % 8 < 6) ajouter('haie', -12.9, u); });
    tous(2.6, (i, u) => { if (bruit(u / 13, 4) + 0.5 * hash(i, 26) > 0.42) ajouter('raisinier', 5.6 + 1.8 * hash(i, 27), u, { r: hash(i, 28) * 6.28, s: 0.35 + 0.4 * hash(i, 29) }); });
    tous(24, (i, u) => { ajouter('lampe', -4.2, u); if (i % 2) ajouter('banc', -4.6, u + 9, { r: versMer }); if (i % 4 === 0) ajouter('corbeille', -4.4, u + 11); });
    tous(190, (i, u) => ajouter(`sauv${((i % 3) + 3) % 3}`, 23, u + 25, { r: versMer }));
    tous(5.2, (i, u) => {
      if (bruit(u / 38, 8) < 0.05) return;
      const t = ((Math.floor(u / 90) % 3) + 3) % 3;
      for (let q = 0; q < 3; q++) if (hash(i, 60 + q) < 0.62) ajouter(`para${t}`, 14 + q * 5 + hash(i, 64), u + hash(i, 66 + q), { r: versMer + 0.3 * (hash(i, 70 + q) - 0.5) });
    });
    if (hash(k, 80) < 0.3) ajouter('voilier', 260 + 900 * hash(k, 81), u0, { r: hash(k, 82) * 6.28, y: -0.4, s: 0.8 + 0.6 * hash(k, 83) });
    return out;
  }

  creerTuile(k) {
    const N = Math.round(3600 * this.qualite.herbe), im = new THREE.InstancedMesh(this.geoTouffe, this.matTouffe, N);
    const e = im.instanceMatrix.array, c = new Float32Array(N * 3);
    let n = 0;
    for (let i = 0; i < N; i++) {
      const u = (k + hash(i, k, 1)) * TUILE, r = hash(k, i, 2), jardin = i % 5 > 0;
      const d = jardin ? -3.95 - 9 * r ** 1.3 : 4.5 + 7 * r, x = chemin(u) + d, t = hash(i, k, 5);
      if (!jardin && bruit(x / 2.2, u / 2.2) < -0.1 + (d - 8) * 0.12) continue;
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
    const kb = Math.floor(this.u / BLOC), kt = Math.floor(this.u / TUILE);
    let reste = budget;
    for (let k = kb - 1; k <= kb + BLOCS_DEVANT && reste > 0; k++) if (!this.blocs.has(k)) { this.creerBloc(k); reste--; }
    for (const [k, b] of this.blocs) if (k < kb - 1) { this.scene.remove(b.groupe); b.groupe.children.forEach((m) => m.geometry.dispose()); this.blocs.delete(k); }
    for (let k = kt - 1; k <= kt + 6 && reste > 0; k++) if (!this.tuiles.has(k)) { this.creerTuile(k); reste--; }
    for (const [k, t] of this.tuiles) if (k < kt - 1) { this.scene.remove(t); t.dispose(); this.tuiles.delete(k); }
    if (Math.abs(this.u - this.dernierPeuplement) > 4) this.peupler();
  }

  /** Affiche les objets à portée ; les palmiers passent à une version allégée au loin. */
  peupler() {
    this.dernierPeuplement = this.u;
    const cx = chemin(this.u), cz = -this.u, n = {};
    for (const k of [...this.blocs.keys()].sort((a, b) => a - b)) for (const o of this.blocs.get(k).objets) {
      const dist = Math.hypot(o.x - cx, o.z - cz);
      let nom = o.nom;
      if (nom.startsWith('palm') && dist > this.qualite.fin) nom = nom.replace('palm', 'palmLoin');
      const e = this.modeles[nom], i = n[nom] ?? 0;
      if ((e.portee && dist > e.portee) || i >= e.max) continue;
      for (const im of e.pieces) im.setMatrixAt(i, o.m);
      n[nom] = i + 1;
    }
    for (const [nom, e] of Object.entries(this.modeles)) for (const im of e.pieces) { im.count = n[nom] ?? 0; im.instanceMatrix.needsUpdate = true; }
  }

  /** Avance de v (m/s) pendant dt et dessine une image. Retourne true quand un pied touche le sol. */
  image(dt, v, cadence) {
    temps.value += dt;
    this.u += (v * dt) / Math.hypot(1, cheminPente(this.u));
    this.generer(1);

    // Cadence estimée d'après la vitesse si le capteur ne la donne pas (pas par seconde).
    const pas = v < 0.15 ? 0 : cadence ? cadence / 60 : v < 2 ? 1.05 + 0.52 * v : 2.45 + 0.1 * v;
    const avant = Math.floor(this.foulee);
    this.foulee += pas * dt;
    const amp = this.confort ? 0 : Math.min(1, v) * (v < 2 ? 0.018 : 0.034);
    const u = this.u, x = chemin(u), cam = this.camera, ph = this.foulee * Math.PI, t = temps.value;
    cam.position.set(x + 1.1 + Math.cos(ph) * amp * 0.6, NIVEAU + 1.66 + Math.abs(Math.sin(ph)) * amp, -u);
    cam.lookAt(chemin(u + 20) + 2.4, NIVEAU + 1.75, -u - 20);

    // Position arrondie : évite que les bords d'ombre fourmillent en avançant.
    const cible = this.soleil.target.position.set(Math.round(chemin(u + 34)), 3, -Math.round(u + 34));
    this.soleil.position.copy(cible).addScaledVector(this.dirSoleil, 200);
    this.ciel.position.set(cam.position.x, 0, cam.position.z);
    this.mer.position.set(cam.position.x, 0.12 + 0.03 * Math.sin(t * 0.5), cam.position.z);
    this.merU.value.set(cam.position.x, cam.position.z);
    this.pluieU.uCam.value.set(cam.position.x % 24, 0, cam.position.z % 24);
    this.ciel.material.uniforms.time.value = t;
    const m = new THREE.Matrix4();
    for (let i = 0; i < this.mouettes.count; i++) {
      const R = 9 + 5 * hash(i, 1), a = t * (0.22 + 0.12 * hash(i, 2)) + i * 2.3, cx = x + 26 + 26 * hash(i, 3), cz = -u - 30 - 60 * hash(i, 4);
      m.makeRotationY(-a).setPosition(cx + Math.cos(a) * R, 9 + 9 * hash(i, 5) + Math.sin(t * 0.4 + i), cz + Math.sin(a) * R);
      this.mouettes.setMatrixAt(i, m);
    }
    this.mouettes.instanceMatrix.needsUpdate = true;
    this.renderer.render(this.scene, cam);
    return Math.floor(this.foulee) !== avant;
  }
}
