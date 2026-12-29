import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { Tree } from '@dgreenheck/ez-tree';
import { creerRelief, chemin, cheminPente, hash, smooth, bruit, fbm } from './relief.js';
import grassJpg from '../assets/grass.jpg';
import dirtJpg from '../assets/dirt_color.jpg';
import dirtNormalJpg from '../assets/dirt_normal.jpg';
import waterJpg from '../assets/waternormals.jpg';
import grassGlb from '../assets/grass.glb';
import rock1 from '../assets/rock1.glb';
import rock2 from '../assets/rock2.glb';
import rock3 from '../assets/rock3.glb';
import flowerB from '../assets/flower_blue.glb';
import flowerW from '../assets/flower_white.glb';
import flowerY from '../assets/flower_yellow.glb';

const BLOC = 40;          // longueur d'un bloc de terrain (m)
const BLOCS_DEVANT = 14;
const TUILE = 10;         // longueur d'une tuile d'herbe (m)
const LARGEUR_HERBE = 15;

export const HEURES = {
  matin: { nom: 'Matin', elev: 13, azim: 38, soleil: 0xffd9ae, force: 3.4, brume: 0xc3d0d8, ambiance: 0.75, expo: 0.62 },
  midi: { nom: 'Journée', elev: 48, azim: -40, soleil: 0xfff3e0, force: 3.9, brume: 0xb4cbe0, ambiance: 0.8, expo: 0.62 },
  soir: { nom: 'Coucher de soleil', elev: 5, azim: 14, soleil: 0xff9a55, force: 3.2, brume: 0xd9a988, ambiance: 0.7, expo: 0.66 },
};
export const METEOS = {
  clair: { nom: 'Clair', densite: 0.0021, nuages: 0.38, soleil: 1, pluie: 0 },
  brume: { nom: 'Brume', densite: 0.013, nuages: 0.6, soleil: 0.5, pluie: 0 },
  pluie: { nom: 'Pluie', densite: 0.006, nuages: 1, soleil: 0.16, pluie: 1 },
};
const QUALITES = {
  basse: { pres: 16, ombre: 1024, ratio: 1, herbe: 0.4 },
  moyenne: { pres: 26, ombre: 2048, ratio: 1.25, herbe: 0.75 },
  haute: { pres: 40, ombre: 4096, ratio: 2, herbe: 1 },
};
const ARBRES = {
  chene: ['Oak Medium', 0.2], frene: ['Ash Medium', 0.2], tremble: ['Aspen Medium', 0.19],
  pin: ['Pine Medium', 0.25], grandpin: ['Pine Large', 0.27], buisson: ['Bush 2', 0.055],
};

const temps = { value: 0 };
const presU = { value: 26 };

const chargerTexture = async (url, srgb, repete = true) => {
  const t = await new THREE.TextureLoader().loadAsync(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repete) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};

