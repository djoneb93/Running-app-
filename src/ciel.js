// Ciel du crépuscule et de la nuit : dégradé, nuages éclairés par en dessous, étoiles, lune ou gros soleil couchant.
import * as THREE from 'three';

export class Voute extends THREE.Mesh {
  constructor() {
    const u = { uT: { value: 0 }, uDir: { value: new THREE.Vector3() }, uHaut: { value: new THREE.Color() }, uMilieu: { value: new THREE.Color() }, uBas: { value: new THREE.Color() },
      uAstre: { value: new THREE.Color() }, uNuage: { value: new THREE.Color() }, uTaille: { value: 0.03 }, uEtoiles: { value: 0 }, uCouvert: { value: 0.4 }, uEclair: { value: 0 }, showSunDisc: { value: 1 } };
    super(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uDir, uHaut, uMilieu, uBas, uAstre, uNuage; uniform float uT, uTaille, uEtoiles, uCouvert, uEclair, showSunDisc;
        float h1(vec3 p){ p = fract(p * vec3(.1031, .103, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i.xyx), h1((i + vec2(1, 0)).xyx), f.x), mix(h1((i + vec2(0, 1)).xyx), h1((i + 1.).xyx), f.x), f.y); }
        float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++){ s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
        void main(){
          vec3 d = normalize(vD); float h = max(d.y, 0.), c = dot(d, uDir);
          vec3 col = mix(uBas, uMilieu, smoothstep(0., .2, h)); col = mix(col, uHaut, smoothstep(.12, .62, h));
          float lueur = pow(max(c, 0.), 7.);
          col += uAstre * (uEtoiles > 0. ? pow(max(c, 0.), 40.) * .025 + pow(max(c, 0.), 900.) * .16 : lueur * .06 + pow(max(c, 0.), 90.) * .16);
          vec2 q = d.xz / (h + .16); float n = fbm(q * vec2(.75, 1.9) + uT * .004);
          float nu = smoothstep(.78 - uCouvert * .55, 1.02 - uCouvert * .45, n) * smoothstep(.0, .09, h);
          if (uEtoiles > 0.) {
            vec3 p = d * 170., i = floor(p); float r = h1(i);
            float e = step(.982, r) * smoothstep(.34, .0, length(fract(p) - .5 - (h1(i + 7.) - .5) * .3)) * (.4 + 2.2 * fract(r * 913.)) * (.75 + .25 * sin(uT * 2.5 + r * 900.));
            col += e * uEtoiles * vec3(.85, .9, 1.) * smoothstep(.02, .3, h) * (1. - nu);
          }
          float ang = acos(clamp(c, -1., 1.)), disque = smoothstep(uTaille, uTaille * .94, ang) * showSunDisc;
          vec3 astre = uAstre * (uEtoiles > 0. ? .55 + .6 * smoothstep(.3, .62, fbm(d.xy * 60.)) : 1.);
          col = mix(col, astre * mix(.75, 1.25, clamp((d.y - uDir.y) / uTaille * .5 + .5, 0., 1.)), disque);
          vec3 cn = mix(uNuage, uNuage * .45 + uAstre * .1, smoothstep(.45, .95, n)) + uAstre * lueur * (uEtoiles > 0. ? .03 : .16);
          col = mix(col, cn, nu * .88) * (1. + uEclair * 2.) + uEclair * vec3(.16, .18, .26) * (.3 + n);
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    this.u = u;
    this.scale.setScalar(9000);
    this.frustumCulled = false;
    this.renderOrder = -1;
  }

  regler(v, dir, couvert) {
    for (const k of ['Haut', 'Milieu', 'Bas', 'Astre', 'Nuage']) this.u[`u${k}`].value.set(v[k.toLowerCase()]).multiplyScalar(v.gain?.[k] ?? 1);
    this.u.uDir.value.copy(dir); this.u.uTaille.value = v.taille; this.u.uEtoiles.value = v.etoiles; this.u.uCouvert.value = couvert;
  }
}