/** Ajoute vent et fondu de distance à un matériau instancié. */
function vegetal(mat, { vent = 0, fondu = '', normales = false } = {}) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uT = temps;
    s.uniforms.uPres = presU;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT; varying float vDist;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 base = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
        vDist = distance(base.xz, cameraPosition.xz);
        float ph = base.x * .31 + base.z * .23;
        ${vent ? `float amp = ${vent.toFixed(4)} * max(position.y, 0.);
        transformed.x += amp * (sin(uT * 1.3 + ph) + .4 * sin(uT * 3.7 + ph * 2. + position.y));
        transformed.z += amp * .6 * cos(uT * 1.1 + ph);` : ''}
        ${fondu === 'taille' ? 'transformed *= 1. - smoothstep(38., 58., vDist);' : ''}
        #endif`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vDist; uniform float uPres;
        float trame(vec2 p){ return fract(52.9829189 * fract(dot(floor(p), vec2(.06711056, .00583715)))); }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${fondu === 'pres' ? 'if (smoothstep(uPres * .8, uPres, vDist) > trame(gl_FragCoord.xy)) discard;' : ''}`);
    if (normales) {
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>',
        'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    }
  };
  mat.customProgramCacheKey = () => `veg${vent}${fondu}${normales}`;
  return mat;
}

/** Terrain en anneau, dont les reliefs lointains suivent le coureur. */
function creerLointain(relief, teinte) {
  const N = 200, M = 26, pos = [], col = [], idx = [];
  const c = new THREE.Color();
  for (let j = 0; j <= M; j++) {
    const t = j / M, r = 480 + 2900 * t * t;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const f = relief.lointain(a);
      let k = 1 - Math.abs(fbm(x / 620 + 7, z / 620));
      k = k * k * 0.75 + (1 - Math.abs(bruit(x / 210, z / 210 + 3))) * 0.2 + bruit(x / 75, z / 75) * 0.05;
      const h = f === 0 ? -60 : k * 470 * f * smooth(0, 0.75, t) * (1 - 0.75 * smooth(0.82, 1, t)) - 25;
      pos.push(x, h, z);
      const neige = relief.id === 'montagne' ? smooth(330, 470, h + bruit(x / 60, z / 60) * 60) : 0;
      c.set(0x2f4128).lerp(teinte.set(0x6d6a66), smooth(150, 330, h)).lerp(teinte.set(0xf4f7fb), neige);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + N + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  // La brume agit moins vite au loin, pour garder les montagnes visibles par temps clair.
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvFogDepth = 180. + vFogDepth * .24;');
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}

export class Monde {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xffffff, 0.002);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 9000);
    this.soleil = new THREE.DirectionalLight(0xffffff, 3);
    this.soleil.castShadow = true;
    const o = this.soleil.shadow;
    Object.assign(o.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
    o.bias = -0.0004; o.normalBias = 0.06;
    this.scene.add(this.soleil, this.soleil.target);
    this.blocs = new Map();
    this.tuiles = new Map();
    this.u = 0;
    this.foulee = 0;
    this.dernierPeuplement = -1e9;
    this.qualite = QUALITES.moyenne;
    this.confort = false;
    this.teinte = new THREE.Color();
    addEventListener('resize', () => this.redimensionner());
  }

  async charger(progres = () => {}) {
    const gltf = new GLTFLoader();
    const [herbe, terre, terreN, eauN, touffe, ...objets] = await Promise.all([
      chargerTexture(grassJpg, true), chargerTexture(dirtJpg, true), chargerTexture(dirtNormalJpg, false), chargerTexture(waterJpg, false),
      ...[grassGlb, rock1, rock2, rock3, flowerB, flowerW, flowerY].map((u) => gltf.loadAsync(u)),
    ]);
    this.creerSol(herbe, terre, terreN);
    this.creerEau(eauN);
    this.creerCiel();
    this.creerPluie();
    this.creerTouffe(touffe);

    // Chaque espèce : des pièces 3D pour le premier plan, et une image pour le lointain.
    this.especes = {};
    const noms = Object.keys(ARBRES);
    await new Promise((fin) => {
      if (THREE.DefaultLoadingManager.itemsPending) fin();
      setTimeout(fin, 300); // laisse les textures intégrées des arbres se décoder
    });
    for (const [i, nom] of noms.entries()) {
      progres((i + 1) / (noms.length + 1));
      await new Promise((r) => setTimeout(r));
      await this.creerArbre(nom, ...ARBRES[nom]);
    }
    ['rocher1', 'rocher2', 'rocher3', 'fleurB', 'fleurW', 'fleurY'].forEach((nom, i) => this.creerObjet(nom, objets[i], i < 3));
    progres(1);
  }

  creerSol(herbe, terre, terreN) {
    const m = this.matSol = new THREE.MeshStandardMaterial({ map: herbe, normalMap: terreN, roughness: 0.95, normalScale: new THREE.Vector2(0.9, 0.9) });
    this.solU = { uTerre: { value: terre }, uSable: { value: 0 }, uRoche: { value: 0 }, uMouille: { value: 0 } };
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.solU);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aSol; varying vec3 vSol; varying float vHaut;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSol = aSol; vHaut = position.y;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vSol; varying float vHaut; uniform sampler2D uTerre; uniform float uSable, uRoche, uMouille; float gChemin;`)
        .replace('#include <map_fragment>', `
          vec2 p = vMapUv;
          vec3 h1 = texture2D(map, p * 5.).rgb, h2 = texture2D(map, p * 1.).rgb;
          vec3 t1 = texture2D(uTerre, p * 8.).rgb, t2 = texture2D(uTerre, p * 2.).rgb;
          float gris = dot(t1, vec3(.33));
          float tache = texture2D(uTerre, p * vec2(1., 1.)).r * 2.2 + texture2D(map, p * 3.).g;
          vec3 pre = h1 * (.55 + h2 * 3.2) * vec3(1.75, 1.9, 1.25);
          pre = mix(pre, t1 * vec3(1.25, 1.1, .8), clamp((tache - .55) * .9, 0., .45));
          vec3 piste = mix(t1, vec3(gris) * vec3(1.15, 1., .82), .6) * 2.5 + t2 * .35;
          float a = abs(vSol.x), bord = (tache - .5) * .7;
          gChemin = 1. - smoothstep(.85, 1.55, a + bord);
          piste *= 1. - .22 * smoothstep(.0, .5, .5 - abs(a - .55));
          vec3 roche = vec3(gris * 1.9 + .06) * (.7 + t2.r * 2.);
          pre = mix(pre, roche, uRoche * smoothstep(.55, .95, vSol.y + (gris - .1)));
          vec3 sable = (vec3(.62, .5, .34) + (t1 - .1) * .5) * (.8 + t2.r);
          pre = mix(pre, sable, uSable * smoothstep(2.1, 1., vHaut + (tache - .5) * 1.6));
          pre *= 1. - .45 * uSable * smoothstep(.45, .05, vHaut);
          diffuseColor.rgb = mix(pre, piste, gChemin) * (1. - .4 * uMouille);`)
        .replace('#include <normal_fragment_maps>', '#define vNormalMapUv (vNormalMapUv * 8.)\n#include <normal_fragment_maps>\n#undef vNormalMapUv')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .45, uMouille * gChemin);');
    };
  }

  creerEau(normales) {
    const m = new THREE.MeshStandardMaterial({ color: 0x0d3a44, roughness: 0.09, metalness: 0.05, normalMap: normales, transparent: true, opacity: 0.93, envMapIntensity: 1.15 });
    this.eauU = { value: new THREE.Vector2() };
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = temps; s.uniforms.uDec = this.eauU;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vEau; uniform vec2 uDec;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEau = vec2(position.x, -position.y) + uDec;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vEau; uniform float uT;')
        .replace('#include <normal_fragment_maps>', `
          vec2 w = vEau;
          vec3 n1 = texture2D(normalMap, w / 40. + uT * vec2(.008, .012)).xyz * 2. - 1.;
          vec3 n2 = texture2D(normalMap, w / 10. + uT * vec2(-.022, .017)).xyz * 2. - 1.;
          vec3 n3 = texture2D(normalMap, w / 200. + uT * vec2(.003, -.002)).xyz * 2. - 1.;
          float loin = 1. / (1. + vFogDepth * .006);
          vec2 pente = (n1.xy * .5 + n2.xy * .35 * loin + n3.xy * .5) * .42 * mix(.45, 1., loin);
          normal = normalize((viewMatrix * vec4(pente.x, 1., pente.y, 0.)).xyz);`);
    };
    const eau = this.eau = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), m);
    eau.rotation.x = -Math.PI / 2;
    eau.frustumCulled = false;
    this.scene.add(eau);
  }

  creerCiel() {
    this.ciel = new Sky();
    this.ciel.scale.setScalar(8000);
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
    const bout = new Float32Array(N * 2).map((_, i) => i % 2);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('bout', new THREE.BufferAttribute(bout, 1));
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

  creerTouffe(gltf) {
    let src;
    gltf.scene.traverse((o) => { if (o.isMesh) src = o; });
    const g = this.geoTouffe = src.geometry.clone();
    // Normales vers le haut : l'herbe prend la lumière du sol et ne scintille pas.
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    this.matTouffe = vegetal(new THREE.MeshStandardMaterial({ map: src.material.map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }),
      { vent: 0.045, fondu: 'taille', normales: true });
  }

  async creerArbre(nom, modele, echelle) {
    const t = new Tree();
    t.loadPreset(modele);
    const feuilles = t.leavesMesh.geometry, tronc = t.branchesMesh.geometry;
    const mf = t.leavesMesh.material, mb = t.branchesMesh.material;
    feuilles.computeBoundingBox();
    const bb = feuilles.boundingBox, centre = bb.getCenter(new THREE.Vector3());
    centre.y = THREE.MathUtils.lerp(bb.min.y, bb.max.y, 0.35);
    const p = feuilles.attributes.position, n = feuilles.attributes.normal, v = new THREE.Vector3(), w = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).sub(centre).normalize();
      w.fromBufferAttribute(n, i);
      v.multiplyScalar(1).addScaledVector(w, 0.35).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
    for (const g of [feuilles, tronc]) g.scale(echelle, echelle, echelle);
    const matF = new THREE.MeshStandardMaterial({ map: mf.map, color: mf.color, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 });
    const matB = new THREE.MeshStandardMaterial({ map: mb.map, color: mb.color, normalMap: mb.normalMap, roughness: 0.95 });
    const pres = 0.0016;
    const pieces = [
      [feuilles, vegetal(matF, { vent: pres, fondu: 'pres', normales: true })],
      [tronc, vegetal(matB, { vent: pres, fondu: 'pres' })],
    ];
    this.especes[nom] = { pieces: this.instancier(pieces, nom === 'buisson' ? 90 : 160, true), image: await this.creerImage(feuilles, tronc, matF, matB) };
  }

  /** Photographie l'arbre une fois ; cette image remplace le modèle 3D à distance. */
  async creerImage(feuilles, tronc, matF, matB) {
    const s = new THREE.Scene();
    const f = new THREE.Mesh(feuilles, new THREE.MeshLambertMaterial({ map: matF.map, color: matF.color, alphaTest: 0.3, side: THREE.DoubleSide }));
    const b = new THREE.Mesh(tronc, new THREE.MeshLambertMaterial({ map: matB.map, color: matB.color }));
    f.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;'); };
    s.add(f, b, new THREE.HemisphereLight(0xffffff, 0x555555, 3.1));
    const bb = new THREE.Box3().setFromObject(s);
    const demi = Math.max(-bb.min.x, bb.max.x, 0.1), haut = bb.max.y;
    const cam = new THREE.OrthographicCamera(-demi, demi, haut, 0, 0.1, 200);
    cam.position.z = 100;
    const rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 });
    const r = this.renderer, ombres = r.shadowMap.enabled, c0 = r.getClearColor(new THREE.Color()), a0 = r.getClearAlpha();
    r.shadowMap.enabled = false;
    r.setRenderTarget(rt);
    r.setClearColor(0x2a3a18, 0);
    r.clear();
    r.render(s, cam);
    r.setRenderTarget(null);
    r.setClearColor(c0, a0);
    r.shadowMap.enabled = ombres;
    rt.texture.anisotropy = 4;

    const g = new THREE.PlaneGeometry(2 * demi, haut).translate(0, haut / 2, 0);
    const m = new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: 0.38, roughness: 0.95 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uPres = presU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDist;')
        .replace('#include <beginnormal_vertex>', `
          vec3 base = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
          float ech = length(instanceMatrix[1].xyz);
          vec3 vers = cameraPosition - base; vers.y = 0.; vDist = length(vers); vers /= max(vDist, .001);
          vec3 cote = vec3(vers.z, 0., -vers.x);
          vec3 objectNormal = normalize(cote * (uv.x - .5) * 1.7 + vec3(0., .15 + uv.y * .8, 0.) + vers * .55);`)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = (viewMatrix * vec4(objectNormal, 0.)).xyz;')
        .replace('#include <project_vertex>', `vec4 mvPosition = viewMatrix * vec4(base + (cote * position.x + vec3(0., position.y, 0.)) * ech, 1.);
          gl_Position = projectionMatrix * mvPosition;`)
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(base, 1.);')
        .replace('#include <shadowmap_vertex>', '');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying float vDist; uniform float uPres;
          float trame(vec2 p){ return fract(52.9829189 * fract(dot(floor(p), vec2(.06711056, .00583715)))); }`)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (smoothstep(uPres * .8, uPres, vDist) <= trame(gl_FragCoord.xy)) discard;');
    };
    return this.instancier([[g, m]], 5000, false);
  }

  creerObjet(nom, gltf, rocher) {
    const pieces = [];
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (rocher) g.scale(0.28, 0.28, 0.28); else g.scale(0.3, 0.3, 0.3);
      const src = o.material;
      const m = new THREE.MeshStandardMaterial({ map: src.map, color: src.color, normalMap: rocher ? src.normalMap : null, alphaTest: src.map && !rocher ? 0.4 : 0, side: rocher ? THREE.FrontSide : THREE.DoubleSide, roughness: 0.9 });
      pieces.push([g, vegetal(m, { vent: rocher ? 0 : 0.03, fondu: 'taille' })]);
    });
    this.especes[nom] = { pieces: this.instancier(pieces, rocher ? 120 : 400, rocher) };
  }

  instancier(pieces, max, ombre) {
    return pieces.map(([g, m]) => {
      const im = new THREE.InstancedMesh(g, m, max);
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = ombre;
      im.receiveShadow = ombre;
      this.scene.add(im);
      return im;
    });
  }

  // ————— Réglages —————

  reglerQualite(q) {
    this.qualite = QUALITES[q];
    presU.value = this.qualite.pres;
    const o = this.soleil.shadow;
    o.mapSize.setScalar(this.qualite.ombre);
    o.map?.dispose();
    o.map = null;
    this.viderTuiles();
    this.dernierPeuplement = -1e9;
    this.redimensionner();
  }

  redimensionner() {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.qualite.ratio));
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }

  viderTuiles() {
    for (const t of this.tuiles.values()) { this.scene.remove(t); t.dispose(); }
    this.tuiles.clear();
  }

  reglerLieu(id) {
    this.relief = creerRelief(id);
    for (const b of this.blocs.values()) { this.scene.remove(b.mesh); b.mesh.geometry.dispose(); }
    this.blocs.clear();
    this.viderTuiles();
    if (this.lointain) { this.scene.remove(this.lointain); this.lointain.geometry.dispose(); this.lointain.material.dispose(); }
    this.lointain = creerLointain(this.relief, this.teinte);
    this.scene.add(this.lointain);
    this.eau.visible = this.relief.eau;
    this.solU.uSable.value = this.relief.eau ? 1 : 0;
    this.solU.uRoche.value = id === 'montagne' ? 1 : 0;
    this.dernierPeuplement = -1e9;
    this.generer(Infinity);
  }

  reglerCiel(heure, meteo) {
    const h = HEURES[heure], m = METEOS[meteo];
    const dir = this.dirSoleil = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - h.elev), THREE.MathUtils.degToRad(180 + h.azim));
    const c = this.ciel.material.uniforms;
    c.sunPosition.value.copy(dir);
    c.cloudCoverage.value = m.nuages;
    c.cloudDensity.value = m.pluie ? 0.8 : 0.45;
    c.showSunDisc.value = 1;
    const gris = new THREE.Color(m.pluie ? 0x8d989f : 0xc6ccd0);
    const brume = this.scene.fog.color.set(h.brume);
    if (meteo !== 'clair') brume.lerp(gris, 0.6);
    this.scene.fog.density = m.densite;
    this.soleil.color.set(h.soleil);
    this.soleil.intensity = h.force * m.soleil;
    this.renderer.toneMappingExposure = h.expo;
    this.pluie.visible = !!m.pluie;
    this.solU.uMouille.value = m.pluie;

    const s = new THREE.Scene();
    c.showSunDisc.value = 0; // le disque solaire est déjà représenté par la lumière directe
    s.add(this.ciel);
    this.env?.dispose();
    this.env = this.pmrem.fromScene(s, 0, 1, 10000);
    c.showSunDisc.value = 1;
    this.scene.add(this.ciel);
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = h.ambiance * (m.pluie ? 0.75 : 1);
  }

  // ————— Génération au fil de la course —————

  creerBloc(k) {
    const R = this.relief, H = R.hauteur, u0 = k * BLOC;
    const cols = [];
    for (let d = -400; d <= 400;) {
      cols.push(d);
      const a = Math.abs(d + 0.001);
      d += a > 150 ? 25 : a > 60 ? 10 : a > 20 ? 4 : a > 5 ? 1.25 : 0.5;
      if (cols.at(-1) < 0 && d > 0) d = 0;
    }
    const L = 32, W = cols.length, pos = [], nor = [], uv = [], sol = [], idx = [];
    for (let j = 0; j <= L; j++) {
      const u = u0 + (j / L) * BLOC, cx = chemin(u);
      for (const d of cols) {
        const x = cx + d, e = Math.abs(d) > 60 ? 4 : 0.6, y = H(x, u);
        const nx = -(H(x + e, u) - H(x - e, u)) / (2 * e), nz = (H(x, u + e) - H(x, u - e)) / (2 * e);
        const l = Math.hypot(nx, 1, nz);
        pos.push(x, y, -(u - u0));
        nor.push(nx / l, 1 / l, nz / l);
        uv.push(x / 20, (u - u0) / 20);
        sol.push(d, Math.hypot(nx, nz), 0);
      }
    }
    for (let j = 0; j < L; j++) for (let i = 0; i < W - 1; i++) {
      const a = j * W + i, b = a + W;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aSol', new THREE.Float32BufferAttribute(sol, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, this.matSol);
    mesh.position.z = -u0;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.blocs.set(k, { mesh, objets: this.semer(k) });
  }

  /** Place arbres, buissons, rochers et fleurs ; toujours les mêmes pour un bloc donné. */
  semer(k) {
    const R = this.relief, out = [], u0 = k * BLOC, graine = R.id.length * 13;
    const ajouter = (nom, x, u, s, enfonce = 0) => {
      const y = R.hauteur(x, u);
      if (R.eau && y < 1.7) return;
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y - enfonce, -u), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), hash(x, u) * 6.283), new THREE.Vector3(s, s, s));
      out.push({ nom, x, z: -u, m });
    };
    const P = 5.7;
    for (let i = 0; i * P < BLOC - 1; i++) for (let j = -34; j <= 34; j++) {
      const a = hash(k * 7 + i, j, graine), b = hash(j, k * 7 + i, graine + 1), c = hash(k * 7 + i, j, graine + 2);
      const u = u0 + (i + b) * P, d = (j + c) * P;
      if (a > R.densite(d) * (0.75 + 0.5 * bruit(d / 25, u / 25))) continue;
      let q = hash(j, k * 7 + i, graine + 3), nom = R.arbres[0][0];
      for (const [n, part] of R.arbres) { nom = n; if ((q -= part) < 0) break; }
      ajouter(nom, chemin(u) + d, u, 0.7 + 0.6 * hash(i, j, k), 0.12);
    }
    for (let i = 0; i < 46; i++) {
      const u = u0 + hash(k, i, 5) * BLOC, cote = hash(k, i, 6) < 0.5 ? -1 : 1, q = hash(k, i, 7), r = hash(k, i, 8);
      if (q < 0.16) ajouter('buisson', chemin(u) + cote * (3.4 + r * 14), u, 0.6 + 0.7 * hash(k, i, 9), 0.08);
      else if (q < 0.26) ajouter(`rocher${1 + (i % 3)}`, chemin(u) + cote * (2.4 + r * 20), u, 0.25 + 1.1 * hash(k, i, 9) ** 2, 0.12);
      else if (q < 0.26 + 0.42 * R.fleurs) {
        const n = 'BWY'[Math.floor(hash(k, i, 10) * 3)], x = chemin(u) + cote * (1.9 + r * 6);
        for (let f = 0; f < 4; f++) ajouter(`fleur${n}`, x + hash(i, f, k) * 1.4, u + hash(f, i, k) * 1.4, 0.7 + 0.5 * hash(f, k, i));
      }
    }
    return out;
  }

  creerTuile(k) {
    const R = this.relief, N = Math.round(2300 * this.qualite.herbe * R.herbe);
    const im = new THREE.InstancedMesh(this.geoTouffe, this.matTouffe, N);
    const e = im.instanceMatrix.array, c = new Float32Array(N * 3);
    let n = 0;
    for (let i = 0; i < N; i++) {
      const u = (k + hash(i, k, 1)) * TUILE, r = hash(k, i, 2), cote = i % 2 ? 1 : -1;
      const d = cote * (1.15 + (LARGEUR_HERBE - 1.15) * r ** 1.5), x = chemin(u) + d, y = R.hauteur(x, u);
      const touffu = 0.5 + 0.5 * bruit(x / 3, u / 3);
      if ((R.eau && y < 2 + touffu * 0.6) || hash(i, k, 6) > 0.45 + touffu) continue;
      const s = (0.1 + 0.15 * hash(i, k, 3)) * (0.6 + 0.4 * smooth(1.1, 2.6, Math.abs(d))) * (0.8 + 0.5 * touffu), a = hash(i, k, 4) * 6.283;
      const cs = Math.cos(a) * s, sn = Math.sin(a) * s;
      e.set([cs, 0, -sn, 0, 0, s, 0, 0, sn, 0, cs, 0, x, y - 0.02, -(u - k * TUILE), 1], n * 16);
      const t = hash(i, k, 5), sec = R.eau ? 0.35 : 0.1;
      c.set([0.62 + 0.3 * t + sec, 0.78 + 0.22 * t, 0.42 + 0.18 * t], n * 3);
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
    for (const [k, b] of this.blocs) if (k < kb - 1) { this.scene.remove(b.mesh); b.mesh.geometry.dispose(); this.blocs.delete(k); }
    for (let k = kt - 1; k <= kt + 6 && reste > 0; k++) if (!this.tuiles.has(k)) { this.creerTuile(k); reste--; }
    for (const [k, t] of this.tuiles) if (k < kt - 1) { this.scene.remove(t); t.dispose(); this.tuiles.delete(k); }
    if (Math.abs(this.u - this.dernierPeuplement) > 3) this.peupler();
  }

  /** Répartit les objets entre modèles 3D (proches) et images (lointains). */
  peupler() {
    this.dernierPeuplement = this.u;
    const cx = chemin(this.u), cz = -this.u, pres = this.qualite.pres;
    const n = new Map();
    const poser = (meshes, m) => {
      const i = n.get(meshes) ?? 0;
      if (i >= meshes[0].instanceMatrix.count) return;
      for (const im of meshes) im.setMatrixAt(i, m);
      n.set(meshes, i + 1);
    };
    for (const b of this.blocs.values()) for (const o of b.objets) {
      const e = this.especes[o.nom], dist = Math.hypot(o.x - cx, o.z - cz);
      if (o.z - cz > 14) continue;
      if (dist < (e.image ? pres + 4 : 62)) poser(e.pieces, o.m);
      if (e.image && dist > pres * 0.8 - 4) poser(e.image, o.m);
    }
    for (const e of Object.values(this.especes)) for (const l of [e.pieces, e.image]) {
      if (!l) continue;
      for (const im of l) { im.count = n.get(l) ?? 0; im.instanceMatrix.needsUpdate = true; }
    }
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
    const u = this.u, x = chemin(u), H = this.relief.hauteur;
    const sol = (this.relief.sol(u - 0.5) + this.relief.sol(u + 0.5)) / 2;
    const cam = this.camera, ph = this.foulee * Math.PI;
    cam.position.set(x + Math.cos(ph) * amp * 0.6, sol + 1.62 + Math.abs(Math.sin(ph)) * amp, -u);
    const ua = u + 14, ya = (this.relief.sol(ua) + sol) / 2 + 1.35;
    cam.lookAt(chemin(ua), ya, -ua);

    const cible = this.soleil.target.position.set(chemin(u + 26), H(chemin(u + 26), u + 26), -(u + 26));
    // Position arrondie : évite que les bords d'ombre fourmillent en avançant.
    cible.set(Math.round(cible.x), Math.round(cible.y), Math.round(cible.z));
    this.soleil.position.copy(cible).addScaledVector(this.dirSoleil, 130);
    for (const o of [this.lointain, this.ciel]) { o.position.x = cam.position.x; o.position.z = cam.position.z; }
    this.lointain.position.y = this.relief.sol(u) * 0.5;
    this.eau.position.set(cam.position.x, 0.35 + 0.05 * Math.sin(temps.value * 0.7), cam.position.z);
    this.eauU.value.set(cam.position.x % 2000, cam.position.z % 2000);
    this.pluieU.uCam.value.set(cam.position.x % 24, 0, cam.position.z % 24);
    this.ciel.material.uniforms.time.value = temps.value;
    this.renderer.render(this.scene, cam);
    return Math.floor(this.foulee) !== avant;
  }
}
